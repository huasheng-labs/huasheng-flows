/** 出片：全片按镜边界切成短段并发录制（录制比 120 秒的工具上限长，在后台跑），录好一段就通知平台重读项目快照。 */

import { notifyFlowProjectUpdated } from 'huasheng-flow-sdk'
import { isBalanceError } from './balance.ts'
import { loadCover, makeCover } from './cover.ts'
import { FILES, writeFile, writeJson } from './files.ts'
import { bgmTrack, consoleData, mediaUrl, record } from './gateway.ts'
import { loadImages } from './images.ts'
import { BOOT_MAX } from './mt.ts'
import { chunkPage } from './pages.ts'
import type { Plan } from './plan.ts'
import { boardData, checkImages, currentTimeline, loadRender, sha, type RenderState } from './project.ts'
import type { Timeline } from './timing.ts'

/** 每段时长上限。平台调官方工具有 150 秒静默超时，录制耗时约为录制时长的 1.5~2 倍，段长了必定超时。 */
const CHUNK_MAX_S = 40
/** 同一段最多失败几次：失败多半是稳定原因（超时、页面出错），重试不会变好。进程重启打断的不算。 */
const MAX_ATTEMPTS = 2

interface Chunk {
  id: string
  t0: number
  dur: number
  shots: string[]
}

export function chunks(tl: Timeline): Chunk[] {
  const out: Array<Chunk & { end: number }> = []
  let cur: (Chunk & { end: number }) | undefined
  for (const s of tl.shots) {
    if (cur && s.start + s.dur - cur.t0 > CHUNK_MAX_S) {
      out.push(cur)
      cur = undefined
    }
    cur ??= { id: '', t0: out.length ? s.start : 0, dur: 0, shots: [], end: 0 }
    cur.shots.push(s.id)
    cur.end = s.start + s.dur
  }
  if (cur) out.push(cur)
  out[out.length - 1]!.end = tl.total
  return out.map((c, i) => ({ id: `P${String(i + 1).padStart(2, '0')}`, t0: c.t0, dur: Math.round((c.end - c.t0) * 1000) / 1000, shots: c.shots }))
}

/** 同一个进程里正在录的段（按页面 sha）。进程重启后丢失，再调 hd_render 会重新开录。 */
const inflight = new Map<string, Promise<void>>()
export const recordingShas = () => new Set(inflight.keys())

/** render.json 只在这个进程里改：所有修改排成一队，避免后台任务之间互相覆盖。 */
let queue: Promise<unknown> = Promise.resolve()
function mutate(fn: (r: RenderState) => void): Promise<void> {
  const next = queue.then(() => {
    const r = loadRender()
    fn(r)
    writeJson(FILES.render, r)
  })
  queue = next.catch(() => {})
  return next
}

/** 最近一次通知平台时被拒的原因（采纳后清掉）：hd_render 返回给模型。 */
let lastRejected: string | undefined
/** 通知平台重读项目快照（快照由 provider 从项目文件现算，见 snapshot.ts）。被拒的原因记下来交给模型，不吞掉。 */
const notify = () =>
  notifyFlowProjectUpdated().then(
    () => void (lastRejected = undefined),
    (e: unknown) => void (lastRejected = e instanceof Error ? e.message : String(e))
  )

/** 按当前 plan 切段并生成每段的录制页面；页面 sha 是录制缓存的键。 */
export function planChunks(plan: Plan): { tl: Timeline; list: Array<Chunk & { html: string; text: string; sha: string }> } {
  const tl = currentTimeline(plan)
  const images = loadImages()
  checkImages(plan, images)
  const D = boardData(plan, tl, images)
  const list = chunks(tl).map((c) => {
    const html = chunkPage(D, { t0: c.t0, dur: c.dur, total: tl.total })
    const text = c.shots.map((id) => tl.shots.find((s) => s.id === id)!.text).join('')
    return { ...c, html, text, sha: sha(html) }
  })
  return { tl, list }
}

/** 后台生成封面（画面没变就沿用），不占出片的等待时间；换了地址就通知平台重读快照。 */
function startCover(plan: Plan): void {
  const before = loadCover().url
  makeCover(plan)
    .then((c) => (c.url && c.url !== before ? notify() : undefined))
    .catch(() => {})
}

export interface RenderResult {
  /** 平台没采纳最近一版快照的原因（字段路径和节点名）。 */
  rejected?: string
  chunks: Array<{ id: string; t0: number; dur: number; status: 'done' | 'recording' | 'failed'; error?: string; boot_s?: number; attempts?: number; retryable?: false }>
  total: number
  warnings: string[]
}

