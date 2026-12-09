[English](README.en.md) · **简体中文**

# 从夯到拉排行榜（tier-list）

一个完整可运行的花生工作流示例。用户给一篇口播稿、一段口播音频或一个题目，工作流做出「从夯到拉」排行榜视频：左列档位、右侧白板，口播点评到哪个物品，物品就在中央亮相，说到档位时飞进那一档，底部是字幕。

原工作流作者：**litingyu**。本目录是在原作基础上整理出的公开示例，供工作流作者阅读和改造。

## 这个示例演示了什么

| 能力 / 写法 | 在这个示例里怎么用 | 代码位置 |
|---|---|---|
| 两个 MCP server | `flow` 放模型工具和 hook 工具，`provider` 只负责项目快照；两边只通过项目目录里的文件交换状态 | [.mcp.json](.mcp.json)、[src/flow.ts](src/flow.ts)、[src/provider.ts](src/provider.ts) |
| MCP Apps 卡片（选图卡） | `hd_pick_card` 带 `_meta.ui.resourceUri`，在对话里出一张卡片：每个物品一行候选图，用户点图换选、选横竖屏，一次提交。卡片专用的 `hd_card_state` / `hd_card_apply` 设为 `visibility: ['app']`，模型看不到；提交后卡片用 `ui/message` 替用户发一条消息，Agent 按消息继续 | [src/lib/pick-card.ts](src/lib/pick-card.ts)、[src/web/pick-card.js](src/web/pick-card.js) |
| 共享组件：音色选择卡 | 用 `@huasheng-labs/voice-picker` 的 `registerVoicePicker` 注册 `show_voice_picker`，试听用官方样音、确认后写回 `plan.json`；示例里关掉了音量滑杆（`volume: false`），因为成片不应用口播音量 | [src/flow.ts](src/flow.ts)、[src/lib/voice-choice.ts](src/lib/voice-choice.ts) |
| 渐进快照 | 分镜校验通过就交骨架快照（每镜一个「生成中」占位），网页立刻进编辑页；配好音换成真实时长，录好一段换一段画面，失败的段标 `failed`。每步完成后调 `notifyFlowProjectUpdated`，拒收原因记进 `exec/snapshot-rejections.jsonl` | [src/lib/snapshot.ts](src/lib/snapshot.ts)、[src/lib/mt.ts](src/lib/mt.ts)、[src/lib/render.ts](src/lib/render.ts) |
| 网页录成视频（html-to-video） | 画面是一张纯函数式的 HTML 档位板，按镜切成 ≤40 秒的段，用沙箱自带的 `html-to-video` 命令并发录制；截图用沙箱里的 `ffmpeg` 从 webm 里截帧 | [src/lib/html-to-video.ts](src/lib/html-to-video.ts)、[src/lib/recording-frames.ts](src/lib/recording-frames.ts)、[src/web/board.js](src/web/board.js) |
| 浏览器里抠图 | 搜图候选在录制浏览器里判断类型（透明图 / 纯色底 / 实拍），只真抠要选用的那张，抠不了的显示成白边卡片 | [src/web/cutout.js](src/web/cutout.js)、[src/lib/images.ts](src/lib/images.ts) |
| 花生米（余额）检查 | 开场用 `hd_estimate` 说明每分钟成片的花费；开工前、出片前查 `get_point_balance`；任一付费调用报余额不足就停下、保存已完成的部分，充值后接着做 | [src/lib/balance.ts](src/lib/balance.ts)、[src/lib/estimate.ts](src/lib/estimate.ts)、[agents/main.md](agents/main.md) |
| Hooks | `UserPromptSubmit` 每轮把项目进度交给模型（`inject_context`）；`PreToolUse` 拦下模型用 Write / Edit / Bash 手改工具生成的 `gen/`（`guard_gen`）。两个 hook 都是 `mcp_tool` 类型 | [hooks/hooks.json](hooks/hooks.json)、[src/lib/guard.ts](src/lib/guard.ts) |
| 后台并行 | 搜图开始时在后台配音，出选图卡前 `hd_tts` 取结果 | [src/lib/voicing.ts](src/lib/voicing.ts)、[src/lib/pool.ts](src/lib/pool.ts) |
| 上传口播对齐 | `hd_asr` 转写用户音频，`hd_align` 用编辑距离把分镜文字对到逐字时间上 | [src/lib/align.ts](src/lib/align.ts) |
| 临时地址刷新 | 配音、上传口播、封面先存本地副本再上传；交快照前地址快过期就从副本重传 | [src/lib/voice-asset.ts](src/lib/voice-asset.ts)、[src/lib/media-refresh.ts](src/lib/media-refresh.ts) |
| 项目封面 | 出片时用片尾终局画面排一张 16:9 封面，写进快照的 `presentation.cover` | [src/lib/cover.ts](src/lib/cover.ts) |
| 提示词与工具收窄 | `agents/main.md` 的 `tools:` 只列本工作流的工具和少量官方工具；开头有保密段；每个工具都有中文 `title`，由测试检查 | [agents/main.md](agents/main.md)、[tests/tool-titles.test.ts](tests/tool-titles.test.ts) |

## 运行

