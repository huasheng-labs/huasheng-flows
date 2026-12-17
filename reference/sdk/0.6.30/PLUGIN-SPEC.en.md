# Flow SDK Interface and File Reference

If you are developing your first plugin, start with the [Author’s Development Guide](DEVELOPMENT.md) ([English](DEVELOPMENT.en.md)). This page defines interfaces, protocols, and configuration fields in detail.

This guide and field specification for plugin authors ships with `huasheng-flow-sdk` and matches that SDK version. The package includes SDK interfaces and comments in `dist/index.d.ts`; hover in your editor to see them. The finished video structure has its own `dist/mt-project.d.ts`, which you can give directly to the model.

- Part I, “Development Guide”: how the platform runs plugins and how to implement each capability.
- Part II, “File Reference”: the fields in each plugin file. “Huasheng Platform Extensions” collects the fields Huasheng adds to the Claude Code format.

# Part I: Development Guide

## How the Platform Runs Plugins

Write plugins in the Claude Code plugin format. The platform starts a Claude Code session for each project and loads the plugin’s agents, skills, hooks, and MCP servers. `settings.json` selects the main agent; the platform calls the model specified by the main agent file’s `model` frontmatter and `huasheng-flow.json` platform fields through its model gateway. The session history is saved with the project so users can resume the conversation another day.

Write plugin MCP servers in the standard way with the official MCP SDK 2.x (`@modelcontextprotocol/server`): create your own `new McpServer`, call `registerTool` and `registerResource`, and start it with `serveStdio`. The platform speaks only MCP `2026-07-28`; servers written with 1.x `@modelcontextprotocol/sdk` cannot connect. Before upgrading an existing plugin, run `hs flow upgrade --check`. `huasheng-flow-sdk` does not wrap the server; it provides only two things:

| | Offers | Purpose |
|---|---|---|
| Platform capability functions | `tts`, `asr`, `listVoices`, `materialSearch`, `webSearch`, `webImageSearch`, `imageGeneration`, `videoGeneration`, `mtToVideo`, `assetList`, etc. | Call official MCP gateway tools from any process; see “Official Tools.” Use the `html-to-video` command to record web pages. |
| | `notifyFlowProjectUpdated()` | Notify the platform to reread the snapshot when project data changes. The read has finished when the call returns. Throws `FlowProjectError(-404)` if the plugin has no project data server, or `FlowProjectError(-422)` if the snapshot was not adopted, with the reason in the message. See “Error Codes and Logs.” |
| | `notifyAgent({ id, message })` | When the plugin’s own background task produces a result, ask the main agent to continue. The platform starts a turn when idle; see “Plugin-Owned Background Tasks.” |
| Project data server | Identified by its MCP marker; official implementation: `FlowProjectProvider` + `serveFlowProject(provider)` | Supplies project snapshots (finished video plus editor segments and transcript) and frontend edit operations. A separate server in `.mcp.json`; see “Project Data and the Finished Video” and “Edit Methods.” |

The project data server is an ordinary MCP server entry in `.mcp.json`. The platform identifies it by the project data marker in the MCP handshake, not by its implementation language. The officially supported path is the SDK’s `serveFlowProject(provider)` (TS/JS), which registers the snapshot resource and edit tools and validates the snapshot. To implement it in another language, reproduce the same handshake, resource, and edit-method protocol; the platform makes no compatibility commitment for such implementations. Other servers can use any language. Only the SDK validates the snapshot structure before returning it; the platform does not repeat that validation. The SDK-created server declares the marker during the handshake. Once connected to all plugin servers, the platform identifies it without a declaration in the manifest. Without a project data server the plugin is an ordinary plugin with no frontend editing entry point. If two servers declare the marker, plugin loading fails. Edit tools are for the frontend only; Peanut does not expose them to the model. The project data server and other MCP servers run in separate processes without shared memory: store project data, the finished video, and the revision in files.

When calling a plugin MCP tool, the platform supplies the call context (`caller`, `runActive`, `locale`, etc.) in the request’s `_meta['com.bilibili.huasheng/ctx']`. The SDK does not read it. If needed, read it from `ctx.mcpReq._meta` in the tool handler:

| Who calls | What they call | `caller` |
| ---------------- | -------------- | ---------- |
| Model | Model tool | `model` |
| Platform executing a hook | Hook tool | `host` |
| UI card in the conversation | Tool callable by the card | `view` |

Edit methods receive only their arguments, not this context.

The frontend displays the timeline and preview from the project data server’s snapshot. For local development, use the hs CLI’s `hs flow dev`: it starts a service using the same platform code (Flow Runtime) in a local Linux container and opens the Peanut website with the `plugin_dev` parameter to connect to it. Behavior matches production.

Release with `hs flow publish`: it packages the plugin as a zip, uploads it to the Peanut plugin marketplace, and submits it for review (`hs flow pack` only creates the zip). Review is currently automated: it checks package structure and configuration (same rules as the packaging checks below), usually within seconds. Approval automatically enables the plugin. If rejected, publish reports `FLOW_REVIEW_REJECTED` (no specific reason yet); fix the structure against this specification and publish again to create a new version. Once a project is bound to a plugin version, the sandbox downloads and extracts it at startup and launches processes exactly as declared in `.mcp.json` and hooks.

**Runtime recognizes only the commands declared in `.mcp.json` and hooks** and runs the files present in the package. It assumes no language, directory layout, or build system and does not read `flow.pack.json`. Building and selecting files as described below are hs development conventions, not platform constraints. Runtime packaging simply zips the supplied directory as-is, then checks the extracted package against the plugin specification:

- Checks cover configurations that would fail at load time: `huasheng-flow.json` (or the transitional `.claude-plugin/plugin.json`), `.mcp.json`, and hooks must parse; the main agent must exist and write its own `model`; component frontmatter must not declare hooks / mcpServers; workflow scripts must start with `export const meta` and not use `isolation` (see “Subagents and Workflows”); every file referenced via `${CLAUDE_PLUGIN_ROOT}/…` in `.mcp.json` and hook commands must exist in the final ZIP (files excluded by `flow.pack.json` / `.flowpackignore` count as missing). No processes are started and server startup is not tested: actually run `hs flow dev` before publishing.
- `hs flow pack` first runs `build` from `flow.pack.json`, then hs selects files for Runtime using `files` (allowlist) followed by `exclude`. Without `flow.pack.json`, it uses the legacy `.flowpackignore`; without either, it takes the entire directory. Manifests present in the plugin root (`huasheng-flow.json`, transitional `.claude-plugin/plugin.json`) and `.mcp.json` are always retained. If the plugin root contains `workflows/` but no `workflows/*.js` is selected, packaging fails: include `workflows/**` in `files`. Unless excluded, credentials (`.env`, `.npmrc`), development dependencies, and files intended for coding agents are distributed to every project sandbox.
- hs never includes `.git`, `.flow/`, `.hs/`, root `node_modules/` (dependencies hs installs in the Linux container for development), `flow.pack.json`, `flow.runtime.json`, or `.flowpackignore`. To ship dependencies, bundle them into the output during `build`, or zip the package yourself and upload it from the web creator center.
- `command`/`args` in `.mcp.json` must point to a real executable entry point in the package (the template uses `bun ${CLAUDE_PLUGIN_ROOT}/dist/<name>.js`, built from `src/` by the build in `flow.pack.json`). The platform neither builds nor watches source: restart `hs flow dev` after source edits, and update `package.json`/`bun.lock` and restart after dependency changes.
- No symbolic links in the package (the sandbox rejects them during extraction; add unwanted files to `exclude` in `flow.pack.json` or omit them from `files`). The archive size limit follows the current Studio configuration; packages over 20 MiB require a CLI supporting direct uploads and a matching Runtime.

### Behavior in Stock Claude Code

The plugin is a standard Claude Code plugin and also works directly in stock Claude Code (`claude --plugin-dir`). The Peanut-specific parts do not take effect:

| Capability | Stock Claude Code |
|---|---|
| Tools, resources, questions, progress, and logs using the official SDK | Work normally |
| Hook tools | Execute normally; Claude Code ignores `visibility`, so the model also sees them |
| UI cards | Tools execute and return text as usual; no card appears |
| `_meta['com.bilibili.huasheng/ctx']` | Absent |
| Platform capability functions | Connect directly to the gateway if `HUASHENG_MCP_URL` and `HUASHENG_MCP_TOKEN` (the user’s own credentials) are set; otherwise throw `FlowProjectError(-501)` |
| `notifyFlowProjectUpdated()` | No-op |
| `notifyAgent()` | No-op; returns `undefined` |
| Platform tool `notify_flow_project_updated` | Absent (the preview does not refresh automatically after model file edits) |
| User-attached images | Not downloaded; no attachment reminder |
| Project data server | Starts normally; Claude Code ignores `visibility`, so the model can see and call edit tools (e.g. `project_rename`). Project data resources can be listed, but nothing reads them |
| Workflows | Run normally without platform restrictions: the model can write scripts on the fly and `agent()` can call tools without specifying `agentType` |

## Model Tools

```ts
import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { withFlowErrors } from 'huasheng-flow-sdk'
import { z } from 'zod'

function createServer() {
  const server = new McpServer({ name: 'my-flow', version: '1.0.0' })
  server.registerTool(
    'search_clips',
    {
      description: 'Find video assets for storyboard shots. …',   // The model uses this to decide when to call and which arguments to pass
      inputSchema: z.object({ clip_ids: z.array(z.number().int()).min(1).describe('Shots to search for') }),
      annotations: { readOnlyHint: true },
    },
    withFlowErrors(async ({ clip_ids }, ctx) => {
      const found = await search(clip_ids, ctx.mcpReq.signal)
      return { content: [{ type: 'text' as const, text: JSON.stringify({ found }) }] }
    })
  )
  return server
}

serveStdio(createServer)
```

- The model sees tool names as `mcp__plugin_<plugin-name>_<server>__<tool>`. Use the full name when restricting `tools` in an agent.
- Timeouts: without a server `timeout` in `.mcp.json`, a tool call times out after 5 minutes without a result or progress report (`notifications/progress`). Each report resets the timer, up to a total of 125 minutes per call. An explicit `timeout` (milliseconds, as in Claude Code, maximum 125 minutes) is a hard limit for each tool call on that server; progress no longer extends it (see “.mcp.json”). On timeout, the platform records an issue; developer-mode logs and Trace show the applicable timeout and what to do about it. Short tools returning a single result need no special handling.
- Report progress with the SDK’s `reportProgress(ctx, { progress, total?, message? })`: include `total` for countable progress, omit it for a heartbeat. `message` is user-facing text displayed on the tool card. Without a caller `progressToken` this is a no-op. MCP requires `progress` to increase strictly for a given `progressToken`. If the value does not exceed the previous one, the SDK adds a tiny increment to the previous value before sending, so a single call can directly forward progress from successive official tools even if each starts at 0: `onProgress: (p) => reportProgress(ctx, p)`. Always forward progress when calling an official tool from a plugin tool; otherwise the outer call may hit its inactivity timeout during a long official tool call.
- Limits by entry point: model calls 125 minutes; GUI methods 20 seconds (the editor waits, so only do quick operations); card-to-tool calls 10 minutes; card-provided tools 4 minutes 40 seconds; hook tool calls use `timeout` in `hooks.json` (default 60 seconds, not extended by progress). Move work exceeding the GUI or card limits into a model-callable tool; split still longer operations over several calls. The platform keeps the sandbox alive during tool calls. Do not continue working in the plugin process after the call returns: with no conversation running or call in flight, the sandbox is reclaimed after 5 minutes idle.
- `ctx.mcpReq.signal` fires when the call is canceled (user stop or timeout); pass it to downstream requests for long tasks.
- Do not give media URLs to the model to copy: call official capabilities inside the tool and write results to the project data; the model passes only IDs.
- What the model sees: if the result has `structuredContent`, the model sees its serialized JSON, not the text in `content`; otherwise it sees `content`. Card tools are an exception; see “UI Cards.” If one result exceeds roughly 25000 tokens, the model sees only a “result too large” error, not the result. Paginate large results or return only the fields the model needs. The platform records an issue when a result sent to the model exceeds 50,000 characters.

**Tool annotations:** Standard MCP `annotations` pass unchanged to the CLI. It executes only tools marked `readOnlyHint: true` concurrently; other tool calls from the same model turn run sequentially. Mark search and other tools that do not change project data, but not tools that write it.

## Project Data and the Finished Video

The plugin defines its own project data, typically a JSON file under the working directory (`${CLAUDE_PROJECT_DIR}`), persisted with the project. The frontend does not read project data; it displays only the snapshot from the project data server (the finished MTProject video and editor segments/transcript). The platform does not restrict who changes project data. There are two approaches:

| | Direct agent editing (recommended) | Flow-only writes |
|---|---|---|
| Who changes project data | The model edits files directly with Read / Edit / Write; the frontend goes through edit methods implemented by the flow | Only the flow: model via model tools, frontend via edit methods |
| How to notify the platform | The model calls platform tool `notify_flow_project_updated` after editing; the platform also rereads at the end of each turn | Call `notifyFlowProjectUpdated()` in the same function after each change |
| What the model can do | Anything representable in the file, including changes the author did not anticipate | Only operations the flow exposes as tools |
| Rules to follow | See “Conventions for Direct Agent Edits” below | Within a process, avoid read-modify-write races across await; across processes, all writers need a shared lock or a single writer |
| Suitable for | Plugins with variable content structures that should give the model latitude | Plugins with strict data rules that must validate each operation |

Direct agent editing is recommended: models excel at reading and writing structured files. Instead of writing a tool for every modification, explain the file structure in a skill. The approaches can be mixed: for example, flow tools add/remove shots while the model directly writes visual URLs and durations.

### Project Snapshots

A project file such as `doc.json` is the single source of truth. `getSnapshot` computes from the file on every call; do not store a separate published result:

```ts
// src/provider.ts: the template builds dist/provider.js; the provider entry in .mcp.json points to that output
import { serveFlowProject } from 'huasheng-flow-sdk'

await serveFlowProject({
  // Called when the platform reads project data: at startup, after successful edits, after update notifications, and at the end of each turn
  getSnapshot: async () => {
    const doc = load()
    return { revision: doc.revision, timeline: toMt(doc) }
  },   // New projects may return an empty timeline; null explicitly means no finished video (stay on the chat page), not an excuse to suppress read errors
  onProjectRename: async ({ name }) => rename(name),   // Edit method; see below
})
```

