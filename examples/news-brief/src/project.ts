/**
 * 项目数据：${CLAUDE_PROJECT_DIR}/doc.json 是唯一数据源（文件名与结构由插件自己定）。flow server（模型工具）和项目数据 server（provider）经 update 读写，agent 用 Edit 直接改；进程之间不共享内存。
 * - update 每次在锁内重读文件、不缓存文档，agent 的修改不会被覆盖；不认识的字段原样保留
 * - 每次修改 revision +1；成片由项目数据 server 从 doc.json 生成（toMt）
 * - 配音经官方 MCP 网关（huasheng-flow-sdk 的 tts）；画面全部是 html（visuals.ts 生成）用沙箱里的 html-to-video 命令录成视频
 * - 项目文件里不写本地路径：官方工具返回的地址（含会过期的配音地址）原样写进项目文件，平台收到快照时按来源转存到长期存储
 */

import { Database } from 'bun:sqlite'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { dirname, join } from 'node:path'
import { FlowProjectError, asr, tts as synthesize, type MTNode, type MTProject, type MTTimeline, type ProjectSnapshot } from 'huasheng-flow-sdk'
import type { StoryboardPlan } from './storyboard-card.ts'
import type { NewsPlan, Story } from './news.ts'
import type { Host } from './host.ts'
import type { Alt, Section, ShotMedia, StoryPool } from './visuals.ts'
import type { Window } from './sections.ts'

/** 本工作流自己的错误码：插件码用 -1000 及以下（PLUGIN_CODE_MAX），平台码段留给平台。 */
export const FlowCode = { BAD_MEDIA_URL: -1400, NO_VOICE: -1401, BAD_INPUT: -1402, CLIP_NOT_FOUND: -1404 } as const

export interface Audio {
  /** tts 返回的地址，原样存；会过期，平台收到快照时转存。 */
  url: string
  /** 秒。分镜画面时长就是它。 */
  duration: number
}

export type Visual =
  /** 检索到的视频素材；start 是素材内的起点（秒）。 */
  | { kind: 'video'; src: string; clip_uuid?: string; start?: number }
  /** clips/<id>.html 录成的视频；一条新闻录一段时 page 是 clips/story-<n>.html，start 是这一镜在录像里的起点（秒）。 */
  | { kind: 'html'; src: string; page?: string; start?: number }
  /** AI 生成的图片。 */
  | { kind: 'image'; src: string; prompt: string }

/** 分镜属于哪一段：开场、第几条新闻（从 1 起）、结尾。 */
export type Part = 'open' | 'close' | number

export interface Clip {
  id: number
  /** 口播文案：一句话，配音与字幕都用它。 */
  text: string
  part: Part
  /** 这句话画面上该出现的东西（分镜时 agent 写），用来找素材。 */
  shot?: string
  /** 这一镜用的素材：图片画进 html；视频放素材轨。 */
  media?: ShotMedia
  /** 没选中的候选，review_media 换备选时用。 */
  alts?: Alt[]
  /** agent 看过这一镜的画面并认可（review_media 判 ok 或裁切）才能录。 */
  reviewed?: boolean
  /** 给 agent 看的缩略图（相对项目目录）。 */
  look?: string
  /** 换过几次画面。 */
  tries?: number
  audio?: Audio
  visual?: Visual
}

export interface Voice {
  voice_id: number
  voice_type: 0 | 1
  name: string
}

export interface Doc {
  title: string
  /** 全片音色（list_voices 选出的一项）。 */
  voice?: Voice
  clips: Clip[]
  /** 最近一次分镜规划；用户确认（decision 为 confirmed）时按它建分镜。 */
  storyboard?: StoryboardPlan
  /** 最近一次候选新闻；用户确认后选中的按顺序存进 stories。 */
  news?: NewsPlan
  /** 本期选定的新闻，下标 + 1 就是 Part 里的新闻编号。 */
  stories?: Story[]
  /** 本期日期（北京时间 YYYY-MM-DD），确认新闻时定下。 */
  issueDate?: string
  /** 主播署名；没有就是不署名。 */
  host?: Host
  /** 本期板块：科技、时政、财经。 */
  section?: Section
  /** day 今天 / week 本周 */
  window?: Window
  /** 封面标题（用户在选新闻卡片上确认），如「科技圈资讯快报」，用户可以改成任何写法。 */
  column?: string
  /** 主题色 #RRGGBB；没有就是默认橙。 */
  accent?: string
  /** 每条新闻的图池（原文配图 + 搜到的图），键是新闻编号。 */
  storyPools?: Record<number, StoryPool>
  nextId: number
  /** 成片版本，单调递增。 */
  revision: number
}

