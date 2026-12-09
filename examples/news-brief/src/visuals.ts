/**
 * 画面：每个分镜一页 1080×1920 的 html，录成视频。三种版式：开场（栏目片头）、新闻（配图 + 标题 + 字幕 + 来源）、结尾。
 * - 版式写死在这里，每期一样；agent 不写 html
 * - 每个分镜一个画面（新闻图 / 素材视频 / 搜图），见下方「素材」
 * - 图片下载到 clips/ 由页面相对引用，录制时不用联网；素材视频在时间线素材轨上，从 html 的透明窗口透出来
 * - 布局：顶部 15%（0–288）只放背景，留给平台界面；来源说明沉底
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { materialSearch, webImageSearch } from 'huasheng-flow-sdk'
import type { Host } from './host.ts'
import type { Story } from './news.ts'
import { type Clip, type Doc, htmlFile, mediaUrl, PANEL, projectDir, unsigned } from './project.ts'
import { defaultColumn, type Section, sectionLine, WINDOW_WORD } from './sections.ts'
import { breakLines, coverItemPx, HEADLINE, layoutCheckScript, SUBTITLE } from './lines.ts'

const C = { bg: '#0a0c10', panel: '#151922', accent: '#ff5a36', text: '#f5f6f8', sub: '#c9ced8', muted: '#8a93a6' }
const FONT = `"PingFang SC", "Noto Sans CJK SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif`

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const pad2 = (n: number) => String(n).padStart(2, '0')
const pct = (v: number) => `${(v * 100).toFixed(1)}%`

/** 「2026-12-04」→「12月4日 周五」 */
export function dateLabel(iso: string): string {
  const wd = '日一二三四五六'[new Date(`${iso}T12:00:00Z`).getUTCDay()]
  const [, m, day] = iso.split('-').map(Number)
  return `${m}月${day}日 周${wd}`
}

/** 北京时间的今天，YYYY-MM-DD。 */
export function todayBeijing(): string {
  return new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)
}

// ── 栏目 ──

export { defaultColumn, type Section, sectionWord } from './sections.ts'

const columnOf = (doc: Doc) => doc.column ?? defaultColumn(doc.section ?? 'tech')

/** 封面大字：「快报」两个字用强调色；字号按字数缩，一行放下。 */
/**
 * 封面标题。一行放得下（字号不用缩到 maxPx 以下）就一行；放不下且以「资讯快报 / 快报」这类收尾的，
 * 把收尾词换到第二行，两行字号一样大，不把一整行挤满。
 */
function titleHtml(t: string, maxPx: number, width: number): { html: string; px: number; lines: 1 | 2 } {
  const fit = (n: number) => Math.min(maxPx, Math.floor(width / Math.max(n, 1)))
  const m = t.match(/^(.*?)((?:资讯)?(?:快报|速报|早报|晚报))$/)
  const n = [...t].length
  // 「资讯快报」这类四字收尾一律换行；只有「快报」两字时，一行挤到 120px 以下才换
  if (m && m[1] && fit(n) < maxPx && ([...m[2]!].length >= 4 || fit(n) < 120)) {
    const px = fit(Math.max([...m[1]].length, [...m[2]!].length))
    return { px, lines: 2, html: `${esc(m[1])}<br>${tail(m[2]!)}` }
  }
  return { px: fit(n), lines: 1, html: m ? `${esc(m[1]!)}${tail(m[2]!)}` : esc(t) }
}
/** 收尾词里「快报」这类用主题色。 */
const tail = (w: string) => w.replace(/(快报|速报|早报|晚报)$/, '<em>$1</em>')

// ── 素材 ──
//
// 每个分镜一个画面：
// - 新闻第一镜用「新闻图」：原文页的 og:image（最准），取不到再按 image_query 搜图
// - 之后每镜按分镜的 shot（画面描述）在花生素材库找视频，不够再搜图；多余的候选留作备选
// - 每个画面都要 agent 看过（review_media）才能录：水印、人物、主题、时效
// - 素材视频放在时间线的素材轨上，html 在对应位置留透明窗口；图片直接画进 html，带推拉动画

