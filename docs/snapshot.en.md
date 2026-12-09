# Project snapshot

[简体中文](snapshot.md) · **English**

The project snapshot is what `getSnapshot()` returns: the video timeline and presentation metadata. The platform calls it to show the preview, timeline and transcript, and to export the video. This page describes the contract, progressive output and common patterns.

## The snapshot contract

`getSnapshot()` is a method on `FlowProjectProvider` in `src/provider.ts`:

```ts
import { serveFlowProject, type FlowProjectProvider } from 'huasheng-flow-sdk'
import { load, toMt } from './project.ts'

const provider: FlowProjectProvider = {
  async getSnapshot() {
    const doc = load()
    return {
      revision: doc.revision,
      timeline: toMt(doc),
      presentation: {
        chapter: { chapters: [12.5, 40] },
        scripts: { cues: [{ start: 0, end: 2.4, text: 'First line' }] },
      },
    }
  },
}

await serveFlowProject(provider)
```

The snapshot has three fields:

| Field | Type | Rule |
|---|---|---|
| `revision` | number | Nonnegative integer that never decreases. Increase it when the data changes |
| `timeline` | MTProject | The video: determines preview and export. Required fields: `id`, `composition.size`, `composition.duration` |
| `presentation` | object | Optional. Chapters (`chapters: number[]`, ascending cut points excluding 0 and the end) and transcript (`scripts.cues`, each `{start, end, text}` sorted and non-overlapping) |

Derive the snapshot from the project file on every call; do not keep a separate "published" copy. For a new project with no clips yet, return a valid empty timeline. `null` explicitly means there is no snapshot; the page stays in full-screen chat. On a read error, throw instead of returning `null`, so the platform keeps the last good snapshot.

## Progressive output

Show progress by sending a skeleton first, then replacing placeholders clip by clip. Users see the video forming, not waiting until everything finishes.

**Step 1: Confirm the storyboard, then immediately send a skeleton**

As soon as the storyboard is confirmed, before narration or visuals, send a snapshot with one pending placeholder per clip:

```json
{
  "type": "placeholder",
  "duration": 3.5,
  "userData": { "pending": true }
}
```

Save the project file with these placeholders and call `notifyFlowProjectUpdated()`. The page enters the editor and shows "generating" for each clip.

**Step 2: Replace placeholders clip by clip**

When narration finishes, replace the placeholder with an audio node and update durations. When a visual finishes, replace its placeholder with a `video` or `image` node with a `src`. Save and notify after each replacement.

**Step 3: Mark failures**

If a clip fails, mark its placeholder:

```json
{ "type": "placeholder", "duration": 3, "userData": { "pending": false, "failed": true } }
```

The page shows a failed clip. Retry by replacing it with the actual node.

**Common mistakes:**
- Waiting until everything finishes before the first notification → users see no progress.
- Using plain `placeholder` nodes without `pending: true` → page never enters the editor.
- Sending only audio or subtitles first → page stays in chat. The picture track needs at least one node with a `src` or one `pending` placeholder.

**Delegate to AI:** have your coding agent rework production into these three steps and write a two-shot fixture:

```text
Please make this Flow publish progressive snapshots: as soon as the storyboard is confirmed, submit a skeleton snapshot (one placeholder with userData.pending: true per shot), replace shots one by one as narration and pictures are ready, mark failed shots failed, and at each step save the project file before await notifyFlowProjectUpdated(). Use node_modules/huasheng-flow-sdk/docs/PROJECT-SNAPSHOT.md and the type declarations of the pinned version as the contract; do not guess fields. Using our installed SDK types, write a two-shot test: first the state right after confirmation, then the state when only shot one has a picture. Stub the media result; don't generate footage. Run bun test and bun run typecheck and tell me which files you changed.
```

**Hands-on:** rework the timeline conversion and write path in `src/project.ts` into the three steps above, and write the same two-shot test. In the second snapshot the first picture should have a `src`, the second should still be pending, and the revision should not go backwards. Reading the same fixture twice must not start production. The [Hangdaola ranking video example](../examples/tier-list/) follows these three steps; compare its provider and tests.

## Subtitles: two separate things

Captions in the video and the transcript on the left are independent:

| Field | Affects | Does not affect | Required? |
|---|---|---|---|
| `timeline.subtitles` | Video: burned into the preview and export | The transcript list on the left | Optional. The platform can burn captions for you; you decide whether to use it |
| `presentation.scripts` | Transcript list on the left (read-only, click to seek) | Video: not shown in preview or export | Optional, but recommended |

Pick one of three patterns:

**Pattern 1: Captions already in frames**

Your html clips have text, or you burned captions into the video yourself. Do NOT set `timeline.subtitles`, or the video gets two layers of captions. Still set `presentation.scripts` for the transcript.

**Pattern 2: Let the platform burn captions**

Set both `timeline.subtitles` (srt/vtt/ass file) and `presentation.scripts`, generated from the same timed sentences. Update both together when the user changes text.

```json
{
  "subtitles": [{ "src": "https://boss.hdslb.com/.../voice.srt" }],
  "presentation": {
    "scripts": {
      "cues": [
        { "start": 0, "end": 3.5, "text": "First sentence." },
        { "start": 3.5, "end": 7.2, "text": "Second sentence." }
      ]
    }
  }
}
```

**Pattern 3: No captions in the video**

Leave out `timeline.subtitles`. `presentation.scripts` is still useful as a transcript.

## Validation and rejection

The SDK validates the snapshot before returning it. Invalid snapshots are rejected; the page keeps the previous version. The reason is returned to the caller of `notifyFlowProjectUpdated()`.

Common validation failures:

| Issue | Error |
|---|---|
| Missing required fields (`id`, `composition.size`, `composition.duration`) | Field path and "is required" |
| `revision` decreased | "revision must not decrease" |
| Invalid URLs (not https, unreadable domain) | Node name and "invalid media URL" |
| `presentation.chapter.chapters` not ascending or out of range | "chapters must be ascending and within duration" |
| `presentation.scripts.cues` overlap or `start >= end` | "cues must not overlap" |

**Delegate to AI:** send this to your coding agent:

```text
Please implement onSnapshotRejected on the provider in src/provider.ts and log error.message and error.detail for every rejection (with the SDK's log or stderr); do not change project data in the callback. Use the type declarations of the pinned version under node_modules/huasheng-flow-sdk/ for its signature. Then run bun run typecheck in hs flow shell.
```

**Hands-on:** implement `onSnapshotRejected` on the provider to see rejections during development:

```ts
const provider: FlowProjectProvider = {
  async getSnapshot() { /* ... */ },
  async onSnapshotRejected(error, context) {
    console.error('Snapshot rejected:', error.message, error.detail)
  },
}
```

This callback is optional; it only logs the rejection. Fix the project file to make the next snapshot valid.

## Where to go next

| You want to | Read |
|---|---|
| Understand the project layout | [The project](project.en.md) |
| Add tools the agent can call | [Tools](tools.en.md) |
| Find out why something failed | [Debugging](debugging.en.md) |
| Publish the Flow | [Publishing](publishing.en.md) |
