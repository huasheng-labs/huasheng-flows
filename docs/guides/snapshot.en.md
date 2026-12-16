# Project snapshot

[简体中文](snapshot.md) · **English**

The project snapshot is what `getSnapshot()` returns: the video timeline and presentation metadata. The platform calls it to show the preview, timeline and transcript, and to export the video. This page describes the contract, progressive output and common patterns.

## The snapshot contract

In the [news brief example](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/news-brief/src/project.ts), `load` reads the project file. In `src/provider.ts`, `getSnapshot()` builds the timeline and the editor data from that same read.

```ts
import { serveFlowProject, type FlowProjectProvider } from 'huasheng-flow-sdk'
import { load, toMt, presentation } from './project.ts'

const provider: FlowProjectProvider = {
  async getSnapshot() {
    const doc = load()
    return {
      revision: doc.revision,
      timeline: toMt(doc),
      presentation: presentation(doc),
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
| `presentation` | object | Optional. Chapters (`chapters: number[]`, ascending cut points excluding 0 and the end) and transcript (`scripts.cues`, each `{start, end, text}`, ideally in order without overlaps) |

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

When narration finishes, add an `audio` node on a separate track and update the durations. Keep the visual placeholder in place. When a visual finishes, replace its placeholder with a `video` or `image` node with a `src`. Save and notify after each replacement.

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

**Hands-on:** rework the timeline conversion and write path in `src/project.ts` into the three steps above, and write the same two-shot test. In the second snapshot the first picture should have a `src`, the second should still be pending, and the revision should not go backwards. Reading the same fixture twice must not start production. The [Hangdaola ranking video example](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples/tier-list/) follows these three steps; compare its provider and tests.

[Configure the transcript and captions](subtitles.en.md)

## Validation and rejection

The SDK validates the snapshot before returning it. The platform checks media URLs before adopting it and saves the adopted version in the background. The `stage` field tells you which step failed.

| Check | What to verify |
|---|---|
| Project | Supply `timeline.id`, `timeline.composition.size` and `timeline.composition.duration`. Increase `revision` whenever project data changes. |
| Media | In the cloud, use supported HTTPS URLs. Upload local files first and put the returned `url` in the snapshot. |
| Chapters | Put cut points in `presentation.chapter.chapters` in strictly increasing order, excluding zero and the end of the video. |
| Transcript | Every cue in `presentation.scripts.cues` must satisfy `0 <= start < end`. Overlapping or out-of-order cues generate a warning and are still accepted. |

**Delegate to AI** — Ask your coding assistant to add diagnostics.

```text
In src/provider.ts, add an onSnapshotRejected handler before serveFlowProject(provider). Write the event's version, stage and reason to stderr. Leave project data unchanged. Use the types in the pinned huasheng-flow-sdk package. Run bun run typecheck in hs flow shell.
```

**Hands-on** — Add this optional handler to the provider above before calling `serveFlowProject(provider)`.

```ts
provider.onSnapshotRejected = ({ version, stage, reason }) => {
  console.error('Snapshot', version, stage, reason)
}
```

For `adopt`, the platform declined the snapshot. Check the field in `reason` and fix the writer. For `persist`, the platform accepted the snapshot but could not save it. Check that the uploaded files exist and can be read. The platform already records the reason, so avoid duplicating it through `log.*`.

## Where to go next

| You want to | Read |
|---|---|
| Understand the project layout | [The project](../concepts/project.en.md) |
| Add tools the agent can call | [Tools](tools.en.md) |
| Find out why something failed | [Debugging](debugging.en.md) |
| Publish the Flow | [Publishing](publishing.en.md) |
