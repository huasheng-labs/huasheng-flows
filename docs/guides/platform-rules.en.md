# Platform rules and limits

[简体中文](platform-rules.md) · **English**

What the platform enforces. Values below come from the SDK 0.6.28
[plugin specification](https://github.com/huasheng-labs/huasheng-flows/blob/main/reference/sdk/0.6.28/PLUGIN-SPEC.en.md). When this page and the platform disagree, the platform wins;
read the specification for the version your project pins (see the [SDK reference](../../reference/README.en.md)).

## Timeouts

| What | Limit |
| --- | --- |
| A model tool call with no result and no progress | 5 minutes; each progress report restarts the clock |
| One model tool call in total | 125 minutes |
| A server that declares `timeout` in `.mcp.json` | That value, up to 125 minutes |
| A GUI method | 20 seconds. The editor is waiting on it, so keep these fast |
| A tool called from a card | 10 minutes |
| A tool a card provides | 4 minutes 40 seconds |
| A tool called from a hook | `hooks.json` `timeout`, default 60 seconds; progress does not extend it |

Anything slower than the GUI or card limit belongs in a model tool call, split across several calls
if it is longer still. The platform keeps the sandbox alive while a tool call runs.

## Package rules

- The package may not contain symbolic links. The sandbox refuses them at unpack time; put what you
  do not need in `flow.pack.json` `exclude`, or leave it out of `files`.
- A package over 20 MiB needs an hs and Runtime that support direct upload of large packages.
- `.mcp.json` `command` and `args` must point at an entry that really exists in the package (the
  template uses `bun ${CLAUDE_PLUGIN_ROOT}/dist/<name>.js`, built from `src/` by `flow.pack.json`
  `build`). The platform does not build or watch sources.

## Error codes

- Codes `-400` through `-699` belong to the platform. A plugin's own codes use `-1000` and below.
- If a plugin returns a code in the platform range, the platform rewrites it to `-500` and logs a
  problem record. These codes are passed through with their own value and retryability:
  `-400`, `-401`, `-403`, `-412`, `-422`, `-501`, `-502`, `-503`, `-504` and `-606`. `-404` is not among them: the web page hides the whole editing surface when it
  sees `-404`, so a `-404` from `notifyFlowProjectUpdated()` becomes `-500`.
- `-400` means the arguments do not match the method catalogue or exceed 256 KB. `-422` means the
  snapshot produced by an edit was not accepted. `-504` means a platform timeout, and is retryable.
- When a plugin process crashes, the platform restarts it with backoff, at most 3 times; calls fail with `-503` meanwhile. A process the system ends for running out of memory fails with `-510`, which is not retryable: the same input runs out again, so do large batches (per-shot rendering, bulk image checks, decoding whole videos) in smaller parts and release what you have finished with.

## The snapshot must be type-correct

`serveFlowProject` validates the snapshot before returning it. Known fields are checked for type and
range; unknown fields pass. A snapshot that fails validation makes the read fail, and the process
stderr carries the reason.

When a file exists but is not valid JSON, `getSnapshot` and the edit methods must error. Never treat
it as an empty document and write back, or the whole project data is wiped.

Ask a coding agent for a concrete failure test. **Delegate to AI:**

```text
Feed the provider a disposable project file containing truncated JSON. Exercise a read and an edit, then compare the original bytes. Never use a real project. Run bun test and tell me what each operation returned.
```

Both operations should report an error, and the damaged file must remain untouched. Returning a fresh empty timeline hides data loss instead of handling it.

## Model access

`llm()` and the model gateway credentials work only inside the plugin process: an MCP server, the
project data server, or a hook. Calling them from the model's Bash is refused with `-403`. Write the
judgement as a plugin tool instead.

## Where to go next

| You want to | Read |
|---|---|
| Follow the recommended patterns | [Best practices](best-practices.en.md) |
| Look up a specific field | [SDK reference](../../reference/README.en.md) |
| Publish | [Publishing](publishing.en.md) |
