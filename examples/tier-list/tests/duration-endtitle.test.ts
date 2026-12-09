import { expect, test } from 'bun:test'
import { DEFAULT_TIERS, lint } from '../src/lib/plan.ts'
import { boardData } from '../src/lib/project.ts'
import { buildTimeline } from '../src/lib/timing.ts'

const plan = {
  title: '水果',
  voice: { voice_id: 100001, voice_type: 0 as const },
  tiers: DEFAULT_TIERS,
  items: [{ id: 'xigua', name: '西瓜', tier: '夯', query: '西瓜 免抠素材 png' }],
  shots: [{ id: 's01', text: '西瓜，我给夯。', events: [{ do: 'show' as const, item: 'xigua', at: '西瓜' }, { do: 'place' as const, item: 'xigua' }] }],
}
const audio = { s01: { sha: 'x', url: 'https://boss.hdslb.com/a.wav', ms: 1500, cues: [[0, 1400, '西瓜，我给夯。']] as [number, number, string][] } }
const found = { xigua: { query: 'q', cands: [{ url: 'https://i0.hdslb.com/x.png', src: 'https://i0.hdslb.com/x.png', mode: 'alpha' as const }], pick: 0 } }

test('目标时长：实测片长偏离 target_seconds 超过 5%（至少 2 秒）时在时间轴里告警，接近时不告警', () => {
  const near = buildTimeline({ ...plan, target_seconds: 3.4 }, audio, 'k')
  expect(near.warnings.join()).not.toContain('目标')
  const far = buildTimeline({ ...plan, target_seconds: 300 }, audio, 'k')
  expect(far.warnings.join()).toContain('目标 300 秒')
  expect(lint({ ...plan, target_seconds: -1 }).errors.join()).toContain('target_seconds')
})

test('片尾标题：只在最后 seconds 秒显示，不改变总时长；空标题被 lint 拒绝', () => {
  const tl = buildTimeline(plan, audio, 'k')
  const titled = buildTimeline({ ...plan, end_title: { text: '本期榜单', seconds: 2 } }, audio, 'k')
  expect(titled.total).toBe(tl.total)
  const D = boardData({ ...plan, end_title: { text: '本期榜单', seconds: 2 } }, titled, found)
  expect(D.endTitle).toEqual({ text: '本期榜单', start: Math.max(0, titled.total - 2), end: titled.total })
  expect(boardData(plan, tl, found).endTitle).toBeUndefined()
  expect(lint({ ...plan, end_title: { text: ' ', seconds: 2 } }).errors.length).toBeGreaterThan(0)
})
