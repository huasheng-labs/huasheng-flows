import type { Halt } from './balance.ts'

/** 最多 n 个并发跑完 items；过了 deadline 或碰到余额不足（halt.balance）就不再开始新的，已经开始的照常跑完。 */
export async function pool<T>(items: T[], n: number, deadline: number, fn: (x: T) => Promise<void>, halt?: Halt): Promise<void> {
  let next = 0
  const worker = async () => {
    while (next < items.length && Date.now() < deadline && !halt?.balance) await fn(items[next++]!)
  }
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker))
}
