/** 成片 MTProject：画面轨是录好的分段视频，口播、音效、BGM 各自一条音频轨，平台按它预览和导出（不需要本地混音）。 */

import type { MTNode, MTProject, MTTimeline } from 'huasheng-flow-sdk'
import type { BgmTrack } from './gateway.ts'
import { ANIM, canvasOf, type Plan } from './plan.ts'
import type { RenderState } from './project.ts'
import type { Timeline } from './timing.ts'

/** 每段录制留给页面加载字体和物品图的秒数；页面加载好才开始走时间，成片从加载好的那一刻截取。 */
export const BOOT_MAX = 8

const SFX_BASE = 'https://boss.hdslb.com/aigc-public/ppt_files/wangganjianji/assets'
/** 音效：地址、时长、峰值离文件开头多久（对齐到落点）、音量。 */
export const SFX: Record<string, { url: string; len: number; hit: number; gain: number }> = {
  'airy-short-whoosh': { url: `${SFX_BASE}/90bed3a45493/airy-short-whoosh.wav`, len: 0.48, hit: 0.29, gain: 0.5 },
  'ui-pop-up-alert': { url: `${SFX_BASE}/e007da370dcf/ui-pop-up-alert.wav`, len: 0.12, hit: 0.02, gain: 0.8 },
  'taiko-hit': { url: `${SFX_BASE}/26a3f3b0f52c/taiko-hit.wav`, len: 1.53, hit: 0.14, gain: 0.75 },
  'record-scratch-stop': { url: `${SFX_BASE}/ffd2d6263aa2/record-scratch-stop.wav`, len: 0.61, hit: 0.04, gain: 0.6 },
}
export const BGM_VOLUME = 0.15

const r3 = (v: number) => Math.round(v * 1000) / 1000

/** (落点全片秒, 音效 id)：亮相轻 whoosh；落位 pop，最高档加太鼓、最低档加唱片急停。 */
export function sfxEvents(plan: Plan, tl: Timeline): Array<[number, string]> {
  if (plan.sfx === false) return []
  const byId = new Map(plan.items.map((it) => [it.id, it]))
  const last = plan.tiers.length - 1
  const out: Array<[number, string]> = []
  for (const it of tl.items) {
    if (it.show !== undefined) out.push([it.show + ANIM.pop * 0.3, 'airy-short-whoosh'])
    if (it.land === undefined) continue
    const p = byId.get(it.id)
    if (p && 'sfx' in p) {
      if (p.sfx) out.push([it.land, p.sfx])
      continue
    }
    out.push([it.land, 'ui-pop-up-alert'])
    if (it.tier === 0) out.push([it.land, 'taiko-hit'])
    else if (it.tier === last) out.push([it.land, 'record-scratch-stop'])
  }
  return out.sort((a, b) => a[0] - b[0])
}

/** 按绝对时刻排一条音频轨：节点之间用 placeholder 补空。 */
function lane(name: string, clips: Array<{ at: number; node: MTNode & { duration: number } }>, volume?: number): MTTimeline {
  const nodes: MTNode[] = []
  let t = 0
  for (const c of clips) {
    const gap = r3(c.at - t)
    if (gap > 0.0005) nodes.push({ type: 'placeholder', duration: gap })
    nodes.push(c.node)
    t = r3(Math.max(t, c.at) + c.node.duration)
  }
  return { name, nodes, ...(volume !== undefined ? { volume } : {}) }
}

