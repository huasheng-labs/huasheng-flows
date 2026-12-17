---
name: project-snapshot
description: Use when writing or modifying a ProjectSnapshot (when the project page switches from full-screen chat to the editor, pending skeletons and shot-by-shot production, the finished MTProject timeline, source trimming and shot playback positions, finished-video subtitles in timeline.subtitles, editor chapters, the sidebar script in presentation.scripts and the project cover). This includes writing snapshot generation code (getSnapshot), deciding whether the platform should burn in subtitles, documenting video composition in a Flow skill or agent, exporting with mt_to_video, or recording HTML shots with html-to-video.
---

# Project snapshots and the finished MTProject

> This is a huasheng-flow-sdk development specification (the source is `docs/PROJECT-SNAPSHOT.md` in the package). Plugin initialization copies it and the field definitions `project-snapshot.d.ts` and `mt-project.d.ts` into the plugin’s `skills/project-snapshot`. The plugin owns those copies thereafter: SDK upgrades do not change them. After upgrading, compare the new specification and declarations and update your copies yourself.

A project snapshot is the value returned by `getSnapshot`: the finished video `timeline` (MTProject) plus `presentation` (editor chapters, transcript and project cover). The frontend uses the finished video for timeline display and preview; export and `mt_to_video` also render from it. The SDK validates the snapshot against the field definitions before returning it. If invalid, that version never reaches the platform: the frontend stays on the previous version and the notifying caller receives the reason. Use Read to consult the two complete definitions when needed; they take precedence over this guide. For the snapshot itself (`timeline` and the chapters, script and cover in `presentation`), see `project-snapshot.d.ts`; for MTProject nodes and fields, see `mt-project.d.ts`. Both live in `dist/` in the SDK package and alongside this guide in the plugin’s `skills/project-snapshot`.

## Structure

```text
MTProject
├── id                 Required string
├── name               Project name, used as the title in the frontend
├── composition        Required: size [width, height], duration (seconds); optional fps (default 30)
├── timelines[]        Timelines; layers stack bottom to top in array order
│   └── nodes[]        Nodes play sequentially on this timeline
├── subtitles[]        Optional finished-video subtitles drawn above all timelines; see “Subtitles”
└── prefabs[]          Subprojects referenced by prefab nodes by id
```

- Nodes on a timeline run end to end. The playback start of the nth node is the track start plus the placed durations of all preceding nodes; nodes on one track cannot overlap. Put simultaneous content (picture, narration, background music, badges) on separate timelines.
- To leave time empty, fill it with a `placeholder` of that duration so later nodes do not start early.
- The only node types are `video`, `audio`, `image`, `prefab` and `placeholder`. Custom types are not supported. **There is no HTML node**; see “HTML shots” below.
- Every node except `placeholder` needs `src`. Both `image` and `placeholder` must have `duration`.
- Use https for media `src`. Only platform media domains are accepted (`*.hdslb.com`, `*.bilivideo.com` and platform storage domains). Use official tool URLs directly. Submit temporary URLs before expiry; the platform copies media according to its source when it receives the snapshot. Production does not accept local paths: upload sandbox-generated files with `oss_upload_presign` and use the returned `url`. The per-file limit is 5 GB. For expired URLs see “Resource URLs” in `PLUGIN-SPEC.md`. Local development also accepts project-relative paths and absolute paths under the project directory, `FLOW_USER_DIR` or `FLOW_SHARED_USER_DIR`.
- Setting `timelines`, `subtitles` or `prefabs` to `null` is equivalent to an empty list. Omit other fields when not needed; do not set them to `null`.

## When the page enters the editor

The snapshot determines which of two views the project page shows:

| Snapshot | Project page |
|---|---|
| `getSnapshot` returns `null`; `timelines` is empty; the picture track has only plain `placeholder` nodes without `pending`; or there is only audio | **Full-screen chat**: no preview, timeline or sidebar script |
| The picture track has at least one `video` / `image` / `prefab` node with `src`, or a `placeholder` with `userData.pending: true` (or `failed: true`) | **Editor**: preview, timeline, sidebar script and chat appear together so users see the video take shape |

