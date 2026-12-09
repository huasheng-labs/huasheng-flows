/**
 * 配音和搜图并行：hd_items 开始时在后台配音，hd_tts 先等那一批再补剩下的。
 * - 同一镜只合成一次（后台那批和 hd_tts 不会各配一遍）。
 * - hd_tts 等不完就返回 waiting，后台接着配；再调一次接着等。
 * - 后台配完写时间轴并通知平台。
 * - 余额不足这一批就停，不再发起新的配音。
 */
import { beforeEach, expect, test } from 'bun:test'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FILES, projectDir as dir } from '../src/lib/files.ts'
import { DEFAULT_TIERS } from '../src/lib/plan.ts'
import { loadTts } from '../src/lib/project.ts'
import { shotsToVoice, startVoicing, voiceNow, voicingInFlight, type VoiceDeps } from '../src/lib/voicing.ts'

if (!dir.includes('hd-project-')) throw new Error('测试要用 tests/setup.ts 预载（bun test 会读 bunfig.toml）')

const voice = { voice_id: 100001, voice_type: 0 as const }
const plan = {
  title: '水果',
  voice,
  bgm: null,
  tiers: DEFAULT_TIERS,
  items: [{ id: 'xigua', name: '西瓜', tier: '夯', query: 'q' }],
  shots: [
    { id: 's01', text: '西瓜，我给夯。', events: [{ do: 'show' as const, item: 'xigua', at: '西瓜' }, { do: 'place' as const, item: 'xigua' }] },
    { id: 's02', text: '就这么排。' },
    { id: 's03', text: '下期再见。' },
  ],
}

beforeEach(() => {
  mkdirSync(join(dir, 'gen'), { recursive: true })
  for (const f of [FILES.tts, FILES.timeline, FILES.align, FILES.render]) rmSync(join(dir, f), { force: true })
  writeFileSync(join(dir, 'script.md'), '# 水果\n\n## 口播稿\n西瓜，我给夯。就这么排。下期再见。\n')
  writeFileSync(join(dir, FILES.plan), JSON.stringify(plan))
})

const far = () => Math.floor(Date.now() / 1000) + 86400
function fakeDeps(opts: { delay?: number; failWith?: (text: string) => string | undefined } = {}) {
  const calls: string[] = []
  let notified = 0
  const deps: VoiceDeps = {
    speak: async (text) => {
      calls.push(text)
      await new Promise((r) => setTimeout(r, opts.delay ?? 5))
      const err = opts.failWith?.(text)
      if (err) throw new Error(err)
      return { url: `https://tts.invalid/${encodeURIComponent(text)}`, ms: 1200, cues: [[0, 1100, text]] }
    },
    save: async (a) => ({ ...a, url: `https://jssz-boss.hdslb.com/up/${a.sha}.wav`, uploaded: true, expires_at: far() }),
    notify: async () => void notified++,
  }
  return { deps, calls, notified: () => notified }
}
const settle = async () => {
  for (let i = 0; i < 200 && voicingInFlight(); i++) await new Promise((r) => setTimeout(r, 5))
}

test('后台开配后，hd_tts 等同一批、不重配；配完写时间轴、通知平台', async () => {
  const f = fakeDeps({ delay: 30 })
  expect(startVoicing(plan, f.deps)).toBe(true)
  expect(voicingInFlight()).toBe(true)
  expect(startVoicing(plan, f.deps)).toBe(false) // 正在配，不重复开
  const r = await voiceNow(plan, { waitMs: 5000 }, f.deps)
  expect(r).toEqual({ failed: [], waiting: false })
  expect(f.calls.sort()).toEqual(['下期再见。', '就这么排。', '西瓜，我给夯。'])
  expect(Object.keys(loadTts()).sort()).toEqual(['s01', 's02', 's03'])
  expect(shotsToVoice(plan)).toEqual([])
  await settle()
  expect(existsSync(join(dir, FILES.timeline))).toBe(true)
  expect(f.notified()).toBeGreaterThanOrEqual(1)
  // 都配好了：再调不会再合成
  expect(await voiceNow(plan, { waitMs: 1000 }, f.deps)).toEqual({ failed: [], waiting: false })
  expect(startVoicing(plan, f.deps)).toBe(false)
  expect(f.calls.length).toBe(3)
})

test('hd_tts 等不完：返回 waiting，后台接着配；再调一次接着等到配完', async () => {
  const f = fakeDeps({ delay: 120 })
  startVoicing(plan, f.deps)
  const first = await voiceNow(plan, { waitMs: 20 }, f.deps)
  expect(first.waiting).toBe(true)
  const second = await voiceNow(plan, { waitMs: 5000 }, f.deps)
  expect(second.waiting).toBe(false)
  expect(f.calls.length).toBe(3)
  await settle()
})

test('余额不足：这一批停下，报 balance，不再发起新的配音', async () => {
  const f = fakeDeps({ failWith: () => '花生米余额不足' })
  const r = await voiceNow(plan, { waitMs: 5000 }, f.deps)
  expect(r.balance).toContain('余额不足')
  expect(r.failed).toEqual([])
  // 并发 6：三镜都已开始，后面不会再开新的
  expect(f.calls.length).toBeLessThanOrEqual(3)
  await settle()
})

test('上传口播、没写音色：不在后台配音', () => {
  const f = fakeDeps()
  expect(startVoicing({ ...plan, voiceover_url: 'https://x.invalid/a.wav' }, f.deps)).toBe(false)
  expect(startVoicing({ ...plan, voice: undefined }, f.deps)).toBe(false)
  expect(f.calls).toEqual([])
})
