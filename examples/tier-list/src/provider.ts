/**
 * 项目数据 server（.mcp.json 的 provider）：快照每次从项目文件现算（lib/snapshot.ts）。
 * 还没出片时返回 null，前端只显示对话。编辑方法只实现改名；平台拒收快照的原因记进 exec/snapshot-rejections.jsonl。
 */

import { appendFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { serveFlowProject } from 'huasheng-flow-sdk'
import { abs, FILES, readJson, writeJson } from './lib/files.ts'
import { snapshot } from './lib/snapshot.ts'

await serveFlowProject({
  getSnapshot: async () => snapshot(),
  // 平台每次拒收（adopt）或没存住（persist）都记一行，排查封面、配音为什么没生效时用 Read 看 exec/snapshot-rejections.jsonl
  onSnapshotRejected: async ({ version, reason, stage }) => {
    const file = abs('exec/snapshot-rejections.jsonl')
    mkdirSync(dirname(file), { recursive: true })
    appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), version, stage, reason }) + '\n')
  },
  onProjectRename: async ({ name }) => {
    writeJson(FILES.meta, { ...readJson<Record<string, unknown>>(FILES.meta), name })
  },
})
