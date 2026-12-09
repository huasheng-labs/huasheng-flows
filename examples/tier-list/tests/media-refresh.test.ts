/**
 * 隔天再出片：配音、上传口播、封面的读取地址都是临时的（上传最长 24 小时），交快照前快过期的要从项目里的本地副本重传，
 * 不重新配音、不重新下载；本地副本也没有、原地址又失效时报出来让模型重配或请用户重传。
 */
import { beforeAll, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// 项目目录由 tests/setup.ts 统一指到临时目录（files.ts 在模块加载时就取值）
const root = process.env.CLAUDE_PROJECT_DIR!

const { refreshMedia, narrationCopy, withPlay } = await import('../src/lib/media-refresh.ts')
const { uploadFresh, REFRESH_MARGIN_S } = await import('../src/lib/voice-asset.ts')
const { FILES } = await import('../src/lib/files.ts')

function wav(n = 960): Buffer {
  const b = Buffer.alloc(44 + n, 0)
  b.write('RIFF')
  b.writeUInt32LE(b.length - 8, 4)
  b.write('WAVEfmt ', 8)
  b.write('data', 36)
  return b
}

const NOW = 1_800_000_000_000
let ups = 0
const presign = (async (a: { md5: string }) => {
  ups++
  return { upload_url: `https://jssz-boss.hdslb.com/up/${ups}?sig=put`, method: 'PUT', headers: { 'Content-Md5': a.md5 }, url: `https://jssz-boss.hdslb.com/up/${ups}.bin?X-Amz-Expires=86400`, expires_at: NOW / 1000 + 86400 }
}) as never
let downloads = 0
let sourceStatus = 200
const transfer = (async (url: string, init?: RequestInit) => {
  if (init?.method === 'PUT') return new Response(null, { status: 200 })
  downloads++
  return sourceStatus === 200 ? new Response(wav()) : new Response(null, { status: sourceStatus })
}) as unknown as typeof fetch
const deps = { transfer, presign, root, now: NOW }

const write = (rel: string, v: unknown) => {
  mkdirSync(join(root, rel, '..'), { recursive: true })
  writeFileSync(join(root, rel), typeof v === 'string' || Buffer.isBuffer(v) ? v : JSON.stringify(v))
}
const read = (rel: string) => JSON.parse(readFileSync(join(root, rel), 'utf-8'))

beforeAll(() => mkdirSync(join(root, 'gen'), { recursive: true }))

test('离过期不到 2 小时就算不新鲜；没记过期时间的旧记录按已上传处理', () => {
  expect(uploadFresh({ uploaded: true, expires_at: NOW / 1000 + REFRESH_MARGIN_S + 60 }, NOW)).toBe(true)
  expect(uploadFresh({ uploaded: true, expires_at: NOW / 1000 + REFRESH_MARGIN_S - 60 }, NOW)).toBe(false)
  expect(uploadFresh({ uploaded: true }, NOW)).toBe(true)
  expect(uploadFresh({}, NOW)).toBe(false)
})

test('tts 配音快过期：从本地副本重传，换新地址，不重新下载；新鲜的不动', async () => {
  const plan = { shots: [{ id: 's1', text: 'a' }, { id: 's2', text: 'b' }], items: [], tiers: [] } as never
  write('gen/voice/aaa.wav', wav())
  write(FILES.tts, {
    s1: { sha: 'x', url: 'https://jssz-boss.hdslb.com/old1', source: 'https://tts.invalid/1', file: 'gen/voice/aaa.wav', ms: 20, cues: [], uploaded: true, expires_at: NOW / 1000 + 600 },
    s2: { sha: 'y', url: 'https://jssz-boss.hdslb.com/old2', source: 'https://tts.invalid/2', file: 'gen/voice/aaa.wav', ms: 20, cues: [], uploaded: true, expires_at: NOW / 1000 + 80000 },
  })
  downloads = 0
  ups = 0
  const r = await refreshMedia(plan, undefined, deps)
  expect(r).toEqual({ refreshed: 1, problems: [] })
  expect(downloads).toBe(0)
  const t = read(FILES.tts)
  expect(t.s1.url).toStartWith('https://jssz-boss.hdslb.com/up/')
  expect(t.s1.expires_at).toBe(NOW / 1000 + 86400)
  expect(t.s1.source).toBe('https://tts.invalid/1')
  expect(t.s2.url).toBe('https://jssz-boss.hdslb.com/old2')
})

test('配音本地副本没了、原地址也失效：报出来让模型重配那一镜', async () => {
  const plan = { shots: [{ id: 's1', text: 'a' }], items: [], tiers: [] } as never
  write(FILES.tts, { s1: { sha: 'x', url: 'https://jssz-boss.hdslb.com/old1', source: 'https://tts.invalid/gone', file: 'gen/voice/missing.wav', ms: 20, cues: [], uploaded: true, expires_at: NOW / 1000 - 10 } })
  sourceStatus = 403
  try {
    const r = await refreshMedia(plan, undefined, deps)
    expect(r.refreshed).toBe(0)
    expect(r.problems[0]).toContain('s1')
    expect(r.problems[0]).toContain('hd_tts force')
  } finally {
    sourceStatus = 200
  }
})

test('上传口播：对齐时存副本并上传；快过期时从副本重传，每镜地址一起换；用户原地址只下载一次', async () => {
  downloads = 0
  const src = 'https://user.invalid/narration.wav?Expires=1'
  const first = await narrationCopy(src, undefined, undefined, deps)
  expect(downloads).toBe(1)
  expect(first.file).toMatch(/^gen\/voice\/[0-9a-f]{32}\.wav$/)
  const align = withPlay({ sha: 'a', url: src, ratio: 1, total: 1, shots: { s1: { sha: 'a', url: src, ms: 10, cues: [], offset: 0 }, s2: { sha: 'a', url: src, ms: 10, cues: [], offset: 1 } } }, { ...first, expires_at: NOW / 1000 + 60 })
  expect(align.shots.s1!.url).toBe(first.url)
  write(FILES.align, align)
  const plan = { voiceover_url: src, shots: [{ id: 's1', text: 'a' }, { id: 's2', text: 'b' }], items: [], tiers: [] } as never
  sourceStatus = 403 // 用户给的地址已经过期：只能靠副本
  try {
    const r = await refreshMedia(plan, undefined, deps)
    expect(r).toEqual({ refreshed: 1, problems: [] })
  } finally {
    sourceStatus = 200
  }
  expect(downloads).toBe(1)
  const a = read(FILES.align)
  expect(a.play.url).not.toBe(first.url)
  expect(a.shots.s1.url).toBe(a.play.url)
  expect(a.shots.s2.url).toBe(a.play.url)
  expect(a.shots.s2.offset).toBe(1)
})

test('封面快过期：从 gen/cover.png 重传换新地址；没快过期不动', async () => {
  const plan = { shots: [], items: [], tiers: [] } as never
  write(FILES.tts, {})
  write(FILES.coverPng, Buffer.from('png'))
  write(FILES.cover, { url: 'https://jssz-boss.hdslb.com/cover-old.png', expires_at: NOW / 1000 + 80000, sha: 'c' })
  expect((await refreshMedia(plan, undefined, deps)).refreshed).toBe(0)
  write(FILES.cover, { url: 'https://jssz-boss.hdslb.com/cover-old.png', expires_at: NOW / 1000 + 60, sha: 'c' })
  expect((await refreshMedia(plan, undefined, deps)).refreshed).toBe(1)
  const c = read(FILES.cover)
  expect(c.url).toStartWith('https://jssz-boss.hdslb.com/up/')
  expect(c.sha).toBe('c')
})
