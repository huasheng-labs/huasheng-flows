# Flow source and runtime directories

[简体中文](project.md) · **English**

Start with the scope of a change. To ask for script approval on every future video, edit the director instructions in the source directory. To change the second sentence of one episode, edit that project's data. To remember a preference for the same user next time, consider the user directory.

## Directory layout

The default `hs flow init` starter makes narrated videos. These are the files you will often inspect. The precise layout depends on the versions your project pins.

```text
science-video/
├── huasheng-flow.json
├── .mcp.json
├── settings.json
├── agents/
│   ├── director.md
│   └── script-writer.md
├── skills/
│   ├── storyboard/
│   ├── html-clip/
│   └── project-snapshot/
├── hooks/hooks.json
├── src/
│   ├── flow.ts
│   ├── storyboard-card.ts
│   ├── project.ts
│   └── provider.ts
├── scripts/build.ts
├── flow.pack.json
├── flow.runtime.json
├── package.json
├── bun.lock
├── tsconfig.json
├── DESCRIPTION.md
└── README.md
```

The `--template blank` skeleton uses `agents/main.md` and omits the complete narration process. In an existing project, check `settings.json` for the active main agent.

## What each file does

| What to change | Where to look |
| --- | --- |
| Name, version and platform settings | `huasheng-flow.json`. Older projects may use `.claude-plugin/plugin.json`. The former takes precedence if both exist. |
| Entry points for tools and the project data service | `.mcp.json`. Check that the referenced `dist/*.js` files appear in the package. |
| When the director drafts a script or waits for approval | `settings.json` selects the main agent under `agents/`. Pass the writing constraints along when delegating to a writer. |
| Tools and interactions | `src/flow.ts` registers model tools, `src/storyboard-card.ts` handles the storyboard card and `hooks/hooks.json` declares lifecycle hooks. |
| Saving results and building a timeline | `src/project.ts` reads and writes project files and produces the `MTProject`. |
| Editor data and actions | `src/provider.ts` implements `FlowProjectProvider`, including `getSnapshot()` and `onProjectRename`. |
| Instructions for users and maintainers | `DESCRIPTION.md` supplies the detail page when you submit a Flow. `README.md` is for developers. |
| Dependencies and type checking | `package.json`, `bun.lock` and `tsconfig.json`. Keep dependency declarations and the lockfile together. |

## Three kinds of skills

| Location | Who uses it | Example |
| --- | --- | --- |
| `flows` in the hs plugin | Your coding assistant | Check how to create, debug and package a Flow. |
| `.claude/skills/project-snapshot/` in the source directory | A development assistant | Look up snapshot fields and timeline types. |
| `skills/` in the Flow | The director making the video | Split the script with `storyboard` or use `project-snapshot` to assemble the video. |

Initialization copies the snapshot guide and types to both the development and runtime `project-snapshot` directories. You own both copies after that. Compare them with the new guide after an SDK upgrade. An edit confined to the development assistant's copy has no effect on the user's running Flow.

## SDK and Runtime versions

`sdkVersion` and `runtimeVersion` in `flow.runtime.json` record the project's pins. Updating hs leaves them unchanged. Check `node_modules/huasheng-flow-sdk/docs/` and the declarations named by the package's `types` field, or use the [matching SDK reference](../../reference/README.en.md). Compare the recommended versions with `hs flow upgrade --check` before deciding whether to [upgrade the project](../guides/upgrading.en.md).

## The build step

`flow.pack.json` specifies the build command and files to include. Here is the default starter configuration.

```json
{
  "build": { "command": "bun", "args": ["run", "build"] },
  "files": [
    "huasheng-flow.json", ".mcp.json", "settings.json",
    "hooks/**", "agents/**", "skills/**", "dist/**"
  ]
}
```

hs runs the build before starting `hs flow dev` and before packaging with `hs flow pack`. The default `bun run build` uses `scripts/build.ts` to bundle service entry points and dependencies into `dist/`. The cloud sandbox won't install `node_modules` for you. Include any extra assets needed at runtime in `files` and check the package listing.

Keep `flow.pack.json`, `flow.runtime.json` and `bun.lock` with the source. hs uses `.flow/` for local state. The build produces `dist/`. Edit the source files to keep your changes through the next build.

## dev does not watch files

`hs flow dev` builds once and runs a frozen copy. After editing source on your computer, press Ctrl-C to stop that dev session and start it again. Use `hs flow shell <session-id>` to run `bun run typecheck` or tests in that session. Edits made there won't reach your source.

To add a dependency, open the source directory on a computer with Bun installed and replace `<package>` with the actual package name.

```bash
bun add --lockfile-only <package>
```

This updates `package.json` and `bun.lock` together. Restart dev so hs installs dependencies in Linux. Avoid running `bun install` on the host over the Linux `node_modules`. Updating the manifest alone can cause `FLOW_LOCK_OUTDATED`. For a voice picker or other reusable UI, see [Shared components](../guides/shared-components.en.md).

## Runtime directories

| Variable | Scope | How to use it |
| --- | --- | --- |
| `CLAUDE_PLUGIN_ROOT` | Current Flow code and assets | Resolve bundled files using this variable. Typically `/plugin` in the local dev container. |
| `CLAUDE_PROJECT_DIR` | Current video project | Save `doc.json`, assets and production progress. The local default is `~/.hs/projects/<uuid>`. |
| `FLOW_USER_DIR` | One user's cross-project data for this Flow | Save series preferences when provided by the Runtime; other Flows cannot read or write it. Locally it is `~/.hs/users/<uid>/plugin-memory-data/<Flow ID>/data`. |
| `FLOW_SHARED_USER_DIR` | One user's data shared by all the Flows you publish | Write images or videos here when one of your Flows saves them for another of your Flows; other authors cannot read or write it. Locally every Flow shares `~/.hs/users/<uid>/plugin-shared-data/local`. |

Read environment variables in code rather than hardcoding these paths. If `FLOW_USER_DIR` is empty, keep settings within the project; if `FLOW_SHARED_USER_DIR` is empty, do not share. Both directories can be written concurrently (`FLOW_SHARED_USER_DIR` also by several of your Flows at once), so use a lock or atomic update. Tools and editor actions can also write to a project concurrently. The default starter's `update` rereads the file under a lock before saving.

## Where to go next

[Understand an update](concepts.en.md) · [Write tools](../guides/tools.en.md) · [Debug](../guides/debugging.en.md) · [Check a submission](../guides/publishing.en.md) · [Complete examples](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples) · [Developer guide](../README.en.md)
