/**
 * 项目数据 server（.mcp.json 的 provider）：向平台提供项目数据与前端的编辑操作。serveFlowProject 建的 server 带项目数据标记，平台据此识别；编辑工具只交给前端。
 * - 项目数据从 doc.json 生成；编辑方法改 doc.json，成功返回后平台自己重读，这里不用通知
 * - 编辑方法见 SDK 的 FlowProjectProvider
 */

import { serveFlowProject } from 'huasheng-flow-sdk'
import { load, toMt, update, presentation } from './project.ts'

await serveFlowProject({
  // 同一次读取同时生成预览、导出和界面辅助信息。
  getSnapshot: async () => {
    const doc = load()
    return { revision: doc.revision, timeline: toMt(doc), presentation: presentation(doc) }
  },
  onProjectRename: async ({ name }: { name: string }, context?: { signal: AbortSignal }) => {
    await update((doc) => {
      doc.title = name
    }, context?.signal)
  },
})
