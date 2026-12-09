import { expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { extractFrames, frameSelection, FRAME_DIR, REC_DIR } from '../src/lib/recording-frames.ts'

test('截图时刻按帧号去重排序，结果与时刻同序', () => {
  expect(frameSelection([4.85, 2, 2.01, 6], 30)).toEqual({ unique: [60, 146, 180], index: [1, 0, 0, 2] })
})

/** 假 ffmpeg 命令：按输出模板（相对 cwd）写出 count 张图，记下参数和 cwd。 */
const fakeRun = (count: number, calls: Array<{ argv: string[]; cwd?: string }>, code = 0) => (async (argv: string[], _signal?: AbortSignal, cwd?: string) => {
  calls.push({ argv, cwd })
  const pattern = argv.at(-1)!
  for (let i = 0; i < count; i++) writeFileSync(join(cwd!, pattern.replace('%02d', String(i).padStart(2, '0'))), 'png')
  return { code, stdout: '', stderr: code ? 'Invalid data found' : 'frame=    2' }
})
const fakeFetch = (async () => new Response(new Uint8Array([1, 2, 3]))) as unknown as typeof fetch

test('下载录制结果后在项目目录里跑一次 ffmpeg 选帧，libvpx 解码保留透明，每次写进新目录，删掉视频只留截图', async () => {
  const root = mkdtempSync(join(tmpdir(), 'flow-frames-'))
  try {
    const calls: Array<{ argv: string[]; cwd?: string }> = []
    // 上次同名截图还在：不删它，新截图写进新目录
    mkdirSync(join(root, FRAME_DIR), { recursive: true })
    writeFileSync(join(root, `${FRAME_DIR}/s1-abc-00.png`), 'old')
    const files = await extractFrames('https://boss.example/rec.webm', 's1-abc', [4.85, 2], 30, {}, {
      root, fetch: fakeFetch,
      run: async (argv, signal, cwd) => {
        expect(existsSync(join(root, `${REC_DIR}/s1-abc.webm`))).toBeTrue()
        return fakeRun(2, calls)(argv, signal, cwd)
      },
    })
    const dir = dirname(files[0]!)
    expect(dir.startsWith(`${FRAME_DIR}/s1-abc-`)).toBeTrue()
    expect(files).toEqual([`${dir}/01.png`, `${dir}/00.png`])
    expect(calls[0]).toEqual({ cwd: root, argv: ['ffmpeg', '-y', '-c:v', 'libvpx-vp9', '-i', `${REC_DIR}/s1-abc.webm`, '-vf', "select='eq(n,60)+eq(n,146)'",
      '-fps_mode', 'passthrough', '-start_number', '0', `${dir}/%02d.png`] })
    expect(existsSync(join(root, `${REC_DIR}/s1-abc.webm`))).toBeFalse()
    expect(existsSync(join(root, `${FRAME_DIR}/s1-abc-00.png`))).toBeTrue()
    // 指定 dir 时子目录建在它下面
    const [shot] = await extractFrames('https://boss.example/rec.webm', 'review-1', [1], 30, {}, { root, dir: 'sheets', fetch: fakeFetch, run: fakeRun(1, calls) })
    expect(shot).toMatch(/^sheets\/review-1-[0-9a-z]+\/00\.png$/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('截不到图（时刻超出视频长度）或 ffmpeg 失败时直接报错，带退出码和 stderr，不再轮询等待', async () => {
  const root = mkdtempSync(join(tmpdir(), 'flow-frames-'))
  try {
    const calls: Array<{ argv: string[]; cwd?: string }> = []
    const t0 = Date.now()
    await expect(extractFrames('https://boss.example/rec.webm', 'none', [99], 30, {}, { root, fetch: fakeFetch, run: fakeRun(0, calls) }))
      .rejects.toThrow(/截不到 1 张图（时刻超出视频长度？ffmpeg 退出码 0）：frame=    2/)
    await expect(extractFrames('https://boss.example/rec.webm', 'bad', [1], 30, {}, { root, fetch: fakeFetch, run: fakeRun(0, calls, 1) }))
      .rejects.toThrow(/ffmpeg 退出码 1）：Invalid data found/)
    expect(Date.now() - t0).toBeLessThan(1000)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