/** 裁掉的比例（0～0.4）：去角落水印、去黑边。 */
export interface Cut {
  left: number
  right: number
  top: number
  bottom: number
}

export interface PoolImage {
  file: string
  /** article：原文页的配图；search：搜图得到 */
  from: 'article' | 'search'
  page?: string
  /** 图片发布时间（Unix 毫秒），搜图才有 */
  date?: number
}

export interface StoryPool {
  /** 按这个词搜的图；新闻的 image_query 变了就重备。 */
  query: string
  images: PoolImage[]
  error?: string
}

export type ShotMedia =
  | { kind: 'image'; file: string; from: 'article' | 'search' | 'pool'; query?: string; page?: string; date?: number; cut?: Cut }
  | { kind: 'video'; src: string; clip_uuid: string; query: string; description?: string; duration: number; cover?: string; cut?: Cut }

/** 没选中的候选：图片只记地址，选中时再下载。 */
export type Alt =
  | { kind: 'video'; src: string; clip_uuid: string; query: string; description?: string; duration: number; cover?: string }
  | { kind: 'image'; url: string; query: string; page?: string; date?: number }
  | { kind: 'pool'; index: number }

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
/** 常带水印或是转载拼图的站点 */
const BLOCK_SITES = ['mp.weixin.qq.com', 'weixin.qq.com', 'sohu.com', 'toutiao.com', 'baijiahao.baidu.com']
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36'

const timeout = (ms: number, signal?: AbortSignal) => AbortSignal.any([AbortSignal.timeout(ms), ...(signal ? [signal] : [])])

/** 下载一张图到 <dir>/<name>.<ext>，返回相对 projectDir 的路径；太小、不是图片、下载失败都抛错。 */
async function download(url: string, dir: 'clips' | 'review', name: string, signal?: AbortSignal, referer?: string, minBytes = 30_000): Promise<string> {
  const res = await fetch(url, { signal: timeout(15_000, signal), headers: { 'user-agent': UA, ...(referer ? { referer } : {}) } })
  const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim()
  if (!res.ok || !EXT[type]) throw new Error(`下载失败（${res.status} ${type}）`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length < minBytes || buf.length > 15_000_000) throw new Error(`图片太小或太大（${buf.length} 字节）`)
  mkdirSync(join(projectDir, dir), { recursive: true })
  const file = `${name}.${EXT[type]}`
  writeFileSync(join(projectDir, dir, file), buf)
  return `${dir}/${file}`
}

/** 原文页的 og:image / twitter:image。 */
async function articleImage(pageUrl: string, signal?: AbortSignal): Promise<string | undefined> {
  try {
    const res = await fetch(pageUrl, { signal: timeout(10_000, signal), headers: { 'user-agent': UA } })
    if (!res.ok) return undefined
    const html = (await res.text()).slice(0, 300_000)
    const metas = html.match(/<meta[^>]+>/gi) ?? []
    for (const key of ['og:image', 'twitter:image', 'twitter:image:src']) {
      const tag = metas.find((m) => new RegExp(`(property|name)=["']${key}["']`, 'i').test(m))
      const content = tag?.match(/content=["']([^"']+)["']/i)?.[1]
      if (content) return new URL(content.replace(/&amp;/g, '&'), pageUrl).href
    }
  } catch {}
  return undefined
}

/** 搜图，返回候选地址（大图优先，排除常带水印的站点）。 */
async function searchImageHits(query: string, signal?: AbortSignal): Promise<Array<{ url: string; page?: string; date?: number }>> {
  const hits: Array<{ url: string; page?: string; date?: number }> = []
  for (const size of ['xlarge', 'large'] as const) {
    try {
      const r = await webImageSearch({ query, count: 10, image_ratio: 'landscape', image_size: size, safe_search: true, block_sites: BLOCK_SITES }, { signal })
      for (const h of r.results) if ((h.image.width ?? 1000) >= 700 && !hits.some((x) => x.url === h.image.url)) hits.push({ url: h.image.url, page: h.url, date: h.date })
    } catch {}
    if (hits.length >= 4) break
  }
  return hits
}