```ts
// src/flow.ts: notify the platform after the flow’s own tools change project data
import { notifyFlowProjectUpdated } from 'huasheng-flow-sdk'

async function setPicture(clipId: number, src: string) {
  save(withPicture(load(), clipId, src))
  await notifyFlowProjectUpdated()
}
```

`serveFlowProject` creates an MCP server, registers the project snapshot resource `project://snapshot/current` (body: snapshot without revision, `{timeline, presentation?}`; `revision` goes in content `_meta`) and tools for the implemented edit methods (replace `/` in method names with `_`, e.g. `project_rename`), declares the project data marker (`capabilities.experimental['com.bilibili.huasheng/project']`) during the handshake, and connects to stdio.

```json
{ "mcpServers": { "flow": { "command": "bun", "args": ["${CLAUDE_PLUGIN_ROOT}/dist/flow.js"] }, "provider": { "command": "bun", "args": ["${CLAUDE_PLUGIN_ROOT}/dist/provider.js"] } } }
```

Whoever changes project data notifies the platform. The platform then calls `getSnapshot` to reread it and pushes changes to the frontend:

| Who changed it | How to notify |
|---|---|
| Model editing files directly | Call platform tool `notify_flow_project_updated` (built in; plugins need not implement it or teach publishing in a skill). The tool returns the outcome of this read, including the reason if the snapshot is invalid, so the model can correct it and call again |
| Flow model tool, hook, background task | Call `notifyFlowProjectUpdated()` after saving; it returns void, without timeline validation results. Still check logs or the web page |
| Edit method | No notification needed: the platform rereads after a successful edit. The new version goes directly to the frontend in the `mt-project/edit` response (`mighty_version`) |
| Nobody notified | The platform rereads once before each turn ends as a fallback; no plugin Stop hook needed |

- `revision` must never decrease. Use the file modification time or an in-file counter. The platform discards a revision below the previous one. It compares the entire snapshot including revision: content changes with the same revision still update, as does a revision-only change. Do not increase revision unconditionally on every getter call.
- If several processes write one file, all writers must honor a shared lock or use a single writer; the SDK does not protect you. Atomic replacement prevents partial reads but not lost updates.
- `getSnapshot` reads the file as it exists at call time. If the model makes several edits before notifying, the platform reads the combined result.
- The snapshot determines whether the project opens in full-screen chat or the editor. Return `null`, empty `timelines`, a visual track containing only ordinary `placeholder` nodes, or audio only, and it stays in chat. A video / image / prefab with `src` on the visual track, or a pending / failed placeholder, opens the editor. Once shots are decided, submit a pending skeleton and notify; see “When the Page Enters the Editor” and “Progressive Video Assembly: Submit a Skeleton, Then Replace Shot by Shot” in [PROJECT-SNAPSHOT.md](PROJECT-SNAPSHOT.md). A snapshot with nodes that still stays in chat is adopted normally; the SDK and platform only warn (issue record, local stderr).
- A snapshot must conform to `ProjectSnapshot` (`dist/project-snapshot.d.ts` and `dist/mt-project.d.ts`): defined fields are checked for type and value, undefined fields pass through. `serveFlowProject` validates automatically before returning; an invalid snapshot makes the read fail directly and writes a line explaining why to process stderr. Authors need not validate manually. The platform checks media URLs: HTTPS addresses must be on the platform allowlist (HTTP on allowlisted domains is upgraded to HTTPS). Production rejects local paths and expiring signed URLs (see “Resource URLs”); first upload sandbox files with `oss_upload_presign` and write the returned `url`. Local development also accepts project-relative paths and absolute paths under the project or user directory. An invalid version is discarded in full; the frontend stays on the previous version. The party triggering the read gets the reason: tool result for model calls to `notify_flow_project_updated`; a thrown `FlowProjectError` for plugin calls to `notifyFlowProjectUpdated()` (also a platform notice to the model); `-422` and a message for frontend edits; a platform notice to the model for the platform’s own end-of-turn reread. After adoption in production, the platform persists the version in the background (copying uploaded files), without blocking adoption. If persistence fails (e.g. uploaded file missing, over 5GB, or unreadable source), the platform stays on its previous stored version if any; otherwise the preview uses this sandbox version and cannot export. The model receives the reason as a platform notice; `notify_flow_project_updated` also includes it until a new version is adopted.

Rejection reasons include the field path; media nodes also include node type and `name` (e.g. `timelines.1.nodes.3.src (audio node “voice-3”)`). Signature parameters are omitted. Give nodes names that map back to project data (the template uses `clip-<shot id>` and `voice-<shot id>`) so the model can locate the corresponding field from the reason.

To learn which version was not adopted or saved, implement optional `onSnapshotRejected` on the project data server. The platform calls it on each rejection, with `stage` set to `adopt` (read but not adopted) or `persist` (adopted but not saved to the platform), and the same `reason` the model receives. It is only for developer visibility (e.g. store the reason in plugin storage or report it). The model already receives the reason to fix; the plugin need not handle it. Return values and exceptions are ignored and do not block the platform. The platform already logs the same reason as an issue (see “Error Codes and Logs”); do not log it again with `log.*`.

```ts
await serveFlowProject({
  getSnapshot,
  // demo-flow appends to the plugin data directory so developers can inspect past reasons
  onSnapshotRejected: (e) => appendFileSync(join(process.env.CLAUDE_PLUGIN_DATA!, 'snapshot-rejections.jsonl'), `${JSON.stringify(e)}\n`),
})
```

### Editor Segments and Transcript

The snapshot can include `presentation` for the editor (and optionally a project cover; see next section). The platform passes it unchanged to the frontend; rendering and export do not use it. `scripts` feeds only the left-hand transcript list, not finished-video subtitles. Finished-video subtitles belong in MTProject’s optional `subtitles`; omit them when already burned into the visuals. See “Subtitles” in [PROJECT-SNAPSHOT.md](PROJECT-SNAPSHOT.md) for the three approaches:

```ts
getSnapshot: async () => ({
  revision,
  timeline,
  presentation: {
    chapter: { chapters: [12.5, 40] },   // Bottom thumbnail split points: three segments [0, 12.5), [12.5, 40), [40, end)
    scripts: { cues: [{ start: 0, end: 2.4, text: 'First line' }, { start: 2.4, end: 5, text: 'Second line' }] },   // Left-hand transcript list
  },
})
```

- Times are seconds on the preview playback timeline (same coordinate system as `composition.duration`).
- As with the timeline, derive these from the project file every time rather than storing them separately. For segments, use the start of the first visual node in each plugin-defined section (shot, act, chapter). For the transcript, use the per-sentence timestamps from speech synthesis (`tts`) plus that segment’s voiceover start on the timeline. See “Editor Segments and Transcript” in [PROJECT-SNAPSHOT.md](PROJECT-SNAPSHOT.md).
- `chapter.chapters` contains ascending split points, excluding 0 and the end. With an empty array or no `chapter`, the entire video is one segment.
- Each `scripts.cues` entry has `0 <= start < end`. Increasing `start` order without overlap is recommended. Violations warn but do not reject; the editor sorts by `start`. The left transcript does not read MTProject `subtitles`, and `scripts` does not enter preview visuals or export: when subtitles are burned in, still supply `scripts` and omit `subtitles`. Without `scripts`, the transcript list is empty.
- These belong to the same revision as `timeline`; changing any field counts as a new version of the finished video.
- The SDK validates `presentation` with the snapshot. Split points must strictly increase within `(0, composition.duration)`; each transcript cue must have `start < end`. Violating these rules rejects the entire snapshot. Out-of-order or overlapping cues only warn: an issue record on the platform, or one stderr line outside Peanut.

### Project Cover

`presentation.cover` is the project’s own cover, shown in the project list and left sidebar (not the skill cover from `hs flow publish --cover`; the platform does not fall back to the skill cover):

```ts
presentation: { chapter, scripts, cover: { url: 'https://i0.hdslb.com/bfs/…/cover.jpg' } }
```

- If provided, replaces the cover; if omitted, the previous cover remains, even when clearing the video. If never provided, the list shows a platform placeholder.
- When adopting the snapshot the platform downloads the image, converts it to JPEG, and stores it in project storage. It is deleted with the project. The URL only needs to be readable at submission time; temporary URLs from platform tools are fine.
- Images are identified by URL only (excluding query parameters). To change the cover, use a new URL; overwriting at the same URL has no effect. Repeating the same URL in each version is fine.
- The whole snapshot is rejected if the URL is not HTTP/HTTPS, the platform cannot read it (same rules as video assets: platform storage or addresses returned by platform tools), the extension is not .png / .jpg / .jpeg / .webp, the content is not JPEG / PNG / WebP, or it exceeds 10MB or 16 million pixels. An expired URL (404) only skips the cover; the snapshot is still adopted.
- Recommended: 16:9, at least 640×360. The list center-crops to 312:176; produce a separate landscape cover for portrait videos.
- Store the cover URL in the project file and derive it normally in `getSnapshot`; do not generate images inside the getter. When the creator requests a new cover in chat, the flow changes it and resubmits the snapshot. The platform has no separate cover picker. For complete rules see “Project Cover” in [PROJECT-SNAPSHOT.md](PROJECT-SNAPSHOT.md).

### Conventions for Direct Agent Edits

When the model and the flow both write the same file, follow these rules to avoid overwriting each other’s changes or letting invalid data into the preview:

- **The model edits files; it does not pass the finished video:** after editing, it calls `notify_flow_project_updated` and the platform reads the file immediately via `getSnapshot`. Do not create another tool requiring the model to pass the entire finished video or file contents as arguments.
- **Frontend and model writes can overwrite each other:** edit methods cannot tell whether a run is active. Coordinate through your own file convention if needed (e.g. a model tool sets a marker before editing; an edit method seeing it throws a plugin-specific code such as `FlowProjectError(-1409)`). The SDK does not decide for you.
- **Report corrupt files:** if the file exists but is not valid JSON (the model broke it or is mid-write), both `getSnapshot` and edit methods must report an error. Never treat it as an empty document and write it back: that would clear all data.
- **Preserve unknown fields:** the flow reads the file anew, modifies it, and writes it back without caching the document object. Keep fields added by the model even when the flow does not recognize them. To allow new ideas into the finished video, leave passthrough points in conversion (e.g. merge a shot’s `node` into its node, or the document’s `mt` into the video’s top level).
- **Document file structure in a skill:** explain fields and which system-maintained fields must not change in the agent or skill. The model learns to call `notify_flow_project_updated` after edits from the tool description; no need to teach it again. The model uses Edit / Write for file edits; python3 is not guaranteed by the platform (see “.mcp.json”), so do not rely on it for project data edits.

### Node Conventions

For video / audio / prefab, `node.start/end` is relative to the start of the source asset. A shot’s playback position in the finished video is determined by the track start and the placed durations of preceding nodes. If two shots on one track both trim seconds 4–8 of their respective assets, the track starts at 0, and both speeds are 1, the finished video plays them at seconds 0–4 and 4–8 respectively.

- Only five node types exist: video / audio / image / prefab / placeholder. Follow `dist/mt-project.d.ts`; custom types are unsupported. **There is no html node:** record HTML-based shots as videos with `html-to-video` (see “The html-to-video Command”), supply video nodes, and put the original HTML URL in `userData.htmlUrl`. Use a generating placeholder until recording finishes.
- **Shots without visuals yet** use a generating placeholder: `{ type: 'placeholder', duration, userData: { pending: true } }`. Use the voiceover duration or an estimate; replace with a video / image node when ready and notify again. Any visual node with `src` or generating (or failed) placeholder on the visual track switches the frontend from full-screen chat to the video editor. An ordinary placeholder without `pending` does not count. As soon as the user confirms the shots, submit a skeleton of all `pending` placeholders and notify so production progress is visible shot by shot (see “Progressive Video Assembly: Submit a Skeleton, Then Replace Shot by Shot” in PROJECT-SNAPSHOT.md).
- **Shots that failed to generate** stay placeholders marked failed: `{ type: 'placeholder', duration, userData: { pending: false, failed: true } }`. The frontend displays a failed shot and warns on export that some shots failed and export is unavailable. Replace it with a visual node after successful regeneration. Older plugins omitting `failed` remain valid.
- `userData` has conventions only on nodes: `htmlUrl` for video, `pending` and `failed` for placeholder. Other node `userData` is unconstrained and not interpreted by the frontend. Editor segments and transcript use snapshot `presentation`, not `userData`.
- Nodes are positioned by anchor (center `[0.5, 0.5]` by default). Omitting `position` means `[0, 0]`, leaving only a quarter of the image in the upper-left. For a full-canvas node, specify `size: [width, height]` and `position: [width/2, height/2]` (for a 1920×1080 canvas: `size: [1920, 1080]`, `position: [960, 540]`).
- For the effect and usage of each field see [PROJECT-SNAPSHOT.md](PROJECT-SNAPSHOT.md) in this directory. Field definitions are in `dist/project-snapshot.d.ts` (snapshot and `presentation`) and `dist/mt-project.d.ts` (video nodes). Initialization copies all three into the plugin’s `skills/project-snapshot` (`SKILL.md` + two `.d.ts` files) for the runtime agent; the development AI has another `.claude/skills/project-snapshot` copy. The plugin owns these copies and may adapt them; dependency installs and SDK upgrades do not overwrite them. After upgrading, update them against the new PROJECT-SNAPSHOT.md and type declarations yourself.

## Edit Methods

Every frontend write carries a `method` and `params`. The platform uses `method` to call the corresponding implemented tool on the project data server, passing `params` as tool arguments. Currently only project renaming is supported; see the SDK’s `PROJECT_METHODS` for the catalog and parameters. Implement the corresponding `on*` method on `FlowProjectProvider`; argument types are inferred:

| method | Method on `FlowProjectProvider` | Parameters |
|---|---|---|
| `project/rename` | `onProjectRename` | `ProjectRenameParams`: `{ name }`, 1–80 characters |

