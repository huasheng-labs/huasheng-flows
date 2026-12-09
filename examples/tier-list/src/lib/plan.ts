/** plan.json 的格式、读取与校验（格式说明见 skills/tier-list/SKILL.md）。 */

import { FILES, readText } from './files.ts'

export const FPS = 30
export const LEAD_FRAMES = 6 // 片头静音
export const GAP_FRAMES = 6 // 镜间气口
export const TAIL_FRAMES = 45 // 片尾留白
/** 动画参数：服务端算音效落点、board.js 画画面，两边用同一组数。 */
export const ANIM = { pop: 0.45, fly_lead: 0.25, fly: 0.55, reflow: 0.35 }

export const CANVAS = {
  landscape: { w: 1920, h: 1080, sub_max: 22 },
  portrait: { w: 1080, h: 1920, sub_max: 14 },
} as const
export type CanvasName = keyof typeof CANVAS

export const DEFAULT_TIERS: Tier[] = [
  { name: '夯', color: '#D7322B' },
  { name: '顶尖', color: '#EE7A31' },
  { name: '人上人', color: '#FCE45C' },
  { name: 'NPC', color: '#FBF3D6' },
  { name: '拉完了', color: '#FFFFFF' },
]

export interface Tier {
  name: string
  color: string
  text?: string
}

export interface Item {
  id: string
  name: string
  tier: string
  query?: string
  /** 自备图：https 地址，或项目目录里的相对路径。 */
  image?: string
  /** 换掉落位音效；null 表示这个物品落位不响。 */
  sfx?: string | null
  /** "text"：用文字卡片（档位色底 + 物品名），不搜图。只在用户明确要文字卡片时写。 */
  card?: 'text'
}

export interface ShotEvent {
  do: 'show' | 'place'
  item: string
  at?: string
}

export interface Shot {
  id: string
  text: string
  speak?: string
  hold?: number
  events?: ShotEvent[]
}

export interface Voice {
  voice_id: number
  voice_type: 0 | 1
  name?: string
}

export interface Bgm {
  bgm_id: number
  song?: string
  volume?: number
}

export interface Plan {
  title: string
  canvas?: CanvasName
  voice?: Voice
  /** 用户上传的口播音频地址（https）：填了就走 hd_align，不用 hd_tts。填了不需要写 voice。 */
  voiceover_url?: string
  bgm?: Bgm | null
  tiers: Tier[]
  show_name?: boolean
  show_title?: boolean
  /** 最后若干秒的独立画面标题，沿用已录的配音和成片总长。 */
  end_title?: { text: string; seconds: number }
  target_seconds?: number
  sfx?: boolean
  card_style?: 'auto' | 'all' | 'mixed'
  items: Item[]
  shots: Shot[]
}

export function canvasOf(g: Plan) {
  const name: CanvasName = g.canvas === 'portrait' ? 'portrait' : 'landscape'
  return { name, ...CANVAS[name] }
}

/** 只去空白：口播稿逐字为准。 */
export const norm = (s: string) => (s ?? '').replace(/\s+/g, '')

/** script.md 的「## 口播稿」正文。 */
export function voiceover(): string {
  const txt = readText(FILES.script)
  if (!txt) return ''
  const m = /^##\s*口播稿[^\n]*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/m.exec(txt)
  return m ? m[1]!.replace(/<!--[\s\S]*?-->/g, '').trim() : ''
}

export function loadPlan(): Plan {
  const raw = readText(FILES.plan)
  if (raw === undefined) throw new Error(`还没有 ${FILES.plan}：先按 tier-list skill（SKILL.md）里的格式写 plan.json`)
  let g: Plan
  try {
    g = JSON.parse(raw) as Plan
  } catch (e) {
    throw new Error(`${FILES.plan} 不是合法 JSON：${(e as Error).message}`)
  }
  g.tiers = Array.isArray(g.tiers) && g.tiers.length ? g.tiers : DEFAULT_TIERS
  g.items = Array.isArray(g.items) ? g.items : []
  g.shots = Array.isArray(g.shots) ? g.shots : []
  return g
}

