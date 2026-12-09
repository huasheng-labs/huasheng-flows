/**
 * flow server：从夯到拉流程的模型工具 + hook 工具。项目数据在 provider.ts（另一个进程），两边只通过项目目录里的文件交换状态。
 * 流程见 agents/main.md；plan.json 格式见 skills/tier-list/SKILL.md。
 */

import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { registerVoicePicker, type Voice as PickerVoice } from '@huasheng-labs/voice-picker'
import { listVoices as listOfficialVoices, notifyFlowProjectUpdated } from 'huasheng-flow-sdk'
import { z } from 'zod'
import { alignShots, asrMs, formatAsr, type AsrResult } from './lib/align.ts'
import { BALANCE_NEXT, isBalanceError, noteBalance, type Halt } from './lib/balance.ts'
import { coverSettled, makeCover } from './lib/cover.ts'
import { estimateMessage, roughCost } from './lib/estimate.ts'
import { pool } from './lib/pool.ts'
import { shotsToVoice, startVoicing, voiceNow, voicingInFlight } from './lib/voicing.ts'
import { narrationCopy, refreshMedia, withPlay } from './lib/media-refresh.ts'
import { exists, FILES, readJson, writeFile, writeJson } from './lib/files.ts'
import { uploadFresh } from './lib/voice-asset.ts'
import { transcribe } from './lib/gateway.ts'
import { loadImages, N_CANDS, recordUntil, runCands, runCandsAll, runSheets, saveImages, searchCands, verifyPicks } from './lib/images.ts'
import { framesPage } from './lib/pages.ts'
import { checkedPlan, lint, loadPlan } from './lib/plan.ts'
import { alignSha, boardData, checkImages, currentTimeline, loadAlign, loadRender, loadTts, saveAlign, saveTts, shotSha, status, usesTextCard } from './lib/project.ts'
import { confirmVoice, currentVoice, currentVoiceName } from './lib/voice-choice.ts'
import { recordingShas, render } from './lib/render.ts'
import { research } from './lib/research.ts'
import { genWriteBlocked } from './lib/guard.ts'
import { placeAnchor } from './lib/timing.ts'
import { NEW_CARD_NEXT, needsNewCard, registerPickCard } from './lib/pick-card.ts'

/** 工具 handler 的上下文里用到的部分（@modelcontextprotocol/server 的 ServerContext）。 */
type ToolExtra = {
  mcpReq: {
    signal: AbortSignal
    _meta?: Record<string, unknown>
    notify: (notification: { method: string; params?: Record<string, unknown> }) => Promise<void>
  }
}
type Annotations = { readOnlyHint?: boolean }

/** 工具在 createServer 里统一注册（serveStdio 按连接调用工厂）。 */
const registrations: Array<(server: McpServer) => void> = []

/** 模型工具：返回值以 JSON 交给模型（同时作为 structuredContent），抛错时模型看到错误信息。 */
function modelTool<S extends z.ZodRawShape>(
  name: string,
  config: { title: string; description: string; inputSchema: S; annotations?: Annotations },
  handler: (args: z.infer<z.ZodObject<S>>, extra: ToolExtra) => Promise<Record<string, unknown>>
): void {
  registrations.push((server) =>
    server.registerTool(name, { ...config, inputSchema: z.object(config.inputSchema) }, (async (args: z.infer<z.ZodObject<S>>, extra: ToolExtra) => {
      try {
        const data = await handler(args, extra)
        return { content: [{ type: 'text' as const, text: JSON.stringify(data) }], structuredContent: data }
      } catch (err) {
        const text = err instanceof Error ? err.message : String(err)
        return { isError: true, content: [{ type: 'text' as const, text: isBalanceError(err) ? `${text}\n${BALANCE_NEXT}` : text }] }
      }
    }) as never)
  )
}

async function progress(extra: ToolExtra, done: number, total: number | undefined, message: string): Promise<void> {
  const token = extra.mcpReq._meta?.progressToken
  if (token !== undefined)
    await extra.mcpReq.notify({ method: 'notifications/progress', params: { progressToken: token, progress: done, ...(total !== undefined ? { total } : {}), message } }).catch(() => {})
}

/** 并发跑，最多 n 个同时进行；过了 deadline 不再开新的。 */

/** 通知平台重读快照（项目文件改了，网页才会变）；被拒时返回原因交给模型，不吞掉。 */
const notifySnapshot = () =>
  notifyFlowProjectUpdated().then(
    () => undefined,
    (e: unknown) => (e instanceof Error ? e.message : String(e))
  )

/** 留出余量，不撞平台 120 秒的单次调用上限。 */
const BUDGET_MS = 90_000

/** 用户换成的「可抠(未试)」图真抠后抠坏了，改用卡片显示：告诉 Agent 一声，交付时转告用户。 */
const cardedNote = (names: string[]) => `这些物品换成的图抠不干净，已改用卡片显示：${names.join('、')}；用户在意的话请他换一张标「透明图 / 已抠图」的`

