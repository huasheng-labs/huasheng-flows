/**
 * 画幅和配图在选图卡上一起确认（不在开工前单独提问）：
 * - 卡片底部有横屏 / 竖屏切换，缺省是出卡片时 plan 里的画幅，提交时一起带上。
 * - 换了画幅只改 plan.json 的 canvas，其余字段（包括模型加的不认识的字段）原样保留；没换就不写文件。
 * - 换画幅不让配音失效（配音缓存按文字和音色，和画幅无关）。
 */
import { expect, test } from 'bun:test'
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FILES, projectDir as dir } from '../src/lib/files.ts'
import { applyCanvas } from '../src/lib/pick-card.ts'
import { DEFAULT_TIERS } from '../src/lib/plan.ts'
import { shotSha } from '../src/lib/project.ts'
import { buildTimeline } from '../src/lib/timing.ts'

if (!dir.includes('hd-project-')) throw new Error('测试要用 tests/setup.ts 预载（bun test 会读 bunfig.toml）')

const file = join(dir, FILES.plan)
const write = (v: unknown) => {
  mkdirSync(dir, { recursive: true })
  writeFileSync(file, JSON.stringify(v))
}

test('换画幅只改 canvas，不认识的字段原样保留；没换不写文件', () => {
  write({ title: 't', shots: [], items: [], tiers: [], my_note: { keep: true } })
  expect(applyCanvas('landscape')).toBe(false)
  const before = statSync(file).mtimeMs
  expect(applyCanvas(undefined)).toBe(false)
  expect(statSync(file).mtimeMs).toBe(before)
  expect(applyCanvas('portrait')).toBe(true)
  const p = JSON.parse(readFileSync(file, 'utf-8'))
  expect(p.canvas).toBe('portrait')
  expect(p.my_note).toEqual({ keep: true })
  expect(applyCanvas('portrait')).toBe(false)
  expect(applyCanvas('landscape')).toBe(true)
  expect(JSON.parse(readFileSync(file, 'utf-8')).canvas).toBe('landscape')
})

test('卡片上换画幅后配音缓存仍然有效（不用重新配音），时间轴按新画幅重算', () => {
  const shot = { id: 's01', text: '西瓜，我给夯。' }
  const voice = { voice_id: 1, voice_type: 0 as const }
  const base = { title: 't', voice, bgm: null, tiers: DEFAULT_TIERS, items: [], shots: [shot] }
  const audio = { s01: { sha: shotSha(shot, voice), url: 'https://boss.hdslb.com/a.wav', ms: 1500, cues: [[0, 1400, '西瓜，我给夯。']] as Array<[number, number, string]> } }
  const land = buildTimeline({ ...base, canvas: 'landscape' }, audio, 'k')
  const port = buildTimeline({ ...base, canvas: 'portrait' }, audio, 'k')
  expect(shotSha(shot, voice)).toBe(audio.s01.sha)
  expect([land.canvas, port.canvas]).toEqual(['landscape', 'portrait'])
  expect(port.total).toBe(land.total)
})

test('卡片底部有横屏 / 竖屏切换，提交时带上 canvas；替用户发的消息写明画幅', () => {
  const ts = readFileSync(join(import.meta.dir, '../src/lib/pick-card.ts'), 'utf-8')
  const js = readFileSync(join(import.meta.dir, '../src/web/pick-card.js'), 'utf-8')
  expect(ts).toContain('data-canvas="landscape"')
  expect(ts).toContain('data-canvas="portrait"')
  expect(js).toContain('canvas: canvas')
  expect(js).toMatch(/画幅' \+ size/)
})
