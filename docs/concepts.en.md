# Flow concepts

[简体中文](concepts.md) · **English**

A Flow is a reusable video creation program. It interprets user input, uses production tools,
persists project state, and exposes the result for Huasheng to preview and export.

## What the SDK connects

A Flow runs in a container and talks to Huasheng in both directions.

| Direction | API | What it does |
| --- | --- | --- |
| Flow calls Huasheng | `tts`, `asr`, `materialSearch`, other generated functions | Production capabilities. The model also has the same official gateway tools |
| Flow notifies Huasheng | `notifyFlowProjectUpdated()` | Ask the host to reread the snapshot after a persisted change |
| Flow wakes the agent | `notifyAgent({ id, message })` | A plugin-owned background job has a result; when the agent is idle the host starts a turn so it continues |
| Huasheng calls Flow | `FlowProjectProvider`, `serveFlowProject` | The project snapshot and the GUI operations you implement |

## The pieces you write

| File | Purpose |
| --- | --- |
| `huasheng-flow.json` | Identity, version, platform configuration |
| `.mcp.json`, `settings.json` | Process entrypoints and main agent selection |
| `agents/main.md` | Business steps, tools, completion criteria |
| `skills/` | Business knowledge for the Flow's own runtime agent |
| `src/project.ts` | Persistent data and timeline conversion |
| `src/provider.ts` | Snapshot getter and GUI handlers |
| `src/flow.ts` | Model-facing business tools |
| `package.json`, `bun.lock`, `flow.runtime.json` | Dependency and execution version pins |
| `flow.pack.json` | Your build and ZIP file selection |

Your project data file is yours to name and design; the platform only defines what
`getSnapshot` returns (the starter uses `doc.json`). Model tools and the provider are separate
processes: they share files, not module memory.

To see that boundary in your own Flow, **Delegate to AI:**

```text
Trace one storyboard confirmation from the button to the first pending shot. Name the handler, the file it writes, and the provider method the host reads. Don't change anything.
```

Follow those locations in the source. The trace should cross a saved project file; an in-memory variable in the tool process cannot update the editor.

## The snapshot

`getSnapshot` returns `{ revision, timeline, presentation? }`, not a bare timeline, and derives it
from the current business files on every read. A getter must not run a model, synthesize audio or
change data.

`revision` is a nonnegative, nondecreasing integer; a lower value is rejected.

## Who refreshes the page

| Writer | How the page updates |
| --- | --- |
| The model edits files directly | Built-in `notify_flow_project_updated` |
| A Flow tool, hook or background task | Save, then `await notifyFlowProjectUpdated()` |
| A GUI handler | Return successfully; the platform rereads |
| Nothing explicit | The Runtime rereads before finishing the run |

## Where to go next

| You want to | Read |
|---|---|
| Build your first Flow | [Quickstart](quickstart.en.md) |
| Understand the project layout | [The project](project.en.md) |
| Expose a preview and export timeline | [Project snapshot](snapshot.en.md) |
| Ask for a decision in a conversation | [Interactive cards](gui.en.md) |
| Write tools the model can call | [Tools](tools.en.md) |
