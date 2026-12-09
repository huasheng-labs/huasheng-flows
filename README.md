<div align="center">

<img src=".github/assets/banner.zh.png" alt="花生工作流" width="100%">

<p></p>

[![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![Examples](https://img.shields.io/badge/examples-2-00a1d6?style=flat-square)](examples)
[![SDK](https://img.shields.io/badge/SDK-0.6-00a1d6?style=flat-square)](reference/sdk)

[English](README.en.md) · **简体中文**

</div>

---

开发花生工作流（Flow）的官方资料：教程、按版本存放的 SDK 规范、可运行的示例工作流，以及共用的卡片组件。
**适合谁**：想用 [hs](https://github.com/huasheng-labs/huasheng-cli) 开发自己的工作流，并发布到花生工作流库的作者，以及替作者写代码的编程助手。只想用工作流做视频，看 [huasheng-cli](https://github.com/huasheng-labs/huasheng-cli) 就够了。

## 和 huasheng-cli 的关系

| | [huasheng-cli](https://github.com/huasheng-labs/huasheng-cli) | huasheng-flows（本仓库） |
|---|---|---|
| 是什么 | 命令行工具 `hs`：做视频，也用来开发工作流 | 开发工作流的教程、规范、示例和组件 |
| 讲什么 | 安装、接入 AI 客户端、做视频、命令参考、`hs flow` 命令 | 工作流怎么设计和实现、SDK 规范、示例代码 |
| 什么时候变 | hs 发新版时 | SDK 发新版或做法更新时 |

本仓库不收集作者自己的工作流。你的工作流放在你自己的项目里开发，用 `hs flow publish` 发布到花生工作流库。

## 从示例开始

下面每一步都有两种做法：把「交给 AI」那段复制给你的编程助手（DeepSeek Harness、Codex、Claude Code、Cursor 等），或者按「自己动手」的命令操作。

### 1. 安装并登录 hs

**交给 AI**：把这段发给你的编程助手：

```text
请帮我安装花生命令行 hs，并把它接入你自己。按当前系统执行：

macOS / Linux：curl -fsSL https://raw.githubusercontent.com/huasheng-labs/huasheng-cli/main/install.sh | sh
Windows PowerShell：irm https://raw.githubusercontent.com/huasheng-labs/huasheng-cli/main/install.ps1 | iex
Windows CMD：powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/huasheng-labs/huasheng-cli/main/install.ps1 | iex"

装好后把 hs 接入你所在的客户端：如果你是 DeepSeek Harness，把 https://github.com/huasheng-labs/huasheng-cli.git 克隆到 ~/huasheng-cli，安装其中的 dsh/ 目录作为插件（有 plugin_manager 就用 install_bundle，否则让我在 Plugins → Add plugin 里选这个目录）；其他客户端运行 hs docs read connect --lang zh，按里面的说明接入。需要重开会话就告诉我。然后运行 hs auth login，把登录地址给我，由我在浏览器里确认。最后用 hs account 查一次我的账号和积分余额，确认能用。这一步不要创建视频，也不要花积分。
```

**自己动手**：

macOS / Linux：

```bash
curl -fsSL https://raw.githubusercontent.com/huasheng-labs/huasheng-cli/main/install.sh | sh
hs auth login
```

Windows，在 PowerShell 里：

```powershell
irm https://raw.githubusercontent.com/huasheng-labs/huasheng-cli/main/install.ps1 | iex
hs auth login
```

`hs auth login` 会打开浏览器，你在页面上确认后就登录了。用 npm 安装、更新和卸载见[安装指南](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/install.md)。

### 2. 克隆本仓库并运行一个示例

**交给 AI**：把这段发给你的编程助手：

```text
请把 https://github.com/huasheng-labs/huasheng-flows.git 克隆到当前目录，进入 examples/news-brief，在后台运行 hs flow dev。首次启动会下载几百 MiB 的本地引擎，等它就绪后把打印的网页地址和 hs flow shell 命令给我，由我在 Chrome 里试用。不要加 --script，也不要替我在页面里发消息：创建项目和对话会花我的积分。我说停再停掉 dev。
```

**自己动手**：

```bash
git clone https://github.com/huasheng-labs/huasheng-flows.git
cd huasheng-flows/examples/news-brief
hs flow dev
```

`hs flow dev` 在前台运行，用默认 Chrome 配置打开本地开发页。在页面里说一个方向，比如「做一期今天的 AI 新闻」。开发时创建项目和对话会消耗账号积分，先用短需求试。按 Ctrl-C 停止。

### 3. 改成你要的工作流

**交给 AI**：在编程助手里打开你放工作流的目录，把这段发给它：

```text
我想基于 huasheng-flows 仓库的 examples/news-brief 做自己的工作流：［要做什么视频、用户提供什么、哪一步要用户确认］。把这个示例目录复制到 ［新目录名］（已存在就停下问我），把 package.json 和 huasheng-flow.json 的 name 改成 ［新名称］。先读 README.md、AGENTS.md 和 agents/director.md，再按需求改 agents/ 和 src/。
以项目锁定的 SDK 版本为准：看 flow.runtime.json 的 sdkVersion，读 node_modules/huasheng-flow-sdk/docs/ 和它的类型声明（还没有 node_modules 时读 huasheng-flows 仓库 reference/sdk/ 下同版本的目录），不要凭记忆猜接口。改完在 hs flow dev 打印的 hs flow shell 里运行 bun run typecheck，停掉 dev 后运行 hs flow pack。告诉我改了哪些文件、检查结果和怎么在 dev 页面上验收。不要发布，也不要在页面里试制花积分，除非我同意。
```

**自己动手**：

1. 把 `examples/news-brief`（或 `examples/tier-list`）整个目录复制到你自己的位置，改掉 `package.json` 和 `huasheng-flow.json` 里的 `name`。
2. 按[教程](docs/README.md)改 `agents/` 里的指令和 `src/` 里的工具。接口以项目 `flow.runtime.json` 锁定的 SDK 版本为准，见 [SDK 参考](reference/README.md)。
3. 重启 `hs flow dev` 试用；`dev` 不监听文件，改完源码要停掉再启动。
4. 停掉 dev，运行 `hs flow pack` 检查打包结果。准备好再按[发布](docs/publishing.md)上架。

想从最小的模板起步，用 `hs flow init`，见[做第一个工作流](docs/quickstart.md)。

## 内容

### 教程（docs/）

| 页面 | 内容 |
|---|---|
| [教程索引与学习路径](docs/README.md) | 从哪里读起 |
| [做第一个工作流](docs/quickstart.md) | 模板跑起来、改指令、预览、打包 |
| [工作流概念](docs/concepts.md) · [项目结构](docs/project.md) | 工作流和花生怎么连接，每个文件做什么 |
| [项目快照](docs/snapshot.md) · [工具](docs/tools.md) | 时间线、渐进出片、字幕；配音、素材、生成、上传 |
| [卡片](docs/gui.md) · [卡片设计规范](docs/card-design.md) · [公共组件](docs/shared-components.md) | 在对话里收集用户决定 |
| [平台规则](docs/platform-rules.md) · [最佳实践](docs/best-practices.md) · [调试](docs/debugging.md) | 限制、推荐做法、排错 |
| [发布](docs/publishing.md) · [升级](docs/upgrading.md) | 详情页、审核、版本；升级 SDK |

### SDK 参考（reference/）

[SDK 参考](reference/README.md)按版本存放 SDK 自带的作者手册、插件规范、快照规范和类型声明，从 SDK 生成，只读。读你项目 `flow.runtime.json` 锁定的那个版本。

### 示例工作流（examples/）

| 示例 | 演示什么 |
|---|---|
| [从夯到拉排行榜](examples/tier-list/) | 从文稿、口播录音或一个题目做档位排行视频：选图卡（MCP Apps）、音色选择组件、HTML 录制成视频、浏览器内抠图、渐进出片、积分余额检查、用 hook 保护生成文件 |
| [资讯快报](examples/news-brief/) | 把一个方向的当天新闻做成约 1 分钟竖屏快报：选新闻卡和分镜卡（先检查再出卡）、固定版式 HTML 画面、渐进出片、推荐音色、跨项目记住设置 |

### 公共组件（packages/）

| 包 | 用途 |
|---|---|
| [voice-picker](packages/voice-picker/) | 音色选择卡：公共和克隆音色、试听、确认 |

用法见[使用公共组件](docs/shared-components.md)。

## 反馈

- 教程、规范、示例或组件的问题：在本仓库[提 issue](https://github.com/huasheng-labs/huasheng-flows/issues)，写清页面或目录、你期望的内容和实际看到的内容。
- `hs` 命令本身的问题：到 [huasheng-cli 的 issues](https://github.com/huasheng-labs/huasheng-cli/issues) 反馈。
- 想改文档或示例：见[贡献指南](CONTRIBUTING.md)。

提 issue 时不要贴凭据、带签名的媒体链接或用户数据。

## 许可证

本仓库的教程、示例工作流和公共组件都以 [MIT 许可证](LICENSE)开放：可以复制、修改，用在你自己的工作流里，包括商用。
