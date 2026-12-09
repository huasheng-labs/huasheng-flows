import { describe, expect, test } from 'bun:test'
import { registerVoicePicker } from '../src/index.ts'
import type {
  VoicePickerOptions,
  VoiceRef,
  VoiceSelection,
  Voice
} from '../src/types.ts'

type Tool = {
  name: string
  config: any
  run: (args: any) => Promise<any>
}

function fakeServer() {
  const tools: Tool[] = []
  const resources: Array<{ uri: string; read: () => Promise<any> }> = []
  return {
    server: {
      registerTool(name: string, config: any, run: Tool['run']) {
        tools.push({ name, config, run })
      },
      registerResource(_name: string, uri: string, _config: any, read: () => Promise<any>) {
        resources.push({ uri, read })
      }
    } as any,
    tools,
    resources
  }
}

const PUBLIC: Voice[] = [{
  name: '云希',
  voice_type: 0,
  caption: '沉稳男声',
  tags: ['解说'],
  engines: [
    { voice_id: 101, model_name: '精准自然版' },
    { voice_id: 102, model_name: '标准朗读版' }
  ]
}]
const CLONED: Voice[] = [{
  name: '我的声音',
  voice_type: 1,
  engines: [{ voice_id: 201 }]
}]

function setup(overrides: Partial<VoicePickerOptions> = {}) {
  const selected: VoiceSelection[] = []
  const fake = fakeServer()
  registerVoicePicker(fake.server, {
    listPublicVoices: () => PUBLIC,
    listClonedVoices: () => CLONED,
    onConfirm: (selection) => {
      selected.push(selection)
      return `已确认 ${selection.voice.name}`
    },
    ...overrides
  })
  return {
    ...fake,
    selected,
    tool: (name: string) => fake.tools.find((item) => item.name === name)!
  }
}

const MANY: Voice[] = [
  { name: '甲', voice_type: 0, category: '知识', engines: [{ voice_id: 301 }] },
  { name: '乙', voice_type: 0, category: '情感', engines: [{ voice_id: 302 }] },
  { name: '丙', voice_type: 0, category: '知识', engines: [{ voice_id: 303 }] }
]

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
const names = (html: string) => [...html.matchAll(/class="voice-name">([^<]*)</g)].map((m) => m[1])
const recNames = (html: string) => [...html.matchAll(/class="rec-name">([^<]*)</g)].map((m) => m[1])
const enabledConfirms = (html: string) =>
  [...html.matchAll(/class="rec-confirm" type="button" data-action="confirm"( disabled)?>/g)].map((m) => !m[1])

class FakeElement {
  private html = ''
  listeners = new Map<string, (event?: any) => void>()
  hidden = false
  className = ''
  disabled = false
  src = ''
  paused = true
  classList = { add: () => undefined, remove: () => undefined, toggle: () => undefined }

  constructor(private readonly id: string) {}

  set innerHTML(value: string) { this.html = value }
  get innerHTML() { return this.html }
  set textContent(value: string) { this.html = value }
  get textContent() { return this.html }
  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    if (typeof listener !== 'function') throw new TypeError('listener must be a function')
    this.listeners.set(type, listener as () => void)
  }
  getAttribute() { return null }
  pause() { this.paused = true }
  play() { this.paused = false; return Promise.resolve() }
  removeAttribute(name: string) { if (name === 'src') this.src = '' }
  click() { this.listeners.get('click')?.() }
}

type ClickTarget = {
  action?: string
  type?: number
  voice?: number
  cat?: string
  engine?: number
}

function eventTarget(opts: ClickTarget) {
  return {
    closest(selector: string) {
      const attr = (name: string) =>
        name === 'data-action' ? opts.action
          : name === 'data-engine' ? (opts.engine === undefined ? null : String(opts.engine))
            : name === 'data-type' ? String(opts.type ?? 0)
              : name === 'data-voice' ? (opts.voice === undefined ? null : String(opts.voice))
                : name === 'data-cat' ? opts.cat
                  : null
      if (selector === '[data-action]' && opts.action) return { getAttribute: attr }
      if (selector === '[data-type][data-voice]' && opts.voice !== undefined) return { getAttribute: attr }
      if (selector === '[data-voice]' && opts.voice !== undefined) return { getAttribute: attr }
      if (selector === '[data-cat]' && opts.cat !== undefined) return { getAttribute: attr }
      return null
    }
  }
}

async function mountCard(options: { voices?: Voice[]; cloned?: Voice[]; input?: Record<string, unknown>; summary?: string; messageFails?: boolean; confirmError?: string; status?: Record<string, unknown>; hostCapabilities?: Record<string, unknown>; picker?: Partial<VoicePickerOptions>; options?: Partial<VoicePickerOptions>; result?: Record<string, unknown> }) {
  const { resources } = setup({ previewVoice: () => 'data:audio/wav;base64,AA==', ...(options.picker ?? options.options) })
  const html = (await resources[0]!.read()).contents[0].text as string
  const script = html.match(/<script>([\s\S]*)<\/script>/)?.[1] ?? ''
  const componentStart = script.lastIndexOf(';(function(){')
  expect(componentStart).toBeGreaterThan(-1)

  const elements = new Map<string, FakeElement>()
  for (const id of ['card', 'full', 'recommend', 'more', 'grid', 'filters', 'detail', 'error', 'status', 'toast', 'audio', 'tab0', 'tab1', 'recSpeed', 'miniTabs', 'miniTabVoice', 'miniTabSettings', 'miniVoice', 'miniSettings', 'miniAdjust', 'confirmVoiceBtn', 'confirmSettingsBtn', 'previewSettingsBtn', 'previewSettingsText', 'previewSettingsIcon']) {
    elements.set(id, new FakeElement(id))
  }
  const calls: string[] = []
  const args: Array<{ name: string; args?: Record<string, unknown> }> = []
  const publicVoices = options.voices ?? PUBLIC
  let handlers: Record<string, (value?: any) => void> = {}
  const window = {
    McpApp: {
      esc: (value: unknown) => String(value),
      message: () => Promise.resolve(),
      request: (method: string, params?: { mode?: string }) => {
        calls.push(method)
        if (method === 'ui/message' && options.messageFails) return Promise.reject(new Error('宿主拒绝'))
        if (method === 'ui/request-display-mode') return Promise.resolve({ mode: params?.mode })
        return Promise.resolve({})
      },
      callTool: (name: string, toolArgs?: Record<string, unknown>) => {
        calls.push(name)
        args.push({ name, args: toolArgs })
        const args2 = toolArgs
        if (name === 'voice_picker_status') return Promise.resolve(options.status ?? { state: 'active' })
        if (name === 'voice_picker_confirm') return options.confirmError ? Promise.reject(new Error(options.confirmError)) : Promise.resolve({ ok: true, summary: options.summary ?? '已确认 云希' })
        if (name === 'voice_picker_list') {
          return Promise.resolve({ voices: structuredClone(args2?.voice_type === 1 ? (options.cloned ?? CLONED) : publicVoices) })
        }
        if (name === 'voice_picker_preview') return Promise.resolve({ url: 'data:audio/wav;base64,AA==' })
        return Promise.resolve({})
      },
      boot: (_name: string, nextHandlers: Record<string, (value?: any) => void>) => {
        handlers = nextHandlers
        handlers['ui/notifications/tool-input']?.({ arguments: options.input ?? {} })
        handlers['ui/notifications/tool-result']?.({ structuredContent: { request_id: 'r1', ...options.result } })
        handlers['ui/initialized']?.(options.hostCapabilities ? { hostCapabilities: options.hostCapabilities } : {})
        return Promise.resolve()
      }
    }
  }
  const document = {
    getElementById: (id: string) => elements.get(id) ?? null,
    documentElement: { classList: { add: () => undefined, remove: () => undefined } },
    hidden: false,
    addEventListener: () => undefined,
    createElement: () => ({ className: '' })
  }
  new Function('window', 'document', script.slice(componentStart + 1))(window, document)
  await flush()

  const el = (id: string) => elements.get(id)!
  const fire = (id: string, type: string, target: ClickTarget) =>
    el(id).listeners.get(type)?.({ target: eventTarget(target) })
  return {
    el,
    calls,
    args: (name: string) => args.filter((item) => item.name === name).map((item) => item.args),
    speedInput: (value: number) =>
      el('detail').listeners.get('input')?.({ target: { closest: (selector: string) => selector === '[data-adjust]' ? { getAttribute: (name: string) => name === 'data-adjust' ? 'speed' : null, value: String(value) } : null } }),
    speedReset: () =>
      el('detail').listeners.get('dblclick')?.({ target: { closest: (selector: string) => selector === '[data-adjust-value]' ? { getAttribute: (name: string) => name === 'data-adjust-value' ? 'speed' : null } : null } }),
    speedChange: () =>
      el('detail').listeners.get('change')?.({ target: { closest: (selector: string) => selector === '[data-adjust]' ? { getAttribute: () => 'speed' } : null } }),
    host: (ctx: Record<string, unknown>) => handlers['ui/notifications/host-context-changed']?.(ctx),
    toolInput: (input: Record<string, unknown>) => handlers['ui/notifications/tool-input']?.({ arguments: input }),
    clickRec: (voice: number, action?: string, type = 0) => fire('recommend', 'click', { action, type, voice }),
    clickGrid: (voice: number) => fire('grid', 'click', { voice }),
    clickChip: (cat: string) => fire('filters', 'click', { cat }),
    clickDetail: (action: string, engine?: number) => fire('detail', 'click', { action, engine }),
    recRowClass: (voice: number, type = 0) =>
      new RegExp(`class="([^"]*)" data-type="${type}" data-voice="${voice}"`).exec(el('recommend').innerHTML)?.[1] ?? ''
  }
}