- If an editor snapshot reverts to the state in the first row, the page goes back to chat.
- Show the editor as soon as the user confirms the storyboard. Do not wait until the whole video is complete for the first submission. See “Progressive production: submit a skeleton, then replace each shot”.
- Only the snapshot matters. Saying “done” in chat or sending a video link does not change the view. The platform rereads the snapshot at startup, after a successful web edit, after an update notification (`notifyFlowProjectUpdated()` / `notify_flow_project_updated`), and before each conversation turn ends. If you change project files without notifying it, the page updates only at the end of the turn.
- When the timeline has nodes but still falls in the first row (e.g. only plain placeholders and audio), the SDK and platform warn that this version leaves the page in chat. They do not reject it. The warning appears in issue records and locally on `hs flow dev` stderr. No warning is emitted when `timelines` is entirely empty: “not started yet” is valid.

## Placement

- Position nodes by their anchor, which defaults to the node center `[0.5, 0.5]`; `position` defaults to `[0, 0]`. Setting `size` alone puts the picture center at the top-left of the canvas, leaving only a quarter visible.
- To fill the canvas, set `size` to the canvas size and `position` to its center. For 1920×1080 use `"size": [1920, 1080], "position": [960, 540]`; for portrait 1080×1920 use `"size": [1080, 1920], "position": [540, 960]`.
- If the source and node box have different aspect ratios, the default `fit: "fit"` leaves transparent margins. Fill them with a blurred copy via `background: "blur(40px)"`, or a solid `#RRGGBB` / `#RRGGBBAA`. Use `fit: "fill"` to crop to fill.
- Use `crop` (fractions from 0 to 1, applied before fitting) for just part of the source picture, without changing the node box or position.

## Duration and source alignment

Distinguish two time coordinates. On video / audio / prefab nodes, `node.start` and `node.end` select a segment of the source. On a track, the playback cursor begins at `timeline.start` (default 0) and advances by each node’s placed duration. Times in sidebar script `presentation.scripts.cues` use finished-video coordinates.

For example, two videos each have 4 seconds of pre-roll. Take 4 seconds starting at second 4 in each source. On a single track with zero offset and all speeds set to 1:

| Node order | Source trim (seconds) | Finished-video playback interval (seconds) |
|---|---|---|
| A | `start: 4, end: 8` | `[0, 4)` |
| B | `start: 4, end: 8` | `[4, 8)` |

At second 0 of the video you see second 4 of A; at second 4 it cuts to second 4 of B. To diagnose a blank opening or overlapping shots, calculate the playback intervals first, then inspect the corresponding source frames.

A node occupies the following length on the timeline:

| Node | Placed duration |
|---|---|
| video / audio / prefab | `((end ?? duration) - start) / speed` |
| image / placeholder | `duration / speed` |

`start` defaults to 0, `speed` to 1. Node speed multiplies the containing timeline’s `speed`. The interval includes `start` but excludes `end`.

- **Always set `duration` or `end` on video / audio.** If only the renderer probes the media duration, the frontend cannot calculate its preview length: the node occupies 0 seconds on the timeline.
- **Source ends before the node**: if a video’s `end` (or `duration`) is past the source end, or an animated image is shorter than the image node’s `duration`, omitting `loop` holds the last frame until the node ends.
- **Source longer than target**: trim with `start` / `end`. For a 4-second shot from a 12-second source, for example, set `"start": 2, "end": 6`.
- **Source shorter than target**: usable length = source duration − `start`. Choose by the ratio of usable length to target duration:
  - At least 0.5: slow down to fill. Set `end` to the source end and `speed` to the ratio. For a 3-second source and a 4-second shot, set `"end": 3, "speed": 0.75`.
  - Below 0.5: slowing further nearly freezes the picture. Use half speed and loop: `"speed": 0.5, "loop": true, "end": start + 0.5 × target duration`. `end` may exceed the source end; the renderer repeats `[start, source end]` to fill the shot. For a 2-second source and 6-second shot, set `"end": 3, "speed": 0.5, "loop": true`.
  - Always set `end` when looping: with only `duration`, the picture lasts only one iteration.
  - Do not loop if usable length is under 0.5 seconds: a loop shorter than one frame fails to render. Stretch as in the first case or use different material.
