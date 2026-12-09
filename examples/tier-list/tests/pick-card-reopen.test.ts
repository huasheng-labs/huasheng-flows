/**
 * 选图卡提交后重新挂载（刷新页面、切到编辑页）：卡片数据还是出卡片时的初始推荐，
 * 要靠 hd_card_state 拿回用户提交时的配图序号和画幅，按它显示。
 */
import { expect, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FILES, projectDir as dir } from '../src/lib/files.ts'
import { registerPickCard } from '../src/lib/pick-card.ts'
import { DEFAULT_TIERS } from '../src/lib/plan.ts'

if (!dir.includes('hd-project-')) throw new Error('测试要用 tests/setup.ts 预载（bun test 会读 bunfig.toml）')

type Handler = (args: Record<string, unknown>) => Promise<{ structuredContent?: Record<string, unknown>; isError?: boolean; content?: Array<{ text?: string }> }>
const tools = new Map<string, Handler>()
registerPickCard({
  registerTool: (name: string, _cfg: unknown, h: Handler) => void tools.set(name, h),
  registerResource: () => {},
} as never)
const call = async (name: string, args: Record<string, unknown> = {}) => {
  const r = await tools.get(name)!(args)
  if (r.isError) throw new Error(r.content?.map((c) => c.text).join(''))
  return r.structuredContent!
}

test('提交后再查状态：返回用户选定的序号和画幅，不是出卡片时的初始推荐', async () => {
  mkdirSync(join(dir, 'gen'), { recursive: true })
  writeFileSync(join(dir, 'script.md'), '# 雪场\n\n## 口播稿\n吉克普林，顶尖。\n')
  writeFileSync(join(dir, FILES.plan), JSON.stringify({
    title: '雪场', voice: { voice_id: 1, voice_type: 0 }, bgm: null, tiers: DEFAULT_TIERS,
    items: [{ id: 'jkpl', name: '吉克普林', tier: '顶尖', query: 'q' }],
    shots: [{ id: 's01', text: '吉克普林，顶尖。', events: [{ do: 'show', item: 'jkpl', at: '吉克普林' }, { do: 'place', item: 'jkpl' }] }],
  }))
  const cand = (n: number) => ({ url: `https://i0.hdslb.com/bfs/x/${n}.jpg`, src: `https://i0.hdslb.com/bfs/x/${n}.jpg`, mode: 'none' })
  writeFileSync(join(dir, FILES.images), JSON.stringify({ jkpl: { query: 'q', pick: 4, cands: [0, 1, 2, 3, 4].map(cand) } }))

  const card = await call('hd_pick_card')
  expect((card.items as Array<{ pick: number }>)[0]!.pick).toBe(4)
  await call('hd_card_apply', { card_id: card.card_id, sha: card.sha, picks: [{ item: 'jkpl', index: 3 }], notes: [], canvas: 'portrait' })

  const st = await call('hd_card_state', { card_id: card.card_id })
  expect(st.decision).toBe('confirmed')
  expect(st.picks).toEqual({ jkpl: 3 })
  expect(st.canvas).toBe('portrait')

  // 成片后又换图：出第二张卡，提交成别的；第一张卡仍显示它当时确认的 #3 竖屏
  const card2 = await call('hd_pick_card')
  expect(card2.card_id).toBe((card.card_id as number) + 1)
  expect((card2.items as Array<{ pick: number }>)[0]!.pick).toBe(3)
  await call('hd_card_apply', { card_id: card2.card_id, sha: card2.sha, picks: [{ item: 'jkpl', index: 1 }], notes: [], canvas: 'landscape' })
  const old = await call('hd_card_state', { card_id: card.card_id })
  expect(old).toEqual({ current: false, decision: 'confirmed', picks: { jkpl: 3 }, canvas: 'portrait' })
  const now = await call('hd_card_state', { card_id: card2.card_id })
  expect(now).toMatchObject({ current: true, decision: 'confirmed', picks: { jkpl: 1 }, canvas: 'landscape' })
})

test('卡片脚本：确认后放大镜仍能看大图；查到已提交时按返回的 picks / canvas 重画（旧卡也一样）', () => {
  const js = require('node:fs').readFileSync(join(import.meta.dir, '../src/web/pick-card.js'), 'utf-8') as string
  const sync = js.slice(js.indexOf('var syncState = function'), js.indexOf('var refresh = function'))
  expect(sync).toContain('st.picks')
  expect(sync).toContain('chosen[it.id] = st.picks[it.id]')
  expect(sync).toContain('st.canvas')
  // 旧卡（不是最新的）也按它自己的提交重画，再锁定
  expect(sync.indexOf('st.picks')).toBeLessThan(sync.indexOf('if (!st.current)'))
  // 放大镜在锁定判断之前处理
  const click = js.slice(js.indexOf("$('rows').addEventListener('click'"), js.indexOf('var choose = function'))
  expect(click.indexOf('openLb')).toBeLessThan(click.indexOf('if (locked) return'))
})
