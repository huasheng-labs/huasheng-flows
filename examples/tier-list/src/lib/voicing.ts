/**
 * 配音：在本进程里后台跑，和搜图并行。
 * - hd_items 开始时 startVoicing：还没配的镜在后台配，不等它就去搜图（配音只看分镜文字和音色，搜图只看物品，互不依赖）。
 * - hd_tts 调 voiceNow：先等后台那一批（同一镜不会配两次），再补剩下的；最多等 waitMs，没配完返回、后台接着配，下次再调接着等。
 * - 一批配完就写时间轴并通知平台：网页的口播轨换成真实配音，分镜时长和左侧文稿换成真实时间。
 * 同一时刻只有一批在跑，tts.json 只有它在写。碰到余额不足这一批就停，不再发起新的配音。
 */
import { notifyFlowProjectUpdated } from 'huasheng-flow-sdk'
import { noteBalance, type Halt } from './balance.ts'
import { FILES, writeJson } from './files.ts'
import { speak as gatewaySpeak } from './gateway.ts'
import { checkedPlan, type Plan, type Shot, type Voice } from './plan.ts'
import { pool } from './pool.ts'
import { currentTimeline, loadTts, saveTts, shotSha } from './project.ts'
import type { ShotAudio } from './timing.ts'
import { saveVoice as gatewaySave, uploadFresh, VoiceExpiredError } from './voice-asset.ts'

export interface VoiceRun {
  failed: Array<{ shot: string; error: string }>
  /** 余额不足时的原因：这一批已经停下。 */
  balance?: string
}

/** 换掉合成和转存（测试用）。 */
export interface VoiceDeps {
  speak?: (text: string, voice: Voice) => Promise<Omit<ShotAudio, 'sha'>>
  save?: (a: ShotAudio) => Promise<ShotAudio>
  notify?: () => Promise<void>
}

/** 后台一批最多跑多久：长稿也够配完；工具那边各自按自己的预算等。 */
const RUN_MS = 10 * 60_000

let inflight: Promise<VoiceRun> | undefined
let progressNow = { done: 0, total: 0 }

/** 还要配音（或配音地址快过期要重传）的镜。 */
export function shotsToVoice(plan: Plan, force = false): Shot[] {
  if (plan.voiceover_url || !plan.voice) return []
  const cache = loadTts()
  return plan.shots.filter((s) => force || cache[s.id]?.sha !== shotSha(s, plan.voice!) || !uploadFresh(cache[s.id]!))
}

export const voicingInFlight = () => !!inflight
export const voicingProgress = () => ({ ...progressNow })

async function run(plan: Plan, force: boolean, deps: VoiceDeps): Promise<VoiceRun> {
  const voice = plan.voice!
  const speak = deps.speak ?? ((text: string, v: Voice) => gatewaySpeak(text, v))
  const save = deps.save ?? ((a: ShotAudio) => gatewaySave(a))
  const cache = loadTts()
  const jobs = shotsToVoice(plan, force)
  const failed: VoiceRun['failed'] = []
  const halt: Halt = {}
  progressNow = { done: 0, total: jobs.length }
  await pool(jobs, 6, Date.now() + RUN_MS, async (s) => {
    try {
      const sha = shotSha(s, voice)
      const synth = async () => {
        cache[s.id] = { sha, ...(await speak(s.speak || s.text, voice)) }
        saveTts(cache)
      }
      const fresh = force || cache[s.id]?.sha !== sha
      if (fresh) await synth()
      try {
        cache[s.id] = await save(cache[s.id]!)
      } catch (e) {
        // 旧项目的临时配音地址过期了：这一镜重新配音再存（只重配这一镜）
        if (fresh || !(e instanceof VoiceExpiredError)) throw e
        await synth()
        cache[s.id] = await save(cache[s.id]!)
      }
      saveTts(cache)
    } catch (e) {
      if (!noteBalance(halt, e)) failed.push({ shot: s.id, error: e instanceof Error ? e.message : String(e) })
    }
    progressNow = { ...progressNow, done: progressNow.done + 1 }
  }, halt)
  return { failed, ...(halt.balance ? { balance: halt.balance } : {}) }
}

/** 开一批（调用方保证此刻没有在跑的）；配完写时间轴、通知平台。 */
function launch(plan: Plan, force: boolean, deps: VoiceDeps): Promise<VoiceRun> {
  const p: Promise<VoiceRun> = run(plan, force, deps).then(async (r) => {
    try {
      // 按最新的 plan 算：配音期间 plan 改过，就等下一批
      const tl = currentTimeline(checkedPlan().plan)
      writeJson(FILES.timeline, tl)
      await (deps.notify ?? notifyFlowProjectUpdated)().catch(() => {})
    } catch {}
    return r
  })
  inflight = p.finally(() => {
    if (inflight === tracked) inflight = undefined
  })
  const tracked = inflight
  return p
}

/** 后台开始配音（不等）。已经在配、上传了口播、没有要配的镜时不开，返回 false。 */
export function startVoicing(plan: Plan, deps: VoiceDeps = {}): boolean {
  if (inflight || !shotsToVoice(plan).length) return false
  void launch(plan, false, deps)
  return true
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, Math.max(0, ms)))

/** 等 p 最多到 deadline，期间每 2 秒报一次进度。没等到返回 undefined（后台照常跑）。 */
async function waitFor(p: Promise<VoiceRun>, deadline: number, onProgress?: (done: number, total: number) => Promise<void>): Promise<VoiceRun | undefined> {
  for (;;) {
    const left = deadline - Date.now()
    if (left <= 0) return undefined
    const r = await Promise.race([p.then((x) => ({ x })), sleep(Math.min(2000, left)).then(() => undefined)])
    if (r) return r.x
    await onProgress?.(progressNow.done, progressNow.total)
  }
}

/**
 * hd_tts 用：先等后台那一批，再补当前 plan 还没配好的镜（force 时全部重配）。
 * waiting 为 true 表示没等完（后台接着配，再调一次接着等）。
 */
export async function voiceNow(
  plan: Plan, opts: { force?: boolean; waitMs: number; onProgress?: (done: number, total: number) => Promise<void> }, deps: VoiceDeps = {},
): Promise<VoiceRun & { waiting: boolean }> {
  const deadline = Date.now() + opts.waitMs
  if (inflight) {
    const r = await waitFor(inflight, deadline, opts.onProgress)
    if (!r) return { failed: [], waiting: true }
    if (r.balance) return { ...r, waiting: false }
  }
  if (!opts.force && !shotsToVoice(plan).length) return { failed: [], waiting: false }
  const r = await waitFor(launch(plan, !!opts.force, deps), deadline, opts.onProgress)
  return r ? { ...r, waiting: false } : { failed: [], waiting: true }
}
