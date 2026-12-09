/**
 * 项目封面（SDK 0.6.22 presentation.cover）：项目列表和左侧栏显示的那张图。
 * 取档位板的终局画面（物品都落好档），一律排成 16:9 横版（竖屏片也单独按横屏排一张），片名放在字幕条的位置，不带字幕和片尾标题。
 * 录一帧 → 截成 PNG 存 gen/cover.png → oss_upload_presign 上传，地址写进 gen/cover.json；快照只读这个文件。
 * 平台按地址（不含 ? 后参数）判断换没换封面，上传每次都给新地址，所以画面变了就重传，画面没变不重做。
 */
import { ossUploadPresign } from 'huasheng-flow-sdk'
import { FILES, readJson, writeJson } from './files.ts'
import { loadImages, recordUntil } from './images.ts'
import { coverPage, type BoardData } from './pages.ts'
import type { Plan } from './plan.ts'
import { boardData, checkImages, currentTimeline, sha } from './project.ts'
import { uploadFile } from './voice-asset.ts'

export interface CoverState {
  /** 上传后的读取地址：写进快照，平台采纳时转存。 */
  url?: string
  /** url 的过期时间（unix 秒）：交快照前快过期就从 gen/cover.png 重传。 */
  expires_at?: number
  /** 生成这张封面的页面 sha：画面没变就不重做。 */
  sha?: string
  /** 截取的全片秒数。 */
  t?: number
  /** 用户指定的时刻（hd_cover 传了 at）；不写就用片尾终局。 */
  at?: number
  /** 最近一次生成失败的原因（成功后清掉）。 */
  error?: string
  made_at?: string
}

export const COVER_SIZE = { w: 1920, h: 1080 }

export const loadCover = (): CoverState => readJson<CoverState>(FILES.cover) ?? {}

/** 封面用的档位板：横版尺寸，片名放进字幕条，不带片尾标题。 */
export function coverBoard(D: BoardData, title: string): BoardData {
  const { endTitle: _drop, ...rest } = D
  return { ...rest, W: COVER_SIZE.w, H: COVER_SIZE.h, subs: title ? [{ s: 0, e: 1e9, t: title }] : [] }
}

/** 截取时刻：缺省片尾（物品都落好档），限制在片长以内。 */
export function coverTime(total: number, at?: number): number {
  const end = Math.max(0, total - 0.1)
  return Math.round(Math.max(0, Math.min(at ?? end, end)) * 1000) / 1000
}

/** 按当前 plan 算出封面页面和它的 sha（不录制）。 */
export function coverJob(plan: Plan, at?: number): { html: string; sha: string; t: number } {
  const tl = currentTimeline(plan)
  const images = loadImages()
  checkImages(plan, images)
  const t = coverTime(tl.total, at)
  const html = coverPage(coverBoard(boardData(plan, tl, images), plan.title), t)
  return { html, sha: sha(html), t }
}

let making: Promise<CoverState> | undefined

/** 等正在后台做的封面做完（没有在做就立即返回）。 */
export const coverSettled = async (): Promise<CoverState> => {
  if (making) await making.catch(() => {})
  return loadCover()
}

/**
 * 生成（或沿用）封面。at === null 表示改回自动（片尾终局）；undefined 表示沿用之前的选择。
 * 同一时刻只做一张：正在做时直接等那一张。失败时保留旧封面地址，把原因记进 error。
 */
export async function makeCover(plan: Plan, opts: { at?: number | null; force?: boolean } = {}, signal?: AbortSignal): Promise<CoverState> {
  if (making) await making.catch(() => {})
  const prev = loadCover()
  const at = opts.at === null ? undefined : (opts.at ?? prev.at)
  const job = coverJob(plan, at)
  if (!opts.force && prev.url && prev.sha === job.sha) return prev
  making = (async () => {
    try {
      const r = await recordUntil(job.html, COVER_SIZE.w, COVER_SIZE.h, 'boot', FILES.coverPng, signal)
      const errors = (r.data as { errors?: string[] }).errors ?? []
      if (errors.length) throw new Error(`封面画面有资源没加载出来：${errors.join('；').slice(0, 200)}`)
      // 自己上传一次拿到过期时间（recordUntil 给的预览地址不带），快过期时 hd_render 从 gen/cover.png 重传
      const up = await uploadFile(FILES.coverPng, Buffer.from(r.png), 'image/png', signal, fetch, ossUploadPresign)
      const next: CoverState = { url: up.url, expires_at: up.expires_at, sha: job.sha, t: job.t, ...(at !== undefined ? { at } : {}), made_at: new Date().toISOString() }
      writeJson(FILES.cover, next)
      return next
    } catch (e) {
      signal?.throwIfAborted()
      const failed: CoverState = { ...prev, error: e instanceof Error ? e.message : String(e) }
      writeJson(FILES.cover, failed)
      return failed
    }
  })()
  try {
    return await making
  } finally {
    making = undefined
  }
}