describe('注册契约', () => {
  test('注册标准资源、展示工具与 app 工具', async () => {
    const { tools, resources } = setup({ previewVoice: () => 'https://example.com/a.wav' })
    expect(tools.map((item) => item.name).sort()).toEqual([
      'show_voice_picker',
      'voice_picker_confirm',
      'voice_picker_list',
      'voice_picker_preview',
      'voice_picker_status'
    ])
    expect(resources[0]!.uri).toBe('ui://voice-picker/picker.html')
    const result = await resources[0]!.read()
    expect(result.contents[0].mimeType).toBe('text/html;profile=mcp-app')
    expect(result.contents[0]._meta.ui.prefersBorder).toBeFalse()
  })

  test('卡片包含 MCP Apps 宿主（AppBridge）需要的完整握手', async () => {
    const { resources } = setup()
    const html = (await resources[0]!.read()).contents[0].text as string
    expect(html).toContain("request('ui/initialize'")
    expect(html).toContain("appInfo: { name: name, version: '2.5.3' }")
    expect(html).toContain("ui/notifications/initialized")
    expect(html).toContain("ui/notifications/tool-input")
    expect(html).toContain("ui/notifications/size-changed")
    expect(html).toContain("request('tools/call'")
    expect(html).toContain("request('ui/message'")
    expect(html).toContain('})();\n;(function(){')
    expect(html).not.toContain('})()\n(function(){')
    const script = html.match(/<script>([\s\S]*)<\/script>/)?.[1]
    expect(() => new Function(script ?? '')).not.toThrow()
  })

  test('inline 卡片占满宿主给的宽度并透传封面 CSP', async () => {
    const { resources } = setup({ resourceDomains: ['https://i0.hdslb.com'] })
    const result = await resources[0]!.read()
    const html = result.contents[0].text as string
    expect(result.contents[0]._meta.ui.csp.resourceDomains).toEqual(['https://i0.hdslb.com'])
    expect(html).toContain('.card{position:relative;width:100%;')
    expect(html).toContain('background:rgba(255,255,255,.08);border-radius:12px')
    expect(html).toContain('.avatar{width:64px;height:64px;flex:none;border-radius:6px')
    expect(html).not.toContain('min(100%,320px)')
    expect(html).toContain('.page-main{width:100%;flex:1;min-height:0')
    expect(html).toContain('.browse{flex:1;min-width:0;min-height:0;max-width:1000px;margin:0 auto')
    expect(html).toContain('grid-template-columns:repeat(5,minmax(0,1fr))')
    expect(html).toContain('@container (max-width: 611px)')
    expect(html).toContain('.mini-more')
    expect(html).toContain('更多音色')
    expect(html).toContain('>确认<')
    expect(html).toContain('rec-tags')
    expect(html).toContain('.mini-tabs')
    expect(html).toContain('.mini-tab.on{border-color:rgba(255,255,255,.1);background:rgba(255,255,255,.05)')
    expect(html).toContain('#miniAdjust .adjust{padding:2px 4px}')
    expect(html).toContain('.rec-check')
    expect(html).toContain('margin-right:4px')
    expect(html).toContain('.adjust-thumb')
    expect(html).toContain('.detail-foot.status-foot{padding:0;border-top:0}')
    expect(html).toContain('.play-ico')
    expect(html).toContain('.rec-preview{display:none')
    expect(html).toContain('.rec-row:hover .rec-preview,.rec-row:focus-within .rec-preview,.rec-preview.is-loading,.rec-preview.is-playing{display:inline-flex}')
    expect(html).not.toContain('.play{width:0')
    expect(html).not.toContain('.rec-row:hover{background')
    expect(html).toContain('.detail{width:320px')
    expect(html).not.toContain('linear-gradient')
  })

  test('试听加载态用独立 spinner，不复用列表空态内边距', async () => {
    const { resources } = setup({ previewVoice: () => 'https://example.com/a.wav' })
    const html = (await resources[0]!.read()).contents[0].text as string
    expect(html).toContain('.empty,.loading{padding:20px')
    expect(html).toContain('.spinner{width:12px;height:12px')
    expect(html).toContain("' is-'+state")
    expect(html).toContain('renderPreviewButton')
  })

  test('inline 卡片不滚动，完整面板的列表和详情可滚动', async () => {
    const { resources } = setup()
    const html = (await resources[0]!.read()).contents[0].text as string
    expect(html).toContain('html,body{overflow:hidden}')
    expect(html).toContain('.grid{flex:1;min-height:0;')
    expect(html).toContain('overflow-y:auto;overscroll-behavior:contain')
    expect(html).toContain('.page{width:100%;flex:1;min-height:0')
    expect(html).toContain('.detail-scroll{flex:1;min-height:0;')
  })

  test('语速默认不开启，不开时没有控件和参数', async () => {
    const { resources, tool } = setup({ previewVoice: () => 'https://example.com/a.wav' })
    const html = (await resources[0]!.read()).contents[0].text as string
    expect(html).not.toContain('speech_rate')
    expect(html).not.toContain('"speed":{')
    expect(tool('show_voice_picker').config.inputSchema.shape.selected_speed).toBeUndefined()
    expect(tool('voice_picker_preview').config.inputSchema.shape.speed).toBeUndefined()
    expect(tool('voice_picker_confirm').config.inputSchema.shape.speed).toBeUndefined()
  })

  test('音量默认开启，传 false 时关闭', async () => {
    const on = setup({ previewVoice: () => 'https://example.com/a.wav' })
    const onHtml = (await on.resources[0]!.read()).contents[0].text as string
    expect(onHtml).toContain('"volume":true')
    expect(on.tool('show_voice_picker').config.inputSchema.shape.selected_volume).toBeDefined()
    expect(on.tool('voice_picker_confirm').config.inputSchema.shape.volume).toBeDefined()

    const off = setup({ volume: false })
    const offHtml = (await off.resources[0]!.read()).contents[0].text as string
    expect(offHtml).not.toContain('"volume":true')
    expect(off.tool('show_voice_picker').config.inputSchema.shape.selected_volume).toBeUndefined()
    expect(off.tool('voice_picker_confirm').config.inputSchema.shape.volume).toBeUndefined()
  })

  test('没开语速时不出滑杆、工具也不收语速参数', async () => {
    const { resources, tool } = setup({ previewVoice: () => 'https://example.com/a.wav' })
    const html = (await resources[0]!.read()).contents[0].text as string
    expect(html).not.toContain('.speed-range{')
    expect(html).not.toContain('"speed":')
    expect(html).not.toContain('speech_rate')
    expect(tool('show_voice_picker').config.inputSchema.shape.selected_speed).toBeUndefined()
    expect(tool('show_voice_picker').config.inputSchema.shape.speech_rate).toBeUndefined()
    const card = await mountCard({})
    card.clickRec(0)
    card.host({ displayMode: 'fullscreen' })
    expect(card.el('detail').innerHTML).not.toContain('语速')
  })

  test('不提供试听回调时不注册试听工具且卡片隐藏试听按钮', async () => {
    const { tools, resources } = setup()
    expect(tools.some((item) => item.name === 'voice_picker_preview')).toBeFalse()
    const html = (await resources[0]!.read()).contents[0].text as string
    expect(html).toContain('"hasPreview":false')
  })

  test('音色加载后 inline 选中当前音色并绑定试听', async () => {
    const card = await mountCard({
      input: { selected_voice_id: 201, selected_voice_type: 1 }
    })
    expect(card.el('error').textContent).toBe('')
    expect(recNames(card.el('recommend').innerHTML)).toEqual(['我的声音'])
    expect(card.recRowClass(0, 1)).toContain('sel')
    expect(card.el('recommend').innerHTML).toContain('rec-check')
    expect(card.el('recommend').innerHTML).not.toContain('使用中')
    card.clickRec(0, 'preview', 1)
    expect(card.el('recommend').innerHTML).toContain('class="spinner"')
    await flush()
    expect(card.calls).toContain('voice_picker_preview')
  })

  test('inline 最多三个音色，当前音色排第一并选中', async () => {
    const plain = await mountCard({ voices: MANY })
    expect(recNames(plain.el('recommend').innerHTML)).toEqual(['甲', '乙', '丙'])

    const current = await mountCard({ voices: MANY, input: { selected_voice_id: 303, selected_voice_type: 0 } })
    expect(recNames(current.el('recommend').innerHTML)).toEqual(['丙', '甲', '乙'])
    expect(current.recRowClass(2)).toContain('sel')

    const more = await mountCard({
      voices: [...MANY, { name: '丁', voice_type: 0, engines: [{ voice_id: 304 }] }]
    })
    expect(recNames(more.el('recommend').innerHTML)).toEqual(['甲', '乙', '丙'])
  })

  test('更多音色向宿主请求 fullscreen', async () => {
    const card = await mountCard({ voices: MANY })
    card.el('more').click()
    await flush()
    expect(card.calls).toContain('ui/request-display-mode')
  })

  test('点选音色不改变列表顺序，也不重建列表', async () => {
    const card = await mountCard({ voices: MANY, input: { selected_voice_id: 303, selected_voice_type: 0 } })
    card.host({ displayMode: 'fullscreen' })
    const html = card.el('grid').innerHTML
    // 当前音色保持原始顺序，不置顶
    expect(names(html)).toEqual(['甲', '乙', '丙'])
    expect(html).not.toContain('order:-1')
    card.clickGrid(2)
    expect(names(card.el('grid').innerHTML)).toEqual(['甲', '乙', '丙'])
    expect(card.el('grid').innerHTML).toContain('class="voice-card sel" data-voice="2"')
    expect(card.el('detail').innerHTML).toContain('丙')
  })

  test('开启语速后详情出现语速和音量滑杆，默认只有音量', async () => {
    const withSpeed = await mountCard({
      voices: MANY,
      options: { speed: { min: 0.8, max: 1.8, step: 0.1 } }
    })
    withSpeed.host({ displayMode: 'fullscreen' })
    withSpeed.clickGrid(0)
    const detail = withSpeed.el('detail').innerHTML
    expect(detail).toContain('data-adjust="speed"')
    expect(detail).toContain('data-adjust="volume"')
    expect(detail).toContain('data-adjust-thumb="speed"')
    expect(detail).toContain('>1.0x<')
    expect(detail).toContain('>100<')

    const plain = await mountCard({ voices: MANY })
    plain.host({ displayMode: 'fullscreen' })
    plain.clickGrid(0)
    expect(plain.el('detail').innerHTML).not.toContain('data-adjust="speed"')
    expect(plain.el('detail').innerHTML).toContain('data-adjust="volume"')

    const noVolume = await mountCard({ voices: MANY, options: { volume: false } })
    noVolume.host({ displayMode: 'fullscreen' })
    noVolume.clickGrid(0)
    expect(noVolume.el('detail').innerHTML).not.toContain('data-adjust="volume"')
  })

  test('打开完整面板自动选中当前音色，改音量后可确认', async () => {
    const card = await mountCard({ voices: MANY, input: { selected_voice_id: 303, selected_voice_type: 0 } })
    card.host({ displayMode: 'fullscreen' })
    expect(card.el('grid').innerHTML).toContain('class="voice-card sel" data-voice="2"')
    expect(card.el('detail').innerHTML).toContain('丙')
    expect(card.el('detail').innerHTML).toContain('data-action="confirm" disabled')

    const adjust = (kind: string, value: string) => ({
      target: {
        closest: (selector: string) => selector === '[data-adjust]'
          ? { getAttribute: (name: string) => name === 'data-adjust' ? kind : null, value }
          : null
      }
    })
    card.el('detail').listeners.get('input')?.(adjust('volume', '0.5'))
    card.el('detail').listeners.get('change')?.(adjust('volume', '0.5'))
    expect(card.el('detail').innerHTML).not.toContain('data-action="confirm" disabled')
    card.clickDetail('confirm')
    await flush()
    expect(card.calls).toContain('voice_picker_confirm')
  })

  test('inline 口播音色/口播设置切换，设置页有语速和音量', async () => {
    const card = await mountCard({
      voices: MANY,
      input: { selected_voice_id: 303, selected_voice_type: 0 },
      options: { speed: { min: 0.8, max: 1.8, step: 0.1 } }
    })
    expect(card.el('miniVoice').hidden).toBeFalse()
    expect(card.el('miniSettings').hidden).toBeTrue()
    expect(card.el('miniAdjust').innerHTML).toContain('data-adjust="volume"')
    expect(card.el('miniAdjust').innerHTML).toContain('data-adjust="speed"')
    expect(card.el('confirmVoiceBtn').disabled).toBeTrue()

    card.el('miniTabSettings').click()
    expect(card.el('miniVoice').hidden).toBeTrue()
    expect(card.el('miniSettings').hidden).toBeFalse()

    card.clickRec(0)
    expect(card.el('confirmVoiceBtn').disabled).toBeFalse()
    expect(card.el('confirmSettingsBtn').disabled).toBeFalse()
  })

  test('提供收藏适配器时注册收藏工具和按钮', async () => {
    const favors: boolean[] = []
    const favorite = {
      get: () => false,
      set: (_selection: VoiceSelection, value: boolean) => { favors.push(value) }
    }
    const { tools, resources } = setup({ favorite })
    expect(tools.map((item) => item.name)).toContain('voice_picker_favorite')
    expect((await resources[0]!.read()).contents[0].text).toContain('"hasFavorite":true')

    const card = await mountCard({ voices: MANY, options: { favorite } })
    card.host({ displayMode: 'fullscreen' })
    card.clickGrid(0)
    await flush()
    expect(card.el('detail').innerHTML).toContain('detail-fav')
    card.clickDetail('favorite')
    await flush()
    expect(card.calls).toContain('voice_picker_favorite')
  })

  test('收藏工具读写项目收藏', async () => {
    let favorited = false
    const writes: boolean[] = []
    const { tool } = setup({
      favorite: {
        get: () => favorited,
        set: (_selection, value) => { favorited = value; writes.push(value) }
      }
    })
    await tool('voice_picker_list').run({ voice_type: 0 })
    expect((await tool('voice_picker_favorite').run({ voice_id: 101, voice_type: 0 })).structuredContent.favorite).toBe(false)
    expect((await tool('voice_picker_favorite').run({ voice_id: 101, voice_type: 0, favorite: true })).structuredContent.favorite).toBe(true)
    expect(writes).toEqual([true])
    expect((await tool('voice_picker_favorite').run({ voice_id: 101, voice_type: 0 })).structuredContent.favorite).toBe(true)
  })

  test('没有项目当前音色时 inline 默认选中第一个', async () => {
    const card = await mountCard({ voices: MANY })
    expect(card.recRowClass(0)).toContain('sel')
    expect(card.el('confirmVoiceBtn').disabled).toBeFalse()
  })

  test('项目当前音色晚于默认选中返回时切回当前音色', async () => {
    const card = await mountCard({ voices: MANY })
    expect(card.recRowClass(0)).toContain('sel')
    card.toolInput({ selected_voice_id: 303, selected_voice_type: 0 })
    expect(recNames(card.el('recommend').innerHTML)).toEqual(['丙', '甲', '乙'])
    expect(card.recRowClass(2)).toContain('sel')
  })

  test('没有项目当前音色时完整面板默认选中第一个', async () => {
    const card = await mountCard({ voices: MANY })
    card.host({ displayMode: 'fullscreen' })
    expect(card.el('grid').innerHTML).toContain('class="voice-card sel" data-voice="0"')
    expect(card.el('detail').innerHTML).toContain('甲')
    expect(card.el('detail').innerHTML).not.toContain('data-action="confirm" disabled')
  })

  test('切换公共/克隆 tab 不残留另一个 tab 的选中音色', async () => {
    const card = await mountCard({ voices: MANY, input: { selected_voice_id: 301, selected_voice_type: 0 } })
    card.host({ displayMode: 'fullscreen' })
    card.clickGrid(0)
    expect(card.el('detail').innerHTML).toContain('甲')
    card.el('tab1').click()
    await flush()
    expect(card.el('detail').innerHTML).not.toContain('甲')
    expect(card.el('detail').innerHTML).toContain('选择一个音色')
  })

  test('完整面板按传入分类偏好筛选，点“全部”显示全量', async () => {
    const card = await mountCard({ voices: MANY, input: { categories: ['情感', '不存在'] } })
    card.host({ displayMode: 'fullscreen' })
    expect(names(card.el('grid').innerHTML)).toEqual(['乙'])
    expect(card.el('filters').hidden).toBeFalse()
    expect(card.el('filters').innerHTML).toContain('data-cat="知识"')
    card.clickChip('')
    expect(names(card.el('grid').innerHTML)).toEqual(['甲', '乙', '丙'])
    card.clickChip('知识')
    expect(names(card.el('grid').innerHTML)).toEqual(['甲', '丙'])
  })

  test('分类筛选为单选，再点当前分类回到全部', async () => {
    const card = await mountCard({ voices: MANY })
    card.host({ displayMode: 'fullscreen' })
    card.clickChip('知识')
    expect(names(card.el('grid').innerHTML)).toEqual(['甲', '丙'])
    card.clickChip('情感')
    expect(names(card.el('grid').innerHTML)).toEqual(['乙'])
    card.clickChip('情感')
    expect(names(card.el('grid').innerHTML)).toEqual(['甲', '乙', '丙'])
  })

  test('不传分类偏好时渲染全量列表', async () => {
    const card = await mountCard({ voices: MANY })
    card.host({ displayMode: 'fullscreen' })
    expect(names(card.el('grid').innerHTML)).toEqual(['甲', '乙', '丙'])
  })

  test('有 preview_url 时直接播放，不调用试听工具', async () => {
    const card = await mountCard({
      voices: [{ name: '样音', voice_type: 0, engines: [{ voice_id: 1, preview_url: 'https://example.com/s.mp3' }] }]
    })
    card.clickRec(0, 'preview')
    await flush()
    expect(card.calls).not.toContain('voice_picker_preview')
    expect(card.el('audio').src).toBe('https://example.com/s.mp3')
  })

  test('封面加载完成前显示占位，加载后移除', async () => {
    const card = await mountCard({
      voices: [{ name: '有封面', voice_type: 0, cover: 'https://i0.hdslb.com/a.png', engines: [{ voice_id: 1 }] }]
    })
    expect(card.el('recommend').innerHTML).toContain('class="avatar rec-avatar img-pending"')
    let removed = ''
    card.el('card').listeners.get('load')?.({ target: { tagName: 'IMG', classList: { remove: (name: string) => { removed = name } } } })
    expect(removed).toBe('img-pending')
  })

  test('hdslb 图床封面按展示尺寸取图', async () => {
    const card = await mountCard({
      voices: [{ name: '有封面', voice_type: 0, cover: 'https://i0.hdslb.com/bfs/a.png', engines: [{ voice_id: 1 }] }]
    })
    expect(card.el('recommend').innerHTML).toContain('https://i0.hdslb.com/bfs/a.png@112w_112h_1c.png')
    card.clickRec(0)
    card.host({ displayMode: 'fullscreen' })
    expect(card.el('grid').innerHTML).toContain('@360w_360h_1c.png')
    expect(card.el('detail').innerHTML).toContain('@144w_144h_1c.png')
  })

  test('http 封面升级为 https，域名保持不变', async () => {
    const card = await mountCard({
      voices: [{ name: '有封面', voice_type: 0, cover: 'http://cdn.example.com/covers/a.png', engines: [{ voice_id: 1 }] }]
    })
    const html = card.el('recommend').innerHTML
    expect(html).toContain('src="https://cdn.example.com/covers/a.png"')
    expect(html).not.toContain('http://')
  })

  test('非 hdslb 图床的 https 封面原样使用，不追加尺寸参数', async () => {
    const card = await mountCard({
      voices: [{ name: '有封面', voice_type: 0, cover: 'https://cdn.example.com/bfs/a.png', engines: [{ voice_id: 1 }] }]
    })
    expect(card.el('recommend').innerHTML).toContain('src="https://cdn.example.com/bfs/a.png"')
  })

  test('封面加载失败时换成中性占位', async () => {
    const card = await mountCard({
      voices: [{ name: '有封面', voice_type: 0, cover: 'https://cdn.example.com/a.png', engines: [{ voice_id: 1 }] }]
    })
    let replacement: { className: string } | undefined
    card.el('card').listeners.get('error')?.({
      target: { tagName: 'IMG', className: 'avatar rec-avatar img-pending', replaceWith: (node: { className: string }) => { replacement = node } }
    })
    expect(replacement?.className).toBe('avatar rec-avatar avatar-fallback')
  })

  test('http 样音地址升级为 https 后播放', async () => {
    const card = await mountCard({
      voices: [{ name: '样音', voice_type: 0, engines: [{ voice_id: 1, preview_url: 'http://example.com/s.mp3' }] }]
    })
    card.clickRec(0, 'preview')
    await flush()
    expect(card.el('audio').src).toBe('https://example.com/s.mp3')
  })

  test('已带尺寸的封面不重复追加参数', async () => {
    const card = await mountCard({
      voices: [{ name: '有封面', voice_type: 0, cover: 'https://i0.hdslb.com/bfs/a.png@200w_200h_1c.png', engines: [{ voice_id: 1 }] }]
    })
    expect(card.el('recommend').innerHTML).toContain('a.png@200w_200h_1c.png')
    expect(card.el('recommend').innerHTML).not.toContain('@200w_200h_1c.png@')
  })

  test('旧卡片在音色已更换后锁定并显示当前音色', async () => {
    const card = await mountCard({
      voices: MANY,
      input: { selected_voice_id: 301, selected_voice_type: 0 },
      status: { state: 'replaced', current: { voice_id: 303, voice_type: 0, name: '丙', model_name: '精准自然版' } }
    })
    expect(card.calls).toContain('voice_picker_status')
    expect(card.el('status').textContent).toContain('已更换为')
    expect(card.el('status').textContent).toContain('丙 · 精准自然版')
    // 当前音色置顶并选中，其余推荐弱化
    expect(recNames(card.el('recommend').innerHTML)).toEqual(['丙', '甲', '乙'])
    expect(card.recRowClass(2)).toContain('sel')
    expect(card.el('recommend').innerHTML).not.toContain('使用中')
    expect(card.el('confirmVoiceBtn').disabled).toBeTrue()
    card.clickRec(0, 'confirm')
    await flush()
    expect(card.calls).not.toContain('voice_picker_confirm')
  })

  test('已失效卡片在 inline 不显示提示条', async () => {
    const card = await mountCard({ status: { state: 'expired' } })
    expect(card.el('status').hidden).toBeTrue()
    expect(card.el('status').textContent).toContain('已失效')
  })

  test('失效卡片仍可试听，但不能确认', async () => {
    const card = await mountCard({ status: { state: 'expired' } })
    card.clickRec(0, 'preview')
    await flush()
    expect(card.calls).toContain('voice_picker_preview')
    card.clickRec(0, 'confirm')
    await flush()
    expect(card.calls).not.toContain('voice_picker_confirm')
    card.host({ displayMode: 'fullscreen' })
    expect(card.el('detail').innerHTML).not.toContain('status in-detail')
  })

  test('确认时发现卡片已失效，静默锁定不显示红字', async () => {
    const card = await mountCard({ confirmError: '这张口播卡已失效，请让 agent 重新发起' })
    card.clickRec(0, 'confirm')
    await flush()
    expect(card.el('error').textContent).toBe('')
    expect(card.el('toast').hidden).toBeFalse()
    expect(card.el('toast').textContent).toContain('已失效')
    expect(card.el('recommend').innerHTML).toContain('sel')
    expect(card.el('recommend').innerHTML).not.toContain('data-action="confirm"')
    expect(card.el('confirmVoiceBtn').disabled).toBeTrue()
  })

  test('已确认的历史卡片显示已确认状态', async () => {
    const card = await mountCard({ status: { state: 'confirmed', current: { voice_id: 101, voice_type: 0, name: '云希' } } })
    expect(card.el('status').textContent).toContain('当前口播')
    expect(card.el('status').textContent).toContain('>云希<')
    expect(card.el('status').textContent).toContain('✓')
    expect(card.el('confirmVoiceBtn').disabled).toBeTrue()
  })

  test('确认后通知 AI 成功时明确提示', async () => {
    const card = await mountCard({})
    card.clickRec(0, 'confirm')
    await flush()
    expect(card.calls).toContain('voice_picker_confirm')
    expect(card.calls).toContain('ui/message')
    expect(card.el('status').textContent).toContain('已通知 AI 继续')
    const rows = card.el('recommend').innerHTML
    expect(rows).toContain('rec-row sel')
    expect(rows).not.toContain('data-action="confirm"')
    expect(card.el('confirmVoiceBtn').disabled).toBeTrue()
  })

  test('确认后其他音色弱化并隐藏操作', async () => {
    const card = await mountCard({ voices: MANY })
    card.clickRec(0, 'confirm')
    await flush()
    const rows = card.el('recommend').innerHTML
    expect(rows).toContain('rec-row sel')
    expect(rows).toContain('rec-row dim')
    expect(rows).not.toContain('data-action="confirm"')
    expect(card.el('confirmVoiceBtn').disabled).toBeTrue()
  })

  test('完整面板确认后右侧只显示已选音色', async () => {
    const card = await mountCard({})
    card.clickRec(0)
    card.host({ displayMode: 'fullscreen' })
    expect(card.el('detail').innerHTML).toContain('detail-actions')
    card.clickDetail('confirm')
    await flush()
    const detail = card.el('detail').innerHTML
    expect(detail).toContain('已选音色')
    expect(detail).not.toContain('当前口播')
    expect(detail).not.toContain('detail-foot')
    expect(detail).not.toContain('detail-actions')
    expect(detail).not.toContain('detail-preview')
    expect(detail).not.toContain('status in-detail')
    expect(card.el('grid').className).toContain('locked')
  })

  test('inline 确认成功弹出居中 toast', async () => {
    const card = await mountCard({})
    card.clickRec(0, 'confirm')
    await flush()
    expect(card.el('toast').hidden).toBeFalse()
    expect(card.el('toast').textContent).toContain('已保存')
  })

  test('通知失败时说明原因并提示手动继续', async () => {
    const card = await mountCard({ messageFails: true })
    card.clickRec(0, 'confirm')
    await flush()
    expect(card.el('status').textContent).toContain('没能通知 AI（宿主拒绝）')
    expect(card.el('status').textContent).toContain('发送“继续”')
  })

  test('摘要为空或宿主不支持消息时不静默', async () => {
    const empty = await mountCard({ summary: '' })
    empty.clickRec(0, 'confirm')
    await flush()
    expect(empty.calls).not.toContain('ui/message')
    expect(empty.el('status').textContent).toContain('发送“继续”')

    const noMessage = await mountCard({ hostCapabilities: { serverTools: {} } })
    noMessage.clickRec(0, 'confirm')
    await flush()
    expect(noMessage.calls).not.toContain('ui/message')
    expect(noMessage.el('status').textContent).toContain('不支持自动通知')
  })

  test('同一音色再次试听复用已取得的地址', async () => {
    const card = await mountCard({})
    card.clickRec(0, 'preview')
    await flush()
    card.clickRec(0, 'preview') // 停止
    card.clickRec(0, 'preview') // 再次试听
    await flush()
    expect(card.calls.filter((name) => name === 'voice_picker_preview')).toHaveLength(1)
  })

  test('只有展示工具对模型可见', () => {
    const { tools } = setup({ previewVoice: () => 'x' })
    expect(tools.find((item) => item.name === 'show_voice_picker')!.config._meta.ui.visibility).toEqual(['model'])
    for (const tool of tools.filter((item) => item.name !== 'show_voice_picker')) {
      expect(tool.config._meta.ui.visibility).toEqual(['app'])
    }
  })

  test('对模型可见的工具有中文展示名 title（过程块显示它，不显示工具名）', () => {
    const { tools } = setup({ previewVoice: () => 'x' })
    const modelVisible = tools.filter(
      (tool) => !tool.config._meta.ui.visibility.every((value: string) => value === 'app')
    )
    expect(modelVisible.map((tool) => tool.name)).toEqual(['show_voice_picker'])
    for (const tool of modelVisible) {
      expect(tool.config.title).toMatch(/^[一-鿿]{2,8}$/)
    }
    expect(modelVisible[0]!.config.title).toBe('选择音色')
  })
})

