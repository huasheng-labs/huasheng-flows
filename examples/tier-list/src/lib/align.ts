/** 用户上传的口播音频：ASR 结果 → 每镜在整段音频里的起止、字幕和逐字时刻（替代 tts 那条路）。 */

import type { Shot } from './plan.ts'
import type { Cue } from './timing.ts'

export interface AsrWord {
  text: string
  start_time: number
  end_time: number
}

export interface AsrUtterance {
  text: string
  start_time: number
  end_time: number
  words?: AsrWord[]
}

export interface AsrResult {
  text: string
  utterances: AsrUtterance[]
  audio_duration_ms?: number
}

/** 一个字在音频里的起止（毫秒）。 */
interface At {
  c: string
  s: number
  e: number
}

const chars = (s: string) => [...s]
const speech = (c: string) => /[\p{L}\p{N}]/u.test(c)
/** 只留念得出来的字：标点和空白不参与对齐。 */
const spoken = (s: string) => chars(s).filter(speech)
/** 比对用的字：西文不分大小写。 */
const key = (c: string) => c.toLowerCase()

/** 一镜对齐到音频后的结果：源的裁剪起点（秒）、本镜时长（秒）、本镜内的字幕时间和逐字时刻。 */
export interface AlignedShot {
  id: string
  offset: number
  ms: number
  cues: Cue[]
  /** 稿子 text 每个字（按 code point）在本镜里开始发声的毫秒；标点取下一个字的时刻。 */
  chars: number[]
  /** 本镜最后一个字说完的毫秒（相对本镜开头）。 */
  speechEnd: number
  /** text 每个字是否落在一长串对不上的字里（时刻按前后均分，不可靠）。 */
  weak: boolean[]
}

/** 稿子和转写不一致的一处：稿子写的、转写听成的、在音频里的时刻（秒）。 */
export interface AlignDiff {
  shot: string
  script: string
  heard: string
  at: number
}

/** 连续这么多字对不上，就认为这一段的时刻不可靠。 */
const LONG_RUN = 4

/** 0 相同，1 替换（稿子改了转写错字），2 稿子有、转写没有，3 转写有、稿子没有。 */
type Op = 0 | 1 | 2 | 3

/**
 * 编辑距离对齐：在「对上的字最多、改动最少」的前提下给稿子每个字找到转写里的位置。
 * 替换算一处改动，所以「夯」对「哈」这种认错的字会按位置对上，继承「哈」的时刻。
 * 稿子和转写长度相近，只在对角线附近一条带里算，长音频也不占多少内存。
 */
function editOps(a: string[], b: string[]): Op[] {
  const n = a.length
  const m = b.length
  const W = Math.abs(n - m) + 300
  const width = 2 * W + 1
  if ((n + 1) * width > 80_000_000) throw new Error(`稿子 ${n} 字、转写 ${m} 字，差得太多：稿子要按 exec/asr.txt 里音频实际说的写`)
  const INF = 1_000_000_000
  let prev = new Int32Array(width).fill(INF)
  let cur = new Int32Array(width).fill(INF)
  const back = new Uint8Array((n + 1) * width)
  for (let j = 0; j <= Math.min(m, W); j++) prev[j + W] = j
  for (let i = 1; i <= n; i++) {
    cur.fill(INF)
    const lo = Math.max(0, i - W)
    const hi = Math.min(m, i + W)
    for (let j = lo; j <= hi; j++) {
      const k = j - i + W
      let best = INF
      let op: Op = 2
      if (j > 0 && prev[k]! < INF) {
        const same = a[i - 1] === b[j - 1]
        best = prev[k]! + (same ? 0 : 1)
        op = same ? 0 : 1
      }
      if (k + 1 < width && prev[k + 1]! + 1 < best) {
        best = prev[k + 1]! + 1
        op = 2
      }
      if (j > 0 && k > 0 && cur[k - 1]! + 1 < best) {
        best = cur[k - 1]! + 1
        op = 3
      }
      cur[k] = best
      back[i * width + k] = op
    }
    ;[prev, cur] = [cur, prev]
  }
  const ops: Op[] = []
  let i = n
  let j = m
  while (i > 0 || j > 0) {
    const op: Op = i === 0 ? 3 : j === 0 ? 2 : (back[i * width + (j - i + W)]! as Op)
    ops.push(op)
    if (op === 0 || op === 1) {
      i--
      j--
    } else if (op === 2) i--
    else j--
  }
  return ops.reverse()
}

