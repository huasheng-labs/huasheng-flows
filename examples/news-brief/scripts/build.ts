/**
 * 把 `.mcp.json` 里 `bun ${CLAUDE_PLUGIN_ROOT}/dist/<名字>.js` 的 server、以及 `hooks/hooks.json` 里同样写法的 command hook，
 * 从 `src/<名字>.ts` 打成单文件（依赖一起打进去）。
 * 线上沙箱只有插件包里的文件、没有 node_modules，所以这个模板选择打包；平台只按 `.mcp.json`、`hooks.json` 原样起进程。
 * 这是本工程自己的脚本，可以随意改；由 flow.pack.json 的 build 调用，hs 在 dev 快照与 pack 之前执行。
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = join(import.meta.dir, '..')
const DIST_ARG = /^\$\{CLAUDE_PLUGIN_ROOT\}\/dist\/([A-Za-z0-9_-]+)\.js$/
const HOOK_COMMAND = /^bun\s+"?\$\{CLAUDE_PLUGIN_ROOT\}\/dist\/([A-Za-z0-9_-]+)\.js"?(?:\s|$)/
const entries = new Set<string>()
const addEntry = (name: string, from: string) => {
  const source = join(dir, 'src', `${name}.ts`)
  if (!existsSync(source)) throw new Error(`${from} 指向 dist/${name}.js，但没有源码 src/${name}.ts`)
  entries.add(source)
}

const { mcpServers = {} } = JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf-8')) as { mcpServers?: Record<string, { command?: string; args?: string[] }> }
for (const [server, spec] of Object.entries(mcpServers)) {
  const m = spec.command === 'bun' ? DIST_ARG.exec(spec.args?.[0] ?? '') : null
  if (m) addEntry(m[1]!, `server ${server}`)
}

type HookGroup = { hooks?: Array<{ type?: string; command?: string }> }
const hooksFile = join(dir, 'hooks', 'hooks.json')
const { hooks = {} } = existsSync(hooksFile) ? (JSON.parse(readFileSync(hooksFile, 'utf-8')) as { hooks?: Record<string, HookGroup[]> }) : {}
for (const [event, groups] of Object.entries(hooks))
  for (const h of groups.flatMap((g) => g.hooks ?? [])) {
    const m = h.type === 'command' ? HOOK_COMMAND.exec(h.command?.trim() ?? '') : null
    if (m) addEntry(m[1]!, `${event} hook`)
  }

const r = await Bun.build({ entrypoints: [...entries], outdir: join(dir, 'dist'), target: 'bun', minify: true })
if (!r.success) {
  for (const m of r.logs) console.error(m)
  process.exit(1)
}
for (const o of r.outputs) console.log(`${o.path.slice(dir.length + 1)} ${(o.size / 1024).toFixed(0)}KB`)
