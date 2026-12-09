/**
 * flow server：给模型用的工具、分镜规划卡片、hook 工具。标准 MCP server，不提供项目数据（项目数据在 provider.ts，是另一个 server）。
 *
 * 流程见 agents/director.md：找新闻 → 选新闻（卡片）→ 写稿 → 分镜（卡片，一句一镜、标明属于哪一段）→ 逐镜配音 → make_visuals 套固定版式录成视频。
 * - 选新闻卡片见 news.ts，分镜规划卡片见 storyboard-card.ts，版式见 visuals.ts，主播署名见 host.ts
 * - 项目数据与网关调用见 project.ts；每次改完 notifyFlowProjectUpdated()，平台去项目数据 server 重读成片：
 *   确认分镜时交出全是 pending 占位的骨架（项目页进入编辑页），之后每配好一镜、每出一镜画面各保存并通知一次
 * - 开发指南见 node_modules/huasheng-flow-sdk/docs/PLUGIN-SPEC.md，SDK 接口见 node_modules/huasheng-flow-sdk/dist/index.d.ts
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { McpServer, type ServerContext, type ToolAnnotations, type ToolCallback } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { notifyFlowProjectUpdated, FlowProjectError, reportProgress } from 'huasheng-flow-sdk'
import { z } from 'zod'
import { type Clip, type Doc, type Outcome, type Part, byClip, FlowCode, clipSeconds, eachLimit, failed, findClip, insertClip, load, mediaUrl, onUpdated, projectDir, recordHtml, round, SCRIPT_FILE, setText, setVisual, SIZE, swapVoice, update, voiceClip } from './project.ts'
import { registerStoryboardCard, type Sentence } from './storyboard-card.ts'
import { registerNewsCard } from './news.ts'
import { type Host, HostSchema, loadPrefs, loadUserHost, savePrefs, saveUserHost, userDirAvailable } from './host.ts'
import { breakLines, COVER_ITEM_MIN, HEADLINE, SUBTITLE } from './lines.ts'
import { WINDOW_WORD } from './sections.ts'
import { chosenVoice, isChosenVoice, isNewsVoice, newsVoiceList, rememberUserSaid, userNamedVoice } from './voices.ts'

/** html-to-video 带回来的页面日志里找排版实测结果（visuals 页面里的 layoutCheckScript 打的）。 */
function layoutProblems(log: unknown[]): string[] {
  for (const e of log) {
    const text = typeof e === 'string' ? e : String((e as { text?: unknown; message?: unknown })?.text ?? (e as { message?: unknown })?.message ?? '')
    const at = text.indexOf('LAYOUT_CHECK ')
    if (at < 0) continue
    try {
      const boxes = JSON.parse(text.slice(at + 13)) as Array<{ box: string; lines: string[]; problems: string[] }>
      return boxes.flatMap((b) => b.problems.map((p) => `${b.box}「${b.lines.join('／')}」${p}`))
    } catch {}
  }
  return []
}
import { type Alt, describeMedia, protectedWords, imageCandidates, poolReady, prepareStoryPool, type ShotMedia, type StoryPool, takeAlt, thumbOf, todayBeijing, videoCandidates, writeClipHtml, writeStoryHtml } from './visuals.ts'
import { withFlowErrors } from './tool-errors.ts'

onUpdated(notifyFlowProjectUpdated)

/** 上报进度：平台收到后给这次调用重新计时，并显示给用户。 */
async function progress(ctx: ServerContext, done: number, total: number, message: string): Promise<void> {
  await reportProgress(ctx, { progress: done, total, message })
}

const ClipId = z.number().int().positive()
const ClipIds = z.array(ClipId).min(1)
const PartSchema = z.union([z.literal('open'), z.literal('close'), z.number().int().positive()])

/** 本项目的署名：项目里有就用项目的，没有再看用户目录里存过的。 */
const currentHost = (doc: Doc): Host | undefined => doc.host ?? loadUserHost()

/** 分镜的段落顺序：open 开头、新闻编号依次不减且每条都有、close 结尾。 */
function checkParts(sentences: Sentence[], stories: number): string | undefined {
  if (stories === 0) return '还没有选定新闻：先 check_news、save_news，等用户选好'
  const parts = sentences.map((s) => s.part)
  if (parts[0] !== 'open') return '第一句要是开场（part "open"）'
  if (parts.at(-1) !== 'close') return '最后一句要是结尾（part "close"）'
  const rank = (p: Part) => (p === 'open' ? 0 : p === 'close' ? stories + 1 : p)
  for (let i = 1; i < parts.length; i++) if (rank(parts[i]!) < rank(parts[i - 1]!)) return `第 ${i + 1} 句的 part 顺序不对：开场 → 新闻 1…${stories} → 结尾`
  const bad = parts.find((p) => typeof p === 'number' && p > stories)
  if (bad !== undefined) return `只选了 ${stories} 条新闻，没有第 ${bad} 条`
  for (let n = 1; n <= stories; n++) if (!parts.includes(n)) return `第 ${n} 条新闻没有对应的句子`
  return undefined
}

/** 只比文字和数字：断句时加减标点、空白不算改稿。 */
const normalize = (t: string) => t.replace(/[\s\p{P}\p{S}]/gu, '')

/** 长度上限（不计标点空白）：整期约 60–90 秒；一句不超过两行字幕；一条新闻不拖沓。 */
export const LIMITS = { total: 420, sentence: 36, story: 100, open: 44, close: 30 }

