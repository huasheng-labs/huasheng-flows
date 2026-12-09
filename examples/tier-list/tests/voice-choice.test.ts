/**
 * 标准音色选择卡（@huasheng-labs/voice-picker 2.5）：
 * - 用户在卡片确认后只改 plan.json 的 voice，其余字段（包括不认识的）原样保留。
 * - 合成用 voice_id + voice_type；换音色让配音缓存失效（缓存键含 voice_id），但没有名字匹配。
 * - 提示词：配音前调 show_voice_picker，不再让模型自己挑音色，tools 里不再有 list_voices。
 */
import { expect, test } from 'bun:test'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FILES, projectDir as dir } from '../src/lib/files.ts'
import { DEFAULT_TIERS } from '../src/lib/plan.ts'
import { shotSha } from '../src/lib/project.ts'
import { confirmVoice, currentVoice, currentVoiceName, saveVoiceChoice, voiceConfirmed } from '../src/lib/voice-choice.ts'

if (!dir.includes('hd-project-')) throw new Error('测试要用 tests/setup.ts 预载（bun test 会读 bunfig.toml）')

const write = (v: unknown) => {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, FILES.plan), JSON.stringify(v))
}

test('卡片确认只改 voice：保留 plan 其余字段和不认识的字段', () => {
  write({ title: 't', shots: [], items: [], tiers: DEFAULT_TIERS, my_note: { keep: 1 }, voice: { voice_id: 1, voice_type: 0, name: '旧' } })
  expect(currentVoice()).toEqual({ voice_id: 1, voice_type: 0, name: '旧' })
  saveVoiceChoice({ voice_id: 200001, voice_type: 1, name: '我的克隆' })
  const p = JSON.parse(readFileSync(join(dir, FILES.plan), 'utf-8'))
  expect(p.voice).toEqual({ voice_id: 200001, voice_type: 1, name: '我的克隆' })
  expect(p.my_note).toEqual({ keep: 1 })
  expect(currentVoice()).toEqual({ voice_id: 200001, voice_type: 1, name: '我的克隆' })
})

test('没有 plan.json 时保存音色报错；坏数据读成 null', () => {
  writeFileSync(join(dir, FILES.plan), '')
  expect(() => saveVoiceChoice({ voice_id: 1, voice_type: 0 })).toThrow('plan.json')
  write({ voice: { voice_id: 'x', voice_type: 0 } })
  expect(currentVoice()).toBeNull()
  write({ voice: { voice_id: 2, voice_type: 3 } })
  expect(currentVoice()).toBeNull()
})

test('换音色后配音缓存失效（缓存键含 voice_id），不用按名字匹配', () => {
  const shot = { id: 's01', text: '西瓜，我给夯。' }
  expect(shotSha(shot, { voice_id: 1, voice_type: 0 })).not.toBe(shotSha(shot, { voice_id: 2, voice_type: 0 }))
  // 名字不进缓存键：同名不同 id 也视为换了音色
  expect(shotSha(shot, { voice_id: 1, voice_type: 0, name: 'A' } as never)).toBe(shotSha(shot, { voice_id: 1, voice_type: 0, name: 'B' } as never))
})

test('提示词：配音前调 show_voice_picker，不再让模型自己挑音色', () => {
  const md = readFileSync(join(import.meta.dir, '../agents/main.md'), 'utf-8')
  const tools = md.match(/^tools: (.*)$/m)![1]!
  expect(tools).toContain('show_voice_picker')
  expect(tools).not.toContain('list_voices')
  // 不再为选音色单独打断：有音色就直接用，想换再说；只有没有音色时才开卡
  expect(md).toContain('不要为选音色单独打断用户')
  expect(md).toContain('想换跟我说')
  expect(md).not.toMatch(/音色先用了/)
  expect(md).not.toMatch(/用 `list_voices` 选一个/)
})

test('选择卡确认过才算配音前交代过：确认时记 gen/voice-choice.json，手动写 plan.voice 不算', () => {
  rmSync(join(dir, FILES.voiceChoice), { force: true })
  write({ voice: { voice_id: 1, voice_type: 0 } })
  expect(voiceConfirmed()).toBe(false)
  confirmVoice({ voice_id: 2, voice_type: 0, name: '花知深' })
  expect(voiceConfirmed()).toBe(true)
  expect(JSON.parse(readFileSync(join(dir, FILES.voiceChoice), 'utf-8')).voice_id).toBe(2)
  expect(currentVoice()).toEqual({ voice_id: 2, voice_type: 0, name: '花知深' })
  rmSync(join(dir, FILES.voiceChoice), { force: true })
})

test('当前音色的名字：按 engine voice_id 对出名字并缓存；查不到就退回 plan 里记的 name', async () => {
  write({ voice: { voice_id: 100001, voice_type: 0, name: '公共音色' } })
  rmSync(join(dir, FILES.voiceName), { force: true })
  let calls = 0
  const list = (async () => { calls++; return { voices: [{ name: '清朗青年', voice_type: 0, engines: [{ voice_id: 100001 }, { voice_id: 1 }] }] } }) as never
  expect(await currentVoiceName(list)).toBe('清朗青年')
  expect(await currentVoiceName(list)).toBe('清朗青年')
  expect(calls).toBe(1)
  rmSync(join(dir, FILES.voiceName), { force: true })
  const bad = (async () => { throw new Error('network') }) as never
  expect(await currentVoiceName(bad)).toBe('公共音色')
  // 提示词：按 voice-picker 2.5 的卡片写法描述（当前音色排第一并选中，后面是推荐）
  const md = readFileSync(join(import.meta.dir, '../agents/main.md'), 'utf-8')
  expect(md).toContain('更多音色')
  expect(md).toContain('当前音色排第一并选中')
})