describe('工具行为', () => {
  test('同一音色版本的试听只合成一次，preview_url 优先', async () => {
    let calls = 0
    const { tool } = setup({
      listPublicVoices: () => [
        ...PUBLIC,
        { name: '样音', voice_type: 0, engines: [{ voice_id: 109, preview_url: 'https://example.com/s.mp3' }] }
      ],
      previewVoice: async () => { calls++; return 'https://example.com/tts.wav' }
    })
    const preview = tool('voice_picker_preview')
    const [a, b] = await Promise.all([
      preview.run({ voice_id: 101, voice_type: 0 }),
      preview.run({ voice_id: 101, voice_type: 0 })
    ])
    expect(a.structuredContent.url).toBe('https://example.com/tts.wav')
    expect(b.structuredContent.url).toBe('https://example.com/tts.wav')
    expect((await preview.run({ voice_id: 109, voice_type: 0 })).structuredContent.url).toBe('https://example.com/s.mp3')
    expect(calls).toBe(1)
  })

  test('试听失败不缓存，下次重试', async () => {
    let calls = 0
    const { tool } = setup({
      previewVoice: async () => { calls++; if (calls === 1) throw new Error('排队超时'); return 'https://example.com/ok.wav' }
    })
    await expect(tool('voice_picker_preview').run({ voice_id: 101, voice_type: 0 })).rejects.toThrow('排队超时')
    expect((await tool('voice_picker_preview').run({ voice_id: 101, voice_type: 0 })).structuredContent.url).toBe('https://example.com/ok.wav')
  })

  test('开启语速：卡片有滑杆，试听按语速合成并分别缓存', async () => {
    const received: VoiceSelection[] = []
    const { tool, resources } = setup({
      speed: { min: 0.8, max: 1.8, step: 0.1 },
      previewVoice: (selection) => {
        received.push(selection)
        return `https://example.com/${selection.engine.voice_id}-${selection.speed ?? 1}.wav`
      }
    })
    const html = (await resources[0]!.read()).contents[0].text as string
    expect(html).toContain('"speed":{"min":0.8,"max":1.8,"step":0.1}')
    expect(html).toContain('data-adjust="speed"')
    expect(html).toContain('data-adjust-value="speed"')
    expect(tool('show_voice_picker').config.inputSchema.shape.selected_speed).toBeDefined()
    expect(tool('voice_picker_preview').config.inputSchema.shape.speed).toBeDefined()
    expect(tool('voice_picker_confirm').config.inputSchema.shape.speed).toBeDefined()

    const preview = tool('voice_picker_preview')
    expect((await preview.run({ voice_id: 101, voice_type: 0 })).structuredContent.url).toBe('https://example.com/101-1.wav')
    expect((await preview.run({ voice_id: 101, voice_type: 0, speed: 1.3 })).structuredContent.url).toBe('https://example.com/101-1.3.wav')
    await preview.run({ voice_id: 101, voice_type: 0, speed: 1.3 })
    expect(received.map((selection) => selection.speed)).toEqual([undefined, 1.3])
    await expect(preview.run({ voice_id: 101, voice_type: 0, speed: 2.5 })).rejects.toThrow('语速要在 0.8~1.8 之间')
  })

  test('开语速时非原速不用原速样音', async () => {
    const { tool } = setup({
      speed: { min: 0.8, max: 1.8 },
      listPublicVoices: () => [
        { name: '样音', voice_type: 0, engines: [{ voice_id: 109, preview_url: 'https://example.com/s.mp3' }] }
      ],
      previewVoice: (selection) => `https://example.com/${selection.speed}.wav`
    })
    const preview = tool('voice_picker_preview')
    expect((await preview.run({ voice_id: 109, voice_type: 0 })).structuredContent.url).toBe('https://example.com/s.mp3')
    expect((await preview.run({ voice_id: 109, voice_type: 0, speed: 1.2 })).structuredContent.url).toBe('https://example.com/1.2.wav')
  })

  test('确认带上语速和音量，原速/原音量折算为空', async () => {
    const { tool, selected } = setup({
      speed: { min: 0.8, max: 1.8 },
      previewVoice: () => 'https://example.com/a.wav'
    })
    await tool('voice_picker_list').run({ voice_type: 0 })

    const first = (await tool('show_voice_picker').run({ selected_speed: 1.2, selected_volume: 0.7 })).structuredContent.request_id
    const result = await tool('voice_picker_confirm').run({
      request_id: first, voice_id: 101, voice_type: 0, speed: 1.2, volume: 0.7
    })
    expect(result.structuredContent).toMatchObject({ ok: true, voice_id: 101, speed: 1.2, volume: 0.7 })
    expect(selected[0]!.speed).toBe(1.2)
    expect(selected[0]!.volume).toBe(0.7)

    const second = (await tool('show_voice_picker').run({})).structuredContent.request_id
    const plain = await tool('voice_picker_confirm').run({
      request_id: second, voice_id: 101, voice_type: 0, speed: 1, volume: 1
    })
    expect(plain.structuredContent).not.toHaveProperty('speed')
    expect(plain.structuredContent).not.toHaveProperty('volume')
    expect(selected[1]!.speed).toBeUndefined()
    expect(selected[1]!.volume).toBeUndefined()

    const third = (await tool('show_voice_picker').run({})).structuredContent.request_id
    await expect(tool('voice_picker_confirm').run({
      request_id: third, voice_id: 101, voice_type: 0, volume: 1.5
    })).rejects.toThrow('音量要在 0~1 之间')
  })

  test('只改语速或音量也算更换', async () => {
    let current: VoiceRef = { voice_id: 101, voice_type: 0, speed: 1, volume: 1 }
    const { tool } = setup({
      speed: { min: 0.8, max: 1.8 },
      getCurrentVoice: () => current,
      onConfirm: (selection) => {
        current = {
          voice_id: selection.engine.voice_id,
          voice_type: selection.voice.voice_type,
          ...(selection.speed !== undefined ? { speed: selection.speed } : {}),
          ...(selection.volume !== undefined ? { volume: selection.volume } : {})
        }
        return 'ok'
      }
    })
    const id = (await tool('show_voice_picker').run({})).structuredContent.request_id
    await tool('voice_picker_confirm').run({ request_id: id, voice_id: 101, voice_type: 0, speed: 1, volume: 0.5 })
    expect((await tool('voice_picker_status').run({ request_id: id })).structuredContent.state).toBe('confirmed')

    current = { voice_id: 101, voice_type: 0, speed: 1.3, volume: 0.5 }
    const status = (await tool('voice_picker_status').run({ request_id: id })).structuredContent
    expect(status.state).toBe('replaced')
    expect(status.current).toMatchObject({ speed: 1.3, volume: 0.5 })

    current = { voice_id: 101, voice_type: 0, speed: 1.3, volume: 0.8 }
    expect((await tool('voice_picker_status').run({ request_id: id })).structuredContent.state).toBe('replaced')
  })

  test('只有最新一张卡可以确认，旧卡状态为 replaced', async () => {
    const { tool } = setup()
    const first = (await tool('show_voice_picker').run({})).structuredContent.request_id
    const second = (await tool('show_voice_picker').run({})).structuredContent.request_id
    const status = tool('voice_picker_status')
    expect((await status.run({ request_id: first })).structuredContent.state).toBe('replaced')
    expect((await status.run({ request_id: second })).structuredContent.state).toBe('active')
    await expect(tool('voice_picker_confirm').run({ request_id: first, voice_id: 101, voice_type: 0 })).rejects.toThrow('新的口播卡')
    expect((await status.run({ request_id: 'unknown' })).structuredContent.state).toBe('expired')
  })

  test('确认过的卡在之后换了音色时变为 replaced 并带上当前音色名', async () => {
    const { tool } = setup()
    const first = (await tool('show_voice_picker').run({})).structuredContent.request_id
    await tool('voice_picker_confirm').run({ request_id: first, voice_id: 101, voice_type: 0 })
    expect((await tool('voice_picker_status').run({ request_id: first })).structuredContent.state).toBe('confirmed')
    const second = (await tool('show_voice_picker').run({})).structuredContent.request_id
    await tool('voice_picker_confirm').run({ request_id: second, voice_id: 201, voice_type: 1 })
    const result = (await tool('voice_picker_status').run({ request_id: first })).structuredContent
    expect(result.state).toBe('replaced')
    expect(result.current).toMatchObject({ voice_id: 201, voice_type: 1, name: '我的声音' })
  })

  test('getCurrentVoice 提供项目里的当前音色', async () => {
    let current = { voice_id: 101, voice_type: 0 as const }
    const { tool } = setup({ getCurrentVoice: () => current })
    const id = (await tool('show_voice_picker').run({})).structuredContent.request_id
    await tool('voice_picker_confirm').run({ request_id: id, voice_id: 101, voice_type: 0 })
    expect((await tool('voice_picker_status').run({ request_id: id })).structuredContent.state).toBe('confirmed')
    current = { voice_id: 102, voice_type: 0 }
    const result = (await tool('voice_picker_status').run({ request_id: id })).structuredContent
    expect(result.state).toBe('replaced')
    expect(result.current).toMatchObject({ name: '云希', model_name: '标准朗读版' })
  })

  test('show_voice_picker 接受分类偏好参数', () => {
    const { tool } = setup()
    expect(tool('show_voice_picker').config.inputSchema.shape.categories).toBeDefined()
  })

  test('确认使用服务端音色对象', async () => {
    const { tool, selected } = setup()
    const shown = await tool('show_voice_picker').run({})
    const requestId = shown.structuredContent.request_id
    await tool('voice_picker_list').run({ voice_type: 0 })
    const result = await tool('voice_picker_confirm').run({
      request_id: requestId,
      voice_id: 102,
      voice_type: 0
    })
    expect(selected[0]!.voice).toBe(PUBLIC[0])
    expect(selected[0]!.engine.voice_id).toBe(102)
    expect(result.structuredContent.voice_id).toBe(102)
  })

  test('试听收到完整选择', async () => {
    let received: VoiceSelection | undefined
    const { tool } = setup({
      previewVoice: (selection) => {
        received = selection
        return 'https://example.com/preview.wav'
      }
    })
    const result = await tool('voice_picker_preview').run({
      voice_id: 201,
      voice_type: 1
    })
    expect(received?.voice.name).toBe('我的声音')
    expect(result.structuredContent.url).toBe('https://example.com/preview.wav')
  })

  test('拒绝卡片伪造或已经失效的 voice_id', async () => {
    const { tool } = setup()
    const shown = await tool('show_voice_picker').run({})
    await expect(tool('voice_picker_confirm').run({
      request_id: shown.structuredContent.request_id,
      voice_id: 999,
      voice_type: 0
    })).rejects.toThrow('音色已不可用')
  })

  test('确认成功后同一张卡不能重复提交', async () => {
    const { tool } = setup()
    const shown = await tool('show_voice_picker').run({})
    const args = {
      request_id: shown.structuredContent.request_id,
      voice_id: 101,
      voice_type: 0
    }
    await tool('voice_picker_confirm').run(args)
    await expect(tool('voice_picker_confirm').run(args)).rejects.toThrow('已失效')
  })
})

