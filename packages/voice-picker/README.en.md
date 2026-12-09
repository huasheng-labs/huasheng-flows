[简体中文](README.md) · **English**

# @huasheng-labs/voice-picker

The standard voice picker card (MCP Apps) for Huasheng workflows. Any workflow can reuse the same interaction to browse public and cloned voices, switch synthesis versions, play real TTS previews, and write the confirmed choice back to the project.

## Installation

```bash
bun add --lockfile-only @huasheng-labs/voice-picker@github:huasheng-labs/huasheng-flows#voice-picker-v2.5.3
```

This package is not published to npm; install it by git tag. Use the tag of the version you want (`voice-picker-v<version>`); see the [CHANGELOG](CHANGELOG.md) for versions. The command updates only `package.json` and `bun.lock`; restart `hs flow dev` afterwards.

Also install the peer dependencies `@modelcontextprotocol/server` (>= 1.0.0) and `zod` (>= 4.0.0). The package ships TypeScript source (`main` points to `src/index.ts`), so import it from Bun or a bundler that handles TS.

## Integration steps

1. Install this package and its peer dependencies.
2. Call `registerVoicePicker(server, options)` in your MCP server, passing voice lists and the preview and confirm callbacks.
3. Add the origins of remote covers to `resourceDomains`; otherwise the host CSP blocks the images.
4. Tell the agent when to call `show_voice_picker` (example below).

```ts
import { registerVoicePicker } from '@huasheng-labs/voice-picker'

registerVoicePicker(server, {
  listPublicVoices: () => listVoices(0),
  listClonedVoices: () => listVoices(1),
  previewVoice: async ({ engine, voice }) => {
    const result = await tts({
      text: '输入文案，即刻成片，让每个观点，都被看见',
      voice_id: engine.voice_id,
      voice_type: voice.voice_type
    })
    return result.audio_url
  },
  onConfirm: async ({ engine, voice }) => {
    await saveVoice({
      voice_id: engine.voice_id,
      voice_type: voice.voice_type
    })
    return `Narration voice confirmed: ${voice.name}`
  },
  // Optional: return the voice currently saved in the project, so older cards can show "voice changed to X"
  getCurrentVoice: () => readSavedVoice(),
  resourceDomains: ['https://boss.hdslb.com', 'https://i0.hdslb.com'],
  resourceUri: `ui://${pluginId}/voice-picker.html`
})
```

`listVoices`, `tts`, `saveVoice`, and `readSavedVoice` are your own functions. This package does not call any platform tool itself.

Example agent instruction:

```md
Before voice-over, call `show_voice_picker` and wait for the user to preview and confirm in the card. If the project already has a voice, pass `selected_voice_id` and `selected_voice_type`. If you picked voices for the topic, pass `recommended` with a one-line reason. If the user stated a preferred topic or voice type, pass `categories`.
```

## Options

| Option | Required | Description |
|---|---|---|
| `listPublicVoices` | yes | Returns the public voice list (`Voice[]`) |
| `listClonedVoices` | yes | Returns the cloned voice list (`Voice[]`) |
| `onConfirm` | yes | Writes the choice to the project; returns a short summary sent back to the conversation |
| `previewVoice` | no | Returns a preview audio URL; without it the card hides the preview button |
| `speed` | no | `{ min, max, step? }`; the speed slider appears only when set |
| `volume` | no | Defaults to `true`; pass `false` to hide the volume slider when your render pipeline does not apply volume |
| `favorite` | no | `{ get(selection), set(selection, favorite) }`; the favorite button appears only when set |
| `getCurrentVoice` | no | Returns the project's current voice (`VoiceRef`) so older cards can detect "replaced" |
| `resourceDomains` | no | CSP origins for remote static resources such as covers |
| `resourceUri` | no | Card resource URI, default `ui://voice-picker/picker.html` |

See [`src/types.ts`](src/types.ts) for the type definitions.

### Speed and volume

Both are optional. The card only collects the values, previews them, and returns them. Saving to the project and rendering are the workflow's job.