/** 给一条新闻备图池：原文配图 + 搜到的几张。 */
export async function prepareStoryPool(no: number, story: Story, signal?: AbortSignal): Promise<StoryPool> {
  const pool: StoryPool = { query: story.image_query, images: [] }
  const og = await articleImage(story.url, signal)
  if (og) {
    try {
      pool.images.push({ file: (await download(og, 'clips', `story-${no}-a`, signal, story.url)).slice('clips/'.length), from: 'article', page: story.url })
    } catch {}
  }
  for (const hit of await searchImageHits(story.image_query, signal)) {
    if (pool.images.length >= 4) break
    try {
      pool.images.push({ file: (await download(hit.url, 'clips', `story-${no}-${pool.images.length}`, signal)).slice('clips/'.length), from: 'search', page: hit.page, date: hit.date })
    } catch (err) {
      pool.error = (err as Error).message
    }
  }
  if (!pool.images.length) pool.error ??= '没有搜到可用的图'
  else delete pool.error
  return pool
}

export const poolReady = (pool: StoryPool | undefined, story: Story) =>
  !!pool && pool.query === story.image_query && pool.images.every((i) => existsSync(join(projectDir, 'clips', i.file)))

/** 素材库的候选视频：长度够的前几条。 */
export async function videoCandidates(query: string, story: Story, seconds: number, exclude: string[], signal?: AbortSignal): Promise<Alt[]> {
  const r = await materialSearch(
    {
      query,
      top_k: 12,
      duration_ms: Math.round(seconds * 1000),
      requirement: `给新闻「${story.headline}」配画面：要和「${query}」直接相关的实拍或产品画面；不要人物访谈和对着镜头讲话、不要纯 logo 或文字页、不要带字幕或水印`,
      ...(exclude.length ? { exclude_clip_uuids: exclude.slice(-50) } : {}),
    },
    { signal }
  )
  return r.candidates
    .filter((c) => c.clip_id && c.video_url && c.duration_ms >= seconds * 1000)
    .slice(0, 5)
    .map((c) => ({ kind: 'video', src: mediaUrl(unsigned(c.video_url)), clip_uuid: c.clip_id, query, description: c.description, duration: c.duration_ms / 1000, cover: c.cover_url }))
}

/** 搜图候选（不下载）。 */
export async function imageCandidates(query: string, signal?: AbortSignal): Promise<Alt[]> {
  return (await searchImageHits(query, signal)).slice(0, 4).map((h) => ({ kind: 'image', url: h.url, query, page: h.page, date: h.date }))
}

/** 把候选变成这一镜的画面：图片下载进 clips/。 */
export async function takeAlt(alt: Alt, clipId: number, pool: PoolImage[], signal?: AbortSignal): Promise<ShotMedia> {
  if (alt.kind === 'video') return { ...alt }
  if (alt.kind === 'pool') {
    const p = pool[alt.index % Math.max(pool.length, 1)]
    if (!p) throw new Error('这条新闻没有备到图')
    return { kind: 'image', file: p.file, from: 'pool', page: p.page, date: p.date }
  }
  const file = await download(alt.url, 'clips', `shot-${clipId}-${Date.now() % 100000}`, signal)
  return { kind: 'image', file: file.slice('clips/'.length), from: 'search', query: alt.query, page: alt.page, date: alt.date }
}

/** 给 agent 看的缩略图：图片就是它本身；视频取素材库的封面。返回相对项目目录的路径。 */
export async function thumbOf(m: ShotMedia, clipId: number, signal?: AbortSignal): Promise<string | undefined> {
  if (m.kind === 'image') return `clips/${m.file}`
  if (!m.cover) return undefined
  try {
    return await download(m.cover, 'review', `clip-${clipId}-${m.clip_uuid.slice(0, 8)}`, signal, undefined, 2_000)
  } catch {
    return undefined
  }
}

