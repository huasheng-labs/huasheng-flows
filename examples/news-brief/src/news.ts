/**
 * 选新闻卡片（MCP Apps）：模型搜好候选新闻后出一张卡片，用户勾选、排顺序、填署名，确认后才写稿。
 *
 * - save_news：模型可见、带 UI。记下候选，新候选替换旧的，卡片按 plan_id 认领
 * - get_news / decide_news：visibility ['app']，只给卡片调
 * - confirm_news：用户在对话里定下新闻时由模型调，和卡片上确认走同一条路
 * - 卡片只在用户指向、聚焦时才查状态（理由同 storyboard-card.ts）
 */

import type { CallToolResult, McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { ACCENTS, AccentSchema, type Host } from './host.ts'
import { breakLines, COVER_ITEM_MIN, HEADLINE } from './lines.ts'
import { defaultColumn, defaultWindow, type Section, SECTION_KEYS, sectionList, sectionWord, type Window } from './sections.ts'
import { flowErrorResult, withFlowErrors } from './tool-errors.ts'

const CARD_URI = 'ui://news/card.html'
const CARD_MIME = 'text/html;profile=mcp-app'

/** 一期选几条：建议 5 条，卡片允许 3～6 条。 */
export const PICK_MIN = 3
export const PICK_MAX = 6
/** 候选至少几条：比默认选的 5 条多，用户才有得挑。新闻少的板块传 sparse 可以放宽到 PICK_MIN。 */
export const CANDIDATES_MIN = 7

const NewsItemSchema = z.object({
  headline: z.string().trim().min(4).max(26).describe('画面上的标题，12～18 字，说清谁做了什么；片头清单里每条只占一行，最多约 19 个汉字宽（字母数字算半个）'),
  summary: z.string().trim().min(10).max(120).describe('一句话摘要：发生了什么、关键数字'),
  source: z.string().trim().min(1).max(20).describe('来源站点名，如「澎湃新闻」'),
  published: z.string().trim().min(4).max(20).describe('发布时间，北京时间，如「12-03 20:15」或「2026-12-03」'),
  url: z.string().url().describe('原文链接'),
  image_query: z.string().trim().min(2).max(30).describe('配图搜索词：写画面里该出现的具体东西，如「英伟达 GTC 黄仁勋 演讲」'),
  keyword: z.string().trim().optional().describe('标题里最该被看到的那个词（2～6 字最好，最多 8 字），原样取自 headline，一般是主角：公司、人、产品或关键数字，如「英伟达」「3000 美元」'),
})

export type Story = z.infer<typeof NewsItemSchema>

export interface NewsPlan {
  id: number
  section: Section
  /** 收多久内的新闻：day 今天、week 本周（片头片尾跟着说「今天」「本周」） */
  window: Window
  items: Story[]
  /** 卡片上预填的封面标题和主题色 */
  column: string
  accent: string
  decision?: 'confirmed' | 'revise'
  /** 确认时选中的候选编号（从 1 起），按播出顺序。 */
  picks?: number[]
}

/** 用户在卡片或对话里定下的本期设定 */
export interface IssueSettings {
  picks: number[]
  column: string
  accent: string
  host: Host | null
}

export interface NewsStore {
  get(): NewsPlan | undefined
  /** 记下候选（还没决定）。 */
  set(plan: NewsPlan): Promise<void>
  /** 用户定下了：按 picks 定本期新闻，记下标题、颜色、署名。 */
  confirm(plan: NewsPlan, settings: IssueSettings): Promise<void>
  host(): Host | undefined
  /** 这个板块上次用的标题、上次的主题色 */
  lastColumn(section: Section): string | undefined
  lastAccent(): string | undefined
}

const SectionSchema = z.enum(SECTION_KEYS).describe(`本期板块：${sectionList()}。混着做时选这期的重点`)
const ColumnSchema = z.string().trim().min(2).max(14).describe('封面标题，会直接出现在片头封面上')

const json = (data: Record<string, unknown>): CallToolResult => ({ content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data })

function checkPicks(plan: NewsPlan, picks: number[]): string | undefined {
  if (picks.length < PICK_MIN || picks.length > PICK_MAX) return `要选 ${PICK_MIN}～${PICK_MAX} 条，现在是 ${picks.length} 条`
  if (new Set(picks).size !== picks.length) return '有重复的编号'
  const bad = picks.find((n) => n < 1 || n > plan.items.length)
  if (bad !== undefined) return `没有第 ${bad} 条候选（共 ${plan.items.length} 条）`
  return undefined
}

export function registerNewsCard(server: McpServer, store: NewsStore): void {
  // 卡片工具只要被调就会出卡片，失败的也会留一张用不了的卡片在页面上。
  // 所以内容检查放在没有卡片的 check_news 里，检查通过才调 save_news 出卡片；save_news 不带参数，只展示检查通过的那一批。
  const NewsInput = z.object({ section: SectionSchema, window: z.enum(['day', 'week']).optional().describe('这期收多久内的新闻：day 最近一两天，week 最近 7 天。不填用板块的默认（科学、航天按周，其余按天）；用户说了「本周」「这周」「一周」就填 week，说了「今天」就填 day'), items: z.array(NewsItemSchema).min(PICK_MIN).max(12), column: ColumnSchema.optional(), sparse: z.boolean().optional().describe('这个板块、这个时间段确实搜不到 7 条以上时填 true（多搜几组词之后），候选可以少到 3 条') })
  let checked: { plan: Omit<NewsPlan, 'id'>; droppedKw: number[] } | undefined

  server.registerTool(
    'check_news',
    {
      description:
        `把候选新闻展示在界面卡片上，用户在这一张卡片上一次定好：勾 ${PICK_MIN}～${PICK_MAX} 条新闻并排序（默认前 5 条）、封面标题、主播署名、主题色。候选按你推荐的播出顺序排，最值得看的放前面。` +
        'column 是封面大标题。用户在对话里说了标题就原样填。有主播署名时，标题要带上署名，由你按署名的样子来拼：短的人名、昵称直接放前面（「小花生科技快报」「老王财经快报」），已经像栏目名的就用它本身或稍加改动；署名太长放不进 14 字时可以不带。没有署名时不填，用这个板块上次的标题或默认标题（「科技圈资讯快报」这类）。' +
        '卡片出来后本轮结束；用户说过「你定 / 自己发挥」时不等，接着调 confirm_news。新候选会替换旧的' +
        '这一步只检查、不出卡片：标题能不能排进画面、关键词对不对。通过后再调 save_news（不用带参数）把这批候选展示出来；没通过就按提示改，再调 check_news。',
      inputSchema: NewsInput,
    },
    withFlowErrors(async ({ section, window, items, column, sparse }): Promise<CallToolResult> => {
      // 候选太少用户没得挑：不算失败（失败会显示给用户），让 agent 补够再来
      if (items.length < CANDIDATES_MIN && !sparse) {
        checked = undefined
        return { content: [{ type: 'text', text: `只有 ${items.length} 条候选，默认要选 5 条，用户没得挑。再搜两三组词，补到 8–10 条再 check_news；确实搜不到时（新闻少的板块、按天收）加 sparse: true 再提交。还没出卡片，先别调 save_news` }] }
      }
      // 关键词不在标题里、或太长时不拒，直接不划这个词（只是少一处强调），在结果里说一声
      const droppedKw: number[] = []
      items = items.map((it, i) => {
        if (!it.keyword) return it
        if (it.headline.includes(it.keyword) && [...it.keyword].length <= 8) return it
        droppedKw.push(i + 1)
        const { keyword: _k, ...rest } = it
        return rest
      })
      // 标题在新闻页上最多两行、在片头清单里只能一行，按实际字宽检查；排不好（太长、只能断在词中间）就要改写
      const badLines = items.flatMap((it, i) => {
        const p = [it.keyword ?? '', it.source]
        const r = breakLines(it.headline, HEADLINE.em, HEADLINE.lines, p)
        const c = breakLines(it.headline, COVER_ITEM_MIN.em, 1, p)
        return 'error' in r ? [`第 ${i + 1} 条「${it.headline}」：${r.error}`] : 'error' in c ? [`第 ${i + 1} 条「${it.headline}」在片头清单里要一行放下：${c.error}`] : []
      })
      if (badLines.length) {
        checked = undefined
        return flowErrorResult(`这些标题在画面上排不好，改写后重新 check_news：${badLines.join('；')}`)
      }
      const host = store.host()
      // 有署名时封面大标题要带上它。agent 没给 column、沿用的标题里又没有署名时，
      // 短署名直接拼成「<署名><板块>快报」，长的保持原标题；agent 想要更合适的写法就传 column
      const last = store.lastColumn(section) ?? defaultColumn(section)
      const named = host && !last.includes(host.name) && [...`${host.name}${sectionWord(section)}快报`].length <= 14 ? `${host.name}${sectionWord(section)}快报` : undefined
      checked = {
        droppedKw,
        plan: { section, window: window ?? defaultWindow(section), items, column: column ?? named ?? last, accent: store.lastAccent() ?? ACCENTS[0].value },
      }
      return { content: [{ type: 'text', text: `${items.length} 条候选都能排好，封面标题会用「${checked.plan.column}」。${droppedKw.length ? `第 ${droppedKw.join('、')} 条的关键词不在标题里或太长，这几条不划重点。` : ''}现在调 save_news 展示给用户` }] }
    })
  )

  server.registerTool(
    'save_news',
    {
      description: '把刚刚 check_news 通过的那批候选新闻展示在界面卡片上，不用带参数。必须先 check_news 通过；卡片出来后本轮结束（用户说过「你定」时不等，接着调 confirm_news）',
      inputSchema: z.object({}),
      _meta: { ui: { resourceUri: CARD_URI } },
    },
    withFlowErrors(async (): Promise<CallToolResult> => {
      if (!checked) return flowErrorResult('还没有检查通过的候选：先调 check_news')
      const plan: NewsPlan = { id: (store.get()?.id ?? 0) + 1, ...checked.plan }
      checked = undefined
      await store.set(plan)
      const host = store.host()
      const { section, items } = plan
      return {
        content: [{ type: 'text', text: `已在界面上展示 ${items.length} 条候选新闻（plan_id ${plan.id}），封面标题预填「${plan.column}」。卡片上已经列出全部新闻，回复里不要再列；用一两句话请用户在卡片上选好，本轮结束` }],
        structuredContent: {
          plan_id: plan.id, section, section_word: sectionWord(section), items, host: host?.name ?? '', column: plan.column,
          column_is_default: plan.column === defaultColumn(section), default_column: defaultColumn(section), accent: plan.accent, accents: ACCENTS,
        },
      }
    })
  )

  const decide = async (planId: number, decision: 'confirmed' | 'revise', settings?: Partial<IssueSettings>): Promise<IssueSettings | undefined> => {
    const plan = store.get()
    if (plan?.id !== planId) throw new Error('这批候选已被新的替代')
    if (plan.decision) throw new Error('这批候选已经做过决定')
    if (decision === 'revise') return void (await store.set({ ...plan, decision }))
    const picks = settings?.picks ?? []
    const err = checkPicks(plan, picks)
    if (err) throw new Error(err)
    const host = settings?.host === undefined ? store.host() ?? null : settings.host
    const full: IssueSettings = { picks, host, accent: settings?.accent ?? plan.accent, column: settings?.column ?? plan.column }
    await store.confirm({ ...plan, decision, picks }, full)
    return full
  }

  server.registerTool(
    'get_news',
    { description: '取选新闻卡片的状态（仅卡片调用）', inputSchema: z.object({ plan_id: z.number().int() }), _meta: { ui: { resourceUri: CARD_URI, visibility: ['app'] } } },
    withFlowErrors(async ({ plan_id }) => {
      const plan = store.get()
      const current = plan?.id === plan_id
      return json({ current, ...(current && plan.decision ? { decision: plan.decision, picks: plan.picks ?? [] } : {}) })
    })
  )

  server.registerTool(
    'decide_news',
    {
      description: '记下用户在选新闻卡片上的决定、封面标题、署名和主题色（仅卡片调用）',
      inputSchema: z.object({
        plan_id: z.number().int(),
        decision: z.enum(['confirmed', 'revise']),
        picks: z.array(z.number().int()).optional(),
        host_name: z.string().max(20).optional(),
        column: ColumnSchema.optional(),
        accent: AccentSchema.optional(),
      }),
      _meta: { ui: { resourceUri: CARD_URI, visibility: ['app'] } },
    },
    withFlowErrors(async ({ plan_id, decision, picks, host_name, column, accent }) => {
      const old = store.host()
      const name = host_name?.trim()
      const host = name === undefined ? undefined : name ? { ...old, name } : null
      await decide(plan_id, decision, { picks, column, accent, ...(host !== undefined ? { host } : {}) })
      return json({ decision })
    })
  )

  server.registerTool(
    'confirm_news',
    {
      description:
        '用户在对话里定下本期新闻时调用，或者用户让你自己定时你替他定（效果同卡片上确认）。picks 是候选编号（从 1 起），按播出顺序；column、accent 不填沿用卡片上预填的。' +
        '用户点卡片按钮发来「新闻已选好」时已经确认过，不用再调',
      inputSchema: z.object({
        plan_id: z.number().int().optional().describe('缺省为当前候选'),
        picks: z.array(z.number().int().positive()).min(PICK_MIN).max(PICK_MAX),
        column: ColumnSchema.optional(),
        accent: AccentSchema.optional(),
      }),
    },
    withFlowErrors(async ({ plan_id, picks, column, accent }) => {
      const plan = store.get()
      if (!plan) return flowErrorResult('还没有候选新闻，先调用 save_news')
      if (plan.decision === 'confirmed' && (plan_id === undefined || plan_id === plan.id)) return json({ plan_id: plan.id, picks: plan.picks ?? [] })
      const set = await decide(plan_id ?? plan.id, 'confirmed', { picks, column, accent })
      return json({ plan_id: plan.id, picks, column: set!.column, accent: set!.accent, host: set!.host?.name ?? null })
    })
  )

  server.registerResource('news-card', CARD_URI, { mimeType: CARD_MIME }, async () => ({ contents: [{ uri: CARD_URI, mimeType: CARD_MIME, text: CARD_HTML }] }))
}

const CARD_HTML = `<!doctype html>
<html><head><meta charset="utf-8">
<style>
  :root { --text: rgba(255,255,255,.88); --text-2: rgba(255,255,255,.70); --dim: rgba(255,255,255,.50); --line: rgba(255,255,255,.12);
    --border: rgba(255,255,255,.08); --fill: rgba(255,255,255,.03); --fill-2: rgba(255,255,255,.05); --link: #788DC2; --danger: #F34B21; }
  * { box-sizing: border-box; margin: 0; }
  /* 对话里的卡片样式：不设页面背景（沿用平台的卡片框）、主体只用黑白灰、不浮动、不嵌套卡片 */
  body { font: 13px/1.6 -apple-system, "PingFang SC", sans-serif; color: var(--text); overflow-x: hidden; }
  /* 平台的卡片框自己不留内边距：页面左右留 20px、上下 16px，文字不贴框 */
  .app { padding: 16px 20px 20px; }
  .head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; margin-bottom: 16px; }
  .label { flex: none; color: var(--dim); font-size: 12px; }
  .title { flex: 1 1 auto; min-width: 0; font-size: 16px; font-weight: 600; }
  .sub { flex: none; color: var(--dim); font-size: 12px; }
  .empty { color: var(--dim); padding: 12px 0; }
  .hint { color: var(--dim); font-size: 12px; }
  .hint.error { color: var(--danger); }
  input, textarea { font: inherit; color: var(--text); background: var(--fill-2); border: 1px solid var(--border); border-radius: 8px; padding: 6px 12px; outline: none; }
  input::placeholder, textarea::placeholder { color: var(--dim); }
  input:hover, textarea:hover { border-color: rgba(255,255,255,.30); }
  input:focus, textarea:focus { border-color: rgba(255,255,255,.70); }
  textarea { width: 100%; min-height: 64px; resize: vertical; }
  button { flex: none; font: inherit; border-radius: 6px; padding: 4px 16px; cursor: pointer; background: var(--fill-2); border: 1px solid var(--border); color: var(--text-2); }
  button:hover:not(:disabled) { background: var(--fill); color: var(--text); border-color: rgba(255,255,255,.30); }
  button.primary { background: var(--text); border-color: transparent; color: #000; font-weight: 600; }
  button.primary:hover:not(:disabled) { background: #fff; color: #000; }
  button:disabled { background: none; border-color: transparent; color: var(--dim); cursor: default; }
  .revise { display: none; margin-bottom: 16px; }
  .revise.open { display: block; }
  /* 操作条：平铺在设置和列表之间，打开就看得到；窄的时候按钮整体换到下一行 */
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px 0; margin-bottom: 16px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
  .bar .hint { flex: 1 1 160px; min-width: 0; }
  .bar .btns { flex: none; display: flex; gap: 8px; margin-left: auto; }
  ol { list-style: none; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .no { flex: none; width: 24px; height: 24px; border-radius: 4px; background: var(--fill-2); color: var(--dim); font-size: 12px; display: grid; place-items: center; }
  li { display: flex; align-items: flex-start; gap: 12px; padding: 12px 16px; border-radius: 12px; background: var(--fill); border: 1px solid var(--border); cursor: pointer; }
  li:hover { border-color: rgba(255,255,255,.30); }
  li.on { border-color: rgba(255,255,255,.70); }
  li.on .no { background: var(--text); color: #000; font-weight: 600; }
  .locked li { cursor: default; }
  .body { flex: 1; min-width: 0; }
  .hl { font-weight: 600; font-size: 14px; }
  .sum { color: var(--text-2); margin-top: 4px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .meta { color: var(--dim); font-size: 12px; margin-top: 4px; }
  .meta a { color: var(--link); }
  .up { visibility: hidden; padding: 0 8px; font-size: 12px; }
  li.on .up.can { visibility: visible; }
  .row { display: flex; align-items: center; gap: 12px; margin-top: 8px; }
  .row:first-child { margin-top: 0; }
  .row > span { flex: none; width: 56px; color: var(--dim); font-size: 12px; }
  .settings { margin-bottom: 16px; }
  input { flex: 1; min-width: 0; }
  /* 主题色是成片的颜色（成片画面预览），色块可以用彩色 */
  .sw { display: flex; flex-wrap: wrap; gap: 8px; }
  .sw b { width: 24px; height: 24px; border-radius: 8px; cursor: pointer; border: 2px solid transparent; outline: 1px solid var(--border); }
  .sw b.on { border-color: var(--text); }
  .locked .sw b { cursor: default; }
</style></head>
<body><div class="app" id="card">
  <div class="head"><span class="label">资讯快报 · 一次定好</span><span class="title" id="ttl">选这期的新闻</span><span class="sub" id="sub">搜索中…</span></div>
  <div class="settings" id="settings">
    <div class="row"><span>封面标题</span><input id="column" maxlength="14" placeholder="会出现在片头封面上，想带上自己的名字就直接写进来"></div>
    <div class="row"><span>主播署名</span><input id="host" maxlength="20" placeholder="可不填；填了口播和片头片尾会带上，比如你的账号名"></div>
    <div class="row"><span>主题色</span><div class="sw" id="sw"></div></div>
  </div>
  <div class="bar"><span class="hint" id="hint">点新闻勾选，序号就是播出顺序</span><span class="btns"><button id="again" disabled>换一批</button><button class="primary" id="go" disabled>开始制作</button></span></div>
  <div class="revise" id="revise"><textarea id="feedback" placeholder="想换成什么样的新闻？比如：多来点芯片的、不要手机发布会（可不填）"></textarea></div>
  <ol id="list"><div class="empty">正在找新闻…</div></ol>
</div>
<script>
  const MIN = ${PICK_MIN}, MAX = ${PICK_MAX}
  let seq = 0, planId = null, items = [], picks = [], locked = true, revising = false, settled = false
  const pending = new Map()
  const $ = (id) => document.getElementById(id)
  const DECIDED = { confirmed: '已选好，开始写稿', revise: '已要求换一批' }
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  let accent = '', accents = [], sectionWord = '科技', columnTouched = false, plainColumn = ''
  const paintSw = () => {
    $('sw').innerHTML = accents.map((a) => '<b data-v="' + a.value + '" title="' + a.name + '" class="' + (a.value === accent ? 'on' : '') + '" style="background:' + a.value + '"></b>').join('')
  }
  $('sw').addEventListener('click', (e) => { const b = e.target.closest('b'); if (!b || locked) return; accent = b.dataset.v; paintSw() })
  $('column').addEventListener('input', () => { columnTouched = true })
  // 用户没自己改过封面标题时，填了署名就把署名带进标题（短的放前面），清空署名就回到原标题
  $('host').addEventListener('input', () => {
    if (columnTouched) return
    const name = $('host').value.trim(), named = name + sectionWord + '快报'
    $('column').value = name && [...named].length <= 14 ? named : plainColumn
  })
  const send = (msg) => window.parent.postMessage({ jsonrpc: '2.0', ...msg }, '*')
  const request = (method, params) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); send({ id, method, params }) })
  const callTool = async (name, args) => {
    const r = await request('tools/call', { name, arguments: args })
    if (r.isError) throw new Error((r.content ?? []).map((c) => c.text ?? '').join(''))
    return r.structuredContent ?? {}
  }
  const setHint = (text, error) => { $('hint').textContent = text; $('hint').className = error ? 'hint error' : 'hint' }
  const okCount = () => picks.length >= MIN && picks.length <= MAX
  const buttons = () => {
    $('go').textContent = revising ? '提交' : '开始制作（' + picks.length + ' 条）'
    $('go').disabled = locked || (!revising && !okCount())
    $('again').disabled = locked
    $('again').textContent = revising ? '取消' : '换一批'
    $('host').disabled = locked
    $('column').disabled = locked
    $('card').className = locked ? 'app locked' : 'app'
  }
  const setLocked = (v, hint) => { locked = v; if (v) setRevising(false); buttons(); if (hint) setHint(hint) }
  const setRevising = (v) => { revising = v; $('revise').className = v ? 'revise open' : 'revise'; buttons(); if (v) $('feedback').focus() }
  const render = () => {
    $('sub').textContent = '已选 ' + picks.length + ' / 共 ' + items.length + ' 条'
    $('list').innerHTML = items.length ? items.map((it, i) => {
      const k = picks.indexOf(i + 1)
      return '<li data-i="' + (i + 1) + '" class="' + (k >= 0 ? 'on' : '') + '">' +
        '<span class="no">' + (k >= 0 ? k + 1 : '') + '</span>' +
        '<div class="body"><div class="hl">' + esc(it.headline) + '</div><div class="sum">' + esc(it.summary) + '</div>' +
        '<div class="meta">' + esc(it.source) + ' · ' + esc(it.published) + ' · <a href="' + esc(it.url) + '" target="_blank" rel="noopener">原文</a></div></div>' +
        '<button class="up' + (k > 0 ? ' can' : '') + '" title="往前挪一位">上移</button></li>'
    }).join('') : '<div class="empty">还没有候选</div>'
    buttons()
  }
  $('list').addEventListener('click', (e) => {
    if (locked || e.target.closest('a')) return
    const li = e.target.closest('li'); if (!li) return
    const n = Number(li.dataset.i), k = picks.indexOf(n)
    if (e.target.closest('.up')) { if (k > 0) { picks.splice(k, 1); picks.splice(k - 1, 0, n) } }
    else if (k >= 0) picks.splice(k, 1)
    else if (picks.length < MAX) picks.push(n)
    else return setHint('最多选 ' + MAX + ' 条', true)
    setHint('点新闻勾选，序号就是播出顺序')
    render()
  })
  const syncState = async () => {
    const st = await callTool('get_news', { plan_id: planId })
    settled = !st.current || !!st.decision
    if (!st.current) return setLocked(true, '已有新的一批候选')
    if (st.decision) { if (st.picks?.length) { picks = st.picks; render() } return setLocked(true, DECIDED[st.decision]) }
    if (locked) setLocked(false)
  }
  const decide = async (decision, message) => {
    if (locked) return
    const host_name = $('host').value.trim()
    setLocked(true, '提交中…')
    try {
      const column = $('column').value.trim()
      if (decision === 'confirmed' && column.length < 2) { setLocked(false); return setHint('封面标题至少 2 个字', true) }
      await callTool('decide_news', { plan_id: planId, decision, host_name, ...(decision === 'confirmed' ? { picks, column, accent } : {}) })
    } catch (e) {
      setHint(e.message || '提交失败，请重试', true)
      await syncState().catch(() => setLocked(false))
      return
    }
    settled = true
    setHint(DECIDED[decision])
    request('ui/message', { role: 'user', content: [{ type: 'text', text: message }] }).catch(() => setHint(DECIDED[decision] + '（消息发送失败，请在对话里回复）', true))
  }
  $('go').onclick = () => {
    if (revising) {
      const fb = $('feedback').value.trim()
      return decide('revise', fb ? '换一批新闻：' + fb : '换一批新闻')
    }
    const host = $('host').value.trim()
    decide('confirmed', '新闻已选好（' + picks.length + ' 条），封面标题「' + $('column').value.trim() + '」' + (host ? '，主播署名「' + host + '」' : '') + '，开始制作')
  }
  $('again').onclick = () => setRevising(!revising)
  let lastSync = 0
  const refresh = () => {
    if (planId === null || settled || Date.now() - lastSync < 2000) return
    lastSync = Date.now()
    syncState().catch(() => {})
  }
  $('card').addEventListener('pointerenter', refresh)
  document.addEventListener('focusin', refresh)
  new ResizeObserver(() => send({ method: 'ui/notifications/size-changed', params: { height: document.documentElement.scrollHeight } })).observe(document.body)
  const take = (list) => { if (Array.isArray(list)) { items = list; if (!picks.length) picks = items.slice(0, 5).map((_, i) => i + 1); render() } }
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent) return
    const m = e.data
    if (!m || m.jsonrpc !== '2.0') return
    if (m.id !== undefined && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id)
      m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result)
    } else if (m.method === 'ui/notifications/tool-input') {
      take(m.params?.arguments?.items)
    } else if (m.method === 'ui/notifications/tool-result') {
      const r = m.params ?? {}
      if (r.isError) {
        // 没通过检查的这张卡片作废：清掉列表，只留一行说明，新卡片会在下面出来
        items = []; picks = []; settled = true
        $('list').innerHTML = '<div class="empty">这批候选没通过检查，已重新整理，见下方新卡片</div>'
        $('sub').textContent = ''; $('settings').style.display = 'none'
        return setLocked(true, '')
      }
      const sc = r.structuredContent ?? {}
      take(sc.items)
      if (typeof sc.host === 'string' && !$('host').value) $('host').value = sc.host
      if (typeof sc.section_word === 'string') { sectionWord = sc.section_word; $('ttl').textContent = '选这期的' + sectionWord + '新闻' }
      if (typeof sc.column === 'string' && !$('column').value) { $('column').value = sc.column; columnTouched = !sc.column_is_default && !(sc.host && sc.column.includes(sc.host)); plainColumn = sc.column_is_default ? sc.column : (sc.default_column || sc.column) }
      if (Array.isArray(sc.accents)) { accents = sc.accents; accent = sc.accent || accents[0].value; paintSw() }
      if (typeof sc.plan_id === 'number') { planId = sc.plan_id; setLocked(false) }
    } else if (m.method === 'ui/notifications/tool-cancelled') {
      $('sub').textContent = '已取消'
    }
  })
  request('ui/initialize', { protocolVersion: '2026-01-26', appInfo: { name: 'news-card', version: '0.1.0' }, appCapabilities: {} })
    .then(() => send({ method: 'ui/notifications/initialized' }))
</script>
</body></html>`