modelTool(
  'hd_status',
  { title: '查看项目进度', description: '查看项目进度：稿子、plan、配音、物品图、成片各到了哪一步，以及下一步该做什么', inputSchema: {}, annotations: { readOnlyHint: true } },
  async () => {
    const s = status(recordingShas(), voicingInFlight())
    // 用户建项目时选的音色平台只给 id：对出名字一起告诉模型，开选音色卡前好告诉用户「现在用的是 X」
    const name = await currentVoiceName().catch(() => undefined)
    return name ? { ...s, summary: `${s.summary}；音色 ${name}` } : s
  }
)

modelTool(
  'hd_research',
  {
    title: '查资料',
    description:
      '联网查资料（官方 web_search 网页搜索，屏蔽百家号，按网址去重累积进 exec/research.md）。题目涉及真人、某次活动、当年产品时必须先查；查完用 Read 读 exec/research.md。一次可给多条搜索词，并发搜',
    inputSchema: {
      queries: z.array(z.string().min(1)).min(1).max(8).describe('搜索词，每条不超过 20 个字，带活动名和年份，不写评语'),
      days: z.number().int().min(1).max(3650).optional().describe('只要最近 N 天发布的网页；时效性题目一定要给，活动刚过去用 30~45'),
      since: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('起始日期 YYYY-MM-DD（查往年某一届时用）'),
      until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('截止日期 YYYY-MM-DD'),
      top_k: z.number().int().min(1).max(20).optional().describe('每条词取几条结果，缺省 8'),
      sites: z.array(z.string()).optional().describe('只搜这些站点，如 ["weibo.com"]'),
      reset: z.boolean().optional().describe('清空之前查到的资料重来；缺省累积'),
    },
  },
  async (args, extra) => {
    const r = await research(args, extra.mcpReq.signal)
    return r.searched.some((x) => x.error && isBalanceError(x.error)) ? { ...r, stopped: 'balance', next: BALANCE_NEXT } : r
  }
)

modelTool(
  'hd_lint',
  { title: '检查分镜方案', description: '校验 plan.json：和 script.md 口播稿逐字一致、物品与档位、show / place 事件等。改完 plan 都要跑，零错误才往下走。零错误时把分镜交给网页（每镜一个生成中的占位，网页进入编辑页）', inputSchema: {} },
  async () => {
    const plan = loadPlan()
    const { errors, warnings } = lint(plan)
    // 分镜定了就交骨架：网页进编辑页，用户看到全部分镜在生成中
    const rejected = errors.length ? undefined : await notifySnapshot()
    return { ok: errors.length === 0, errors, warnings, items: plan.items.length, shots: plan.shots.length, ...(rejected ? { rejected } : {}) }
  }
)

modelTool(
  'hd_tts',
  {
    title: '配音',
    description:
      '给 plan.json 的每一镜配音（音色取 plan.voice），算出时间轴：每镜时长、物品亮相 / 落位时刻、字幕。hd_items 搜图时已经在后台同时配音，这里先等那一批再补剩下的，多半几秒就返回。已配好的镜不重配（改了文字、speak 或音色的镜会重配）。一次最多等约 90 秒，没配完返回 partial，再调一次接着等',
    inputSchema: { force: z.boolean().optional().describe('全部重配') },
  },
  async ({ force }, extra) => {
    const { plan, warnings } = checkedPlan()
    if (plan.voiceover_url) throw new Error('plan.json 写了 voiceover_url（用户上传的口播）：用 hd_align，不用 hd_tts')
    const voice = plan.voice
    if (!voice) throw new Error('plan.json 还没有 voice：先调 show_voice_picker 让用户选音色（确认后会自动写进 plan.json）')
    // 搜图时已经在后台开配的话，这里先等那一批（不会重配），再补剩下的
    const run = await voiceNow(plan, { force, waitMs: BUDGET_MS, onProgress: (d, t) => progress(extra, d, t, `配音 ${d}/${t}`) })
    const failed = run.failed
    const cache = loadTts()
    const left = plan.shots.filter((s) => cache[s.id]?.sha !== shotSha(s, voice) || !uploadFresh(cache[s.id]!)).map((s) => s.id)
    if (run.balance) return { stopped: 'balance', error: run.balance, voiced: plan.shots.length - left.length, left, failed, next: BALANCE_NEXT }
    if (left.length) return { partial: true, voiced: plan.shots.length - left.length, left, failed, next: run.waiting ? '还在后台配，再调一次 hd_tts 接着等（不会重配）' : failed.length ? '看 failed 的原因；再调一次 hd_tts 只补没配好的镜' : '再调一次 hd_tts 接着配' }
    const tl = currentTimeline(plan)
    writeJson(FILES.timeline, tl)
    // 配音好了：网页的口播轨换成真实配音，分镜时长和左侧文稿换成真实时间
    const rejected = await notifySnapshot()
    const noSrt = plan.shots.filter((s) => !s.speak && !cache[s.id]!.cues.length).map((s) => s.id)
    return {
      ...(rejected ? { rejected } : {}),
      total_seconds: tl.total,
      shots: tl.shots.map((s) => ({ id: s.id, seconds: s.dur })),
      items: tl.items.map((it) => ({ id: it.id, show: it.show, land: it.land })),
      warnings: [
        ...warnings,
        ...tl.warnings,
        ...(noSrt.length ? [`这些镜 tts 没返回字幕时间，字的时刻按字数均分（亮相 / 落位可能差一点）：${noSrt.join('、')}`] : []),
      ],
    }
  }
)