const day = (ms?: number) => (ms ? new Date(ms + 8 * 3600_000).toISOString().slice(0, 10) : undefined)

/** 给模型看的一句话说明：来源、内容、发布时间。 */
export function describeMedia(m: ShotMedia | Alt | undefined): string {
  if (!m) return '无'
  if (m.kind === 'video') return `素材库视频：${m.description ?? m.query}`
  if (m.kind === 'pool') return `这条新闻图池里的第 ${m.index + 1} 张`
  const when = day(m.date) ? `，发布于 ${day(m.date)}` : ''
  if (m.kind === 'image' && 'from' in m) {
    if (m.from === 'article') return `新闻原文配图（${m.page ?? ''}）`
    if (m.from === 'pool') return `这条新闻图池里的图${when}`
  }
  return `搜图「${m.query}」${when}${m.page ? `，来自 ${new URL(m.page).hostname}` : ''}`
}

// ── 版式 ──

const BASE = `
html, body { margin: 0; width: 1080px; height: 1920px; overflow: hidden; background: ${C.bg}; color: ${C.text}; font-family: ${FONT}; }
* { box-sizing: border-box; }
.bgglow { position: absolute; inset: 0; background: radial-gradient(1200px 900px at 50% -10%, #1d2433 0%, ${C.bg} 60%); }
.brand { position: absolute; left: 48px; top: 316px; display: flex; align-items: center; gap: 18px; font-size: 34px; font-weight: 700; letter-spacing: 2px; }
.brand i { width: 14px; height: 40px; background: var(--accent); border-radius: 3px; }
.brand .date { font-weight: 400; color: ${C.muted}; font-size: 30px; letter-spacing: 0; }
.sub { position: absolute; left: 60px; right: 60px; top: 1420px; height: 260px; text-align: center; font-size: 50px; line-height: 1.45; color: ${C.text}; font-weight: 500; text-shadow: 0 2px 12px rgba(0,0,0,.6);
  opacity: 0; animation: fade .25s ease-out forwards; }
.ln { white-space: nowrap; }
.note { position: absolute; left: 60px; right: 60px; bottom: 80px; font-size: 28px; color: ${C.muted}; }
@keyframes fade { to { opacity: 1; } }
@keyframes up { from { opacity: 0; transform: translateY(36px); } to { opacity: 1; transform: none; } }
`

