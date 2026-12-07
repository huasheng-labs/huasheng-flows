export interface VoiceEngine {
  /** 传给 TTS 的模型音色 id。 */
  voice_id: number
  /** 合成版本名，例如“精准自然版”。 */
  model_name?: string
  /** 现成的样音地址。提供时卡片直接播放，不再调用 previewVoice 现合成。 */
  preview_url?: string
}

export interface Voice {
  name: string
  /** 音色封面。data URI 可直接使用；远程地址需在 resourceDomains 中声明来源。 */
  cover?: string
  /** 0=公共音色，1=克隆音色。 */
  voice_type: 0 | 1
  caption?: string
  tags?: string[]
  /** 公共音色所属分类（如“知识”“情感”），用于卡片按偏好筛选；克隆音色没有分类。 */
  category?: string
  engines: VoiceEngine[]
}

export interface VoiceSelection {
  voice: Voice
  engine: VoiceEngine
  /** 语速倍数，1 = 原速。只在开启 speed 时由卡片传入；没开或原速时为 undefined。 */
  speed?: number
  /** 口播音量增益，0~1，1 = 原音量。默认开启；没开或原音量时为 undefined。 */
  volume?: number
}

export interface VoiceRef {
  voice_id: number
  voice_type: 0 | 1
  /** 语速倍数，不写 = 原速。 */
  speed?: number
  /** 口播音量增益，0~1，不写 = 原音量。 */
  volume?: number
}

export interface SpeedRange {
  /** 最慢，例如 0.8。 */
  min: number
  /** 最快，例如 1.8。 */
  max: number
  /** 滑杆步长，默认 0.1。 */
  step?: number
}

/** 音色收藏读写。不传时卡片不显示收藏按钮。 */
export interface FavoriteAdapter {
  get: (selection: VoiceSelection) => Promise<boolean> | boolean
  set: (selection: VoiceSelection, favorite: boolean) => Promise<void> | void
}

export interface VoicePickerOptions {
  listPublicVoices: () => Promise<Voice[]> | Voice[]
  listClonedVoices: () => Promise<Voice[]> | Voice[]
  /** 返回当前音色对应的试听音频地址。不传则隐藏试听按钮。开了 speed 时 selection.speed 是卡片上选的语速，按它合成。 */
  previewVoice?: (selection: VoiceSelection) => Promise<string> | string
  /**
   * 显示语速滑杆，取值范围按 TTS 支持的来（例如官方 tts 是 0.8~1.8）。不传则不显示语速，确认结果里也没有 speed。
   * 开启即表示调用方会按新语速重新合成，并处理由此变化的音频时长、字幕和分镜对齐。
   */
  speed?: SpeedRange
  /**
   * 显示口播音量滑杆（0~1，显示百分比）。默认开启；调用方需要在保存时落库，并在渲染时把值应用到口播音频节点。
   * 渲染链路不应用音量时传 false 关闭，避免出现调了不生效的控件。
   */
  volume?: boolean
  /** 音色收藏；提供后完整面板底部出现收藏按钮。 */
  favorite?: FavoriteAdapter
  /** 确认后写回项目，返回会发送到对话中的简短摘要。 */
  onConfirm: (selection: VoiceSelection) => Promise<string> | string
  /**
   * 读取项目里当前保存的口播音色。用于让旧卡片显示“已更换为 X”。
   * 不传时只能识别本进程内由卡片确认的结果；用文本工具改过音色或进程重启后，旧卡片不知道当前是谁。
   */
  getCurrentVoice?: () => Promise<VoiceRef | null | undefined> | VoiceRef | null | undefined
  /** 远程音色封面等静态资源的 CSP 来源，例如 https://i0.hdslb.com。 */
  resourceDomains?: string[]
  resourceUri?: string
}