export const SIZE: [number, number] = [1080, 1920]
/** 节点铺满画布：节点按锚点（默认中心）放置，position 不写就是 [0, 0]。 */
export const FULL = { size: SIZE, position: [SIZE[0] / 2, SIZE[1] / 2] as [number, number] }
/** 新闻画面窗口：html 里的图片框和素材轨上视频的位置、大小都按它。 */
export const PANEL = { x: 48, y: 400, w: 984, h: 680 }
/** 还没配音的分镜的画面时长（秒）。 */
export const UNVOICED_SECONDS = 3
/** 同时进行的网关调用数。 */
export const CONCURRENCY = 4
export const SCRIPT_FILE = 'script.md'
export const htmlFile = (id: number | string) => `clips/${id}.html`

/**
 * 写进成片的媒体地址只在这里做格式检查：必须是绝对 https 地址（http 升成 https）。
 * 域名不在插件里写死：哪些媒体域名可用由平台决定，平台收到快照时自己检查，不收的整版丢弃、页面停在上一版，
 * 原因（带节点 name，如 clip-3）会交给通知方（模型调 notify_flow_project_updated 时就是模型），provider 也能用 onSnapshotRejected 看到。
 * 官方工具（material_search、html-to-video 等）返回的地址原样放行，不在客户端按域名拦。
 */
export function mediaUrl(url: string): string {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw new FlowProjectError(FlowCode.BAD_MEDIA_URL, `媒体地址不是合法的绝对地址：${url}`)
  }
  if (u.protocol === 'http:') u.protocol = 'https:'
  if (u.protocol !== 'https:') {
    throw new FlowProjectError(FlowCode.BAD_MEDIA_URL, `媒体地址要用 https（官方工具返回的地址直接用；沙箱里生成的文件先用 oss_upload_presign 上传，写返回的 url）：${url}`)
  }
  return u.href
}

/** 网关返回的配音、素材地址带预签名参数：去掉也能读，签名会过期，且地址太长。 */
export const unsigned = (url: string) => url.split('?')[0]!

export const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd()
export const docFile = join(projectDir, 'doc.json')

const positiveSeconds = z.number().finite().positive()
const audioSchema = z.object({ url: z.string().min(1), duration: positiveSeconds }).passthrough()
const visualSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('video'), src: z.string().url(), clip_uuid: z.string().optional(), start: z.number().nonnegative().optional() }).passthrough(),
  z.object({ kind: z.literal('html'), src: z.string().url(), page: z.string().optional(), start: z.number().nonnegative().optional() }).passthrough(),
  z.object({ kind: z.literal('image'), src: z.string().url(), prompt: z.string() }).passthrough(),
])
const docSchema = z.object({
  title: z.string().min(1).refine((v) => Array.from(v).length <= 80), revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  nextId: z.number().int().positive(),
  clips: z.array(z.object({ id: z.number().int().positive(), text: z.string().min(1), part: z.union([z.literal('open'), z.literal('close'), z.number().int().positive()]), audio: audioSchema.optional(), visual: visualSchema.optional() }).passthrough()),
  voice: z.object({ voice_id: z.number().int(), voice_type: z.union([z.literal(0), z.literal(1)]), name: z.string() }).passthrough().optional(),
}).passthrough()

function check(doc: Doc): void {
  docSchema.parse(doc)
  const ids = doc.clips.map(c => c.id)
  if (new Set(ids).size !== ids.length || ids.some(id => id >= doc.nextId)) throw new Error('Invalid clip IDs or nextId')
}

export function load(): Doc {
  let source: string
  try { source = readFileSync(docFile, 'utf-8') }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { title: '未命名项目', clips: [], nextId: 1, revision: 0 }
    throw error
  }
  const doc = JSON.parse(source) as Doc
  check(doc)
  return doc
}

function save(doc: Doc): void {
  check(doc)
  const temporary = `${docFile}.${randomUUID()}.tmp`
  try {
    writeFileSync(temporary, JSON.stringify(doc, null, 2), { flag: 'wx', mode: 0o600 })
    renameSync(temporary, docFile)
  } finally { rmSync(temporary, { force: true }) }
}

export const round = (s: number) => Math.round(s * 1000) / 1000
export const clipSeconds = (c: Clip) => c.audio?.duration ?? UNVOICED_SECONDS