type AsrCache = { url: string; result: AsrResult }
const loadAsr = (url: string): AsrResult | undefined => {
  const c = readJson<AsrCache>(FILES.asr)
  return c?.url === url ? c.result : undefined
}

modelTool(
  'hd_asr',
  {
    title: '转写口播',
    description:
      '转写用户上传的口播音频（http(s) 地址；本地文件先用 oss_upload_presign 上传）：返回全文和分句时刻，同时写进 exec/asr.txt。拿到后按转写全文写 script.md 的「## 口播稿」：只改转写错的字（人名、品牌、档名，例如把听成「哈」的「夯」改回「夯」），一字换一字，不增删内容；把地址写进 plan.json 的 voiceover_url。转写结果（gen/asr.json）不能手改，改稿子就行，hd_align 会按位置对上。同一地址只转写一次',
    inputSchema: {
      url: z.string().url().describe('口播音频地址'),
      force: z.boolean().optional().describe('重新转写'),
    },
  },
  async ({ url, force }, extra) => {
    let r = force ? undefined : loadAsr(url)
    if (!r) {
      await progress(extra, 0, 1, '转写口播')
      r = await transcribe(url, extra.mcpReq.signal)
      writeJson(FILES.asr, { url, result: r } satisfies AsrCache)
    }
    if (!r.text.trim()) throw new Error('音频里没识别出语音（纯音乐或静音）：请用户换一段带中文口播的音频')
    writeFile(FILES.asrTxt, formatAsr(url, r))
    return {
      seconds: Math.round(asrMs(r) / 100) / 10,
      text: r.text,
      utterances: r.utterances.map((u) => ({ s: u.start_time, e: u.end_time, text: u.text })),
      next: '按 text 写 script.md 的「## 口播稿」，写音频里实际说的话：转写认错的人名、品牌、档名（如「夯」被认成「哈」「嘻哈」）在稿子里改正，一字换一字，不增删；plan.json 写 voiceover_url（不用写 voice），分镜后跑 hd_align',
    }
  }
)

modelTool(
  'hd_align',
  {
    title: '对齐口播',
    description:
      '把 plan.voiceover_url 那段上传口播对到各镜：每镜在音频里的起止（切点落在两句之间的停顿里）、字幕、物品亮相 / 落位时刻，算出时间轴（作用同 hd_tts）。各镜文字连起来要和音频说的一致；稿子改正的转写错字按位置对上、用转写里那个字的时刻。返回的 diffs 逐条列出稿子和转写不一致的地方（「稿子←转写 时刻」），核对一遍改得对不对',
    inputSchema: {},
  },
  async (_args, extra) => {
    const { plan, warnings } = checkedPlan()
    const url = plan.voiceover_url
    if (!url) throw new Error('plan.json 没有 voiceover_url：用户上传了口播才用 hd_align，否则用 hd_tts')
    let r = loadAsr(url)
    if (!r) {
      await progress(extra, 0, 1, '转写口播')
      r = await transcribe(url, extra.mcpReq.signal)
      writeJson(FILES.asr, { url, result: r } satisfies AsrCache)
      writeFile(FILES.asrTxt, formatAsr(url, r))
    }
    const a = alignShots(plan.shots, r)
    if (a.ratio < 0.7)
      throw new Error(`分镜文字只有 ${Math.round(a.ratio * 100)}% 的字能在音频里对上：script.md / shots 要按 exec/asr.txt 里音频实际说的写`)
    // 落位词落在一长串对不上的字里，时刻是均分出来的，不能拿来卡落位
    const tiers = new Map(plan.items.map((it) => [it.id, it.tier]))
    const weakPlace: string[] = []
    plan.shots.forEach((s, si) => {
      const w = a.shots[si]!.weak
      for (const e of s.events ?? []) {
        if (e.do !== 'place') continue
        const anchor = placeAnchor(s.text, e.at, tiers.get(e.item) ?? '')
        if (!anchor) continue
        const span = [...anchor.word].map((c, k) => (/[\p{L}\p{N}]/u.test(c) ? w[anchor.pos + k] : undefined)).filter((x) => x !== undefined)
        if (span.length && span.every(Boolean))
          weakPlace.push(`镜 ${s.id}：${e.item} 的落位词「${anchor.word}」在音频里对不上（见 warnings 里这一镜），落位时刻不可靠：按 exec/asr.txt 把这一镜改成音频实际说的，或给 place 写一个听得清的词作 at`)
      }
    })
    if (weakPlace.length) throw new Error([...weakPlace, ...a.warnings].join('\n'))
    const sh = alignSha(plan)
    // 快照不能直接用用户给的地址（会过期）：存一份本地副本，上传一份给快照用，过期前 hd_render 会从副本重传
    await progress(extra, 0, 1, '保存口播音频')
    const prevAlign = loadAlign()
    const play = await narrationCopy(url, prevAlign?.url === url ? prevAlign.play : undefined, extra.mcpReq.signal)
    saveAlign(
      withPlay(
        {
          sha: sh,
          url,
          ratio: a.ratio,
          total: a.total,
          shots: Object.fromEntries(
            a.shots.map((s) => [s.id, { sha: sh, url, ms: s.ms, cues: s.cues, offset: s.offset, chars: s.chars, speechEnd: s.speechEnd }])
          ),
        },
        play
      )
    )
    const noWords = r.utterances.every((u) => !u.words?.length)
    const tl = currentTimeline(plan)
    writeJson(FILES.timeline, tl)
    const rejected = await notifySnapshot()
    return {
      ...(rejected ? { rejected } : {}),
      matched: a.ratio,
      audio_seconds: Math.round(a.total / 100) / 10,
      total_seconds: tl.total,
      shots: tl.shots.map((s) => ({ id: s.id, from: s.offset, seconds: s.dur })),
      items: tl.items.map((it) => ({ id: it.id, show: it.show, land: it.land })),
      diffs: a.diffs.slice(0, 60).map((d) => `${d.shot} ${d.script || '（稿子没有）'}←${d.heard || '（没听到）'} ${d.at}s`),
      warnings: [
        ...warnings,
        ...a.warnings,
        ...tl.warnings,
        ...(a.diffs.length > 60 ? [`稿子和转写有 ${a.diffs.length} 处不一致，diffs 只列了前 60 处`] : []),
        ...(a.ratio < 0.95 ? [`有 ${Math.round((1 - a.ratio) * 100)}% 的字和转写不一样：核对 diffs，确认都是改正的转写错字`] : []),
        ...(noWords ? ['转写里没有逐字时间（gen/asr.json 被改过，或转写没返回）：字的时刻按句内均分，落位会偏；用 hd_asr 的 force 重新转写'] : []),
      ],
    }
  }
)

