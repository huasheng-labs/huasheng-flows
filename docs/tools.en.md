# Tools

[简体中文](tools.md) · **English**

The Flow SDK provides functions for production: narration, footage search, image and video generation, and file upload. The model also has corresponding official gateway tools. This page describes how to add a tool the model can call, what the SDK makes available, how to use it, and media URL rules.

## Add a tool for the agent

**Delegate to AI:** open the Flow project in your coding agent and send it this:

```text
Please add a tool the model can call to this Flow: [what it does, its inputs, what it returns, whether it spends credits]. Register it with the official MCP SDK the way the existing tools in src/flow.ts are registered, with a clear title, description and inputSchema; call huasheng-flow-sdk functions for platform capabilities. Work against the SDK version the project pins: check sdkVersion in flow.runtime.json and read node_modules/huasheng-flow-sdk/docs/ and its type declarations; do not guess APIs from memory. If results go into the project file, save them and then call notifyFlowProjectUpdated(). In the main agent instructions under agents/, say when to call it; if the frontmatter has tools:, add the new tool there. Then run bun run typecheck in hs flow shell, stop dev and run hs flow pack. Tell me which files you changed and how to test it on the dev page. Do not spend credits on a trial run on the page and do not publish.
```

**Hands-on:**

1. Register the tool with the official MCP SDK in `src/flow.ts` (or whichever server in `.mcp.json` declares model tools): a precise input schema, a description for the model and a result the model can read. Set `readOnlyHint: true` only on read-only tools and report failures with `isError`. See [Best practices](best-practices.en.md#give-the-model-precise-tools).
2. Call the SDK functions listed below in the handler. Their signatures are those of the type declarations of the version your project pins (`node_modules/huasheng-flow-sdk/`, or `index.d.ts` for the same version in the [SDK reference](../reference/README.en.md)).
3. If the result belongs in the preview, write it to the project file first, then `await notifyFlowProjectUpdated()`.
4. In the main agent instructions under `agents/`, add a line saying when to call it. If the frontmatter narrows tools with `tools:`, add the new tool there; its name looks like `mcp__plugin_<flow name>_<server name>__<tool name>` (see the [tier-list example](../examples/tier-list/agents/main.md)).
5. Restart `hs flow dev`, run `bun run typecheck` in `hs flow shell`, and have the agent call it once on the page; stop dev and run `hs flow pack`.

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

## Material search

**SDK function:** `materialSearch()`

**Model tool:** `material_search`

Searches for footage by description. The `recall_material_source` flag controls what to search:

| Flag | Searches |
|---|---|
| `0` (default) | Cloud materials only (same as `search_footage`) |
| `1` | User's own uploaded materials only |
| `2` | Both user's materials and cloud materials |

Results include `is_my_upload` to distinguish sources:

```ts
import { materialSearch } from 'huasheng-flow-sdk'

const result = await materialSearch({
  query: 'city night skyline',
  duration_ms: 3500,
  recall_material_source: 2,  // Search both
})

for (const clip of result.candidates) {
  // clip.video_url: permanent if from cloud, 24h temporary if is_my_upload
  // clip.is_my_upload: true for user's materials, false for cloud
  // clip.duration_ms, clip.cover_url, clip.description
}
```

**URL expiry:**
- Cloud materials (`is_my_upload: false` or absent): permanent URLs
- User's uploaded materials (`is_my_upload: true`): temporary URLs, expire in 24 hours

Submit temporary URLs in a snapshot before they expire; the platform stores them permanently.

## Image and video generation

**SDK functions:** `imageGeneration()`, `videoGeneration()`

**Model tools:** `image_generation`, `video_generation`

Generate images or videos from prompts. Both return URLs you can use directly:

```ts
import { imageGeneration } from 'huasheng-flow-sdk'

const result = await imageGeneration({
  prompt: 'A lightning strike over a city',
  size: [1920, 1080],
})
// result.image_url
```

The returned URLs follow the same rules: write them into the snapshot before they expire, and the platform stores them.

## Check the balance first

**SDK function:** `getPointBalance()`

**Model tool:** `get_point_balance`

A Flow that dispatches many sub-agents or calls paid tools in bulk can spend all of a user's credits in minutes. Before starting batch work, check the balance:

```ts
import { getPointBalance } from 'huasheng-flow-sdk'

const { total_remain, package_remain, single_remain } = await getPointBalance({})

const estimatedCost = agentCount * costPerAgent
if (total_remain < estimatedCost) {
  // Tell the user first; let them choose a smaller scope or top up
}
```

Compare against `total_remain` (usable credits after expired and excluding frozen). The call is read-only and costs nothing.

## Upload local files

**SDK function:** `ossUploadPresign()`

**Model tool:** `oss_upload_presign`

Files you generate in the sandbox (recordings, composites) must be uploaded before you can use them in the snapshot:

```ts
import { ossUploadPresign } from 'huasheng-flow-sdk'

const result = await ossUploadPresign({
  file_path: '/workspace/projects/2233/output.mp4',
})
// result.url: permanent URL
```

Write the returned `url` into the project file and snapshot. Local paths only work in `hs flow dev` preview; cloud projects need uploaded URLs.

## Record HTML animations

**Command:** `html-to-video`

Records an HTML page to video in the sandbox. Use it for animated clips with text, graphics or scripts:

```bash
html-to-video ./slides --width 1920 --height 1080 --duration-ms 8000
```

The command outputs JSON to stdout with `video_url` (webm with transparency). Pass `--out <path>` to download it locally. Record the page at the composition size; animations play for the specified duration.

The page must load in about 10 seconds. Relative paths work (images, fonts, scripts); the directory becomes the site root. After recording, place the video in the timeline with a `video` node. See `html-to-video --help` for full options. The [example Flows](../examples/) record their pictures with this command; compare their recording code.

## Media URL rules

**Write URLs returned by platform tools as-is.** Do not modify, re-upload, or strip query parameters.

| URL type | Expiry | What to do |
|---|---|---|
| Cloud material URLs | Permanent | Use directly |
| TTS `audio_url` | 7 days | Submit in snapshot before expiry; platform stores it |
| User material URLs (`is_my_upload: true`) | 24 hours | Submit in snapshot before expiry; platform stores it |
| Generated images/videos | Varies | Submit in snapshot before expiry; platform stores it |
| Uploaded files (`oss_upload_presign`) | Permanent | Use directly |

When the platform receives a snapshot with temporary URLs, it downloads and converts them to permanent storage. After that, the project file can keep using the original URLs; the platform knows they map to stored files.

If the plugin needs the file contents itself after expiry, download it to the project directory while valid, or call the tool again for a new URL.

**Never put API keys or credentials in code.** The Runtime supplies authentication for all platform tools and SDK functions.

## Where to go next

| You want to | Read |
|---|---|
| Understand the project layout | [The project](project.en.md) |
| Show progress and the result | [Project snapshot](snapshot.en.md) |
| Find out why something failed | [Debugging](debugging.en.md) |
| Publish the Flow | [Publishing](publishing.en.md) |
