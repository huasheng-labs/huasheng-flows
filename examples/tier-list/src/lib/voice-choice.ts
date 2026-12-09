/**
 * 音色选择卡写回/读取 plan.json 的 voice：只存 voice_id、voice_type 和展示用的 name，
 * 合成时用 voice_id + voice_type 调 tts，不按名字匹配（模型给的名字常对不上）。
 * 只改 voice 一个字段，plan.json 里其余字段（包括不认识的）原样保留。
 */
import { listVoices } from 'huasheng-flow-sdk'
import { FILES, readJson, writeJson } from './files.ts'

export interface PlanVoice {
  voice_id: number
  voice_type: 0 | 1
  name?: string
}

export function currentVoice(): PlanVoice | null {
  const v = readJson<{ voice?: PlanVoice }>(FILES.plan)?.voice
  return v && Number.isInteger(v.voice_id) && (v.voice_type === 0 || v.voice_type === 1) ? v : null
}

/** 把用户确认的音色写进 plan.json。 */
export function saveVoiceChoice(v: PlanVoice): void {
  const raw = readJson<Record<string, unknown>>(FILES.plan)
  if (!raw) throw new Error('还没有 plan.json：先写分镜方案，再选音色')
  writeJson(FILES.plan, { ...raw, voice: { voice_id: v.voice_id, voice_type: v.voice_type, ...(v.name ? { name: v.name } : {}) } })
}

/** 用户在这个项目里用选择卡确认过音色的记录（配音前必须有一次确认，见平台接入指南）。 */
export function voiceConfirmed(): boolean {
  return !!readJson<{ voice_id?: number }>(FILES.voiceChoice)?.voice_id
}

/** 卡片确认：写进 plan.json，并记下本项目已确认过音色。 */
export function confirmVoice(v: PlanVoice): void {
  saveVoiceChoice(v)
  writeJson(FILES.voiceChoice, { ...v, at: new Date().toISOString() })
}

/**
 * 当前音色的名字：plan.voice 只有 id（建项目时平台只给 id），按 engine voice_id 去官方列表里对出名字，按音色缓存。
 * 只用于告诉用户「你现在用的是 X」，合成配音一律用 voice_id + voice_type，不按名字匹配。
 */
export async function currentVoiceName(list: typeof listVoices = listVoices, cacheFile = FILES.voiceName): Promise<string | undefined> {
  const v = currentVoice()
  if (!v) return undefined
  const key = `${v.voice_type}:${v.voice_id}`
  const cache = readJson<Record<string, string>>(cacheFile) ?? {}
  if (cache[key]) return cache[key]
  try {
    const { voices } = await list({ voice_type: v.voice_type })
    const hit = voices.find((x) => x.engines.some((e) => e.voice_id === v.voice_id))
    if (hit) {
      writeJson(cacheFile, { ...cache, [key]: hit.name })
      return hit.name
    }
  } catch {}
  return v.name
}