const SPEED = { speed: { min: 0.8, max: 1.8 } }
const WITH_SAMPLE: Voice[] = [{ name: '样音', voice_type: 0, engines: [{ voice_id: 401, preview_url: 'https://example.com/s.wav' }] }]

describe('语速（可选）', () => {
  test('开了语速：卡片带范围，show_voice_picker 接受 selected_speed；范围不含 1 时注册报错', async () => {
    const { resources, tool } = setup({ ...SPEED, previewVoice: () => 'u' })
    const html = (await resources[0]!.read()).contents[0].text as string
    expect(html).toContain('"speed":{"min":0.8,"max":1.8,"step":0.1}')
    expect(html).toContain('data-adjust="speed"')
    expect(tool('show_voice_picker').config.inputSchema.shape.selected_speed).toBeDefined()
    expect(() => setup({ speed: { min: 1, max: 2 } })).toThrow('min < 1 < max')
  })

  test('完整面板详情有语速滑杆，拖动后试听按语速现合成；原速才直接用现成样音', async () => {
    const card = await mountCard({ voices: WITH_SAMPLE, picker: SPEED })
    card.clickRec(0)
    card.host({ displayMode: 'fullscreen' })
    expect(card.el('detail').innerHTML).toContain('data-adjust="speed"')
    expect(card.el('detail').innerHTML).toContain('1.0x')
    card.clickDetail('preview')
    await flush()
    expect(card.calls).not.toContain('voice_picker_preview')
    card.speedInput(1.3)
    card.clickDetail('preview')
    await flush()
    expect(card.args('voice_picker_preview')).toEqual([{ voice_id: 401, voice_type: 0, speed: 1.3 }])
    expect(card.el('detail').innerHTML).toContain('1.3x')
  })

  test('确认带上语速；双击数值恢复原速', async () => {
    const card = await mountCard({ picker: SPEED })
    card.clickRec(0)
    card.host({ displayMode: 'fullscreen' })
    card.speedInput(1.5)
    card.speedReset()
    expect(card.el('detail').innerHTML).toContain('1.0x')
    card.speedInput(1.2)
    card.clickDetail('confirm')
    await flush()
    expect(card.args('voice_picker_confirm')[0]).toMatchObject({ voice_id: 101, voice_type: 0, speed: 1.2 })
  })

  test('inline 设置沿用项目当前语速', async () => {
    const card = await mountCard({ voices: MANY, picker: SPEED, result: { current: { voice_id: 999, voice_type: 0, speed: 1.2 } } })
    card.el('miniTabSettings').click()
    expect(card.el('miniAdjust').innerHTML).toContain('value="1.2"')
    card.el('confirmSettingsBtn').click()
    await flush()
    expect(card.args('voice_picker_confirm')[0]).toMatchObject({ voice_id: 301, speed: 1.2 })
  })

  test('selected_speed 优先于项目当前语速', async () => {
    const card = await mountCard({ voices: MANY, picker: SPEED, input: { selected_speed: 0.9 }, result: { current: { voice_id: 999, voice_type: 0, speed: 1.2 } } })
    card.clickRec(1, 'confirm')
    await flush()
    expect(card.args('voice_picker_confirm')[0]).toMatchObject({ voice_id: 302, speed: 0.9 })
  })

  test('当前音色换了语速可以再确认', async () => {
    const card = await mountCard({ picker: SPEED, input: { selected_voice_id: 101, selected_voice_type: 0 }, result: { current: { voice_id: 101, voice_type: 0 } } })
    card.clickGrid(0)
    card.host({ displayMode: 'fullscreen' })
    expect(card.el('detail').innerHTML).toMatch(/data-action="confirm" disabled/)
    card.speedInput(1.2)
    card.speedChange()
    expect(card.el('detail').innerHTML).not.toMatch(/data-action="confirm" disabled/)
  })

  test('工具：试听按语速分别缓存，越界报错；确认把语速交给 onConfirm，原速不带；只改语速旧卡变 replaced', async () => {
    const synth: Array<number | undefined> = []
    let current: { voice_id: number; voice_type: 0 | 1; speed?: number } | null = null
    const picker = setup({
      ...SPEED,
      listPublicVoices: () => WITH_SAMPLE,
      previewVoice: ({ speed }) => { synth.push(speed); return `tts-${speed ?? 1}` },
      getCurrentVoice: () => current
    })
    const preview = picker.tool('voice_picker_preview')
    expect((await preview.run({ voice_id: 401, voice_type: 0, speed: 1 })).structuredContent.url).toBe('https://example.com/s.wav')
    expect((await preview.run({ voice_id: 401, voice_type: 0, speed: 1.25 })).structuredContent.url).toBe('tts-1.25')
    await preview.run({ voice_id: 401, voice_type: 0, speed: 1.25 })
    expect(synth).toEqual([1.25])
    await expect(preview.run({ voice_id: 401, voice_type: 0, speed: 2 })).rejects.toThrow('0.8~1.8')

    const show = picker.tool('show_voice_picker')
    const id = (await show.run({})).structuredContent.request_id
    const confirmed = await picker.tool('voice_picker_confirm').run({ request_id: id, voice_id: 401, voice_type: 0, speed: 1.2 })
    expect(confirmed.structuredContent.speed).toBe(1.2)
    expect(picker.selected[0]!.speed).toBe(1.2)
    current = { voice_id: 401, voice_type: 0, speed: 1.2 }
    expect((await picker.tool('voice_picker_status').run({ request_id: id })).structuredContent.state).toBe('confirmed')
    current = { voice_id: 401, voice_type: 0, speed: 1.5 }
    const st = (await picker.tool('voice_picker_status').run({ request_id: id })).structuredContent
    expect(st.state).toBe('replaced')
    expect(st.current.speed).toBe(1.5)

    const id2 = (await show.run({})).structuredContent.request_id
    await picker.tool('voice_picker_confirm').run({ request_id: id2, voice_id: 401, voice_type: 0, speed: 1 })
    expect(picker.selected[1]!.speed).toBeUndefined()
  })

  test('没开语速时卡片传了 speed 也忽略', async () => {
    const picker = setup({ previewVoice: (s) => `tts-${s.speed ?? 1}` })
    const id = (await picker.tool('show_voice_picker').run({})).structuredContent.request_id
    await picker.tool('voice_picker_confirm').run({ request_id: id, voice_id: 101, voice_type: 0, speed: 1.4 })
    expect(picker.selected[0]!.speed).toBeUndefined()
    expect((await picker.tool('voice_picker_preview').run({ voice_id: 101, voice_type: 0, speed: 1.4 })).structuredContent.url).toBe('tts-1')
  })
})

