# Add tools to a Flow

[简体中文](tools.md) · **English**

For existing capabilities see [narration and samples](narration.en.md) or [media, uploads and HTML recording](media.en.md). Wrap a sequence in your own tool to reuse it or validate inputs.

## Add a tool for the agent

**Delegate to AI:** open the Flow project in your coding agent and send it this:

```text
Please add a tool the model can call to this Flow: [what it does, its inputs, what it returns, whether it spends credits]. Register it with the official MCP SDK the way the existing tools in src/flow.ts are registered, with a clear title, description and inputSchema; call huasheng-flow-sdk functions for platform capabilities. Work against the SDK version the project pins: check sdkVersion in flow.runtime.json and read node_modules/huasheng-flow-sdk/docs/ and its type declarations; do not guess APIs from memory. If results go into the project file, save them and then call notifyFlowProjectUpdated(). In the main agent instructions under agents/, say when to call it; if the frontmatter has tools:, add the new tool there. Then run bun run typecheck in hs flow shell, stop dev and run hs flow pack. Tell me which files you changed and how to test it on the dev page. Do not spend credits on a trial run on the page and do not publish.
```

**Hands-on:**

1. Register the tool with the official MCP SDK in `src/flow.ts` (or whichever server in `.mcp.json` declares model tools): a precise input schema, a description for the model and a result the model can read. Set `readOnlyHint: true` only on read-only tools and report failures with `isError`. See [Best practices](best-practices.en.md#give-the-model-precise-tools).
2. Call the relevant SDK functions in the handler. Their signatures are those of the type declarations of the version your project pins (`node_modules/huasheng-flow-sdk/`, or `index.d.ts` for the same version in the [SDK reference](../../reference/README.en.md)).
3. If the result belongs in the preview, write it to the project file first, then `await notifyFlowProjectUpdated()`.
4. In the main agent instructions under `agents/`, add a line saying when to call it. If the frontmatter narrows tools with `tools:`, add the new tool there; its name looks like `mcp__plugin_<flow name>_<server name>__<tool name>` (see the [tier-list example](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/tier-list/agents/main.md)).
5. Restart `hs flow dev`, run `bun run typecheck` in `hs flow shell`, and have the agent call it once on the page; stop dev and run `hs flow pack`.

## Check the balance first

**SDK function:** `getPointBalance()`

**Model tool:** `get_point_balance`

A Flow that dispatches many sub-agents or calls paid tools in bulk can spend all of a user's credits in minutes. Before starting batch work, check the balance:

```ts
import { getPointBalance } from 'huasheng-flow-sdk'

const { total_remain, package_remain, single_remain } = await getPointBalance({})

const estimatedCost = agentCount * costPerAgent
if (total_remain < estimatedCost) {
  // Tell the user first; let them choose a smaller scope or top up
}
```

Compare against `total_remain` (usable credits after expired and excluding frozen). The call is read-only and costs nothing.

## Where to go next

| You want to | Read |
|---|---|
| Understand the project layout | [The project](../concepts/project.en.md) |
| Show progress and the result | [Project snapshot](snapshot.en.md) |
| Find out why something failed | [Debugging](debugging.en.md) |
| Publish the Flow | [Publishing](publishing.en.md) |
