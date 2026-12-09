/**
 * 把 `.mcp.json` 里 `bun ${CLAUDE_PLUGIN_ROOT}/dist/<名字>.js` 的 server 从 `src/<名字>.ts` 打成单文件（依赖一起打进去）。
 * 线上沙箱只有插件包里的文件、没有 node_modules，所以这个模板选择打包；平台只按 `.mcp.json` 原样起进程。
 * 这是本工程自己的脚本，可以随意改；hs 在 dev 与 pack 之前执行 `bun run build`。
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = join(import.meta.dir, '..')
const DIST_ARG = /^\$\{CLAUDE_PLUGIN_ROOT\}\/dist\/([A-Za-z0-9_-]+)\.js$/
const { mcpServers = {} } = JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf-8')) as { mcpServers?: Record<string, { command?: string; args?: string[] }> }
const entries: string[] = []
for (const [server, spec] of Object.entries(mcpServers)) {
  const m = spec.command === 'bun' ? DIST_ARG.exec(spec.args?.[0] ?? '') : null
  if (!m) continue
  const source = join(dir, 'src', `${m[1]}.ts`)
  if (!existsSync(source)) throw new Error(`server ${server} 指向 dist/${m[1]}.js，但没有源码 src/${m[1]}.ts`)
  entries.push(source)
}
const r = await Bun.build({ entrypoints: entries, outdir: join(dir, 'dist'), target: 'bun', minify: true })
if (!r.success) {
  for (const m of r.logs) console.error(m)
  process.exit(1)
}
for (const o of r.outputs) console.log(`${o.path.slice(dir.length + 1)} ${(o.size / 1024).toFixed(0)}KB`)