const HEX = /^#[0-9A-Fa-f]{6}$/
const ID = /^[A-Za-z0-9_-]+$/
export const SFX_IDS = ['airy-short-whoosh', 'ui-pop-up-alert', 'taiko-hit', 'record-scratch-stop'] as const

export function lint(g: Plan): { errors: string[]; warnings: string[] } {
  const errs: string[] = []
  const warns: string[] = []
  if (g.end_title !== undefined && (!g.end_title || typeof g.end_title.text !== 'string' || !g.end_title.text.trim() || g.end_title.text.length > 80 || !Number.isFinite(g.end_title.seconds) || g.end_title.seconds <= 0)) errs.push('end_title 需要 1–80 个字的 text 和大于零的显示秒数 seconds')
  if (g.target_seconds !== undefined && (!Number.isFinite(g.target_seconds) || g.target_seconds <= 0)) errs.push('target_seconds 必须是大于零的秒数')
  if (typeof g.title !== 'string' || !g.title.trim()) errs.push('缺 title（片名）')
  if (g.canvas !== undefined && !(g.canvas in CANVAS)) errs.push(`canvas「${g.canvas}」只能是 landscape / portrait`)
  if (g.card_style !== undefined && !['auto', 'all', 'mixed'].includes(g.card_style)) errs.push(`card_style「${g.card_style}」只能是 auto / all / mixed`)
  const tiers = g.tiers.map((t) => t?.name ?? '')
  if (tiers.length < 2 || tiers.length > 7) errs.push(`tiers 要 2~7 档，现在 ${tiers.length} 档`)
  if (new Set(tiers).size !== tiers.length) errs.push('tiers 档名重复')
  for (const t of g.tiers) {
    if (!t?.name) errs.push('有档位缺 name')
    if (!HEX.test(t?.color ?? '')) errs.push(`档位「${t?.name}」color 要写成 #RRGGBB`)
    if (t?.text !== undefined && !HEX.test(t.text)) errs.push(`档位「${t.name}」text 要写成 #RRGGBB`)
  }
  if (g.voice !== undefined) {
    const v = g.voice
    if (!Number.isInteger(v?.voice_id) || v.voice_id <= 0 || ![0, 1].includes(v.voice_type)) errs.push('voice 要写 list_voices 返回的 engines[].voice_id（正整数）和该音色的 voice_type（0 / 1）')
  }
  if (g.voiceover_url !== undefined) {
    if (typeof g.voiceover_url !== 'string' || !/^https?:\/\//.test(g.voiceover_url)) errs.push('voiceover_url 要写音频的 http(s) 地址（本地文件先用 oss_upload_presign 传上去）')
    if (g.voice) warns.push('plan 里同时写了 voice 和 voiceover_url：用上传的音频，voice 只留在 plan 里不影响出片')
  }
  if (g.bgm) {
    if (!Number.isInteger(g.bgm.bgm_id) || g.bgm.bgm_id <= 0) errs.push('bgm 要写 bgm_id（recommend_bgm / list_bgm 返回的 sid），不要 BGM 就写 null')
    if (g.bgm.volume !== undefined && !(g.bgm.volume >= 0 && g.bgm.volume <= 1)) errs.push('bgm.volume 要在 0~1 之间')
  }

  const items = new Map<string, Item>()
  for (const it of g.items) {
    const iid = it?.id ?? ''
    if (!ID.test(iid)) errs.push(`物品 id「${iid}」只能用字母数字 _ -`)
    if (items.has(iid)) errs.push(`物品 id「${iid}」重复`)
    items.set(iid, it)
    if (!it.name) errs.push(`物品 ${iid} 缺 name`)
    if (!tiers.includes(it.tier)) errs.push(`物品 ${iid} 的 tier「${it.tier}」不在 tiers 里（${tiers.join('/')}）`)
    if (it.card !== undefined && it.card !== 'text') errs.push(`物品 ${iid} 的 card 只能写 "text"（文字卡片）`)
    if (!it.query && !it.image && it.card !== 'text') errs.push(`物品 ${iid} 要写 query（搜图词）或 image（自备图）；用户明确要文字卡片才写 "card": "text"`)
    if (it.sfx !== undefined && it.sfx !== null && !(SFX_IDS as readonly string[]).includes(it.sfx)) errs.push(`物品 ${iid} 的 sfx「${it.sfx}」只能是 ${SFX_IDS.join(' / ')} 或 null`)
  }
  if (g.items.length === 0) errs.push('items 是空的')

  const vo = norm(voiceover())
  const joined = norm(g.shots.map((s) => s?.text ?? '').join(''))
  if (!vo) errs.push(`${FILES.script} 的「## 口播稿」是空的`)
  else if (joined !== vo) {
    let i = 0
    while (i < Math.min(joined.length, vo.length) && joined[i] === vo[i]) i++
    const around = (s: string) => s.slice(Math.max(0, i - 8), i + 12)
    errs.push(`shots[].text 拼起来和口播稿不一致（第 ${i} 字附近）：稿「${around(vo)}」 vs 镜「${around(joined)}」`)
  }

  const shown = new Map<string, string>()
  const placed = new Map<string, string>()
  const sids = new Set<string>()
  g.shots.forEach((s, si) => {
    const sid = s?.id ?? ''
    if (!ID.test(sid) || sids.has(sid)) errs.push(`镜 id「${sid}」非法或重复`)
    sids.add(sid)
    if (!s.text?.trim()) errs.push(`镜 ${sid} text 为空`)
    if (s.hold !== undefined && !(s.hold >= 0 && s.hold <= 10)) errs.push(`镜 ${sid} hold 要在 0~10 秒之间`)
    for (const e of s.events ?? []) {
      if (e.do !== 'show' && e.do !== 'place') {
        errs.push(`镜 ${sid} 事件 do「${e.do}」只能是 show / place`)
        continue
      }
      if (!items.has(e.item)) {
        errs.push(`镜 ${sid} 事件引用了不存在的物品「${e.item}」`)
        continue
      }
      if (e.at && !s.text.includes(e.at)) errs.push(`镜 ${sid} 事件 at「${e.at}」不在本镜 text 里`)
      const book = e.do === 'show' ? shown : placed
      if (book.has(e.item)) errs.push(`物品 ${e.item} ${e.do} 了两次（镜 ${book.get(e.item)} 和 ${sid}）`)
      if (e.do === 'place' && !shown.has(e.item) && g.shots.slice(si + 1).some((t) => (t.events ?? []).some((x) => x.do === 'show' && x.item === e.item))) {
        errs.push(`物品 ${e.item} 先 place 后 show`)
      }
      if (e.do === 'place' && shown.get(e.item) === sid) {
        const order = (s.events ?? []).filter((x) => x.item === e.item).map((x) => x.do)
        if (order.join() !== 'show,place') errs.push(`镜 ${sid} 里物品 ${e.item} 的 show 要写在 place 前面`)
      }
      book.set(e.item, sid)
    }
  })
  for (const iid of items.keys()) {
    if (!placed.has(iid)) errs.push(`物品 ${iid} 没有 place 事件（每个物品都要落进一档）`)
    if (!shown.has(iid)) warns.push(`物品 ${iid} 没有 show：会直接从顶上掉进档位，不在中央亮相`)
  }
  const onStage: string[] = []
  for (const s of g.shots) {
    for (const e of s.events ?? []) {
      if (e.do === 'show') {
        if (onStage.length) warns.push(`镜 ${s.id} show ${e.item} 时 ${onStage.join('、')} 还在中央没落位：会并排显示`)
        onStage.push(e.item)
      } else {
        const k = onStage.indexOf(e.item)
        if (k >= 0) onStage.splice(k, 1)
      }
    }
  }
  if (!g.voice && !g.voiceover_url) warns.push('还没写 voice 也没有 voiceover_url：配音前先用 list_voices 选一个音色写进 plan.json，或者把口播音频地址写进 voiceover_url')
  return { errors: errs, warnings: warns }
}

/** 读 plan 并校验，有错误就抛出（工具开头都先调它）。 */
export function checkedPlan(): { plan: Plan; warnings: string[] } {
  const plan = loadPlan()
  const { errors, warnings } = lint(plan)
  if (errors.length) throw new Error(`plan.json 有 ${errors.length} 处错误，先改好：\n- ${errors.join('\n- ')}`)
  return { plan, warnings }
}
