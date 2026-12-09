/**
 * 换行由代码决定，不交给浏览器：标题、字幕都先在这里断好行，再一行一行画（每行 nowrap）。
 * - 不能断的地方：英文名和后面的数字（Nemotron 4）、数字和单位（3733 美元、25 个基点）、关键词、标点前、开括号后
 * - 能断的地方按好坏打分：标点后 > 空格 > 中英文交界 > 词边界 > 词中间（尽量不用）
 * - 宽度按字符估算（中文 1 个字宽，英文、数字约半个），留 2% 余量（和 Chrome 实测差 5% 以内）；录制时页面里再实测一遍（layoutCheckScript）
 */

const seg = new Intl.Segmenter('zh-CN', { granularity: 'word' })

const CJK = /[⺀-鿿　-〿＀-￯]/
export function charWidth(ch: string): number {
  if (CJK.test(ch)) return 1
  if (/[A-Z]/.test(ch)) return 0.68
  if (/[a-z]/.test(ch)) return 0.56
  if (/[0-9]/.test(ch)) return 0.58
  if (ch === ' ') return 0.3
  if (ch === '%') return 0.9
  return 0.45
}
export const textWidth = (t: string) => [...t].reduce((n, c) => n + charWidth(c), 0)

const NO_BREAK_BEFORE = new Set([...'，。、；：！？）》」』%,.;:!?)'])
const NO_BREAK_AFTER = new Set([...'（《「『('])
const UNITS = '个基点|基点|美元|亿元|万亿|亿|万|元|个|倍|点|岁|年|月|日|号|克|吨|桶|盎司|秒|分钟|小时|天|款|家|位|只|项|英寸|纳米|瓦|GB|TB|nm|W'
const ATOMS = [
  // 日期：2026 年 12 月 4 日、12 月 4 日、12-04
  /\d{2,4}\s?年\s?\d{1,2}\s?月(?:\s?\d{1,2}\s?[日号])?|\d{1,2}\s?月\s?\d{1,2}\s?[日号]|\d{1,2}-\d{1,2}(?: \d{1,2}:\d{2})?/g,
  // 英文、数字连成的名字，含中间的空格：Nemotron 4、GPT-6.2 Astra、M4 Pro
  /[A-Za-z0-9][A-Za-z0-9.+\-_/]*(?: [A-Za-z0-9][A-Za-z0-9.+\-_/]*)*/g,
  // 数字和单位：3733美元、25 个基点、1.72%
  new RegExp(`\\d[\\d.,]*\\s?(?:${UNITS}|%)`, 'g'),
]

export type Breaks = { lines: string[] } | { error: string }

/** 单字词边界里，这些字前后断开是自然的（虚词、介词）；其余单字边界多半是分词把一个词切开了。 */
const LIGHT = new Set([...'的了在是将和与及等把被从对向为也都就还又再已而且或但并于以其这那每各'])
/** 能接受的最差断点代价：标点 0、空格 1、中英交界和数字日期旁 2、两字词之间 3、虚词旁 4、多字词之后 5。更差的不断，报错让改写。 */
const ACCEPT = 5
/** 分词常切错、又常出现的名字：不拆开。新闻里的关键词、来源由调用方另外传进来。 */
const NAMES = ['英伟达', '美联储', '纳斯达克', '标普', '道琼斯', '创业板', '科创板', '特朗普', '马斯克', '黄仁勋', '奥特曼', '阿里巴巴', '字节跳动', '小米', '华为', '腾讯', '百度', '苹果', '谷歌', '微软', '亚马逊', '人民币', '美元', '欧元', '日元', '现货黄金', '布伦特', '国际能源署', '欧佩克']

/**
 * 把 text 断成最多 maxLines 行，每行宽度不超过 em 个字宽。protect 里的词不拆开。
 * 返回各行文字（不含首尾空格），放不下时返回 error。
 */
