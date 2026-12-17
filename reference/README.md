# 工作流开发参考

[English](README.en.md) · **简体中文**

查工作流包、沙箱、API 和编辑器协议，先看工程的 `flow.runtime.json`。查命令、审核和公开规则，先看 `hs version`。第一次开发工作流可以从[开发教程](../docs/README.md)开始。

## 先读你项目锁定的版本

`sdkVersion` 决定接口和类型，`runtimeVersion` 标识执行环境。升级 hs 不会自动改动这两个值。项目已安装依赖时，优先看 `node_modules/huasheng-flow-sdk/docs/`，再按 SDK 的 `package.json` 中的 `types` 找到类型声明。交给编程助手开发时，让它先列出这两个版本、用到的声明位置和准备改的文件。

### 版本

这里收录了部分发布版本。按项目记录的版本打开对应一行。找不到时，请用工程里所装 SDK 的文档和声明。

| SDK | 运行时 | 作者手册 | 包与插件 | 项目快照 | 类型 |
|---|---|---|---|---|---|
| [0.6.30](sdk/0.6.30/) | 0.2.0-preview.44 | [开发与验证](sdk/0.6.30/DEVELOPMENT.md) | [插件规范](sdk/0.6.30/PLUGIN-SPEC.md) | [快照规范](sdk/0.6.30/PROJECT-SNAPSHOT.md) | [声明](sdk/0.6.30/index.d.ts) |
| [0.6.28](sdk/0.6.28/) | 0.2.0-preview.42 | [开发与验证](sdk/0.6.28/DEVELOPMENT.md) | [插件规范](sdk/0.6.28/PLUGIN-SPEC.md) | [快照规范](sdk/0.6.28/PROJECT-SNAPSHOT.md) | [声明](sdk/0.6.28/index.d.ts) |
| [0.6.26](sdk/0.6.26/) | 0.2.0-preview.40 | [开发与验证](sdk/0.6.26/DEVELOPMENT.md) | [插件规范](sdk/0.6.26/PLUGIN-SPEC.md) | [快照规范](sdk/0.6.26/PROJECT-SNAPSHOT.md) | [声明](sdk/0.6.26/index.d.ts) |
| [0.6.24](sdk/0.6.24/) | 0.2.0-preview.38 | [开发与验证](sdk/0.6.24/DEVELOPMENT.md) | [插件规范](sdk/0.6.24/PLUGIN-SPEC.md) | [快照规范](sdk/0.6.24/PROJECT-SNAPSHOT.md) | [声明](sdk/0.6.24/index.d.ts) |

## 按对象查规格

以下两张索引直达 **SDK 0.6.28** 对应章节。其他版本请从上表进入。

