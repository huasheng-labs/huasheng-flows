# Debugging

[简体中文](debugging.md) · **English**

When a Flow does not work as expected, the dev shell, logs and error messages help find the cause. This page describes the debugging tools and common errors.

## The dev shell

**Delegate to AI:** while dev is running, send this to your coding agent:

```text
Please connect to the running hs flow dev: enter the session with the hs flow shell command it printed (like hs flow shell [session ID]), run bun run typecheck and bun test, then look at the project data with ls $CLAUDE_PROJECT_DIR. Tell me the results and any failing output. Only inspect in the shell, do not change files there; fix the source on the computer and tell me when dev needs a restart.
```

**Hands-on:** `hs flow dev` prints a shell command when it starts:

```
hs flow shell a1b2c3d4
```

Copy that command into another terminal to connect to the same session. The shell gives you a command prompt inside the dev container:

```bash
bun run typecheck  # Type-check the project
bun test           # Run tests
ls $CLAUDE_PROJECT_DIR  # Inspect project data
cat $CLAUDE_PROJECT_DIR/doc.json  # Read the project file
```

The shell is for checks and inspection, not for changing source or dependencies. Edits inside the shell only affect the frozen snapshot `hs flow dev` is running; they do not reach your source directory. To change source, edit files on your computer and restart dev.

## Logs

**Delegate to AI:** send this to your coding agent:

```text
Please add logging at the key points of [the tool or step to investigate]: use the log export of the installed huasheng-flow-sdk (check the type declarations under node_modules/huasheng-flow-sdk/), and record inputs, durations and failure reasons, never credentials or signed media URLs. Keep logs out of MCP stdout. Run bun run typecheck in hs flow shell, and tell me which lines to look for in the terminal and the browser Trace page after restarting dev. Do not spend credits on a trial run on the page.
```

**Hands-on:** **in plugin code**, use the SDK's `log` functions:

```ts
import { log } from 'huasheng-flow-sdk'

log.info('Narration finished', { duration_ms: result.duration_ms })
log.warn('Material search returned no results', { query })
log.error('Failed to load project file', { error: err.message })
```

Levels: `debug`, `info`, `warn`, `error`. The second argument can be any value; it appears in the log entry.

**Where logs appear:**

- **During `hs flow dev`:** logs print to the terminal where you ran dev. They also appear in the browser's developer tools (Trace page) under the tool call or run they belong to.
- **In cloud projects:** logs go to the platform; users do not see them.

**Other log channels:**

- **stderr lines:** Each line from a process's stderr is logged at `warn` level. Use SDK `log` for intentional messages; leave stderr for uncaught exceptions.
- **MCP notifications:** `ctx.mcpReq.log(level, data)` from the official MCP SDK is also collected.

## Common errors

**Delegate to AI:** when you hit an error code, send this to your coding agent:

```text
hs flow [dev, pack or publish] reported [error code]. The full output is: [paste it, with credentials and signed links removed]. Run hs help errors to look up the code, then check the common errors in https://github.com/huasheng-labs/huasheng-flows/blob/main/docs/guides/debugging.en.md. Tell me the cause and the fix; read-only checks are fine, but ask me before running hs flow upgrade, changing dependencies or publishing.
```

**Hands-on:** look it up in the table below; for codes not listed, run `hs help errors`.

| Error | What it means | How to fix |
|---|---|---|
| `FLOW_RUNTIME_UPGRADE_REQUIRED` | The project pins an older Runtime that this hs version cannot run | Stop dev sessions, run `hs flow upgrade`, then start dev again |
| `FLOW_LOCK_OUTDATED` | `package.json` changed but `bun.lock` did not | Update both with `bun add --lockfile-only <pkg>`, then restart dev |
| `FLOW_PACK_INVALID` | Machine review found errors in the package | Fix the issues listed in `findings`, then pack again |
| `FLOW_INITIALIZATION_UNCERTAIN` | dev was interrupted while submitting the first brief | Reopen with the printed `next_command` (no `--script`), check the conversation, send the brief from the page if missing |
| `FLOW_SESSION_ENDED` | That dev session is no longer running | Use the shell command from a currently running `hs flow dev` |

**Permission and account errors:**

- `FLOW_PERMISSION_REQUIRED`: Flow Studio access is required to publish and manage Flows.
- `FLOW_NOT_LISTED`. Check the available version with `hs flow show <id>` and follow [the testing instructions](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/flows/publishing.en.md).
- `ACCOUNT_RESTRICTED`: Huasheng has restricted this account. Contact support.

For every error code and exit code, see the hs [error code reference](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/reference/errors.en.md#flow-development-and-publishing).

## Validation failures

When `notifyFlowProjectUpdated()` or the model's `notify_flow_project_updated` returns an error, the snapshot was rejected. The reason names the field path and what is wrong:

**Common validation issues:**

| Issue | Error message |
|---|---|
| Missing `id`, `composition.size`, or `composition.duration` | Field path and "is required" |
| `revision` decreased | "revision must not decrease" |
| Invalid media URL (not https, unreadable domain) | Node name and "invalid media URL" |
| `presentation.chapter.chapters` not ascending | "chapters must be ascending and within duration" |
| `presentation.scripts.cues` overlap or `start >= end` | "cues must not overlap" |

Inspect the error message, fix the project file, and notify again. During dev, the terminal and browser Trace page show the reason. Implement `onSnapshotRejected` on the provider to log every rejection during development (see [Project snapshot](snapshot.en.md)).

**Delegate to AI:** share the rejected field path and a minimal redacted fixture, not the full project or a signed media URL. For example:

```text
A snapshot was rejected: [the error message and field path, for example two transcript cues overlap]. Find the code that writes these fields, reproduce it first with a failing test on a minimal fixture, then fix that writer without regenerating media. Use node_modules/huasheng-flow-sdk/docs/PROJECT-SNAPSHOT.md and the type declarations of the pinned version as the contract. Run bun test and bun run typecheck afterwards and tell me what you changed.
```

Check that the fixture now passes and that the next accepted snapshot shows both lines at the correct times; a clean build alone does not tell you that.

**Credits are spent during dev**

Creating a project and chatting with it in `hs flow dev` spends your account's credits. TTS, material search, image generation and other paid tools charge the same as cloud projects. Test with short scripts and small batches.

## Where to go next

| You want to | Read |
|---|---|
| Understand the project layout | [The project](../concepts/project.en.md) |
| Show progress and the result | [Project snapshot](snapshot.en.md) |
| Add tools the agent can call | [Tools](tools.en.md) |
| Publish the Flow | [Publishing](publishing.en.md) |