/**
 * 未完成的画面是生成中的占位（pending）：分镜一确认，这一版就让项目页进入编辑页、显示全部分镜在生成中，后续分镜的时间轴也不会前移。
 * 不带 pending 的普通占位不算分镜，只有它们时页面停在全屏对话页。见 SDK PROJECT-SNAPSHOT.md「渐进出片」。
 */
export function toMt(doc: Doc): MTProject {
  const shown = doc.clips
  const picture: MTNode[] = shown.map((c): MTNode => {
    const v = c.visual!
    // 素材与画布比例不一致时用模糊背景补边，不留黑边。
    const base = { name: `clip-${c.id}`, ...FULL, duration: clipSeconds(c), background: 'blur(40px)' }
    if (!v) return { ...base, type: 'placeholder', userData: { pending: true } }
    if (v.kind === 'image') return { ...base, type: 'image', src: v.src }
    return {
      ...base,
      type: 'video',
      volume: 0,
      src: v.src,
      // 从录像中间开始放（一条新闻整段录，第二镜起）：节点的 duration 是源素材时长，不是这一镜放多久。
      // duration 写成这镜的长度时起点落在素材之外，平台会放错画面；所以 duration 至少要到这镜的终点，并写明 start / end
      ...((v.kind === 'video' || v.kind === 'html') && v.start ? { start: v.start, end: round(v.start + clipSeconds(c)), duration: round(v.start + clipSeconds(c)) } : {}),
      ...(v.kind === 'html' ? { userData: { htmlUrl: v.page ?? htmlFile(c.id) } } : {}),
    }
  })
  const timelines: MTTimeline[] = [{ name: 'main', nodes: picture }]
  // 素材轨在 html 下面：html 在视频镜留了透明窗口
  if (shown.some((c) => c.media?.kind === 'video')) {
    timelines.unshift({
      name: 'media',
      nodes: shown.map((c): MTNode => {
        const m = c.media
        return m?.kind === 'video'
          ? { type: 'video', name: `media-${c.id}`, src: m.src, volume: 0, duration: clipSeconds(c), fit: 'fill',
              ...(m.cut ? { crop: { x: m.cut.left, y: m.cut.top, width: 1 - m.cut.left - m.cut.right, height: 1 - m.cut.top - m.cut.bottom } } : {}),
              size: [PANEL.w, PANEL.h], position: [PANEL.x + PANEL.w / 2, PANEL.y + PANEL.h / 2] }
          : { type: 'placeholder', name: `media-${c.id}`, duration: clipSeconds(c) }
      }),
    })
  }
  if (shown.some((c) => c.audio)) {
    timelines.push({
      name: 'voice',
      ...FULL,
      nodes: shown.map((c): MTNode =>
        c.audio
          ? {
              type: 'audio',
              name: `voice-${c.id}`,
              src: c.audio.url,
              duration: c.audio.duration,
            }
          : // 没配音的分镜在口播轨上留同样长的空白，后面的口播才不会错位。
            { type: 'placeholder', name: `voice-${c.id}`, duration: clipSeconds(c) }
      ),
    })
  }
  const duration = round(shown.reduce((sum, c) => sum + clipSeconds(c), 0))
  // id、composition.duration 必填，缺了 SDK 拒绝返回快照。
  return { id: 'main', name: doc.title, composition: { size: SIZE, fps: 30, duration }, timelines }
}

/** 用沙箱里的 html-to-video 命令录 html 文件：所在目录是站点根，页面里的相对路径都能用。命令的进度在 stderr，每来一段调一次 onProgress。 */
export async function recordHtml(
  file: string,
  rec: { width: number; height: number; fps: number; durationMs: number },
  opts: { signal?: AbortSignal; onProgress?: () => void } = {}
): Promise<{ video_url: string; console: unknown[] }> {
  const proc = Bun.spawn(['html-to-video', file, '--width', String(rec.width), '--height', String(rec.height), '--fps', String(rec.fps), '--duration-ms', String(rec.durationMs)], {
    // 不传 env 时 Bun 用进程启动时的环境，运行中改的 process.env 不生效
    env: process.env,
    stdout: 'pipe',
    stderr: 'pipe',
    ...(opts.signal ? { signal: opts.signal } : {}),
  })
  let err = ''
  const progress = (async () => {
    for await (const chunk of proc.stderr) {
      err = (err + new TextDecoder().decode(chunk)).slice(-2000)
      opts.onProgress?.()
    }
  })()
  const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited, progress])
  let r: { ok?: boolean; error?: string; video_url?: string; console?: unknown[] } = {}
  try {
    r = JSON.parse(out)
  } catch {}
  if (code !== 0 || !r.ok || !r.video_url) throw new Error(r.error ?? `html-to-video 失败（退出码 ${code}）：${err.slice(-500)}`)
  return { video_url: r.video_url, console: Array.isArray(r.console) ? r.console : [] }
}

