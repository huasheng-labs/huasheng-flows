# 工具

[English](tools.en.md) · **简体中文**

工作流 SDK 提供生产能力函数：配音、素材检索、图片和视频生成、文件上传。模型也有对应的官方网关工具。这页讲怎么给工作流加一个模型能调的工具、SDK 里有什么可用、怎么用，以及媒体地址规则。

## 给 agent 加一个工具

**交给 AI**：在编程助手里打开工作流项目，把这段发给它：

```text
请给这个工作流加一个模型能调的工具：［工具做什么、输入什么、返回什么、要不要花积分］。照 src/flow.ts 里现有工具的写法用官方 MCP SDK 注册，写清 title、description 和 inputSchema；需要平台能力就调 huasheng-flow-sdk 的函数。以项目锁定的 SDK 版本为准：看 flow.runtime.json 的 sdkVersion，读 node_modules/huasheng-flow-sdk/docs/ 和它的类型声明，不要凭记忆猜接口。结果要写进项目文件的，保存后调用 notifyFlowProjectUpdated()。在 agents/ 的主 agent 指令里写清什么时候调用；frontmatter 有 tools: 就把新工具加进去。改完在 hs flow shell 里跑 bun run typecheck，停掉 dev 后运行 hs flow pack。告诉我改了哪些文件、怎么在 dev 页面上验收。不要在页面里试制花积分，也不要发布。
```

**自己动手**：

