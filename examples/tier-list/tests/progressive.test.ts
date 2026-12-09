/**
 * 渐进出片与字幕：
 * - 分镜一定（plan 校验通过）就交骨架：画面轨每镜一个 pending 占位，网页立刻进编辑页。
 * - 配好音：口播轨是真实配音，画面分段全是 pending；录好的段换成画面，失败的标 failed，其余仍 pending。
 * - 画面轨上不能出现不带 pending 的空占位（全是空占位时网页会退回对话页）。
 * - 字幕录在画面里：任何阶段都不写 timeline.subtitles；左侧文稿 scripts 每句都落在对应分镜的时间里。
 */
import { beforeEach, expect, test } from 'bun:test'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { MTNode } from 'huasheng-flow-sdk'
import { FILES, projectDir as dir } from '../src/lib/files.ts'
import { buildMt, estimateSeconds } from '../src/lib/mt.ts'
import { DEFAULT_TIERS } from '../src/lib/plan.ts'
import { shotSha } from '../src/lib/project.ts'
import { snapshot } from '../src/lib/snapshot.ts'
import { buildTimeline } from '../src/lib/timing.ts'

if (!dir.includes('hd-project-')) throw new Error('测试要用 tests/setup.ts 预载（bun test 会读 bunfig.toml）')

const voice = { voice_id: 100001, voice_type: 0 as const }
const plan = {
  title: '水果',
  voice,
  bgm: null,
  tiers: DEFAULT_TIERS,
  items: [
    { id: 'xigua', name: '西瓜', tier: '夯', query: '西瓜 png' },
    { id: 'liulian', name: '榴莲', tier: '拉完了', query: '榴莲 png' },
  ],
  shots: [
    { id: 's01', text: '西瓜，我给夯。', events: [{ do: 'show' as const, item: 'xigua', at: '西瓜' }, { do: 'place' as const, item: 'xigua' }] },
    { id: 's02', text: '榴莲，拉完了。', events: [{ do: 'show' as const, item: 'liulian', at: '榴莲' }, { do: 'place' as const, item: 'liulian' }] },
  ],
}
const write = (rel: string, v: unknown) => writeFileSync(join(dir, rel), typeof v === 'string' ? v : JSON.stringify(v))
const far = Math.floor(Date.now() / 1000) + 86400

beforeEach(() => {
  mkdirSync(join(dir, 'gen'), { recursive: true })
  for (const f of [FILES.tts, FILES.align, FILES.render, FILES.images, FILES.cover]) rmSync(join(dir, f), { force: true })
  write('script.md', '# 水果\n\n## 口播稿\n西瓜，我给夯。榴莲，拉完了。\n')
  write(FILES.plan, plan)
})

const videoLane = (s: NonNullable<ReturnType<typeof snapshot>>) => s.timeline.timelines!.find((t) => t.name === 'main')!.nodes! as Array<MTNode & { userData?: Record<string, unknown> }>
const noBarePlaceholder = (nodes: Array<MTNode & { userData?: Record<string, unknown> }>) =>
  expect(nodes.filter((n) => n.type === 'placeholder' && n.userData?.pending !== true && n.userData?.failed !== true)).toEqual([])

test('还没有 plan.json：不出快照（网页只显示对话）', () => {
  rmSync(join(dir, FILES.plan), { force: true })
  expect(snapshot()).toBeNull()
})

test('分镜定了、还没配音：每镜一个生成中的占位，时长按字数估，左侧文稿每镜一句，没有字幕轨', () => {
  const s = snapshot()!
  const nodes = videoLane(s)
  expect(nodes.map((n) => [n.type, n.name, n.userData])).toEqual([
    ['placeholder', 'shot-s01', { pending: true }],
    ['placeholder', 'shot-s02', { pending: true }],
  ])
  expect((nodes[0] as { duration: number }).duration).toBe(estimateSeconds('西瓜，我给夯。'))
  expect(s.timeline.composition.duration).toBeCloseTo(estimateSeconds('西瓜，我给夯。') + estimateSeconds('榴莲，拉完了。'), 3)
  expect(s.timeline.subtitles).toBeUndefined()
  expect(s.presentation!.scripts!.cues.map((c) => c.text)).toEqual(['西瓜，我给夯。', '榴莲，拉完了。'])
  expect(s.presentation!.chapter!.chapters).toEqual([estimateSeconds('西瓜，我给夯。')])
})