| 对象 | 规格入口 |
|---|---|
| 工作流包 | [目录结构](sdk/0.6.30/PLUGIN-SPEC.md#目录结构) · [huasheng-flow.json](sdk/0.6.30/PLUGIN-SPEC.md#huasheng-flowjson) · [flow.pack.json](sdk/0.6.30/PLUGIN-SPEC.md#打包配置可选) |
| 进程与指令 | [.mcp.json](sdk/0.6.30/PLUGIN-SPEC.md#mcpjson) · [主 agent 与 settings.json](sdk/0.6.30/PLUGIN-SPEC.md#settingsjson) · [hooks](sdk/0.6.30/PLUGIN-SPEC.md#hookshooksjson) |
| 沙箱与数据 | [代码、当前项目和用户目录](sdk/0.6.30/DEVELOPMENT.md#3-认识源码与三个运行目录) · [可用变量](sdk/0.6.30/PLUGIN-SPEC.md#可用变量) · [本地素材与跨项目存储](sdk/0.6.30/PLUGIN-SPEC.md#用户的素材与跨项目数据) |
| 运行与调度 | [模型工具](sdk/0.6.30/PLUGIN-SPEC.md#模型工具) · [后台任务](sdk/0.6.30/PLUGIN-SPEC.md#插件自己的后台任务) · [并发与成本](sdk/0.6.30/PLUGIN-SPEC.md#并发与成本) |
| 对话交互 | [提问](sdk/0.6.30/PLUGIN-SPEC.md#向用户提问) · [卡片声明与操作](sdk/0.6.30/PLUGIN-SPEC.md#界面卡片mcp-apps) · [卡片沙箱与资源](sdk/0.6.30/PLUGIN-SPEC.md#沙箱与资源) |
| 编辑器 | [项目 provider](sdk/0.6.30/DEVELOPMENT.md#4-实现项目-provider) · [保存和刷新](sdk/0.6.30/DEVELOPMENT.md#5-谁修改数据谁触发刷新) · [编辑方法](sdk/0.6.30/PLUGIN-SPEC.md#编辑方法) |
| 快照与时间线 | [结构](sdk/0.6.30/PROJECT-SNAPSHOT.md#结构) · [进入编辑页的条件](sdk/0.6.30/PROJECT-SNAPSHOT.md#页面什么时候进入编辑页) · [渐进出片](sdk/0.6.30/PROJECT-SNAPSHOT.md#渐进出片先交骨架再逐镜替换) · [字幕与文稿](sdk/0.6.30/PROJECT-SNAPSHOT.md#字幕成片字幕与左侧文稿是两件事) |
| 媒体处理 | [资源地址](sdk/0.6.30/PLUGIN-SPEC.md#资源地址) · [ffmpeg](sdk/0.6.30/PLUGIN-SPEC.md#ffmpeg) · [html-to-video](sdk/0.6.30/PLUGIN-SPEC.md#html-to-video-命令) |
| 运行错误 | [错误码、加载失败与日志](sdk/0.6.30/PLUGIN-SPEC.md#错误码与日志) |

例如，当前这期的文稿保存在 `CLAUDE_PROJECT_DIR`。要让下期沿用主播署名，检查 `FLOW_USER_DIR` 是否可用。它为空时只保留当前项目的设置，别自行猜测用户目录。

### 按能力查 API

[官方工具](sdk/0.6.30/PLUGIN-SPEC.md#官方工具)列出模型可调用的工具。写 TypeScript 时，从 [index.d.ts](sdk/0.6.30/index.d.ts) 查函数，按函数签名中的工具名查 [GatewayToolArgs](sdk/0.6.30/index.d.ts#L814) 和 [GatewayToolResults](sdk/0.6.30/index.d.ts#L1115)。例如 `listVoices()` 对应 `list_voices`。

| 能力 | 声明入口 |
|---|---|
| 模型与后台通知 | [llm、notifyAgent](sdk/0.6.30/index.d.ts#L792-L812) |
| 音色、配音、语音识别与配乐 | [listVoices、tts、asr、recommendBgm、listBgm、generateBgm](sdk/0.6.30/index.d.ts#L1532-L1547) |
| 导出、抠像与检索 | [mtToVideo、personMatting、materialSearch、webSearch、webImageSearch](sdk/0.6.30/index.d.ts#L1553-L1569) |
| 图片与视频生成 | [imageGeneration、videoGeneration](sdk/0.6.30/index.d.ts#L1578-L1597) |
| 上传与素材库 | [ossUploadPresign、assetList、assetGet 等](sdk/0.6.30/index.d.ts#L1600-L1621) |
| 积分余额 | [getPointBalance](sdk/0.6.30/index.d.ts#L1624) |
| 编辑器数据类型 | [project-snapshot.d.ts](sdk/0.6.30/project-snapshot.d.ts) · [mt-project.d.ts](sdk/0.6.30/mt-project.d.ts) |

## 命令、审核与公开

hs 独立发布。SDK 归档中的发布示例保留了当时的行为，可能与当前审核流程不同。特别是审核通过后是否公开，以及再次提交会怎样影响在审版本，都要按所用 hs 版本核对。

| 要查什么 | 本机 | 在线 |
|---|---|---|
| 命令与参数 | `hs help flow` | [工作流命令](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/reference/cli.md#工作流) |
| 审核、试用新版与公开 | `hs docs read flows/publishing --lang zh` | [发布指南](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/flows/publishing.md) |
| 命令报错 | `hs help errors` | [错误码](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/reference/errors.md) |

## 归档来源与校验

`sdk/<版本>/` 由发布归档生成，保留历史版本，只读。发现问题请[反馈](https://github.com/huasheng-labs/huasheng-flows/issues)，由后续版本修正。

- [source.json](sdk/0.6.30/source.json) 记录来源、版本、下载地址、归档和文件的 SHA-256。早期版本还用 [public_edits](sdk/0.6.26/source.json) 记录公开副本改写过的文件及其校验值。
- [translations.json](sdk/0.6.24/translations.json) 记录 0.6.24 补译的英文插件与快照规范。0.6.26 和 0.6.28 的英文文档随 SDK 发布。中英文有出入时以中文原文为准。
- [public-links.json](sdk/0.6.30/public-links.json) 记录替换失效链接后的 SHA-256。0.6.28 的公开副本与该记录一致。

**校验 0.6.24 和 0.6.26 的公开插件规范**　这两个版本先替换了失效链接，再调整公开措辞和示例。旧记录中的摘要对应中间版本。检查最终的中英文公开文件，请在 `huasheng-flows/reference/` 目录运行 `shasum -a 256 -c public-specs.sha256`，四项都应显示 `OK`。可直接查看[公开副本校验清单](public-specs.sha256)。

校验下载的 SDK 包时，用对应版本 `source.json` 里的 `sdk_sha256`。该值只用于发布包。需要核对原始接口时，请以项目实际安装的 SDK 为准。
