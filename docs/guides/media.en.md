# Search, generate and upload media

[简体中文](media.md) · **English**

Decide which sources you can use. Get approval and [check the balance](tools.en.md#check-the-balance-first) before paid generation.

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

The page must load in about 10 seconds. Relative paths work (images, fonts, scripts); the directory becomes the site root. After recording, place the video in the timeline with a `video` node. See `html-to-video --help` for full options. The [example Flows](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples/) record their pictures with this command; compare their recording code.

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

[Tools](tools.en.md) · [Add visuals to the timeline](snapshot.en.md)
