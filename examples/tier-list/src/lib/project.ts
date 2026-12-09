/** 跨步骤的项目状态：配音缓存 → 时间轴，物品图 → 画面数据，以及给模型看的进度摘要。 */

import { NEW_CARD_NEXT, needsNewCard } from './pick-card.ts'
import { createHash } from 'node:crypto'
import { exists, FILES, readJson, writeJson } from './files.ts'
import type { BgmTrack } from './gateway.ts'
import { loadImages, type Images } from './images.ts'
import type { BoardData } from './pages.ts'
import { canvasOf, lint, loadPlan, voiceover, type Plan, type Shot, type Voice } from './plan.ts'
import { buildTimeline, type ShotAudio, type Timeline } from './timing.ts'

export const sha = (s: string) => createHash('sha1').update(s).digest('hex').slice(0, 16)

export type TtsCache = Record<string, ShotAudio>
export const loadTts = (): TtsCache => readJson<TtsCache>(FILES.tts) ?? {}
export const saveTts = (c: TtsCache) => writeJson(FILES.tts, c)

/** 一镜配音的缓存键：读什么、用哪个音色。 */
export const shotSha = (s: Shot, v: Voice) => sha(JSON.stringify([s.speak || s.text, v.voice_id, v.voice_type]))

/** 上传口播的对齐结果：同一段音频、同样的分镜文字才算有效。 */
export interface AlignCache {
  sha: string
  url: string
  ratio: number
  total: number
  shots: Record<string, ShotAudio>
  /** 给快照用的那一份上传口播（本地副本 + 读取地址）：每镜的 url 都是它的 url。 */
  play?: { source: string; file: string; url: string; expires_at: number }
}
export const loadAlign = (): AlignCache | undefined => readJson<AlignCache>(FILES.align)
export const saveAlign = (c: AlignCache) => writeJson(FILES.align, c)
/** 对齐算法的版本：改了算法就加一，旧项目的对齐缓存随之失效、要求重跑 hd_align。 */
const ALIGN_VERSION = 2
/** 对齐缓存键：算法版本 + 音频地址 + 各镜文字（改稿、改分镜、换音频都要重新对齐）。 */
export const alignSha = (plan: Plan) => sha(JSON.stringify([ALIGN_VERSION, plan.voiceover_url, plan.shots.map((s) => [s.id, s.text])]))
const alignFresh = (plan: Plan) => {
  const c = loadAlign()
  return c && c.sha === alignSha(plan) ? c : undefined
}

/** 按当前 plan 和配音缓存算时间轴；有镜没配音（或改过稿、换过音色）就报错。 */
export function currentTimeline(plan: Plan): Timeline {
  if (plan.voiceover_url) {
    const c = alignFresh(plan)
    if (!c) throw new Error('上传的口播还没对齐，或改过稿 / 分镜 / 音频地址：先跑 hd_align')
    if (!c.play) throw new Error('上传的口播还没存进项目（旧版对齐结果）：再跑一次 hd_align，只存副本不重新转写')
    const key = sha(JSON.stringify([plan.shots, plan.items, plan.tiers, plan.canvas, c.sha]))
    return buildTimeline(plan, c.shots, key, 0)
  }
  if (!plan.voice) throw new Error('plan.json 还没有 voice：用建项目时选的音色，或调 show_voice_picker 让用户选')
  const cache = loadTts()
  const missing = plan.shots.filter((s) => cache[s.id]?.sha !== shotSha(s, plan.voice!)).map((s) => s.id)
  if (missing.length) throw new Error(`这些镜还没配音或配音已过期：${missing.join('、')}，先跑 hd_tts`)
  const temporary = plan.shots.filter((s) => {
    const audio = cache[s.id]!
    return !audio.uploaded && /[?&](?:sign|signature|token|expires|auth_key|x-amz-[^=]+)=/i.test(audio.url)
  })
  if (temporary.length) throw new Error(`这些镜的配音还没存完：${temporary.map((s) => s.id).join('、')}，运行 hd_tts 接着存（已有配音不重配）`)
  const key = sha(JSON.stringify([plan.shots, plan.items, plan.tiers, plan.canvas, plan.shots.map((s) => cache[s.id]!.sha)]))
  return buildTimeline(plan, cache, key)
}