- **Align narration and picture**: set each shot’s picture duration to its narration duration. Arrange picture and narration nodes in the same order with the same lengths. For an unvoiced shot, put an equally long `placeholder` on the narration track so later narration stays aligned.
- `composition.duration` is required. Set it to the total video duration, normally the end of the longest timeline. It overrides the duration calculated by the frontend; too short a value cuts off the tail.

## Common patterns

- **Background music throughout**: use a separate timeline containing one audio node with `"loop": true, "end": total video duration, "volume": 0.3`. To start mid-song, use `"start": s, "end": total video duration + s`. Playback length is `end - start`; setting only `start` leaves the last s seconds silent. `s` must fall in `[0, song length)` or rendering fails.
- **Overlays synchronized to shots**: put titles, badges and animations on separate timelines after the picture track. For shots without overlays, add a same-length `placeholder` on that track to align later overlays. If an overlay spans adjacent shots, make it one node with their combined duration so its animation does not restart at each cut. Omit tracks consisting entirely of placeholders.

## Progressive production: submit a skeleton, then replace each shot

For shots whose visuals are not ready, place an in-progress placeholder on the picture track. The frontend displays the shot as being generated:

```json
{ "type": "placeholder", "duration": 3.2, "userData": { "pending": true } }
```

Submit a snapshot at each production stage. Always save the project files first, then notify the platform (call `notifyFlowProjectUpdated()` in plugin code or `notify_flow_project_updated` after the model edits files directly):

1. **Submit a skeleton as soon as shots are confirmed.** Use one pending placeholder per shot, estimating durations before narration is available. Set `composition.duration` to the sum, split `presentation.chapter` by shot, and optionally start `presentation.scripts` with one line of storyboard text per shot. After save and notification, the editor opens and shows all shots in progress.
2. **When narration is ready**, put the actual audio on its track, correct the placeholder durations, recompute subsequent shot starts, and replace the script timings with real sentence timestamps. Save and notify.
3. **Replace each shot as soon as it is ready.** Swap its placeholder for a `video` / `image` node and leave the others `pending`. Save and notify. Do not batch all shots until the end.
4. **Failure**: mark the shot `"userData": { "pending": false, "failed": true }`. The editor shows a failed shot and export reports that some shots failed to generate and cannot be exported. Replace with a visual node after a successful retry. Omitting `failed` is also valid.
5. **Completion**: only when no `pending` or `failed` placeholders remain is the video complete. Then invite the user to preview and export. A `pending` placeholder renders blank on export.

Common mistakes:

- Notifying the platform for the first time after everything is done: users remain in chat and cannot see progress.
- Using a plain `placeholder` without `pending` in the skeleton: the page neither opens the editor nor shows “generating”. Plain placeholders only reserve empty time, e.g. on a narration track where there is no voice yet.
- Submitting audio or subtitles first as a progress indicator: neither audio alone nor subtitles alone leaves chat. Return empty `timelines` or `null` until there are shots.

## HTML shots

You cannot put HTML directly in a finished video. To animate a shot with HTML:

1. Write the HTML page. It should finish loading within about 10 seconds, start its animation automatically after loading, and use a layout matching the finished canvas size.
2. Record with the sandbox `html-to-video` command (see “html-to-video command” in PLUGIN-SPEC.md). Pass the HTML file or its directory; relative page paths work. Set `--width` / `--height` to the canvas dimensions and `--duration-ms` to the shot duration in milliseconds.
3. Use a `pending` placeholder until recording finishes.
4. Replace it with a video node: set `src` to the returned `video_url` and `userData.htmlUrl` to the original HTML URL. The recording has an alpha channel: transparent page backgrounds reveal lower timelines.

## Subtitles: finished-video subtitles and the sidebar script are separate

Two snapshot fields concern subtitles. Neither affects the other:

| Field | Affects | Does not affect | Required? |
|---|---|---|---|
| `timeline.subtitles` (MTProject subtitle track) | Finished picture: drawn over the video in web preview and burned in on export (`mt_to_video` or local web export) | Sidebar script list in the editor | Optional; the Flow decides whether to use platform subtitle burn-in |
| `presentation.scripts` | Sidebar script list in the editor (read-only; click a sentence to seek) | Finished picture: not visible in previews or exported videos | Optional but recommended |

