/**
 * 录网页：SDK 0.6.10 删了 htmlToVideo()，改为运行沙箱镜像自带的 html-to-video 命令（PLUGIN-SPEC「html-to-video 命令」）。
 * 目标可以是 http(s) 地址、项目目录里的 .html 文件或目录；stdout 只有一个 JSON 对象，字段同原来 htmlToVideo 的返回值，进度在 stderr。
 */

export interface HtmlRecording {
  video_url: string
  width?: number
  height?: number
  fps?: number
  duration_ms?: number
  /** 页面控制台输出，按级别分组（{ log: [...], info: [...] }）。 */
  console?: Record<string, string[]>
}

/** 跑一条命令，拿到 stdout、stderr 和退出码（测试里换成假的）。 */
export type CommandRunner = (argv: string[], signal?: AbortSignal, cwd?: string) => Promise<{ code: number | null; stdout: string; stderr: string }>

export const runCommand: CommandRunner = async (argv, signal, cwd) => {
  const proc = Bun.spawn(argv, {
    ...(cwd ? { cwd } : {}),
    // 不传 env 时 Bun 用进程启动时的环境，运行中改的 process.env 不生效
    env: process.env,
    stdout: 'pipe',
    stderr: 'pipe',
    ...(signal ? { signal } : {}),
  })
  const [stdout, stderr, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited])
  return { code, stdout, stderr }
}

export async function htmlToVideo(
  target: string,
  rec: { width: number; height: number; fps: number; durationMs: number },
  signal?: AbortSignal,
  run: CommandRunner = runCommand
): Promise<HtmlRecording> {
  const argv = ['html-to-video', target, '--width', String(rec.width), '--height', String(rec.height), '--fps', String(rec.fps), '--duration-ms', String(Math.max(1, Math.round(rec.durationMs)))]
  const { code, stdout, stderr } = await run(argv, signal)
  let r: Partial<HtmlRecording> & { ok?: boolean; error?: string } = {}
  try {
    r = JSON.parse(stdout)
  } catch {}
  if (code !== 0 || !r.ok || !r.video_url) {
    // 127：命令不存在（不在花生平台的沙箱里，比如本机直接跑 bun）
    const why = r.error ?? (code === 127 ? '找不到 html-to-video 命令：要在花生平台的沙箱或 hs flow dev 里运行' : `退出码 ${code}：${stderr.slice(-500)}`)
    throw new Error(`html-to-video 录制失败：${why}`)
  }
  return r as HtmlRecording
}