function summarize(r: RenderState, tl: Timeline): RenderResult {
  const list = (r.current?.chunks ?? []).map((c) => {
    const done = r.done[c.sha]
    if (done) return { id: c.id, t0: c.t0, dur: c.dur, status: 'done' as const, boot_s: done.boot }
    if (inflight.has(c.sha)) return { id: c.id, t0: c.t0, dur: c.dur, status: 'recording' as const }
    const attempts = r.attempts?.[c.sha] ?? 0
    const error = r.failed[c.sha] ?? '没有在录（进程重启过），再调一次 hd_render 重新开录'
    return { id: c.id, t0: c.t0, dur: c.dur, status: 'failed' as const, error, attempts, ...(attempts >= MAX_ATTEMPTS ? { retryable: false as const } : {}) }
  })
  return { chunks: list, total: tl.total, warnings: [] }
}

/** 记下一段录制失败。余额不足不是画面的问题：不计入重录次数，充值后 retry_failed 照常能录。 */
export function noteFailure(s: RenderState, sha: string, e: unknown): void {
  s.failed[sha] = e instanceof Error ? e.message : String(e)
  if (!isBalanceError(e)) s.attempts = { ...s.attempts, [sha]: (s.attempts?.[sha] ?? 0) + 1 }
}

async function recordChunk(c: { id: string; sha: string; dur: number }, html: string, plan: Plan): Promise<void> {
  try {
    const size = boardSize(plan)
    const r = await record(html, { width: size.w, height: size.h, duration: Math.round((BOOT_MAX + c.dur + 0.2) * 1000) / 1000 })
    if (!r.video) throw new Error('html_to_video 没有返回视频地址')
    const boot = consoleData<{ boot: number; errors: string[] }>(r.console, 'boot')
    if (!boot) throw new Error(`页面没有启动（console：${r.console.slice(-3).join(' | ').slice(0, 300) || '无输出'}）`)
    if (boot.errors.length) throw new Error(`页面资源加载出错：${boot.errors.join('；').slice(0, 300)}`)
    if (boot.boot > BOOT_MAX) throw new Error(`页面 ${boot.boot.toFixed(1)}s 才加载好，超过 ${BOOT_MAX}s：重试一次；还不行就减少物品数`)
    await mutate((s) => {
      s.done[c.sha] = { video: mediaUrl(r.video!), boot: boot.boot, at: new Date().toISOString() }
      delete s.failed[c.sha]
    })
  } catch (e) {
    await mutate((s) => noteFailure(s, c.sha, e))
  } finally {
    inflight.delete(c.sha)
  }
  // 录制期间 plan 改过，这段就只进缓存、成片不变
  if (loadRender().current?.chunks.some((x) => x.sha === c.sha)) await notify()
}

const boardSize = (plan: Plan) => (plan.canvas === 'portrait' ? { w: 1080, h: 1920 } : { w: 1920, h: 1080 })

/** 开始（或接着等）录制当前这版成片。最多等 waitMs，录完或超时都返回各段状态。 */
export async function render(plan: Plan, opts: { retryFailed: boolean; waitMs: number; onProgress?: (done: number, total: number) => Promise<void> }): Promise<RenderResult> {
  const { tl, list } = planChunks(plan)
  for (const c of list) writeFile(`${FILES.html}/${c.id}.html`, c.html)
  const prevBgm = loadRender().bgm
  const bgm = plan.bgm ? (prevBgm?.sid === plan.bgm.bgm_id ? prevBgm : await bgmTrack(plan.bgm.bgm_id)) : undefined
  await mutate((r) => {
    r.current = { key: tl.key, chunks: list.map(({ id, t0, dur, sha, text }) => ({ id, t0, dur, sha, text })) }
    if (bgm) r.bgm = bgm
    else delete r.bgm
    if (opts.retryFailed) for (const c of list) if ((r.attempts?.[c.sha] ?? 0) < MAX_ATTEMPTS) delete r.failed[c.sha]
  })
  const state = loadRender()
  for (const c of list) {
    if (state.done[c.sha] || inflight.has(c.sha) || state.failed[c.sha]) continue
    inflight.set(c.sha, recordChunk(c, c.html, plan))
  }
  startCover(plan)
  await notify()
  const deadline = Date.now() + opts.waitMs
  const pending = () => list.filter((c) => inflight.has(c.sha))
  while (pending().length && Date.now() < deadline) {
    await Promise.race([Promise.all(pending().map((c) => inflight.get(c.sha))), new Promise((r) => setTimeout(r, Math.min(5000, deadline - Date.now())))])
    await opts.onProgress?.(list.length - pending().length, list.length)
  }
  await queue
  return { ...summarize(loadRender(), tl), ...(lastRejected ? { rejected: lastRejected } : {}) }
}