/** 所有工具和 GUI 写入共用文件锁；通知在释放锁后执行，避免重读死锁。 */
export async function update<T>(change: (doc: Doc) => T, signal?: AbortSignal): Promise<T> {
  mkdirSync(dirname(docFile), { recursive: true })
  // SQLite's OS lock is released automatically if either writer process exits.
  const lock = new Database(`${docFile}.lock.sqlite`, { create: true })
  let result: T
  try {
    lock.exec('PRAGMA busy_timeout=0')
    const deadline = Date.now() + 10_000
    for (;;) {
      signal?.throwIfAborted()
      try {
        lock.exec('BEGIN IMMEDIATE')
        break
      } catch (err) {
        if ((err as { code?: string }).code !== 'SQLITE_BUSY' || Date.now() >= deadline) throw err
        await Bun.sleep(25)
      }
    }
    const doc = load()
    result = change(doc)
    if (result instanceof Promise) throw new Error('Project mutations must be synchronous; perform network work before update().')
    doc.revision += 1
    save(doc)
  } finally {
    lock.close()
  }
  await afterUpdate()
  return result
}


/** 左侧文稿：每句范围来自真实配音时长，占位区不虚构文稿；只进编辑页左侧，不进成片（成片字幕由 visuals.ts 画进 html 画面）。 */
export function presentation(doc: Doc): ProjectSnapshot['presentation'] {
  let start = 0
  const cues: Array<{ start: number; end: number; text: string }> = []
  const chapters: number[] = []
  for (const clip of doc.clips) {
    if (start > 0) chapters.push(start)
    const end = round(start + clipSeconds(clip))
    if (clip.audio) cues.push({ start, end, text: clip.text })
    start = end
  }
  return { chapter: { chapters }, scripts: { cues } }
}

/** 每次改完项目数据后调用：flow server 里通知平台成片变了；项目数据 server 里不用（编辑成功后平台自己重读）。 */
let afterUpdate: () => Promise<void> = async () => {}
export function onUpdated(fn: () => Promise<void>): void {
  afterUpdate = fn
}

export function findClip(doc: Doc, id: number): Clip {
  const clip = doc.clips.find((c) => c.id === id)
  if (!clip) throw new FlowProjectError(FlowCode.CLIP_NOT_FOUND, `分镜 ${id} 不存在`)
  return clip
}

export function insertClip(doc: Doc, text: string, part: Part, afterId?: number): Clip {
  const clip: Clip = { id: doc.nextId++, text, part }
  const at = afterId === undefined ? doc.clips.length : doc.clips.indexOf(findClip(doc, afterId)) + 1
  doc.clips.splice(at, 0, clip)
  return clip
}

/** 配音作废；html 动画是按配音时长录的，一起作废。素材、图片保留，时长跟着新配音走。 */
export function dropAudio(clip: Clip): void {
  delete clip.audio
  if (clip.visual?.kind === 'html') delete clip.visual
}

export function setText(clip: Clip, text: string): void {
  if (clip.text === text) return
  clip.text = text
  dropAudio(clip)
}

// ── 官方 MCP 网关 ──

/** 一句话配音。使用实际音频时长，缺省时通过 ASR 获取。 */
export async function tts(text: string, voice: Voice, signal?: AbortSignal): Promise<Audio> {
  const d = await synthesize({ text, voice_id: voice.voice_id, voice_type: voice.voice_type }, { signal })
  if (!d.audio_url) throw new Error('tts 没有返回音频')
  let ms = d.duration_ms ?? 0
  if (!Number.isFinite(ms) || ms <= 0) {
    const timing = await asr({ audio_url: d.audio_url }, { signal })
    ms = timing.duration_ms
  }
  if (!Number.isFinite(ms) || ms <= 0) throw new Error('tts 没有返回时长')
  return { url: d.audio_url, duration: round(ms / 1000) }
}

/** 逐个执行，最多 CONCURRENCY 个同时进行。 */
export async function eachLimit<T>(items: T[], fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const worker = async () => {
    while (next < items.length) await fn(items[next++]!)
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker))
}

export type Outcome = { clip_id: number; ok: true; seconds?: number } | { clip_id: number; ok: false; error: string }
export const failed = (clip_id: number, err: unknown): Outcome => ({ clip_id, ok: false, error: err instanceof Error ? err.message : String(err) })
export const byClip = (results: Outcome[]) => results.sort((a, b) => a.clip_id - b.clip_id)

