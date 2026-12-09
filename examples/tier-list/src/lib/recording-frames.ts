// 录制结果截图：录制只回视频（webm，VP9 带透明），截图由插件自己截。
// 视频下载到项目目录，用沙箱镜像自带的 ffmpeg 一次选出要的帧（SDK 0.6.10 起没有平台 ffmpeg() 了），路径都写相对项目目录。
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { PNG } from 'pngjs'
import { projectDir } from './files.ts'
import { runCommand, type CommandRunner } from './html-to-video.ts'

export const REC_DIR = 'gen/rec'
export const FRAME_DIR = 'exec/qa'

/** dir：截图放在项目里的哪个目录下（每次再建一层子目录），缺省 FRAME_DIR；run：跑命令（测试里换成假的）。 */
export type FrameDeps = { run?: CommandRunner; fetch?: typeof fetch; root?: string; dir?: string }


/** 要截的帧号（按秒取整到帧），去重升序；返回值第 i 项是 times[i] 对应的输出序号。 */
export function frameSelection(times: number[], fps: number) {
  const frames = times.map(t => Math.max(0, Math.round(t * fps)))
  const unique = [...new Set(frames)].sort((a, b) => a - b)
  return { unique, index: frames.map(f => unique.indexOf(f)) }
}

/** 按 times（秒）截图，返回项目相对路径，与 times 同序。每次截图放在新建的 `<dir>/<name>-<时间戳>/` 里。 */
export async function extractFrames(videoUrl: string, name: string, times: number[], fps: number, opts: { signal?: AbortSignal } = {}, deps: FrameDeps = {}) {
  if (!times.length) return []
  const root = deps.root ?? projectDir
  // 每次截帧写进新建的目录，不先删上一次的截图
  const dir = `${deps.dir ?? FRAME_DIR}/${name}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const { unique, index } = frameSelection(times, fps)
  const video = `${REC_DIR}/${name}.webm`
  mkdirSync(join(root, REC_DIR), { recursive: true })
  mkdirSync(join(root, dir), { recursive: true })
  try {
    const res = await (deps.fetch ?? fetch)(videoUrl, { signal: opts.signal })
    if (!res.ok || !res.body) throw new Error(`下载录制结果失败（HTTP ${res.status}）`)
    await pipeline(Readable.fromWeb(res.body as never), createWriteStream(join(root, video)))
    const out = (i: number) => `${dir}/${String(i).padStart(2, '0')}.png`
    // libvpx 解码才保留透明通道（原生 vp9 解码器丢 alpha）
    // 在项目目录里跑，参数里的路径都相对项目目录
    const run = await (deps.run ?? runCommand)(['ffmpeg', '-y', '-c:v', 'libvpx-vp9', '-i', video, '-vf', `select='${unique.map(n => `eq(n,${n})`).join('+')}'`,
      '-fps_mode', 'passthrough', '-start_number', '0', `${dir}/%02d.png`], opts.signal, root)
    // ffmpeg 和本进程写的是同一块盘：退出时截图已经写好，不用再等
    const files = index.map(out)
    const missing = files.filter(f => !existsSync(join(root, f)))
    if (run.code !== 0 || missing.length)
      throw new Error(`录制结果里截不到 ${missing.length} 张图（${run.code === 0 ? '时刻超出视频长度？' : ''}ffmpeg 退出码 ${run.code}）：${run.stderr.slice(-600)}`)
    return files
  } finally {
    rmSync(join(root, video), { force: true })
  }
}

/** 整张图几乎只有一种颜色（页面没渲染出内容）：代替旧录制服务的 blank 质量分。 */
export function blankFrame(file: string, root = projectDir): boolean {
  const png = PNG.sync.read(readFileSync(join(root, file)))
  const d = png.data, total = png.width * png.height
  let differ = 0
  for (let i = 0; i < d.length; i += 4) {
    if (Math.abs(d[i]! - d[0]!) > 16 || Math.abs(d[i + 1]! - d[1]!) > 16 || Math.abs(d[i + 2]! - d[2]!) > 16 || Math.abs(d[i + 3]! - d[3]!) > 16) differ++
  }
  return differ / total < .002
}