modelTool(
  'hd_items',
  {
    title: '搜图抠图',
    description: `给物品搜图（每个 ${N_CANDS} 张，按 plan 的 query；写了 image 就用自备图；同时在后台给还没配音的镜配音），在浏览器里自动抠图、打分、选一张，画成联系表 exec/qa/items-<n>.png（每个物品一行，红框是选中的）。返回后必须用 Read 逐页看联系表，按 items.md 的清单逐个检查。已有候选的物品不重搜；force 只重搜 only 点名的物品（不带 only 时跳过人工选过图的）`,
    inputSchema: {
      only: z.array(z.string()).optional().describe('只处理这些物品 id'),
      force: z.boolean().optional().describe('重新搜图（改了 query 以后用，配合 only）'),
    },
  },
  async ({ only, force }, extra) => {
    const { plan } = checkedPlan()
    const ids = new Set(plan.items.map((it) => it.id))
    const unknown = (only ?? []).filter((id) => !ids.has(id))
    if (unknown.length) throw new Error(`plan 里没有这些物品：${unknown.join('、')}`)
    const sel = only ? new Set(only) : undefined
    const images = loadImages()
    const skipped: string[] = []
    const targets = plan.items.filter((it) => {
      if (sel && !sel.has(it.id)) return false
      if (it.card === 'text') return false
      const m = images[it.id]
      if (!force && m?.cands.length) return false
      if (force && !sel && m?.picked) {
        skipped.push(it.id)
        return false
      }
      return true
    })
    // 配音和搜图互不依赖：有音色（建项目时选的，或用户在卡片里确认过）就在后台同时配
    const confirmed = !!plan.voice || !!plan.voiceover_url
    const voicing = (confirmed && startVoicing(plan)) || voicingInFlight()
    const empty: Array<{ item: string; error: string }> = []
    const halt: Halt = {}
    let n = 0
    await pool(targets, 6, Date.now() + 60_000, async (it) => {
      try {
        const cands = await searchCands(it, extra.mcpReq.signal)
        if (!cands.length) {
          // 记下「搜过、没有图」：改 query 重搜还是没有，出片时这个物品退回文字卡片
          images[it.id] = { query: it.query ?? it.image ?? '', cands: [], pick: 0 }
          throw new Error('搜图没结果：换 query 后 only + force 重搜；还是没有就向用户要图，不要图的话出片时用文字卡片')
        }
        images[it.id] = { query: it.query ?? it.image ?? '', cands, pick: 0 }
      } catch (e) {
        if (!noteBalance(halt, e)) empty.push({ item: it.id, error: e instanceof Error ? e.message : String(e) })
      }
      n++
      await progress(extra, n, targets.length + 1, `搜图 ${n}/${targets.length}`)
    }, halt)
    saveImages(images)
    // 余额不足：搜到的先存着，不再录联系表（录制也扣花生米）；继续时已有候选的物品不重搜
    if (halt.balance) {
      const pending = targets.filter((it) => !images[it.id]?.cands.length).map((it) => it.id)
      return { stopped: 'balance', error: halt.balance, searched: targets.length - pending.length, left: pending, failed: empty, next: BALANCE_NEXT }
    }
    const sheets = await runSheets(plan, images, extra.mcpReq.signal)
    saveImages(images)
    const voiceNext = !confirmed ? '；先调 show_voice_picker 让用户确认音色，再调 hd_tts 配音' : voicing || shotsToVoice(plan).length ? '；配图处理完、出选图卡之前调 hd_tts 取配音结果（配音在后台同时进行）' : ''
    return {
      ...report(plan, images),
      searched: targets.length,
      failed: empty,
      skipped_picked: skipped,
      sheets,
      ...(voicing ? { voicing: 'background' } : {}),
      next: (needsNewCard() ? `用 Read 看 sheets 里的每一页联系表，逐行检查；${NEW_CARD_NEXT}` : '用 Read 看 sheets 里的每一页联系表，逐行检查；要换图用 hd_pick') + voiceNext,
    }
  }
)

