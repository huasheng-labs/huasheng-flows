/**
 * 录制页面的目标：先预签名上传，拿上传后的读取地址（页面里的图从图床加载，用平台存储的地址作来源最稳）；
 * 上传失败时把页面写进项目目录，html-to-video 命令直接录这个本地文件。
 * 页面里的字体占位地址在这里换成字体的读取地址（见 fonts.ts），页面 sha 仍按占位地址算，录制缓存不受影响。
 */
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ossUploadPresign } from 'huasheng-flow-sdk'
import { FILES, projectDir } from './files.ts'
import { withFontUrls } from './fonts.ts'

export async function captureSource(
  html: string, name: string, signal?: AbortSignal,
  presign = ossUploadPresign, put: typeof fetch = fetch, root = projectDir,
  fonts: (h: string, s?: AbortSignal) => Promise<string> = withFontUrls,
) {
  const bytes = Buffer.from(await fonts(html, signal))
  try {
    const signed = await presign({
      size: bytes.length, md5: createHash('md5').update(bytes).digest('hex'),
      file_name: name + '.html', content_type: 'text/html; charset=utf-8', expire_seconds: 7200,
    }, { signal })
    const headers = new Headers()
    for (const [key, value] of Object.entries(signed.headers)) headers.set(key, String(value))
    const uploaded = await put(signed.upload_url, { method: 'PUT', headers, body: bytes, signal, redirect: 'error' })
    if (!uploaded.ok) throw new Error(`上传录制页面失败（HTTP ${uploaded.status}）`)
    return signed.url
  } catch {
    signal?.throwIfAborted()
    // html-to-video 命令能录项目目录里的 .html 文件（只能是项目目录或用户目录）
    const dir = join(root, FILES.html)
    mkdirSync(dir, { recursive: true })
    const file = join(dir, `${name}.html`)
    writeFileSync(file, bytes)
    return file
  }
}
