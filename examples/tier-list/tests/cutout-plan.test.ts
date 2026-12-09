import { expect, test } from 'bun:test'
import { sheetSeconds, untestedPicks, type Images } from '../src/lib/images.ts'
import { DEFAULT_TIERS, type Plan } from '../src/lib/plan.ts'

const plan: Plan = {
  title: 't',
  voice: { voice_id: 1, voice_type: 0 },
  tiers: DEFAULT_TIERS,
  items: [
    { id: 'a', name: '毛肚', tier: '夯', query: 'q' },
    { id: 'b', name: '鸭血', tier: 'NPC', query: 'q' },
    { id: 'c', name: '虾滑', tier: '顶尖', query: 'q' },
    { id: 'd', name: '文字', tier: '拉完了', card: 'text' },
  ],
  shots: [],
}
const c = (extra: Record<string, unknown>) => ({ url: 'u', src: 's', ...extra })

test('出片前要真抠的：只有选中的那张还没真抠过（透明图或可抠图），已抠过的、卡片、加载失败、文字卡片都不算', () => {
  const images: Images = {
    a: { query: 'q', pick: 1, cands: [c({ mode: 'flat' }), c({ mode: 'flat', untested: true })] },
    b: { query: 'q', pick: 0, cands: [c({ mode: 'alpha', untested: true }), c({ mode: 'none' })] },
    c: { query: 'q', pick: 0, cands: [c({ mode: 'none' }), c({ mode: 'flat', untested: true })] },
    d: { query: 'q', pick: 0, cands: [c({ mode: 'flat', untested: true })] },
  }
  expect(untestedPicks(plan, images)).toEqual(['a', 'b'])
  images.a!.cands[1]!.untested = false
  images.b!.cands[0]!.error = 'load'
  expect(untestedPicks(plan, images)).toEqual([])
})

test('联系表录制时长：随物品和候选数增加，有上下限', () => {
  const fresh = (n: number) => ({ cands: new Array(n).fill('x') })
  const again = (n: number) => ({ cands: new Array(n).fill('x'), info: [] })
  expect(sheetSeconds([fresh(8)])).toBe(6)
  const hotpot = sheetSeconds(new Array(7).fill(0).map(() => fresh(7)))
  const drama = sheetSeconds(new Array(10).fill(0).map(() => fresh(8)))
  expect(hotpot).toBeGreaterThanOrEqual(8)
  expect(drama).toBeGreaterThan(hotpot)
  expect(sheetSeconds(new Array(10).fill(0).map(() => again(8)))).toBeLessThan(drama)
  expect(sheetSeconds(new Array(200).fill(0).map(() => fresh(8)))).toBe(30)
})