Choose one of three approaches based on how the Flow handles subtitles:

1. **Subtitles already in the picture** (in HTML shots or burned in by your code): **omit** `timeline.subtitles`. Otherwise the platform adds a second layer. Still provide `presentation.scripts` so users can read the sidebar transcript and click sentences to seek.
2. **Let the platform burn in subtitles**: provide `timeline.subtitles` (srt / vtt / ass file) and `presentation.scripts`. The sidebar does not read subtitle files; without `scripts` it is empty. Generate both from the same sentence timestamps and update both when a user edits the text so the sidebar matches the picture.
3. **No subtitles on the finished video**: omit `timeline.subtitles`; you can still provide `scripts` as the sidebar transcript.

Common mistakes:

- Providing only `scripts` and expecting video subtitles: they appear in neither preview nor export.
- Providing `subtitles` when subtitles are already burned in: the video has two layers of subtitles.
- Providing only `subtitles` and no `scripts`: the sidebar transcript is empty.

How to specify `timeline.subtitles` (option 2 above):

- `subtitles: [{ "src": "https://…/a.srt" }]` supports srt / vtt / ass. Use `style` to override font, size, color, outline and position; see `MTSrtStyle` in `mt-project.d.ts` for the fields.
- Subtitle `src` also needs a full https URL (upload local files first with `oss_upload_presign`).
- Align subtitles to narration. Build the file from the `srt` string returned by `tts({..., subtitle: true})` or the ASR `sentences` / `words`. Generate `presentation.scripts` from the same sentence timestamps; see the next section.

## Editor chapters and script

In addition to the finished `timeline`, the snapshot returned by `getSnapshot` can include `presentation` for the editor. Thumbnail strips at the bottom are grouped by chapter; the sidebar lists the transcript (`scripts`) by sentence. This is not part of the finished video and is not rendered or exported: `scripts` is absent from both preview images and exported video. For visible subtitles see “Subtitles” above.

```ts
presentation: {
  chapter: { chapters: [12.5, 40] },    // Split points in seconds: [0, 12.5), [12.5, 40), [40, video end)
  scripts: { cues: [{ start: 0, end: 2.4, text: 'First sentence' }, { start: 2.4, end: 5, text: 'Second sentence' }] },
}
```

- All times are seconds on the finished timeline, in the same coordinate system as node placement.
- `chapters` is ascending and excludes 0 and the video end. An empty array means one chapter for the whole video; so does omitting `chapter`.
- Each `cues` entry must satisfy `0 <= start < end` or the entire snapshot is rejected. Ascending `start` values and non-overlap are recommended. Violations produce a warning (issue records; locally on stderr), not rejection. The editor sorts by `start`. Omitting `scripts` leaves the sidebar script list empty.
- The sidebar reads only `scripts`, not MTProject `subtitles`. Conversely `scripts` does not become finished-video subtitles. When subtitles are already in the picture (HTML shots or pre-burned video), still supply `scripts` and omit `subtitles`.

Like the timeline, derive this on every `getSnapshot` from project files; do not store a separate copy:

- **Chapters**: split according to the plugin’s own structure. For one chapter per shot, take the start of each picture node from the second onward. For acts or chapters, take the first picture node’s start in each act. Compute starts by accumulating node placement durations on the picture track (see “Duration and source alignment”).
- **Script**: after synthesizing narration, call `asr({audio_url, post_process: "align", reference_text: originalScript})` for `sentences[{text,start_ms,end_ms}]` (milliseconds relative to the narration start; add `word_timestamps: true` for word timings). Save the result in project files. When generating a snapshot, convert to seconds and add this narration’s timeline start. For one synthesis of the entire script the start is 0; for separate synthesis per shot, use the start of that shot’s picture node.
- Omit script entries for shots not yet voiced. If narration exists but sentence timestamps were not saved, fall back to one sentence per shot, using storyboard text and the shot’s time window.
- If providing `timeline.subtitles`, generate both the subtitle file and `scripts` from these same sentence timestamps. Edit the text in both together.
- The SDK checks these rules: chapter cuts must be strictly ascending and inside `(0, composition.duration)`; each script cue must have `start < end` and should not overlap the previous cue (overlap warnings are described above).