function report(plan: ReturnType<typeof loadPlan>, images: ReturnType<typeof loadImages>) {
  const rows = plan.items.map((it) => {
    if (usesTextCard(it, images)) return { id: it.id, name: it.name, tier: it.tier, cut: 'none', text_card: true }
    const m = images[it.id]
    if (!m) return { id: it.id, name: it.name, missing: true }
    const c = m.cands[m.pick]
    return {
      id: it.id,
      name: it.name,
      tier: it.tier,
      pick: m.pick,
      cut: c?.mode,
      cands: m.cands.map((x, i) => `#${i} ${x.error ? '加载失败' : x.untested && x.mode === 'flat' ? '可抠(未试)' : x.why ? `none←${x.why}` : x.mode} ${x.score ?? ''} ${x.title ?? ''}`.trim()),
    }
  })
  const cards = rows.filter((r) => 'cut' in r && r.cut === 'none').length
  const style = plan.card_style ?? 'auto'
  const allCards = style === 'all' || (style === 'auto' && cards * 2 >= plan.items.length)
  return { items: rows, card_note: `卡片 ${cards}/${plan.items.length}：${allCards ? '整片统一显示成卡片' : '透明图和卡片各按各的'}（plan 的 card_style 可改）` }
}

modelTool(
  'hd_pick',
  {
    title: '改选配图',
    description: '改选物品图（序号见联系表每张下方的 #序号）：只记下选择，不重画联系表（几秒就返回）。改选过的物品打上标记，全量 force 重搜不会冲掉。改完要给用户看就出 hd_pick_card；要自己看抠图效果用 hd_cands 或 hd_preview',
    inputSchema: { picks: z.array(z.object({ item: z.string(), index: z.number().int().min(0) })).min(1) },
  },
  async ({ picks }) => {
    const { plan } = checkedPlan()
    const images = loadImages()
    for (const p of picks) {
      const m = images[p.item]
      if (!m) throw new Error(`${p.item} 还没有候选：先跑 hd_items`)
      if (p.index >= m.cands.length) throw new Error(`${p.item} 只有 ${m.cands.length} 张候选（#0~#${m.cands.length - 1}）`)
      if (m.cands[p.index]!.error) throw new Error(`${p.item} #${p.index} 加载失败，不能选`)
      m.pick = p.index
      m.picked = true
    }
    saveImages(images)
    const changed = picks.map((p) => {
      const c = images[p.item]!.cands[p.index]!
      const label = c.untested && c.mode === 'flat' ? '可抠(未试)，出片前会真抠一次' : c.mode ?? ''
      return `${plan.items.find((it) => it.id === p.item)?.name ?? p.item} → #${p.index} ${label}`.trim()
    })
    return { ...report(plan, images), changed, next: '配图都定了就出 hd_pick_card 给用户确认；要看某个物品的大图用 hd_cands' }
  }
)

modelTool(
  'hd_cands',
  {
    title: '候选图拼图',
    description: '给用户复选：把一个物品的几张候选画成大图拼图（左上角大号序号就是 hd_pick 的序号，当前选中的描红框），返回的 show 是现成的图片 Markdown，原样贴进回复给用户（不要自己重抄地址），附一句每张的区别，请用户回复序号',
    inputSchema: {
      item: z.string(),
      show: z.array(z.number().int().min(0)).optional().describe('只放你筛过、认为能用的几张（序号不变）；不给就全放'),
    },
  },
  async ({ item, show }, extra) => {
    const { plan } = checkedPlan()
    const it = plan.items.find((x) => x.id === item)
    if (!it) throw new Error(`plan 里没有物品 ${item}`)
    const m = loadImages()[item]
    if (!m) throw new Error(`${item} 还没有候选：先跑 hd_items`)
    const idx = (show ?? m.cands.map((_, i) => i)).filter((i) => i < m.cands.length && !m.cands[i]!.error)
    if (!idx.length) throw new Error(`${item} 没有可展示的候选`)
    const sheet = await runCands(it, m, idx, extra.mcpReq.signal)
    // 地址带签名，模型重抄容易抄错：给现成的 Markdown，让它原样贴
    return { ...sheet, shown: idx, show: `![${it.name} 候选](${sheet.url})` }
  }
)