/** 要配好音才能做画面：素材长度、动画时长都按配音定。 */
export function voicedClips(ids: number[]): { clips: Clip[]; skipped: Outcome[] } {
  const doc = load()
  const clips: Clip[] = []
  const skipped: Outcome[] = []
  for (const id of ids) {
    const c = doc.clips.find((x) => x.id === id)
    if (!c) skipped.push(failed(id, `分镜 ${id} 不存在`))
    else if (!c.audio) skipped.push(failed(id, '还没有配音，先配音'))
    else clips.push(c)
  }
  return { clips, skipped }
}

/** 给一个分镜配音并写回；配音期间文案或音色被改过就丢弃这次结果。 */
export async function voiceClip(clipId: number, signal?: AbortSignal): Promise<Outcome> {
  const before = load()
  const clip = findClip(before, clipId)
  const voice = before.voice
  if (!voice) throw new FlowProjectError(FlowCode.NO_VOICE, '还没有选音色')
  const audio = await tts(clip.text, voice, signal)
  return update((doc): Outcome => {
    const c = doc.clips.find((x) => x.id === clipId)
    if (!c || c.text !== clip.text || (doc.voice?.voice_id !== voice.voice_id || doc.voice?.voice_type !== voice.voice_type)) return failed(clipId, '配音期间分镜被修改，结果已丢弃')
    if (c.visual?.kind === 'html' && c.audio?.duration !== audio.duration) delete c.visual
    c.audio = audio
    return { clip_id: clipId, ok: true, seconds: audio.duration }
  })
}

/**
 * 换音色：先用新音色给全部分镜配好，原来有配音的分镜都配成功才一起换上；有一镜失败就整片保留原音色和原配音。
 * 原来没配音的分镜配失败不拦换音色，仍是没配音。
 */
export async function swapVoice(voice: Voice, signal: AbortSignal | undefined, onProgress: (done: number, total: number) => Promise<void>): Promise<{ switched: boolean; results: Outcome[] }> {
  const before = load()
  const fresh = new Map<number, Audio>()
  const errors = new Map<number, string>()
  let done = 0
  await eachLimit(before.clips, async (c) => {
    await tts(c.text, voice, signal).then((a) => void fresh.set(c.id, a), (err) => void errors.set(c.id, err instanceof Error ? err.message : String(err)))
    await onProgress(++done, before.clips.length)
  })
  const keep = (reason: string) => ({
    switched: false,
    results: before.clips.map((c) => failed(c.id, errors.has(c.id) ? `${errors.get(c.id)}；${reason}` : reason)),
  })
  return update((doc) => {
    if (doc.voice?.voice_id !== before.voice?.voice_id || doc.voice?.voice_type !== before.voice?.voice_type) return keep('配音期间音色被改过，结果已丢弃')
    // 有配音却没有对得上的新配音（配失败或期间改了文案）：换上会两种声音混用，整片不切
    const usable = (c: Clip) => (before.clips.find((x) => x.id === c.id)?.text === c.text ? fresh.get(c.id) : undefined)
    const missing = doc.clips.filter((c) => c.audio && !usable(c))
    if (missing.length > 0) return keep(missing.some((c) => errors.has(c.id)) ? '有分镜没配成新音色，音色未切换，全片保留原音色和原配音' : '配音期间分镜被修改，音色未切换，全片保留原音色和原配音')
    doc.voice = voice
    for (const c of doc.clips) {
      const audio = usable(c)
      if (!audio) continue
      if (c.visual?.kind === 'html' && c.audio?.duration !== audio.duration) delete c.visual
      c.audio = audio
    }
    return {
      switched: true,
      results: before.clips.map((c): Outcome => {
        const now = doc.clips.find((x) => x.id === c.id)
        return now && usable(now) ? { clip_id: c.id, ok: true, seconds: fresh.get(c.id)!.duration } : failed(c.id, errors.get(c.id) ?? '配音期间分镜被修改，结果已丢弃')
      }),
    }
  })
}

/** 生成画面后写回；生成期间分镜被删或配音时长变了就丢弃。 */
export function setVisual(clip: Clip, visual: Visual): Promise<Outcome> {
  return update((doc): Outcome => {
    const target = doc.clips.find((x) => x.id === clip.id)
    if (!target || target.text !== clip.text || target.audio?.url !== clip.audio?.url || clipSeconds(target) !== clipSeconds(clip)) return failed(clip.id, '制作期间分镜被修改，结果已丢弃')
    target.visual = visual
    return { clip_id: clip.id, ok: true }
  })
}