## Project cover

`presentation.cover` belongs to this project and appears in the project list and sidebar. Once Flow projects support submitting videos to Bilibili, it also serves as the default submission cover. It is separate from the skill cover supplied to `hs flow publish --cover`, which appears only in the skill community. The platform does not substitute it for a project cover.

```ts
presentation: {
  cover: { url: 'https://i0.hdslb.com/bfs/…/cover.jpg' },
}
```

### How the platform handles covers

The platform considers the cover only when accepting a snapshot:

| Snapshot | Result |
| --- | --- |
| Contains `cover` with a new URL | Download the image and use it as the new cover |
| Contains `cover` with a previously submitted URL | Reuse the stored image without downloading again |
| Omits `cover` (including when clearing the video) | Keep the previous cover; omission is not deletion |
| No cover ever supplied | Show the platform placeholder in the project list |

- The platform downloads immediately, converts to JPEG (both dimensions at most 1280, transparency filled white) and stores it with this project. Like video assets, it is deleted with the project. The URL only needs to work at submission time: temporary URLs from platform tools are fine, and later expiration does not affect the stored cover.
- Cover identity is determined by URL, ignoring the query after `?`. Use a new URL for a new cover. Overwriting the image at the same URL or changing only the query is not considered a change. Each `oss_upload_presign` upload yields a new URL.
- It is fine to send the same URL with every version. The platform skips previously supplied images; you need not track submissions.

### What rejects the whole snapshot

The following reject the whole snapshot. The frontend stays on the previous version; a reason (in Chinese or English) is returned to the notifying caller and visible to the agent. Fix the cover in the project files or each later snapshot will be rejected for the same reason:

- The URL is not http / https (new SDKs catch this before returning the snapshot).
- The platform cannot read the URL: it is not a platform storage or platform-tool URL, or the storage disallows reads. Upload local sandbox files with `oss_upload_presign` and use the returned `url`.
- The URL does not end in `.png`, `.jpg`, `.jpeg` or `.webp`. The platform can reject by URL alone before acceptance. For BFS URLs with `@` processing arguments, the format after `@` takes precedence (`a.png@640w_360h.webp` is WebP); without a format it uses the original extension.
- The extension is correct but the content is not JPEG, PNG or WebP (GIF, SVG and video are not accepted). The platform detects this on download.
- The file exceeds 10 MB or 16 million pixels.

The following only skip the cover: the URL has expired (404), reading times out, or platform storage is temporarily unwritable. The snapshot is accepted and the previous cover retained. Resubmitting this URL with the next version retries the copy.

### Authoring a cover

- Derive it from project files like chapters and the script: persist the cover URL, then read it in `getSnapshot` and include it in `presentation`. Do not generate the image inside `getSnapshot`.
- Do not wait for the final version. Include a provisional cover as soon as visuals exist (e.g. the first generated image), then replace it with the final cover.
- Prefer 16:9 at least 640×360. The list center-crops at 312:176. Create a separate landscape cover for portrait video; do not use the portrait picture directly.
- If the creator asks to change the cover in chat, write the new image URL into project files and notify the platform to reread, resubmitting the snapshot. There is no separate platform cover picker.
- Local `hs flow dev` does not use platform storage. You can inspect the original `cover` in the snapshot, but it does not appear in the project list. To check list appearance, publish to pre and create a project there.

## Pre-release checklist

