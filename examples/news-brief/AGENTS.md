# news-brief (资讯快报) example

This directory is a Huasheng Flow (花生工作流) example: it turns the day's news into a
60–90 second 9:16 narrated video. `README.md` / `README.en.md` explain the design and the file
map; read them first. `agents/director.md` is the runtime agent's script; `src/` holds the MCP
servers it calls.

Rules for a coding assistant working here:

- Keep the coding assistant (you) separate from the Flow's runtime agent (`agents/director.md`).
  Change the runtime agent's behavior by editing `agents/` and `skills/`, not by adding
  instructions here.
- When you change a tool's name, inputs or rules in `src/`, update `agents/director.md` in the
  same change: the runtime agent only knows the tools through that file and the tool descriptions.
- When you change `doc.json` fields, keep both writers working: tools write through `update()` in
  `src/project.ts`, and the runtime agent may edit the file directly and then call
  `notify_flow_project_updated`. Pass unknown fields through; never reset a malformed file.
- Keep snapshot node names traceable to the data (`clip-<id>`, `media-<id>`, `voice-<id>`): a
  rejected snapshot names the node, and the runtime agent uses it to find the clip to redo.
- Do not change `flow.runtime.json` or the `huasheng-flow-sdk` version in `package.json` unless
  asked. Do not silently upgrade the SDK or Runtime.
- Checks: `bun run typecheck` and `bun test`. They do not replace a run in `hs flow dev`; report
  browser and export checks separately.

## Platform notes

Write MCP servers with the official `@modelcontextprotocol/server` 2.x and start them with
`serveStdio(() => createServer())`; the platform only speaks MCP 2026-07-28, so the 1.x
`@modelcontextprotocol/sdk` server cannot connect. `huasheng-flow-sdk` only adds platform
functions (official gateway tools, `notifyFlowProjectUpdated`, callable from any process) and
`serveFlowProject` for the project data server. The Runtime is a pinned Docker image selected by
`hs`; the project does not install it from npm. The host CLI (`hs`) owns login, installation and
publishing.

- `huasheng-flow.json`: Flow manifest (identity, reasoning settings). Platform fields use the `hs-`
  prefix. The main agent's model and effort live in
  its own frontmatter. Agents and skills are standard Claude Code.
- `.mcp.json`: plugin MCP processes; each runs a bundled `dist/<name>.js` built from
  `src/<name>.ts`. The Runtime only executes command/args as written.
- `src/provider.ts`: project data server built by `serveFlowProject` (snapshot and edit methods).
  It shares no memory with the other servers: keep project state in files.
- `scripts/build.ts` bundles each entry with its dependencies into `dist/`, because the cloud
  sandbox has no `node_modules`. `flow.pack.json` `build` runs it before the dev snapshot and
  before pack; the platform never builds or watches. Restart `hs flow dev` after editing.
- `flow.pack.json`: `files` is the ZIP allowlist and `exclude` removes paths after it;
  `huasheng-flow.json` and `.mcp.json` always ship. Add any runtime asset you reference to
  `files`.
- `DESCRIPTION.md` (not packed) is the detail page users read before choosing the Flow.
  `hs flow publish` sends it; `hs flow edit <id> --description DESCRIPTION.md` updates it. Keep it
  current when inputs, output or steps change. `README.md` is for developers.
- `skills/project-snapshot`: the snapshot guide and field types (`project-snapshot.d.ts`,
  `mt-project.d.ts`), copied from the SDK's `docs/PROJECT-SNAPSHOT.md`. The project owns this
  copy; after an SDK upgrade, compare it with the new SDK's doc and update it.
- What users see: the project page shows only the snapshot, reread at startup, after web edits,
  after `notifyFlowProjectUpdated()` / `notify_flow_project_updated` and when each turn ends. It
  switches from full-screen chat to the editor once the picture track has a `video` / `image` /
  `prefab` with a `src` or a placeholder with `userData.pending: true` (or `failed: true`). This
  example publishes a pending skeleton when the storyboard is confirmed and replaces clips one by
  one. Captions are drawn into the HTML frames, so it writes `presentation.scripts` but no
  `timeline.subtitles`.
- Media URLs: write URLs returned by official tools as they are. The platform checks media hosts
  when it accepts a snapshot and copies expiring URLs (for example `tts` narration) to long-term
  storage, so use them while they are valid. Do not hardcode host allowlists in plugin code. Do
  not write local paths: upload sandbox files with `oss_upload_presign` and write the returned
  `url`.
- Wrap MCP handlers with `withFlowErrors` from `src/tool-errors.ts` so typed error codes and retry
  advice survive the MCP call. Keep `getSnapshot` read-only.
- Plugin code calls the model with the SDK's `llm()`; the agent's Bash has no model credentials.

See `node_modules/huasheng-flow-sdk/docs/DEVELOPMENT.md` (or `DEVELOPMENT.en.md`), `PLUGIN-SPEC.md`
and `dist/index.d.ts` for the protocol and installed API. Edit source on the host: `hs flow dev`
builds once, then runs a frozen copy. Change dependencies by editing `package.json` and restarting
dev (hs installs them in Linux and updates `bun.lock`); never overwrite the Linux `node_modules`
with a host install. Stop dev before `hs flow pack` / `hs flow publish`. Commit `bun.lock`,
`flow.runtime.json` and `flow.pack.json`; ignore `.flow/` and `dist/`.

Test fresh creation, resumption, GUI rename, a failed clip and data persistence. Publish only
within the requested scope.
