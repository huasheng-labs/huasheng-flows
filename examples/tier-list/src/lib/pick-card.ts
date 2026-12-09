/**
 * 配图选图卡（MCP Apps）：出片前在对话里出一张卡片，每个物品一行、全部候选并排，用户点图就换，点「确认配图」一次提交。
 *
 * - hd_pick_card：模型可见、带 UI（_meta.ui.resourceUri）。按当前 gen/images.json 出卡片，卡片按 card_id + sha 认领自己那一份
 * - hd_card_state / hd_card_apply：visibility ['app']，只给卡片调，模型看不到
 * - 用户不点卡片、直接在对话里回「物品名 + 序号」时，模型照旧用 hd_pick 改选（对话里的同一条路）
 * - 卡片提交后用 ui/message 替用户发一条消息，Agent 按消息继续（hd_preview → hd_render，或重搜点名的物品）
 * - 卡片只在用户指向、聚焦卡片时才查状态：打开旧项目时历史里的卡片都会挂载，一挂载就查会把已回收的沙箱拉起来
 *
 * 卡片里的图由浏览器直接加载搜图结果（*.hdslb.com），不经录制服务和 ffmpeg。
 */

import type { CallToolResult, McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import CARD_JS from '../web/pick-card.js' with { type: 'text' }
import { FILES, readJson, writeJson } from './files.ts'
import { loadImages, saveImages, type Images } from './images.ts'
import { canvasOf, checkedPlan, type CanvasName, type Plan } from './plan.ts'
import { sha, usesTextCard } from './project.ts'

export const CARD_URI = 'ui://tier-list/pick.html'
const CARD_MIME = 'text/html;profile=mcp-app'
/** 卡片能加载的图片域名（平台再和自己的白名单取交集）。搜图结果都转存在 hdslb 上；自备图是 data: 不用声明。 */
const CARD_DOMAINS = ['https://*.hdslb.com', 'https://*.bilivideo.com']

/** 卡片状态：当前是第几张卡片、出卡片时的配图指纹、用户提交的决定。 */
export interface CardState {
  id: number
  sha: string
  decision?: 'confirmed' | 'revise'
  decided_at?: string
  /** 提交时用户选定的配图（物品 id → 序号）和画幅：卡片重新挂载时按这个显示，而不是出卡片时的初始推荐。 */
  picks?: Record<string, number>
  canvas?: CanvasName
  /** 之前几张卡各自提交时的结果（card_id → 决定、配图、画幅）：旧卡重新挂载时显示它当时确认的内容，而不是现在的选择。 */
  past?: Record<string, { decision: 'confirmed' | 'revise'; picks?: Record<string, number>; canvas?: CanvasName }>
}
const loadState = (): CardState | undefined => readJson<CardState>(FILES.pick)
const saveState = (s: CardState) => writeJson(FILES.pick, s)

/** 用户在最近一张选图卡上要求重搜、Agent 还没出新卡：重搜后必须再出一张让用户确认，不能直接往下做。 */
export const needsNewCard = (): boolean => loadState()?.decision === 'revise'
export const NEW_CARD_NEXT = '用户上次在选图卡上要求重搜：重搜、看过联系表后调 hd_pick_card 出新的选图卡给用户确认，出卡片后结束本轮'

export interface CardCand {
  i: number
  src: string
  /** 原图地址（看大图用）：搜图结果的原图；自备图和 src 相同。 */
  url: string
  mode?: string
  why?: string
  title?: string
  error?: boolean
  untested?: boolean
}
export interface CardItem {
  id: string
  name: string
  tier: string
  color: string
  text: string
  pick: number
  text_card: boolean
  cands: CardCand[]
}
export interface CardData {
  card_id: number
  sha: string
  title: string
  /** 当前画幅：卡片上方「画幅」一块，和配图一起确认（还没录画面，换画幅不用重新配音）。 */
  canvas: CanvasName
  items: CardItem[]
}

/** 把用户在卡片上选的画幅写回 plan.json：只改 canvas，其余字段（包括不认识的）原样保留。返回是否改了。 */
export function applyCanvas(canvas: CanvasName | undefined): boolean {
  if (!canvas) return false
  const raw = readJson<Record<string, unknown>>(FILES.plan)
  if (!raw) throw new Error('读不到 plan.json')
  const now = raw.canvas === 'portrait' ? 'portrait' : 'landscape'
  if (now === canvas) return false
  writeJson(FILES.plan, { ...raw, canvas })
  return true
}

/** 配图指纹：每个物品的候选地址和当前选用。候选或选用在别处改过（hd_pick、重搜），旧卡片就作废。 */
export function cardSha(plan: Plan, images: Images): string {
  return sha(JSON.stringify(plan.items.map((it) => [it.id, images[it.id]?.cands.map((c) => c.url) ?? [], images[it.id]?.pick ?? 0])))
}

/** 看大图用的地址：图床（*.hdslb.com/bfs）的图缩到 1200px 的 webp（原图常有 3000px、几 MB，卡片里加载慢）；其他 https 图用原图；自备的 data: 图用 src。 */
export function bigUrl(url: string, src: string): string {
  if (!/^https:\/\//.test(url)) return src
  if (/^https:\/\/[^/]*hdslb\.com\/bfs\//.test(url) && !url.includes('@')) return `${url}@1200w_1200h.webp`
  return url
}

/** 卡片要的数据：每个物品一行，候选保留原序号（就是 hd_pick 的序号）。 */
export function cardRows(plan: Plan, images: Images): CardItem[] {
  const tiers = new Map(plan.tiers.map((t) => [t.name, t]))
  return plan.items.map((it) => {
    const m = images[it.id]
    const t = tiers.get(it.tier)
    return {
      id: it.id,
      name: it.name,
      tier: it.tier,
      color: t?.color ?? '#888888',
      text: t?.text ?? '#111111',
      pick: m?.pick ?? 0,
      text_card: usesTextCard(it, images) || !m?.cands.length,
      cands: (m?.cands ?? []).map((c, i) => ({
        i,
        src: c.src,
        url: bigUrl(c.url, c.src),
        ...(c.mode ? { mode: c.mode } : {}),
        ...(c.why ? { why: c.why } : {}),
        ...(c.title ? { title: c.title } : {}),
        ...(c.error ? { error: true } : {}),
        ...(c.untested ? { untested: true } : {}),
      })),
    }
  })
}

export interface CardPick {
  item: string
  index: number
}
export interface CardChange {
  item: string
  name: string
  from: number
  to: number
}

/** 把卡片上的选择写进 images（原地改）。只改真正变了的物品，并打上 picked 标记；不合法的选择整批拒绝。 */
export function applyPicks(plan: Plan, images: Images, picks: CardPick[]): CardChange[] {
  const names = new Map(plan.items.map((it) => [it.id, it.name]))
  const changes: CardChange[] = []
  for (const p of picks) {
    const m = images[p.item]
    if (!names.has(p.item) || !m) throw new Error(`没有物品 ${p.item} 的候选`)
    const c = m.cands[p.index]
    if (!c) throw new Error(`${names.get(p.item)} 只有 ${m.cands.length} 张候选`)
    if (c.error) throw new Error(`${names.get(p.item)} #${p.index} 加载失败，不能选`)
    if (!c.mode) throw new Error(`${names.get(p.item)} #${p.index} 还没分析过抠图方式，请让助手重新搜图`)
  }
  for (const p of picks) {
    const m = images[p.item]!
    if (m.pick === p.index) continue
    changes.push({ item: p.item, name: names.get(p.item)!, from: m.pick, to: p.index })
    m.pick = p.index
    m.picked = true
  }
  return changes
}

const json = (data: Record<string, unknown>): CallToolResult => ({ content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data })
const fail = (err: unknown): CallToolResult => ({ isError: true, content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }] })

export function registerPickCard(server: McpServer): void {
  server.registerTool(
    'hd_pick_card',
    {
      title: '确认配图',
      description:
        '出片前给用户确认配图和画幅：在对话里出一张选图卡，每个物品一行、全部候选并排（当前选用描红框），用户点图就换，上方选横屏 / 竖屏，点「确认配图」一次提交；' +
        '某个物品都不满意可以在卡片上写想要什么图。用户提交后会以一条消息告诉你结果。出卡片后结束本轮，等用户在卡片上操作。' +
        '用户不点卡片、直接在对话里回「物品名 + 序号」时用 hd_pick 改选',
      inputSchema: z.object({}),
      _meta: { ui: { resourceUri: CARD_URI } },
    },
    async (): Promise<CallToolResult> => {
      try {
        const { plan } = checkedPlan()
        const images = loadImages()
        const items = cardRows(plan, images)
        const missing = plan.items.filter((it) => it.card !== 'text' && !images[it.id]).map((it) => it.name)
        if (missing.length === plan.items.length) throw new Error('还没有物品候选：先跑 hd_items')
        const prev = loadState()
        // 上一张卡提交过的话，把它当时确认的内容留档（旧卡片还在对话里，要能按当时的样子显示）
        const past = { ...(prev?.past ?? {}), ...(prev?.decision ? { [prev.id]: { decision: prev.decision, ...(prev.picks ? { picks: prev.picks } : {}), ...(prev.canvas ? { canvas: prev.canvas } : {}) } } : {}) }
        const state: CardState = { id: (prev?.id ?? 0) + 1, sha: cardSha(plan, images), ...(Object.keys(past).length ? { past } : {}) }
        saveState(state)
        const data: CardData = { card_id: state.id, sha: state.sha, title: plan.title, canvas: canvasOf(plan).name, items }
        const shown = items.filter((x) => !x.text_card)
        const text =
          `已在对话里出选图卡：${shown.length} 个物品可以点图换选` +
          (items.length > shown.length ? `，${items.length - shown.length} 个是文字卡片` : '') +
          (missing.length ? `；这些物品还没搜图，卡片上是空的：${missing.join('、')}` : '') +
          `。卡片上方让用户一起选画幅（现在是${canvasOf(plan).name === 'portrait' ? '竖屏' : '横屏'}），不用另外问。现在结束本轮，等用户在卡片上点「确认配图」，提交结果会作为用户消息发来。`
        return { content: [{ type: 'text', text }], structuredContent: data as unknown as Record<string, unknown> }
      } catch (err) {
        return fail(err)
      }
    }
  )

  server.registerTool(
    'hd_card_state',
    {
      title: '读取选图卡',
      description: '取选图卡的状态（仅卡片调用）',
      inputSchema: z.object({ card_id: z.number().int() }),
      _meta: { ui: { resourceUri: CARD_URI, visibility: ['app'] } },
    },
    async ({ card_id }) => {
      try {
        const s = loadState()
        if (!s || s.id !== card_id) {
          const old = s?.past?.[card_id]
          return json({ current: false, ...(old ? { decision: old.decision, ...(old.picks ? { picks: old.picks } : {}), ...(old.canvas ? { canvas: old.canvas } : {}) } : {}) })
        }
        if (s.decision) return json({ current: true, decision: s.decision, ...(s.picks ? { picks: s.picks } : {}), ...(s.canvas ? { canvas: s.canvas } : {}) })
        const { plan } = checkedPlan()
        return json({ current: true, stale: cardSha(plan, loadImages()) !== s.sha })
      } catch (err) {
        return fail(err)
      }
    }
  )

  server.registerTool(
    'hd_card_apply',
    {
      title: '提交配图选择',
      description: '提交选图卡上的选择（仅卡片调用）：写回每个物品选用的候选，notes 是用户写的「都不行，想要什么图」',
      inputSchema: z.object({
        card_id: z.number().int(),
        sha: z.string().max(64),
        picks: z.array(z.object({ item: z.string().max(64), index: z.number().int().min(0) })).max(200),
        notes: z.array(z.object({ item: z.string().max(64), text: z.string().max(300) })).max(200).default([]),
        canvas: z.enum(['landscape', 'portrait']).optional(),
      }),
      _meta: { ui: { resourceUri: CARD_URI, visibility: ['app'] } },
    },
    async ({ card_id, sha: cardHash, picks, notes, canvas }) => {
      try {
        const s = loadState()
        if (!s || s.id !== card_id) throw new Error('这张选图卡已被新的卡片替代')
        if (s.decision) throw new Error('这张选图卡已经提交过')
        const { plan } = checkedPlan()
        const images = loadImages()
        if (cardSha(plan, images) !== s.sha || s.sha !== cardHash) throw new Error('配图在对话里改过了，请让助手重新出选图卡')
        const changes = applyPicks(plan, images, picks)
        if (changes.length) saveImages(images)
        const canvasChanged = applyCanvas(canvas)
        const finalPicks = Object.fromEntries(plan.items.filter((it) => images[it.id]).map((it) => [it.id, images[it.id]!.pick]))
        saveState({ ...s, decision: notes.length ? 'revise' : 'confirmed', decided_at: new Date().toISOString(), picks: finalPicks, canvas: canvas ?? canvasOf(plan).name })
        return json({ changes, notes, ...(canvasChanged ? { canvas } : {}) })
      } catch (err) {
        return fail(err)
      }
    }
  )

  server.registerResource('pick-card', CARD_URI, { mimeType: CARD_MIME }, async () => ({
    contents: [{ uri: CARD_URI, mimeType: CARD_MIME, _meta: { ui: { csp: { resourceDomains: CARD_DOMAINS } } }, text: CARD_HTML }],
  }))
}

const safe = (s: string) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')

const CARD_HTML = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; }
  body { font: 13px/1.5 -apple-system, "PingFang SC", sans-serif; color: #e8e8ea; background: transparent; }
  .card { position: relative; border: 1px solid #34343a; border-radius: 12px; background: #1d1d22; padding: 14px 16px; }
  .head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 4px; min-width: 0; }
  .label { flex: none; color: #8b8b93; font-size: 12px; }
  .title { flex: 1; min-width: 0; font-size: 15px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sub { flex: none; color: #8b8b93; font-size: 12px; }
  .tip { color: #8b8b93; font-size: 12px; margin-bottom: 10px; }
  button.mini { font: inherit; font-size: 12px; border: 0; border-radius: 6px; padding: 2px 10px; cursor: pointer; background: #2e2e35; color: #e8e8ea; }
  .rows { display: flex; flex-direction: column; gap: 10px; max-height: 620px; overflow-y: auto; padding-right: 4px; }
  .full .rows { max-height: none; }
  .row { display: flex; gap: 12px; padding: 10px; border-radius: 10px; background: #26262c; }
  .row.changed { box-shadow: inset 0 0 0 1px #fb7299; }
  .meta { flex: none; width: 128px; display: flex; flex-direction: column; gap: 6px; }
  .name { font-weight: 600; font-size: 14px; word-break: break-all; }
  .tier { align-self: flex-start; font-size: 12px; font-weight: 600; padding: 1px 8px; border-radius: 6px; }
  .state { color: #8b8b93; font-size: 12px; }
  .state.on { color: #fb7299; }
  .grid { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; gap: 8px; align-content: flex-start; }
  .cand { position: relative; width: 112px; cursor: pointer; border-radius: 8px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; }
  .cand .pic { width: 112px; height: 112px; border-radius: 8px; overflow: hidden; display: grid; place-items: center; background: #33333a; outline: 1px solid #3a3a42; }
  .cand .pic.chk { background: repeating-conic-gradient(#555 0 25%, #777 0 50%) 0 0/14px 14px; }
  .cand img { max-width: 100%; max-height: 100%; display: block; }
  .cand .no { position: absolute; left: 6px; top: 6px; font-size: 12px; font-weight: 700; padding: 0 6px; border-radius: 5px; background: rgba(0,0,0,.65); color: #fff; }
  .cand .cap { font-size: 11px; color: #8b8b93; margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cand.sel .pic { outline: 3px solid #fb7299; }
  .cand.sel .no { background: #fb7299; }
  .cand.bad { cursor: default; opacity: .4; }
  .cand .zoom { position: absolute; right: 6px; top: 6px; width: 26px; height: 26px; border-radius: 6px; border: 0; padding: 0; cursor: zoom-in;
    background: rgba(0,0,0,.65); color: #fff; font-size: 14px; line-height: 26px; text-align: center; opacity: 0; transition: opacity .12s; }
  .cand:hover .zoom, .cand:focus-within .zoom { opacity: 1; }
  .row.none .cand .pic { filter: grayscale(1) brightness(.55); }
  .row.none .cand.sel .pic { outline: 1px solid #3a3a42; }
  .row.none .cand .no { background: rgba(0,0,0,.65); }
  .state.none { color: #ffb86b; }
  .nobtn.on { background: #ffb86b; color: #1d1d22; }
  /* 内联卡片的 iframe 和内容一样高，铺满 iframe 会跑出用户视野：内联时盖住候选区，全屏时才铺满 */
  .lb { position: absolute; left: 0; right: 0; z-index: 10; display: none; background: rgba(10,10,12,.96); border-radius: 12px; }
  .full .lb { position: fixed; inset: 0; border-radius: 0; }
  .lb.open { display: flex; flex-direction: column; }
  .lb-top { display: flex; align-items: center; gap: 10px; padding: 10px 14px; }
  .lb-title { flex: 1; min-width: 0; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-meta { color: #8b8b93; font-size: 12px; }
  .lb-body { flex: 1; min-height: 0; display: flex; align-items: center; gap: 8px; padding: 0 10px 10px; }
  .lb-stage { position: relative; flex: 1; min-width: 0; align-self: stretch; border-radius: 10px; overflow: hidden; }
  .lb-stage.chk { background: repeating-conic-gradient(#555 0 25%, #777 0 50%) 0 0/20px 20px; }
  .lb-stage img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; display: block; }
  .lb-stage .textcard { position: absolute; inset: 0; display: grid; place-items: center; }
  .lb-nav { flex: none; width: 40px; height: 64px; border: 0; border-radius: 8px; background: #2e2e35; color: #e8e8ea; font-size: 20px; cursor: pointer; }
  .lb-foot { display: flex; justify-content: center; gap: 8px; padding: 0 14px 14px; }
  .lb button.primary { padding: 6px 20px; }
  .cand:not(.bad):hover .pic { outline-color: #8b8b93; }
  .cand.sel:hover .pic { outline-color: #fb7299; }
  .textcard { color: #8b8b93; font-size: 12px; align-self: center; }
  .note { display: none; width: 100%; margin-top: 2px; }
  .note.open { display: block; }
  .note input { width: 100%; font: inherit; color: inherit; background: #1d1d22; border: 1px solid #3a3a42; border-radius: 8px; padding: 6px 10px; outline: none; }
  .note input:focus { border-color: #5a5a64; }
  .foot { display: flex; justify-content: flex-end; align-items: center; gap: 8px; margin-top: 12px; }
  .hint { flex: 1; min-width: 0; color: #8b8b93; font-size: 12px; }
  .hint.error { color: #ff8a8a; }
  /* 两块明显的模块：画幅、配图 */
  .section { border: 1px solid #34343a; border-radius: 10px; background: #202025; padding: 10px 12px; margin: 10px 0; }
  /* 两个模块标题放大加粗，前面加一道粉色竖条 */
  .section-title { display: flex; align-items: baseline; gap: 8px; font-size: 16px; font-weight: 700; color: #fff; margin-bottom: 10px; }
  .section-title::before { content: ''; align-self: center; width: 4px; height: 16px; border-radius: 2px; background: #fb7299; }
  .section-title .sub { font-weight: 400; color: #8b8b93; font-size: 12px; }
  /* 画幅用示意图，一眼看出横竖 */
  .canvas { display: inline-flex; gap: 10px; }
  /* 两块等高：示意图在顶部、文字贴底对齐 */
  .canvas { align-items: stretch; }
  .canvas .seg { display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 6px; min-height: 108px; width: 136px; font: inherit; font-size: 12px; border: 1px solid #3a3a42; border-radius: 10px; padding: 12px 10px 10px; cursor: pointer; background: #26262c; color: #8b8b93; }
  /* 示意图在文字上方的剩余空间里居中（横屏那块不会顶在上边） */
  .canvas .frame { margin: auto 0; }
  .canvas .frame { border: 2px solid #6a6a74; border-radius: 4px; background: #1a1a1e; }
  .canvas .frame.land { width: 64px; height: 36px; }
  .canvas .frame.port { width: 36px; height: 64px; }
  .canvas .seg.on { border-color: #fb7299; background: #3a2630; color: #fff; }
  .canvas .seg.on .frame { border-color: #fb7299; background: #fb7299; opacity: .35; }
  .locked .canvas .seg { cursor: default; }
  button.primary { flex: none; font: inherit; border: 0; border-radius: 8px; padding: 6px 16px; cursor: pointer; background: #fb7299; color: #fff; }
  button:disabled { opacity: .45; cursor: default; }
  .locked .cand { cursor: default; }
  .empty { color: #8b8b93; padding: 12px 0; }
</style></head>
<body><div class="card" id="card">
  <div class="head"><span class="label">确认配图与画幅</span><span class="title" id="title"></span><span class="sub" id="sub">加载中…</span><button class="mini" id="full" style="display:none">全屏</button></div>
  <div class="section">
    <div class="section-title">画幅<span class="sub">确认后按这个尺寸出片</span></div>
    <span class="canvas" id="canvas" role="radiogroup" aria-label="画幅"><button class="seg" data-canvas="landscape" role="radio"><span class="frame land"></span><span>横屏 1920×1080</span></button><button class="seg" data-canvas="portrait" role="radio"><span class="frame port"></span><span>竖屏 1080×1920</span></button></span>
  </div>
  <div class="section">
    <div class="section-title">配图<span class="sub">点图就换，红框是当前选用</span></div>
    <div class="tip">点图就换成这张，红框是当前选用，序号和对话里说的一样；图右上角 🔍 看大图。某个物品都不满意，点「都不行」写一句想要什么图（这一行就不选图了）。</div>
  <div class="rows" id="rows"><div class="empty">等待候选图…</div></div>
  </div>
  <div class="foot"><span class="hint" id="hint"></span><button class="primary" id="go" disabled>确认配图</button></div>
  <div class="lb" id="lb" role="dialog" aria-modal="true">
    <div class="lb-top"><span class="lb-title" id="lb-title"></span><span class="lb-meta" id="lb-meta"></span><button class="mini" id="lb-full">全屏看</button><button class="mini" id="lb-close">关闭 Esc</button></div>
    <div class="lb-body"><button class="lb-nav" id="lb-prev" title="上一张 ←">‹</button><div class="lb-stage" id="lb-stage"></div><button class="lb-nav" id="lb-next" title="下一张 →">›</button></div>
    <div class="lb-foot"><button class="primary" id="lb-pick">选这张</button></div>
  </div>
</div>
<script>
${safe(CARD_JS)}
</script>
</body></html>`
