/** 项目目录里的文件：plan.json、script.md 由模型写；其余由工具生成。所有进程只靠这些文件交换状态。 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd()

export const FILES = {
  script: 'script.md',
  plan: 'plan.json',
  research: 'exec/research.md',
  researchDb: 'exec/research.json',
  tts: 'gen/tts.json',
  asr: 'gen/asr.json',
  align: 'gen/align.json',
  asrTxt: 'exec/asr.txt',
  timeline: 'gen/timeline.json',
  images: 'gen/images.json',
  render: 'gen/render.json',
  meta: 'gen/meta.json',
  pick: 'gen/pick-card.json',
  cover: 'gen/cover.json',
  fonts: 'gen/fonts.json',
  voiceChoice: 'gen/voice-choice.json',
  voiceName: 'gen/voice-name.json',
  coverPng: 'gen/cover.png',
  qa: 'exec/qa',
  html: 'exec/html',
} as const

export const abs = (rel: string) => join(projectDir, rel)
export const exists = (rel: string) => existsSync(abs(rel))

export function readText(rel: string): string | undefined {
  try {
    return readFileSync(abs(rel), 'utf-8')
  } catch {
    return undefined
  }
}

/** 文件不存在返回 undefined；存在但不是合法 JSON 就报错，不能当成空数据再写回去。 */
export function readJson<T>(rel: string): T | undefined {
  const t = readText(rel)
  if (t === undefined) return undefined
  try {
    return JSON.parse(t) as T
  } catch (e) {
    throw new Error(`${rel} 不是合法 JSON：${(e as Error).message}`)
  }
}

/** 先写临时文件再改名：另一个进程读到的要么是旧版要么是新版。 */
export function writeFile(rel: string, data: string | Uint8Array): void {
  const p = abs(rel)
  mkdirSync(dirname(p), { recursive: true })
  const tmp = `${p}.${process.pid}.tmp`
  writeFileSync(tmp, data)
  renameSync(tmp, p)
}

export const writeJson = (rel: string, v: unknown) => writeFile(rel, JSON.stringify(v, null, 2))
