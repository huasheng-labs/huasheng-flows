import { expect, test } from 'bun:test'
import { htmlToVideo, type CommandRunner } from '../src/lib/html-to-video.ts'

const reply = (code: number, stdout: string, stderr = ''): CommandRunner => async () => ({ code, stdout, stderr })

test('按原来 htmlToVideo 的参数拼命令行，时长取整到毫秒，读回 stdout 的 JSON', async () => {
  let argv: string[] = []
  const ok = JSON.stringify({ ok: true, video_url: 'https://boss.example/r.webm', fps: 5, duration_ms: 5000, console: { log: ['HDLOG items {}'] } })
  const r = await htmlToVideo('https://boss.example/p.html', { width: 1482, height: 1272, fps: 5, durationMs: 5000.4 }, undefined, async (a) => {
    argv = a
    return { code: 0, stdout: ok, stderr: '进度 30s' }
  })
  expect(argv).toEqual(['html-to-video', 'https://boss.example/p.html', '--width', '1482', '--height', '1272', '--fps', '5', '--duration-ms', '5000'])
  expect(r.video_url).toBe('https://boss.example/r.webm')
  expect(r.console).toEqual({ log: ['HDLOG items {}'] })
})

test('失败时报错：ok:false 带原因；命令不存在（127）提示要在沙箱里跑；stdout 不是 JSON 时带退出码和 stderr', async () => {
  const rec = { width: 10, height: 10, fps: 5, durationMs: 1000 }
  await expect(htmlToVideo('x', rec, undefined, reply(1, JSON.stringify({ ok: false, error: '页面加载超时' })))).rejects.toThrow('页面加载超时')
  await expect(htmlToVideo('x', rec, undefined, reply(127, ''))).rejects.toThrow('找不到 html-to-video 命令')
  await expect(htmlToVideo('x', rec, undefined, reply(2, 'usage', 'bad --fps'))).rejects.toThrow(/退出码 2：bad --fps/)
  await expect(htmlToVideo('x', rec, undefined, reply(0, JSON.stringify({ ok: true })))).rejects.toThrow()
})