- **Speed**: the slider appears only when you pass `speed: { min, max, step? }`, for example `0.8~1.8` with step `0.1` for the official `tts`. Enabling it means you will re-synthesize at the new speed and handle the resulting changes to audio duration, subtitles, and shot alignment. `show_voice_picker` gains `selected_speed`. During preview, `selection.speed` passed to `previewVoice` is the slider value (empty at normal speed; the `preview_url` sample is used only at normal speed). On confirm, `onConfirm` receives the same `speed`.
- **Volume**: shown by default, range `0~1` (the slider label shows 0~100; double-click the value to reset). `show_voice_picker` gains `selected_volume`. Dragging changes the preview playback volume live, and `onConfirm` receives `selection.volume`. Save it in the project and apply it to the `volume` of the narration audio node at render time. If your render pipeline does not apply volume, pass `volume: false` and the card hides the slider.
- `speed` / `volume` returned by `getCurrentVoice` let the card show the project's current settings. Older cards also show "changed to" when only speed or volume changed.
- Without `speed`, the card shows no speed slider and the related tool parameters are absent. When `previewVoice` is omitted and only a `preview_url` sample exists, a changed speed is approximated with browser playback rate.
- **Favorites**: passing `favorite: { get(selection), set(selection, favorite) }` registers `voice_picker_favorite` and adds a favorite button at the bottom of the full panel. `get` returns whether the voice is a favorite; `set` persists it. Without it there is no button.

### Card interaction

"More voices" asks the host for `fullscreen`: during planning the host opens a split pane; in the editor it opens a dialog. The full panel offers public/cloned tabs, category filters, a voice grid, and a detail column on the right (avatar, tags, subtitle, synthesis version, volume, speed, favorite, preview, confirm). The inline card itself does not scroll; only the grid and detail in the full panel scroll. The left column is at most 1000px wide and centered in the area left of the detail column, which sticks to the right edge. The grid uses container-width breakpoints for 5/4/3/2/1 columns that split the left column evenly (about 144–220px per card); the list is clipped naturally at the panel edge, and the split divider runs the full panel height.

