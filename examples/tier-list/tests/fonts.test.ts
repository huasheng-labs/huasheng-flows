import { expect, test } from 'bun:test'
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { abs, FILES, readJson } from '../src/lib/files.ts'
import { FONT_FILES, FONT_PLACEHOLDERS, fontUrls, pluginRoot, withFontUrls } from '../src/lib/fonts.ts'
import { chunkPage, type BoardData } from '../src/lib/pages.ts'

const D: BoardData = {
  W: 1920, H: 1080, tiers: [{ name: '夯', color: '#f00', text: '#fff' }], items: [], subs: [],
  showName: true, allCards: false, title: 't',
}

test('插件自带两个字体文件和授权文本', () => {
  const root = pluginRoot()
  for (const file of Object.values(FONT_FILES)) expect(existsSync(join(root, 'fonts', file))).toBe(true)
  expect(existsSync(join(root, 'fonts', 'OFL.txt'))).toBe(true)
})

test('页面里只有字体占位地址，sha 不随字体上传变化', () => {
  const html = chunkPage(D, { t0: 0, dur: 2, total: 2 })
  for (const p of Object.values(FONT_PLACEHOLDERS)) expect(html).toContain(p)
  expect(html).not.toContain('hdslb.com')
})

test('交给录制前把占位换成读取地址；没有字体的页面不上传', async () => {
  let calls = 0
  const resolve = async () => {
    calls++
    return { 'HD Label': 'https://cdn.example/label.otf', 'HD Sub': 'https://cdn.example/sub.otf' }
  }
  const out = await withFontUrls(chunkPage(D, { t0: 0, dur: 2, total: 2 }), undefined, resolve)
  expect(out).toContain('https://cdn.example/label.otf')
  expect(out).toContain('https://cdn.example/sub.otf')
  for (const p of Object.values(FONT_PLACEHOLDERS)) expect(out).not.toContain(p)
  expect(await withFontUrls('<html>无字体</html>', undefined, resolve)).toBe('<html>无字体</html>')
  expect(calls).toBe(1)
})

test('字体只传一次，还新鲜时复用读取地址', async () => {
  rmSync(abs(FILES.fonts), { force: true })
  const now = Date.now()
  let puts = 0
  const presign = (async (a: { file_name: string }) => ({
    upload_url: `https://up.example/${a.file_name}?sig=put`, method: 'PUT', headers: {},
    url: `https://cdn.example/${a.file_name}`, expires_at: Math.floor(now / 1000) + 86400,
  })) as never
  const transfer = (async () => {
    puts++
    return new Response(null, { status: 200 })
  }) as unknown as typeof fetch
  const first = await fontUrls(undefined, transfer, presign, pluginRoot(), now)
  expect(puts).toBe(2)
  expect(first['HD Label']).toEndWith('.otf')
  const again = await fontUrls(undefined, transfer, presign, pluginRoot(), now + 60_000)
  expect(puts).toBe(2)
  expect(again).toEqual(first)
  expect(Object.keys(readJson<Record<string, unknown>>(FILES.fonts) ?? {})).toEqual(Object.values(FONT_FILES))
})
