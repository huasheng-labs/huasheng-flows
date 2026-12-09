/** PreToolUse hook 的判断：gen/ 下的文件由工具生成（转写、对齐、配音、录制状态），模型不能手改。 */

import { resolve, sep } from 'node:path'
import { projectDir } from './files.ts'

export const GEN_BLOCK_REASON =
  'gen/ 下的文件由工具生成，不能手改（改了会丢掉逐字时间等数据）。转写认错的字改 script.md 和 plan.json 的 shots 文字，再跑 hd_align；要重新转写用 hd_asr 的 force'

const genDir = () => resolve(projectDir, 'gen')

/** 路径是否在项目的 gen/ 里。 */
function inGen(path: string): boolean {
  const p = resolve(projectDir, path)
  const g = genDir()
  return p === g || p.startsWith(g + sep)
}

/** 命令里提到的 gen/ 路径：相对路径或指向本项目 gen/ 的绝对路径。 */
const GEN_PATH = String.raw`(?:^|[\s'"=(])(?:\./)?(?:[^\s'"]*/)?gen/`

/** shell 命令是否会写 gen/：只拦常见写法，读文件不拦。 */
function bashWritesGen(cmd: string): boolean {
  if (!new RegExp(GEN_PATH).test(cmd)) return false
  const patterns = [
    // 重定向或 tee 到 gen/
    String.raw`(?:>>?|\btee\b(?:\s+-a)?)\s*['"]?(?:\./)?(?:[^\s'"]*/)?gen/`,
    // 删除、移动、改名、清空、新建
    String.raw`\b(?:rm|mv|truncate|touch|ln|unlink|chmod)\b[^;&|]*${GEN_PATH}`,
    // 原地编辑
    String.raw`\b(?:sed|perl)\s+-[a-zA-Z]*i[^;&|]*${GEN_PATH}`,
    // 复制到 gen/（最后一个参数在 gen/ 里）
    String.raw`\b(?:cp|rsync|install)\b[^;&|]*\s['"]?(?:\./)?(?:[^\s'";&|]*/)?gen/[^\s'";&|]*['"]?\s*(?:$|[;&|])`,
  ]
  if (patterns.some((p) => new RegExp(p).test(cmd))) return true
  // 用脚本写文件
  const script = /\b(?:python3?|node|bun|deno|ruby)\b/.test(cmd)
  const writes = /open\([^)]*,\s*(?:mode\s*=\s*)?['"][wax]|\.write_text|\.write_bytes|json\.dump\b|writeFile|Bun\.write|fs\.(?:write|rename|unlink|rm)|os\.(?:replace|rename|remove)|shutil\./.test(cmd)
  return script && writes
}

/** 返回拦截理由；放行时返回 undefined。 */
export function genWriteBlocked(input: { path?: string; command?: string }): string | undefined {
  if (input.path && inGen(input.path)) return GEN_BLOCK_REASON
  if (input.command && bashWritesGen(input.command)) return GEN_BLOCK_REASON
  return undefined
}