const escapeXml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!)

/** 文字卡片：档位色底、居中物品名（480×320），在板上和抠不了的图一样按白边卡片显示。 */
export function textCard(name: string, color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320"><rect width="480" height="320" rx="24" fill="${color}"/><text x="240" y="180" text-anchor="middle" font-family="sans-serif" font-size="64">${escapeXml(name)}</text></svg>`
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}

/**
 * 退回文字卡片：用户明确要文字卡片（card: "text"），或 hd_items 搜过、却没有一张能加载的图（搜图没结果、候选全部加载失败）。
 * 拿到了图的物品永远用图：作者原本的选图、抠图路径不受影响。
 */
export function usesTextCard(it: Plan['items'][number], images: Images): boolean {
  if (it.card === 'text') return true
  const m = images[it.id]
  return !!m && m.cands.every((c) => c.error)
}

/** 每个物品都有选好的图（分析过抠图方式）才能出画面；拿不到图的退回文字卡片。 */
export function checkImages(plan: Plan, images: Images): void {
  const missing = plan.items.filter((it) => {
    if (usesTextCard(it, images)) return false
    const m = images[it.id]
    const c = m?.cands[m.pick]
    return !c || !!c.error || !c.mode
  })
  if (missing.length) throw new Error(`这些物品还没有图：${missing.map((it) => it.id).join('、')}，先跑 hd_items`)
}

export function boardData(plan: Plan, tl: Timeline, images: Images): BoardData {
  const cv = canvasOf(plan)
  const color = new Map(plan.tiers.map((t) => [t.name, t.color]))
  const art = new Map(
    plan.items.map((it) => {
      if (usesTextCard(it, images)) return [it.id, { src: textCard(it.name, color.get(it.tier) ?? '#FFFFFF'), mode: 'none' }]
      const c = images[it.id]!.cands[images[it.id]!.pick]!
      return [it.id, { src: c.src, mode: c.mode! }]
    })
  )
  const picked = (id: string) => art.get(id)!
  const cards = plan.items.filter((it) => picked(it.id).mode === 'none').length
  const style = plan.card_style ?? 'auto'
  return {
    W: cv.w,
    H: cv.h,
    tiers: plan.tiers.map((t) => ({ name: t.name, color: t.color, text: t.text ?? '#111' })),
    items: tl.items.map((it) => ({ ...it, src: picked(it.id).src, cut: picked(it.id).mode! })),
    subs: tl.shots.flatMap((s) => s.subs.map((x) => ({ s: round3(s.start + x.s / 1000), e: round3(s.start + x.e / 1000), t: x.t }))),
    showName: plan.show_name !== false,
    allCards: style === 'all' || (style === 'auto' && plan.items.length > 0 && cards * 2 >= plan.items.length),
    title: plan.show_title === false ? '' : plan.title,
    ...(plan.end_title ? { endTitle: { text: plan.end_title.text, start: Math.max(0, tl.total - plan.end_title.seconds), end: tl.total } } : {}),
  }
}

const round3 = (v: number) => Math.round(v * 1000) / 1000

export interface RenderState {
  /** 当前这版成片的分段（hd_render 每次按最新 plan 重算）。 */
  current?: { key: string; chunks: Array<{ id: string; t0: number; dur: number; sha: string; text: string }> }
  /** 录好的段，按页面 sha 缓存：同样的画面不重录。video 是录制服务回的 webm（VP9）。 */
  done: Record<string, { video: string; boot: number; at: string }>
  failed: Record<string, string>
  /** 每段录制失败过几次（按页面 sha）。 */
  attempts?: Record<string, number>
  /** plan.bgm 对应的曲目（hd_render 时查曲库）；换了 bgm_id 要重新 hd_render 才更新。 */
  bgm?: BgmTrack
}
export const loadRender = (): RenderState => ({ done: {}, failed: {}, ...readJson<RenderState>(FILES.render) })

