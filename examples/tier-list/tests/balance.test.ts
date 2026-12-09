/**
 * 花生米（余额）：
 * - 认出余额不足的报错（付费工具「余额不足」、模型调用 -606），其他报错不算。
 * - 并发配音 / 搜图碰到余额不足后，不再开始新的付费调用；已经开始的跑完、结果照常保存。
 * - 录制碰到余额不足不计入重录次数：充值后 retry_failed 照常能录，不会被「最多 2 次」挡住。
 * - 提示词：tools 里有 get_point_balance，写了开工前查余额、不够先问、中途停下、充值后接着做。
 */
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BALANCE_NEXT, isBalanceError, noteBalance, type Halt } from '../src/lib/balance.ts'
import { pool } from '../src/lib/pool.ts'
import { noteFailure } from '../src/lib/render.ts'

test('认出余额不足：中文提示、-606、英文 insufficient；普通报错不算', () => {
  expect(isBalanceError(new Error('tts 失败：花生米余额不足，请充值'))).toBe(true)
  expect(isBalanceError(new Error('run failed: code -606'))).toBe(true)
  expect(isBalanceError('Insufficient balance'))
    .toBe(true)
  expect(isBalanceError(new Error('HTTP 503'))).toBe(false)
  expect(isBalanceError(new Error('录制超时 -6060ms'))).toBe(false)
  expect(isBalanceError(undefined)).toBe(false)
})

test('并发池：一个任务余额不足后，没开始的不再开始；只记第一次的原因', async () => {
  const halt: Halt = {}
  const started: number[] = []
  await pool([1, 2, 3, 4, 5, 6, 7, 8], 2, Date.now() + 10_000, async (x) => {
    started.push(x)
    await new Promise((r) => setTimeout(r, 5))
    if (x === 2) noteBalance(halt, new Error('余额不足：第一次'))
    if (x === 3) noteBalance(halt, new Error('余额不足：第二次'))
  }, halt)
  // 2 并发：1、2 先跑；2 停下后最多再有一个已经在跑的
  expect(started.length).toBeLessThanOrEqual(3)
  expect(halt.balance).toBe('余额不足：第一次')
  expect(noteBalance({}, new Error('HTTP 500'))).toBe(false)
})

test('录制失败：余额不足不计入重录次数，其他失败照常计数', () => {
  const s = { done: {}, failed: {} as Record<string, string>, attempts: {} as Record<string, number> }
  noteFailure(s, 'a', new Error('html-to-video：余额不足'))
  noteFailure(s, 'a', new Error('html-to-video：余额不足'))
  noteFailure(s, 'b', new Error('页面没有启动'))
  expect(s.attempts).toEqual({ b: 1 })
  expect(s.failed.a).toContain('余额不足')
})

test('提示词：能调 get_point_balance，写清什么时候查、不够先问、中途停下、充值后接着做', () => {
  const md = readFileSync(join(import.meta.dir, '../agents/main.md'), 'utf-8')
  const tools = md.match(/^tools: (.*)$/m)![1]!
  expect(tools).toContain('mcp__huasheng-tools__get_point_balance')
  for (const k of ['get_point_balance', 'total_remain', '余额暂时查不到', 'stopped: "balance"', '继续']) expect(md).toContain(k)
  // 开工前不强制问画幅（线上：问题卡一出不少用户就走了）
  expect(md).not.toMatch(/画幅先用 `ask_question`/)
  expect(BALANCE_NEXT).toContain('不要重试')
  // 第 2 项：字幕录在画面里，左侧文稿不是成片字幕；第 4 项：地址不经模型的手；第 9 项：完成标准、报错不读源码
  for (const k of ['不挂平台字幕轨', '不是成片字幕', '原样贴', '不要复述、拼接、截断', '**完成标准**', '不要读插件源码']) expect(md).toContain(k)
})
