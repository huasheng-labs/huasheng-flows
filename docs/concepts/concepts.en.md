# How a Flow runs

[简体中文](concepts.md) · **English**

A **Flow** defines how to make a kind of video. A **project** holds the input, decisions, progress and results of a single production. Two people using the same science Flow to explain lightning and floating ice follow the same rules. Each has a separate script and timeline.

During development, you or a coding assistant edit the Flow source. At runtime, Huasheng loads the Flow in a sandbox. Its director (the main agent) reads the instructions, interprets the brief and calls tools. Asking Huasheng to shorten the second sentence normally changes one episode. To get shorter sentences in every episode, edit the director instructions in the source.

## Trace a storyboard confirmation

Follow these files in the default starter from the [tutorial](../tutorials/quickstart.en.md).

1. **Propose a storyboard.** The director writes the script to `script.md`, splits it into shots and calls `save_storyboard`. The card in `src/storyboard-card.ts` receives a numbered draft and waits for the user.
2. **Record the decision.** Clicking the card calls `decide_storyboard`. When the user agrees in chat, the director calls `confirm_storyboard`. Both paths check the current plan so an old card cannot overwrite a newer decision.
3. **Save the shots.** When the plan first becomes confirmed, `src/flow.ts` creates the shots. The `update` function in `src/project.ts` writes `doc.json` and notifies Huasheng after saving.
4. **Show progress.** The provider in `src/provider.ts` reads that file and returns a project snapshot. The editor shows pending visual placeholders. As each recording or picture arrives, the tools save the result and notify Huasheng so the editor can show it.

Model tools and the project data provider run in separate processes. Changing a variable in the tool process cannot update the other process. You choose how to name and structure the project files the processes share.

## What the SDK connects

| Initiator | Call | Purpose |
| --- | --- | --- |
| Flow calls Huasheng | SDK functions such as `tts`, `asr` and `materialSearch` | Synthesize speech, transcribe audio or find footage. The director can also call corresponding platform tools. |
| Flow notifies Huasheng | `notifyFlowProjectUpdated()` | Request a fresh snapshot after saving a visible change. |
| Flow notifies the director | `notifyAgent({ id, message })` | Request another turn when the director is idle to handle a result from a background job managed by the Flow. |
| Huasheng calls the Flow | `FlowProjectProvider` registered with `serveFlowProject` | Read a snapshot or perform an editor action such as renaming the project. |

Use `notifyFlowProjectUpdated()` when saved project data should update the preview. Consider `notifyAgent` when a background result requires the director to make another decision. Keeping these separate avoids starting a new conversation turn just to refresh the picture.

## The snapshot

`getSnapshot()` derives `{ revision, timeline, presentation? }` from current project data. The `timeline` drives previews and exports. The optional `presentation` can supply a transcript and chapters. The `revision` is a nonnegative integer that can stay the same or increase. Lower revisions are rejected.

Huasheng may read a project repeatedly. Keep reads free of side effects. A read must never call a model, synthesize audio or write data. Return `null` to indicate there is no snapshot. Throw on a read failure so the previous valid snapshot stays visible. See [Project snapshot](../guides/snapshot.en.md) for the fields and progressive output.

## Who refreshes the page

| Writer | How the preview updates |
| --- | --- |
| Director editing project files directly | Call the built-in `notify_flow_project_updated` tool after saving. |
| Flow tool, hook or background job | Save, then `await notifyFlowProjectUpdated()`. |
| GUI handler invoked by the editor | Return successfully after writing. The platform rereads automatically. |
| No explicit notification | The Runtime rereads before the turn ends. Notify during the turn to show intermediate progress. |

If chat reports completion but the editor hasn't changed, check the write, the notification and whether the snapshot was accepted, in that order. A coding assistant can trace this path without editing the project.

```text
Starting from the storyboard confirmation button, trace how this Flow validates the plan, saves the project file, requests a refresh and returns the first snapshot containing shots. Name the files and functions and mark any unverified steps. Do not edit code or start production.
```

## Where to go next

[Design the rules for your series](design.en.md) · [Explore project files and runtime directories](project.en.md) · [Build cards](../guides/gui.en.md) · [Write tools](../guides/tools.en.md) · [SDK reference](../../reference/README.en.md) · [Developer guide](../README.en.md)
