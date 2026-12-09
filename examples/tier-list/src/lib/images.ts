/** 物品图：搜图 → 浏览器里抠图打分 → 联系表 → 选图。结果记在 gen/images.json。 */

import { createHash } from 'node:crypto'
import { readFileSync, rmSync, statSync } from 'node:fs'
import { dirname, extname } from 'node:path'
import { ossUploadPresign, webImageSearch } from 'huasheng-flow-sdk'
import { abs, FILES, readJson, writeFile, writeJson } from './files.ts'
import { consoleData, mediaUrl, record } from './gateway.ts'
import { extractFrames } from './recording-frames.ts'
import { candsAllPage, candsPage, itemsSheetPage, SHEET_TRIES, verifyPage, type CandInfo, type CandResult, type SheetItem } from './pages.ts'
import type { Item, Plan } from './plan.ts'

export const N_CANDS = 8
const SHEET_ROWS = 10
const LOCAL_IMAGE_MAX = 400_000

export interface Cand extends CandResult {
  /** 搜到的原图地址。 */
  url: string
  /** 浏览器实际加载的地址（图床缩到 512px 的版本，或自备图）。 */
  src: string
  title?: string
}

export interface ItemImages {
  query: string
  cands: Cand[]
  pick: number
  /** 人工 / 模型看过图改选过：全量 force 重搜不碰它。 */
  picked?: boolean
}

export type Images = Record<string, ItemImages>

export const loadImages = (): Images => readJson<Images>(FILES.images) ?? {}
export const saveImages = (m: Images) => writeJson(FILES.images, m)