modelTool(
  'hd_cands_all',
  {
    title: '全部候选总览',
    description:
      '备用：卡片出不来时才用（平时用 hd_pick_card）。全部物品候选的总拼图（出片前给用户做固定确认）：每行一个物品，当前选用的那张固定在第一格（粗红框 + 「选用 #序号」），其余格子标原始候选序号。生成 exec/qa/cands_all.png，返回的 show 原样贴进回复给用户（不要自己重抄地址），请用户回「物品名 + 序号」换图或回「确认」进入出片',
    inputSchema: {},
  },
  async (_args, extra) => {
    const { plan } = checkedPlan()
    const images = loadImages()
    const rows = plan.items.filter((it) => images[it.id]?.cands.length)
    const missing = plan.items.filter((it) => !images[it.id]?.cands.length).map((it) => it.id)
    const sheet = await runCandsAll(plan, images, extra.mcpReq.signal)
    return {
      ...sheet,
      show: `![全部候选](${sheet.url})`,
      items: rows.map((it) => ({ id: it.id, name: it.name, tier: it.tier, pick: images[it.id]!.pick })),
      ...(missing.length ? { warnings: [`这些物品还没有候选图，拼图里没有：${missing.join('、')}`] } : {}),
      next: '配图确认优先用 hd_pick_card（用户点图选择）；只在卡片出不来时才把这张拼图发给用户，用户改选后用 hd_pick 再调一次 hd_cands_all，确认后直接 hd_render',
    }
  }
)

modelTool(
  'hd_preview',
  {
    title: '画面自查',
    description:
      '截取成片画面自查（不出片，也不发给用户确认）：缺省每个物品亮相后 0.8s、落位后 0.5s 和片尾各一格，排成 exec/qa/frames-<n>.png。返回后用 Read 看图：物品在不在对的档、字幕对不对，有问题自己改。配图给用户确认用 hd_cands_all',
    inputSchema: { times: z.array(z.number().min(0)).max(48).optional().describe('自定义截图时刻（全片秒）') },
  },
  async ({ times }, extra) => {
    const { plan } = checkedPlan()
    if (needsNewCard()) throw new Error(`还不能自查：${NEW_CARD_NEXT}`)
    const tl = currentTimeline(plan)
    const images = loadImages()
    checkImages(plan, images)
    const carded = await verifyPicks(plan, images, extra.mcpReq.signal)
    const D = boardData(plan, tl, images)
    const tiers = plan.tiers.map((t) => t.name)
    let frames: Array<{ t: number; label: string }>
    if (times?.length) frames = times.map((t) => ({ t: Math.min(t, tl.total), label: `${t.toFixed(1)}s` }))
    else {
      frames = []
      for (const it of tl.items) {
        if (it.show !== undefined && (it.fly ?? 1e9) - it.show > 0.9) frames.push({ t: it.show + 0.8, label: `${(it.show + 0.8).toFixed(1)}s ${it.name} 亮相` })
        if (it.land !== undefined) frames.push({ t: it.land + 0.5, label: `${(it.land + 0.5).toFixed(1)}s ${it.name} → ${tiers[it.tier]}` })
      }
      frames.push({ t: tl.total - 0.1, label: `${(tl.total - 0.1).toFixed(1)}s 片尾` })
      frames.sort((a, b) => a.t - b.t)
    }
    const pages: Array<typeof frames> = []
    for (let i = 0; i < frames.length; i += 24) pages.push(frames.slice(i, i + 24))
    const sheets = await Promise.all(
      pages.map(async (fs, i) => {
        const p = framesPage(D, fs)
        const file = `${FILES.qa}/frames-${i + 1}.png`
        const r = await recordUntil<{ errors: string[] }>(p.html, p.w, p.h, 'boot', file, extra.mcpReq.signal)
        return { file, url: r.url, frames: fs.map((f) => f.label), errors: r.data.errors }
      })
    )
    return { total_seconds: tl.total, sheets, ...(carded.length ? { warnings: [cardedNote(carded)] } : {}) }
  }
)