1. The root has `id`; `composition` has `size` and `duration`; `duration` equals the total video length.
2. Every video / audio node has `duration` or `end`. Every image / placeholder node has `duration`.
3. Nodes filling the canvas have both `size` and `position`.
4. Nodes on each timeline run end to end. Narration and picture tracks align shot by shot.
5. Shots without visuals are `pending` placeholders. The first snapshot after storyboard confirmation is an all-`pending` skeleton that opens the editor (see “When the page enters the editor”).
6. Background music has `volume`.
7. All URLs are full https URLs. Upload sandbox files first with `oss_upload_presign` and use the returned `url`. URLs unreadable by the platform (not platform storage or a URL returned by a platform tool) cause rejection of the whole snapshot.
8. With `presentation`, all cuts and script times are within the video duration and sorted by time. With `cover`, the URL points to a platform-readable http / https image (suffix .png / .jpg / .jpeg / .webp, content JPEG / PNG / WebP, at most 10 MB).
9. Prefab `src` is an existing id in `prefabs`; prefab ids are unique; no prefab references itself directly or indirectly. When a node has both `start` and `end`, `end > start`. `crop` lies in 0–1 with positive width and height; image `duration` is positive. The SDK validates before returning a snapshot and drops the whole version if invalid. For plugins not using the SDK or using older SDKs, the platform normally accepts it and only warns in issue records. Cyclic prefab references and non-positive-integer canvas dimensions (`composition.size`) are exceptions: the platform also rejects the whole snapshot.
10. Give each media node a `name` traceable to the project data, e.g. `voice-<shot id>`. Rejection reasons include the field path and node name so the model can locate the corresponding field in project data.
11. Choose one of the three subtitle strategies above. If subtitles are already in the picture (HTML shots or burned in), omit `timeline.subtitles` to avoid two layers; supply `presentation.scripts` for the sidebar transcript. When using `subtitles`, also supply `scripts` with matching text and times.
12. Try the whole flow in the `hs flow dev` web page. The editor should open immediately after storyboard confirmation, show in-progress shots, then reveal each shot as it finishes. If it appears only when everything is complete, no skeleton was submitted. A warning in `hs flow dev` about leaving the page in full-screen chat indicates a skeleton made of plain placeholders.

## Example

Three shots: a trimmed segment of retrieved footage, a video recorded from HTML, and a shot still generating. There is also narration, background music, finished-video subtitles, editor chapters and a sidebar script. This example supplies both `subtitles` and `scripts` (subtitle option 2: the platform burns them in). If subtitles are already in the picture, drop `subtitles` and keep only `scripts`.

```json
{
  "id": "main",
  "name": "City at night",
  "composition": { "size": [1920, 1080], "fps": 30, "duration": 10.5 },
  "timelines": [
    {
      "name": "main",
      "nodes": [
        {
          "type": "video", "src": "https://boss.hdslb.com/aigc-public/…/night.mp4",
          "start": 2, "end": 5.5, "size": [1920, 1080], "position": [960, 540], "background": "blur(40px)"
        },
        {
          "type": "video", "src": "https://boss.hdslb.com/aigc-public/…/clip-2.mp4",
          "duration": 4, "size": [1920, 1080], "position": [960, 540],
          "userData": { "htmlUrl": "clips/2.html" }
        },
        { "type": "placeholder", "duration": 3, "userData": { "pending": true } }
      ]
    },
    {
      "name": "voice",
      "nodes": [
        { "type": "audio", "src": "https://boss.hdslb.com/…/v1.wav", "duration": 3.5 },
        { "type": "audio", "src": "https://boss.hdslb.com/…/v2.wav", "duration": 4 },
        { "type": "audio", "src": "https://boss.hdslb.com/…/v3.wav", "duration": 3 }
      ]
    },
    {
      "name": "bgm",
      "nodes": [
        { "type": "audio", "src": "https://boss.hdslb.com/aigc-public/…/bgm.mp3", "end": 10.5, "loop": true, "volume": 0.3 }
      ]
    }
  ],
  "subtitles": [{ "src": "https://boss.hdslb.com/…/voice.srt" }]
}
```

Corresponding `presentation` (one chapter per shot, transcript converted from narration sentence timings using the same timestamps as `voice.srt`, plus a project cover):

```json
{
  "chapter": { "chapters": [3.5, 7.5] },
  "scripts": { "cues": [{ "start": 0, "end": 3.5, "text": "As night falls, the city lights up." }, { "start": 3.5, "end": 7.5, "text": "Three figures explain the nighttime economy." }] },
  "cover": { "url": "https://i0.hdslb.com/bfs/…/cover.jpg" }
}
```

## Exporting with mt_to_video

- Pass the entire MTProject object in `project`. To render only one subproject, set `target_prefab_id` to its prefab id.
- Returns `video_url` (mp4), `width` / `height` / `fps` and `duration_ms` (milliseconds).
- All media must have accessible full https URLs.
- The project must have at least one node or one subtitle.
- A `pending` placeholder renders as a blank segment. Confirm all shots have visuals before export.