/** 音频总时长（毫秒）。 */
export function asrMs(r: AsrResult): number {
  const ends = r.utterances.map((u) => u.end_time || 0)
  if (r.audio_duration_ms) ends.push(r.audio_duration_ms)
  return Math.max(0, ...ends)
}

/** ASR 结果摊平成逐字时间：一个字在其所属词（没给词就用整句）的区间里均分。 */
export function asrChars(r: AsrResult): At[] {
  const out: At[] = []
  for (const u of r.utterances) {
    const ws: AsrWord[] = u.words?.length ? u.words : [{ text: u.text, start_time: u.start_time, end_time: u.end_time }]
    for (const w of ws) {
      const cs = spoken(w.text)
      if (!cs.length) continue
      const span = Math.max(1, w.end_time - w.start_time)
      cs.forEach((c, i) => out.push({ c, s: w.start_time + (span * i) / cs.length, e: w.start_time + (span * (i + 1)) / cs.length }))
    }
  }
  return out.sort((a, b) => a.s - b.s)
}

/** 把词按句摊平（给字幕用）。 */
function asrWords(r: AsrResult): Array<{ s: number; e: number; t: string }> {
  const out: Array<{ s: number; e: number; t: string }> = []
  for (const u of r.utterances) {
    if (u.words?.length) for (const w of u.words) out.push({ s: w.start_time, e: w.end_time, t: w.text })
    else out.push({ s: u.start_time, e: u.end_time, t: u.text })
  }
  return out.sort((a, b) => a.s - b.s)
}

/**
 * 按 shots 把音频切给每一镜：镜与镜的切点放在两镜之间那段静音的正中，不切到字。
 * 稿子每个字的时刻来自编辑距离对齐（editOps）：认错的字继承转写里对应位置的时刻，稿子多出的字在前后两个字之间均分。
 * ratio 是稿子和转写完全相同的字的比例，低于 0.7 说明稿子和音频说的不是同一篇。
 */
