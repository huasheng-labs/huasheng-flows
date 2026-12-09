/**
 * 项目快照：每次从项目文件现算（plan、配音、物品图、录制状态、改名、封面），不另存成片副本。
 * 渐进出片：网页只看快照，画面轨上有生成中的占位就进编辑页。
 * - 骨架：plan 校验通过、还没配音 → 每镜一个生成中的占位（时长按字数估），左侧文稿每镜一句。
 * - 配好音：口播轨是真实配音，画面按录制分段，每段生成中，时长和文稿都按真实时间。
 * - 出片中 / 出片后：录好的段换成画面，失败的段标 failed，其余仍是生成中。
 * 字幕画在档位板画面里（录进视频），不写 timeline.subtitles，否则成片会叠两层字幕；presentation.scripts 只是左侧文稿。
 */

import { statSync } from 'node:fs'
import type { ProjectSnapshot } from 'huasheng-flow-sdk'
import { abs, exists, FILES, readJson } from './files.ts'
import { loadCover } from './cover.ts'
import { buildMt, skeletonMt } from './mt.ts'
import { checkedPlan, type Plan } from './plan.ts'
import { currentTimeline, loadRender } from './project.ts'
import { chunks, planChunks } from './render.ts'

/** 快照用到的文件；revision 取它们最新的修改时间（毫秒）。 */
const INPUTS = [FILES.plan, FILES.tts, FILES.align, FILES.images, FILES.render, FILES.meta, FILES.cover]

function revision(): number {
  let max = 0
  for (const rel of INPUTS) {
    try {
      max = Math.max(max, Math.floor(statSync(abs(rel)).mtimeMs))
    } catch {}
  }
  return max
}

/** 还没出片时，配音齐了就按真实时间轴给（画面全是生成中）；配音没齐就给骨架。 */
function beforeRender(plan: Plan): Omit<ProjectSnapshot, 'revision'> {
  const name = readJson<{ name?: string }>(FILES.meta)?.name ?? plan.title
  let tl
  try {
    tl = currentTimeline(plan)
  } catch {
    return skeletonMt(name, plan)
  }
  return buildMt(name, plan, tl, chunks(tl).map((c) => ({ id: c.id, dur: c.dur, sha: '' })), loadRender(), undefined)
}

/** 出片前最近一次成功交出的快照：模型改 plan 改到一半（校验不过）时沿用它，网页不退回对话页、也不频繁报错。 */
let lastBeforeRender: Omit<ProjectSnapshot, 'revision'> | undefined

/** 还没有 plan.json 时返回 null（前端只显示对话）；出片后 plan、配音、物品图对不上时报错，平台保留上一版。 */
export function snapshot(): ProjectSnapshot | null {
  const rev = revision()
  const render = loadRender()
  if (!render.current) {
    if (!exists(FILES.plan)) return null
    try {
      lastBeforeRender = beforeRender(checkedPlan().plan)
    } catch (e) {
      if (!lastBeforeRender) throw e
    }
    return { revision: rev, ...withCover(lastBeforeRender) }
  }
  const { plan } = checkedPlan()
  const { tl, list } = planChunks(plan)
  const name = readJson<{ name?: string }>(FILES.meta)?.name ?? plan.title
  const bgm = plan.bgm && render.bgm?.sid === plan.bgm.bgm_id ? render.bgm : undefined
  return { revision: rev, ...withCover(buildMt(name, plan, tl, list, render, bgm)) }
}

/** 封面只从 gen/cover.json 读；没有就不带，平台保留上一张。 */
function withCover(mt: Omit<ProjectSnapshot, 'revision'>): Omit<ProjectSnapshot, 'revision'> {
  const cover = loadCover().url
  return { ...mt, presentation: { ...mt.presentation, ...(cover ? { cover: { url: cover } } : {}) } }
}
