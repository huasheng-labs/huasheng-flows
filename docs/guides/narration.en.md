# Narrate scenes and choose a voice

[简体中文](narration.md) · **English**

Synthesis costs credits. Use recorded samples to pick a voice, then time the visuals to the actual narration.

## TTS and narration

**SDK functions:** `tts()`, `listVoices()`

**Model tools:** `tts`, `list_voices`

Both call the same platform service. Use SDK functions in plugin code (`src/flow.ts`); the model calls tools directly.

```ts
import { tts, listVoices } from 'huasheng-flow-sdk'

// Pick a voice: public voices are sorted by recent number of users, most used first
const { voices } = await listVoices({ voice_type: 0 })
const voice = voices[0]!
// engines are the synthesis versions this voice offers; the first is recommended
const engine = voice.engines[0]!

// Get narration with subtitles
const result = await tts({
  text: 'When lightning strikes...',
  voice_id: engine.voice_id,
  voice_type: voice.voice_type,
  subtitle: true,
})
// result.audio_url (expires in 7 days)
// result.duration_ms
// result.srt (subtitle string when subtitle: true)
```

- `voice_id` is a number taken from `engines[].voice_id`: pass the `voice_id` of the version you pick.
- The version (`model_name`) affects quality and cost: `精准自然版`, `情感充沛版` and `标准朗读版`, in decreasing price. For English narration use `精准自然版` or `情感充沛版`.
- To let users preview and compare voices, use `engines[].preview_url` (a pre-recorded sample, no Peanut Points charged); do not call `tts()` for previews.

The `audio_url` expires in 7 days. Write it into the project file and snapshot as-is; the platform converts it to permanent storage when it receives the snapshot.

To change how shot length is calculated, start from the narration result. **Delegate to AI:**

```text
Find where this Flow consumes tts() results. Using our installed SDK declarations (node_modules/huasheng-flow-sdk/), write a test with a stubbed 2400 ms narration. Don't call the live service. Run bun test and bun run typecheck and tell me how the shot length is calculated.
```

The resulting shot should last 2.4 seconds in the timeline, not 2400 seconds or an estimate based on word count. Keep the returned audio URL intact.

To let users audition and pick a voice in a card without building the page yourself, see voice-picker in [Shared components](shared-components.en.md).

[Tools](tools.en.md) · [Align narration and transcript](subtitles.en.md)
