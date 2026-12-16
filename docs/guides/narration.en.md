# Narrate scenes and choose a voice

[简体中文](narration.md) · **English**

Synthesis costs credits. Use recorded samples to pick a voice, then time the visuals to the actual narration.

## TTS and narration

**SDK functions** · `listVoices` and `tts`

**Model tools** · `mcp__huasheng-tools__list_voices` and `mcp__huasheng-tools__tts`

If the user picked a voice when creating the project, pass the `voice_id` and `voice_type` from the first message to your tool. Otherwise, use `publicVoiceOptions()` to offer public voices. Call `narrate` from the tool handler once the user has chosen a voice and wants to spend credits on synthesis.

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

- `voice_type` is `0` for a public voice or `1` for the user's own clone. Pass the numeric `voice_id` from the selected entry in `engines` together with the matching voice's `voice_type`.
- Public voices are ranked by the number of recent users, highest first. Each voice lists its recommended engine first. In descending order of cost, the options are natural, expressive and standard narration. The first two are recommended for English.
- For a free preview, play the recorded sample at `preview_url` with its signature intact. If the field is absent, mark the sample unavailable. Calling `tts` spends credits.
- `duration_ms` is optional. If `seconds` is missing, measure the audio before placing the shot. The audio, duration and subtitles already reflect the selected speaking speed. Apply it only once.
- `subtitle: true` requests SRT subtitles. If subtitle generation fails, the audio can still be ready with no `srt` field.

The signed `audio_url` is valid for seven days. Keep the full URL in the project file and snapshot. Submit the snapshot before expiry so the platform can copy the audio to long-term storage when it accepts the snapshot.

To change how shot length is calculated, start from the narration result. **Delegate to AI:**

```text
Find where this Flow consumes tts() results. Using our installed SDK declarations (node_modules/huasheng-flow-sdk/), write a test with a stubbed 2400 ms narration. Don't call the live service. Run bun test and bun run typecheck and tell me how the shot length is calculated.
```

The resulting shot should last 2.4 seconds in the timeline, not 2400 seconds or an estimate based on word count. Keep the returned audio URL intact.

To let users audition and pick a voice in a card without building the page yourself, see voice-picker in [Shared components](shared-components.en.md).

[Tools](tools.en.md) · [Align narration and transcript](subtitles.en.md)
