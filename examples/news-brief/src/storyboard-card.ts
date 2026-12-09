/**
 * 分镜规划卡片（MCP Apps）：模型规划好分镜后在对话里出一张卡片，用户在卡片上确认或提修改意见。
 *
 * - save_storyboard：模型可见、带 UI（_meta.ui.resourceUri）。只记下规划，不建分镜；新规划替换旧的，卡片按 plan_id 认领
 * - get_storyboard / decide_storyboard：visibility ['app']，只给卡片调，模型看不到
 * - confirm_storyboard：用户在对话里表示同意时由模型调，与卡片上点「开始制作」走同一条路
 * - 用户确认后才按规划建分镜（StoryboardStore.set）；卡片做完决定用 ui/message 把它作为用户消息发给 agent
 * - 卡片只在用户要操作时（指向、聚焦）才向 flow server 查状态：查询要经沙箱，打开旧项目时一看到就查会把已回收的沙箱拉起来
 *
 * 卡片页面是下面的 CARD_HTML，注册成 ui:// 资源；前端放进 iframe，用 postMessage 上的 JSON-RPC 与平台通信（MCP Apps 规范）。
 */

import type { CallToolResult, McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { flowErrorResult, withFlowErrors } from './tool-errors.ts'
import type { Part } from './project.ts'

const CARD_URI = 'ui://storyboard/card.html'
/** MCP Apps 规定的卡片页面类型。 */
const CARD_MIME = 'text/html;profile=mcp-app'

export type Decision = 'confirmed' | 'revise'

export interface Sentence {
  text: string
  part: Part
  /** 画面描述：这句话画面上该出现的具体东西 */
  shot?: string
}

export interface StoryboardPlan {
  id: number
  title: string
  sentences: Sentence[]
  decision?: Decision
}

export interface StoryboardStore {
  /** 当前规划；没有规划过时为 undefined。 */
  get(): StoryboardPlan | undefined
  /** 记下规划。decision 第一次变成 confirmed 时按规划建分镜。 */
  set(plan: StoryboardPlan): Promise<void>
  /** 规划能不能用（如与文稿是否一致）；不能用时返回原因。 */
  check(title: string, sentences: Sentence[]): string | undefined
  /** 现有分镜数：确认后它们会被替换。 */
  clipCount(): number
}

/** 工具结果：JSON 文本，同时作为 structuredContent（卡片读它）。 */
const json = (data: Record<string, unknown>): CallToolResult => ({ content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data })


export function registerStoryboardCard(server: McpServer, store: StoryboardStore): void {
  // 卡片工具只要被调就会出卡片，失败的也会留一张用不了的卡片。检查放在没有卡片的 check_storyboard 里，通过了才出卡片。
  const StoryboardInput = z.object({ title: z.string().min(1).refine(title => [...title].length <= 80, '标题最多 80 个字').meta({ maxLength: 80 }).describe('视频标题'), sentences: z.array(z.object({ text: z.string().min(1), part: z.union([z.literal('open'), z.literal('close'), z.number().int().positive()]), shot: z.string().trim().min(2).max(30).optional().describe('这句话画面上该出现的具体东西，4～20 字，如「GB200 服务器机柜」「杰夫·迪恩 演讲」；新闻的第一句和开场、结尾可省') })).min(1).describe('按播放顺序的分镜') })
  let checked: { title: string; sentences: Sentence[] } | undefined

  server.registerTool(
    'check_storyboard',
    {
      description:
        '检查标题与分镜规划，不出卡片。sentences 按顺序是 script.md 断好的句子，一句一个分镜，连起来必须和 script.md 一字不差（标点、空白不计）。' +
        '每句标上 part：开场是 "open"，第几条新闻写编号（从 1 起，和选定新闻的顺序一致），结尾是 "close"。' +
        '通过后调 save_storyboard（不用带参数）展示给用户；没通过就按提示改，再调 check_storyboard',
      inputSchema: StoryboardInput,
    },
    withFlowErrors(async ({ title, sentences }): Promise<CallToolResult> => {
      const trimmed = sentences.map((s) => ({ text: s.text.trim(), part: s.part, ...(s.shot ? { shot: s.shot } : {}) }))
      const err = store.check(title, trimmed)
      if (err) {
        checked = undefined
        return flowErrorResult(err)
      }
      checked = { title, sentences: trimmed }
      return { content: [{ type: 'text', text: `${trimmed.length} 个分镜都通过了，现在调 save_storyboard 展示给用户` }] }
    })
  )

  server.registerTool(
    'save_storyboard',
    {
      description:
        '把刚刚 check_storyboard 通过的规划展示在界面卡片上，不用带参数。必须先 check_storyboard 通过。' +
        '用户在卡片上点「开始制作」或在对话里同意（此时调 confirm_storyboard）后才建分镜，会替换现有的全部分镜、清掉配音与画面',
      inputSchema: z.object({}),
      _meta: { ui: { resourceUri: CARD_URI } },
    },
    // content 给模型看，structuredContent 给卡片用
    withFlowErrors(async (): Promise<CallToolResult> => {
      if (!checked) return flowErrorResult('还没有检查通过的规划：先调 check_storyboard')
      const { title, sentences: trimmed } = checked
      checked = undefined
      const plan: StoryboardPlan = { id: (store.get()?.id ?? 0) + 1, title, sentences: trimmed }
      await store.set(plan)
      return {
        content: [{ type: 'text', text: `已在界面上展示 ${trimmed.length} 个分镜的规划，等用户在卡片上确认或提修改意见` }],
        structuredContent: { plan_id: plan.id, title, sentences: trimmed, replaces: store.clipCount() },
      }
    })
  )

  /** 记下对当前规划的决定；卡片与模型共用，失败时抛错。 */
  const decide = async (planId: number, decision: Decision): Promise<void> => {
    const plan = store.get()
    if (plan?.id !== planId) throw new Error('这版规划已被新的规划替代')
    if (plan.decision) throw new Error('这版规划已经做过决定')
    await store.set({ ...plan, decision })
  }

  server.registerTool(
    'get_storyboard',
    { description: '取规划卡片的状态（仅卡片调用）', inputSchema: z.object({ plan_id: z.number().int() }), _meta: { ui: { resourceUri: CARD_URI, visibility: ['app'] } } },
    withFlowErrors(async ({ plan_id }) => {
      const plan = store.get()
      const current = plan?.id === plan_id
      return json({ current, ...(current && plan.decision ? { decision: plan.decision } : {}) })
    })
  )

  server.registerTool(
    'decide_storyboard',
    {
      description: '记下用户在规划卡片上的决定（仅卡片调用）',
      inputSchema: z.object({ plan_id: z.number().int(), decision: z.enum(['confirmed', 'revise']) }),
      _meta: { ui: { resourceUri: CARD_URI, visibility: ['app'] } },
    },
    withFlowErrors(async ({ plan_id, decision }) => {
      await decide(plan_id, decision)
      return json({ decision })
    })
  )

  server.registerTool(
    'confirm_storyboard',
    {
      description:
        '用户在对话里表示同意当前分镜规划时调用（效果同用户在卡片上点「开始制作」）：按规划建好分镜，前端随即显示。用户点卡片按钮发来「分镜确认，开始制作」时已经确认过，不用再调',
      inputSchema: z.object({ plan_id: z.number().int().optional().describe('要确认的规划，缺省为当前规划') }),
    },
    withFlowErrors(async ({ plan_id }) => {
      const plan = store.get()
      if (!plan) return flowErrorResult('还没有分镜规划，先调用 save_storyboard')
      // 用户已经在卡片上确认过：照常往下做，不算错误
      if (plan.decision === 'confirmed' && (plan_id === undefined || plan_id === plan.id)) return json({ plan_id: plan.id, clips: plan.sentences.length })
      await decide(plan_id ?? plan.id, 'confirmed')
      return json({ plan_id: plan.id, clips: plan.sentences.length })
    })
  )

  // 卡片页面：MCP Apps 的 html 资源
  server.registerResource('storyboard-card', CARD_URI, { mimeType: CARD_MIME }, async () => ({ contents: [{ uri: CARD_URI, mimeType: CARD_MIME, text: CARD_HTML }] }))
}

// 内联最小 App 端协议（JSON-RPC over postMessage，见 MCP Apps 规范），不依赖外部脚本。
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
  .head .title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  li { display: flex; align-items: flex-start; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--border); }
  li:last-child { border-bottom: 0; }
  ol { gap: 0; }
  .part { flex: none; font-size: 12px; color: var(--dim); padding-top: 2px; width: 48px; white-space: nowrap; }
  .text { flex: 1; min-width: 0; color: var(--text-2); }
  .bar { margin: 16px 0 0; border-bottom: 0; padding-bottom: 0; }