前提：已安装并登录花生命令行 `hs`，并装好 [Bun](https://bun.sh)。安装步骤见 [huasheng-cli 安装说明](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/install.md)。

**交给 AI**：在编程助手里打开本目录，把这段发给它：

```text
这是花生工作流示例 tier-list。请先读 README.md，在本目录运行 bun install、bun run typecheck 和 bun test，把结果告诉我。都通过后在后台运行 hs flow dev，把打印的网页地址和 hs flow shell 命令给我，由我在 Chrome 里试用。不要替我在页面里发消息：创建项目和对话会花我的积分。
```

**自己动手**：在本目录里：

```sh
bun install
bun run typecheck
bun test
hs flow dev
```

`hs flow dev` 启动前会按 [flow.pack.json](flow.pack.json) 的 `build` 执行一次 `bun run build`（[scripts/build.ts](scripts/build.ts) 把 `src/flow.ts`、`src/provider.ts` 打成 `dist/` 下的单文件）。改了源码要重启 `hs flow dev`。

打包检查用 `hs flow pack`。包里只有 `huasheng-flow.json`、`.mcp.json`、`agents`、`dist`、`hooks`、`settings.json`、`skills`，README 和测试不进包。

## 用 AI 编程助手改造

把这个目录拷出来，在新目录里打开你的 AI 编程助手，给它一段明确的需求。

**交给 AI**：例如把这段发给它：

```text
这是一个花生工作流示例，先读 README.md、agents/main.md 和 skills/tier-list/SKILL.md。把它改成「购物避坑榜」：档位固定为「闭眼买 / 看情况 / 别买」三档，颜色用绿、黄、红；片尾加一句「你踩过哪个坑？」作为片尾标题。要求：
1. 把 package.json 和 huasheng-flow.json 的 name 改成 shopping-tier-list，并把 agents/main.md tools: 里所有 mcp__plugin_tier-list_flow__ 前缀换成 mcp__plugin_shopping-tier-list_flow__；
2. 改 src/lib/plan.ts 的 DEFAULT_TIERS 和 skill 文档里的缺省档位，提示词里的档名示例一起改；
3. 不改录制、快照、选图卡的代码；SDK 接口以 flow.runtime.json 锁定的版本和 node_modules/huasheng-flow-sdk/ 里的文档、类型声明为准，不要凭记忆猜；
4. 改完跑 bun run typecheck 和 bun test，修到全部通过，再运行 hs flow pack。告诉我改了哪些文件；在 hs flow dev 里试做三件物品的片子会花积分，先问我。不要发布。
```

**自己动手**：按上面四条逐项改，再运行 `bun run typecheck`、`bun test` 和 `hs flow pack`，最后在 `hs flow dev` 里做一条三件物品的片子。

改动工具时注意：新增模型工具要同时写中文 `title` 并加进 `agents/main.md` 的 `tools:`；只给卡片或 hook 用的工具设 `visibility: ['app']`，不进 `tools:`。

## 文件地图

| 路径 | 内容 |
|---|---|
| [huasheng-flow.json](huasheng-flow.json) | 工作流清单：名称、展示名、描述、推理开关（`hs-thinking`） |
| [.mcp.json](.mcp.json) | 两个 MCP server：`flow`（`dist/flow.js`）、`provider`（`dist/provider.js`） |
| [settings.json](settings.json) | 指定主 agent 为 `main` |
| [agents/main.md](agents/main.md) | 主 agent 提示词：保密段、制作流程、只打断一次、花生米、快照被拒怎么修 |
| [skills/tier-list/](skills/tier-list/SKILL.md) | `script.md` / `plan.json` 格式、事件时刻、音效；`references/` 里是搜图检查清单和查资料规则 |
| [skills/project-snapshot/](skills/project-snapshot/SKILL.md) | 项目快照与成片 MTProject 规范及类型声明（来自 huasheng-flow-sdk 的文档副本） |
| [hooks/hooks.json](hooks/hooks.json) | `UserPromptSubmit` 与 `PreToolUse` 两个 hook |
| [src/flow.ts](src/flow.ts) | 模型工具（`hd_*`）、音色选择卡、hook 工具的注册 |
| [src/provider.ts](src/provider.ts) | 项目快照 server：`getSnapshot`、改名、拒收记录 |
| [src/lib/](src/lib) | 各步骤实现：`plan.ts` 校验、`timing.ts` 时间轴与字幕、`images.ts` 搜图与联系表、`render.ts` 分段录制、`snapshot.ts` / `mt.ts` 快照、`gateway.ts` 官方工具调用等 |
| [src/web/](src/web) | 在浏览器里跑的脚本：`board.js` 档位板画面、`cutout.js` 抠图、`pick-card.js` 选图卡 |
| [fonts/](fonts) | 档位板用的思源黑体 Heavy / Bold 和授权文本，随包发布；出片前由 `src/lib/fonts.ts` 上传一次，换进录制页面 |
| [tests/](tests) | `bun test` 单元测试（[bunfig.toml](bunfig.toml) 预载 `tests/setup.ts`，项目目录指到临时目录） |
| [scripts/build.ts](scripts/build.ts) | 按 `.mcp.json` 把 server 打成单文件 |
| [flow.pack.json](flow.pack.json) | 打包时执行的构建命令和进包文件 |
| [flow.runtime.json](flow.runtime.json) | 锁定的 SDK 与运行环境版本（用 `hs flow upgrade` 升级，不要手改） |

开场花费参考的数值写在 [src/lib/estimate.ts](src/lib/estimate.ts) 的 `PER_MINUTE` / `MINUTES_PER_MINUTE`，要和技能详情页上的预估保持一致；运行时读不到详情页，详情页改了要同步改这里。

## 致谢

原工作流「从夯到拉排行榜」由 **litingyu** 设计和实现，包括档位板画面、动效节奏、抠图、选图卡和整套制作流程。本示例在原作基础上去掉了开发过程记录，改用公开发布的音色选择卡组件，并把字体换成随包发布的思源黑体。

字体：[思源黑体](https://github.com/adobe-fonts/source-han-sans)（Source Han Sans CN 2.005），Adobe 出品，按 [SIL Open Font License 1.1](fonts/OFL.txt) 授权。
