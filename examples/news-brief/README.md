[English](README.en.md) · **简体中文**

# 资讯快报（news-brief）

说一个方向，这个工作流自动找当天（或本周）的新闻，写稿、配音、配画面，做成约 1 分钟的 9:16 竖屏资讯快报。主推科技 / AI、时政、财经，也能做游戏、汽车、科学、航天、影视、动漫。

<img src="docs/phone-cover.png" width="240" alt="开场封面：栏目标题、日期和今天 5 件事的清单">

原作者：**jinghuan**。这里是整理后公开的示例版本，用来给工作流作者参考和复制。

## 这个示例演示了什么

- **对话卡片（MCP Apps）先检查再出**：`src/news.ts` 的选新闻卡片和 `src/storyboard-card.ts` 的分镜卡片都是内联 html 资源（`ui://…`），用 postMessage 上的 JSON-RPC 和平台通信。带卡片的工具只要被调就会留下一张卡片，所以内容检查放在没有卡片的 `check_news` / `check_storyboard` 里，通过后才调不带参数的 `save_news` / `save_storyboard`。卡片上的决定走 `decide_*`（`visibility: ['app']`，模型看不到），对话里的同意走 `confirm_*`，两条路写同一份状态。
- **渐进出片**：分镜一确认，快照里每镜一个 `userData.pending: true` 的占位，项目页立刻进入编辑页；之后每配好一句、每录好一段都保存 `doc.json` 并 `notifyFlowProjectUpdated()`，画面逐镜替换。见 `src/project.ts` 的 `toMt()`。
- **固定版式的 html 画面**：`src/visuals.ts` 生成开场、新闻页、结尾三种 1080×1920 的 html，用沙箱里的 `html-to-video` 命令录成视频。一条新闻的几个分镜拼成一页录一次，快照里用 `start` / `end` 指向这一镜在录像里的位置。素材视频放在 html 下面的素材轨上，从 html 留出的透明窗口透出来。
- **代码负责排版**：`src/lines.ts` 按字宽和词边界断标题、字幕（不在英文名、数字和单位中间断行），录制时页面里再实测一次，超出的通过 `layout_problems` 交回模型改短。
- **画面先看再录**：`pick_media` 给每镜挑一个画面（原文配图、素材库视频或搜图）并生成缩略图，模型用 Read 看过，再用 `review_media` 判 `ok` / `cut`（裁掉角落水印）/ `alternative` / `search`，全部判过才能 `make_visuals`。
- **音色**：`src/voices.ts` 列出推荐的播报音色；用户在入口选了名单外的音色时，开工前用 `ask_question` 问一次。换音色时先用新音色把全部分镜配好，都成功才一起换上（`swapVoice`）。
- **每轮注入项目现状**：`hooks/hooks.json` 的 `UserPromptSubmit` hook 调 `inject_context`（只给平台调），把进度、在等用户决定的卡片、署名和音色提示交给模型。
- **跨项目记住设定**：主播署名、各板块的封面标题、主题色存在用户目录（`FLOW_USER_DIR`），下一期同一板块直接沿用。见 `src/host.ts`。
- **两个写入方共用一份数据**：工具和网页编辑经 `update()`（SQLite 文件锁、锁内重读、原子替换）写 `doc.json`，运行时 agent 也可以直接改文件再调 `notify_flow_project_updated`；不认识的字段原样保留。
- **带错误码的工具错误**：`src/tool-errors.ts` 的 `withFlowErrors` 让 `FlowProjectError` 的错误码和重试建议穿过 MCP 调用。

## 运行

先装好 hs CLI 并登录，见 [安装说明](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/install.md)。

**交给 AI**：在编程助手里打开本目录，把这段发给它：

```text
这是花生工作流示例 news-brief。请先读 README.md 和 AGENTS.md，运行 hs auth status 确认已登录（没登录就运行 hs auth login，把登录地址给我，由我在浏览器里确认）。然后在本目录后台运行 hs flow dev，把打印的网页地址和 hs flow shell 命令给我，由我在 Chrome 里试用。不要替我在页面里发消息：一期大约花 200–225 积分。
```

**自己动手**：在本目录执行：

```sh
hs auth login
hs flow dev
```

依赖由 hs 在 Linux 容器里安装，不用在本机 `bun install`。打开 dev 输出的网页，在输入框里说一个方向，比如「做一期今天的 AI 新闻」。卡片出来后勾选新闻、确认封面标题和署名，点「开始制作」。做完在编辑页预览、导出。改了源码要重启 `hs flow dev`。

想全自动跑一遍，可以输入：`做一期今天的 AI 科技资讯快报，你定，全自动做完`。预期一轮做完、不停下来问，成片约 60–90 秒：开场封面、5 条新闻（每条开头有「0N / 05」序号）、结尾页。