/** 当前进度：每轮对话前由 hook 交给模型，hd_status 也返回它。 */
export function status(recording: Set<string>, voicing = false): { summary: string; next: string } {
  const lines: string[] = []
  const vo = voiceover()
  if (!vo) return { summary: `还没有口播稿（${FILES.script} 的「## 口播稿」）`, next: '确认题目和稿子；涉及真实事件先 hd_research 查资料；代写的稿子写完把全文贴给用户确认' }
  lines.push(`口播稿 ${[...vo].length} 字${exists(FILES.research) ? '；已查资料' : ''}`)
  if (!exists(FILES.plan)) return { summary: lines.join('；'), next: '按 tier-list skill（SKILL.md）里的格式写 plan.json，再 hd_lint' }
  let plan: Plan
  try {
    plan = loadPlan()
  } catch (e) {
    return { summary: lines.join('；'), next: (e as Error).message }
  }
  const { errors } = lint(plan)
  lines.push(`plan：${plan.items.length} 个物品、${plan.shots.length} 镜${errors.length ? `，${errors.length} 处错误` : ''}`)
  if (errors.length) return { summary: lines.join('；'), next: '改 plan.json 直到 hd_lint 零错误' }
  const cache = loadTts()
  const voiced = plan.voiceover_url
    ? alignFresh(plan)
      ? plan.shots.length
      : 0
    : plan.voice
      ? plan.shots.filter((s) => cache[s.id]?.sha === shotSha(s, plan.voice!)).length
      : 0
  lines.push(plan.voiceover_url ? `上传口播${voiced ? '已对齐' : '未对齐'}` : `配音 ${voiced}/${plan.shots.length} 镜${voicing ? '（后台配音中）' : ''}`)
  const images = loadImages()
  const withImg = plan.items.filter((it) => usesTextCard(it, images) || images[it.id]?.cands[images[it.id]!.pick]?.mode).length
  const texts = plan.items.filter((it) => usesTextCard(it, images)).length
  lines.push(`物品图 ${withImg}/${plan.items.length}${texts ? `（其中 ${texts} 个是文字卡片）` : ''}`)
  const r = loadRender()
  const chunks = r.current?.chunks ?? []
  if (chunks.length) {
    const done = chunks.filter((c) => r.done[c.sha]).length
    const rec = chunks.filter((c) => recording.has(c.sha)).length
    lines.push(`成片 ${done}/${chunks.length} 段已录好${rec ? `，${rec} 段录制中` : ''}`)
  }
  const next =
    voiced < plan.shots.length && (plan.voiceover_url || !plan.voice)
      ? plan.voiceover_url
        ? 'hd_align 把上传的口播对到分镜上'
        : '把建项目时选的音色写进 plan.json 的 voice；没有就调 show_voice_picker 让用户选'
      : withImg < plan.items.length
        ? 'hd_items 搜图（同时在后台配音），逐行检查联系表；出选图卡前 hd_tts 取配音结果'
        : voiced < plan.shots.length
          ? 'hd_tts 配音（或取后台配音的结果）'
        : needsNewCard()
          ? NEW_CARD_NEXT
          : !chunks.length
          ? texts === plan.items.length
            ? '全部是文字卡片，不用配图确认：hd_preview 自查后 hd_render'
            : 'hd_pick_card 出选图卡让用户点图确认，出卡片后结束本轮；用户确认后 hd_preview 自查再 hd_render'
          : chunks.every((c) => r.done[c.sha])
            ? '成片已发布'
            : 'hd_render 等录制完成'
  return { summary: lines.join('；'), next }
}
