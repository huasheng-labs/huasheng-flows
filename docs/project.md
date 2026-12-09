# 工作流项目结构

[English](project.en.md) · **简体中文**

工作流项目是一个目录，包含 TypeScript 源码、agent 指令、构建配置和依赖版本锁定。这页讲文件布局、每个文件做什么、它们怎么配合工作。

## 目录布局

`hs flow init` 之后，项目长这样：

```text
my-flow/
├── huasheng-flow.json           # 身份、版本、平台设置
├── .mcp.json                    # MCP 服务入口
├── settings.json                # 选择主 agent
├── agents/                      # Agent 指令和完成条件
│   └── director.md              # 主 agent（默认模板）
├── skills/                      # 工作流运行时 agent 的知识
│   └── project-snapshot/        # 初始化时从 SDK 文档生成
├── commands/                    # 可选的 Bash 命令，agent 能调用
├── hooks/                       # 可选的生命周期钩子
├── src/
│   ├── flow.ts                  # 模型调用的业务工具
│   ├── provider.ts              # 项目快照和 GUI 处理器
│   └── project.ts               # 项目文件读写和时间线转换
├── scripts/build.ts             # 把 src/ 打包到 dist/，供沙箱使用
├── flow.pack.json               # 构建命令和打包文件选择
├── flow.runtime.json            # SDK 和运行时版本锁定
├── package.json                 # 依赖
├── bun.lock                     # 锁文件
├── tsconfig.json                # TypeScript 配置
├── .flow/                       # hs 本地状态（不入库）
└── node_modules/                # Linux 依赖
```

空白模板用 `agents/main.md` 而不是 `director.md`。两者都是你要改的起点。

## 每个文件是做什么的

| 文件 | 作用 |
|---|---|
| `huasheng-flow.json` | 工作流身份（`id`、`name`、`version`）、平台配置 |
| `.mcp.json` | MCP 服务声明，指向构建好的 `dist/*.js` |
| `settings.json` | 选择主 agent 文件 |
| `agents/` | 业务步骤、工具用法、完成条件。模型运行时读这个 |
| `skills/` | 工作流运行时 agent 的业务知识。不是 hs 插件的 `flows` |
| `src/flow.ts` | 用 MCP SDK 声明的模型侧工具 |
| `src/provider.ts` | 实现 `FlowProjectProvider`：`getSnapshot()` 和 GUI 处理器如 `onProjectRename` |
| `src/project.ts` | 读写项目数据文件，转换成 `MTProject` |
| `scripts/build.ts` | 把 `src/*.ts` 和依赖打包到 `dist/*.js`（沙箱里没有 node_modules） |
| `flow.pack.json` | 作者构建命令和 ZIP 文件选择 |
| `flow.runtime.json` | 锁定 SDK 和运行时版本。这个文件要入库 |
| `package.json`、`bun.lock` | 依赖。两个都要入库 |
| `.flow/` | hs 本地状态（锁、升级暂存、打包输出）。不入库 |

## 三种 skills

三种不同的 skills 容易搞混：

1. **hs 插件的 `flows`** 教你的编程 agent 怎么做工作流。
2. **项目的 `.claude/skills/project-snapshot`** 在初始化时从 SDK 文档生成，帮你开发时理解。
3. **工作流的 `skills/` 目录** 教工作流自己的 agent 在生产时怎么做。

它们是独立的。前两个帮开发；第三个随工作流一起发布。

想改导演请求确认时的措辞，可以给编程助手一个小任务。**交给 AI**：

```text
从 settings.json 找到实际启用的 agent，指出请求确认的指令，以及 flow.pack.json 中打包该指令的条目。在指令源码中把措辞改成 ［新的说法］，不要改构建产物。停掉 dev 后运行 hs flow pack，在文件清单里指出这份 agent 文件。
```

**自己动手**：打开 `settings.json` 看启用的是哪个 agent，在 `agents/` 下对应的文件里改措辞，再运行 `hs flow pack`，在归档清单里找这份 agent 文件。只改开发用的 skill，用户看不到效果。

## SDK 和运行时版本

`flow.runtime.json` 中的 `sdkVersion` 和 `runtimeVersion` 分别记录项目锁定的 SDK 和运行时版本。更新 hs 不会改动它们。在项目目录里运行 `hs flow upgrade --check` 查看推荐版本，再决定是否[升级项目](upgrading.md)。

## 构建步骤

`flow.pack.json` 声明构建命令：

```json
{
  "build": "bun run scripts/build.ts",
  "files": ["dist", "agents", "skills", ".claude-plugin", ".mcp.json", "settings.json"]
}
```

hs 在 dev 启动前和打包前跑 `build`。构建把 `src/*.ts` 和依赖打包到 `dist/*.js`，因为云端沙箱里没有 node_modules。`files` 选择进 ZIP 的内容；模板打包构建好的代码、agents、skills 和清单文件，不打包源码。

## dev 不监听文件

`hs flow dev` 跑一次构建，冻结一份插件副本，跑那份副本。改了源码后，用 Ctrl-C 停掉 dev，再重新启动。它不监听文件，也不自动重新构建。

加依赖：

**交给 AI**：

```text
请给这个工作流加依赖 ［包名］：在电脑上的源码目录运行 bun add --lockfile-only ［包名］，只更新 package.json 和 bun.lock，不要在本机 bun install 覆盖 node_modules。然后重启 hs flow dev，让 hs 在 Linux 里安装；在 hs flow shell 里跑 bun run typecheck，停掉 dev 后运行 hs flow pack，确认构建把它打进了 dist/。
```

**自己动手**：

```bash
bun add --lockfile-only <package>  # 只更新 package.json 和 bun.lock
```

然后重启 dev；hs 给 Linux 装这个包。只改 `package.json` 不更新 `bun.lock` 会让 dev 停在 `FLOW_LOCK_OUTDATED`。想复用现成的卡片交互（比如音色选择），见[公共组件](shared-components.md)。

## 运行时目录

| 变量 | 指向什么 |
|---|---|
| `CLAUDE_PLUGIN_ROOT` | 插件源码，挂载到容器里的 `/plugin` |
| `CLAUDE_PROJECT_DIR` | 项目数据目录（默认在宿主的 `~/.hs/projects/<uuid>`） |
| `FLOW_USER_DIR` | 共享用户数据目录（运行时提供时；空值表示不可用） |

代码里用这些变量，不要硬编码路径。工具和 provider 是独立进程，共享文件，不共享内存。

## 接下来读什么

| 你想做的事 | 去哪读 |
|---|---|
| 在网页里显示进度和结果 | [项目快照](snapshot.md) |
| 加 agent 能调的工具 | [工具](tools.md) |
| 找出为什么某处失败了 | [调试](debugging.md) |
| 发布工作流 | [发布](publishing.md) |
| 对照一个完整工作流的目录 | [示例工作流](../examples/) |
