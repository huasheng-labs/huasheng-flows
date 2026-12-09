/**
 * 用户的栏目设定：主播署名、各板块的封面标题、主题色。默认都没有（不署名、默认标题、橙色）。
 * - 每期确认时存进项目（doc），同时尽量存到用户目录，下一期自动沿用（「复刻」上一期的设定）
 * - 用户目录来自 Runtime 的 FLOW_USER_DIR（新版才有）；没有就只存在项目里
 */

import type { Section } from './sections.ts'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'

export interface Host {
  /** 名字或账号名，口播里说「我是 xx」，片头片尾显示。 */
  name: string
  /** 用户自己的开场白；没有就用默认句式。 */
  opening?: string
  /** 用户自己的结束语。 */
  closing?: string
}

export const HostSchema = z.object({
  name: z.string().trim().min(1).max(20).describe('主播名字或账号名，最多 20 字'),
  opening: z.string().trim().max(60).optional().describe('用户自己定的开场白，原样记下'),
  closing: z.string().trim().max(60).optional().describe('用户自己定的结束语，原样记下'),
})

/** 推荐的主题色：第一个是默认。 */
export const ACCENTS = [
  { name: '橙', value: '#ff5a36' },
  { name: '蓝', value: '#3b82f6' },
  { name: '青', value: '#14b8a6' },
  { name: '紫', value: '#8b5cf6' },
  { name: '红', value: '#ef4444' },
  { name: '金', value: '#eab308' },
] as const
export const DEFAULT_ACCENT = ACCENTS[0].value
export const AccentSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/).describe('主题色 #RRGGBB')

export interface Prefs {
  host?: Host
  /** 各板块用过的封面标题 */
  columns?: Partial<Record<Section, string>>
  accent?: string
}

const userFile = (): string | undefined => {
  const dir = process.env.FLOW_USER_DIR
  return dir ? join(dir, 'news-brief', 'prefs.json') : undefined
}

export const userDirAvailable = () => !!userFile()

export function loadPrefs(): Prefs {
  const file = userFile()
  if (!file) return {}
  try {
    return JSON.parse(readFileSync(file, 'utf-8')) as Prefs
  } catch {
    return {}
  }
}

/** 合并写入用户目录；返回是否存成了。host 传 null 是清掉署名。 */
export function savePrefs(patch: { host?: Host | null; columns?: Prefs['columns']; accent?: string }): boolean {
  const file = userFile()
  if (!file) return false
  const cur = loadPrefs()
  const next: Prefs = { ...cur, ...(patch.accent ? { accent: patch.accent } : {}), columns: { ...cur.columns, ...patch.columns } }
  if (patch.host === null) delete next.host
  else if (patch.host) next.host = patch.host
  mkdirSync(join(file, '..'), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(next, null, 2))
  renameSync(tmp, file)
  return true
}

export const loadUserHost = () => loadPrefs().host
export const saveUserHost = (host: Host | null) => savePrefs({ host })
