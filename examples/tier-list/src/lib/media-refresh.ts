/**
 * 交快照前刷新临时地址（PLUGIN-SPEC「资源地址」）：写进快照的临时地址要在有效期内，过期的会让整版被拒。
 * - tts 配音：每镜一个文件，读取地址快过期就从 gen/voice/ 的本地副本重传（不重新配音）。
 * - 上传口播：整段一个文件，对齐时存下本地副本、上传一份给快照用（play），快过期同样重传。
 * - 封面：gen/cover.png 重传，换新地址（平台按地址判断换没换封面，同一张图换地址会再转存一次，无妨）。
 * 都是从本地副本重传，不花钱、不改画面；本地副本没了才需要重新配音 / 重新上传口播。
 */
import { readFileSync, existsSync } from 'node:fs'
import { ossUploadPresign } from 'huasheng-flow-sdk'
import { loadCover, type CoverState } from './cover.ts'
import { abs, FILES, projectDir, writeJson } from './files.ts'
import type { Plan } from './plan.ts'
import { loadAlign, loadTts, saveAlign, saveTts, type AlignCache } from './project.ts'
import type { ShotAudio } from './timing.ts'
import { audioContentType, localCopy, saveVoice, uploadFile, uploadFresh, VoiceExpiredError } from './voice-asset.ts'

type Presign = typeof ossUploadPresign
export interface RefreshDeps { transfer?: typeof fetch; presign?: Presign; root?: string; now?: number }

/** 上传口播给快照用的那一份：音频地址、本地副本、读取地址和过期时间。 */
export interface PlayCopy { source: string; file: string; url: string; expires_at: number }

/** 上传口播：存本地副本（用户给的地址只下载一次），上传一份给快照用。还新鲜就原样返回。 */
export async function narrationCopy(source: string, prev: PlayCopy | undefined, signal?: AbortSignal, deps: RefreshDeps = {}): Promise<PlayCopy> {
  const now = deps.now ?? Date.now()
  if (prev && prev.source === source && uploadFresh({ uploaded: true, expires_at: prev.expires_at }, now)) return prev
  const transfer = deps.transfer ?? fetch
  const { file, bytes } = await localCopy(source, prev?.source === source ? prev.file : undefined, signal, transfer, deps.root ?? projectDir)
  const up = await uploadFile(file, bytes, audioContentType(file), signal, transfer, deps.presign ?? ossUploadPresign)
  return { source, file, ...up }
}

export interface RefreshResult {
  /** 重传了几个文件（配音镜数 + 口播 + 封面）。 */
  refreshed: number
  /** 修不了的：原地址失效、本地副本也没有，要重新配音（hd_tts force）或让用户重新上传口播。 */
  problems: string[]
}

/** 出片前调用：把快过期的配音、上传口播、封面重新上传。 */
export async function refreshMedia(plan: Plan, signal?: AbortSignal, deps: RefreshDeps = {}): Promise<RefreshResult> {
  const now = deps.now ?? Date.now()
  const transfer = deps.transfer ?? fetch
  const presign = deps.presign ?? ossUploadPresign
  const root = deps.root ?? projectDir
  let refreshed = 0
  const problems: string[] = []

  if (plan.voiceover_url) {
    const align = loadAlign()
    if (align && align.url === plan.voiceover_url) {
      const prev = align.play
      try {
        const play = await narrationCopy(plan.voiceover_url, prev, signal, { transfer, presign, root, now })
        if (play !== prev) {
          refreshed++
          saveAlign(withPlay(align, play))
        }
      } catch (e) {
        signal?.throwIfAborted()
        problems.push(
          e instanceof VoiceExpiredError
            ? `上传的口播音频地址已失效、项目里也没有副本：请用户重新上传口播音频，换掉 plan.json 的 voiceover_url 后重跑 hd_align`
            : `上传口播重新上传失败：${e instanceof Error ? e.message : String(e)}`,
        )
      }
    }
  } else {
    const cache = loadTts()
    let changed = false
    for (const s of plan.shots) {
      const a = cache[s.id]
      if (!a || uploadFresh(a, now)) continue
      try {
        cache[s.id] = await saveVoice(a, signal, transfer, root, presign, now)
        refreshed++
        changed = true
      } catch (e) {
        signal?.throwIfAborted()
        problems.push(
          e instanceof VoiceExpiredError
            ? `镜 ${s.id} 的配音原地址已失效、项目里也没有副本：hd_tts force 重配`
            : `镜 ${s.id} 的配音重新上传失败：${e instanceof Error ? e.message : String(e)}`,
        )
      }
    }
    if (changed) saveTts(cache)
  }

  const cover = loadCover()
  if (cover.url && cover.expires_at !== undefined && cover.expires_at * 1000 - now <= 2 * 3600 * 1000) {
    if (existsSync(abs(FILES.coverPng))) {
      try {
        const up = await uploadFile(FILES.coverPng, readFileSync(abs(FILES.coverPng)), 'image/png', signal, transfer, presign)
        writeJson(FILES.cover, { ...cover, url: up.url, expires_at: up.expires_at } satisfies CoverState)
        refreshed++
      } catch (e) {
        signal?.throwIfAborted()
        problems.push(`封面重新上传失败：${e instanceof Error ? e.message : String(e)}（可以调 hd_cover 重做）`)
      }
    }
  }
  return { refreshed, problems }
}

/** 换上新的口播读取地址：每镜的 url 都指向同一份。 */
export function withPlay(align: AlignCache, play: PlayCopy): AlignCache {
  const shots: Record<string, ShotAudio> = {}
  for (const [id, a] of Object.entries(align.shots)) shots[id] = { ...a, url: play.url, uploaded: true, expires_at: play.expires_at }
  return { ...align, play, shots }
}