/** 图床（i*.hdslb.com/bfs）的图缩到最长边 512 再用：省流量，抠图结果也稳定。 */
function variant(url: string, w?: number, h?: number): string {
  if (!/^https?:\/\/[^/]*hdslb\.com\/bfs\//.test(url) || url.includes('@')) return url
  if (!w || !h || Math.max(w, h) <= 512) return url
  return `${url}@${w >= h ? '512w' : '512h'}.webp`
}

/** 自备图：https 地址直接用；项目里的文件内联成 data URI（会进每一段录制页面，所以限制大小）。 */
function ownImage(it: Item): Cand {
  const ref = it.image!
  if (/^https:\/\//.test(ref)) return { url: ref, src: ref }
  const p = abs(ref)
  const size = statSync(p, { throwIfNoEntry: false })?.size
  if (size === undefined) throw new Error(`物品 ${it.id} 的 image 文件不存在：${ref}`)
  if (size > LOCAL_IMAGE_MAX) throw new Error(`物品 ${it.id} 的 image 有 ${(size / 1e3).toFixed(0)}KB，超过 ${LOCAL_IMAGE_MAX / 1e3}KB：先压缩或换成 https 地址`)
  const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' }[extname(p).toLowerCase()]
  if (!mime) throw new Error(`物品 ${it.id} 的 image 只支持 png / jpg / webp / gif`)
  return { url: ref, src: `data:${mime};base64,${readFileSync(p).toString('base64')}` }
}

export async function searchCands(it: Item, signal?: AbortSignal): Promise<Cand[]> {
  if (it.image) return [ownImage(it)]
  // 搜图是单独的 web_image_search，结果的 image.url 是转存过的图片地址
  const r = await webImageSearch({ query: truncate(it.query!), count: N_CANDS }, { signal })
  const seen = new Set<string>()
  const out: Cand[] = []
  for (const x of r.results ?? []) {
    const u = x.image?.url
    if (!u || seen.has(u)) continue
    seen.add(u)
    out.push({ url: u, src: variant(u, x.image?.width, x.image?.height), title: (x.title ?? '').slice(0, 40) })
  }
  return out.slice(0, N_CANDS)
}

/** 上游 query 最多 72 个显示宽度（汉字算 2），超出截掉。 */
export function truncate(q: string, max = 72): string {
  let w = 0
  let out = ''
  for (const c of q.trim()) {
    const cw = c.codePointAt(0)! > 0x2e7f ? 2 : 1
    if (w + cw > max) break
    w += cw
    out += c
  }
  return out
}

export interface SheetOut {
  file: string
  url: string
}

/** 已分析过的候选：页面只处理选中的那张，其余照抄这些标签。 */
const infoOf = (m: ItemImages): CandInfo[] => m.cands.map((c) => ({ mode: c.mode, why: c.why, score: c.score, untested: c.untested, error: c.error }))
const analyzed = (m: ItemImages) => m.cands.every((c) => c.mode || c.error)

/**
 * 联系表页面要录多久（秒）。录制服务按这个时长实录，录短了页面没准备好要翻倍重录，录长了每次都白等。
 * 新候选每张缩小后判断类型（轻），每个物品真处理 1~SHEET_TRIES 张（重）；分析过的物品只处理选中的一张。
 * 2026-11-24 本机降速 4 倍实测：火锅 7 物品 49 候选约 4~12s，短剧 10 物品 80 候选约 4~6s；云端更慢，没准备好时 recordUntil 会翻倍重录一次。
 */
export function sheetSeconds(items: Array<{ cands: unknown[]; info?: unknown }>): number {
  let s = 4
  for (const it of items) s += it.info ? 0.5 : 0.5 + it.cands.length * 0.03
  return Math.min(30, Math.max(6, Math.ceil(s)))
}

/** 给这些物品画联系表并拿回抠图结果，按 SHEET_ROWS 个物品一页、并发录。未分析过的候选在这一步定下类型，选中的那张真抠。 */
export async function runSheets(plan: Plan, images: Images, signal?: AbortSignal): Promise<SheetOut[]> {
  const rows = plan.items.filter((it) => images[it.id]?.cands.length)
  const pages: Array<typeof rows> = []
  for (let i = 0; i < rows.length; i += SHEET_ROWS) pages.push(rows.slice(i, i + SHEET_ROWS))
  const out = await Promise.all(
    pages.map(async (page, pi) => {
      const sheet: SheetItem[] = page.map((it) => {
        const m = images[it.id]!
        return {
          id: it.id,
          name: it.name,
          tier: it.tier,
          cands: m.cands.map((c) => c.src),
          ...(analyzed(m) ? { info: infoOf(m), pick: m.pick } : {}),
        }
      })
      const { html, w, h } = itemsSheetPage(sheet)
      const file = `${FILES.qa}/items-${pi + 1}.png`
      const res = await recordUntil<{ ms: number; items: Record<string, { pick: number; cands: CandResult[] }> }>(html, w, h, 'items', file, signal, sheetSeconds(sheet))
      for (const it of page) {
        const r = res.data.items[it.id]
        if (!r) continue
        const m = images[it.id]!
        // 页面只回传处理过的候选，没处理的是空对象：保留原来的分析结果
        m.cands = m.cands.map((c, i) => ({ ...c, ...r.cands[i] }))
        if (!m.picked) m.pick = r.pick
      }
      return { file, url: res.url }
    })
  )
  return out
}

export async function runCands(it: Item, m: ItemImages, show: number[], signal?: AbortSignal): Promise<SheetOut> {
  const title = `${it.name}（→ ${it.tier}）  回复序号选图；都不行就说「重搜」`
  const { html, w, h } = candsPage({ id: it.id, name: it.name, tier: it.tier, title, cands: m.cands.map((c) => c.src), modes: m.cands.map((c) => c.mode ?? 'none'), pick: m.pick }, show)
  const file = `${FILES.qa}/cands_${it.id}.png`
  const res = await recordUntil(html, w, h, 'cands', file, signal)
  return { file, url: res.url }
}

/** 全部物品候选的总拼图（出片前给用户做固定确认）：每行一个物品，当前选用在第一格。 */
export async function runCandsAll(plan: Plan, images: Images, signal?: AbortSignal): Promise<SheetOut> {
  const rows = plan.items.filter((it) => images[it.id]?.cands.length)
  if (!rows.length) throw new Error('还没有任何物品候选：先跑 hd_items')
  const sheet: SheetItem[] = rows.map((it) => {
    const m = images[it.id]!
    return { id: it.id, name: it.name, tier: it.tier, cands: m.cands.map((c) => c.src), info: infoOf(m), pick: m.pick }
  })
  const { html, w, h } = candsAllPage(sheet)
  // 物品多时拼图上的图也多，页面加载慢一点，给足时长
  const file = `${FILES.qa}/cands_all.png`
  const res = await recordUntil(html, w, h, 'cands_all', file, signal, Math.max(5, rows.length / 4))
  return { file, url: res.url }
}

/** 项目里的 PNG 上传成可以发给用户看的地址（预签名读取地址，24 小时有效）。录制服务不再返回截图地址，这里补上。 */
async function publishImage(rel: string, signal?: AbortSignal): Promise<string> {
  const bytes = readFileSync(abs(rel))
  const signed = await ossUploadPresign(
    { size: bytes.length, md5: createHash('md5').update(bytes).digest('hex'), file_name: rel.split('/').pop(), content_type: 'image/png', expire_seconds: 86400 },
    { signal }
  )
  const res = await fetch(signed.upload_url, { method: 'PUT', headers: signed.headers, body: bytes, signal, redirect: 'error' })
  if (!res.ok) throw new Error(`上传截图失败：HTTP ${res.status}`)
  return signed.url
}

/**
 * 录一张截图：页面准备好后在 console 打 HDLOG <tag>。截图时刻固定，页面没准备好就把时长加倍重来一次。
 * boot 是首次尝试的页面时长（秒）；图多的拼图要加载更久。
 * 录制服务只回 webm：截图用平台 ffmpeg 从视频里截到 file（项目相对路径），再上传一份给用户看。
 */
export async function recordUntil<T = unknown>(html: string, w: number, h: number, tag: string, file: string, signal?: AbortSignal, boot?: number): Promise<{ data: T; png: Uint8Array; url: string }> {
  // 录制尺寸要是偶数（VP9 编码）
  const even = (n: number) => Math.ceil(n / 2) * 2
  let duration = boot ?? 5
  for (let attempt = 0; attempt < 2; attempt++) {
    const at = duration - 0.4
    const fps = 5
    const r = await record(html, { width: even(w), height: even(h), duration, fps }, signal)
    const data = consoleData<T & { ms?: number; at?: number }>(r.console, tag)
    const ready = data && (data.at ?? data.ms ?? 0) < at * 1000 - 200
    if (data && ready && r.video) {
      // 截图时刻不超过实际录到的最后一帧
      const t = r.duration ? Math.max(0, Math.min(at, r.duration - 1.5 / r.fps)) : at
      const name = file.split('/').pop()!.replace(/\.png$/, '')
      const [shot] = await extractFrames(mediaUrl(r.video), name, [t], r.fps, { signal }, { dir: dirname(file) })
      const png = new Uint8Array(readFileSync(abs(shot!)))
      // 截图在这次调用独占的子目录里：写到调用方要的固定文件名，再删掉那个子目录
      writeFile(file, png)
      rmSync(abs(dirname(shot!)), { recursive: true, force: true })
      return { data, png, url: await publishImage(file, signal) }
    }
    if (attempt === 1) throw new Error(`录制页面在 ${duration}s 内没有准备好（console：${r.console.slice(-3).join(' | ').slice(0, 300) || '无输出'}）`)
    duration *= 2
  }
  throw new Error('unreachable')
}

/** 选中的图还没真抠过的物品（用户在选图卡上换成了「可抠(未试)」的图）。 */
export function untestedPicks(plan: Plan, images: Images): string[] {
  return plan.items
    .filter((it) => {
      if (it.card === 'text') return false
      const c = images[it.id]?.cands[images[it.id]!.pick]
      return !!c && !c.error && !!c.untested
    })
    .map((it) => it.id)
}

/**
 * 出片、自查前把还没真抠过的选用图真抠一次，写回 images.json：录制页面复现抠图时方式必须和记下的一致，否则整段报错。
 * 抠坏了就记成卡片（mode none + 原因），选用不变。只回传 console，不截图、不上传。返回改成卡片的物品名。
 */
export async function verifyPicks(plan: Plan, images: Images, signal?: AbortSignal): Promise<string[]> {
  const ids = untestedPicks(plan, images)
  if (!ids.length) return []
  const srcs = ids.map((id) => images[id]!.cands[images[id]!.pick]!.src)
  const html = verifyPage(srcs)
  let duration = Math.min(40, Math.max(6, Math.ceil(3 + ids.length * 1.5)))
  let data: { res: CandResult[] } | undefined
  for (let attempt = 0; attempt < 2 && !data; attempt++) {
    const r = await record(html, { width: 320, height: 180, duration, fps: 5 }, signal)
    data = consoleData<{ res: CandResult[] }>(r.console, 'verify')
    duration *= 2
  }
  if (!data) throw new Error(`选用图抠图检查在 ${duration / 2}s 内没跑完：再调一次；还不行就让用户换成标「透明图 / 已抠图 / 卡片」的候选`)
  const carded: string[] = []
  ids.forEach((id, k) => {
    const m = images[id]!
    const r = data!.res[k]
    if (!r) return
    m.cands[m.pick] = { ...m.cands[m.pick]!, ...r, untested: false }
    if (r.mode === 'none' || r.error) carded.push(plan.items.find((it) => it.id === id)!.name)
  })
  saveImages(images)
  return carded
}