export function breakLines(text: string, em: number, maxLines = 2, protect: string[] = []): Breaks {
  const chars = [...text.trim()]
  const s = chars.join('')
  const limit = em * 0.98
  if (textWidth(s) <= limit) return { lines: [s] }
  if (maxLines < 2) return { error: `一行放不下（约 ${textWidth(s).toFixed(1)} 个汉字宽，最多 ${limit.toFixed(1)}，英文字母和数字算半个）` }

  // 每个位置 i（chars[i-1] 和 chars[i] 之间）的代价；Infinity 表示不能断
  const n = chars.length
  const cost = new Array<number>(n + 1).fill(20)
  cost[0] = cost[n] = Infinity
  const block = (from: number, to: number) => { for (let i = from + 1; i < to; i++) cost[i] = Infinity }
  // 代码单元下标 → 字符下标
  const cpIndex: number[] = []
  { let k = 0; for (const c of chars) { cpIndex.push(k); k += c.length } cpIndex.push(k) }
  const toChar = (unit: number) => cpIndex.findIndex((u) => u >= unit)
  const edges: number[] = []
  for (const re of ATOMS)
    for (const m of s.matchAll(re)) {
      const a = toChar(m.index!), b = toChar(m.index! + m[0].length)
      block(a, b)
      edges.push(a, b)
    }

  for (const w of [...NAMES, ...protect]) {
    if (!w) continue
    let at = s.indexOf(w)
    while (at >= 0) { block(toChar(at), toChar(at + w.length)); at = s.indexOf(w, at + 1) }
  }
  // 数字、日期、英文名的两边断开很自然（除非落在别的不能拆的词里）
  for (const e of edges) if (e > 0 && e < n && cost[e] !== Infinity) cost[e] = Math.min(cost[e]!, 2)
  // 词边界：两边都是两字以上的词好一点，一字词（常是分错的）差一点
  const words = [...seg.segment(s)]
  for (let k = 1; k < words.length; k++) {
    const i = toChar(words[k]!.index)
    if (cost[i] === Infinity) continue
    const a = [...words[k - 1]!.segment].length, b = [...words[k]!.segment].length
    const near = LIGHT.has(chars[i - 1]!) || LIGHT.has(chars[i]!)
    cost[i] = Math.min(cost[i]!, a >= 2 && b >= 2 ? 3 : near ? 4 : a >= 2 ? 5 : 8)
  }
  for (let i = 1; i < n; i++) {
    if (cost[i] === Infinity) continue
    const prev = chars[i - 1]!, next = chars[i]!
    if (NO_BREAK_BEFORE.has(next) || NO_BREAK_AFTER.has(prev)) { cost[i] = Infinity; continue }
    if (/[，。、；：！？,;:!?]/.test(prev)) cost[i] = 0
    else if (prev === ' ' || next === ' ') cost[i] = Math.min(cost[i]!, 1)
    else if (CJK.test(prev) !== CJK.test(next)) cost[i] = Math.min(cost[i]!, 2)
  }

  // 两行：挑代价加不平衡度最小的位置；最后一行太短（≤2 字）重罚
  let best: { i: number; score: number } | undefined
  for (let i = 1; i < n; i++) {
    if (cost[i] === Infinity) continue
    const a = chars.slice(0, i).join('').trimEnd(), b = chars.slice(i).join('').trimStart()
    const wa = textWidth(a), wb = textWidth(b)
    if (wa > limit || wb > limit) continue
    const short = [...b.replace(/[\s\p{P}]/gu, '')].length <= 2 ? 30 : 0
    const score = cost[i]! * 4 + (Math.abs(wa - wb) / limit) * 10 + short
    if (!best || score < best.score) best = { i, score }
  }
  if (!best) return { error: `两行放不下（约 ${textWidth(s).toFixed(1)} 字宽，两行最多 ${(limit * 2).toFixed(1)}），要改短` }
  if (cost[best.i]! > ACCEPT) {
    const at = chars.slice(Math.max(0, best.i - 6), best.i).join('') + '｜' + chars.slice(best.i, best.i + 6).join('')
    return { error: `找不到好的换行处，只能断在「${at}」这种词中间。改短一点，或在逗号处拆开` }
  }
  return { lines: [chars.slice(0, best.i).join('').trimEnd(), chars.slice(best.i).join('').trimStart()] }
}

/** 标题区和字幕区各能放多少字宽（和 visuals.ts 的样式一致）。 */
export const HEADLINE = { em: 960 / 66, lines: 2 }
export const SUBTITLE = { em: 960 / 50, lines: 2 }
/** 片头清单里每条标题的文字区（去掉左右内边距和序号）。每条只能占一行。 */
export const COVER_ITEM = { em: (960 - 56 - 60) / 42, lines: 1 }
/** 片头清单放不下时字号最多缩到 34px：检查按这个宽度，排版按实际长度缩字。 */
export const COVER_ITEM_MIN = { em: (960 - 56 - 60) / 34, lines: 1 }
/** 这条标题在片头清单里用多大的字（34～42px）才能一行放下。 */
export const coverItemPx = (headline: string) => Math.max(34, Math.min(42, Math.floor(((960 - 56 - 60) * 0.98) / Math.max(textWidth(headline.trim()), 1))))

/**
 * 录制时在页面里实测：每一行（.ln）的实际宽度不能超过所在区域，行数不能超。
 * 结果写到 body[data-layout] 并 console.log 出来（html-to-video 的 console 字段会带回）。
 */
export const layoutCheckScript = `<script>
addEventListener('load', async () => {
  try { await document.fonts.ready } catch {}
  const out = []
  for (const box of document.querySelectorAll('[data-check]')) {
    const max = +box.dataset.lines || 2
    const lines = [...box.querySelectorAll('.ln')]
    const problems = []
    if (lines.length > max) problems.push(lines.length + ' 行，最多 ' + max + ' 行')
    // 每行是 nowrap 的块：内容比块宽时 scrollWidth 会大于 clientWidth
    lines.forEach((ln, i) => { const over = ln.scrollWidth - ln.clientWidth; if (over > 2) problems.push('第 ' + (i + 1) + ' 行超出 ' + over + 'px') })
    if (problems.length) out.push({ box: box.dataset.check, lines: lines.map((l) => l.textContent), problems })
  }
  document.body.dataset.layout = JSON.stringify(out)
  console.log('LAYOUT_CHECK ' + JSON.stringify(out))
})
</script>`