function checkLength(sentences: Sentence[]): string | undefined {
  const len = (t: string) => normalize(t).length
  const total = sentences.reduce((n, x) => n + len(x.text), 0)
  if (total > LIMITS.total) return `全稿 ${total} 字，超过 ${LIMITS.total} 字（配音会超过 90 秒）。每条新闻压到 2～3 句、${LIMITS.story} 字以内，先改 script.md 再分镜`
  const short = sentences.map((x, i) => [i + 1, len(x.text), x.part] as const).filter(([, n, p]) => typeof p === 'number' && n < 8)
  if (short.length) return `第 ${short.map(([i]) => i).join('、')} 句太短（不到 8 字），画面会一闪而过。和下一句合成一句，比如「先看英伟达，据量子位报道……」`
  const long = sentences.map((x, i) => [i + 1, len(x.text)] as const).filter(([, n]) => n > LIMITS.sentence)
  if (long.length) return `第 ${long.map(([i, n]) => `${i} 句（${n} 字）`).join('、')}超过 ${LIMITS.sentence} 字，字幕会超过两行。在逗号处断开，或者改短`
  const parts = new Map<Part, number>()
  for (const x of sentences) parts.set(x.part, (parts.get(x.part) ?? 0) + len(x.text))
  for (const [p, n] of parts) {
    const max = p === 'open' ? LIMITS.open : p === 'close' ? LIMITS.close : LIMITS.story
    if (n > max) return `${p === 'open' ? '开场' : p === 'close' ? '结尾' : `第 ${p} 条新闻`} ${n} 字，超过 ${max} 字，改短 script.md 再分镜`
  }
  return undefined
}

/** 每句字幕在画面上最多两行：按实际字宽断行，断不好就要改写。 */
function checkSubtitleLines(sentences: Sentence[], doc: Doc): string | undefined {
  const bad = sentences.flatMap((x, i) => { const r = breakLines(x.text, SUBTITLE.em, SUBTITLE.lines, protectedWords(doc)); return 'error' in r ? [`第 ${i + 1} 句「${x.text}」：${r.error}`] : [] })
  return bad.length ? `这些句子的字幕排不好，改 script.md 后重新分镜：${bad.join('；')}` : undefined
}

/** 标的第几条要和讲的是哪条对得上：用来源和关键词核对（口播里要说出来源）。 */
function checkOrder(sentences: Sentence[], doc: Doc): string | undefined {
  const stories = doc.stories ?? []
  const text = (n: number) => normalize(sentences.filter((x) => x.part === n).map((x) => x.text).join(''))
  const score = (t: string, n: number) => {
    const s = stories[n - 1]!
    return (t.includes(normalize(s.source)) ? 2 : 0) + (s.keyword && t.includes(normalize(s.keyword)) ? 1 : 0)
  }
  for (let n = 1; n <= stories.length; n++) {
    const t = text(n)
    const own = score(t, n)
    const other = stories.map((_, k) => k + 1).filter((m) => m !== n).find((m) => score(t, m) > own)
    if (other) return `标为第 ${n} 条的句子讲的像是第 ${other} 条（${stories[other - 1]!.headline}）。part 编号要按选定新闻的顺序：第 ${n} 条是「${stories[n - 1]!.headline}」，按这个顺序写稿和标号`
    if (own === 0) return `标为第 ${n} 条的句子没提到这条新闻的来源「${stories[n - 1]!.source}」：口播里要说出来源，也检查一下 part 编号是不是标错了`
  }
  return undefined
}

const CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']
/**
 * 第 n 条（共 total 条）新闻口播开头可用的过渡词。第一条「先看」，第二条「再看」，最后一条「最后」；
 * 中间的由 agent 挑：数条数的「第三条」，或者「接着看」「随后看」「还有」这类。
 */
export function leadWords(n: number, total: number): string[] {
  if (n === 1) return ['先看']
  if (n === total) return ['最后']
  if (n === 2) return ['再看']
  return [`第${CN[n] ?? n}条`, '接着看', '随后看', '接下来', '还有', '再来看']
}

/** 每条新闻的第一句用过渡词开头，听的人知道换到下一条了。 */
function checkLeads(sentences: Sentence[], doc: Doc): string | undefined {
  const total = doc.stories?.length ?? 0
  const bad: string[] = []
  for (let n = 1; n <= total; n++) {
    const first = sentences.find((x) => x.part === n)
    const ws = leadWords(n, total)
    if (first && !ws.some((w) => normalize(first.text).startsWith(w)))
      bad.push(`第 ${n} 条要用${ws.length > 1 ? `「${ws[0]}」或「${ws[1]}」这类` : `「${ws[0]}」`}开头（现在是「${first.text.slice(0, 12)}…」）`)
  }
  return bad.length ? `每条新闻的第一句用过渡词开头：${bad.join('；')}。先改 script.md 再分镜` : undefined
}

/** 规划的分镜连起来必须和文稿一致；不一致时指出从哪里开始不同。 */
function checkStoryboard(sentences: Sentence[]): string | undefined {
  const doc = load()
  const partErr = checkParts(sentences, doc.stories?.length ?? 0) ?? checkLength(sentences) ?? checkOrder(sentences, doc) ?? checkLeads(sentences, doc) ?? checkSubtitleLines(sentences, doc)
  const opening = sentences.filter((x) => x.part === 'open').map((x) => x.text).join('')
  if (!partErr && doc.column && !normalize(opening).includes(normalize(doc.column))) return `开场要念出封面标题「${doc.column}」，比如「12 月 4 日，${doc.column}，${WINDOW_WORD[doc.window ?? 'day'].now} ${doc.stories?.length ?? 5} 件事」`
  if (partErr) return partErr
  const file = join(projectDir, SCRIPT_FILE)
  if (!existsSync(file)) return `还没有 ${SCRIPT_FILE}：先用 Write 把确定的文稿写进去`
  const script = normalize(readFileSync(file, 'utf-8'))
  const joined = normalize(sentences.map((x) => x.text).join(''))
  if (joined === script) return undefined
  let i = 0
  while (i < joined.length && joined[i] === script[i]) i++
  const around = (t: string) => t.slice(Math.max(0, i - 10), i + 10)
  return `分镜连起来与 ${SCRIPT_FILE} 不一致：文稿此处是「${around(script)}」，分镜里是「${around(joined)}」`
}

