/**
 * 工具展示名和卡片文案（2026-11-30 防套取命名）：
 * - 网页过程块显示工具时用注册时的 title，没有 title 就把 hd_items 这种工具名直接变成「Hd items」给用户看；
 *   这里按 flow.ts 原样建一次 server（stdio 换成假的），要求每个工具都有简短中文 title。
 * - 选图卡上的文字、卡片替用户发出的消息会原样出现在对话里，不写工具名和英文「Agent」。
 */
import { expect, mock, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { McpServer } from '@modelcontextprotocol/server'

type Reg = { name: string; title?: string; app: boolean }
const regs: Reg[] = []
const proto = McpServer.prototype as unknown as { registerTool: (...a: unknown[]) => unknown }
const orig = proto.registerTool
proto.registerTool = function (this: unknown, ...a: unknown[]) {
  const cfg = a[1] as { title?: string; _meta?: { ui?: { visibility?: string[] } } } | undefined
  // 只给卡片调、模型看不到的工具（visibility 含 app）不经过过程块，不用展示名
  regs.push({ name: String(a[0]), title: cfg?.title, app: !!cfg?._meta?.ui?.visibility?.includes('app') })
  return orig.apply(this, a)
}
mock.module('@modelcontextprotocol/server/stdio', () => ({ serveStdio: (factory: () => unknown) => (factory(), { close: async () => {} }) }))
await import('../src/flow.ts')

const BAD = /[A-Za-z]|tier-list|deepseek|调试/i

test('模型能调的每个工具都有中文展示名 title', () => {
  expect(regs.length).toBeGreaterThanOrEqual(17)
  expect(regs.filter((r) => !r.app && !r.title).map((r) => r.name)).toEqual([])
  // 标准音色选择卡的打开工具在
  expect(regs.some((r) => r.name === 'show_voice_picker' && r.title === '选择音色')).toBe(true)
})

test('展示名简短，不带英文、内部代号、作者名、模型名', () => {
  for (const r of regs.filter((x) => !x.app)) {
    expect(r.title!.length).toBeLessThanOrEqual(8)
    expect(BAD.test(r.title!)).toBe(false)
  }
})

test('选图卡给用户看的文字和替用户发的消息不写工具名和 Agent', () => {
  const js = readFileSync(join(import.meta.dir, '../src/web/pick-card.js'), 'utf-8')
  // 只看带中文的字符串字面量（卡片上的字、发出的消息）；callTool('hd_card_apply', …) 这种调用名不算
  const shown = [...js.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)].map((m) => m[1]!)
  expect(shown.length).toBeGreaterThan(10)
  expect(shown.filter((s) => /hd_|Agent|only|force/.test(s))).toEqual([])
})
