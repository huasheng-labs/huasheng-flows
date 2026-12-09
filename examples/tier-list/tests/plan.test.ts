import { expect, test } from 'bun:test'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { projectDir as dir } from '../src/lib/files.ts'
import { buildMt } from '../src/lib/mt.ts'
import { DEFAULT_TIERS, lint } from '../src/lib/plan.ts'
import { boardData, checkImages, usesTextCard } from '../src/lib/project.ts'
import { buildTimeline } from '../src/lib/timing.ts'

// 项目目录由 tests/setup.ts 指到临时目录
if (!dir.includes('hd-project-')) throw new Error('测试要用 tests/setup.ts 预载（bun test 会读 bunfig.toml）')

writeFileSync(join(dir, 'script.md'), '# 水果\n\n## 口播稿\n西瓜，我给夯。\n')
const plan = {
  title: '水果',
  voice: { voice_id: 100001, voice_type: 0 as const },
  tiers: DEFAULT_TIERS,
  items: [{ id: 'xigua', name: '西瓜', tier: '夯', query: '西瓜 免抠素材 png' }],
  shots: [{ id: 's01', text: '西瓜，我给夯。', events: [{ do: 'show' as const, item: 'xigua', at: '西瓜' }, { do: 'place' as const, item: 'xigua' }] }],
}
const audio = { s01: { sha: 'x', url: 'https://boss.hdslb.com/a.wav', ms: 1500, cues: [[0, 1400, '西瓜，我给夯。']] as [number, number, string][] } }

test('lint：shots 与口播稿逐字一致；只有用户要文字卡片时可以不写 query', () => {
  expect(lint(plan).errors).toEqual([])
  const noQuery = { ...plan, items: [{ id: 'xigua', name: '西瓜', tier: '夯' }] }
  expect(lint(noQuery).errors.join()).toContain('query')
  expect(lint({ ...plan, items: [{ id: 'xigua', name: '西瓜', tier: '夯', card: 'text' as const }] }).errors).toEqual([])
})

test('时间轴照作者：片头 6 帧、镜后 6 帧气口、片尾 45 帧；亮相在 at 词前 0.08s，落位前 0.25s 起飞、0.55s 落地', () => {
  const tl = buildTimeline(plan, audio, 'k')
  expect(tl.shots[0]!.start).toBe(0.2)
  expect(tl.total_frames).toBe(6 + Math.ceil(1.5 * 30) + 6 + 45)
  const it = tl.items[0]!
  expect(it.show).toBe(0.2)
  // 「夯」是第 6 个字（含标点按字重插值）
  expect(it.land! - it.fly!).toBeCloseTo(0.55, 3)
  expect(tl.shots[0]!.subs.map((s) => s.t)).toEqual(['西瓜 我给夯'])
})

test('文字卡片只在拿不到图时退回：没搜过照常要求 hd_items，搜过没有图才用卡片', () => {
  expect(() => checkImages(plan, {})).toThrow('hd_items')
  const empty = { xigua: { query: 'q', cands: [], pick: 0 } }
  expect(usesTextCard(plan.items[0]!, empty)).toBe(true)
  checkImages(plan, empty)
  const tl = buildTimeline(plan, audio, 'k')
  const D = boardData(plan, tl, empty)
  expect(D.items[0]!.cut).toBe('none')
  expect(D.items[0]!.src.startsWith('data:image/svg+xml;base64,')).toBe(true)
  const found = { xigua: { query: 'q', cands: [{ url: 'https://i0.hdslb.com/x.png', src: 'https://i0.hdslb.com/x.png', mode: 'alpha' as const }], pick: 0 } }
  expect(usesTextCard(plan.items[0]!, found)).toBe(false)
  expect(boardData(plan, tl, found).items[0]!.src).toBe('https://i0.hdslb.com/x.png')
})

test('成片 MTProject：录好的 webm 从页面加载好的那一刻截取；口播、音效各占音轨', () => {
  const tl = buildTimeline(plan, audio, 'k')
  const chunks = [{ id: 'P01', dur: tl.total, sha: 'abc' }]
  const render = { current: { key: 'k', chunks: [{ id: 'P01', t0: 0, dur: tl.total, sha: 'abc', text: '' }] }, done: { abc: { video: 'https://boss.hdslb.com/r.webm', boot: 1.2, at: '' } }, failed: {} }
  const { timeline } = buildMt('水果', { ...plan, bgm: null }, tl, chunks, render, undefined)
  const main = timeline.timelines![0]!.nodes![0]! as { src: string; start: number; end: number }
  expect(main.src).toBe('https://boss.hdslb.com/r.webm')
  expect(main.start).toBe(1.2)
  expect(main.end).toBeCloseTo(1.2 + tl.total, 3)
  expect(timeline.timelines!.map((t) => t.name)).toEqual(['main', 'voice', 'sfx-1', 'sfx-2'])
})