```ts
import { FlowProjectError, serveFlowProject } from 'huasheng-flow-sdk'

await serveFlowProject({
  getSnapshot,
  onProjectRename: async ({ name }) => {
    if (isBusy()) throw new FlowProjectError(-1409, 'Generation in progress; try editing later', { retryable: true })   // Frontend sees {code: -1409, message, retryable: true}
    rename(name)   // Change project data; no notification needed because the platform rereads on return
  },
})
```

- Implement only supported methods. Unimplemented methods have no frontend entry point and return `-405` if called.
- The platform has already validated arguments against the catalog and stripped extra fields. When throwing `FlowProjectError(code, message)`, plugin-specific codes (-1000 and below) and the preservable platform codes listed below pass unchanged to the frontend. Other platform-range codes and other errors become `-500`. Out-of-catalog or oversized (over 256KB) arguments yield `-400`; a rejected post-edit snapshot yields `-422`; an offline project data server yields `-503`; exceeding the platform limit (20 seconds) yields `-504`. Implement slow operations as model-callable tools. See “Error Codes and Logs” for the full list.
- Edit tools have `visibility: ['app']`: Peanut does not expose them to the model. Stock Claude Code ignores `visibility`; the model can see and call them. To let the model perform the same operation on Peanut, register a separate model tool on your MCP server that reuses the implementation function.

## Error Codes and Logs

### Error Codes

Failures received by the frontend, model, and plugin code carry a numeric error code (`ErrorCode`, imported from `huasheng-flow-sdk`). The ranges are:

| Code | Constant | Meaning | Retryable |
|---|---|---|---|
| -400 | `INVALID_PARAMS` | Arguments do not match method catalog or are too long | No |
| -401 | `UNAUTHORIZED` | Invalid gateway credentials | No |
| -403 | `ACCESS_DENIED` | No permission to access this project | No |
| -404 | `NOT_SUPPORTED` | No such platform interface, or plugin has no GUI or project snapshot integration | No |
| -405 | `METHOD_NOT_IMPLEMENTED` | Project data server does not implement this edit method | No |
| -409 | `DEV_PROJECT_BUSY` | Reserved, unused: no longer emitted by platform; -409 from local development service means an operation conflict | No |
| -410 | `PROJECT_NOT_FOUND` | Project does not exist | No |
| -411 | `REVISION_CONFLICT` | Frontend edit’s `expected_revision` differs from current snapshot revision: content changed; edit not executed (platform-issued only) | No |
| -422 | `SNAPSHOT_REJECTED` | Project snapshot not adopted | No |
| -500 | `PLUGIN_ERROR` | Plugin code threw an error (no code, or a platform-range code) | No |
| -501 | `NOT_ON_PLATFORM` | Outside Peanut without gateway URL or credentials | No |
| -412 | `GATEWAY_NO_RESULTS` | Official tool found no usable results; see message | No |
| -502 | `GATEWAY_ERROR` | Gateway tool failed | Specified by gateway |
| -503 | `SERVER_UNAVAILABLE` | Plugin server disconnected, crashed, or exceeded restart limit (calls arriving during crash recovery wait up to 10 seconds and execute normally on reconnection; retryable is true while it is still restarting automatically) | No |
| -504 | `TIMEOUT` | Platform limit exceeded | Yes |
| -506 | `SANDBOX_UNREACHABLE` | Sandbox temporarily unreachable | Yes |
| -507 | `EXPORT_FAILED` | Export failed: the render service reported an error; see message | No |
| -508 | `EXPORT_UNAVAILABLE` | Export temporarily unavailable: platform-side problems such as failing to sign the video URL, missing publishing credentials, or the export task having expired | Yes |
| -509 | `UPOS_LIMITED` | Video URL signing was rate-limited upstream (videos in the cut temporarily have no playback URL); retry shortly | Yes |
| -510 | `OUT_OF_MEMORY` | The plugin process ran out of memory and was terminated by the system (platform-issued only; see below) | No |
| -600 ~ -606 | `RUN_*` | Conversation turn failure: fallback, model service error, step limit, quota exhausted, input preparation failed, could not start, insufficient Peanut Points (`RUN_INSUFFICIENT_POINTS`, model gateway returned 402) (only on RunError) | Depends on reason; insufficient balance is not retryable |

- **-400 ~ -699 belong to the platform.** Use -1000 and below (`PLUGIN_CODE_MAX`) for plugin-specific codes, and document their meaning in your plugin docs. If a plugin result uses a platform-range code, the platform converts it to `-500` and logs a developer issue. Exceptions are codes SDK functions may throw to plugins and plugins may rethrow unchanged: `-400`, `-401`, `-403`, `-412`, `-422`, `-501`, `-502`, `-503`, `-504`, `-606`. The original code and retryable flag are preserved. `-404` is not included (the frontend hides all editing capabilities on `-404`); rethrowing a `-404` from `notifyFlowProjectUpdated()` produces `-500`.
- **When a plugin process crashes**: the platform restarts it automatically with backoff, at most 3 times, then stops restarting for the current turn. When the next user message starts a turn, the platform relaunches it once; if it crashes again in that turn it is not restarted, and after surviving a whole turn it gets the normal restart budget back. Calls that fail during a crash get `-503`. If the process was terminated by the system and the sandbox's OOM kill count went up while it was running, the platform treats it as out of memory: the failure is `-510`, not retryable, and the user sees a message that there was too much to process. The same input will run out of memory again: do large batches (per-shot rendering, bulk image checks, decoding whole videos) in smaller parts and release what you have finished with. Crash records carry the exit reason, the last stderr lines and the sandbox memory (`server_restart` / `server_failed` in `[FLOW_LOG]`; the code is `-510` when memory ran out).
- Types: `ErrorCode` is the union of all codes above; `FlowCode = 0 | ErrorCode | PluginCode` covers codes on the wire. Check plugin codes with `asPluginCode(n)`. `FlowProjectError` takes an ordinary `number` for `code`; your own codes need no type wrapper.
- Register regular MCP tools with `server.registerTool(name, spec, withFlowErrors(handler))`. Import `withFlowErrors` from `huasheng-flow-sdk` (the template’s generated `src/tool-errors.ts` includes a same-name implementation). A standard MCP server converts uncaught exceptions to text; the wrapper preserves author-defined codes, retryable, and detail, and maps other exceptions to `-500`. Alternatively return an `isError` result with `structuredContent`. Do not rely on throwing `FlowProjectError` from a bare `registerTool` callback: the code survives only when the plugin and the SDK resolve the same copy of `@modelcontextprotocol/server`. If mismatched versions install two copies, the code is lost and the agent sees `-500` and the error text. Project data methods (`serveFlowProject`) already include this handling.
- `new FlowProjectError(code, message, { retryable?, detail? })`: `retryable` defaults by code (table above); only developers see `detail`.
- Failed tool results (edit methods, model tools, View calls) contain `{ code, message, retryable, detail? }` in `structuredContent` and `message` as the text of `content`. The model uses this to decide whether to retry or change approach. Frontend edits handle `code` and display `message` directly to the user.

### Plugin Load Failures

If a secret is missing, the manifest (`huasheng-flow.json` or `.claude-plugin/plugin.json`) / `.mcp.json` is invalid, the package is unusable, or a plugin server fails on first startup, the project cannot open. The user sees “Project load failed: plugin load failed: <reason>.” A server startup failure includes the last few lines of stderr in the reason. Retrying yields the same failure, so the platform does not repeatedly launch instances. Fix and re-upload the plugin.

### Developer Logs

End users do not see plugin logs. Write them with the SDK’s `log`:

```ts
import { log } from 'huasheng-flow-sdk'

log.warn('Asset duration missing; using 3 seconds', { asset_id })   // Levels: debug / info / warn / error; second argument is arbitrary
```

- No await needed; never throws. Available from any process, including command hooks.
- On Peanut, logs go to the platform via its local endpoint connection (shared with official tool functions; address and credentials injected by the platform). The platform identifies the source by process. If exactly one tool call is running in that process, its logs attach to that call; logs from concurrent calls and background tasks attach only to the current run.
- Outside Peanut (stock Claude Code), writes one stderr line such as `[warn] Asset duration missing; using 3 seconds {"asset_id":3}`, which goes to the CLI’s MCP log.
- Maximum 50 entries per process per second. Excess entries are dropped with one entry recording the count.

The platform also collects two channels: MCP `notifications/message` (official SDK `ctx.mcpReq.log(level, data)`) at the original level, and each process stderr line at warn. Use the logging APIs above for logs and reserve stderr for uncaught exceptions. If a plugin server crashes, its last 20 stderr lines before exit are attached to the crash record.

The platform records these logs and the following events as issue records with run, call, server, and error code: failed calls, oversized tool results or empty `content` from card tools (once per tool per kind), plugin server crash restarts and restart limit reached, rejected snapshots, hook failures/timeouts, run failures, and plugin load failures. In production each is a platform log line `[FLOW_LOG] {json}`; search `[FLOW_LOG]` to find them all. `hs flow dev` prints them in the terminal and developer-mode Trace page; call-specific entries appear under their call. `hs flow validate` does not treat the plugin’s own logs as packaging issues.

## hook

Write hooks in `hooks/hooks.json` (fields in the file reference). An `mcp_tool` hook calls a hook tool on a plugin server and interprets its returned text as Claude Code hook-output JSON. Most commonly, tell the model the current project state before each turn:

```ts
import { withFlowErrors } from 'huasheng-flow-sdk'

server.registerTool('inject_context', { inputSchema: z.object({}), _meta: { ui: { visibility: ['app'] } } }, withFlowErrors(async () => {
  const doc = load()
  const output = { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: `Current project: “${doc.title}” …` } }
  return { content: [{ type: 'text' as const, text: JSON.stringify(output) }] }
}))
```

```json
{ "hooks": { "UserPromptSubmit": [{ "hooks": [{ "type": "mcp_tool", "server": "flow", "tool": "inject_context", "input": {} }] }] } }
```

The platform calls hook tools when hook events fire (`caller` is `host`), not the model. Register them with `visibility: ['app']` so the platform does not expose them to the model. Cards cannot call tools referenced by `hooks.json` either. Do not declare them as `model` or the model will see them in its tool list and call them itself. Stock Claude Code ignores `visibility`, so its model sees hook tools.

## Official Tools

Peanut’s official tools (voiceover `tts`, asset search `material_search`, AI image generation `image_generation`, video export `mt_to_video`, `web_search`, etc.; full list below) can be used in two ways (web recording is available only as the `html-to-video` command; see below):

- Direct model calls: names are `mcp__huasheng-tools__<tool>`; availability follows what the gateway currently exposes. With `hs flow dev --verbose`, the first turn (`Run started` line) prints `init tools:` listing all tools available to the model. Without `--verbose`, this line is written only to the log file indicated by Logs in the startup summary.
- Calls from plugin code: flow-sdk’s platform capability functions work from any process (MCP server, project data server, hook script). They connect to `HUASHENG_MCP_URL` with `HUASHENG_MCP_TOKEN` (sharing the connection with `notifyFlowProjectUpdated()`):
  - On Peanut the platform injects a local endpoint and token into each plugin process, then forwards to the gateway with its own credentials. The plugin never receives gateway credentials.
  - In stock Claude Code, set the public gateway URL and your own debugging credentials to connect directly. Charges accrue to the credential owner.
  - Missing address or credentials throws `FlowProjectError(-501)`; invalid credentials `-401`; invalid arguments `-400`; access denied `-403`; search without usable results `-412`; insufficient points `-606`. A busy gateway queue can return `-503`; timeouts are `-504`. Other gateway failures return `-502`. Display the reason from message; recommend retrying only when retryable is true. If the plugin cancels (signal), the cancellation error propagates unchanged. The shared connection closes automatically after about 1 second without calls in flight. Short processes such as command hooks exit naturally after the function returns and they output the result; the next call reconnects. To close immediately, `await closeFlowConnection()`. Do not leave persistent timers or connections in hook scripts, or they will not exit and the platform will time out the hook.

```ts
import { tts } from 'huasheng-flow-sdk'

// One function per gateway tool: typed arguments, returns structuredContent; failure throws FlowProjectError with code, retryable, and message
const r = await tts({ text, voice_id, voice_type }, { signal: ctx.mcpReq.signal })
r.audio_url
```

- **Available tools and arguments:** see the tool functions and `GatewayToolArgs` in SDK `dist/index.d.ts`, generated from gateway code with each tool’s original gateway description. The SDK currently provides functions for 22 official tools, including `materialSearch`, the `asset*` family, `listBgm`, `recommendBgm`, `generateBgm`, `ossUploadPresign`, and `getPointBalance`. New gateway tools still require an SDK update. For non-TS plugins or live capability discovery, connect an MCP client to `HUASHENG_MCP_URL` (MCP Streamable HTTP, header `Authorization: Bearer <HUASHENG_MCP_TOKEN>`); use `tools/list` and `tools/call` by name. The platform injects these variables only into local servers and command hooks; all tools currently listed by the gateway are callable. Tools declaring an output schema have typed returns; parse others according to their gateway descriptions.
- Pass `{ signal: ctx.mcpReq.signal }` so canceling the tool call cancels the gateway call too. Otherwise long operations (image or video generation) continue until the gateway returns.
- Pass `onProgress`: official tools with upstream progress report real progress; forward it to `reportProgress(ctx, p)` to renew the outer tool call and show the user. Official tools without progress do not renew the outer call. If they might take over 5 minutes, set a longer `timeout` for the plugin server in `.mcp.json`.
- Duration: up to 60 minutes queued (after that the task is canceled without charge and returns failure; retry later), and up to 60 minutes executing (after that it is canceled without charge and returns failure; retry allowed).
- Gateway calls are logged against the current run; without a run the platform issues a new operation ID. The SDK does not associate a gateway call with the particular tool call that initiated it.

### Checking Peanut Points Balance

`get_point_balance` (SDK `getPointBalance`) returns the project owner’s own Peanut Points balance. It is read-only, costs no points, and is callable even when the stage or balance is 0. Identity comes from platform credentials; a user cannot be specified in arguments.

