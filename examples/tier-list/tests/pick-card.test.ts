import { expect, test } from 'bun:test'
import { applyPicks, cardRows, cardSha } from '../src/lib/pick-card.ts'
import type { Images } from '../src/lib/images.ts'
import { DEFAULT_TIERS, type Plan } from '../src/lib/plan.ts'

const plan: Plan = {
  title: '短剧',
  voice: { voice_id: 1, voice_type: 0 },
  tiers: DEFAULT_TIERS,
  items: [
    { id: 'a', name: '首辅娇娘', tier: '夯', query: 'q' },
    { id: 'b', name: '好一个乖乖女', tier: 'NPC', query: 'q' },
    { id: 'c', name: '文字卡', tier: '拉完了', card: 'text' },
  ],
  shots: [],
}
const cand = (n: number, extra: Record<string, unknown> = {}) => ({ url: `https://i0.hdslb.com/bfs/x/${n}.jpg`, src: `https://i0.hdslb.com/bfs/x/${n}.jpg@512w.webp`, mode: 'none' as const, ...extra })
const fresh = (): Images => ({
  a: { query: 'q', pick: 0, cands: [cand(1), cand(2), cand(3, { error: 'load' })] },
  b: { query: 'q', pick: 1, cands: [cand(4), cand(5), { url: 'u6', src: 'u6' }] },
})

test('选图卡数据：保留原序号，档位带颜色，文字卡片和没搜图的物品不给点', () => {
  const rows = cardRows(plan, fresh())
  expect(rows.map((r) => [r.id, r.pick, r.text_card])).toEqual([['a', 0, false], ['b', 1, false], ['c', 0, true]])
  expect(rows[0]!.color).toBe(DEFAULT_TIERS[0]!.color)
  expect(rows[0]!.cands.map((c) => c.i)).toEqual([0, 1, 2])
  expect(rows[0]!.cands[2]!.error).toBe(true)
})

test('提交选择：只改真正变了的物品，打上人工选过的标记', () => {
  const images = fresh()
  const changes = applyPicks(plan, images, [{ item: 'a', index: 1 }, { item: 'b', index: 1 }])
  expect(changes).toEqual([{ item: 'a', name: '首辅娇娘', from: 0, to: 1 }])
  expect(images.a!.pick).toBe(1)
  expect(images.a!.picked).toBe(true)
  expect(images.b!.picked).toBeUndefined()
})

test('提交选择：越界、加载失败、没分析过的候选整批拒绝，一张都不改', () => {
  for (const bad of [{ item: 'a', index: 9 }, { item: 'a', index: 2 }, { item: 'b', index: 2 }, { item: 'zz', index: 0 }]) {
    const images = fresh()
    expect(() => applyPicks(plan, images, [{ item: 'b', index: 0 }, bad])).toThrow()
    expect(images.b!.pick).toBe(1)
  }
})

test('配图指纹：改选或重搜后变化，旧卡片据此作废', () => {
  const images = fresh()
  const s0 = cardSha(plan, images)
  expect(cardSha(plan, fresh())).toBe(s0)
  images.a!.pick = 1
  expect(cardSha(plan, images)).not.toBe(s0)
  const re = fresh()
  re.b!.cands = [cand(7)]
  expect(cardSha(plan, re)).not.toBe(s0)
})

test('用户在卡片上要求重搜后，出新卡片前不能往下做', async () => {
  const { writeFileSync, rmSync } = await import('node:fs')
  const { join } = await import('node:path')
  const { projectDir } = await import('../src/lib/files.ts')
  const { needsNewCard } = await import('../src/lib/pick-card.ts')
  const f = join(projectDir, 'gen/pick-card.json')
  ;(await import('node:fs')).mkdirSync(join(projectDir, 'gen'), { recursive: true })
  writeFileSync(f, JSON.stringify({ id: 1, sha: 'x', decision: 'revise' }))
  expect(needsNewCard()).toBe(true)
  writeFileSync(f, JSON.stringify({ id: 2, sha: 'y' }))
  expect(needsNewCard()).toBe(false)
  writeFileSync(f, JSON.stringify({ id: 2, sha: 'y', decision: 'confirmed' }))
  expect(needsNewCard()).toBe(false)
  rmSync(f)
  expect(needsNewCard()).toBe(false)
})

test('看大图地址：图床图缩到 1200px，其他 https 用原图，自备 data: 图用 src', async () => {
  const { bigUrl } = await import('../src/lib/pick-card.ts')
  expect(bigUrl('https://i0.hdslb.com/bfs/x/1.jpg', 's')).toBe('https://i0.hdslb.com/bfs/x/1.jpg@1200w_1200h.webp')
  expect(bigUrl('https://i0.hdslb.com/bfs/x/1.jpg@512w.webp', 's')).toBe('https://i0.hdslb.com/bfs/x/1.jpg@512w.webp')
  expect(bigUrl('https://example.com/a.png', 's')).toBe('https://example.com/a.png')
  expect(bigUrl('assets/a.png', 'data:image/png;base64,AA')).toBe('data:image/png;base64,AA')
})