describe('指定推荐音色', () => {
  test('inline 先显示 recommended 指定的音色（按顺序、不受分类筛选），推荐理由替换副标题，不足 3 个用列表补齐', async () => {
    const card = await mountCard({
      voices: MANY,
      input: { categories: ['知识'], recommended: [{ voice_id: 302, reason: '温柔，适合情感' }] }
    })
    expect(recNames(card.el('recommend').innerHTML)).toEqual(['乙', '甲', '丙'])
    expect(card.el('recommend').innerHTML).toContain('class="rec-sub reason">温柔，适合情感<')
  })

  test('按 voice_id 选中对应的合成版本，确认用这个版本；详情显示推荐理由', async () => {
    const card = await mountCard({ input: { recommended: [{ voice_id: 102, reason: '朗读感强' }] } })
    card.clickRec(0)
    card.host({ displayMode: 'fullscreen' })
    expect(card.el('detail').innerHTML).toContain('标准朗读版')
    expect(card.el('detail').innerHTML).toContain('推荐理由：朗读感强')
    card.host({ displayMode: 'inline' })
    card.clickRec(0, 'confirm')
    await flush()
    expect(card.args('voice_picker_confirm')[0]).toMatchObject({ voice_id: 102 })
  })

  test('可以推荐克隆音色，和公共音色混排', async () => {
    const card = await mountCard({
      voices: MANY,
      input: { recommended: [{ voice_id: 201, voice_type: 1, reason: '你自己的声音' }, { voice_id: 303 }] }
    })
    expect(recNames(card.el('recommend').innerHTML)).toEqual(['我的声音', '丙', '甲'])
    expect(card.el('recommend').innerHTML).toContain('data-type="1" data-voice="0"')
    card.clickRec(0, 'confirm', 1)
    await flush()
    expect(card.args('voice_picker_confirm')[0]).toMatchObject({ voice_id: 201, voice_type: 1 })
  })

  test('对不上的 voice_id 忽略，照常按列表推荐', async () => {
    const card = await mountCard({ voices: MANY, input: { recommended: [{ voice_id: 9999 }] } })
    expect(recNames(card.el('recommend').innerHTML)).toEqual(['甲', '乙', '丙'])
  })

  test('show_voice_picker 按最新列表核对推荐：告诉模型卡片上推荐了谁、哪些 id 对不上；结果带项目当前音色', async () => {
    const picker = setup({ getCurrentVoice: () => ({ voice_id: 101, voice_type: 0 }) })
    const result = await picker.tool('show_voice_picker').run({ recommended: [{ voice_id: 102 }, { voice_id: 201, voice_type: 1 }, { voice_id: 5 }] })
    const text = result.content[0].text as string
    expect(text).toContain('卡片推荐：云希（标准朗读版）、我的声音。')
    expect(text).toContain('voice_id 5 不在音色列表里')
    expect(result.structuredContent.current).toEqual({ voice_id: 101, voice_type: 0 })
    expect(picker.tool('show_voice_picker').config.inputSchema.shape.recommended).toBeDefined()
  })
})
