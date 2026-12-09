/** 配音结果 → 时间轴：每镜时长 = 口播 + 气口（帧对齐），物品 show / place 时刻挂在口播字上，字幕按标点断行。 */

import { ANIM, FPS, GAP_FRAMES, LEAD_FRAMES, TAIL_FRAMES, canvasOf, type Plan } from './plan.ts'

/** [开始毫秒, 结束毫秒, 文本]：tts 返回的 SRT 一行一条。 */
export type Cue = [number, number, string]

export interface ShotAudio {
  /** 已用 oss_upload_presign 转存，url 是上传后的读取地址，可以写进快照（平台会转成长期文件）。 */
  uploaded?: boolean
  /** 原配音在项目里的本地副本（gen/voice/…），转存中断或要重传时从这里读。 */
  file?: string
  /** 原始地址（tts 的 audio_url 或用户上传口播的地址）：本地副本按它命名。 */
  source?: string
  /** url 的过期时间（unix 秒）：交快照前离过期不到 2 小时就从本地副本重传。 */
  expires_at?: number
  sha: string
  url: string
  ms: number
  cues: Cue[]
  /** 上传口播：本镜在整段音频 url 里的起点（秒）。tts 的每镜一个文件，没有这个字段。 */
  offset?: number
  /** 上传口播：text 每个字开始发声的毫秒（hd_align 按编辑距离对齐算好）。有它就不再用 cues 推算。 */
  chars?: number[]
  /** 上传口播：本镜最后一个字说完的毫秒。tts 没有这个字段，按 ms 算（tts 字幕结束就是文件结尾）。 */
  speechEnd?: number
}

export interface Sub {
  s: number
  e: number
  t: string
}

export interface TimelineShot {
  id: string
  text: string
  start: number
  dur: number
  audio: number
  url: string
  /** 本镜口播在 url 里的起点（秒），上传口播才有。 */
  offset?: number
  subs: Sub[]
}

export interface TimelineItem {
  id: string
  name: string
  tier: number
  show?: number
  fly?: number
  land?: number
}

export interface Timeline {
  key: string
  canvas: string
  total_frames: number
  total: number
  shots: TimelineShot[]
  items: TimelineItem[]
  warnings: string[]
}

export function parseSrt(srt: string | undefined): Cue[] {
  if (!srt) return []
  const ms = (t: string) => {
    const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(t)
    return m ? ((+m[1]! * 60 + +m[2]!) * 60 + +m[3]!) * 1000 + +m[4]!.padEnd(3, '0').slice(0, 3) : 0
  }
  const out: Cue[] = []
  for (const block of srt.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n').filter((l) => l.trim())
    const k = lines.findIndex((l) => l.includes('-->'))
    if (k < 0) continue
    const [a, b] = lines[k]!.split('-->')
    const text = lines.slice(k + 1).join('')
    if (text) out.push([ms(a!), ms(b!), text])
  }
  return out
}

const PUNCT = '，。！？；：、,.!?;:…—'
const isAsciiAlnum = (c: string) => /^[A-Za-z0-9]$/.test(c)
const weight = (c: string): number => (/\s/.test(c) ? 0 : PUNCT.includes(c) ? 0.6 : isAsciiAlnum(c) ? 1.2 : 1)
const chars = (s: string) => [...s]

/** 原文每个字开始发声的毫秒：句级时间内按字重插值，再逐字对齐回原文；对不上时整段按字重铺开。 */
export function charMs(text: string, cues: Cue[], audioMs: number): number[] {
  const seq: Array<[string, number]> = []
  for (const [s, e, t] of cues) {
    const cs = chars(t)
    const ws = cs.map(weight)
    const tot = ws.reduce((a, b) => a + b, 0) || 1
    let cum = 0
    cs.forEach((c, i) => {
      seq.push([c, s + ((e - s) * cum) / tot])
      cum += ws[i]!
    })
  }
  const tc = chars(text)
  let out: number[] = []
  let j = 0
  let last = 0
  let hit = 0
  for (const c of tc) {
    let k = -1
    for (let d = 0; d < 6 && j + d < seq.length; d++) {
      if (seq[j + d]![0] === c) {
        k = j + d
        break
      }
    }
    if (k >= 0) {
      last = Math.max(last, seq[k]![1])
      j = k + 1
      hit++
    }
    out.push(last)
  }
  const alnum = tc.filter((c) => /[\p{L}\p{N}]/u.test(c)).length
  if (!seq.length || hit < 0.8 * Math.max(1, alnum)) {
    const ws = tc.map(weight)
    const tot = ws.reduce((a, b) => a + b, 0) || 1
    const span = audioMs * 0.96
    let cum = 0
    out = ws.map((w) => {
      const v = (span * cum) / tot
      cum += w
      return v
    })
  }
  return out.map((x) => Math.round(x))
}

