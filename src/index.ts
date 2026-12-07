import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { createVoicePickerHtml } from './card.ts'
import type {
  FavoriteAdapter,
  SpeedRange,
  VoiceEngine,
  VoicePickerOptions,
  VoiceRef,
  VoiceSelection,
  Voice
} from './types.ts'

export type {
  FavoriteAdapter,
  SpeedRange,
  VoiceEngine,
  VoicePickerOptions,
  VoiceRef,
  VoiceSelection,
  Voice
}

const MIME = 'text/html;profile=mcp-app'
const MAX_PENDING = 100
const voiceTypeSchema = z.union([z.literal(0), z.literal(1)])

function requestId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function registerVoicePicker(
  server: McpServer,
  options: VoicePickerOptions
): void {
  const uri = options.resourceUri ?? 'ui://voice-picker/picker.html'
  const range = options.speed
  if (range && !(range.min > 0 && range.min < 1 && range.max > 1 && (range.step ?? 0.1) > 0)) {
    throw new Error('speed 范围要包含 1（min < 1 < max），step 大于 0')
  }
  const volumeOn = options.volume !== false
  const html = createVoicePickerHtml({
    hasPreview: Boolean(options.previewVoice),
    ...(range ? { speed: { min: range.min, max: range.max, step: range.step ?? 0.1 } } : {}),
    ...(volumeOn ? { volume: true } : {}),
    ...(options.favorite ? { hasFavorite: true } : {})
  })
  /** 卡片传来的语速：没开语速一律当原速；超出范围报错；原速记成 undefined。 */
  const speedArg = (value: number | undefined): number | undefined => {
    if (!range || value === undefined) return undefined
    if (!(value >= range.min - 1e-9 && value <= range.max + 1e-9)) {
      throw new Error(`语速要在 ${range.min}~${range.max} 之间`)
    }
    const rounded = Math.round(value * 100) / 100
    return rounded === 1 ? undefined : rounded
  }
  /** 卡片传来的音量：没开音量一律忽略；超出范围报错；100% 记成 undefined。 */
  const volumeArg = (value: number | undefined): number | undefined => {
    if (!volumeOn || value === undefined) return undefined
    if (!(value >= 0 && value <= 1)) throw new Error('音量要在 0~1 之间')
    const rounded = Math.round(value * 100) / 100
    return rounded === 1 ? undefined : rounded
  }
  const speedSchema = z.number().optional()
  const cache = new Map<0 | 1, Voice[]>()
  const previews = new Map<string, Promise<string>>()
  const pending = new Set<string>()
  /** 本进程发出过的卡片；只有最新一张可以确认，旧卡片打开后变为只读。 */
  const issued = new Set<string>()
  const confirmed = new Map<string, VoiceRef>()
  let latestId = ''
  let lastConfirmed: VoiceRef | undefined

  const bounded = <T>(store: Set<T> | Map<T, unknown>) => {
    if (store.size > MAX_PENDING) {
      const oldest = store.keys().next().value
      if (oldest !== undefined) store.delete(oldest)
    }
  }
  const remember = (id: string) => {
    pending.add(id)
    bounded(pending)
  }
  // 开了语速/音量时，只改它们也算换了：旧卡片显示“已更换为 X · 1.2x · 音量 70%”
  const sameVoice = (a: VoiceRef, b: VoiceRef) => a.voice_id === b.voice_id && a.voice_type === b.voice_type &&
    (!range || (a.speed ?? 1) === (b.speed ?? 1)) &&
    (!volumeOn || (a.volume ?? 1) === (b.volume ?? 1))
  const currentVoice = async (): Promise<VoiceRef | undefined> => {
    if (options.getCurrentVoice) return (await options.getCurrentVoice()) ?? undefined
    return lastConfirmed
  }
  const describe = async (ref: VoiceRef) => {
    try {
      const { voice, engine } = await resolveSelection(ref.voice_id, ref.voice_type)
      return { ...ref, name: voice.name, model_name: engine.model_name }
    } catch {
      return ref
    }
  }

  const listVoices = async (voiceType: 0 | 1): Promise<Voice[]> => {
    const source = voiceType === 0
      ? await options.listPublicVoices()
      : await options.listClonedVoices()
    const voices = source.filter(
      (voice) => voice.voice_type === voiceType && Array.isArray(voice.engines) && voice.engines.length > 0
    )
    cache.set(voiceType, voices)
    return voices
  }

  const resolveSelection = async (
    voiceId: number,
    voiceType: 0 | 1
  ): Promise<VoiceSelection> => {
    const voices = cache.get(voiceType) ?? await listVoices(voiceType)
    for (const voice of voices) {
      const engine = voice.engines.find((item) => item.voice_id === voiceId)
      if (engine) {
        return { voice, engine }
      }
    }
    throw new Error('所选音色已不可用，请刷新卡片后重试')
  }

  server.registerResource(
    'voice-picker',
    uri,
    { mimeType: MIME, description: '口播音色选择卡' },
    async () => ({
      contents: [{
        uri,
        mimeType: MIME,
        text: html,
        _meta: {
          ui: {
            prefersBorder: false,
            ...(options.resourceDomains?.length
              ? { csp: { resourceDomains: options.resourceDomains } }
              : {})
          }
        }
      }]
    })
  )

  server.registerTool(
    'show_voice_picker',
    {
      // 过程块里显示的中文名（平台去掉插件前缀后优先显示 title）；卡片内部调用的 voice_picker_* 用户看不到，不用给
      title: '选择音色',
      description: '打开标准口播选择卡，让用户试听并确认音色。用户确认后结果会作为用户消息返回对话。',
      inputSchema: z.object({
        selected_voice_id: z.number().int().optional().describe('项目当前在用的音色（合成版本 voice_id）：卡片里标“使用中”、不进推荐。不是当前音色就不要传'),
        selected_voice_type: voiceTypeSchema.optional(),
        ...(range
          ? {
              selected_speed: z.number().min(range.min).max(range.max).optional().describe(
                `预选的语速倍数（${range.min}~${range.max}，1 = 原速）；不传时用项目当前的语速`
              )
            }
          : {}),
        ...(volumeOn
          ? {
              selected_volume: z.number().min(0).max(1).optional().describe(
                '预选的口播音量（0~1，1 = 原音量）；不传时用项目当前的音量'
              )
            }
          : {}),
        recommended: z.array(z.object({
          voice_id: z.number().int().describe('推荐音色的合成版本 voice_id（list_voices 里 engines[].voice_id）'),
          voice_type: voiceTypeSchema.optional().describe('0 公共（默认）/ 1 克隆'),
          reason: z.string().min(1).max(30).optional().describe('一句话推荐理由，显示在卡片推荐行里，如「沉稳，适合财经解说」')
        })).max(3).optional().describe(
          '卡片上直接展示的推荐音色（最多 3 个，按顺序）。传了就显示这几个，不足 3 个用列表补齐；不传时按分类偏好取列表前几个'
        ),
        categories: z.array(z.string().min(1)).max(20).optional().describe(
          '用户偏好的公共音色分类（如 知识、情感、男性），卡片默认只显示这些分类，用户仍可切回“全部”。不传或传空数组时显示全量列表'
        )
      }),
      annotations: { readOnlyHint: true },
      _meta: { ui: { resourceUri: uri, visibility: ['model'] } }
    },
    async ({ recommended }) => {
      const id = requestId()
      remember(id)
      issued.add(id)
      bounded(issued)
      latestId = id
      // 推荐的音色按最新列表核对：对不上的告诉模型，免得回复里提到卡片上没有的音色
      const shown: string[] = [], missing: number[] = []
      const types = [...new Set((recommended ?? []).map((item) => item.voice_type ?? 0))]
      // 每种音色只拉一次最新列表（也顺便给卡片的第一次加载预热）
      const offline = new Set<0 | 1>()
      await Promise.all(types.map((type) => listVoices(type).catch(() => { offline.add(type) })))
      for (const item of recommended ?? []) {
        // 列表拉不下来时不核对，交给卡片自己匹配
        if (offline.has(item.voice_type ?? 0)) continue
        try {
          const { voice, engine } = await resolveSelection(item.voice_id, item.voice_type ?? 0)
          shown.push(voice.name + (engine.model_name ? `（${engine.model_name}）` : ''))
        } catch {
          missing.push(item.voice_id)
        }
      }
      let current: VoiceRef | undefined
      try { current = await currentVoice() } catch { /* 读不到当前音色不影响出卡片 */ }
      const text = ['口播选择卡已打开，请在卡片里试听并确认。',
        shown.length ? `卡片推荐：${shown.join('、')}。` : '',
        missing.length ? `voice_id ${missing.join('、')} 不在音色列表里，没放进推荐。` : ''].join('')
      return {
        content: [{ type: 'text' as const, text }],
        // current 让卡片一打开就知道项目当前音色和语速（inline 确认沿用当前语速），不用等 status 回包
        structuredContent: { ready: true, request_id: id, ...(current ? { current } : {}) }
      }
    }
  )

  server.registerTool(
    'voice_picker_list',
    {
      description: '列出可用口播音色（仅卡片内部调用）',
      inputSchema: z.object({ voice_type: voiceTypeSchema }),
      annotations: { readOnlyHint: true },
      _meta: { ui: { visibility: ['app'] } }
    },
    async ({ voice_type }) => ({
      content: [],
      structuredContent: { voices: await listVoices(voice_type) }
    })
  )

  if (options.previewVoice) {
    const previewVoice = options.previewVoice
    server.registerTool(
      'voice_picker_preview',
      {
        description: '生成或取得口播试听地址（仅卡片内部调用）',
        inputSchema: z.object({
          voice_id: z.number().int(),
          voice_type: voiceTypeSchema,
          ...(range ? { speed: speedSchema } : {})
        }),
        annotations: { readOnlyHint: true },
        _meta: { ui: { visibility: ['app'] } }
      },
      async ({ voice_id, voice_type, speed: rawSpeed }) => {
        const speed = speedArg(rawSpeed as number | undefined)
        const key = `${voice_type}:${voice_id}:${speed ?? 1}`
        let pendingUrl = previews.get(key)
        if (!pendingUrl) {
          pendingUrl = resolveSelection(voice_id, voice_type)
            .then((selection) => {
              // 现成样音是原速的：没开试听合成时按语速用浏览器变速近似
              if (selection.engine.preview_url && (speed === undefined || !previewVoice)) {
                return selection.engine.preview_url
              }
              return previewVoice(speed === undefined ? selection : { ...selection, speed })
            })
            .then((url) => {
              if (!url) throw new Error('试听音频暂不可用')
              return url
            })
          // 同一音色版本、同一语速的试听只合成一次；失败不缓存，下次点击重试
          pendingUrl.catch(() => previews.delete(key))
          previews.set(key, pendingUrl)
        }
        return { content: [], structuredContent: { url: await pendingUrl } }
      }
    )
  }

  server.registerTool(
    'voice_picker_status',
    {
      description: '查询这张口播卡是否仍可操作，以及项目当前的口播音色（仅卡片内部调用）',
      inputSchema: z.object({ request_id: z.string().min(1) }),
      annotations: { readOnlyHint: true },
      _meta: { ui: { visibility: ['app'] } }
    },
    async ({ request_id }) => {
      const current = await currentVoice()
      const mine = confirmed.get(request_id)
      // confirmed：本卡确认的就是当前音色；replaced：之后又换过，或已打开更新的卡片；expired：本进程不认识这张卡（如重启后）
      const state = mine
        ? (current && !sameVoice(current, mine) ? 'replaced' : 'confirmed')
        : request_id === latestId && pending.has(request_id)
          ? 'active'
          : issued.has(request_id) ? 'replaced' : 'expired'
      return {
        content: [],
        structuredContent: { state, ...(current ? { current: await describe(current) } : {}) }
      }
    }
  )

  if (options.favorite) {
    const favorite = options.favorite
    server.registerTool(
      'voice_picker_favorite',
      {
        description: '读取或更新音色收藏（仅卡片内部调用）',
        inputSchema: z.object({
          voice_id: z.number().int(),
          voice_type: voiceTypeSchema,
          favorite: z.boolean().optional()
        }),
        annotations: { readOnlyHint: false },
        _meta: { ui: { visibility: ['app'] } }
      },
      async ({ voice_id, voice_type, favorite: value }) => {
        const selection = await resolveSelection(voice_id, voice_type)
        if (value === undefined) {
          return { content: [], structuredContent: { favorite: Boolean(await favorite.get(selection)) } }
        }
        await favorite.set(selection, value)
        return { content: [], structuredContent: { favorite: value } }
      }
    )
  }

  server.registerTool(
    'voice_picker_confirm',
    {
      description: '确认口播音色并写回项目（仅卡片内部调用）',
      inputSchema: z.object({
        request_id: z.string().min(1),
        voice_id: z.number().int(),
        voice_type: voiceTypeSchema,
        ...(range ? { speed: speedSchema } : {}),
        ...(volumeOn ? { volume: z.number().optional() } : {})
      }),
      _meta: { ui: { visibility: ['app'] } }
    },
    async ({ request_id, voice_id, voice_type, speed: rawSpeed, volume: rawVolume }) => {
      if (issued.has(request_id) && request_id !== latestId) {
        throw new Error('已打开新的口播卡，请在最新的卡片里确认')
      }
      if (!pending.delete(request_id)) {
        throw new Error('这张口播卡已失效，请让 agent 重新发起')
      }
      try {
        const speed = speedArg(rawSpeed as number | undefined)
        const volume = volumeArg(rawVolume as number | undefined)
        const found = await resolveSelection(voice_id, voice_type)
        const selection: VoiceSelection = {
          ...found,
          ...(speed !== undefined ? { speed } : {}),
          ...(volume !== undefined ? { volume } : {})
        }
        const summary = await options.onConfirm(selection)
        const ref: VoiceRef = {
          voice_id: selection.engine.voice_id,
          voice_type: selection.voice.voice_type,
          ...(speed !== undefined ? { speed } : {}),
          ...(volume !== undefined ? { volume } : {})
        }
        confirmed.set(request_id, ref)
        bounded(confirmed)
        lastConfirmed = ref
        return {
          content: [{ type: 'text' as const, text: summary }],
          structuredContent: {
            ok: true,
            summary,
            request_id,
            voice_id: selection.engine.voice_id,
            voice_type: selection.voice.voice_type,
            ...(speed !== undefined ? { speed } : {}),
            ...(volume !== undefined ? { volume } : {})
          }
        }
      } catch (error) {
        remember(request_id)
        throw error
      }
    }
  )
}
