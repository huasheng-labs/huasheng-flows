import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { captureSource } from '../src/lib/capture-source.ts'

test('录制页面按 UTF-8 字节预签名上传，返回上传后的读取地址', async () => {
  const html = '<html>幕</html>', bytes = Buffer.from(html)
  let body: unknown
  const source = await captureSource(html, 'A01', undefined, async args => {
    expect(args.size).toBe(bytes.length)
    expect(args.md5).toBe(createHash('md5').update(bytes).digest('hex'))
    expect(args.file_name).toBe('A01.html')
    expect(args.expire_seconds).toBe(7200)
    return { upload_url: 'https://example.org/upload', url: 'https://example.org/read?q=1',
      headers: { 'Content-Type': 'text/html; charset=utf-8' }, method: 'PUT', expires_at: 123 }
  }, Object.assign(async (_: unknown, init?: RequestInit) => {
    expect(init?.method).toBe('PUT')
    expect(new Headers(init?.headers).get('Content-Type')).toBe('text/html; charset=utf-8')
    body = init?.body
    return new Response()
  }, { preconnect: fetch.preconnect }))
  expect(source).toBe('https://example.org/read?q=1')
  expect(body).toEqual(bytes)
})
test('上传失败时把页面写进项目目录，返回本地文件路径给 html-to-video 录；已取消的报错', async () => {
  const fail = async (): Promise<never> => { throw new Error('upload offline') }
  const root = mkdtempSync(join(tmpdir(), 'flow-capture-'))
  try {
    const big = 'x'.repeat(200_000)
    const file = await captureSource(big, 'A01', undefined, fail, fetch, root)
    expect(file).toBe(join(root, 'exec/html/A01.html'))
    expect(readFileSync(file, 'utf8')).toBe(big)
    await expect(captureSource('x', 'A01', AbortSignal.abort(new Error('stop')), fail, fetch, root)).rejects.toThrow('stop')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