</style></head>
<body><div class="app">
  <div class="head"><span class="label">分镜规划</span><span class="title" id="title"></span><span class="sub" id="sub">规划中…</span></div>
  <ol id="scenes"><div class="empty">等待分镜…</div></ol>
  <div class="revise" id="revise">
    <textarea id="feedback" placeholder="说说哪里要改，比如：第 3 句拆成两句、标题换个说法（可不填）"></textarea>
  </div>
  <div class="bar">
    <span class="hint" id="hint">确认后开始配音和选画面</span>
    <span class="btns"><button id="edit" disabled>修改</button><button class="primary" id="go" disabled>开始制作</button></span>
  </div>
</div>
<script>
  let seq = 0
  let planId = null
  let sentences = []
  let replaces = 0
  let locked = true
  let revising = false
  const pending = new Map()
  const $ = (id) => document.getElementById(id)
  const DECIDED = { confirmed: '已确认，开始制作', revise: '已提交修改意见' }
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const send = (msg) => window.parent.postMessage({ jsonrpc: '2.0', ...msg }, '*')
  const request = (method, params) =>
    new Promise((resolve, reject) => {
      const id = ++seq
      pending.set(id, { resolve, reject })
      send({ id, method, params })
    })
  const callTool = async (name, args) => {
    const r = await request('tools/call', { name, arguments: args })
    if (r.isError) throw new Error((r.content ?? []).map((c) => c.text ?? '').join(''))
    return r.structuredContent ?? {}
  }
  const readyHint = () => (replaces ? '确认后替换现有 ' + replaces + ' 个分镜，配音和画面会一起清掉' : '确认后开始配音和选画面')
  const setHint = (text, error) => {
    $('hint').textContent = text
    $('hint').className = error ? 'hint error' : 'hint'
  }
  const setLocked = (v, hint) => {
    locked = v
    $('go').disabled = $('edit').disabled = v || !sentences.length
    if (v) setRevising(false)
    if (hint) setHint(hint)
  }
  const setRevising = (v) => {
    revising = v
    $('revise').className = v ? 'revise open' : 'revise'
    $('edit').textContent = v ? '提交修改意见' : '修改'
    $('go').style.display = v ? 'none' : ''
    if (v) $('feedback').focus()
  }
  const render = (title) => {
    if (title !== undefined) $('title').textContent = title
    const chars = sentences.reduce((n, s) => n + s.text.length, 0)
    const partName = (p) => (p === 'open' ? '开场' : p === 'close' ? '结尾' : '第 ' + p + ' 条')
    $('sub').textContent = '共 ' + sentences.length + ' 镜 · ' + chars + ' 字'
    $('scenes').innerHTML = sentences.length
      ? sentences.map((s, i) => '<li><span class="no">' + (i + 1) + '</span><span class="part">' + (i === 0 || sentences[i - 1].part !== s.part ? partName(s.part) : '') + '</span><span class="text">' + esc(s.text) + '</span></li>').join('')
      : '<div class="empty">还没有分镜</div>'
  }
  // 决定以 flow server 记下的为准：查到后据此恢复，被新规划替代的卡片不能再点。
  let settled = false // 已被替代或已决定：状态不会再变
  const syncState = async () => {
    const st = await callTool('get_storyboard', { plan_id: planId })
    settled = !st.current || !!st.decision
    if (!st.current) return setLocked(true, '已有更新的规划')
    if (st.decision) return setLocked(true, DECIDED[st.decision])
    if (locked) setLocked(false, readyHint())
  }
  const decide = async (decision, message) => {
    if (locked) return
    setLocked(true, '提交中…')
    try {
      await callTool('decide_storyboard', { plan_id: planId, decision })
    } catch (e) {
      await syncState().catch(() => setLocked(false, '提交失败，请重试'))
      return
    }
    settled = true
    setHint(DECIDED[decision])
    // 决定已落盘：消息发送失败时用户可以在对话里补一句，不回滚决定
    request('ui/message', { role: 'user', content: [{ type: 'text', text: message }] }).catch(() => {
      setHint(DECIDED[decision] + '（消息发送失败，请在对话里回复）', true)
    })
  }
  $('go').onclick = () => decide('confirmed', '分镜确认，开始制作')
  $('edit').onclick = () => {
    if (!revising) return setRevising(true)
    const feedback = $('feedback').value.trim()
    decide('revise', feedback ? '分镜需要修改：' + feedback : '这版分镜需要修改，请重新规划一版')
  }
  // 状态只在用户要操作时查：指向卡片或获得焦点时问一次 flow server，被替代或已决定的立即锁住；提交时 flow server 还会再校验一次
  let lastSync = 0
  const refresh = () => {
    if (planId === null || settled || Date.now() - lastSync < 2000) return
    lastSync = Date.now()
    syncState().catch(() => {})
  }
  document.querySelector('.app').addEventListener('pointerenter', refresh)
  document.addEventListener('focusin', refresh)
  new ResizeObserver(() => send({ method: 'ui/notifications/size-changed', params: { height: document.documentElement.scrollHeight } })).observe(document.body)
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent) return
    const m = e.data
    if (!m || m.jsonrpc !== '2.0') return
    if (m.id !== undefined && pending.has(m.id)) {
      const p = pending.get(m.id)
      pending.delete(m.id)
      m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result)
    } else if (m.method === 'ui/notifications/tool-input') {
      const a = m.params?.arguments ?? {}
      if (Array.isArray(a.sentences)) { sentences = a.sentences; render(a.title) }
    } else if (m.method === 'ui/notifications/tool-result') {
      const r = m.params ?? {}
      if (r.isError) {
        sentences = []
        $('scenes').innerHTML = '<div class="empty">这版分镜没通过检查，已重新整理，见下方新卡片</div>'
        $('sub').textContent = ''
        settled = true
        return setLocked(true, '')
      }
      const sc = r.structuredContent ?? {}
      if (Array.isArray(sc.sentences)) { sentences = sc.sentences; render(sc.title) }
      if (typeof sc.replaces === 'number') replaces = sc.replaces
      if (typeof sc.plan_id === 'number') {
        planId = sc.plan_id
        if (sentences.length) setLocked(false, readyHint())
      }
    } else if (m.method === 'ui/notifications/tool-cancelled') {
      $('sub').textContent = '已取消'
    }
  })
  request('ui/initialize', {
    protocolVersion: '2026-01-26',
    appInfo: { name: 'storyboard-card', version: '0.1.0' },
    appCapabilities: {},
  }).then(() => send({ method: 'ui/notifications/initialized' }))
</script>
</body></html>`