const BREAK = '，。！？；：、,!?;…'
const disp = (s: string) => chars(s).reduce((a, c) => a + (/\s/.test(c) ? 0 : c.charCodeAt(0) < 128 ? 0.55 : 1), 0)

/** 一镜口播切成字幕行：按标点断句，过长等分（不切断数字 / 西文），过短并给邻句。标点不上屏。 */
export function makeSubs(text: string, cms: number[], audioMs: number, subMax: number): Sub[] {
  const t = chars(text)
  const spans: Array<[number, number]> = []
  let st = 0
  t.forEach((c, i) => {
    if (!BREAK.includes(c)) return
    if (',.'.includes(c) && i > 0 && i < t.length - 1 && /\d/.test(t[i - 1]!) && /\d/.test(t[i + 1]!)) return
    if (i > st) spans.push([st, i])
    st = i + 1
  })
  if (st < t.length) spans.push([st, t.length])
  const seg = (a: number, b: number) => t.slice(a, b).join('')
  const split: Array<[number, number]> = []
  for (const [a, b] of spans.filter(([a, b]) => seg(a, b).trim())) {
    const n = disp(seg(a, b))
    if (n <= subMax) {
      split.push([a, b])
      continue
    }
    const target = n / Math.ceil(n / subMax)
    let cur = a
    let acc = 0
    for (let i = a; i < b; i++) {
      acc += disp(t[i]!)
      const tight = i + 1 < b && /[0-9A-Za-z.%]/.test(t[i]!) && /[0-9A-Za-z.%]/.test(t[i + 1]!)
      if (acc >= target && i + 1 < b && !tight) {
        split.push([cur, i + 1])
        cur = i + 1
        acc = 0
      }
    }
    if (cur < b) split.push([cur, b])
  }
  const merged: Array<[number, number]> = []
  for (const [a, b] of split) {
    const prev = merged[merged.length - 1]
    if (prev && (disp(seg(prev[0], prev[1])) <= 4 || disp(seg(a, b)) <= 4) && disp(seg(prev[0], b)) <= subMax) {
      prev[1] = b
      continue
    }
    merged.push([a, b])
  }
  return merged.map(([a, b], i) => {
    const line = chars(seg(a, b))
      .map((c) => (BREAK.includes(c) ? ' ' : c))
      .join('')
      .replace(/—/g, '')
      .trim()
      .replace(/ +/g, ' ')
    const s = cms[a] ?? 0
    const e = i + 1 < merged.length ? cms[merged[i + 1]![0]]! : audioMs
    return { s: Math.round(s), e: Math.round(Math.max(e, s + 200)), t: line }
  })
}

/** 词在原文里的字序号（按 code point 计，和 charMs 的下标一致）。 */
function wordMs(text: string, cms: number[], word: string, last: boolean): number | undefined {
  const i = last ? text.lastIndexOf(word) : text.indexOf(word)
  if (i < 0) return undefined
  return cms[chars(text.slice(0, i)).length]
}

/** place 挂在哪个词上：写了 at 用 at（第一次出现），没写就用本镜里最后一次出现的档名。返回词和它在 text 里的字序号（code point）。 */
export function placeAnchor(text: string, at: string | undefined, tier: string): { word: string; pos: number } | undefined {
  const word = at ?? (text.includes(tier) ? tier : undefined)
  if (!word) return undefined
  const i = at ? text.indexOf(word) : text.lastIndexOf(word)
  if (i < 0) return undefined
  return { word, pos: chars(text.slice(0, i)).length }
}

