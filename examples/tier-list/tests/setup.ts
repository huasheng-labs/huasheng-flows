// 工具按 CLAUDE_PROJECT_DIR 读写项目文件，模块加载时就取值：测试统一指到一个临时目录，不碰插件目录
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

process.env.CLAUDE_PROJECT_DIR = mkdtempSync(join(tmpdir(), 'hd-project-'))