本机检查与打包：

```sh
bun install          # 只用于本机类型检查和测试
bun run typecheck
bun test
# 先停止 hs flow dev，再执行：
hs flow pack
```

一期大约消耗 200–225 花生米（约 70 秒成片），其中工具费约 100–120，其余是模型费。主模型和推理深浅写在主 agent 文件 [agents/director.md](agents/director.md) 的 `model`、`effort` 里，推理开关写在 [huasheng-flow.json](huasheng-flow.json) 的 `hs-thinking`。

## 用 AI 编程助手改造它

`AGENTS.md`（`CLAUDE.md` 引用它）是给编程助手看的规则。

**交给 AI**：把下面这段交给助手，就能改出一个新的栏目：

```text
在这个工作流里加一个「体育」板块：在 src/sections.ts 加一行 sport（封面标题「体育资讯快报」，按天收新闻），在 agents/director.md 的「板块」里写清体育新闻收什么、不收什么（只收赛果和官方消息，比分写清赛事和时间），先问方向的选项保持 6 个不变。按 AGENTS.md 的规则改，SDK 接口以 flow.runtime.json 锁定的版本和 node_modules/huasheng-flow-sdk/ 里的文档为准。改完跑 bun run typecheck 和 bun test，再运行 hs flow pack，告诉我怎么在 hs flow dev 里验证。不要发布。
```

**自己动手**：在 `src/sections.ts` 加一行板块定义，在 `agents/director.md` 的「板块」里写清收录规则，再跑上面「运行」一节的检查和打包命令。

其他常见改法：换版式和配色（`src/visuals.ts`）、换推荐音色（`src/voices.ts`）、调整字数和过渡词规则（`src/flow.ts` 的 `LIMITS`、`leadWords`）。改了工具的名字、参数或规则，记得同步改 `agents/director.md`。

## 文件地图

| 路径 | 内容 |
|---|---|
| `agents/director.md` | 运行时 agent 的完整流程：先问方向、全托管条件、板块规则、按天 / 按周、写稿、分镜、配音、挑图审图、出片、修改 |
| `skills/storyboard/` | 把文稿断成分镜的规则（一句一镜，文字一字不改） |
| `skills/project-snapshot/` | 项目快照写法和字段类型（从 SDK 拷来，归本项目维护） |
| `src/flow.ts` | 模型工具：`get_project`、`set_host`、`synthesize_voices`、`pick_media`、`review_media`、`make_visuals`、`edit_headline`、`update_clip_text`、`insert_clip`，以及 hook 用的 `inject_context` |
| `src/news.ts` | 选新闻卡片：`check_news`、`save_news`、`get_news`、`decide_news`、`confirm_news` |
| `src/storyboard-card.ts` | 分镜卡片：`check_storyboard`、`save_storyboard`、`get_storyboard`、`decide_storyboard`、`confirm_storyboard` |
| `src/provider.ts` | 项目数据 server：`getSnapshot` 和网页改名 |
| `src/project.ts` | `doc.json` 结构、带锁的 `update()`、转成 MTProject 时间线、配音、媒体地址检查 |
| `src/visuals.ts` | 版式（开场、新闻页、结尾）、新闻图池、素材候选、整条新闻拼页录制 |
| `src/lines.ts` | 按字宽和词边界断标题、字幕；录制时的页面内实测脚本 |
| `src/sections.ts` | 板块表：名字、默认封面标题、片尾说法、默认时间范围 |
| `src/voices.ts` | 推荐播报音色；用户点名和入口选的音色怎么认 |
| `src/host.ts` | 署名、各板块用过的封面标题、主题色，存在用户目录 |
| `src/tool-errors.ts` | `withFlowErrors`：保留错误码和重试建议 |
| `src/project.test.ts` | `mediaUrl` 的单元测试 |
| `hooks/hooks.json` | 每轮对话前调 `inject_context` |
| `scripts/build.ts` | 把 `.mcp.json` 里的 server 打成单文件 `dist/*.js` |
| `flow.pack.json` / `flow.runtime.json` | 打包清单；固定的 SDK 与 Runtime 版本 |
| `DESCRIPTION.md` | 发布后的工作流详情页正文（给用户看） |
| `docs/` | 工作流封面图、生成它的 html、两张成片截图 |

## 已知限制

- 新闻来自网页搜索，事实要用户核对。
- 原文配图角落的小水印 agent 偶尔会漏看。
- 用户在入口特意选了网站默认音色时，会被当成没选：平台提醒里分不出是用户选的还是默认的。
- 改一句话或换一镜画面，要整条新闻重录（花费不变，等待从约 5 秒变成约 15 秒）。

## 致谢

这个工作流由 **jinghuan** 设计和编写，本仓库收录的是整理后的公开版本。
