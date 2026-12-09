/**
 * 花生米不够了：付费工具返回「余额不足」、模型调用被拒（-606）。识别出来后不再发起新的付费调用、不重试，
 * 做好的照常保存，告诉用户充值后说「继续」；继续时同一个工具只补没做完的部分（配音、搜图、录制都按缓存跳过已完成的）。
 * 开工前查余额由模型调官方工具 get_point_balance（SDK 0.6.22 还没有 getPointBalance），规则写在 agents/main.md。
 */

const BALANCE_RE = /余额不足|花生米不足|积分不足|insufficient\s+(?:balance|points?|credits?)|(?:^|\D)-606(?:\D|$)/i

export function isBalanceError(e: unknown): boolean {
  const text = e instanceof Error ? e.message : String(e ?? '')
  return BALANCE_RE.test(text)
}

/** 给模型的下一步：停、说、等。 */
export const BALANCE_NEXT =
  '花生米不够了：已经停下，没有再发起新的付费调用，做好的部分已保存（网页上能看到）。用一句话告诉用户做到了哪里、请充值后说「继续」；用户说继续时再调同一个工具，只做没完成的部分。不要重试，也不要换别的工具再试'

/** 并发池共用的停止标记：一个任务碰到余额不足，其余还没开始的就不再开始。 */
export interface Halt {
  balance?: string
}

/** 记下余额不足（只记第一次的原因），返回是不是余额不足。 */
export function noteBalance(halt: Halt, e: unknown): boolean {
  if (!isBalanceError(e)) return false
  halt.balance ??= (e instanceof Error ? e.message : String(e)).slice(0, 300)
  return true
}