| Field | Meaning |
| --- | --- |
| `total_remain` | Available points = `package_remain + single_remain`, excluding expired and frozen points; same balance as on the website. In-progress model calls and unfinished asynchronous tool tasks have not yet been charged. Use this to check affordability |
| `package_remain` | Portion from membership packages, gifts, rewards, or refunds |
| `single_remain` | Portion from separately purchased points packs (including enterprise grants and procurement) |
| `frozen_amount` | Points reserved by operations in progress; not included in `total_remain`. Settled on actual use at completion; unused points are returned |

- Each call checks the live balance. Too many queued requests for one user throws `-503` (retryable). Failure to retrieve the balance throws `-502`, not a sign of insufficient funds.
- Check before starting work, dispatching multiple subagents or a workflow, or beginning a long task. If estimated cost exceeds `total_remain`, tell the user first rather than spending all their points without warning. For an example see “Check the Balance Before Spending” in DEVELOPMENT.

The voice selected at project creation is included by the platform in the first user message’s system-reminder (`voice_id`, `voice_type`, matching `tts` arguments). The model uses these to call `tts`. If plugin code synthesizes speech, have the model pass both as tool arguments or write them into the project document. There is no such reminder if no voice was selected (e.g. audio-based creation).

When the user selects a speaking rate other than 1× at project creation, the platform automatically passes it as `speed` on every official `tts` call, whether from plugin code or the model. The returned audio, `duration_ms`, and subtitles already reflect that rate; the first system-reminder also tells the model the rate. Do not change the speed of `tts` results again or it will apply twice. An explicit caller-supplied `speed` wins.

## Calling Models from Plugin Code (llm)

For single-question model judgments in plugin code (scoring images, selecting/cropping images, splitting sentences, choosing keywords, translating), use flow-sdk’s `llm()`. Each call makes one model request (Anthropic Messages protocol). The platform supplies credentials; the plugin does not receive the gateway token.

```ts
import { llm } from 'huasheng-flow-sdk'

const r = await llm({
  system: 'You are an image editor … return only one JSON object',
  messages: [{ role: 'user', content: [
    { type: 'text', text: 'Visual needed for this shot: …' },
    { type: 'image', data: jpegBytes, media_type: 'image/jpeg' },          // Bytes
    { type: 'image', source: { type: 'url', url: 'https://i0.hdslb.com/…' } }, // Or an HTTPS URL
  ] }],
  max_tokens: 1200,
  thinking_effort: 'none',
}, { signal: ctx.mcpReq.signal })
r.text          // Text in the reply (excluding reasoning)
r.stop_reason   // 'max_tokens' means truncated
r.usage         // input_tokens / output_tokens / cache_read_input_tokens / cache_creation_input_tokens
```

- Only the `system` and `messages` you supply enter the request. The platform adds no system prompt, tools, or additional turns. Tokens are spent only on the supplied content. Compared with dispatching a Claude Code subagent, there is no fixed prefix of about 1,800 tokens per call and no extra requests to retrieve the task or submit the answer.
- Omit `model` to use the main agent's model (from main agent frontmatter's `model`). `thinking_effort` accepts `none` (no reasoning) or `low` / `medium` / `high` / `xhigh` / `max` (reasoning enabled at that depth); omit it to use the thinking / effort from the main agent's settings. `max_tokens` is required, 1 ~ 32000 including reasoning.
- With reasoning enabled, reasoning comes first and shares `max_tokens` with the answer. A small budget (e.g. 20 with reasoning on) can be entirely spent on reasoning: no error, `text` is empty, `stop_reason` is `'max_tokens'`. Allow headroom for reasoning; use `thinking_effort: 'none'` for a short answer. Treat `stop_reason === 'max_tokens'` as truncation (increase `max_tokens` and retry or discard the result), not empty `text` as the model’s answer.
- Callable only in plugin processes (MCP server, project data server, hook). Calls from the model’s Bash are rejected (`-403`). Bash has no model gateway URL or credentials either; to use a model from Bash, implement the judgment as a plugin tool.
- Failures throw `FlowProjectError`: invalid arguments `-400`; model or gateway error `-502` (retryable true for 429 / 5xx); platform not ready `-503` (retryable); outside Peanut `-501`.
- Maximum 8 in-flight requests per session; excess requests queue. Calls count against the current run.

## ffmpeg

The sandbox image includes ffmpeg / ffprobe (BtbN n8.1.3 GPL build). Use them directly in Bash or plugin processes (model, plugin servers/hooks, skill scripts) just as you would locally:

```sh
ffprobe -v error -show_entries format=duration -of csv=p=0 in.mp4   # 12.345000
ffmpeg -i in.mp4 -vf scale=720:-2 -y out.mp4
```

- Use system fonts to draw text (`drawtext`, `subtitles`). Noto is installed; for Chinese use `font='Noto Sans CJK SC'`. List all fonts with `fc-list`.
- The model’s Bash tool defaults to a 2-minute timeout; increase timeout for long commands.
- From plugin code, spawn a subprocess (e.g. Bun’s `Bun.spawn(['ffmpeg', ...])`) and pass the tool’s `signal` so user cancellation terminates it.

## Browser (chrome-devtools)

The sandbox image includes the `chrome-headless-shell` and `chrome-devtools` commands. Use them in Bash or plugin processes to open pages, read the console, take screenshots and run scripts while debugging HTML you will record:

```sh
chrome-devtools new_page "file://$PWD/cards/title/index.html"
chrome-devtools take_screenshot 2 --filePath "$PWD/shots/title.png"
```