modelTool(
  'hd_render',
  {
    title: '录制成片',
    description:
      '出片：按 ≤40s 分段录制画面（后台进行），录好的段连同口播、音效、BGM 发布成成片，前端可预览和导出。每次最多等约 90 秒：没录完返回 recording，再调一次接着等（不会重录）。只改了一部分时重调，画面没变的段直接复用',
    inputSchema: {
      retry_failed: z.boolean().optional().describe('重录失败的段；每段最多录 2 次，超过的不会再录'),
      accepted_seconds: z.number().positive().optional().describe('实测时长明显偏离目标且用户确认按此长度录制时，传确认的实测秒数'),
    },
  },
  async ({ retry_failed, accepted_seconds }, extra) => {
    const { plan } = checkedPlan()
    if (plan.target_seconds) {
      const measured = currentTimeline(plan).total
      const difference = measured - plan.target_seconds
      if (Math.abs(difference) > Math.max(2, plan.target_seconds * 0.05) && Math.abs(measured - (accepted_seconds ?? 0)) > 0.05) {
        return { status: 'duration_review', target_seconds: plan.target_seconds, total_seconds: measured, difference_seconds: Math.round(difference * 1000) / 1000, next: '把目标、实际时长和差额告诉用户。修改口播后再录制，或在用户接受后把实际秒数作为 accepted_seconds 传回。' }
      }
    }
    if (needsNewCard()) throw new Error(`还不能出片：${NEW_CARD_NEXT}`)
    const carded = await verifyPicks(plan, loadImages(), extra.mcpReq.signal)
    // 交快照前把快过期的配音、上传口播、封面从本地副本重传（隔天再出片时旧地址已过期，会整版被拒）
    const media = await refreshMedia(plan, extra.mcpReq.signal)
    if (media.problems.length) throw new Error(`有素材地址过期、修不了，先处理再出片：\n${media.problems.join('\n')}`)
    const r = await render(plan, {
      retryFailed: !!retry_failed,
      waitMs: BUDGET_MS,
      onProgress: (done, total) => progress(extra, done, total, `录制 ${done}/${total} 段`),
    })
    const all = r.chunks.every((c) => c.status === 'done')
    const failed = r.chunks.filter((c) => c.status === 'failed')
    const broke = failed.some((c) => isBalanceError(c.error))
    // 全部录完时等后台封面做完，成败一起交给模型（出片开始时已在后台开做，这里通常不用等多久）
    const cover = all ? await coverSettled() : {}
    const warnings = [...r.warnings, ...(carded.length ? [cardedNote(carded)] : []), ...('error' in cover && cover.error ? [`封面没做成：${cover.error}。再调一次 hd_cover 重做`] : [])]
    return {
      ...r,
      ...(warnings.length ? { warnings } : {}),
      ...(r.rejected ? { rejected: r.rejected } : {}),
      ...(broke ? { stopped: 'balance' } : {}),
      next: broke
        ? `${BALANCE_NEXT}（录好的段已保存；继续时调 hd_render retry_failed=true，只重录失败的段，余额不足不计入重录次数）`
        : r.rejected
        ? '平台没有采纳这版成片（页面还是上一版）：告诉用户正在修正；按 rejected 里的节点名找到对应素材——voice-<镜> 是配音（hd_tts / hd_align）、P01 这类是画面段（hd_render retry_failed）、bgm 是背景音乐（plan.bgm 换一首）、封面用 hd_cover——修好后再调 hd_render，直到不再返回 rejected'
        : all
        ? '成片已发布，告诉用户可以在编辑页预览和导出'
        : failed.some((c) => c.retryable === false)
          ? '有段已经录失败 2 次，不要再重试：把 error 原样告诉用户，停下来等用户决定'
          : failed.length
            ? '有段录制失败：看 error，能修的修好后 hd_render retry_failed=true（每段最多录 2 次）'
            : '还在录：再调一次 hd_render 接着等',
    }
  }
)

modelTool(
  'hd_cover',
  {
    title: '设置封面',
    description:
      '项目封面（项目列表里显示的图）：出片时会自动用片尾终局画面（物品都落好档）做一张 16:9 横版封面，竖屏片也是横版。用户要换封面时调用：at 传全片秒数，用那一刻的档位板画面；auto=true 改回片尾终局；都不传就按当前画面重做一张。返回的 show 原样贴进回复给用户看封面',
    inputSchema: {
      at: z.number().min(0).optional().describe('用全片第几秒的画面（hd_preview 的截图时刻可以参考）'),
      auto: z.boolean().optional().describe('改回自动：用片尾终局画面'),
    },
  },
  async ({ at, auto }, extra) => {
    const { plan } = checkedPlan()
    if (!loadRender().current) throw new Error('还没出片：先 hd_render，出片时会自动做封面')
    const c = await makeCover(plan, { at: auto ? null : at, force: true }, extra.mcpReq.signal)
    if (!c.url || c.error) throw new Error(`封面没做成：${c.error ?? '没有拿到图片地址'}`)
    // 平台拒收这版快照时（封面读不到、格式不对等）会抛错：把原因交给模型，不吞掉
    const rejected = await notifyFlowProjectUpdated().then(() => undefined, (e: unknown) => (e instanceof Error ? e.message : String(e)))
    const show = `![项目封面](${c.url})`
    if (rejected) return { url: c.url, seconds: c.t, rejected, show, next: '平台没有采纳带这张封面的快照：把 rejected 的原因告诉用户；能按原因修就修好后再调 hd_cover' }
    return { url: c.url, seconds: c.t, auto: c.at === undefined, show, next: '把 show 原样贴进回复给用户看封面（不要自己重抄地址）；项目列表里过一会儿就会换成这张' }
  }
)