test('plan 改到一半校验不过：沿用上一版骨架，不退回对话页、不报错', () => {
  const good = snapshot()!
  write(FILES.plan, { ...plan, shots: [{ id: 's01', text: '对不上口播稿的字' }] })
  const s = snapshot()!
  expect(videoLane(s).map((n) => n.name)).toEqual(videoLane(good).map((n) => n.name))
})

test('配好音、还没出片：口播轨是真实配音，画面分段全是生成中，文稿按真实时间', () => {
  const cues = (t: string, ms: number) => [[0, ms - 100, t]] as Array<[number, number, string]>
  write(FILES.tts, {
    s01: { sha: shotSha(plan.shots[0]!, voice), url: 'https://jssz-boss.hdslb.com/v1.wav', ms: 1500, cues: cues('西瓜，我给夯。', 1500), uploaded: true, expires_at: far },
    s02: { sha: shotSha(plan.shots[1]!, voice), url: 'https://jssz-boss.hdslb.com/v2.wav', ms: 1600, cues: cues('榴莲，拉完了。', 1600), uploaded: true, expires_at: far },
  })
  const s = snapshot()!
  const nodes = videoLane(s)
  expect(nodes.length).toBeGreaterThan(0)
  expect(nodes.every((n) => n.type === 'placeholder' && n.userData?.pending === true)).toBe(true)
  const voices = s.timeline.timelines!.find((t) => t.name === 'voice')!.nodes!.filter((n) => n.type === 'audio') as Array<{ src: string }>
  expect(voices.map((v) => v.src)).toEqual(['https://jssz-boss.hdslb.com/v1.wav', 'https://jssz-boss.hdslb.com/v2.wav'])
  expect(s.timeline.subtitles).toBeUndefined()
  // 每句文稿落在所属分镜的时间窗里
  const tl = buildTimeline(plan, JSON.parse(JSON.stringify({ s01: { sha: 'a', url: 'x', ms: 1500, cues: cues('西瓜，我给夯。', 1500) }, s02: { sha: 'b', url: 'y', ms: 1600, cues: cues('榴莲，拉完了。', 1600) } })), 'k')
  for (const c of s.presentation!.scripts!.cues) {
    const shot = tl.shots.find((x) => c.start >= x.start - 0.001 && c.end <= x.start + x.dur + 0.001)
    expect(shot).toBeDefined()
  }
})

test('出片中：录好的段是画面，失败的段标 failed，其余（含没开录、plan 改过的）都是生成中；没有字幕轨', () => {
  const audio = { s01: { sha: 'x', url: 'https://boss.hdslb.com/a.wav', ms: 1500, cues: [] }, s02: { sha: 'y', url: 'https://boss.hdslb.com/b.wav', ms: 1500, cues: [] } }
  const tl = buildTimeline(plan, audio, 'k')
  const chunks = [{ id: 'P01', dur: 1, sha: 'done' }, { id: 'P02', dur: 1, sha: 'bad' }, { id: 'P03', dur: 1, sha: 'queued' }, { id: 'P04', dur: 1, sha: 'changed' }]
  const render = {
    current: { key: 'k', chunks: chunks.slice(0, 3).map((c) => ({ ...c, t0: 0, text: '' })) },
    done: { done: { video: 'https://boss.hdslb.com/r.webm', boot: 1, at: '' } },
    failed: { bad: '页面没有启动' },
  }
  const { timeline } = buildMt('水果', plan, tl, chunks, render, undefined)
  const nodes = timeline.timelines![0]!.nodes! as Array<MTNode & { userData?: Record<string, unknown>; src?: string }>
  expect(nodes.map((n) => [n.name, n.type, n.src ?? n.userData])).toEqual([
    ['P01', 'video', 'https://boss.hdslb.com/r.webm'],
    ['P02', 'placeholder', { pending: false, failed: true }],
    ['P03', 'placeholder', { pending: true }],
    ['P04', 'placeholder', { pending: true }],
  ])
  noBarePlaceholder(nodes)
  expect(timeline.subtitles).toBeUndefined()
})