let ACCENT = '#ff5a36'
const page = (css: string, body: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><style>:root { --accent: ${ACCENT}; }${BASE}${css}</style></head><body><div class="bgglow"></div>${body}${layoutCheckScript}</body></html>`

/** 这一句的字幕：断好行，录制时页面实测。 */
const subHtml = (doc: Doc, text: string) => `<div class="sub" data-check="字幕" data-lines="${SUBTITLE.lines}">${linesHtml(text, SUBTITLE, protectedWords(doc))}</div>`

/** 入场动画只在一段的第一个分镜播；后面的分镜直接是最终状态，接起来不闪。 */
const enter = (first: boolean, delay: number) => (first ? `opacity:0;animation:up .6s ease-out ${delay}s forwards;` : '')
/**
 * 开场是成片的第一帧，分享出去时被当成封面：一开始就要整页可见，不做淡入。
 * 只给「快报」底下一道主题色的线从左往右画出来，第一帧缺了也不影响读。
 */
const OPEN_MOTION = `
.big em { background: linear-gradient(var(--accent), var(--accent)) no-repeat 0 96% / 0% 8%; animation: openline .7s cubic-bezier(.2,.7,.3,1) .3s forwards; }
@keyframes openline { to { background-size: 100% 8%; } }
`

function openPage(doc: Doc, clip: Clip, first: boolean): string {
  const stories = doc.stories ?? []
  const host = doc.host
  const list = stories
    .map((s, i) => {
      // 长一点的标题把这一条的字缩小（最小 34px），保证一行放下
      const px = coverItemPx(s.headline)
      return `<li style="font-size:${px}px"><b>${pad2(i + 1)}</b><span data-check="片头第 ${i + 1} 条" data-lines="1">${linesHtml(s.headline, { em: (960 - 56 - 60) / px, lines: 1 }, [...protectedWords(doc), s.keyword ?? ''])}</span></li>`
    })
    .join('')
  const css = `
.big { position: absolute; left: 60px; right: 60px; top: 400px; font-weight: 800; letter-spacing: 4px; line-height: 1.05; white-space: nowrap; }
.big em { font-style: normal; color: var(--accent); }
.meta { position: absolute; left: 64px; top: 590px; font-size: 40px; color: ${C.sub}; }
.host { color: var(--accent); }
ol { position: absolute; left: 60px; right: 60px; top: 720px; margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 22px; }
li { display: flex; gap: 24px; align-items: baseline; font-size: 42px; line-height: 1.3; padding: 22px 28px; background: ${C.panel}; border-radius: 16px; }
li b { color: var(--accent); font-size: 36px; flex: none; }
li span { flex: 1; min-width: 0; }
`
  const t = titleHtml(columnOf(doc), 150, 960)
  // 两行标题整体上移，下面的日期和列表顺延
  const top = t.lines === 2 ? 270 : 400
  const below = top + Math.round(t.px * 1.05 * t.lines)
  return page(
    css + `.big { top: ${top}px; } .meta { top: ${below + 30}px; } ol { top: ${below + 150}px; }` + (first ? OPEN_MOTION : '.big em { background: linear-gradient(var(--accent), var(--accent)) no-repeat 0 96% / 100% 8%; }'),
    `<div class="big" style="font-size:${t.px}px">${t.html}</div>
<div class="meta">${esc(dateLabel(doc.issueDate ?? todayBeijing()))} · ${WINDOW_WORD[doc.window ?? 'day'].now} ${stories.length} 件事${host && !columnOf(doc).includes(host.name) ? ` · <span class="host">${esc(host.name)}</span>` : ''}</div>
<ol>${list}</ol>
${subHtml(doc, clip.text)}`
  )
}

function closePage(doc: Doc, clip: Clip, first: boolean, host?: Host): string {
  const css = `
.big { position: absolute; left: 0; right: 0; top: 620px; text-align: center; font-size: 132px; font-weight: 800; letter-spacing: 6px; }
.big em { font-style: normal; color: var(--accent); }
.line { position: absolute; left: 0; right: 0; top: 830px; text-align: center; font-size: 44px; color: ${C.sub}; }
.host { position: absolute; left: 0; right: 0; top: 920px; text-align: center; font-size: 48px; color: var(--accent); font-weight: 700; }
`
  return page(
    css,
    `<div class="brand"><i></i>${esc(columnOf(doc))}<span class="date">${esc(dateLabel(doc.issueDate ?? todayBeijing()))}</span></div>
<div class="big" style="${enter(first, 0)}">明天<em>见</em></div>
<div class="line" style="${enter(first, 0.3)}">${WINDOW_WORD[doc.window ?? 'day'].every} ${doc.stories?.length ?? 5} 条，${sectionLine(doc.section ?? 'tech')}</div>
${host ? `<div class="host" style="${enter(first, 0.5)}">${esc(host.name)}</div>` : ''}
${subHtml(doc, clip.text)}`
  )
}

/** 图片的运动：每镜换一种，避免一路都是同一个推近。 */
const MOVES = [
  'from { transform: scale(1.0); } to { transform: scale(1.09); }',
  'from { transform: scale(1.09); } to { transform: scale(1.0); }',
  'from { transform: scale(1.08) translateX(-3%); } to { transform: scale(1.08) translateX(3%); }',
  'from { transform: scale(1.08) translateY(2.5%); } to { transform: scale(1.08) translateY(-2.5%); }',
]

/** 分节标题关键词的荧光笔：标题入场后划一下，同一条新闻后面的分镜直接画成划好的样子。 */
function keywordCss(first: boolean): string {
  return `.kw { background: linear-gradient(var(--accent), var(--accent)) no-repeat 0 92% / ${first ? '0%' : '100%'} 34%; padding: 0 4px; margin: 0 -4px; }
${first ? '.kw { animation: mk .55s cubic-bezier(.2,.7,.3,1) .9s forwards; } @keyframes mk { to { background-size: 100% 34%; } }' : ''}`
}

/** 一行里第一次出现的关键词包一层 span。 */
function markKeyword(line: string, keyword?: string): string {
  const i = keyword ? line.indexOf(keyword) : -1
  if (!keyword || i < 0) return esc(line)
  return `${esc(line.slice(0, i))}<span class="kw">${esc(keyword)}</span>${esc(line.slice(i + keyword.length))}`
}

/** 断好的行：每行一个 nowrap 的块；断不开（不该发生，写稿时已经检查过）就退回整句。 */
export function linesHtml(text: string, box: typeof HEADLINE, protect: string[], keyword?: string): string {
  const r = breakLines(text, box.em, box.lines, protect)
  const lines = 'lines' in r ? r.lines : [text]
  return lines.map((l) => `<div class="ln">${markKeyword(l, keyword)}</div>`).join('')
}

/** 不能在中间断开的词：所有新闻的关键词、来源、封面标题。 */
export const protectedWords = (doc: Doc) => [...(doc.stories ?? []).flatMap((s) => [s.keyword ?? '', s.source]), doc.column ?? ''].filter(Boolean)

function storyPage(doc: Doc, clip: Clip, no: number, first: boolean, index: number, seconds: number): string {
  const { css, body } = storyParts(doc, clip, no, first, index, seconds)
  return page(css, body)
}

function storyParts(doc: Doc, clip: Clip, no: number, first: boolean, index: number, seconds: number): { css: string; body: string; video: boolean } {
  const s = doc.stories![no - 1]!
  const n = doc.stories!.length
  const m = clip.media
  const { x, y, w, h } = PANEL
  // 视频镜：整页透明，窗口外用一圈超大阴影涂成底色，窗口是圆角的透明洞，下层素材轨的视频从这里透出来
  const video = m?.kind === 'video'
  const css = `
html, body { background: ${video ? 'transparent' : C.bg}; }
${video ? '.bgglow { display: none; }' : ''}
.pic { z-index: 1; } .brand, .num, .hl, .bar, .sub, .note { z-index: 2; }
.num { position: absolute; right: 48px; top: 316px; font-size: 34px; color: ${C.muted}; font-weight: 700; }
.num b { color: var(--accent); }
.pic { position: absolute; left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px; border-radius: 24px; overflow: hidden;
  ${video ? `box-shadow: 0 0 0 2400px ${C.bg};` : `background: ${C.panel};`} }
.pic img { width: 100%; height: 100%; object-fit: cover; animation: move ${seconds.toFixed(3)}s linear forwards; }
.pic .ph { width: 100%; height: 100%; display: grid; place-items: center; font-size: 320px; font-weight: 800; color: #232a38;
  background: linear-gradient(135deg, #1a2030, #10131a); }
@keyframes move { ${MOVES[index % MOVES.length]} }
${keywordCss(first)}
.hl { position: absolute; left: 60px; right: 60px; top: 1130px; font-size: 66px; line-height: 1.3; font-weight: 800; }
.bar { position: absolute; left: 60px; top: 1360px; width: 120px; height: 8px; background: var(--accent); border-radius: 4px; }
${progressCss(first)}
${first ? WIPE_CSS : ''}
`
  const cut = m?.kind === 'image' && m.cut ? `object-view-box: inset(${pct(m.cut.top)} ${pct(m.cut.right)} ${pct(m.cut.bottom)} ${pct(m.cut.left)});` : ''
  const inner = m?.kind === 'image' ? `<img src="${esc(m.file)}" style="${cut}">` : video ? '' : `<div class="ph">${pad2(no)}</div>`
  return {
    css,
    video,
    body: `<div class="brand"><i></i>${esc(columnOf(doc))}<span class="date">${esc(dateLabel(doc.issueDate ?? todayBeijing()))}</span></div>
<div class="num"><b>${pad2(no)}</b> / ${pad2(n)}</div>
${progressHtml(no, n)}
${first ? wipeHtml(no, n) : ''}
<div class="pic">${inner}</div>
<div class="hl" data-check="标题" data-lines="${HEADLINE.lines}" style="${enter(first, WIPE_S - 0.3)}">${linesHtml(s.headline, HEADLINE, [...protectedWords(doc), s.keyword ?? ''], s.keyword)}</div>
<div class="bar" style="${enter(first, WIPE_S + 0.15)}"></div>
${subHtml(doc, clip.text)}
<div class="note">来源：${esc(s.source)} · ${esc(s.published)}</div>`,
  }
}

// ── 新闻之间的分隔 ──
//
// 每条新闻第一镜开头，在标题区扫过一道主题色的色块，上面是大号序号「04 / 05」；色块向右收走，露出这条的标题。
// 只占标题区，素材画面从第一帧就在；新闻页顶部常驻一条分段进度条，当前这条亮着。压在这一镜开头，不加时长。

/** 色块收走、标题露出来的时刻（秒）。 */
const WIPE_S = 0.55

const WIPE_CSS = `
.hwipe { position: absolute; left: 48px; right: 48px; top: 1112px; height: 220px; z-index: 3; border-radius: 16px;
  background: var(--accent); color: #0a0c10; display: flex; align-items: center; gap: 18px; padding: 0 40px;
  clip-path: inset(0 100% 0 0 round 16px); animation: hwipe .85s cubic-bezier(.6,0,.3,1) forwards; }
.hwipe b { font-size: 150px; font-weight: 900; line-height: 1; letter-spacing: -4px; }
.hwipe small { font-size: 56px; font-weight: 700; opacity: .55; align-self: flex-end; margin-bottom: 38px; }
@keyframes hwipe { 0% { clip-path: inset(0 100% 0 0 round 16px); } 35%, 65% { clip-path: inset(0 0 0 0 round 16px); } 100% { clip-path: inset(0 0 0 100% round 16px); } }
`

function wipeHtml(no: number, n: number): string {
  return `<div class="hwipe"><b>${pad2(no)}</b><small>/ ${pad2(n)}</small></div>`
}

const progressCss = (first: boolean) => `
.prog { position: absolute; left: 48px; right: 48px; top: 268px; display: flex; gap: 10px; z-index: 2; }
.prog i { flex: 1; height: 8px; border-radius: 4px; background: #2a2f3a; }
.prog i.done { background: var(--accent); opacity: .45; }
.prog i.on { background: linear-gradient(var(--accent), var(--accent)) no-repeat 0 0 / ${first ? '0%' : '100%'} 100%, #2a2f3a; }
${first ? `.prog i.on { animation: progfill .5s ease-out ${WIPE_S + 0.2}s forwards; } @keyframes progfill { to { background-size: 100% 100%, auto; } }` : ''}
`

function progressHtml(no: number, n: number): string {
  return `<div class="prog">${Array.from({ length: n }, (_, i) => `<i class="${i + 1 < no ? 'done' : i + 1 === no ? 'on' : ''}"></i>`).join('')}</div>`
}

/** 写好这个分镜的 html，返回路径。 */
export function writeClipHtml(doc: Doc, clip: Clip, seconds: number): string {
  const same = doc.clips.filter((c) => c.part === clip.part)
  const index = same.findIndex((c) => c.id === clip.id)
  const first = index === 0
  ACCENT = doc.accent ?? '#ff5a36'
  let html: string
  if (clip.part === 'open') html = openPage(doc, clip, first)
  else if (clip.part === 'close') html = closePage(doc, clip, first, doc.host)
  else html = storyPage(doc, clip, clip.part, first, index, seconds)
  const file = join(projectDir, htmlFile(clip.id))
  writeFileSync(file, html)
  return file
}


// ── 一条新闻录一段 ──
//
// 一条新闻的几个分镜拼成一页录一次（html-to-video 按次计费）：每镜一个 section，只在自己的时间段里可见；
// 时间线上每镜仍是一个节点，src 都是这段录像，start 是这一镜在录像里的起点，看起来和逐镜录一样。
// 每镜的样式按 #s<i> 加前缀隔开；非第一镜只有字幕淡入和图片推拉两个动画，按起点加 animation-delay。

/** 把一段 css 拆成普通规则和 @keyframes（花括号配对）。 */
function splitCss(css: string): { rules: Array<[string, string]>; keyframes: Array<[string, string]> } {
  const rules: Array<[string, string]> = []
  const keyframes: Array<[string, string]> = []
  let i = 0
  while (i < css.length) {
    const open = css.indexOf('{', i)
    if (open < 0) break
    const head = css.slice(i, open).trim()
    let depth = 1, j = open + 1
    while (j < css.length && depth) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++ }
    const body = css.slice(open + 1, j - 1)
    if (head.startsWith('@keyframes')) keyframes.push([head.slice(10).trim(), body])
    else rules.push([head, body])
    i = j
  }
  return { rules, keyframes }
}

/** 一条新闻的录制页：返回文件和每镜在录像里的起点（秒）。 */
export function writeStoryHtml(doc: Doc, no: number): { file: string; offsets: Map<number, number>; seconds: number } {
  ACCENT = doc.accent ?? '#ff5a36'
  const clips = doc.clips.filter((c) => c.part === no)
  const offsets = new Map<number, number>()
  const css: string[] = []
  const frames = new Map<string, string>()
  const sections: string[] = []
  let at = 0
  clips.forEach((c, i) => {
    const d = c.audio?.duration ?? 3
    offsets.set(c.id, at)
    const parts = storyParts(doc, c, no, i === 0, i, d)
    const { rules, keyframes } = splitCss(parts.css)
    for (const [name, body] of keyframes) {
      const key = name === 'move' ? `move${i}` : name
      frames.set(key, body)
    }
    const id = `#s${i}`
    for (const [sel, body] of rules) {
      if (/^html\s*,\s*body$/.test(sel) || sel === '.bgglow') continue
      const scoped = sel.split(',').map((x) => `${id} ${x.trim()}`).join(', ')
      css.push(`${scoped} { ${body.replace(/animation:\s*move\s/, `animation: move${i} `)} }`)
    }
    if (i > 0) css.push(`${id} .sub, ${id} .pic img { animation-delay: ${at.toFixed(3)}s; }`)
    const last = i === clips.length - 1
    css.push(`${id} { animation: vis ${d.toFixed(3)}s linear ${at.toFixed(3)}s 1 ${last ? 'forwards' : 'none'}; }`)
    const body = parts.body.replace(/data-check="([^"]+)"/g, (_m, label) => `data-check="${label}·clip-${c.id}"`)
    sections.push(`<section class="clip" id="s${i}">${parts.video ? '' : '<div class="secbg"></div>'}${body}</section>`)
    at += d
  })
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>:root { --accent: ${ACCENT}; }${BASE}
html, body { background: transparent; }
section.clip { position: absolute; inset: 0; visibility: hidden; }
.secbg { position: absolute; inset: 0; background: radial-gradient(1200px 900px at 50% -10%, #1d2433 0%, ${C.bg} 60%); }
@keyframes vis { from, to { visibility: visible; } }
${[...frames].map(([n, b]) => `@keyframes ${n} {${b}}`).join('\n')}
${css.join('\n')}
</style></head><body>${sections.join('\n')}${layoutCheckScript}</body></html>`
  const file = join(projectDir, `clips/story-${no}.html`)
  writeFileSync(file, html)
  return { file, offsets, seconds: at }
}