modelTool(
  'hd_estimate',
  {
    title: '预估消耗',
    description:
      '告诉用户这个技能的花费和耗时：返回一句可以原样贴给用户的话（message），只写技能详情里的每分钟预估和当前余额，不报这条片子的总价。每个项目的第一条回复就用它，还没有 plan.json 也能调；查过 get_point_balance 后把 total_remain 作为 balance 传进来',
    inputSchema: { balance: z.number().int().nonnegative().optional().describe('get_point_balance 返回的 total_remain') },
  },
  async ({ balance }) => {
    const plan = exists(FILES.plan) ? checkedPlan().plan : undefined
    return { message: estimateMessage(plan, balance), minutes: roughCost(plan).minutes }
  }
)

// 标准音色选择卡（@huasheng-labs/voice-picker）：用户在卡片里试听、确认，确认后写回 plan.json 的 voice。
// 试听用 list_voices 返回的 preview_url（预录样音，不扣花生米），不传 previewVoice，不为了试听调 tts。
registrations.push((server) => {
  const pickerVoices = async (voiceType: 0 | 1): Promise<PickerVoice[]> => {
    const { voices } = await listOfficialVoices({ voice_type: voiceType })
    return voices.map((v) => ({
      name: v.name,
      voice_type: v.voice_type as 0 | 1,
      ...(v.cover ? { cover: v.cover } : {}),
      ...(v.caption ? { caption: v.caption } : {}),
      ...(v.tags ? { tags: v.tags } : {}),
      ...(v.category ? { category: v.category } : {}),
      // preview_url 运行时才有（SDK 0.6.22 的类型里还没补），原样带上让卡片直接播样音
      engines: v.engines.map((e) => ({ voice_id: e.voice_id, ...(e.model_name ? { model_name: e.model_name } : {}), ...('preview_url' in e && e.preview_url ? { preview_url: String(e.preview_url) } : {}) })),
    }))
  }
  registerVoicePicker(server, {
    listPublicVoices: () => pickerVoices(0),
    listClonedVoices: () => pickerVoices(1),
    onConfirm: async ({ voice, engine }) => {
      confirmVoice({ voice_id: engine.voice_id, voice_type: voice.voice_type, ...(voice.name ? { name: voice.name } : {}) })
      // 换了音色，已合成的配音按缓存键（含 voice_id）自然失效：之后 hd_tts 只重配需要重配的镜。
      // 确认后立刻在后台开配，接上后面的搜图和自查
      await notifyFlowProjectUpdated().catch(() => {})
      try {
        startVoicing(checkedPlan().plan)
      } catch {}
      return `已选音色：${voice.name}`
    },
    getCurrentVoice: () => {
      const v = currentVoice()
      return v ? { voice_id: v.voice_id, voice_type: v.voice_type } : null
    },
    // 时间轴里的口播节点不带 volume，卡片上调的音量不会生效，所以关掉音量滑杆；语速默认就不显示（不传 speed）。
    volume: false,
    resourceDomains: ['https://boss.hdslb.com', 'https://jssz-boss.hdslb.com', 'https://i0.hdslb.com'],
    resourceUri: 'ui://tier-list/voice-picker.html',
  })
})

// hook：每轮对话前把项目进度告诉模型（hooks/hooks.json）。visibility ['app']：平台不交给模型
registrations.push((server) =>
  server.registerTool('inject_context', { title: '读取项目进度', inputSchema: z.object({}), _meta: { ui: { visibility: ['app'] } } }, async () => {
    const s = status(recordingShas(), voicingInFlight())
    const output = { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: `从夯到拉项目进度：${s.summary}。下一步：${s.next}` } }
    return { content: [{ type: 'text' as const, text: JSON.stringify(output) }] }
  })
)

// hook：模型写文件 / 跑 shell 之前检查，不让手改 gen/（hooks/hooks.json 的 PreToolUse）。visibility ['app']：平台不交给模型
registrations.push((server) =>
  server.registerTool(
    'guard_gen',
    { title: '检查文件改动', inputSchema: z.object({ path: z.string().optional(), command: z.string().optional() }), _meta: { ui: { visibility: ['app'] } } },
    async ({ path, command }) => {
      const reason = genWriteBlocked({ path, command })
      const output = reason
        ? { decision: 'block', reason, hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }
        : {}
      return { content: [{ type: 'text' as const, text: JSON.stringify(output) }] }
    }
  )
)

registrations.push(registerPickCard)

serveStdio(() => {
  const server = new McpServer({ name: 'tier-list', version: '1.0.0' })
  for (const register of registrations) register(server)
  return server
})
