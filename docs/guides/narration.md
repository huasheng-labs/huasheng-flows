# 给分镜配音并选择音色

[English](narration.en.md) · **简体中文**

正式合成会消耗积分。先用预录样音选出合适的音色，再用实际配音时长安排画面。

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

[返回工具指南](tools.md) · [让配音和文稿对齐](subtitles.md)
