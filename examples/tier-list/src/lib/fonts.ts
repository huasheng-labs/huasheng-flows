/**
 * 录制页面用的字体：思源黑体（Source Han Sans CN，SIL Open Font License 1.1），随插件包一起发布，放在 fonts/。
 *
 * 录制服务按 https 地址加载字体，读不到插件目录，所以出片前把字体传一次，拿到读取地址后换进页面。
 * 页面里先写固定的占位地址（FONT_PLACEHOLDERS）：录制缓存按页面 sha 判断画面变没变，
 * 字体地址每次上传都不同，直接写进页面会让每段都重录。真正交给录制服务之前（captureSource）才换成地址。
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ossUploadPresign } from 'huasheng-flow-sdk'
import { FILES, readJson, writeJson } from './files.ts'
import { uploadFile, uploadFresh } from './voice-asset.ts'

/** 页面里的字体族名 → 插件目录 fonts/ 下的文件。Heavy 写档名、物品名、标题，Bold 写字幕。 */
export const FONT_FILES = {
  'HD Label': 'SourceHanSansCN-Heavy.otf',
  'HD Sub': 'SourceHanSansCN-Bold.otf',
} as const
export type FontFamily = keyof typeof FONT_FILES

/** 页面里的占位地址：不是真实地址，交给录制服务前由 withFontUrls 换掉。 */
export const FONT_PLACEHOLDERS: Record<FontFamily, string> = {
  'HD Label': 'hd-font://label',
  'HD Sub': 'hd-font://sub',
}

interface FontCache {
  [file: string]: { url: string; expires_at?: number; uploaded?: boolean }
}

/**
 * 插件目录：先认平台给的 CLAUDE_PLUGIN_ROOT；没有时从当前文件往上找带 fonts/ 的那层
 * （打包后是 dist/flow.js 的上一层，跑测试时是 src/lib 的上两层）。
 */
export function pluginRoot(): string {
  const env = process.env.CLAUDE_PLUGIN_ROOT
  if (env && existsSync(join(env, 'fonts', FONT_FILES['HD Label']))) return env
  let dir = dirname(fileURLToPath(import.meta.url))
  for (let i = 0; i < 6; i++) {
    if (existsSync(join(dir, 'fonts', FONT_FILES['HD Label']))) return dir
    const up = dirname(dir)
    if (up === dir) break
    dir = up
  }
  throw new Error('找不到插件自带的字体（fonts/ 目录），检查 flow.pack.json 是否打包了 fonts')
}

/** 两个字体的读取地址：还新鲜的沿用 gen/fonts.json 里的，快过期或没传过的现在上传。 */
export async function fontUrls(
  signal?: AbortSignal, transfer: typeof fetch = fetch, presign = ossUploadPresign, root = pluginRoot(), now = Date.now(),
): Promise<Record<FontFamily, string>> {
  const cache = readJson<FontCache>(FILES.fonts) ?? {}
  const out = {} as Record<FontFamily, string>
  let changed = false
  for (const [family, file] of Object.entries(FONT_FILES) as Array<[FontFamily, string]>) {
    const hit = cache[file]
    if (hit && uploadFresh(hit, now)) {
      out[family] = hit.url
      continue
    }
    const bytes = readFileSync(join(root, 'fonts', file))
    const up = await uploadFile(file, bytes, 'font/otf', signal, transfer, presign)
    cache[file] = { url: up.url, expires_at: up.expires_at, uploaded: true }
    out[family] = up.url
    changed = true
  }
  if (changed) writeJson(FILES.fonts, cache)
  return out
}

/** 页面里有字体占位地址就换成读取地址（没有字体的页面原样返回，不上传）。 */
export async function withFontUrls(html: string, signal?: AbortSignal, resolve: (s?: AbortSignal) => Promise<Record<FontFamily, string>> = fontUrls): Promise<string> {
  if (!Object.values(FONT_PLACEHOLDERS).some((p) => html.includes(p))) return html
  const urls = await resolve(signal)
  let out = html
  for (const family of Object.keys(FONT_PLACEHOLDERS) as FontFamily[]) {
    out = out.split(FONT_PLACEHOLDERS[family]).join(urls[family])
  }
  return out
}