/** 本镜最后几个念得出的字，写进提示里指明落位时刻。 */
const tail = (text: string) => chars(text).filter((c) => /[\p{L}\p{N}]/u.test(c)).slice(-8).join('')

const r3 = (v: number) => Math.round(v * 1000) / 1000

/** gap：镜与镜之间加的气口帧数。上传口播的切点已经落在说话人的停顿里，传 0 保持原节奏。 */
export function buildTimeline(g: Plan, audio: Record<string, ShotAudio>, key: string, gap = GAP_FRAMES): Timeline {
  const tierNames = g.tiers.map((t) => t.name)
  const items = new Map(g.items.map((it) => [it.id, it]))
  const cv = canvasOf(g)
  const warnings: string[] = []
  let t = LEAD_FRAMES
  const shots: TimelineShot[] = []
  const ev = new Map<string, { show?: number; fly?: number; land?: number }>()
  g.shots.forEach((s, si) => {
    const a = audio[s.id]
    if (!a) throw new Error(`${s.id} 还没有配音`)
    let frames = Math.ceil((a.ms / 1000) * FPS) + gap + Math.round((s.hold ?? 0) * FPS)
    if (si === g.shots.length - 1) frames += TAIL_FRAMES
    const cms = a.chars ?? charMs(s.text, s.speak ? [] : a.cues, a.ms)
    const st = t / FPS
    // 落位最晚到本镜最后一帧，不落进下一镜（上传口播镜间没有气口，最容易越界）
    const lastFrame = (t + frames - 1) / FPS
    for (const e of s.events ?? []) {
      const it = items.get(e.item)!
      const rec = ev.get(e.item) ?? {}
      ev.set(e.item, rec)
      if (e.do === 'show') {
        const ms = e.at ? (wordMs(s.text, cms, e.at, false) ?? 0) : 0
        rec.show = r3(st + Math.max(0, ms - 80) / 1000)
      } else {
        const anchor = placeAnchor(s.text, e.at, it.tier)
        const ms = anchor ? cms[anchor.pos] : undefined
        let fly: number
        if (ms !== undefined) {
          // 说到这个词前 fly_lead 起飞，词刚出口后落位
          fly = Math.max(st + 0.05, st + ms / 1000 - ANIM.fly_lead)
        } else {
          // 本镜没说档名：最后一个字说完的那一刻落位
          fly = Math.max(st + 0.05, st + (a.speechEnd ?? a.ms) / 1000 - ANIM.fly)
          const why = e.at ? `at「${e.at}」不在本镜文字里` : `本镜没说档名「${it.tier}」`
          warnings.push(`镜 ${s.id}：${why}，${it.name} 在「…${tail(s.text)}」说完时落位（要换时机就给 place 写 at）`)
        }
        let land = fly + ANIM.fly
        if (land > lastFrame) {
          land = lastFrame
          fly = land - ANIM.fly
        }
        rec.fly = r3(fly)
        rec.land = r3(land)
      }
    }
    shots.push({
      id: s.id,
      text: s.text,
      start: r3(st),
      dur: r3(frames / FPS),
      audio: r3(a.ms / 1000),
      url: a.url,
      ...(a.offset !== undefined ? { offset: a.offset } : {}),
      subs: makeSubs(s.text, cms, a.ms, cv.sub_max),
    })
    t += frames
  })
  const outItems: TimelineItem[] = g.items.map((it) => {
    const e = ev.get(it.id) ?? {}
    if (e.show !== undefined && e.fly !== undefined && e.show > e.fly) e.show = e.fly
    return { id: it.id, name: it.name, tier: tierNames.indexOf(it.tier), ...e }
  })
  if (g.target_seconds && Math.abs(t / FPS - g.target_seconds) > Math.max(2, g.target_seconds * 0.05)) {
    warnings.push(`实测片长 ${r3(t / FPS)} 秒，目标 ${g.target_seconds} 秒。请先告知用户差额，调整口播稿或停留时间后再交付。`)
  }
  return { key, canvas: cv.name, total_frames: t, total: r3(t / FPS), shots, items: outItems, warnings }
}
