# Search, generate and upload media

[简体中文](media.md) · **English**

Decide which sources you can use. Get approval and [check the balance](tools.en.md#check-the-balance-first) before paid generation.

## Material search

**SDK function:** `materialSearch()`

**Model tool:** `material_search`

Search for footage by description. Pass the narration length in milliseconds as `duration_ms` to filter out clips that are too short. Set `recall_material_source` to choose the sources.

| Flag | Searches |
|---|---|
| `0` (default) | Cloud materials only (same as `search_footage`) |
| `1` | User's own uploaded materials only |
| `2` | Both user's materials and cloud materials |

Check `is_my_upload` to identify the source. Cloud results omit this field.

```ts
import { materialSearch } from 'huasheng-flow-sdk'

const result = await materialSearch({
  query: 'city night skyline',
  duration_ms: 3500,
  recall_material_source: 2,  // Search both
})

for (const clip of result.candidates) {
  const source = clip.is_my_upload ? 'user' : 'cloud'
  console.log(clip.clip_id, source, clip.duration_ms)
}
```

Set the visual node’s `src` to the selected `clip.video_url`. If `candidates` is empty, rephrase the scene description or relax `requirement` and try again.

## Image and video generation

**SDK functions:** `imageGeneration()`, `videoGeneration()`

**Model tools:** `image_generation`, `video_generation`

This example uses the image generation parameters from [SDK 0.6.28](https://github.com/huasheng-labs/huasheng-flows/blob/main/reference/sdk/0.6.28/index.d.ts#L984-L999). Running it costs credits. Check which models and aspect ratios your project’s pinned SDK supports first.

```ts
import { imageGeneration } from 'huasheng-flow-sdk'

const { image_urls } = await imageGeneration({
  model: 'doubao-seedream-5-0-flash-260915',
  prompt: 'A lightning strike over a city',
  ratio: '16:9',
})
const imageUrl = image_urls[0]
if (!imageUrl) throw new Error('No image returned')
```

Set the image node’s `src` to `imageUrl`. For video, call `videoGeneration()` with the [video generation parameters](https://github.com/huasheng-labs/huasheng-flows/blob/main/reference/sdk/0.6.28/index.d.ts#L1000-L1036) and set the video node’s `src` to the returned `video_url`.

## Upload local files

**SDK function:** `ossUploadPresign()`

**Model tool:** `oss_upload_presign`

Upload local files before using them in a cloud snapshot. This example uses a small file named `output.mp4` in the current project directory. Request a signature, then send a PUT request with the same bytes and all the returned headers.

```ts
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ossUploadPresign } from 'huasheng-flow-sdk'

const dir = process.env.CLAUDE_PROJECT_DIR
if (!dir) throw new Error('Missing CLAUDE_PROJECT_DIR')
const bytes = await readFile(join(dir, 'output.mp4'))
const signed = await ossUploadPresign({
  size: bytes.length,
  md5: createHash('md5').update(bytes).digest('hex'),
  file_name: 'output.mp4',
  content_type: 'video/mp4',
})
const response = await fetch(signed.upload_url, {
  method: 'PUT',
  headers: signed.headers,
  body: bytes,
  redirect: 'error',
})
if (!response.ok) throw new Error(`Upload failed: HTTP ${response.status}`)
const videoUrl = signed.url
```

After the upload succeeds, write `videoUrl` into the project file and snapshot. Submit the snapshot before `signed.expires_at` (Unix seconds). Keep signed URLs out of logs. Local previews in `hs flow dev` also accept project-relative paths.

## Record HTML animations

**Command:** `html-to-video`

Create `slides/index.html` under the project or user directory. Run the command from the parent of `slides` to record eight seconds. In `hs flow dev`, the command uploads an archive of the site, so remove any private files first.

```bash
html-to-video ./slides --width 1920 --height 1080 --duration-ms 8000
```

Read one line of JSON from stdout and check the exit code and `ok`. On success, use `video_url` (WebM) in a `video` node. Add `--out slides.webm` to download it locally, or `--out slides.mp4` for the HEVC version at `mp4_url`.

The page must load within about ten seconds. Use relative paths for images, fonts and scripts on the site. External resources need permanent HTTPS URLs that allow cross-origin requests. Run `html-to-video --help` for all options and see the [example Flows](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples/) for recording code.

## Media URL rules

**Use URLs returned by platform tools as-is.** Keep the query parameters. There is no need to upload the file again while the URL is valid.

| URL type | Expiry | What to do |
|---|---|---|
| Cloud footage, generated images and HTML recordings | Permanent | Use directly |
| TTS `audio_url` | 7 days | Submit a snapshot before expiry |
| Your own footage from search (`is_my_upload: true`) | 24 hours | Submit a snapshot before expiry |
| Generated `video_url` | About 2 hours | Submit a snapshot before expiry |
| Read URL for an uploaded file (`url`) | Until `expires_at` | Submit a snapshot after the upload succeeds and before expiry |

The platform saves temporary resources needed to render the snapshot, including `src` for video, audio, images and subtitles. Once saved, that version still works after the original URLs expire. The platform does not save HTML at `userData.htmlUrl`.

If the plugin or another tool will need the file later, save a copy in the project directory while the URL is valid. Reusing expired URLs can cause snapshot rejection. Upload your own files again to obtain fresh URLs. See [Resource URLs](https://github.com/huasheng-labs/huasheng-flows/blob/main/reference/sdk/0.6.28/PLUGIN-SPEC.en.md#resource-urls).

**Never put API keys or credentials in code.** The Runtime supplies authentication for all platform tools and SDK functions.

[Tools](tools.en.md) · [Add visuals to the timeline](snapshot.en.md)