The inline card has two tabs, "口播音色" (voice) and "口播设置" (settings). The voice tab lists up to three voices (the project's current voice is always first and selected, the rest are recommendations). Each row has a 56×56 avatar, name, subtitle, tags, an 18×18 preview icon that appears on hover without taking space, and a 20×20 check circle on the right; the footer has "更多音色" and a white "确认". The settings tab holds the volume and speed sliders, with "试听" and a white "确认" at the bottom. The inline card fills the width the host gives it (a host cap of 480px is recommended) and has an 8% white background with a 12px radius.

When you pass `selected_voice_id` and `selected_voice_type`, or `voice_picker_status` returns the project's current voice, the full panel selects that voice automatically (list order is unchanged) and shows its details; inline also puts it first and selects it. Clicking or previewing only moves the highlight and never reorders the list. If the project has no voice yet, the first voice is selected by default. Confirm is disabled while voice, volume, and speed are all unchanged; changing only volume or speed is enough to confirm. Cloned voices switch the panel to the cloned tab automatically.

### Recommended voices

When the agent picks voices for the topic, pass `recommended: [{ voice_id, voice_type?, reason? }]` (at most 3; `voice_id` is the synthesis version id). The card then recommends exactly these, so the reply and the card match:

- Shown in order, unaffected by category filters, and may mix in cloned voices. The project's current voice still comes first and is selected, with recommendations after it. `voice_id` decides the default synthesis version.
- `reason` (≤ 30 characters) replaces the row subtitle; the full panel detail shows "推荐理由：…".
- `show_voice_picker` checks against the latest list: the returned text states "卡片推荐：A、B" and lists unmatched `voice_id`s separately (the card ignores them). If the list cannot be fetched, no check is done.
- `structuredContent.current` in the result carries the project's current voice (including speed), so the card uses it immediately without waiting for `voice_picker_status`.

`selected_voice_id` / `selected_voice_type` only mark the voice the project **currently uses**. Do not use them to preselect a recommendation, or the recommended voice is treated as "in use" and removed from the recommendations.

### Older cards

Only the card opened by the latest `show_voice_picker` can confirm. Older cards call `voice_picker_status` when opened, when the page becomes visible again, or on mouse enter (at most once per 3 seconds), and lock according to the result:

| State | Card behavior |
|---|---|
| `active` | Interactive |
| `confirmed` | This card confirmed the current voice: the right side shows only "已选音色 X", confirm disabled |
| `replaced` | A newer card was opened or the voice changed again: the right side shows only "已选音色 X" |
| `expired` | This process does not know the card (for example after a restart): shows the current voice if known, otherwise "已选音色" |

A locked card disables confirm, but browsing, filtering, switching synthesis versions, and previewing still work (inline rows show preview on hover). With `getCurrentVoice`, "current voice" follows project data; without it, only confirmations made by cards in this process count.

### Filtering by preference

When public voices carry `category` (the official `list_voices` returns it), the card shows single-select category filters above the list: clicking another category replaces the filter, clicking the active one returns to "all". When `show_voice_picker` receives `categories` (such as `["知识", "情感"]`), the card shows only those categories by default; omitted or empty means the full list. Unknown category names are ignored. The project's current voice stays visible even outside the selected categories, so the user can adjust its volume or speed.

### Performance

- Selecting a voice re-renders only the highlight in the current view and does not refetch lists or covers; the grid re-renders only when filters or categories change.
- Covers use `loading="lazy"` and async decoding, with a neutral placeholder until loaded and a solid placeholder on failure.
- The server caches preview URLs by `voice_type:voice_id`, so concurrent or repeated clicks call `previewVoice` once; failures are not cached. The card also reuses URLs it already has for the same version.
- When `VoiceEngine.preview_url` is set, the card plays that sample directly instead of synthesizing TTS. The official `list_voices` does not return sample URLs yet, so the first preview still waits for one TTS synthesis.

## Tools

| Tool | Visibility | Purpose |
|---|---|---|
| `show_voice_picker` | model | Starts a selection; accepts the current voice, `recommended`, `categories`, and `selected_speed` / `selected_volume`; issues a one-time `request_id` each call |
| `voice_picker_list` | app | Loads public/cloned voices |
| `voice_picker_preview` | app | Creates or fetches real preview audio for the voice, synthesis version, and speed |
| `voice_picker_status` | app | Reports whether this card is still interactive, plus the project's current voice, speed, and volume |
| `voice_picker_favorite` | app | Reads or updates a favorite (registered only with `favorite`) |
| `voice_picker_confirm` | app | Validates the choice on the server (including speed and volume) and writes it to the project |

The model-visible `show_voice_picker` is registered with the Chinese display `title` "选择音色", which hosts can use for the progress block. The `voice_picker_*` tools are card-internal and have no display name.

After a successful confirm, the card sends the summary returned by `onConfirm` back to the conversation via `ui/message` so the agent can continue. The server re-matches `voice_id` against the latest voice list and does not trust display names sent by the card. A successful confirm invalidates the current `request_id`, so older cards cannot write to the project again.

## Host and CSP

The card uses the standard MCP Apps handshake (`ui/initialize`, size reporting, `ui/message`) and works with `AppBridge`-based hosts. The inline card is left-aligned in the host message area; the full panel uses the host's split-pane or dialog surface.

`Voice.cover` may be a data URI. Remote covers require their origin in `resourceDomains`, for example `https://boss.hdslb.com` and `https://i0.hdslb.com`. The card only upgrades `http:` URLs to `https:` and never rewrites hosts. With no cover, an undeclared origin, or a failed load, the card shows a neutral placeholder instead of a fake avatar. Images on `i0`–`i2` and `s0`–`s2.hdslb.com` whose path starts with `bfs/` or `group1/` get an `@Ww_Hh_1c` suffix so the card fetches a display-sized image.

## Development and testing

```bash
cd packages/voice-picker
bun install
bun run typecheck
bun test
```

Tests cover registered tool names and schemas, the card handshake, server-side validation, and card interaction running in a mock DOM. See [CHANGELOG.md](CHANGELOG.md) for release history.