- Each session has one long-lived browser. It starts on the first call and closes when the session ends. All of the model's Bash commands and all plugin processes share it: pages persist across commands and processes, and a page a plugin process opens shows up in the model's `list_pages`, and the other way round. No background command is needed to keep it alive. The browser does not exit when idle: once you are sure the Flow's own scripts, tools and the model will no longer use it, you can run `chrome-devtools stop` to free its memory; the next call starts it again (`stop` closes the shared browser, and every open page goes with it). To stay out of each other's way, pass the same `--sessionId <name>` on every call to get a separate browser, and run `chrome-devtools --sessionId <name> stop` when done.
- The browser, the model's Bash and plugin processes run in the same session shell and see the same files, `/tmp` and network: the project directory (`$CLAUDE_PROJECT_DIR`) is read-write and the plugin root is read-only; `/tmp` is cleared with the session, so keep pages and screenshots you need under the project directory. The browser can open a `localhost` server started by any of them. Relative paths resolve against the directory the browser started in (this is how chrome-devtools itself works), which may not be the caller's current directory; always use absolute paths.
- `chrome-headless-shell` is the plain headless Chrome that `chrome-devtools` runs on; you can also run it directly for one-off jobs (such as `--screenshot`). In Bash, wrap it in `timeout`.
- Record videos with the `html-to-video` command, which can use the GPU; do not record with browser screen capture.
- WebGL pages (including three.js's default `WebGLRenderer`) use the shared browser with no flags: the sandbox browser renders on the CPU by default, slowly but correctly.
- For pages that use WebGPU (three.js `WebGPURenderer`), start a separate browser with the flags below, and never start the shared browser with them: WebGL does not work under these flags (no WebGL2, blank output), and `start` restarts the shared browser and closes its pages. `--enable-unsafe-webgpu` alone is not enough: the WebGPU device is lost right away and the output is blank. Rendering runs on the CPU (SwiftShader): heavy effects hang it, so keep scenes light; `navigator.gpu` exists only on `https://`, `http://localhost` and `file://` pages.

  ```sh
  chrome-devtools --sessionId webgpu start --chrome-arg=--enable-unsafe-webgpu --chrome-arg=--enable-features=Vulkan --chrome-arg=--use-angle=vulkan --chrome-arg=--use-vulkan=swiftshader --chrome-arg=--use-webgpu-adapter=swiftshader --chrome-arg=--disable-vulkan-surface
  ```

  `start` exits once the browser is up (no need to follow it with `sleep infinity` or similar to keep it alive); the browser keeps running in the background. Pass `--sessionId webgpu` on later calls to it, without these flags, and run `chrome-devtools --sessionId webgpu stop` when done.

When plugin code drives a browser itself (screenshots, rendering pages, reading the DOM), use the SDK subpath `huasheng-flow-sdk/browser`. It exports the same things as the full `puppeteer` package (a default `puppeteer` export plus named `launch`, `connect`, `executablePath` and so on, with types straight from `puppeteer-core`); the only difference is the default browser, the sandbox's `chrome-headless-shell`: `launch()` uses it unless you pass `executablePath`. Moving from `puppeteer` or `puppeteer-core` only changes the module name. Each call starts the plugin's own browser, not the shared one above; call `browser.close()` when done. `hs flow dev` and `hs flow shell` run in the sandbox image too, so they need no path; when you run the code directly on the host, that path does not exist, so pass your own Chrome path.

```ts
import { launch } from 'huasheng-flow-sdk/browser'

const browser = await launch()
try {
  const page = await browser.newPage()
  await page.setContent(html)
  await page.screenshot({ path: `${process.env.CLAUDE_PROJECT_DIR}/cover.png` })
} finally {
  await browser.close()
}
```

## The html-to-video Command

In Bash or a plugin process, use `html-to-video` to record a web page as video. Targets can be:

- An `http(s)://` URL: record that page directly.
- A local directory: record its `index.html` with the directory as site root; relative paths to images, fonts, scripts, and styles work.
- A local `.html` file: its containing directory becomes the site root.

Local directories must be inside the project directory, `FLOW_USER_DIR` or `FLOW_SHARED_USER_DIR`.

```sh
html-to-video --help

html-to-video ./slides --duration-ms 8000 --out clips/slides.webm
html-to-video ./cards/title.html --width 1080 --height 1920 --screenshots-ms 0,2500
html-to-video https://example.com/demo.html | jq -r .video_url
```

- **stdout contains only one JSON object on one line** (pass the entire stdout or the last line directly to `JSON.parse`), for easy scripting. Progress goes to stderr.
  - Success: `{"ok": true, ...}`, exit 0. Fields: `video_url`, `mp4_url`, `width` / `height` / `fps` / `duration_ms`, `blank` / `jank`, `screenshot_urls`, `console`; with `--out`, also `out` (absolute path saved to).
  - Failure: `{"ok": false, "error": "reason"}`. Recording, download, or platform error exits 1; invalid arguments 2; outside Peanut 127; interruption 130 / 143. If recording succeeds but the `--out` download fails, the recording result is included too.
- `--out <path>` downloads video to this path: a `.mp4` suffix downloads the HEVC version (`mp4_url`); otherwise webm (`video_url`). Omit to return only URLs.
- The page must load in about 10 seconds. Off-site resources need permanent HTTPS URLs and must permit cross-origin access (`Access-Control-Allow-Origin`). Use relative references for on-site files: paths starting with `/` cannot be found in local development.
- The model’s Bash tool defaults to a 2-minute timeout. Increase timeout for long recordings or run them in the background.
- The command serves local directories itself, with the same file permissions as the Bash / plugin process. In local development (`hs flow dev`) the recording service cannot reach the author’s computer, so the command zips the site, uploads it to the platform, then records. Large sites may take time to upload.
- Command only. In plugin code, spawn it (e.g. `Bun.spawn(['html-to-video', ...], { env: process.env })`) and pass the tool’s `signal`. The command writes progress to stderr every 30 seconds; forward it as outer tool progress to renew the call. See `html-to-video --help` for full details.

## Resource URLs

**Requirement: project media must still play and export when the project is reopened the next day.** URLs from official tools, permanent or temporary, can be written unchanged into the project file and snapshot; the platform handles them by source when it receives the snapshot. To ensure permanent availability, submit the snapshot while a temporary URL is valid; after adoption the platform copies it to long-term storage. For use after expiry, download it into the project directory while valid, or call the tool again after expiry to get a new URL and submit within its validity period.

| Type | Fields |
|---|---|
| Permanent URLs | Cloud assets from `material_search` (`is_my_upload` omitted), `image_generation`, `video_url` / `mp4_url` / `screenshot_urls` from `html-to-video` (unsigned; use unchanged), finished videos from `mt_to_video`, `recommend_bgm` / `list_bgm`, images from `web_image_search`, asset library images |
| Temporary URLs | `tts.audio_url` (signed, 7 days), `generate_bgm.tracks[].bgm_url` (signed, 7 days), `video_url` with `is_my_upload` true in `material_search` (24 hours), video/audio `url` from `asset_list` / `asset_get` (about 2 hours), `video_generation.video_url` (about 2 hours), `url` returned by `oss_upload_presign` (`expires_at`) |

Field validity periods follow the tool documentation (tool descriptions for the model, SDK type comments for code). Use temporary URLs before expiry: on receiving a snapshot the platform copies them or stores internal URLs according to source, so later signature expiry does not affect that version. If plugin code must read the file (e.g. editing with ffmpeg), give it to another tool (e.g. `audio_url` for `asr`), or reuse the same file after expiry, either download it to the project directory while valid or call the tool again after expiry for a fresh URL (`asset_get` and `asset_list` can refetch by ID; tts and generate_bgm require regeneration; files you uploaded via `oss_upload_presign` require re-upload). With an expired URL in a snapshot, the platform may not be able to read the source and will reject that version, identifying the file in the reason.

- Production snapshots accept only platform media domains (`*.hdslb.com`, `*.bilivideo.com`, and platform storage domains), not local paths (the preview and rendering service cannot read sandbox files). Handling by source: permanent public-bucket URLs stay unchanged; asset-library and `video_generation` video/audio use internal URLs, re-signed on frontend read; others (`oss_upload_presign`, tts, generate_bgm, etc.) are copied to long-term storage. Only URLs needed for rendering are processed: `src` on video / audio / image nodes and subtitles. `userData.htmlUrl` is not copied; uploaded HTML expires with the upload bucket. Unreadable URLs (third-party sites, unregistered upos addresses) are rejected with the instruction “download first, then upload using `oss_upload_presign`.” When the agent calls `notify_flow_project_updated`, production waits up to 10 seconds for persistence and includes failure reasons in the tool result. For later failures the platform separately tells the agent, joining the current turn if active or opening a platform-notice turn if idle (only one turn per failure); no notification for deleted projects.
- Upload sandbox-generated files (e.g. ffmpeg videos) with `oss_upload_presign`; after upload completes, write the returned `url` into the project file. Do not write a local path while the upload is pending. This URL is also temporary: submit it in a snapshot while valid so the platform can copy it. Maximum 5GB per file. To let another tool read it later (e.g. voiceover followed by `asr` only at publication), re-upload then instead of reusing an old stored URL. Do not re-render with `mt_to_video` just to obtain a permanent URL.
- Local development snapshots also accept project-relative paths and absolute paths under the project directory, `FLOW_USER_DIR` or `FLOW_SHARED_USER_DIR`.

For pages recorded by `html-to-video`, use relative paths for files within the site and permanent HTTPS URLs for everything else.

## Asking the User Questions

The model asks the user via platform tool `ask_question` (`mcp__peanut_platform__ask_question`). The call ends the turn and the user’s answer is the next message. The platform does not expose Claude Code’s AskUserQuestion.

The platform does not support MCP `2026-07-28` multi-round-trip requests (MRTR, Multi Round-Trip Requests): the handshake does not declare elicitation, sampling, or roots. If a tool returns `inputRequired(...)`, the call fails with `NOT_SUPPORTED` and is not reissued.

## Subagents and Workflows

Plugins have two ways to let the model work in parallel, both native Claude Code capabilities:

- **Agent tool:** the main agent dispatches tasks to plugin agents in `agents/`.
- **Workflow:** write orchestration scripts in `workflows/*.js` (Claude Code dynamic workflows). Orchestrate plugin agents with `agent()`, `parallel()`, and `pipeline()`; the main agent starts the workflow by name.

Division of responsibilities: put orchestration (loops, branches, aggregation) in workflow scripts; deterministic processing (image composition, cropping, validation, caching, writing back project data) in plugin MCP tools; and steps requiring judgment in subagents.

### Communication Between Agents

The platform enables Claude Code’s communication tools for agents, workflows, and tasks, just as in stock Claude Code:

| Tool | Purpose |
| --- | --- |
| `SendMessage` | Send a message to another agent. The most common use is **continuing with the original subagent**: once it finishes, its `agentId` appears in the Agent tool result. The main agent sends changes with `SendMessage({ to: <agentId>, message, summary })`; the subagent resumes with its full previous history, without redispatch or repeating background. Subagents can also message `main` or other agents |
| `ListAgents` | List agents in the session that can receive messages |
| `TaskStop` | Stop a running background task or subagent |
| `TaskCreate` / `TaskGet` / `TaskList` / `TaskUpdate` | Shared task list within the session: the main agent breaks down tasks; subagents claim them and update status |

- A resumed run appears as a normal background task on the platform: timing restarts, and completion opens a turn to notify the main agent as usual.
- To have changes to a plan or act go back to its original subagent, instruct the main agent to record the `agentId` each subagent returns and continue it via `SendMessage` instead of dispatching anew.
- If narrowing a subagent’s `tools:`, include `SendMessage`, `TaskList`, etc. if it needs to message others or inspect the task list.
- Agent teams (teammates) are unavailable: the platform runs noninteractively, Claude Code does not dispatch teammates, and an Agent call with `name` still starts a regular subagent.

### Background Task Lifecycle

Workflows and background subagents are background tasks attached to the session, not to a particular conversation turn:

- The call returns immediately; the turn ends normally without waiting for the task.
- When the task finishes, Claude Code sends the result as a notification to the main agent. The platform automatically starts a new turn in which the main agent processes it. The frontend displays a platform-initiated conversation; no user message is needed.
- Next to the input box, users see running subagents and background tasks (workflows list the current phase and each agent’s status) and can stop one individually. The user’s “Stop” button stops only the current reply, not background tasks.
- While a task is unfinished the sandbox is not idle and is not reclaimed. An unexpected instance exit interrupts tasks; they do not automatically resume.
- Background tasks have platform limits (see “Platform Limits” below). On reaching a limit the platform stops the task and informs the main agent why.

### Plugin-Owned Background Tasks

Work running in the background inside a plugin server (asynchronous generation, polling external jobs, etc.) is not a Claude Code background task. Completion does not start a new turn automatically: after the main agent says it will continue when the result arrives, it stays idle until the user sends a message. When such a task produces a result, call `notifyAgent` in plugin code:

```ts
import { notifyAgent } from 'huasheng-flow-sdk'

await notifyAgent({ id: `storyboard-${jobId}`, message: `14 storyboard images generated; results are in storyboard.json. Continue making the video in the user’s chosen style` })
```

- If the main agent is idle, the platform immediately starts a platform-notice turn with `message` (shown as a platform-initiated conversation in the frontend). If a turn is active or user messages are queued, it records the result and starts a turn when the current turn ends and the agent is idle, combining multiple pending results into one turn. Like queued user messages, recorded results persist with the project snapshot: after instance reclamation or replacement, the new instance still starts this turn. Calls during reclamation fail and the result has not been delivered.
- Returns `{ delivery }`: `started` means a turn started; `queued` means recorded until idle; `duplicate` means this plugin process already submitted the same `id`, even across instance replacement (the platform delivers once; retrying with the same `id` does not create additional turns). Outside Peanut returns `undefined`.
- `id`: 1–200 characters; `message`: 1–4000 characters. Out-of-range values throw `FlowProjectError(-400)`. Write `message` for the model: what finished, where the output is, and what to do next. The platform prefixes a notice in the session language explaining that the plugin’s background task produced a result.
- Older Runtimes do not recognize the request; `notifyAgent` throws `FlowProjectError(-404)`. To support older platforms, catch it and wait for a user message instead.
- Call only if the main agent needs to continue. Use `reportProgress` for progress, and still call `notifyFlowProjectUpdated()` when project data changes.

### Writing and Calling Workflows

Place scripts in the plugin’s `workflows/` directory (or the location specified in `huasheng-flow.json`’s `workflows` field), one workflow per file. The first statement must be a purely literal `meta`:

```js
// workflows/split.js
export const meta = {
  name: 'split',
  description: 'Decide subtitle sentence breaks for each shot and submit',
  phases: [{ title: 'Split' }],
}

phase('Split')
const results = await parallel(
  args.shots.map((shot) => () =>
    agent(`Shot ${shot.id}: ${shot.text}`, { agentType: 'my-flow:judge', label: `split-${shot.id}` })
  )
)
return { done: results.filter(Boolean).length }
```

- Workflow names are `<plugin-name>:<meta.name>` (`my-flow:split` above). The main agent starts one with `Workflow({ name: 'my-flow:split', args: { shots: [...] } })`. Pass a JSON value; it becomes the script’s global `args` unchanged. Specify in the main agent prompt which workflows to call when and how to populate `args`.
- The `Workflow` tool follows the Claude Code standard: call bundled workflows by name or let the model write a `script` on the fly for a one-off dynamic workflow. Resume an interrupted run with `Workflow({ name, resumeFromRunId })`; completed agents are reused from cache.
- Scripts run in isolation: no file reads/writes, command execution, `Date.now()`, `Math.random()`, or `import()`. All I/O goes through subagents or plugin tools.
- The platform does not substitute `${...}` in `.js` (that would break JS template strings); the main agent passes needed configuration via `args`.

### Subagents

Subagents follow the Claude Code standard whether dispatched by the Agent tool or created by `agent()` in a workflow. The platform does not further restrict type or tools.

- `agent()` may omit `agentType` (Claude Code’s default workflow subagent with all tools), or specify a plugin agent by full name `<plugin-name>:<agent-name>`, e.g. `my-flow:judge`.
- For repeated steps, define a plugin agent and list only necessary `tools:` (full names for plugin tools, see “Model Tools”): fewer tools shorten the prompt, allow prefix cache hits in parallel, and reduce drift.
- For one-question judgments needing no tools (image scoring, sentence breaks, translation), skip the subagent: calling `llm()` in plugin code costs less (see “Calling Models from Plugin Code (llm)”).
- Background subagents cannot call `ask_question`; the platform rejects it directly. Have them include questions requiring user confirmation in their results for the main agent to ask. Split processes needing intermediate confirmation into multiple workflows.
- `agent()` cannot use `isolation` (`worktree` / `remote`): the platform workspace is not a git repository and has no cloud execution. A script containing `isolation:` fails packaging.
- `agent()` can set `effort` per call (`low` / `medium` / `high` / `xhigh` / `max`), overriding the agent definition. Claude Code does not recognize the `thinking` option (packaging warns).
- Subagents share the main agent’s file and Bash boundaries. Avoid Bash in subagents where possible: concurrent Bash is slower and more prone to failure.
- Workflow `agent()` subagents always use the main agent’s model. `model` in the script’s `agent()` has no effect (tested: `model: 'claude-opus-4-7'` still requested the platform model). Even a model name unknown to the gateway in a script causes no error. For different models by step, split the steps into plugin agents dispatched with the Agent tool.
- If `hs-small-fast-model` or a subagent file’s `model` names an unsupported gateway model, the platform substitutes the main model and logs a `model_fallback` warning (visible in `hs flow dev` Trace). When the gateway model list cannot be obtained, the original configuration is used and the subagent fails on its first model call: `agent()` returns `null`, the workflow task’s end reason is `model_unavailable`, and the platform-initiated turn says “The background task’s subagent could not use the model configured by the plugin and could not complete: <task description>.”

### Platform Limits

Subagent count follows Claude Code settings; the platform imposes no other count limit. Each workflow run supports up to 1,000 agents (Claude Code errors above that); each `parallel()` / `pipeline()` supports up to 4,096 items. No per-turn subagent dispatch limit. Claude Code retries a background subagent after a long period without output (configure `stallMs` in `agent()`).

The platform retains one resource limit: **each background task (workflow, background subagent, background Bash) can run at most 60 minutes from startup**, then the platform stops it. As long as background tasks run the sandbox cannot be reclaimed. Locally, closing the Claude Code terminal ends background tasks; a cloud sandbox has no such step, so a never-ending task (background service, `tail -f`, Monitor) would keep it open indefinitely.

- After stopping a task at its duration limit, the platform explains why to the main agent (a note marked “platform notification (not a user message),” not a new turn). The main agent can explain in its next reply. The platform-initiated turn’s history note also says “Background task stopped on timeout: <task description>.” Claude Code does not notify the main agent when stopping a workflow, so that turn may not exist for stopped workflows.
- When a user stops a task in the frontend, no extra platform explanation is given, as in Claude Code: a stopped background subagent sends the main agent a “stopped” notification; a stopped workflow sends nothing.
- When a subagent cannot call the model due to insufficient Peanut Points, `agent()` returns `null` and the background subagent ends in failure. The platform tells the main agent why (a note marked “platform notification (not a user message),” not a new turn); the platform-initiated turn says “Background task could not complete because of insufficient Peanut Points: <task description>.” If the main agent itself hits insufficient balance, its turn fails with `RUN_INSUFFICIENT_POINTS` (-606).
- Split large workflows into multiple calls or pass batches via `args`. Put slow steps in plugin MCP tools and configure their timeouts appropriately.

### Concurrency and Cost

- Concurrent workflow subagents depend on sandbox size: 2 on small instances, 4 on large, up to 8 allowed by the platform. Additional agents queue.
- Check the balance before dispatching a batch of subagents (`get_point_balance` in “Official Tools”). If estimated cost exceeds `total_remain`, have the main agent confirm with the user first.
- Each subagent is an independent model session, with tokens charged normally to the project. Without restricting tools, one subagent’s prompt alone is about 6000 tokens. Aim for no more than 10 agents per workflow and state the scale in `description` and the main agent prompt.
- Parallel subagents share a prefix cache when agent type and tools are identical. Put common instructions in the agent definition and variable details in the `agent()` prompt.

## User-Attached Images

The platform delivers images users attach in chat (finished-video preview screenshots, annotated screenshots, uploaded images) to the model; no plugin handling needed:

- At turn start, the platform downloads this turn’s BFS images (`*.hdslb.com/bfs/…`) into the CLI temporary directory `$TMPDIR/attachments/<run_id>/` and prepends a reminder listing each image’s local path and original URL; the model views it with Read.
- At most 10 downloads per turn, no more than 5MB per image, png / jpg / gif / webp only. Other attachments (video, audio, non-BFS images, oversized/excess images) are listed only by original URL in the reminder, with the reason.
- Messages containing only images and no text are sent normally.
- The temporary directory is not persisted with the project; files disappear on reclamation. The reminder includes original URLs so the model can use curl to redownload to `$TMPDIR` and Read them later.
- Plugin servers cannot see that temporary directory: when giving an image to a plugin tool (e.g. as an asset), pass its original URL.
- For attachments from the user’s asset library the reminder also includes an integer `asset_id`, usable directly with the `asset_*` tools below.
- If the user previously chose a default music track and does not select music for a new project, the platform attaches that track on the first turn (`source: default_bgm`). The reminder labels it as default music, not a file sent this turn. Do not describe it to the user as “the track you uploaded.”

## User’s Assets and Cross-Project Data

The user's own assets (videos, images and audio uploaded to Peanut) live in the asset library (My Assets) and are shared across projects: the model calls the official `asset_*` tools, and plugin code uses SDK functions such as `assetList` and `assetGet`.

User data your plugin keeps across projects (such as styles the user saved or column settings) goes in the directory given by the environment variable `FLOW_USER_DIR`:

- Its scope is this user × your skill: all of this user's projects made with your skill share it, other skills cannot read or write it, and your skill cannot reach theirs. The directory already belongs to your skill alone, so a per-Flow-ID subdirectory is no longer needed; existing ones keep working.
- It is not the user's folder: users have no way to put files here. Their own files go through the asset library.
- It is not a memory directory, so Claude Code does not put its files into the prompt. The model's file tools and Bash can also read and write it, so keep out anything the model must not see. The model's Bash does not have this variable; when the model needs the path, the plugin tells it.
- The host assigns it, both online and in local `hs flow dev`. An empty value means this environment has none: do not guess a path from the uid; keep the data in the project.
- Multiple projects may write at the same time, so use locks or atomic updates.

When you publish several skills and they need to share this user's data (for example, images or videos saved by one skill that another skill also uses), write it in the directory given by the environment variable `FLOW_SHARED_USER_DIR`:

- Its scope is this user × you as the author: whichever of your published skills the user runs, it sees the same directory. Other authors' skills cannot read or write it, and yours cannot reach theirs. The author is the account that published the skill; skills one person publishes from different accounts do not count as the same author.
- Skills you test on pre share this directory with your live skills (pre and production share the user's storage), so data written by a pre-release version is read by the live version too. When you change a data format, keep it readable by old and new versions.
- Several skills may read and write at the same time, so concurrency matters even more than in `FLOW_USER_DIR`: write a temporary file and rename it, or take a lock, and do not overwrite an index file wholesale over what another skill just wrote.
- Use subdirectories by purpose (such as `library/`) instead of putting files straight into the root.
- As with `FLOW_USER_DIR`: it is not the user's folder, it does not go into the prompt, the model's file tools and Bash can also read and write it, and the model's Bash does not have the variable.
- An empty value means this environment has none (an old shared-NAS environment, or the platform could not resolve the author); fall back to `FLOW_USER_DIR` or the project. Local `hs flow dev` has no author, so every Flow run on your computer shares one directory (`~/.hs/users/<uid>/plugin-shared-data/local`).
- Keep data that does not need to be shared across skills in `FLOW_USER_DIR`. The platform does not move existing data out of `FLOW_USER_DIR`; if you want it here, your plugin moves it.

Asset library tools:

| Tool | Function |
|---|---|
| `asset_list` | Like `ls`, lists folders and assets under a directory, with type (video / image / audio) and analysis-status filters and pagination |
| `asset_get` | Looks up asset information by `asset_id`; `with_summary` includes an analysis summary |
| `asset_add` | Adds a file to the library; video and images automatically go for analysis and **cost user points**. A generated video’s playback URL is usable directly. `asset_id: null` means this generation did not create a library entry; if older services omit the field, library status is unknown. Check the library only when the user asks to save an asset; explain the charge and obtain agreement before calling. Use the ID on the ingestion receipt; do not infer it from the URL or automatically repeat generation or ingestion. Accepts only BFS images and video/audio URLs from asset-library storage |
| `asset_move` | Move to another folder |
| `asset_delete` | Delete, **irreversibly**; visuals using it in other projects will no longer play either |
| `asset_folder_create` / `asset_folder_delete` | Create folders only at the root (passing a subdirectory errors); delete only empty folders (nonempty errors) |

- Assets are identified by integer `asset_id`, obtained from `asset_list`, `asset_get`, or attachment reminders. Video/audio `url` values are signed and expire after a few hours; call `asset_list` or `asset_get` again after expiry. Image URLs do not expire.
- Search asset-library visuals by content using `material_search`: `recall_material_source` 1 searches personal assets only, 2 mixes personal and cloud assets. Results contain immediately usable `video_url`, `cover_url`, `duration_ms`, and `description`; `is_my_upload` identifies personal assets. For management such as deletion or moves, start by browsing `asset_list`; do not delete by following search results. `search_footage` searches only the cloud asset library.
- The platform does not intercept these calls for confirmation. Before spending points or deleting things, the model should explain and obtain consent. Plugin code calling directly is responsible for confirmation itself.
- The asset library is global user data. Track which assets the project uses in your plugin’s project data.

## UI Cards (MCP Apps)

A tool can display an interactive card in chat (MCP Apps specification). Each model call to the tool creates a new card. Cards can see the tool input and result, call tools on their own server, and send messages to the agent on the user’s behalf. Useful for showing a plan for confirmation or making selections and adjustments on the card. The default template’s `src/storyboard-card.ts` (storyboard planning card) is a complete example.

### Declaration

Follow MCP Apps: the tool’s `_meta.ui.resourceUri` points to the card page, a `ui://` resource with mimeType `text/html;profile=mcp-app`.

```ts
import { FlowProjectError, withFlowErrors } from 'huasheng-flow-sdk'

const CARD = 'ui://storyboard/card.html'
const MIME = 'text/html;profile=mcp-app'

// A model call displays the card: content for the model, structuredContent for the card
server.registerTool('show_plan', { description: '……', inputSchema: z.object({ title: z.string() }), _meta: { ui: { resourceUri: CARD } } }, async ({ title }) => ({
  content: [{ type: 'text', text: 'The plan is displayed; wait for user confirmation' }],
  structuredContent: { plan_id: 1, title },
}))

// Callable only by the card; invisible to the model
server.registerTool(
  'decide_plan',
  { description: '……', inputSchema: z.object({ plan_id: z.number().int(), decision: z.enum(['confirmed', 'revise']) }), _meta: { ui: { resourceUri: CARD, visibility: ['app'] } } },
  withFlowErrors(async ({ decision }) => {
    if (decided) throw new FlowProjectError(-1409, 'A decision has already been made on this plan version')
    return { content: [{ type: 'text' as const, text: decision }] }
  })
)

// Card page
server.registerResource('plan-card', CARD, { mimeType: MIME }, async () => ({ contents: [{ uri: CARD, mimeType: MIME, text: CARD_HTML }] }))
```

- **The model sees only `content`; the card sees `structuredContent`.** When the model calls a tool with `_meta.ui.resourceUri`, the platform strips `structuredContent` before delivery to the model (on failure it keeps only `code`, `message`, `retryable`, `detail`); the card receives the complete result. Therefore:
  - Write `content` for the model: explain the result and next step in a sentence or two, including IDs the model will need. For example: “Plan card displayed (8 acts, 62 shots, revision 3). Wait for the user to save on the card; end this turn here.” If `content` is empty the platform adds “The result has been shown to the user in the card” and records an issue.
  - Put only project data needed for the card’s initial render in `structuredContent`. Put project-independent scripts, fonts, and component catalogs in `ui://` resources or fetch them on demand via card-only tools (`visibility: ['app']`). Results are pushed to the frontend and written into conversation history each time a card appears; more than 100,000 characters triggers an issue record.
- Omitted `visibility` means `['model', 'app']`, callable by both model and card. `['app']` is card-only. Cards cannot call hook tools. Stock Claude Code ignores `visibility`.
- If the page uses external resources, declare domains in resource content `_meta.ui.csp` (see “Sandbox and Resources” below).
- The platform does not pre-read card pages. Each model call creates a card; the frontend reads the page when mounting the card. An unreadable or empty page displays “Preview failed to load.” Packaging does not check card pages; display a real card locally before publishing.
- Only model calls display cards. Calls to the same tool by the frontend, hooks, or cards do not.
- Keep the page as a string constant in server code; no separate static-file handling needed.

### What a Card Page Can Do

The card runs in an iframe and talks to the platform via JSON-RPC over postMessage. First send `ui/initialize` (returns host info: dark theme, `zh-CN`, time zone, container width, current and available display modes `inline` / `fullscreen` / `pip`; narrow screens exclude `pip`). After receiving the result, send `ui/notifications/initialized`, then:

| Direction | Method | Purpose |
| ---- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Receive | `ui/notifications/tool-input-partial` | Partial input while the model generates arguments; may arrive multiple times |
| Receive | `ui/notifications/tool-input` | Full input when tool execution starts |
| Receive | `ui/notifications/tool-result` | Tool result (`structuredContent`, `isError`) |
| Receive | `ui/notifications/tool-cancelled` | Tool call canceled |
| Send | `tools/call` | Call a card-callable tool on the plugin server with `caller` set to `view`; the platform uses the server timeout and renews on server progress, up to 10 minutes. The card has its own timer too; see below |
| Send | `resources/read` | Read a resource on the owning server |
| Send | `ui/message` | Send the agent a message on the user’s behalf (text only), equivalent to sending from the input box |
| Send | `ui/update-model-context` | Update model context, delivered with the user’s next message as `<app-context>` and cleared after use; only text blocks and `structuredContent`. Up to 8K characters per card (truncated beyond that), latest 10 cards at most; over 32K characters total causes the user message to fail to send. Unsent context is lost on refresh or card unmount |
| Send | `ui/open-link` | Open an http(s) link in a new tab |
| Send | `ui/notifications/size-changed` | Report content height for card display; default height if not reported |
| Send | `notifications/message` | Logs to browser console; error and higher are reported to monitoring |
| Send | `ui/notifications/request-teardown` | Request card closure |
| Send | `ui/request-display-mode` | Switch inline / fullscreen / floating (`pip`: bottom-right window stays visible as chat scrolls, only one at a time). If the card declares modes in `appCapabilities.availableDisplayModes`, switching is limited to those modes |
| Send | `ui/download-file` | Download files: up to 5 items per call, 10MB total embedded content; only http(s) links allowed |

The card’s own timeout when calling tools: without `options`, `@modelcontextprotocol/ext-apps`’s `app.callServerTool(params, options)` uses the MCP SDK default of 60 seconds and cancels the call then, regardless of the platform limit. Explicitly set options for tools taking over 60 seconds, for example:

```js
await app.callServerTool(
  { name: 'render', arguments: { id } },
  { timeout: 600_000, resetTimeoutOnProgress: true, onprogress: (p) => show(p) }
)
```

`onprogress` receives server progress; `resetTimeoutOnProgress` resets the timer on progress. The platform caps card calls at 10 minutes; a longer `timeout` still hits the platform deadline.

Cards can also provide tools to the model. Declare `tools` in `appCapabilities` during `ui/initialize` and respond to the platform’s `tools/list` and `tools/call`. The model sees descriptions prefixed with “[UI tool from the View of plugin server ‘…’]”. At most 16 tools per card; return results within 4 minutes 40 seconds. Tool names allow letters, digits, `_`, and `-`, maximum length 64; descriptions up to 1024 characters, inputSchema up to 8K characters. Noncompliance causes user messages to be rejected. The model is offered these tools only while the card is mounted on the user’s page.

You can implement these messages by hand as in the default template, or use the official MCP Apps SDK (`@modelcontextprotocol/ext-apps`), but scripts must be inlined in the page.

### Sandbox and Resources

- The iframe grants only `allow-scripts`; the page has no same-origin identity and cannot use cookies, localStorage, or request the backend directly. Fetch data via `tools/call` on the owning server.
- Inline `<script>` and `<style>` are allowed. CSP blocks external scripts, styles, images, video, fonts, and network requests by default. If needed, declare domains in resource content `_meta.ui.csp` (`resourceDomains`, `connectDomains`, etc.), as origins with schemes, e.g. `https://i0.hdslb.com` or `https://*.hdslb.com` (schemeless or `wss://` entries are dropped). The platform intersects these with its own configured allowlist (default Peanut media domains: `https://*.hdslb.com`, `https://*.bilivideo.com`). No declaration needed for `data:` images, audio/video, or fonts.
- `_meta.ui.permissions` allows only `clipboardWrite` and `geolocation`.

### Design Guidelines

- **Project data is authoritative:** refreshing or reloading history remounts cards, losing their local variables. Persist user decisions in project data and reread them after mounting.
- **Do not call tools immediately on mount:** calls go through a sandbox instance. Opening old projects mounts every historical card; querying on mount would wake all reclaimed instances. Wait for hover, focus, or click.
- **Cards can become stale:** a new call produces a new card, but old ones remain in history. Use an ID in `structuredContent` to identify each card’s data. Lock stale cards against interaction and validate in card-callable tools too.
- **Offer an equivalent chat path:** users may reply in chat instead of clicking the card. Give the model an equivalent tool (e.g. `confirm_plan`) and explain both paths in its agent prompt.
- **End the turn after displaying the card:** for cards awaiting user action, instruct the agent to “end the turn after showing the card and wait for the user to interact with it.” Otherwise the model will keep going.

# Part II: File Reference

## Directory Structure

```
<plugin>/
├── huasheng-flow.json           # Manifest (platform fields prefixed hs-); required by hs packaging, optional for web uploads (see “Defaults for uploaded packages”)
├── .claude-plugin/plugin.json   # Transitional: legacy format manifest (Runtime fallback)
├── .mcp.json                    # Optional: MCP server declarations
├── settings.json                # Optional: select main agent (the main agent's model goes in its frontmatter)
├── agents/<name>.md             # Optional: agent definition
├── skills/<name>/SKILL.md       # Optional: skill
├── commands/<name>.md           # Optional: slash command
├── output-styles/<name>.md      # Optional: output style
├── workflows/<name>.js          # Optional: workflow script (see “Subagents and Workflows”)
├── hooks/hooks.json             # Optional: hooks
├── dist/                        # Optional: build output (generated by build in flow.pack.json; see .mcp.json)
├── flow.runtime.json            # Required: Runtime/SDK version pins recorded by hs
├── flow.pack.json               # Optional: author’s build command and package file selection
├── .flowpackignore              # Legacy: package exclusion list (legacy fallback for flow.pack.json)
└── ...                          # Other files: source, scripts, references, bundled dependencies, etc.; all included by default
```

## Huasheng Platform Extensions

Plugins are Claude Code plugins; use Claude Code file formats. Huasheng adds settings in two places:

- **Manifest `huasheng-flow.json`**: platform fields start with `hs-` and sit alongside Claude Code standard fields.
- **Main agent file frontmatter**: the main agent's model goes in `model`, reasoning depth in `effort` (both official Claude Code fields).

Claude Code ignores `hs-` fields at load time, so the same plugin works in stock Claude Code, just without these settings. Future platform fields will also use the `hs-` prefix.

| Field | Location | Value | Purpose |
| --- | --- | --- | --- |
| `hs-thinking` | `huasheng-flow.json` | `{"type": "disabled"}` / `{"type": "enabled", "budget_tokens": 8000}` / `{"type": "adaptive"}` | Thinking mode switch; see "Model and Reasoning Settings" |
| `hs-max-output-tokens` | `huasheng-flow.json` | Positive integer | Maximum output tokens per reply |
| `hs-small-fast-model` | `huasheng-flow.json` | Model tier | Model for small background tasks (web summaries, title generation, etc.); defaults to main model |
| `model` | Main agent frontmatter | Model tier: `hs-standard` / `hs-pro` / `hs-max` | Main agent's model, `hs-standard` when omitted; see "Model and Reasoning Settings" |
| `effort` | Main agent frontmatter | `low` / `medium` / `high` / `xhigh` / `max` | Reasoning depth (when reasoning enabled); defaults if omitted |

- **Subagent models**: written in each agent file's `model` frontmatter (official Claude Code field). Omit or write `inherit` to match the main agent; write `opus` / `sonnet` / `haiku` per the table below; write a model tier (e.g. `hs-max`) to use that tier.
- **Workflow subagent models**: always use the main agent's model; the script's `model` has no effect.
- **Unknown `hs-` fields cause errors**: `huasheng-flow.json` fields starting with `hs-` other than those above (e.g. `hs-temperature`) cause errors in `hs flow pack`, marketplace review, and platform loading, not silent ignoring. Agent frontmatter currently has no platform fields; `hs-` prefix fields there also cause errors.
- **Do not write `peanut`**: a `peanut` field in `huasheng-flow.json` causes an error. That field is for the legacy format `.claude-plugin/plugin.json` only (see "Legacy Compatibility" at the end).
- **Removed fields:** SDK 0.6.11 ~ 0.6.17 agent frontmatter `hs-thinking-effort` and `peanut: { thinking }` no longer take effect (subagents revert to standard Claude Code behavior). They still load with a packaging warning. Use the official `effort` field for reasoning depth. To disable reasoning for a single-question judgment, use `thinking_effort: 'none'` in `llm()`.

---

## huasheng-flow.json

```json
{
  "name": "my-flow",
  "displayName": "One-Click Video",
  "version": "1.0.0",
  "description": "One-click video creation plugin",
  "author": { "name": "Peanut Team", "email": "dev@example.com" },
  "keywords": ["video creation", "storyboard"],
  "userConfig": {
    "style": {
      "type": "string",
      "title": "Default style",
      "description": "Default style for the finished video",
      "default": "Fresh",
      "options": ["Fresh", "Business", "Retro"]
    },
    "search_token": {
      "type": "string",
      "title": "Asset search token",
      "description": "Credentials for the third-party asset library",
      "sensitive": true
    }
  },
  "hs-thinking": { "type": "adaptive" },
  "hs-max-output-tokens": 32768,
  "hs-small-fast-model": "hs-standard"
}
```

Main agent file frontmatter (the agent selected in `settings.json`):

```markdown
---
name: director
description: Orchestrating agent that breaks down tasks and dispatches them to subagents
model: hs-standard
effort: medium
---

# Director

I am responsible for…
```

Apart from the platform extension fields (prefixed `hs-`), these are all official Claude Code standard fields. In the new format platform fields start with `hs-`, and the main agent's model and reasoning depth go in the main agent file's frontmatter. Claude Code ignores `hs-` fields when loading plugins (`claude plugin validate` only warns), so the same plugin can be used directly in Claude Code.

**The Runtime reads `huasheng-flow.json` first and falls back to `.claude-plugin/plugin.json` when it is absent.** If both manifests exist during the transition, the Runtime uses only the new one; the old one remains for older Runtimes that do not recognize the new format. Packaging includes both manifests (see “Packaging Configuration”).

**Defaults for uploaded packages**: packages uploaded from the web page or the operations console do not go through `hs flow pack`. The platform loads them with these defaults, and machine review accepts them:

- `name` missing or invalid (for example Chinese): the plugin id is `skill-<skill ID>`. The plugin id names the run directory, the MCP tool prefix and the secret environment prefix; authors and users never see it
- No manifest: if the package root (or its only subdirectory) has `SKILL.md`, or a `skills/`, `agents/` or `commands/` directory, it loads as a `huasheng-flow.json` with only `name`; machine review rejects packages with none of these
- `SKILL.md` directly at the package root (no `skills/` directory and no `skills` in the manifest): the whole root is one skill, and the platform copies it into `skills/<plugin id>/` for Claude Code
- Main model omitted: `hs-standard`; no main agent: Claude Code's default system prompt
- File names that are not UTF-8 are decoded as GB18030 (the built-in compression on Chinese Windows writes names in the local encoding); a UTF-8 BOM at the start of a JSON config file is ignored
- If the package root has no manifest or skill content but exactly one top-level directory does, that directory is the package root, and other files beside it (preview images, another copy of the zip, and so on) are not loaded; machine review rejects packages with more than one such directory

`hs flow pack` still requires a manifest and a valid `name`: it names the package.

| Field | Required | Description |
| -------------------------------- | ---- | -------------------------------------------------------------------------- |
| `name` | Yes | Plugin name. Lowercase letters, digits, and hyphens only; start with a letter or digit; maximum 64 characters. For uploaded packages without a valid name the platform uses `skill-<skill ID>` |
| `displayName` | No | UI display name; may include spaces and Chinese characters |
| `version` | No | Version number |
| `description` | No | One-sentence plugin description |
| `author` | No | Author: `name` required, `email` and `url` optional |
| `keywords` | No | Search tags |
| `userConfig` | No | Plugin configuration items; each key is one item, see below |
| `userConfig.<key>.type` | Yes | Value type: `string` / `number` / `boolean` / `directory` / `file` |
| `userConfig.<key>.title` | Yes | Configuration item name |
| `userConfig.<key>.description` | Yes | Configuration item description |
| `userConfig.<key>.default` | No | Default value |
| `userConfig.<key>.required` | No | Whether a value is required |
| `userConfig.<key>.options` | No | Value must be one of these choices (`string` only) |
| `userConfig.<key>.sensitive` | No | Whether the value is a secret, such as a token |
| `workflows` | No | Workflow script location: path or array of paths inside the plugin (files or directories). Replaces default `workflows/` directory if set; paths cannot point outside the plugin |
| `hs-thinking` | No | Thinking mode; see “Model and Reasoning Settings” |
| `hs-max-output-tokens` | No | Maximum output tokens per reply |
| `hs-small-fast-model` | No | Model for small background tasks; defaults to the main model |

Each `userConfig` item permits only the fields in the table. One unknown field prevents Claude Code from loading the plugin. Keys allow only letters, digits, and underscores and cannot start with a digit.

`dependencies` is unsupported: one instance loads one plugin; a nonempty value prevents loading.

> The platform currently takes only `default`: users cannot yet enter values. A `required` item without a `default` prevents plugin loading.

**What userConfig is:** parameters the plugin author leaves for the person installing the plugin. Plugin code and prompts read these instead of hard-coding values. Typical uses include default styles, third-party service URLs, and third-party service tokens.

- Read via `${user_config.<key>}` in prompts and configuration files. In plugin servers and scripts read environment variable `CLAUDE_PLUGIN_OPTION_<KEY>` (uppercase KEY).
- Read `sensitive` values (e.g. tokens) only from environment variables in servers/scripts. Do not put them in agent, skill, or command bodies, or they will appear in prompts sent to the model.

### Model and Reasoning Settings

**Pick a model tier, not a specific model.** The platform offers three tiers. Which model backs each tier is set by the platform and changes as models improve; your Flow does not need to change:

| Tier          | Use                                                                         |
| ------------- | --------------------------------------------------------------------------- |
| `hs-standard` | Default. Enough for most Flows; the templates use it                        |
| `hs-pro`      | Stronger than standard, for steps that need more reasoning                  |
| `hs-max`      | Strongest and most expensive; only for the hardest steps (e.g. a key subagent) |

Higher tiers cost more Peanut Points. Build with `hs-standard` first, then upgrade only the step that falls short; that costs less than running the whole Flow on a higher tier.

A session uses several model roles. The new format puts them in two places: the main agent's model and reasoning depth go in the main agent file's frontmatter (the file named by `agent` in `settings.json`); everything else goes in `hs-` fields of `huasheng-flow.json`.

**Main agent file frontmatter** (`model` defaults to `hs-standard`):

```markdown
---
name: director
description: Orchestrating agent that breaks down tasks and dispatches them to subagents
model: hs-standard
effort: medium
---

# Director

I am responsible for…
```

| Field | Required | Description |
| -------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `model` | No | Main agent model tier: `hs-standard` / `hs-pro` / `hs-max`, `hs-standard` when omitted. `inherit` / `opus` / `sonnet` / `haiku` are not allowed: the main agent has nothing to follow |
| `effort` | No | Reasoning depth: `low` / `medium` / `high` / `xhigh` / `max`. No effect while reasoning is disabled |

**Platform fields in `huasheng-flow.json`**:

| Field | Required | Description |
| ---------------------- | ---- | ----------------------------------------------------------------------------------------------------------------------- |
| `hs-thinking` | No | Thinking mode: `{"type": "disabled"}` (default) / `{"type": "enabled", "budget_tokens": 8000}` / `{"type": "adaptive"}` |
| `hs-max-output-tokens` | No | Maximum output tokens per reply; positive integer |
| `hs-small-fast-model` | No | Model tier for small background tasks (web summaries, title generation, etc.); defaults to the main model |

**Subagent models**: set in each agent file’s `model` frontmatter (official Claude Code field):

| `model` value | Model used |
| ------------------------------------- | -------------------------------------------- |
| Omitted, `inherit` | Main agent’s model |
| `haiku` | `hs-small-fast-model` (main model if unset) |
| `opus` / `sonnet` | Main agent’s model |
| Model tier (e.g. `hs-max`) | That tier |

- A subagent file’s `model` applies only to subagents dispatched with the Agent tool. Workflow `agent()` subagents always use the main agent’s model; `model` in the script has no effect (see “Subagents”).
- Use only the three tiers above. Other model names may fail to run and will be rejected later.
- Review checks only that `model` is nonempty and not a Claude Code alias such as `inherit` / `opus`, not gateway support. At session startup the platform fetches the supported model list once (`GET /v1/models`). `hs-small-fast-model` and subagent-file `model` values absent from the list are replaced with the main model, each logging a `model_fallback` warning (visible in `hs flow dev` Trace). If the main agent’s `model` itself is unsupported it remains unchanged and the turn fails with `RUN_MODEL_ERROR` (-601, not retryable), saying “The model configured by this plugin is currently unavailable. Please contact the plugin author to check the model configuration.” If the list cannot be fetched, the original configuration is used. If a subagent dispatched via the Agent tool cannot start, the platform tells the main agent it is a plugin model configuration issue, not to retry, and to explain it to the user. For workflow subagents, see `model_unavailable` under “Platform Limits.”
- Do not specify `base_url`, API keys, or other connection details; the platform makes all model calls.
- Context window, automatic compaction threshold, fallback model, and model-specific request parameters exist only in the transitional legacy format (see “Legacy Compatibility: Old Format” at the end); the new format does not provide them.


## Packaging Configuration (Optional)

`flow.pack.json` in the project root defines the author’s packaging policy. Runtime never reads it (local dev and cloud alike); hs uses it to build and select ZIP contents. Only `build`, `files`, and `exclude` are recognized; misspelled fields cause an immediate error.

```json
{
  "build": { "command": "bun", "args": ["run", "build"], "timeoutSec": 600 },
  "files": [
    "huasheng-flow.json",
    ".mcp.json",
    "settings.json",
    "hooks/**",
    "agents/**",
    "skills/**"
  ],
  "exclude": ["**/*.map"]
}
```

- `build`: `hs flow dev` runs this before copying the snapshot; `hs flow pack`/`publish` run it before creating the ZIP. The command runs in the plugin root in Runtime’s Linux container; failure or timeout aborts the operation.
- `files`: if specified, only matching paths enter the ZIP; unlisted `src/`, `scripts/`, `tests/` are excluded. A matching directory includes all files beneath it. Plugins with workflows must include `workflows/**`; omission fails packaging.
- `exclude`: excludes after `files`. Manifests present in the plugin root (`huasheng-flow.json`, `.claude-plugin/plugin.json`) and `.mcp.json` are always kept; during the transition both manifests are packaged.
- `files` and `exclude` both use `.gitignore` syntax: `*`, `?`, `**`; `!` negates, trailing `/` matches directories only, patterns containing `/` are relative to the plugin root, and patterns without `/` match at any depth.
- `hs flow upgrade` migrates old projects (a `build` in `package.json` or a `.flowpackignore`, but no `flow.pack.json`) to equivalent `flow.pack.json` files.
- Without `flow.pack.json`, continue using root `.flowpackignore`; without either, include the whole directory. When `files` exists, `.flowpackignore` is ignored.
- Neither `flow.pack.json` nor `flow.runtime.json` goes in the ZIP; neither does local `.flow/` state.

## .mcp.json

```json
{
  "mcpServers": {
    "flow": {
      "command": "bun",
      "args": ["${CLAUDE_PLUGIN_ROOT}/dist/flow.js"],
      "env": { "FOO": "bar", "SEARCH_TOKEN": "${SEARCH_TOKEN}" }
    },
    "search": {
      "type": "http",
      "url": "https://example.com/mcp",
      "headers": { "Authorization": "Bearer xxx" }
    }
  }
}
```

Each key under `mcpServers` names a server. There are two kinds:

**Local server** (`flow` in the example above)

| Field | Required | Description |
| ----------- | ---- | ---------------------- |
| `command` | Yes | Startup command |
| `args` | No | Startup arguments |
| `env` | No | Environment variables passed to the server |
| `cwd` | No | Working directory; defaults to the plugin directory |
| `timeout` | No | Hard limit for each tool call on this server, in milliseconds, like Claude Code’s `timeout`. Maximum 125 minutes (7500000); reporting progress does not extend it. If omitted, calls have a 5-minute idle timeout (reset on progress) and an overall limit of 125 minutes |

Server names may contain only letters, digits, `_` and `-`, up to 64 characters. Both local and remote servers accept only the fields in their respective tables; extra fields prevent the plugin from loading. For `PATH`, `HOME`, `TMPDIR`, `LANG` and built-in `CLAUDE_*` variables in `env`, platform values take precedence.

Local servers run in the same session shell as the model’s CLI and Bash. They see only the read-only plugin directory, the project workspace (which contains the plugin data directory), this skill's memory and user data directory (which contains `FLOW_USER_DIR`), the user data directory shared by the same author's skills (`FLOW_SHARED_USER_DIR`) and the CLI’s session directory, not other projects', other skills' or other authors' data; `/tmp` and HOME are empty directories private to the session. **The runtime contract is simply `command`/`args` in `.mcp.json`: the platform executes them as given, assumes no language, does not build, and does not require `dist`.** The hosted sandbox has no node_modules, so the template uses the build in `flow.pack.json` to bundle `src/<name>.ts` and its dependencies as `dist/<name>.js`. This is a template choice, not a runtime restriction. Dependencies must either be provided by the Runtime image (only bun and bash are guaranteed) or shipped in the package (retain the dependency directory in `.flowpackignore`, or build a self-contained artifact and point `.mcp.json` to it). Native modules must run on hosted Linux x64.

Only bun and bash are guaranteed interpreters; a Flow’s own servers, hooks and scripts should rely only on those two. Neither python3 nor node is guaranteed. Local and hosted Runtime images currently include Debian 12’s python3 (3.11), pip, venv and Node.js 26 (with npm); pip defaults to the Aliyun mirror and npm to npmmirror, but an image upgrade can replace or remove them. System Python is protected by PEP 668; direct `pip install` fails with `externally-managed-environment`. If a user needs third-party Python packages, create a venv in the project workspace (`python3 -m venv .venv && .venv/bin/pip install <package>`), then use `.venv/bin/python`. Likewise install npm packages in the project workspace (`npm install <package>`); `npm install -g` is not allowed in the sandbox. The workspace persists with the project, so the venv and `node_modules` survive sandbox replacement. Recreate the venv if the image’s python3 version changes. Write temporary files to `$TMPDIR`, not a hard-coded `/tmp`. In local hs development the Runtime runs in a Linux container with the same isolation as production; accessing paths outside it fails.

**Remote server** (`search` in the example above)

| Field | Required | Description |
| ----------- | ---- | ------------------- |
| `type` | Yes | `http` (Streamable HTTP; MCP `2026-07-28` has no HTTP+SSE transport) |
| `url` | Yes | Service URL |
| `headers` | No | Request headers, e.g. for authentication |
| `timeout` | No | Same as for a local server |

In `.mcp.json`, a non-built-in `${NAME}` (e.g. `${SEARCH_TOKEN}` above) is a plugin secret injected by the platform and hidden from the model. `${NAME:-default}` is also supported.

The platform injects `HUASHENG_MCP_URL` and `HUASHENG_MCP_TOKEN` into every local server and command hook; these override any same-named `env` entries. To call official tools in ordinary Claude Code too, include `"HUASHENG_MCP_URL": "${HUASHENG_MCP_URL}"` and `"HUASHENG_MCP_TOKEN": "${HUASHENG_MCP_TOKEN}"` in `env`. Claude Code expands them from its launching shell; on the platform they expand to the injected values.

---

## settings.json

```json
{
  "agent": "director"
}
```

| Field | Required | Description |
| --------- | ---- | ----------------------------------------------------------------- |
| `agent` | No | Main agent: the filename under `agents/` without `.md`. The file must exist |

- **Without `agent`**: there is no main agent. Claude Code's default system prompt is used, and the main model is `hs-standard`.
- When set, this agent’s body **completely replaces** Claude Code’s default system prompt, just as when loading the plugin in local Claude Code. Put the main agent’s persona, rules and runtime environment instructions in the body. The platform appends nothing.
- The replaced default prompt includes guidance on tool use, code changes and more. If you need that behavior, write the instructions in the body yourself.
- Cross-session memory uses Claude Code’s built-in mechanism; the body needs no instructions for reading or writing it. If the main agent does not set `memory`, the platform sets `memory: user`: all of a user’s projects made with this skill share one memory, and other skills cannot read it. `project` (this project only) and `local` are used as written.
- If `agent` is omitted (or there is no settings.json), the main agent uses Claude Code’s default system prompt.
- Only `agent` is recognized. Other fields do not cause errors, but have no effect.

---

## agents/\<name\>.md

```markdown
---
name: director
description: Video director responsible for talking to the user, planning and producing shots, and updating the finished video preview
tools: list_clips, delete_clip
model: hs-standard
effort: medium
---

You are a video director. … (Write the agent’s persona and rules of behavior here.)
```

The example above is a main agent (the `agent` in `settings.json`): `model` takes a model tier and defaults to `hs-standard`. Subagents omit `model` to match the main agent.

| Field | Required | Description |
| --------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `name` | Yes | Agent name |
| `description` | Yes | What the agent does. The main agent uses this to decide whether to delegate to it |
| `tools` | No | Comma-separated list of allowed tools. Omit to allow all available tools. Narrow the list for steps run repeatedly |
| `model` | No | Model tier: `hs-standard` / `hs-pro` / `hs-max`. The main agent defaults to `hs-standard`; subagents omit it or write `inherit` to match the main agent, or use `opus` / `sonnet` / `haiku` (see “Model and Reasoning Settings”) |
| `maxTurns` | No | Maximum number of model requests; when reached, the agent stops and returns a result marked incomplete. Use it to bound unproductive loops, not to cut off a normal sequence of steps |
| `effort` | No | Reasoning depth when reasoning is enabled: `low` / `medium` / `high` / `xhigh` / `max`. Overrides the main agent’s `effort`; a per-call setting in workflow `agent()` overrides it in turn |
| Body | Yes | Agent persona and rules |

No `.md` file in the plugin may declare `hooks` or `mcpServers` in its frontmatter; doing so prevents loading. Declare hooks in `hooks/hooks.json` and MCP servers in `.mcp.json`.

The table lists official Claude Code fields. The platform adds no agent fields of its own (the `hs-` prefix is reserved for the platform; see “Huasheng Platform Extensions”).

---

## skills/\<name\>/SKILL.md

```markdown
---
name: storyboard
description: Use to plan a storyboard with three parts — opening, main section and closing
---

# Storyboard planning

1. Establish the theme in the opening shot, in 3 seconds or less.
2. …
```

| Field | Required | Description |
| --------------- | ---- | -------------------------------------------- |
| `name` | Yes | Skill name; must match the directory name |
| `description` | Yes | When to use this skill. The model uses it to decide whether to load the skill |
| Body | Yes | Specific knowledge or steps the model follows once the skill loads |

A skill directory can contain attachments (type definitions, templates, references, scripts, etc.). Reference them in the body as `${CLAUDE_PLUGIN_ROOT}/skills/<name>/<file>`; the platform substitutes the actual path at load time. The plugin directory is read-only to the model: Read can read files, Bash can read and execute them (e.g. `bash ${CLAUDE_PLUGIN_ROOT}/skills/<name>/scripts/check.sh`), but neither can write there. Write script outputs to the workspace. Scripts too must rely only on bun and bash and ship their own dependencies (see “Local server”). In Bash the model can also use `$CLAUDE_PLUGIN_ROOT` and `$CLAUDE_PROJECT_DIR` directly; they resolve to the same paths as in the body.

---

## commands/\<name\>.md

```markdown
---
description: Produce a finished video for the current project
argument-hint: [topic]
---

Produce a finished video for the current project on the topic: $ARGUMENTS. Follow the progressive-preview skill to produce each shot and update the preview as you go.
```

| Field | Required | Description |
| ----------------- | ---- | ------------------------------------------------------------------------------------- |
| `description` | No | Command description shown in the command list |
| `argument-hint` | No | Argument hint |
| Body | Yes | Text sent to the model when the user enters `/<plugin-name>:<name>`. `$ARGUMENTS` is replaced with the arguments supplied by the user |

---

## output-styles/\<name\>.md

```markdown
---
name: concise
description: State only the conclusion
---

Reply in no more than three sentences. State only the conclusion.
```

| Field | Required | Description |
| --------------- | ---- | -------------- |
| `name` | Yes | Style name |
| `description` | No | Style description |
| Body | Yes | Requirements for the response style |

---

## hooks/hooks.json

```json
{
  "hooks": {
    "UserPromptSubmit": [
      {
        "hooks": [
          {
            "type": "mcp_tool",
            "server": "flow",
            "tool": "inject_context",
            "input": { "prompt": "${prompt}" }
          }
        ]
      }
    ],
    "PreToolUse": [
      {
        "matcher": "mcp__plugin_my-flow_flow__delete_clip",
        "hooks": [
          {
            "type": "command",
            "command": "${CLAUDE_PLUGIN_ROOT}/scripts/guard.sh",
            "timeout": 10
          }
        ]
      }
    ]
  }
}
```

The structure has three layers: `hooks` → **event name** → a set of **matcher + handler** entries.

| Field | Required | Description |
| ------------------- | ----------------- | --------------------------------------------------------------------------------------------------------- |
| Event name | Yes | When to trigger; see common events below |
| `matcher` | No | Trigger only on matching tools. Use the full name seen by the model (for a plugin tool, `mcp__plugin_<plugin-name>_<server>__<tool>`). Separate multiple names with `\|`, or use a regular expression. Omit to trigger every time |
| `hooks[].type` | Yes | `mcp_tool`: call a plugin server tool; `command`: run a script from the plugin |
| `hooks[].server` | Required for `mcp_tool` | Server to call; must be a server in this plugin’s `.mcp.json` |
| `hooks[].tool` | Required for `mcp_tool` | Tool to call |
| `hooks[].input` | No | Arguments passed to the tool. References such as `${prompt}` and `${tool_input.file_path}` are replaced with the corresponding event field value, or empty if unavailable |
| `hooks[].command` | Required for `command` | Script to run |
| `hooks[].timeout` | No | Timeout in seconds, default 60. The hook fails at the deadline (it blocks the conversation turn; progress does not extend it). Maximum 7500 seconds for `mcp_tool`. For slow hook tools, set it according to the actual time needed rather than relying on the default |

- Only `command` and `mcp_tool` are supported types. `prompt` / `agent` / `http` prevent the plugin from loading.
- A `command` reads the event from stdin. Text returned by an `mcp_tool` tool is equivalent to script stdout.
- If `command` invokes a plugin script directly (e.g. `${CLAUDE_PLUGIN_ROOT}/scripts/guard.sh`), the script must be executable: `chmod +x` and record the executable bit in the repository with `git update-index --chmod=+x`. Packaging fails if the bit is missing. Invoking it via an interpreter, e.g. `sh ${CLAUDE_PLUGIN_ROOT}/scripts/guard.sh`, does not require it.
- Return rules: for script exit 0, read stdout. Parse JSON as Claude Code hook output; plain text is added to the model’s context only for `UserPromptSubmit` / `SessionStart`. Exit 2 blocks, with the reason in stderr, only for `PreToolUse` / `PostToolUse` / `UserPromptSubmit` / `Stop` / `SubagentStop`. An `mcp_tool` has no exit code: return JSON (e.g. `{"decision": "block"}`) to block. Asynchronous output is unsupported (`async: true` counts as no output). Script errors, timeouts and tool errors are recorded as failures but do not block.
- Hooks cannot grant permission, rewrite tool arguments or change permission rules. Such return values are ignored.

Common events:

| Event name | Trigger |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `UserPromptSubmit` | When the user sends a message |
| `PreToolUse` | Before the model calls a tool; can block the call |
| `PostToolUse` | After a tool call completes |
| `Stop` | When the model finishes answering a turn |
| `SessionStart` | Before the first user message of a session (including after resume or context compaction). The matcher matches the source: `startup` / `resume` / `compact` |

---

## Legacy Compatibility: Old Format

The Runtime reads `huasheng-flow.json` first and falls back to `.claude-plugin/plugin.json` when it is absent. The old format `.claude-plugin/plugin.json` + `peanut` is still usable; migration to the new format is recommended.

**Old format example** (`.claude-plugin/plugin.json`):

```json
{
  "name": "my-flow",
  "displayName": "One-Click Video",
  "version": "1.0.0",
  "description": "One-click video plugin",
  "peanut": {
    "model": {
      "name": "hs-standard",
      "small_fast_model": "hs-standard",
      "subagent_model": "hs-standard",
      "workflow_subagent_model": "hs-standard",
      "thinking": { "type": "disabled" },
      "effort": "medium",
      "max_output_tokens": 32768,
      "fallback_model": "hs-pro",
      "context_window": 200000,
      "auto_compact_window": 180000
    }
  }
}
```

### Migration Reference

| Old format field | New format location | Notes |
| ------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------- |
| `peanut.model.name` | Main agent frontmatter `model` | Required; use a model tier |
| `peanut.model.effort` | Main agent frontmatter `effort` | Optional |
| `peanut.model.thinking` | `hs-thinking` | Write in `huasheng-flow.json` |
| `peanut.model.max_output_tokens` | `hs-max-output-tokens` | Write in `huasheng-flow.json` |
| `peanut.model.small_fast_model` | `hs-small-fast-model` | Write in `huasheng-flow.json` |
| `peanut.model.subagent_model` | (Each subagent frontmatter `model`) | New format defaults to the main model if unset; subagent files write their own `model` to override |
| `peanut.model.workflow_subagent_model` | (None) | New format always uses the main model |
| `peanut.model.fallback_model` | (None) | New format does not provide |
| `peanut.model.context_window` | (None) | New format does not provide |
| `peanut.model.auto_compact_window` | (None) | New format does not provide |
| `peanut.model.extra_body` | (None) | New format does not provide |

**The old format does not write the main agent's `model`**: the old format kept all model configuration in `peanut.model`; the main agent file did not need `model`. The new format requires `model` in the main agent frontmatter.

**Packaging**: if both manifests exist during the transition, `hs flow pack` includes both in the ZIP. The Runtime reads the new manifest first; older Runtimes read the old one.

---

## Available variables

These variables can be used in `.mcp.json`, in the `command` of a command hook, and in agent / skill / command / output-style bodies. No substitution occurs in `huasheng-flow.json` or `settings.json`; `mcp_tool` `input` recognizes only event fields (e.g. `${prompt}`).

| Variable | Meaning |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `${CLAUDE_PLUGIN_ROOT}` | Plugin directory. Paths expanded in bodies are for the model only; do not pass them as arguments to plugin servers. A server should read its own `CLAUDE_PLUGIN_ROOT` environment variable |
| `${CLAUDE_PLUGIN_DATA}` | Plugin data directory: `<project workspace>/.plugin-data/<plugin>`, one per project, persisted with it. Because it is in the workspace, the agent can also read and write it. Do not store anything the agent must not see. The platform supplies this only to servers and hooks; do not use it in agent / skill / command bodies. To refer to data files there, use workspace-relative paths |
| `${CLAUDE_PROJECT_DIR}` | Workspace for the current project (working directory for the agent and command hooks), persisted with the project |
| `${user_config.<key>}` | Value of userConfig in `huasheng-flow.json` (the platform currently uses only `default`; see above) |
| `${<NAME>}` | Plugin secret (only in `.mcp.json`) |