export function buildMt(
  name: string,
  plan: Plan,
  tl: Timeline,
  chunks: Array<{ id: string; dur: number; sha: string }>,
  render: RenderState,
  bgm: BgmTrack | undefined
): { timeline: MTProject; presentation: { chapter: { chapters: number[] }; scripts: { cues: Array<{ start: number; end: number; text: string }> } } } {
  const cv = canvasOf(plan)
  // 节点按锚点（默认中心）放置，position 不写就是 [0, 0]：不写 size / position，画面会把中心对到画布左上角
  const full = { size: [cv.w, cv.h] as [number, number], position: [cv.w / 2, cv.h / 2] as [number, number] }
  // 渐进出片：录好的段是画面；失败的段标 failed（网页显示失败分镜）；其余都是生成中（pending），
  // 包括还没开录、plan 改过要重录的段。不能输出不带 pending 的空占位：画面轨上全是空占位时网页会退回对话页
  const main: MTNode[] = chunks.map((c): MTNode => {
    const done = render.done[c.sha]
    if (done) return { type: 'video', name: c.id, src: done.video, ...full, start: done.boot, end: r3(done.boot + c.dur), duration: c.dur }
    const failed = !!c.sha && !!render.failed[c.sha]
    return { type: 'placeholder', name: c.id, ...full, duration: c.dur, userData: failed ? { pending: false, failed: true } : { pending: true } }
  })
  const timelines: MTTimeline[] = [{ name: 'main', nodes: main }]
  // 上传口播：每镜都引用同一个音频文件，用 start / end 裁出本镜那一段；没有音色可换，也不能重新配音
  const voice = plan.voiceover_url ? undefined : plan.voice!
  const voiceData = voice
    ? { role: 'voice' as const, voice_id: voice.voice_id, voice_type: voice.voice_type, ...(voice.name ? { voice_name: voice.name } : {}) }
    : { role: 'voice' as const, voice_name: '上传口播', capabilities: [] }
  timelines.push(
    lane(
      'voice',
      tl.shots.map((s) => ({
        at: s.start,
        node: {
          type: 'audio',
          name: `voice-${s.id}`,
          src: s.url,
          ...(s.offset !== undefined ? { start: s.offset, end: r3(s.offset + s.audio) } : {}),
          duration: s.audio,
          userData: voiceData,
        },
      }))
    )
  )
  // 音效可能同时响（落位 pop + 太鼓），一条轨放不下就分到下一条
  const lanes: Array<Array<{ at: number; node: MTNode & { duration: number } }>> = []
  const ends: number[] = []
  for (const [t, id] of sfxEvents(plan, tl)) {
    const s = SFX[id]!
    const at = r3(Math.max(0, t - s.hit))
    const len = Math.min(s.len, r3(tl.total - at))
    if (len <= 0) continue
    let k = ends.findIndex((e) => e <= at)
    if (k < 0) {
      k = lanes.length
      lanes.push([])
      ends.push(0)
    }
    lanes[k]!.push({ at, node: { type: 'audio', name: id, src: s.url, duration: len, volume: s.gain } })
    ends[k] = r3(at + len)
  }
  lanes.forEach((l, i) => timelines.push(lane(`sfx-${i + 1}`, l)))
  if (bgm) {
    timelines.push({
      name: 'bgm',
      nodes: [{ type: 'audio', name: 'bgm', src: bgm.url, duration: tl.total, loop: true, volume: plan.bgm?.volume ?? BGM_VOLUME, userData: { role: 'bgm', bgm_id: bgm.sid, bgm_name: bgm.name } }],
    })
  }
  const cues = tl.shots.flatMap((s) => s.subs.map((x) => ({ start: r3(s.start + x.s / 1000), end: r3(s.start + x.e / 1000), text: x.t })))
  for (let i = 0; i + 1 < cues.length; i++) cues[i]!.end = Math.min(cues[i]!.end, cues[i + 1]!.start)
  return {
    timeline: { id: 'main', name, composition: { size: [cv.w, cv.h], fps: 30, duration: tl.total }, timelines },
    presentation: {
      chapter: { chapters: tl.shots.slice(1).map((s) => s.start).filter((t) => t > 0 && t < tl.total) },
      scripts: { cues: cues.filter((c) => c.end > c.start) },
    },
  }
}

/** 中文口播的估算语速（字/秒）：骨架阶段还没配音，按字数估每镜时长，配音后换成真实时长。 */
const EST_CPS = 4.2

/** 一镜口播的估算秒数（还没配音时用）。 */
export function estimateSeconds(text: string, hold = 0): number {
  const n = [...text].filter((c) => /[\p{L}\p{N}]/u.test(c)).length
  return r3(Math.max(1.5, n / EST_CPS + 0.5) + Math.max(0, hold))
}

/**
 * 骨架成片：分镜定了（hd_lint 零错误）、还没配音时交给平台，网页立刻进编辑页，每镜一个生成中的占位，时长按字数估。
 * 左侧文稿每镜一句（分镜文字），底部分段按镜切。配音后由 buildMt 换成真实时长。
 */
export function skeletonMt(name: string, plan: Plan): ReturnType<typeof buildMt> {
  const cv = canvasOf(plan)
  const full = { size: [cv.w, cv.h] as [number, number], position: [cv.w / 2, cv.h / 2] as [number, number] }
  let t = 0
  const rows = plan.shots.map((s) => {
    const dur = estimateSeconds(s.speak || s.text, s.hold)
    const row = { id: s.id, text: s.text, start: r3(t), dur }
    t = r3(t + dur)
    return row
  })
  const total = r3(Math.max(t, 0.1))
  return {
    timeline: {
      id: 'main',
      name,
      composition: { size: [cv.w, cv.h], fps: 30, duration: total },
      timelines: [{ name: 'main', nodes: rows.map((r): MTNode => ({ type: 'placeholder', name: `shot-${r.id}`, ...full, duration: r.dur, userData: { pending: true } })) }],
    },
    presentation: {
      chapter: { chapters: rows.slice(1).map((r) => r.start).filter((x) => x > 0 && x < total) },
      scripts: { cues: rows.map((r) => ({ start: r.start, end: r3(r.start + r.dur), text: r.text })).filter((c) => c.end > c.start && c.text) },
    },
  }
}
