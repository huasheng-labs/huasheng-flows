/**
 * 开工前的花费预告与确认清单：
 * - hd_estimate 按镜数、物品数、时长给一个区间，文字卡片不算物品；句子里带余额和「只需要确认一次」。
 * - 选图卡顶部有确认清单：几处需要确认、分别在哪（配图 / 画幅 / 点了都不行的说明）。
 */
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MINUTES_PER_MINUTE, PER_MINUTE, estimateMessage, roughCost } from '../src/lib/estimate.ts'
import { DEFAULT_TIERS } from '../src/lib/plan.ts'

const plan = {
  title: '水果',
  voice: { voice_id: 1, voice_type: 0 as const },
  tiers: DEFAULT_TIERS,
  items: [
    { id: 'a', name: '西瓜', tier: '夯', query: 'q' },
    { id: 'b', name: '榴莲', tier: '拉完了', query: 'q' },
    { id: 'c', name: '文字卡', tier: 'NPC', card: 'text' as const },
  ],
  shots: [
    { id: 's01', text: '西瓜，我给夯。' },
    { id: 's02', text: '榴莲，拉完了，谁闻谁跑。' },
  ],
}

test('只报每分钟区间，不报这条片子的总价；花费那行突出（💰 + 加粗），带当前余额', () => {
  const m = estimateMessage(plan as never, 227156)
  // 按每 1 分钟成片的单价说，别让人读成「这条片子只有 1 分钟」
  expect(m).toMatch(/^💰 \*\*花费参考\*\*：按成片时长算，每 1 分钟约耗费 50～200 花生米、约耗时 3～10 分钟/)
  expect(m).toContain('227,156')
  expect(m).not.toMatch(/预计花|这条片子预计/)
  // 只说花费，不解释确认流程
  expect(m).not.toContain('接下来')
  expect(m).not.toContain('确认一次')
  expect(estimateMessage(plan as never)).not.toContain('当前余额')
  expect(PER_MINUTE).toEqual({ lo: 50, hi: 200 })
  expect(MINUTES_PER_MINUTE).toEqual({ lo: 3, hi: 10 })
  // 内部估算只用来心里有数，不发给用户
  const r = roughCost(plan as never)
  expect(r.minutes).toBeGreaterThanOrEqual(1)
  expect(r.lo).toBeLessThan(r.hi)
})

test('文稿确认后只有选图卡一次打断：其余不单独提问', () => {
  const md = readFileSync(join(import.meta.dir, '../agents/main.md'), 'utf-8')
  expect(md).toContain('只打断一次')
  expect(md).not.toContain('先问用户照片能不能用网图')
  expect(md).not.toContain('拿不准的物品 / 档位')
  expect(md).not.toContain('画幅先用 `ask_question`')
})

test('第一条回复就能说花费：还没有 plan 也能生成这句话', () => {
  const m = estimateMessage(undefined, 221973)
  expect(m).toMatch(/^💰 \*\*花费参考\*\*/)
  expect(m).toContain('221,973')
  expect(roughCost(undefined).minutes).toBe(1)
  const md = readFileSync(join(import.meta.dir, '../agents/main.md'), 'utf-8')
  expect(md).toContain('第一条回复先说花费')
  expect(md).toContain('放在回复的最前面')
})

test('确认配图后卡片自动退出全屏，不盖住编辑页', () => {
  const js = readFileSync(join(import.meta.dir, '../src/web/pick-card.js'), 'utf-8')
  expect(js).toContain("request('ui/request-display-mode', { mode: 'inline' })")
  const submit = js.slice(js.indexOf("callTool('hd_card_apply'"), js.indexOf("setHint(e.message || '提交失败'"))
  expect(submit).toContain('exitFull()')
})

test('卡片全屏：平台不允许时保留卡片内展开；鼠标移上去不自动收起，只锁编辑', () => {
  const js = readFileSync(join(import.meta.dir, '../src/web/pick-card.js'), 'utf-8')
  expect(js).toContain('localFull')
  expect(js).toContain('保持本地展开')
  // syncState（pointerenter 触发）里不再调 exitFull
  const sync = js.slice(js.indexOf('var syncState = function'), js.indexOf('var refresh = function'))
  expect(sync).not.toContain('exitFull')
  // 平台真全屏时清掉本地展开标记：用户用平台的关闭按钮退出后，按钮要变回「全屏」
  expect(js).toContain('MODE = target; localFull = false')
  // 提交成功时仍自动收起
  const submit = js.slice(js.indexOf("callTool('hd_card_apply'"), js.indexOf("setHint(e.message || '提交失败'"))
  expect(submit).toContain('exitFull()')
})

test('选图卡分成「画幅」「配图」两块，画幅是独立选择框，不再有顶部确认清单', () => {
  const ts = readFileSync(join(import.meta.dir, '../src/lib/pick-card.ts'), 'utf-8')
  const js = readFileSync(join(import.meta.dir, '../src/web/pick-card.js'), 'utf-8')
  expect(ts).toContain('<div class="section-title">画幅')
  expect(ts).toContain('<div class="section-title">配图')
  expect(ts).toContain('data-canvas="landscape"')
  expect(ts).toContain('data-canvas="portrait"')
  // 画幅用示意图，不只是文字按钮
  expect(ts).toContain('frame land')
  expect(ts).toContain('frame port')
  expect(ts).not.toContain('id="check"')
  expect(js).not.toContain('处需要确认')
})