export function alignShots(
  shots: Shot[],
  r: AsrResult
): { shots: AlignedShot[]; ratio: number; total: number; diffs: AlignDiff[]; warnings: string[] } {
  const flat = asrChars(r)
  if (!flat.length) throw new Error('ASR 没有识别出语音：确认音频里有中文口播（纯音乐、静音会返回空）')

  // 稿子里念得出的字，记下属于哪一镜、在本镜 text 里的下标
  const sc: Array<{ c: string; shot: number; pos: number }> = []
  shots.forEach((s, si) => chars(s.text).forEach((c, pos) => speech(c) && sc.push({ c, shot: si, pos })))
  if (!sc.length) throw new Error('分镜文字是空的：先按 exec/asr.txt 写 shots')
  const ops = editOps(
    sc.map((x) => key(x.c)),
    flat.map((x) => key(x.c))
  )

  const t = sc.map(() => ({ s: NaN, e: NaN, exact: false, weak: false }))
  const diffs: AlignDiff[] = []
  const warnings: string[] = []
  let run: { i0: number; j0: number } | undefined
  let i = 0
  let j = 0
  const closeRun = () => {
    if (!run) return
    const { i0, j0 } = run
    run = undefined
    const script = sc.slice(i0, i).map((x) => x.c).join('')
    const heard = flat.slice(j0, j).map((x) => x.c).join('')
    const owner = sc[i0] ?? sc[i0 - 1]
    if (!owner) return
    const at = Math.round((flat[j0]?.s ?? flat[j0 - 1]?.e ?? 0) / 10) / 100
    const shot = shots[owner.shot]!.id
    diffs.push({ shot, script, heard, at })
    if (Math.max(i - i0, j - j0) >= LONG_RUN && i > i0) {
      for (let k = i0; k < i; k++) t[k]!.weak = true
      warnings.push(`镜 ${shot}：「${script}」在 ${at}s 附近听成「${heard || '（没听到）'}」，连续 ${Math.max(i - i0, j - j0)} 个字对不上，这段的时刻按前后均分，可能不准：核对 exec/asr.txt`)
    }
  }
  for (const op of ops) {
    if (op === 0) {
      closeRun()
      Object.assign(t[i]!, { s: flat[j]!.s, e: flat[j]!.e, exact: true })
      i++
      j++
      continue
    }
    run ??= { i0: i, j0: j }
    if (op === 1) {
      Object.assign(t[i]!, { s: flat[j]!.s, e: flat[j]!.e })
      i++
      j++
    } else if (op === 2) i++
    else j++
  }
  closeRun()

  // 稿子多出的字（转写里没有）：在前一个字说完到后一个字开口之间均分
  const last = Math.max(0, asrMs(r), flat[flat.length - 1]!.e)
  for (let k = 0; k < t.length; ) {
    if (!Number.isNaN(t[k]!.s)) {
      k++
      continue
    }
    let k2 = k
    while (k2 < t.length && Number.isNaN(t[k2]!.s)) k2++
    const L = k > 0 ? t[k - 1]!.e : 0
    const R = k2 < t.length ? t[k2]!.s : last
    const n = k2 - k
    for (let q = 0; q < n; q++) Object.assign(t[k + q]!, { s: L + ((R - L) * q) / n, e: L + ((R - L) * (q + 1)) / n })
    k = k2
  }

  const exact = t.filter((x) => x.exact).length
  const ratio = exact / sc.length
  const byShot = shots.map((_, si) => sc.map((x, k) => (x.shot === si ? k : -1)).filter((k) => k >= 0))

  // 每镜的原始起止：第一个字开口、最后一个字说完
  const raw = byShot.map((ks) => (ks.length ? { s: t[ks[0]!]!.s, e: t[ks[ks.length - 1]!]!.e } : undefined))
  // 相邻两镜的切点：后一镜第一个字之前、前一镜最后一个字之后的正中
  const cut = raw.map((cur, k) => {
    const nxt = raw[k + 1]
    if (!cur || !nxt) return undefined
    return nxt.s > cur.e ? (cur.e + nxt.s) / 2 : nxt.s
  })

  const words = asrWords(r)
  const out: AlignedShot[] = shots.map((s, si) => {
    const cur = raw[si]
    if (!cur || !byShot[si]!.some((k) => t[k]!.exact))
      throw new Error(`镜 ${s.id} 的稿子一个字都没在音频里对上：先看 exec/asr.txt，把 script.md 改成音频里实际说的`)
    const start = Math.max(0, Math.round(si === 0 ? cur.s - 300 : Math.min(cut[si - 1]!, cur.s)))
    const end = Math.min(last, Math.round(si === shots.length - 1 ? cur.e + 300 : Math.max(cut[si]!, cur.e)))
    const ms = Math.max(200, end - start)
    const rel = (v: number) => Math.min(ms, Math.max(0, Math.round(v - start)))
    const cues: Cue[] = words
      .filter((w) => w.e > start && w.s < start + ms)
      .map((w) => [Math.max(0, Math.round(w.s - start)), Math.min(ms, Math.round(w.e - start)), w.t])
    // text 每个字的时刻：念得出的字用对齐结果；标点取下一个字的开口，镜尾的标点取最后一个字说完
    const text = chars(s.text)
    const at = new Map(byShot[si]!.map((k) => [sc[k]!.pos, t[k]!]))
    const cms = new Array<number>(text.length)
    const weak = new Array<boolean>(text.length).fill(false)
    let next = cur.e
    for (let p = text.length - 1; p >= 0; p--) {
      const x = at.get(p)
      if (x) {
        cms[p] = rel(x.s)
        weak[p] = x.weak
        next = x.s
      } else cms[p] = rel(next)
    }
    return { id: s.id, offset: start / 1000, ms, cues, chars: cms, speechEnd: rel(cur.e), weak }
  })
  return { shots: out, ratio: Math.round(ratio * 1000) / 1000, total: Math.round(last), diffs, warnings }
}

/** exec/asr.txt：逐句带时刻，模型照它写 script.md，也是核对稿子的依据。 */
export function formatAsr(url: string, r: AsrResult): string {
  const ts = (ms: number) => {
    const s = Math.max(0, ms) / 1000
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}`
  }
  const lines = [`# 口播音频转写`, '', `- 地址：${url}`, `- 时长：${(asrMs(r) / 1000).toFixed(1)} 秒`, '']
  lines.push('## 全文', '', r.text.trim(), '', '## 分句', '')
  for (const u of r.utterances) lines.push(`- [${ts(u.start_time)} → ${ts(u.end_time)}] ${u.text}`)
  return lines.join('\n') + '\n'
}
