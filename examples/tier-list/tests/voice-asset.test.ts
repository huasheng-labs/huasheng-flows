import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { saveVoice, VOICE_DIR, VoiceExpiredError } from '../src/lib/voice-asset.ts'
import type { ShotAudio } from '../src/lib/timing.ts'

function wav(): Buffer {
  const bytes = Buffer.alloc(44 + 960, 0)
  bytes.write('RIFF')
  bytes.writeUInt32LE(bytes.length - 8, 4)
  bytes.write('WAVEfmt ', 8)
  bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(1, 20)
  bytes.writeUInt16LE(1, 22)
  bytes.writeUInt32LE(24000, 24)
  bytes.writeUInt32LE(48000, 28)
  bytes.writeUInt16LE(2, 32)
  bytes.writeUInt16LE(16, 34)
  bytes.write('data', 36)
  bytes.writeUInt32LE(960, 40)
  return bytes
}

type Presign = NonNullable<Parameters<typeof saveVoice>[4]>

function fakeOss() {
  const puts: Buffer[] = []
  let n = 0
  const presign = (async (args: { size: number; md5: string; content_type?: string }) => {
    n++
    return { upload_url: `https://jssz-boss.hdslb.com/up/${n}?sig=put`, method: 'PUT', headers: { 'Content-Md5': args.md5, 'Content-Type': args.content_type }, url: `https://jssz-boss.hdslb.com/up/${n}.wav?X-Amz-Expires=86400`, expires_at: 0 }
  }) as unknown as Presign
  return { puts, presign, uploads: () => n }
}

test('先存本地副本再上传，url 换成上传后的地址；已转存的不再处理；上传中断后续跑不重新下载', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ranking-voice-'))
  const bytes = wav()
  const record: ShotAudio = { sha: 'same-script', url: 'https://voice.invalid/input?Expires=1', ms: 20, cues: [[0, 20, '你好']] }
  let reads = 0
  let failPut = true
  const oss = fakeOss()
  const transfer = (async (url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      expect(new Headers(init.headers).get('Content-Md5')).toBe(createHash('md5').update(bytes).digest('hex'))
      if (failPut) return new Response(null, { status: 503 })
      oss.puts.push(Buffer.from(init.body as Uint8Array))
      return new Response(null, { status: 200 })
    }
    expect(url).toBe(record.url)
    reads++
    return new Response(bytes)
  }) as unknown as typeof fetch
  try {
    await expect(saveVoice(record, undefined, transfer, root, oss.presign)).rejects.toThrow('503')
    failPut = false
    const saved = await saveVoice(record, undefined, transfer, root, oss.presign)
    expect(reads).toBe(1)
    expect(saved.uploaded).toBe(true)
    expect(saved.url).toStartWith('https://jssz-boss.hdslb.com/up/')
    expect(saved.file).toMatch(new RegExp(`^${VOICE_DIR}/[0-9a-f]{32}\\.wav$`))
    expect(readFileSync(join(root, saved.file!)).equals(bytes)).toBe(true)
    expect(oss.puts.length).toBe(1)
    expect(oss.puts[0]!.equals(bytes)).toBe(true)
    expect({ ...saved, url: record.url, uploaded: undefined, file: undefined, source: undefined, expires_at: undefined }).toEqual({ ...record, uploaded: undefined, file: undefined, source: undefined, expires_at: undefined })
    expect(saved.source).toBe(record.url)
    expect(saved.expires_at).toBeGreaterThan(Date.now() / 1000)
    expect(await saveVoice(saved, undefined, transfer, root, oss.presign)).toBe(saved)
    expect(oss.uploads()).toBe(2)
    expect(readdirSync(join(root, VOICE_DIR)).filter((f) => f.includes('.tmp-'))).toEqual([])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('原地址 4xx 且没有本地副本才报「已失效」；有副本就直接用；5xx 可重试；不是音频的拒收', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ranking-voice-'))
  const rec = (n: number): ShotAudio => ({ sha: 's', url: `https://voice.invalid/${n}?Expires=1`, ms: 20, cues: [] })
  const reply = (status: number, body: BodyInit | null = null) =>
    (async (_: string, init?: RequestInit) => (init?.method === 'PUT' ? new Response(null, { status: 200 }) : new Response(body, { status }))) as unknown as typeof fetch
  try {
    await expect(saveVoice(rec(1), undefined, reply(403), root, fakeOss().presign)).rejects.toBeInstanceOf(VoiceExpiredError)
    const e5 = await saveVoice(rec(2), undefined, reply(503), root, fakeOss().presign).catch((e) => e)
    expect(e5).not.toBeInstanceOf(VoiceExpiredError)
    expect(String(e5)).toContain('503')
    await expect(saveVoice(rec(3), undefined, reply(200, 'not audio'), root, fakeOss().presign)).rejects.toThrow('不含可识别的音频')
    expect(existsSync(join(root, VOICE_DIR)) ? readdirSync(join(root, VOICE_DIR)) : []).toEqual([])
    // 本地已有副本：原地址失效也能重新上传
    const first = await saveVoice(rec(4), undefined, reply(200, wav()), root, fakeOss().presign)
    const again = await saveVoice({ ...rec(4), file: first.file }, undefined, reply(403), root, fakeOss().presign)
    expect(again.uploaded).toBe(true)
    rmSync(join(root, first.file!))
    await expect(saveVoice({ ...rec(4), file: first.file }, undefined, reply(403), root, fakeOss().presign)).rejects.toBeInstanceOf(VoiceExpiredError)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