1. 在 `src/flow.ts`（或 `.mcp.json` 里声明模型工具的那个服务）用官方 MCP SDK 注册工具：精确的输入 schema、给模型看的描述、模型能读懂的结果。只读工具设 `readOnlyHint: true`，失败用 `isError` 报告。做法见[最佳实践](best-practices.md#给模型精确的工具)。
2. 在处理函数里调下面列出的 SDK 函数。函数签名以项目锁定版本的类型声明为准（`node_modules/huasheng-flow-sdk/`，或 [SDK 参考](../reference/README.md)里同版本的 `index.d.ts`）。
3. 结果要进预览时，先写进项目文件，再 `await notifyFlowProjectUpdated()`。
4. 在 `agents/` 的主 agent 指令里写一句什么时候调用它。frontmatter 用 `tools:` 收窄了工具时，把新工具加进去，名字形如 `mcp__plugin_<工作流名>_<服务名>__<工具名>`（见[从夯到拉排行榜示例](../examples/tier-list/agents/main.md)）。
5. 重启 `hs flow dev`，在 `hs flow shell` 里运行 `bun run typecheck`，在页面上让 agent 调一次；停掉 dev 后运行 `hs flow pack`。

## TTS 和配音

**SDK 函数：** `tts()`、`listVoices()`

**模型工具：** `tts`、`list_voices`

两者调同一个平台服务。插件代码（`src/flow.ts`）里用 SDK 函数；模型直接调工具。

```ts
import { tts, listVoices } from 'huasheng-flow-sdk'

// 选音色：公共音色按近期使用人数从高到低排，越靠前越常用
const { voices } = await listVoices({ voice_type: 0 })
const voice = voices[0]!
// engines 是这个音色可选的合成版本，第一项是推荐版本
const engine = voice.engines[0]!

// 拿配音和字幕
const result = await tts({
  text: 'When lightning strikes...',
  voice_id: engine.voice_id,
  voice_type: voice.voice_type,
  subtitle: true,
})
// result.audio_url (7 天后过期)
// result.duration_ms
// result.srt (subtitle: true 时返回字幕字符串)
```

- `voice_id` 是数字，取自 `engines[].voice_id`：选哪个合成版本，就传那一项的 `voice_id`。
- 合成版本影响音质和计费：精准自然版、情感充沛版、标准朗读版，价格依次降低。英文朗读推荐用精准自然版或情感充沛版。
- 只是让用户试听、比较音色时，用 `engines[].preview_url`（预录样音，不扣花生米），不要为试听调 `tts()`。

`audio_url` 7 天后过期。原样写进项目文件和快照；平台收到快照时转成永久存储。

要改分镜时长，可以让编程助手从配音结果入手。**交给 AI**：

```text
找到这个工作流处理 tts() 结果的地方。对照项目已安装的 SDK 声明（node_modules/huasheng-flow-sdk/），模拟一段 2400 毫秒的配音写个测试，不调用线上服务。跑 bun test 和 bun run typecheck，告诉我分镜时长是怎么算的。
```

对应分镜在时间线上应该长 2.4 秒，而不是 2400 秒，也不是按字数估出来的时长。返回的音频地址应原样保留。

想让用户在卡片里试听、挑选音色，不必自己画页面，见[公共组件](shared-components.md)里的 voice-picker。

## 素材检索

**SDK 函数：** `materialSearch()`

**模型工具：** `material_search`

按画面描述检索素材。`recall_material_source` 标志控制检索范围：

| 标志 | 检索什么 |
|---|---|
| `0`（默认） | 只检索云端素材（和 `search_footage` 一样） |
| `1` | 只检索用户自己上传的素材 |
| `2` | 检索用户素材和云端素材 |

结果带 `is_my_upload` 来区分来源：

```ts
import { materialSearch } from 'huasheng-flow-sdk'

const result = await materialSearch({
  query: '城市夜景天际线',
  duration_ms: 3500,
  recall_material_source: 2,  // 两边都查
})

for (const clip of result.candidates) {
  // clip.video_url: 云端的是永久地址，is_my_upload 的是 24 小时临时地址
  // clip.is_my_upload: 用户素材为 true，云端素材为 false
  // clip.duration_ms, clip.cover_url, clip.description
}
```

**地址有效期：**
- 云端素材（`is_my_upload: false` 或没写）：永久地址
- 用户上传素材（`is_my_upload: true`）：临时地址，24 小时后过期

临时地址要在过期前提交进快照；平台会永久存储它们。

## 图片和视频生成

**SDK 函数：** `imageGeneration()`、`videoGeneration()`

**模型工具：** `image_generation`、`video_generation`

用提示词生成图片或视频。两者都返回能直接用的地址：

```ts
import { imageGeneration } from 'huasheng-flow-sdk'

const result = await imageGeneration({
  prompt: 'A lightning strike over a city',
  size: [1920, 1080],
})
// result.image_url
```

返回的地址遵循同样规则：在过期前写进快照，平台会存储。

## 先查余额

**SDK 函数：** `getPointBalance()`

**模型工具：** `get_point_balance`

派很多子 agent 或批量调付费工具的工作流，能在几分钟内花光用户的积分。开始批量工作前，先查余额：

```ts
import { getPointBalance } from 'huasheng-flow-sdk'

const { total_remain, package_remain, single_remain } = await getPointBalance({})

const estimatedCost = agentCount * costPerAgent
if (total_remain < estimatedCost) {
  // 先告诉用户；让他们选小一点的范围或充值
}
```

用 `total_remain` 比较（扣除过期和冻结后的可用积分）。调用只读、不花积分。

## 上传本地文件

**SDK 函数：** `ossUploadPresign()`

**模型工具：** `oss_upload_presign`

沙箱里生成的文件（录制、合成）要上传后才能用进快照：

```ts
import { ossUploadPresign } from 'huasheng-flow-sdk'

const result = await ossUploadPresign({
  file_path: '/workspace/projects/2233/output.mp4',
})
// result.url: 永久地址
```

把返回的 `url` 写进项目文件和快照。本地路径只在 `hs flow dev` 预览里能用；云端项目需要上传后的地址。

## 录制 HTML 动画

**命令：** `html-to-video`

在沙箱里把 HTML 页面录成视频。用它做带文字、图形或脚本的动画分镜：

```bash
html-to-video ./slides --width 1920 --height 1080 --duration-ms 8000
```

命令往 stdout 输出 JSON，带 `video_url`（webm，带透明通道）。传 `--out <path>` 可以下载到本地。按成片尺寸录制页面；动画播放指定时长。

页面要在约 10 秒内加载完。相对路径能用（图片、字体、脚本）；目录成为站点根。录完后，用 `video` 节点把视频放进时间线。见 `html-to-video --help` 完整选项。[示例工作流](../examples/)都用这条命令录制画面，可以对照它们的录制代码。

## 媒体地址规则

**原样使用平台工具返回的地址。** 不要改、不要重新上传、不要去掉查询参数。

| 地址类型 | 有效期 | 怎么做 |
|---|---|---|
| 云端素材地址 | 永久 | 直接用 |
| TTS `audio_url` | 7 天 | 在过期前提交进快照；平台会存储 |
| 用户素材地址（`is_my_upload: true`） | 24 小时 | 在过期前提交进快照；平台会存储 |
| 生成的图片/视频 | 不定 | 在过期前提交进快照；平台会存储 |
| 上传的文件（`oss_upload_presign`） | 永久 | 直接用 |

平台收到带临时地址的快照时，会下载并转成永久存储。之后，项目文件能继续用原地址；平台知道它们映射到存储的文件。

如果插件自己过期后还需要文件内容，在有效期内下载到项目目录，或重新调工具拿新地址。

**绝不在代码里放 API 密钥或凭据。** 运行时给所有平台工具和 SDK 函数提供身份验证。

## 接下来读什么

| 你想做的事 | 去哪读 |
|---|---|
| 理解项目布局 | [项目结构](project.md) |
| 显示进度和结果 | [项目快照](snapshot.md) |
| 找出为什么某处失败了 | [调试](debugging.md) |
| 发布工作流 | [发布](publishing.md) |
