/**
 * 开工前告诉用户花费：照技能详情页的口径说「成片 1 分钟 约耗费多少、约耗时多少」，不报这条片子的总价。
 * 两个区间与技能详情页的预估保持一致（改这里时同步改平台上的预估，见 README）。
 * 实际花费以账单为准；够不够由 get_point_balance 的 total_remain 决定，这个区间只用来让用户心里有数。
 */
import type { Plan } from './plan.ts'

/** 技能详情页的「成片 1 分钟」预估：花生米和耗时。改这里时同步改平台上的预估（见 README）。 */
export const PER_MINUTE = { lo: 50, hi: 200 }
export const MINUTES_PER_MINUTE = { lo: 3, hi: 10 }

const n = (v: number) => v.toLocaleString('en-US')

/**
 * 一句能原样贴给用户的话：突出的花费提示（每分钟区间 + 当前余额）。
 * balance 传 get_point_balance 的 total_remain；查不到就不带余额。
 */
export function estimateMessage(plan?: Plan, balance?: number): string {
  void plan
  // 按「每 1 分钟成片」的单价说，避免读成「这条片子只有 1 分钟」
  const spend = `💰 **花费参考**：按成片时长算，每 1 分钟约耗费 ${n(PER_MINUTE.lo)}～${n(PER_MINUTE.hi)} 花生米、约耗时 ${MINUTES_PER_MINUTE.lo}～${MINUTES_PER_MINUTE.hi} 分钟（技能详情页的预估，实际以账单为准）。${balance !== undefined ? `\n当前余额 ${n(balance)}。` : ''}`
  // 只报花费和余额，不再解释确认流程（流程本身会在选图卡时自然出现）
  return spend
}

/** 内部估算：按每分钟区间乘上预计分钟数（只用于自己心里有数，不发给用户）；还没有 plan 时按 1 分钟算。 */
export function roughCost(plan?: Plan): { lo: number; hi: number; minutes: number } {
  const seconds = (plan?.shots ?? []).reduce((s, x) => s + Math.max(1.5, [...(x.speak || x.text)].filter((c) => /[\p{L}\p{N}]/u.test(c)).length / 4.2 + 0.5), 0)
  const minutes = Math.max(1, Math.ceil(seconds / 60))
  return { lo: PER_MINUTE.lo * minutes, hi: PER_MINUTE.hi * minutes, minutes }
}
