# 调试

[English](debugging.en.md) · **简体中文**

工作流表现不符合预期时，dev shell、日志和错误消息能帮你找到原因。这页讲调试工具和常见错误。

## dev shell

**交给 AI**：dev 运行时，把这段发给编程助手：

```text
请连到正在运行的 hs flow dev：用它打印的 hs flow shell 命令（形如 hs flow shell ［会话 ID］）进入会话，运行 bun run typecheck 和 bun test，再用 ls $CLAUDE_PROJECT_DIR 看项目数据。把结果和失败的输出告诉我。shell 里只检查、不改文件；要修就改电脑上的源码，告诉我需要重启 dev。
```

**自己动手**：`hs flow dev` 启动时会打印一条 shell 命令：

```
hs flow shell a1b2c3d4
```

把这条命令复制到另一个终端，连到同一个会话。shell 给你一个 dev 容器里的命令提示符：

```bash
bun run typecheck  # 类型检查项目
bun test           # 跑测试
ls $CLAUDE_PROJECT_DIR  # 检查项目数据
cat $CLAUDE_PROJECT_DIR/doc.json  # 读项目文件
```

shell 用来检查和查看，不用来改源码或依赖。在 shell 里的编辑只影响 `hs flow dev` 正在跑的冻结快照；不会到你的源码目录。要改源码，在你电脑上编辑文件，然后重启 dev。

## 日志

**交给 AI**：把这段发给编程助手：

```text
请在 ［要排查的工具或步骤］ 的关键位置加日志：用项目已安装的 huasheng-flow-sdk 导出的 log（以 node_modules/huasheng-flow-sdk/ 里的类型声明为准），记下输入参数、耗时和失败原因，不要记凭据和带签名的媒体链接。日志不要写到 MCP 的 stdout。改完在 hs flow shell 里跑 bun run typecheck，告诉我重启 dev 后在终端和浏览器 Trace 页里看哪几行。不要在页面里试制花积分。
```

**自己动手**：**在插件代码里**，用 SDK 的 `log` 函数：

```ts
import { log } from 'huasheng-flow-sdk'

log.info('配音完成', { duration_ms: result.duration_ms })
log.warn('素材检索没有结果', { query })
log.error('加载项目文件失败', { error: err.message })
```

级别：`debug`、`info`、`warn`、`error`。第二个参数可以是任何值；它出现在日志条目里。

**日志在哪里：**

- **`hs flow dev` 期间：** 日志打到你跑 dev 的终端。它们也出现在浏览器的开发者工具（Trace 页）里，挂在所属的工具调用或 run 下面。
- **云端项目里：** 日志进平台；用户看不到。

**其他日志通道：**

- **stderr 行：** 进程 stderr 的每一行按 `warn` 级别记录。用 SDK `log` 记有意的消息；stderr 留给未捕获的异常。
- **MCP 通知：** 官方 MCP SDK 的 `ctx.mcpReq.log(level, data)` 也会被收集。

## 常见错误

**交给 AI**：遇到错误码时，把这段发给编程助手：

```text
hs flow ［dev、pack 或 publish］ 报了 ［错误码］，完整输出是：［粘贴输出，去掉凭据和带签名的链接］。先运行 hs help errors 查这个错误码，再对照 https://github.com/huasheng-labs/huasheng-flows/blob/main/docs/guides/debugging.md 的常见错误。告诉我原因和修法；只读的检查可以直接做，要运行 hs flow upgrade、改依赖或发布就先问我。
```

**自己动手**：按下表查，表里没有的运行 `hs help errors`。

| 错误 | 什么意思 | 怎么修 |
|---|---|---|
| `FLOW_RUNTIME_UPGRADE_REQUIRED` | 项目锁定的运行时版本太旧，当前 hs 版本跑不了 | 停掉 dev 会话，跑 `hs flow upgrade`，再启动 dev |
| `FLOW_LOCK_OUTDATED` | `package.json` 变了但 `bun.lock` 没变 | 用 `bun add --lockfile-only <pkg>` 更新两个，然后重启 dev |
| `FLOW_PACK_INVALID` | 机器审核在包里发现错误 | 修复 `findings` 列出的问题，再打包 |
| `FLOW_INITIALIZATION_UNCERTAIN` | dev 在提交第一条消息时被中断 | 用打印的 `next_command` 重开（不带 `--script`），检查对话，如果缺消息就从页面发 |
| `FLOW_SESSION_ENDED` | 那个 dev 会话已经不在跑了 | 用当前正在跑的 `hs flow dev` 的 shell 命令 |

**权限和账号错误：**

- `FLOW_PERMISSION_REQUIRED`：发布和管理工作流需要 Flow Studio 权限。
- `FLOW_NOT_LISTED`。先用 `hs flow show <id>` 核对可用版本，再看[试用新版本](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/flows/publishing.md)。
- `ACCOUNT_RESTRICTED`：花生限制了这个账号。联系支持。

完整的错误码和退出码见 hs 的[错误码参考](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/reference/errors.md#工作流开发与发布)。

## 校验失败

`notifyFlowProjectUpdated()` 或模型的 `notify_flow_project_updated` 返回错误时，快照被拒了。原因里有字段路径和哪里错了：

**常见校验问题：**

| 问题 | 错误消息 |
|---|---|
| 缺 `id`、`composition.size` 或 `composition.duration` | 字段路径和「is required」 |
| `revision` 减小了 | 「revision must not decrease」 |
| 媒体地址不合法（不是 https、读不到的域名） | 节点名和「invalid media URL」 |
| `presentation.chapter.chapters` 没升序 | 「chapters must be ascending and within duration」 |
| `presentation.scripts.cues` 重叠或 `start >= end` | 「cues must not overlap」 |

检查错误消息，改项目文件，再通知一次。dev 期间，终端和浏览器 Trace 页会显示原因。在 provider 上实现 `onSnapshotRejected` 来记录开发时的每次拒收（见[项目快照](snapshot.md)）。

**交给 AI**：给助手被拒的字段路径和最小脱敏样例，不要贴整个项目或带签名的媒体链接。例如：

```text
快照被拒：［错误消息和字段路径，比如两条文稿时间重叠］。找到写入这些字段的代码，先用一份最小样例写个测试复现，再修写入逻辑，不要重新生成素材。接口以项目锁定版本的 node_modules/huasheng-flow-sdk/docs/PROJECT-SNAPSHOT.md 和类型声明为准。改完跑 bun test 和 bun run typecheck，告诉我改了哪里。
```

确认样例通过，并在下一次被采纳的快照里核对两句文稿出现的时间；仅仅构建成功不能说明问题已经解决。

**dev 期间会花积分**

在 `hs flow dev` 里创建项目和对话会花你账号的积分。TTS、素材检索、图片生成和其他付费工具收费和云端项目一样。用短文案和小批量测试。

## 接下来读什么

| 你想做的事 | 去哪读 |
|---|---|
| 理解项目布局 | [项目结构](../concepts/project.md) |
| 显示进度和结果 | [项目快照](snapshot.md) |
| 加 agent 能调的工具 | [工具](tools.md) |
| 发布工作流 | [发布](publishing.md) |
