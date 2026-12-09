/** 花生官方工具：配音、转写、BGM 用 SDK 函数，录制用沙箱里的 html-to-video 命令。 */

import { createHash } from 'node:crypto'
import { asr, listBgm, tts } from 'huasheng-flow-sdk'
import { captureSource } from './capture-source.ts'
import { htmlToVideo } from './html-to-video.ts'
import type { AsrResult } from './align.ts'
import { parseSrt, type Cue } from './timing.ts'

/**
 * 官方工具（tts、list_bgm、html-to-video）返回的媒体地址：快照只收平台支持的媒体地址，
 * 这些工具给的地址本来就在其中，这里只统一成 https；签名参数原样保留（去掉签名不会延长有效期）。
 * 不是 http(s) 的地址直接报错，免得把坏地址写进成片。
 */
export function mediaUrl(url: string): string {
  const u = new URL(url)
  if (u.protocol === 'http:') u.protocol = 'https:'
  if (u.protocol !== 'https:') throw new Error(`不是可用的媒体地址：${url}`)
  return u.href
}

export interface BgmTrack {
  sid: number
  name: string
  url: string
  duration_ms: number
}

export async function bgmTrack(sid: number, signal?: AbortSignal): Promise<BgmTrack> {
  const r = await listBgm({ sids: [sid] }, { signal })
  const d = r.details?.find((x) => x.sid === sid)
  if (!d) throw new Error(`曲库里没有 bgm_id ${sid}`)
  if (d.available === false || !d.play_url) throw new Error(`bgm_id ${sid}（${d.name}）已下架，换一首`)
  return { sid, name: d.name, url: mediaUrl(d.play_url), duration_ms: d.duration_ms }
}

/** 一段配音：音频地址、时长、逐句时间（取自 SRT 字幕）。 */
export async function speak(text: string, voice: { voice_id: number; voice_type: 0 | 1 }, signal?: AbortSignal): Promise<{ url: string; ms: number; cues: Cue[] }> {
  const r = await tts({ text, voice_id: voice.voice_id, voice_type: voice.voice_type, subtitle: true }, { signal })
  if (!r.audio_url) throw new Error('tts 没有返回音频')
  const url = mediaUrl(r.audio_url)
  const ms = r.duration_ms || (await wavMs(url, signal))
  if (!(ms > 0)) throw new Error('tts 没有返回时长')
  return { url, ms, cues: parseSrt(r.srt) }
}

/** 上传口播转写：分句 + 逐字时间（毫秒）。 */
export async function transcribe(audioUrl: string, signal?: AbortSignal): Promise<AsrResult> {
  const r = await asr({ audio_url: audioUrl, word_timestamps: true }, { signal })
  const utterances: AsrResult['utterances'] = (r.sentences ?? []).map((s) => ({
    text: s.text,
    start_time: s.start_ms,
    end_time: s.end_ms,
    words: s.words?.map((w) => ({ text: w.text, start_time: w.start_ms, end_time: w.end_ms })),
  }))
  return { text: r.text ?? '', utterances, audio_duration_ms: r.duration_ms }
}

/** tts 没报时长时读 wav 头算。 */
async function wavMs(url: string, signal?: AbortSignal): Promise<number> {
  const b = new Uint8Array(await (await fetch(url, { signal })).arrayBuffer())
  const v = new DataView(b.buffer)
  let p = 12
  let byteRate = 0
  while (p + 8 <= b.length) {
    const id = String.fromCharCode(...b.slice(p, p + 4))
    const size = v.getUint32(p + 4, true)
    if (id === 'fmt ') byteRate = v.getUint32(p + 16, true)
    if (id === 'data' && byteRate) return (Math.min(size, b.length - p - 8) / byteRate) * 1000
    p += 8 + size + (size % 2)
  }
  return 0
}

export interface Recording {
  /** 录到的视频（webm，VP9 带透明通道）；录制服务不再给 mp4 和截图。 */
  video?: string
  console: string[]
  /** 实际录到的时长（秒）与帧率。 */
  duration?: number
  fps: number
}

/**
 * 录一段 html：用沙箱里的 html-to-video 命令（SDK 0.6.10 起没有 htmlToVideo 函数）。页面先上传（capture-source.ts），上传失败就录项目里的本地文件。
 * 录制只回无声 webm，截图由调用方用沙箱里的 ffmpeg 从视频里截（recording-frames.ts）。console 输出一起带回（按级别分组）。
 */
export async function record(html: string, opts: { width: number; height: number; duration: number; fps?: number }, signal?: AbortSignal): Promise<Recording> {
  const fps = opts.fps ?? 30
  const url = await captureSource(html, `hd-${createHash('sha1').update(html).digest('hex').slice(0, 16)}`, signal)
  const r = await htmlToVideo(url, { width: opts.width, height: opts.height, fps, durationMs: opts.duration * 1000 }, signal)
  const logs = Object.values(r.console ?? {}).flat()
  return { video: r.video_url, console: logs, duration: r.duration_ms && r.duration_ms > 0 ? r.duration_ms / 1000 : undefined, fps: r.fps || fps }
}

/** 页面用 console.log('HDLOG <tag> <json>') 回传数据；同一页面可能被加载多次，取最后一次。 */
export function consoleData<T>(logs: string[], tag: string): T | undefined {
  const hit = logs.filter((l) => l.startsWith(`HDLOG ${tag} `)).pop()
  return hit ? (JSON.parse(hit.slice(`HDLOG ${tag} `.length)) as T) : undefined
}
