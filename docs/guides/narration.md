# 给分镜配音并选择音色

[English](narration.en.md) · **简体中文**

正式合成会消耗积分。先用预录样音选出合适的音色，再用实际配音时长安排画面。

## TTS 和配音

**SDK 函数**　`listVoices`、`tts`

**模型工具**　`mcp__huasheng-tools__list_voices`、`mcp__huasheng-tools__tts`

用户创建项目时已选音色，就让模型把首轮消息里的 `voice_id` 和 `voice_type` 传给你的工具。否则可以先用 `publicVoiceOptions()` 列出公共音色。用户选好音色并同意花积分合成后，在工具处理函数里调用 `narrate`。

```ts
import { listVoices, tts } from 'huasheng-flow-sdk'

export async function publicVoiceOptions() {
  const { voices } = await listVoices({ voice_type: 0 })
  return voices.flatMap(({ name, voice_type, engines }) =>
    engines.map(({ voice_id, model_name, preview_url }) =>
      ({ name, voice_type, voice_id, model_name, preview_url }))
  )
}

export async function narrate(text: string, voice_id: number, voice_type: 0 | 1) {
  const { audio_url, duration_ms, srt } = await tts({
    text, voice_id, voice_type, subtitle: true,
  })
  const seconds = duration_ms !== undefined && duration_ms > 0
    ? duration_ms / 1000
    : undefined
  return { audio_url, seconds, srt }
}
```

- `voice_type` 为 `0` 表示公共音色，`1` 表示用户本人的克隆音色。把选中的 `engines[].voice_id`（数字）和所属音色的 `voice_type` 一起传入。
- 公共音色按近期使用人数降序排列。每个音色的第一个合成版本是推荐版本。精准自然版、情感充沛版、标准朗读版的价格依次降低，英文朗读推荐前两种。
- 免费试听用预录样音 `preview_url`，保留完整签名。没有这个字段时提示暂无样音。调用 `tts` 会花积分。
- `duration_ms` 是可选字段。若 `seconds` 缺失，先测量音频时长再安排分镜。配音、时长和字幕已按所选语速处理，避免再次变速。
- `subtitle: true` 表示请求 SRT 字幕。字幕生成失败时，仍可能收到音频，此时没有 `srt` 字段。

`audio_url` 是有效期为 7 天的签名地址。把完整地址写进项目文件和快照，在过期前提交快照，平台采纳后会将音频转存到长期存储。

要改分镜时长，可以让编程助手从配音结果入手。**交给 AI**：

```text
找到这个工作流处理 tts() 结果的地方。对照项目已安装的 SDK 声明（node_modules/huasheng-flow-sdk/），模拟一段 2400 毫秒的配音写个测试，不调用线上服务。跑 bun test 和 bun run typecheck，告诉我分镜时长是怎么算的。
```

对应分镜在时间线上应该长 2.4 秒，而不是 2400 秒，也不是按字数估出来的时长。返回的音频地址应原样保留。

想让用户在卡片里试听、挑选音色，不必自己画页面，见[公共组件](shared-components.md)里的 voice-picker。

[返回工具指南](tools.md) · [让配音和文稿对齐](subtitles.md)
