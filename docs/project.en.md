# Flow project structure

[简体中文](project.md) · **English**

A Flow project is a directory with TypeScript source, agent instructions, build configuration and dependency pins. This page describes the files, what each does, and how they work together.

## Directory layout

After `hs flow init`, the project looks like this:

```text
my-flow/
├── huasheng-flow.json           # Identity, version, platform settings
├── .mcp.json                    # MCP server entry points
├── settings.json                # Selects the main agent
├── agents/                      # Agent instructions and completion criteria
│   └── director.md              # Main agent (default starter)
├── skills/                      # Knowledge for the Flow's runtime agent
│   └── project-snapshot/        # Generated from SDK docs at init
├── commands/                    # Optional Bash commands the agent can call
├── hooks/                       # Optional lifecycle hooks
├── src/
│   ├── flow.ts                  # Business tools the model calls
│   ├── provider.ts              # Project snapshot and GUI handlers
│   └── project.ts               # Project file I/O and timeline conversion
├── scripts/build.ts             # Bundles src/ into dist/ for the sandbox
├── flow.pack.json               # Build command and package file selection
├── flow.runtime.json            # SDK and Runtime version pins
├── package.json                 # Dependencies
├── bun.lock                     # Lockfile
├── tsconfig.json                # TypeScript configuration
├── .flow/                       # hs local state (do not commit)
└── node_modules/                # Linux dependencies
```

The blank template uses `agents/main.md` instead of `director.md`. Both are starting points you change.

## What each file does

| File | Purpose |
|---|---|
| `huasheng-flow.json` | Flow identity (`id`, `name`, `version`), platform configuration |
| `.mcp.json` | MCP server declarations pointing at built `dist/*.js` |
| `settings.json` | Selects the main agent file |
| `agents/` | Business steps, tool usage, completion criteria. The model reads this at runtime |
| `skills/` | Business knowledge for the Flow's runtime agent. Not the hs plugin's `flows` skill |
| `src/flow.ts` | Model-facing tools declared with the MCP SDK |
| `src/provider.ts` | Implements `FlowProjectProvider`: `getSnapshot()` and GUI handlers like `onProjectRename` |
| `src/project.ts` | Reads and writes the project data file, converts it to `MTProject` |
| `scripts/build.ts` | Bundles `src/*.ts` with dependencies into `dist/*.js` (the sandbox has no node_modules) |
| `flow.pack.json` | Author build command and file selection for the ZIP |
| `flow.runtime.json` | Pins the SDK and Runtime versions. Commit this file |
| `package.json`, `bun.lock` | Dependencies. Commit both |
| `.flow/` | hs local state (locks, upgrade staging, pack output). Do not commit |

## Three kinds of skills

It is easy to confuse three different skills:

1. **The hs plugin's `flows` skill** teaches your coding agent how to build Flows.
2. **The project's `.claude/skills/project-snapshot`** is generated at init from the SDK docs to help you while developing.
3. **The Flow's `skills/` directory** teaches the Flow's own agent when it runs in production.

They are separate. The first two help during development; the third ships with the Flow.

To change the way the director asks for approval, give your coding agent a narrow task. **Delegate to AI:**

```text
Follow settings.json to the active agent. Show me where approval is requested and which entry in flow.pack.json ships that instruction. Change the wording in the instruction source to [the new wording], not in the generated bundle. Then stop dev, run hs flow pack and point out that agent file in the file list.
```

**Hands-on:** open `settings.json` to see which agent is active, change the wording in the matching file under `agents/`, then run `hs flow pack` and look for that agent file in the archive list. An edit confined to a developer skill will not reach users.

## SDK and Runtime versions

`flow.runtime.json` records the project’s SDK and Runtime pins in `sdkVersion` and `runtimeVersion`. Updating hs does not change them. Run `hs flow upgrade --check` in the project directory to see the recommended versions before deciding whether to [upgrade the project](upgrading.en.md).

## The build step

`flow.pack.json` declares the build command:

```json
{
  "build": "bun run scripts/build.ts",
  "files": ["dist", "agents", "skills", ".claude-plugin", ".mcp.json", "settings.json"]
}
```

hs runs `build` before dev starts and before pack. The build bundles `src/*.ts` with dependencies into `dist/*.js`, because the cloud sandbox has no node_modules. `files` selects what goes into the ZIP; the template ships built code, agents, skills and manifests, not source.

## dev does not watch files

`hs flow dev` runs the build once, freezes a copy of the plugin and runs that copy. After changing source, stop dev with Ctrl-C and start it again. It does not watch files or rebuild automatically.

To add a dependency:

**Delegate to AI:**

```text
Please add the dependency [package name] to this Flow: run bun add --lockfile-only [package name] in the source directory on the computer, so only package.json and bun.lock change; do not run bun install on the host over node_modules. Then restart hs flow dev so hs installs it in Linux, run bun run typecheck in hs flow shell, stop dev and run hs flow pack to confirm the build bundled it into dist/.
```

**Hands-on:**

```bash
bun add --lockfile-only <package>  # Updates package.json and bun.lock only
```

Then restart dev; hs installs it for Linux. Changing only `package.json` without updating `bun.lock` stops dev with `FLOW_LOCK_OUTDATED`. To reuse a ready-made card interaction such as a voice picker, see [Shared components](shared-components.en.md).

## Runtime directories

| Variable | What it points to |
|---|---|
| `CLAUDE_PLUGIN_ROOT` | The plugin source, mounted at `/plugin` in the container |
| `CLAUDE_PROJECT_DIR` | Project data directory (defaults to `~/.hs/projects/<uuid>` on the host) |
| `FLOW_USER_DIR` | Shared user data directory (when Runtime provides it; empty means unavailable) |

Use these variables in code, never hardcoded paths. Tools and the provider are separate processes that share files, not memory.

## Where to go next

| You want to | Read |
|---|---|
| Show progress and the result in the web page | [Project snapshot](snapshot.en.md) |
| Add tools the agent can call | [Tools](tools.en.md) |
| Find out why something failed | [Debugging](debugging.en.md) |
| Publish the Flow | [Publishing](publishing.en.md) |
| Compare with a complete Flow's layout | [Example Flows](../examples/) |
