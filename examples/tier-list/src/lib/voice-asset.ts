/**
 * 配音与上传口播：快照只收平台域名的地址，tts 的 audio_url 与 oss_upload_presign 的读取地址都是临时的（7 天 / 最长 24 小时）。
 * 平台规则（PLUGIN-SPEC「资源地址」）：临时地址要在有效期内交快照，平台采纳后转存；过了有效期还要用，就在有效期内下载到项目目录，
 * 过期后从本地副本重新上传。所以每段音频先存进 gen/voice/（同一原地址只下载一次），再上传，记下读取地址和它的过期时间；
 * 交快照前（hd_render）由 refreshMedia 把快过期的重新上传。
 */
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ossUploadPresign } from 'huasheng-flow-sdk'
import { projectDir } from './files.ts'
import type { ShotAudio } from './timing.ts'

/** 原音频的本地副本放在项目目录的这里（相对路径）。 */
export const VOICE_DIR = 'gen/voice'
/** 上传给多长有效期（oss_upload_presign 最长 24 小时）。 */
const UPLOAD_SECONDS = 86400
/** 读取地址还剩不到这么久就重新上传：出片要录好几分钟，快照之后平台还要转存。 */
export const REFRESH_MARGIN_S = 2 * 3600

/** 原配音地址已经失效（4xx）、本地也没有副本：不能再下载，要重新配音。 */
export class VoiceExpiredError extends Error {}

const TYPES: Record<string, string> = { wav: 'audio/wav', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', flac: 'audio/flac' }

function audioType(bytes: Buffer): string {
  const head = bytes.toString('ascii', 0, 12)
  if (head.startsWith('RIFF') && head.slice(8) === 'WAVE') return 'wav'
  if (head.startsWith('ID3') || (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0)) return 'mp3'
  if (head.slice(4, 8) === 'ftyp') return 'm4a'
  if (head.startsWith('OggS')) return 'ogg'
  if (head.startsWith('fLaC')) return 'flac'
  throw new Error('配音文件不含可识别的音频')
}

type Presign = typeof ossUploadPresign

/** 一段原音频存进 gen/voice/（已存过的直接读），返回本地相对路径和内容。source 是下载用的原地址，file 是已知的本地副本。 */
export async function localCopy(
  source: string, file: string | undefined, signal: AbortSignal | undefined, transfer: typeof fetch, root: string,
): Promise<{ file: string; bytes: Buffer }> {
  const dir = join(root, VOICE_DIR)
  await mkdir(dir, { recursive: true })
  const named = file?.startsWith(`${VOICE_DIR}/`) ? file.slice(VOICE_DIR.length + 1) : undefined
  const key = createHash('sha256').update(source).digest('hex').slice(0, 32)
  const existing = named ?? (await readdir(dir)).find((f) => f.startsWith(`${key}.`) && !f.includes('.tmp-'))
  if (existing) {
    try {
      return { file: `${VOICE_DIR}/${existing}`, bytes: await readFile(join(dir, existing)) }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
    }
  }
  const response = await transfer(source, { signal })
  if (response.status >= 400 && response.status < 500) throw new VoiceExpiredError(`原音频地址已失效（HTTP ${response.status}）`)
  if (!response.ok) throw new Error(`原音频下载失败（HTTP ${response.status}），再试一次接着存`)
  const bytes = Buffer.from(await response.arrayBuffer())
  const name = `${key}.${audioType(bytes)}`
  const temporary = join(dir, `${name}.tmp-${randomUUID()}`)
  await writeFile(temporary, bytes)
  await rename(temporary, join(dir, name))
  return { file: `${VOICE_DIR}/${name}`, bytes }
}

/** 把项目里的一个文件上传，返回读取地址和过期时间（unix 秒）。 */
export async function uploadFile(
  file: string, bytes: Buffer, contentType: string, signal: AbortSignal | undefined, transfer: typeof fetch, presign: Presign,
): Promise<{ url: string; expires_at: number }> {
  const extension = file.slice(file.lastIndexOf('.') + 1)
  const md5 = createHash('md5').update(bytes).digest('hex')
  const signed = await presign({ file_name: `hd-${md5}.${extension}`, size: bytes.length, md5, content_type: contentType, expire_seconds: UPLOAD_SECONDS }, { signal })
  const headers = new Headers()
  for (const [k, v] of Object.entries(signed.headers)) headers.set(k, String(v))
  const put = await transfer(signed.upload_url, { method: 'PUT', headers, body: new Uint8Array(bytes), signal, redirect: 'error' })
  if (!put.ok) throw new Error(`上传失败（HTTP ${put.status}），再试一次接着传`)
  return { url: signed.url, expires_at: signed.expires_at || Math.floor(Date.now() / 1000) + UPLOAD_SECONDS }
}

/** 已上传、且读取地址离过期还够久。 */
export const uploadFresh = (a: { uploaded?: boolean; expires_at?: number }, now = Date.now()) =>
  !!a.uploaded && (a.expires_at === undefined || a.expires_at * 1000 - now > REFRESH_MARGIN_S * 1000)

/**
 * 把一镜配音转存成快照能用的地址，返回改了 url 的记录（file 记本地副本，source 记原地址）。还新鲜的原样返回；快过期的从本地副本重传。
 * 原地址返回 4xx 且本地没有副本时抛 VoiceExpiredError，由调用方重新配音。
 */
export async function saveVoice(
  audio: ShotAudio, signal?: AbortSignal, transfer: typeof fetch = fetch, root = projectDir, presign: Presign = ossUploadPresign, now = Date.now(),
): Promise<ShotAudio> {
  if (uploadFresh(audio, now)) return audio
  const source = audio.source ?? audio.url
  const { file, bytes } = await localCopy(source, audio.file, signal, transfer, root)
  const extension = file.slice(file.lastIndexOf('.') + 1)
  const up = await uploadFile(file, bytes, TYPES[extension]!, signal, transfer, presign)
  return { ...audio, url: up.url, source, file, uploaded: true, expires_at: up.expires_at }
}

export const audioContentType = (file: string) => TYPES[file.slice(file.lastIndexOf('.') + 1)] ?? 'application/octet-stream'