/** 每条连接一个 server 实例：工具注册都在这里；项目状态放文件（project.ts），不放在实例上。 */
function createServer(): McpServer {
  const server = new McpServer({ name: 'news-brief', version: '0.1.0' }, { capabilities: { logging: {} } })

  /** 模型工具：返回值以 JSON 交给模型（同时作为 structuredContent），抛错时模型看到错误信息。 */
  function modelTool<S extends z.ZodRawShape>(
    name: string,
    config: { description: string; inputSchema: S; annotations?: ToolAnnotations; _meta?: Record<string, unknown> },
    handler: (args: z.infer<z.ZodObject<S>>, ctx: ServerContext) => Promise<Record<string, unknown>>
  ): void {
    const cb = withFlowErrors(async (args: z.infer<z.ZodObject<S>>, ctx: ServerContext) => {
      const data = await handler(args, ctx)
      return { content: [{ type: 'text' as const, text: JSON.stringify(data) }], structuredContent: data }
    })
    server.registerTool(name, { ...config, inputSchema: z.object(config.inputSchema) }, cb as ToolCallback<z.ZodObject<S>>)
  }

  modelTool(
    'get_project',
    { description: '查看项目现状：标题、音色，以及每个分镜的文案、时长、是否已配音、画面类型', inputSchema: {}, annotations: { readOnlyHint: true } },
    async () => {
      const doc = load()
      const host = currentHost(doc)
      return {
        title: doc.title,
        issue_date: doc.issueDate ?? null,
        host: host ?? null,
        host_saved_for_user: userDirAvailable(),
        section: doc.section ?? null,
        window: doc.window ?? null,
        column: doc.column ?? null,
        accent: doc.accent ?? null,
        news: doc.news ? { plan_id: doc.news.id, decision: doc.news.decision ?? 'pending', candidates: doc.news.items.length } : null,
        stories: (doc.stories ?? []).map((s, i) => ({ no: i + 1, headline: s.headline, source: s.source, published: s.published, image_query: s.image_query, images: doc.storyPools?.[i + 1]?.images.length ?? 0 })),
        voice: doc.voice ?? null,
        script_saved: existsSync(join(projectDir, SCRIPT_FILE)),
        storyboard: doc.storyboard ? { plan_id: doc.storyboard.id, decision: doc.storyboard.decision ?? 'pending' } : null,
        total_seconds: round(doc.clips.reduce((s, c) => s + clipSeconds(c), 0)),
        complete: doc.clips.length > 0 && doc.clips.every(c => c.audio && c.visual),
        incomplete_clip_ids: doc.clips.filter(c => !c.audio || !c.visual).map(c => c.id),
        clips: doc.clips.map((c) => ({ clip_id: c.id, part: c.part, text: c.text, shot: c.shot ?? null, media: describeMedia(c.media), media_reviewed: !!c.reviewed, seconds: clipSeconds(c), voiced: !!c.audio, visual: c.visual?.kind ?? null })),
      }
    }
  )

  registerNewsCard(server, {
    get: () => load().news,
    set: (plan) => update((doc) => { doc.news = plan }),
    confirm: async (plan, st) => {
      await update((doc) => {
        if (doc.news?.decision === 'confirmed' && doc.news.id === plan.id) return
        doc.news = plan
        doc.stories = plan.picks!.map((n) => plan.items[n - 1]!)
        doc.issueDate = todayBeijing()
        doc.section = plan.section
        doc.window = plan.window ?? 'day'
        doc.column = st.column
        doc.accent = st.accent
        if (st.host) doc.host = st.host
        else delete doc.host
        doc.storyPools = {}
        // 新闻换了：旧分镜规划作废
        delete doc.storyboard
      })
      savePrefs({ host: st.host, columns: { [plan.section]: st.column }, accent: st.accent })
    },
    host: () => currentHost(load()),
    lastColumn: (section) => load().column && load().section === section ? load().column : loadPrefs().columns?.[section],
    lastAccent: () => load().accent ?? loadPrefs().accent,
  })

  modelTool(
    'set_host',
    {
      description: '记下主播署名（用户的名字或账号名，可选开场白、结束语），之后每期的口播和片头片尾都带上。用户说「不要署名」时传 clear: true。用户没提就不要调',
      inputSchema: { host: HostSchema.optional(), clear: z.boolean().optional() },
    },
    async ({ host, clear }) => {
      if (!host && !clear) throw new FlowProjectError(FlowCode.BAD_INPUT, '要么传 host，要么传 clear: true')
      const value = clear ? null : host!
      const saved = saveUserHost(value)
      await update((doc) => {
        if (value) doc.host = value
        else delete doc.host
      })
      return { host: value, saved_for_future_projects: saved }
    }
  )

  registerStoryboardCard(server, {
    get: () => load().storyboard,
    set: (plan) =>
      update((doc) => {
        // 第一次确认时按规划建分镜：替换现有的全部分镜，配音与画面一起清掉
        if (plan.decision === 'confirmed' && doc.storyboard?.decision !== 'confirmed') {
          doc.title = plan.title
          // 文案和段落都没变的分镜保留配音和画面，只有变了的要重做
          const old = doc.clips
          doc.clips = []
          for (const s of plan.sentences) {
            const c = insertClip(doc, s.text, s.part)
            if (s.shot) c.shot = s.shot
            const prev = old.find((o) => o.text === s.text && o.part === s.part && !doc.clips.some((x) => x !== c && x.audio && x.audio === o.audio))
            if (prev?.audio) c.audio = prev.audio
            if (prev?.media && prev.shot === c.shot) Object.assign(c, { media: prev.media, alts: prev.alts, look: prev.look, reviewed: prev.reviewed })
            // 新闻画面按这一条的总时长排推近，别的分镜变了就重录
            if (prev?.visual && s.part === 'open') c.visual = prev.visual
          }
        }
        doc.storyboard = plan
      }),
    check: (_title, sentences) => checkStoryboard(sentences),
    clipCount: () => load().clips.length,
  })

  modelTool(
    'synthesize_voices',
    {
      description:
        `给分镜配音，每个分镜单独一段，返回每段时长（秒）。第一次要传 voice：从这几个音色里按这一期挑一个（没有先后，voice_type 都是 0）：${newsVoiceList()}。用户在对话里点名要别的音色时，才用 list_voices 找到它并填 user_named: true。` +
        '换音色时先用新音色给全部分镜重配，全部配成功才换上，有失败就保留原音色和原配音（clip_ids 不生效）。clip_ids 缺省时给所有还没配音的分镜配',
      inputSchema: {
        voice: z
          .object({
            voice_id: z.number().int().describe('音色 id：上面名单里的，或用户点名、list_voices 查到的'),
            voice_type: z.union([z.literal(0), z.literal(1)]).describe('该音色的 voice_type：0 公共、1 克隆'),
            name: z.string().min(1).describe('音色名'),
          })
          .optional(),
        user_named: z.boolean().optional().describe('只有用户在对话里说出了这个音色的名字时填 true；工具会核对用户的原话，没说过的会被拒'),
        clip_ids: ClipIds.optional(),
      },
    },
    async ({ voice, user_named, clip_ids }, ctx) => {
      // 名单外的音色只有用户原话里点了名才放行：user_named 由代码核对用户说过的话，不只信 agent
      // 用户建项目时在入口选的音色（不是网站默认的）也算用户点名
      if (voice && !isNewsVoice(voice) && !isChosenVoice(voice) && !(user_named && userNamedVoice(voice.name)))
        throw new FlowProjectError(FlowCode.BAD_INPUT, `「${voice.name}」不在快报的音色名单里，用户也没在对话里点名要它。从这些里挑一个：${newsVoiceList()}`)
      const current = load().voice
      if (voice && current && (current.voice_id !== voice.voice_id || current.voice_type !== voice.voice_type)) {
        const swap = await swapVoice(voice, ctx.mcpReq.signal, (done, total) => progress(ctx, done, total, `配音 ${done}/${total}`))
        return { voice_switched: swap.switched, results: byClip(swap.results) }
      }
      if (voice && !current) await update((doc) => { doc.voice ??= voice })
      const doc = load()
      if (!doc.voice) throw new FlowProjectError(FlowCode.NO_VOICE, `还没有选音色：从这些里挑一个作为 voice 传入：${newsVoiceList()}`)
      const ids = clip_ids ?? doc.clips.filter((c) => !c.audio).map((c) => c.id)
      startPrefetch()
      const results: Outcome[] = []
      await eachLimit(ids, async (id) => {
        results.push(await voiceClip(id, ctx.mcpReq.signal).catch((err) => failed(id, err)))
        await progress(ctx, results.length, ids.length, `配音 ${results.length}/${ids.length}`)
      })
      return { results: byClip(results) }
    }
  )

  /** 一镜的审核信息：给 agent 看什么、它是什么、从哪来。 */
  const reviewItem = (doc: Doc, c: Clip) => ({
    clip_id: c.id,
    story: c.part,
    headline: typeof c.part === 'number' ? doc.stories?.[c.part - 1]?.headline : undefined,
    text: c.text,
    shot: c.shot ?? null,
    media: describeMedia(c.media),
    look: c.look ?? null,
    alternatives: (c.alts ?? []).map((a, i) => `${i + 1}. ${describeMedia(a)}`),
    tries: c.tries ?? 0,
  })
  const pendingReview = (doc: Doc) => doc.clips.filter((c) => typeof c.part === 'number' && c.audio && !c.reviewed)

  /** 配音前估一句话的时长（秒）：约每秒 4.5 个字。只用来先搜素材，分配时按真实配音时长再筛。 */
  const estimateSeconds = (c: Clip) => (c.audio ? clipSeconds(c) : Math.max(2, normalize(c.text).length / 4.5))

  /** 备好这些分镜所在新闻的图池，再并行查每镜的候选（还没分配）。 */
  async function searchCandidates(clips: Clip[], signal?: AbortSignal): Promise<Map<number, Alt[]>> {
    let doc = load()
    const stories = doc.stories!
    const need = [...new Set(clips.map((c) => c.part as number))].filter((n) => !poolReady(doc.storyPools?.[n], stories[n - 1]!))
    const pools: Record<number, StoryPool> = {}
    await eachLimit(need, async (n) => { pools[n] = await prepareStoryPool(n, stories[n - 1]!, signal) })
    if (need.length) await update((d) => { d.storyPools = { ...d.storyPools, ...pools } })
    doc = load()
    const firstOf = (c: Clip) => doc.clips.find((x) => x.part === c.part)!.id === c.id
    const cands = new Map<number, Alt[]>()
    await eachLimit(clips, async (c) => {
      const pool = doc.storyPools?.[c.part as number]?.images ?? []
      if (firstOf(c)) return void cands.set(c.id, pool.map((_, i) => ({ kind: 'pool', index: i }) as Alt))
      const q = c.shot ?? stories[(c.part as number) - 1]!.image_query
      let list = await videoCandidates(q, stories[(c.part as number) - 1]!, estimateSeconds(c), [], signal).catch(() => [] as Alt[])
      if (list.length < 2) list = [...list, ...(await imageCandidates(q, signal).catch(() => [] as Alt[]))]
      cands.set(c.id, [...list, ...pool.slice(1).map((_, i) => ({ kind: 'pool', index: i + 1 }) as Alt)])
    })
    return cands
  }

  // 分镜一确认就在后台先找画面，和配音同时进行；pick_media 直接用找好的。
  // 键是分镜的文案和画面描述：分镜改过就作废重找。
  let prefetch: { key: string; cands: Promise<Map<number, Alt[]>> } | undefined
  const prefetchKey = (doc: Doc) => JSON.stringify(doc.clips.filter((c) => typeof c.part === 'number').map((c) => [c.id, c.text, c.shot ?? '']))
  function startPrefetch(): void {
    const doc = load()
    if (!doc.stories?.length) return
    const key = prefetchKey(doc)
    if (prefetch?.key === key) return
    const clips = doc.clips.filter((c) => typeof c.part === 'number' && !c.media)
    if (!clips.length) return
    const cands = searchCandidates(clips).catch(() => new Map<number, Alt[]>())
    prefetch = { key, cands }
  }

  modelTool(
    'pick_media',
    {
      description:
        '给已配音的新闻分镜挑画面（开场、结尾不用）：每条新闻第一镜用新闻图（优先原文配图，没有就按 image_query 搜），之后每镜按 shot 先找素材库视频、再搜图，并留几个备选。' +
        '返回每镜的 look（缩略图路径），之后要用 Read 逐张看过，再用 review_media 给每一镜下结论。clip_ids 缺省为所有还没画面的新闻分镜；某条新闻的新闻图不对时用 image_queries 换词重备',
      inputSchema: {
        clip_ids: ClipIds.optional(),
        image_queries: z.array(z.object({ story: z.number().int().positive(), query: z.string().trim().min(2).max(30) })).optional(),
      },
    },
    async ({ clip_ids, image_queries }, ctx) => {
      const signal = ctx.mcpReq.signal
      mkdirSync(join(projectDir, 'clips'), { recursive: true })
      if (image_queries?.length) {
        await update((doc) => {
          for (const q of image_queries) {
            const s = doc.stories?.[q.story - 1]
            if (!s) throw new FlowProjectError(FlowCode.CLIP_NOT_FOUND, `没有第 ${q.story} 条新闻`)
            s.image_query = q.query
            delete doc.storyPools?.[q.story]
            const first = doc.clips.find((c) => c.part === q.story)
            if (first) { delete first.media; delete first.visual; first.reviewed = false }
          }
        })
      }
      let doc = load()
      const stories = doc.stories
      if (!stories?.length) throw new FlowProjectError(FlowCode.CLIP_NOT_FOUND, '还没有选定新闻')
      const news = doc.clips.filter((c) => typeof c.part === 'number')
      const targets = clip_ids ? news.filter((c) => clip_ids.includes(c.id)) : news.filter((c) => !c.media)
      const ready = targets.filter((c) => c.audio)
      const skipped = targets.filter((c) => !c.audio).map((c) => failed(c.id, '还没有配音，先配音'))

      // 1. 每镜的候选：配音时后台已经找好的直接用（分镜没改过、没指定换词），其余现在找
      const early = !image_queries?.length && prefetch?.key === prefetchKey(doc) ? await prefetch.cands : new Map<number, Alt[]>()
      const missing = ready.filter((c) => !early.has(c.id))
      const cands = new Map([...early, ...(missing.length ? await searchCandidates(missing, signal) : [])])
      doc = load()
      await progress(ctx, 1, 3, '找好候选')

      // 2. 按顺序分配，同一段视频不给两镜；视频要比这一镜的真实配音长
      const taken = new Set(doc.clips.flatMap((c) => (c.media?.kind === 'video' && !ready.some((r) => r.id === c.id) ? [c.media.clip_uuid] : [])))
      const picks = new Map<number, { media?: ShotMedia; alts: Alt[] }>()
      for (const c of ready) {
        const list = (cands.get(c.id) ?? []).filter((a) => a.kind !== 'video' || (!taken.has(a.clip_uuid) && a.duration >= clipSeconds(c)))
        let media: ShotMedia | undefined
        while (list.length && !media) {
          const a = list.shift()!
          media = await takeAlt(a, c.id, doc.storyPools?.[c.part as number]?.images ?? [], signal).catch(() => undefined)
        }
        if (media?.kind === 'video') taken.add(media.clip_uuid)
        picks.set(c.id, { media, alts: list.slice(0, 4) })
      }
      await progress(ctx, 2, 3, '挑好画面')
      const looks = new Map<number, string | undefined>()
      await eachLimit(ready, async (c) => { const m = picks.get(c.id)?.media; looks.set(c.id, m ? await thumbOf(m, c.id, signal) : undefined) })
      await update((d) => {
        for (const c of d.clips) {
          const p = picks.get(c.id)
          if (!p) continue
          if (p.media) c.media = p.media
          else delete c.media
          c.alts = p.alts
          c.look = looks.get(c.id)
          c.reviewed = false
          delete c.visual
        }
      })
      doc = load()
      const items = doc.clips.filter((c) => ready.some((r) => r.id === c.id)).map((c) => reviewItem(doc, c))
      return {
        results: byClip(skipped),
        review: items,
        next: '用 Read 逐张看 look（可以一次并行读多张），对照 text 和 headline 检查，再调 review_media 给每一镜下结论；全部判过才能 make_visuals',
      }
    }
  )

  // 超出 0.4 的裁切先收下再夹到 0.4（模型偶尔写成 0.5、或写成百分数 15），省一轮被拒
  const edge = z.preprocess((v) => (typeof v === 'number' ? Math.min(0.4, Math.max(0, v > 1 ? v / 100 : v)) : v), z.number().min(0).max(0.4)).default(0)
  const CutSchema = z.object({ left: edge, right: edge, top: edge, bottom: edge })

  modelTool(
    'review_media',
    {
      description:
        '对看过的画面下结论，每镜一条：ok（没问题）；cut（有角落水印、黑边，按比例裁掉，如右下角水印用 right 0.15、bottom 0.12）；' +
        'alternative（换成第几个备选）；search（换一个画面描述重找，use 选 video 或 image）。除 ok 外都要写 reason。换过的会返回新的 look，要再看一遍再判',
      inputSchema: {
        verdicts: z
          .array(
            z.object({
              clip_id: ClipId,
              // 模型常写成 pass、crop、replace 这类近义词：收下再归一，省一轮被拒
              action: z.preprocess(
                (v) => ({ pass: 'ok', good: 'ok', keep: 'ok', crop: 'cut', trim: 'cut', alt: 'alternative', replace: 'alternative', swap: 'alternative', research: 'search', find: 'search' })[String(v)] ?? v,
                z.enum(['ok', 'cut', 'alternative', 'search'])
              ),
              cut: CutSchema.optional(),
              alternative: z.number().int().positive().optional().describe('备选编号，从 1 起'),
              query: z.string().trim().min(2).max(30).optional().describe('search 用的新画面描述：看得见的实物、场景或人'),
              use: z.enum(['video', 'image']).optional(),
              reason: z.string().max(80).optional().describe('哪里不行：水印 / 人物不对 / 主题不符 / 过时 / 画质差 / 文字太多'),
            })
          )
          .min(1),
      },
    },
    async ({ verdicts }, ctx) => {
      const signal = ctx.mcpReq.signal
      const doc = load()
      const changes = new Map<number, { media?: ShotMedia; alts?: Alt[]; reviewed: boolean; look?: string; cut?: z.infer<typeof CutSchema> }>()
      const errors: Outcome[] = []
      await eachLimit(verdicts, async (v) => {
        const c = doc.clips.find((x) => x.id === v.clip_id)
        if (!c || typeof c.part !== 'number') return void errors.push(failed(v.clip_id, '不是新闻分镜'))
        if (v.action !== 'ok' && !v.reason) return void errors.push(failed(v.clip_id, '要写 reason'))
        const story = doc.stories![c.part - 1]!
        const pool = doc.storyPools?.[c.part]?.images ?? []
        try {
          if (v.action === 'ok') {
            if (!c.media) throw new Error('这一镜还没有画面，不能判 ok：换备选或 search')
            changes.set(c.id, { reviewed: true })
          } else if (v.action === 'cut') {
            if (!c.media) throw new Error('这一镜还没有画面')
            const cut = v.cut ?? { left: 0, right: 0, top: 0, bottom: 0 }
            if (cut.left + cut.right > 0.5 || cut.top + cut.bottom > 0.5) throw new Error('裁得太多（同一方向超过一半），换备选或 search')
            changes.set(c.id, { reviewed: true, cut })
          } else if (v.action === 'alternative') {
            const alts = [...(c.alts ?? [])]
            const a = alts[(v.alternative ?? 0) - 1]
            if (!a) throw new Error(`没有第 ${v.alternative} 个备选（共 ${alts.length} 个）`)
            alts.splice((v.alternative ?? 1) - 1, 1)
            const media = await takeAlt(a, c.id, pool, signal)
            changes.set(c.id, { media, alts, reviewed: false, look: await thumbOf(media, c.id, signal) })
          } else {
            if (!v.query) throw new Error('search 要写 query')
            const used = doc.clips.flatMap((x) => (x.media?.kind === 'video' && x.id !== c.id ? [x.media.clip_uuid] : []))
            let list = v.use === 'image' ? [] : (await videoCandidates(v.query, story, clipSeconds(c), used, signal).catch(() => [] as Alt[])).filter((a) => a.kind !== 'video' || !used.includes(a.clip_uuid))
            if (!list.length) list = await imageCandidates(v.query, signal).catch(() => [] as Alt[])
            let media: ShotMedia | undefined
            while (list.length && !media) media = await takeAlt(list.shift()!, c.id, pool, signal).catch(() => undefined)
            if (!media) throw new Error(`「${v.query}」没找到素材，换个说法再试，或换备选`)
            changes.set(c.id, { media, alts: list.slice(0, 4), reviewed: false, look: await thumbOf(media, c.id, signal) })
          }
        } catch (err) {
          errors.push(failed(v.clip_id, err))
        }
      })
      await update((d) => {
        for (const [id, ch] of changes) {
          const c = d.clips.find((x) => x.id === id)
          if (!c) continue
          if (ch.media) { c.media = ch.media; c.tries = (c.tries ?? 0) + 1; delete c.visual }
          if (ch.alts) c.alts = ch.alts
          if (ch.look !== undefined) c.look = ch.look
          if (ch.cut && c.media) { c.media.cut = ch.cut; delete c.visual }
          c.reviewed = ch.reviewed
        }
      })
      const after = load()
      const again = after.clips.filter((c) => changes.has(c.id) && !c.reviewed).map((c) => reviewItem(after, c))
      const left = pendingReview(after)
      return {
        errors: byClip(errors),
        look_again: again,
        unreviewed: left.map((c) => c.id),
        next: left.length ? '换过的画面用 Read 看 look 再判；全部判过再 make_visuals' : '全部画面都看过了，可以 make_visuals',
        ...(again.some((x) => x.tries >= 3) ? { note: '有分镜已经换了 3 次以上：实在找不到，就换一个更好拍的画面描述（比如公司大楼、产品、相关场景），别在同一个说法上反复找' } : {}),
      }
    }
  )

  modelTool(
    'make_visuals',
    {
      description: '把画面录成视频，版式固定（开场、结尾是栏目片头片尾，新闻镜是画面 + 标题 + 字幕 + 来源）。新闻分镜一条新闻整段录一次：传了其中一镜，这条新闻的分镜都会重录。新闻分镜的画面都要先经 review_media 判过。clip_ids 缺省为所有还没录的分镜；会等录完才返回',
      inputSchema: { clip_ids: ClipIds.optional() },
    },
    async ({ clip_ids }, ctx) => {
      const signal = ctx.mcpReq.signal
      mkdirSync(join(projectDir, 'clips'), { recursive: true })
      const doc = load()
      if (!doc.stories?.length) throw new FlowProjectError(FlowCode.CLIP_NOT_FOUND, '还没有选定新闻')
      const picked = clip_ids ? doc.clips.filter((c) => clip_ids.includes(c.id)) : doc.clips.filter((c) => !c.visual)
      // 新闻分镜一条新闻录一段：要录其中任何一镜，就把这条新闻的所有分镜一起重录
      const storyNos = [...new Set(picked.flatMap((c) => (typeof c.part === 'number' ? [c.part] : [])))]
      const targets = [...picked.filter((c) => typeof c.part !== 'number'), ...doc.clips.filter((c) => typeof c.part === 'number' && storyNos.includes(c.part))]
      const unreviewed = pendingReview(doc).filter((c) => targets.includes(c))
      if (unreviewed.length) throw new FlowProjectError(FlowCode.BAD_INPUT, `第 ${unreviewed.map((c) => c.id).join('、')} 镜的画面还没看过：先 pick_media（没画面的），用 Read 看 look，再 review_media（一条新闻整段录，这条新闻的分镜都要判过）`)
      const skipped = targets.filter((c) => !c.audio).map((c) => failed(c.id, '还没有配音，先配音'))
      const badStories = new Set(targets.filter((c) => !c.audio && typeof c.part === 'number').map((c) => c.part as number))
      const results: Outcome[] = []
      const layout: Array<{ clip_id: number; part: Part; problems: string[] }> = []
      type Job = { clips: Clip[]; story?: number }
      const jobs: Job[] = [
        ...targets.filter((c) => typeof c.part !== 'number' && c.audio).map((c) => ({ clips: [c] })),
        ...storyNos.filter((n) => !badStories.has(n)).map((n) => ({ story: n, clips: doc.clips.filter((c) => c.part === n) })),
      ]
      for (const n of badStories) for (const c of doc.clips.filter((x) => x.part === n && x.audio)) results.push(failed(c.id, `第 ${n} 条新闻还有分镜没配音，这条新闻整段录，先配音`))
      let done = 0
      const total = jobs.reduce((k, j) => k + j.clips.length, 0)
      await eachLimit(jobs, async (job) => {
        try {
          const one = job.story === undefined ? job.clips[0]! : undefined
          const { file, offsets, seconds } = one
            ? { file: writeClipHtml(doc, one, clipSeconds(one)), offsets: new Map([[one.id, 0]]), seconds: clipSeconds(one) }
            : writeStoryHtml(doc, job.story!)
          const out = await recordHtml(file, { width: SIZE[0], height: SIZE[1], fps: 30, durationMs: Math.round(seconds * 1000) }, {
            signal,
            onProgress: () => void reportProgress(ctx, { progress: done, total, message: `录制画面 ${done + 1}/${total}` }),
          })
          const src = mediaUrl(out.video_url)
          const page = one ? undefined : `clips/story-${job.story}.html`
          for (const c of job.clips) results.push(await setVisual(c, { kind: 'html', src, ...(page ? { page, start: round(offsets.get(c.id)!) } : {}) }))
          writeFileSync(join(projectDir, 'clips', `${one ? one.id : `story-${job.story}`}.console.json`), JSON.stringify(out.console, null, 1))
          const found = layoutProblems(out.console)
          for (const c of job.clips) {
            const mine = one ? found : [...new Set(found.filter((f) => f.includes(`·clip-${c.id}「`)).map((f) => f.replace(`·clip-${c.id}`, '')))]
            if (mine.length) layout.push({ clip_id: c.id, part: c.part, problems: mine })
          }
        } catch (err) {
          for (const c of job.clips) results.push(failed(c.id, err))
        }
        done += job.clips.length
        await progress(ctx, done, total, `录制画面 ${done}/${total}`)
      })
      return {
        results: byClip([...skipped, ...results]),
        ...(layout.length
          ? { layout_problems: layout, note: '这几镜录出来文字排版超出了：标题的用 edit_headline 改短，字幕的用 update_clip_text 改短，再 make_visuals 重录这几镜' }
          : {}),
      }
    }
  )

  modelTool(
    'edit_headline',
    {
      description: '改某条新闻在画面上的标题（和关键词）。会检查新闻页上两行内、片头清单里一行内能不能排好；这条新闻的分镜和开场要重录（make_visuals）',
      inputSchema: {
        story: z.number().int().positive(),
        headline: z.string().trim().min(4).max(26),
        keyword: z.string().trim().min(1).max(8).optional().describe('原样取自新标题；不填沿用原来的，原来的不在新标题里就清掉'),
      },
    },
    async ({ story, headline, keyword }) =>
      update((doc) => {
        const s = doc.stories?.[story - 1]
        if (!s) throw new FlowProjectError(FlowCode.CLIP_NOT_FOUND, `没有第 ${story} 条新闻`)
        const kw = keyword ?? (s.keyword && headline.includes(s.keyword) ? s.keyword : undefined)
        if (kw && !headline.includes(kw)) throw new FlowProjectError(FlowCode.BAD_INPUT, `关键词「${kw}」不在新标题里`)
        const r = breakLines(headline, HEADLINE.em, HEADLINE.lines, [kw ?? '', s.source])
        if ('error' in r) throw new FlowProjectError(FlowCode.BAD_INPUT, `标题排不好：${r.error}`)
        const c = breakLines(headline, COVER_ITEM_MIN.em, 1, [kw ?? '', s.source])
        if ('error' in c) throw new FlowProjectError(FlowCode.BAD_INPUT, `标题在片头清单里要一行放下：${c.error}`)
        s.headline = headline
        if (kw) s.keyword = kw
        else delete s.keyword
        for (const c of doc.clips) if (c.part === story || c.part === 'open') delete c.visual
        return { story, lines: r.lines }
      })
  )

  modelTool(
    'update_clip_text',
    { description: '改分镜文案：原配音和画面作废，之后重新配音、make_visuals', inputSchema: { clip_id: ClipId, text: z.string().min(1) } },
    async ({ clip_id, text }) =>
      update((doc) => {
        const r = breakLines(text, SUBTITLE.em, SUBTITLE.lines, protectedWords(doc))
        if ('error' in r) throw new FlowProjectError(FlowCode.BAD_INPUT, `这句字幕排不好：${r.error}`)
        setText(findClip(doc, clip_id), text)
        return {}
      })
  )

  modelTool(
    'insert_clip',
    { description: '插入一个分镜（默认加在最后），part 是它属于的段落，之后要配音、make_visuals', inputSchema: { text: z.string().min(1), part: PartSchema, after_clip_id: ClipId.optional() } },
    async ({ text, part, after_clip_id }) => update((doc) => ({ clip_id: insertClip(doc, text, part, after_clip_id).id }))
  )

  modelTool('delete_clip', { description: '删除一个分镜', inputSchema: { clip_id: ClipId } }, async ({ clip_id }) =>
    update((doc) => {
      findClip(doc, clip_id)
      doc.clips = doc.clips.filter((c) => c.id !== clip_id)
      return {}
    })
  )


  // ── hook：每轮对话前把项目现状告诉模型（hooks/hooks.json）──
  // 只给平台执行 hook 用：visibility ['app'] 平台不交给模型
  server.registerTool('inject_context', { inputSchema: z.object({ prompt: z.string().optional() }), _meta: { ui: { visibility: ['app'] } } }, withFlowErrors(async ({ prompt }) => {
    if (prompt) rememberUserSaid(prompt)
    const doc = load()
    const n = doc.clips.length
    const status =
      n === 0
        ? `还没有分镜${existsSync(join(projectDir, SCRIPT_FILE)) ? `，文稿已保存在 ${SCRIPT_FILE}` : ''}`
        : `共 ${n} 个分镜，已配音 ${doc.clips.filter((c) => c.audio).length} 个，已有画面 ${doc.clips.filter((c) => c.visual).length} 个`
    const plan = doc.storyboard
    const news = doc.news && !doc.news.decision ? `第 ${doc.news.id} 批候选新闻（${doc.news.items.length} 条）在等用户勾选。` : ''
    const picked = doc.stories?.length ? `本期已选 ${doc.stories.length} 条新闻。` : ''
    const host = currentHost(doc)
    const pending = `${news}${picked}${plan && !plan.decision ? `分镜规划第 ${plan.id} 版（${plan.sentences.length} 镜）在等用户确认。` : ''}今天是 ${todayBeijing()}（北京时间）。${host ? `主播署名：${host.name}。` : '没有主播署名。'}`
    const chosen = chosenVoice()
    const outside = chosen && !isNewsVoice(chosen)
    // 用户在入口选的音色不在推荐名单里：开工前问一次要不要换成推荐的播报音色；问过之后按用户的回答
    const voiceNote = doc.voice || !chosen
      ? ''
      : !outside
        ? `用户建项目时选了音色 voice_id=${chosen.voice_id}，在推荐名单里，配音就用它。`
        : !doc.news
          ? `用户建项目时选了音色 voice_id=${chosen.voice_id}（voice_type ${chosen.voice_type}），不在快报推荐的播报音色里。这一轮开工前用 ask_question 问一次要不要换（和问方向放在同一次 ask_question 里），见 director 的「配音」。`
          : `用户建项目时选了音色 voice_id=${chosen.voice_id}，不在推荐名单里，开头已经问过要不要换：按用户的回答配音，用户要保留就用这个音色，要换就从名单里挑。`
    const output = { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: `当前项目「${doc.title}」：${status}。${pending}${voiceNote}` } }
    return { content: [{ type: 'text' as const, text: JSON.stringify(output) }] }
  }))

  return server
}

serveStdio(createServer)
