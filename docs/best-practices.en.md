# Best practices

[简体中文](best-practices.md) · **English**

What the SDK handbook recommends, in the order you meet them.

## Check the balance before spending

A Flow that dispatches many sub-agents or calls paid tools in bulk can spend all of a user's points
in minutes, before the user sees any plan.

Call `getPointBalance` before starting, and before dispatching a batch of sub-agents or a workflow:

```ts
import { getPointBalance } from 'huasheng-flow-sdk'

// Returns undefined when it fits, otherwise what to tell the user first
export async function budgetWarning(count: number, perAgent: number): Promise<string | undefined> {
  const { total_remain: left } = await getPointBalance({})
  const need = count * perAgent
  if (left >= need) return undefined
  return `This needs about ${need} points and about ${left} are left.`
}
```

- Every call reads the live balance. Too many queued calls from one user fail with retryable `-503`,
  so check at decision points rather than polling.
- If the balance cannot be read, the call fails with `-502`. Do not treat that as insufficient points.
- Add the same rule to `agents/main.md`, so the model knows to check too.

Ask a coding agent to review the batch boundary rather than generate a sample video. **Delegate to AI:**

```text
Please review this Flow's batch dispatch: stub a balance below the estimate, then a failed balance lookup. For each, show what the user hears and how many paid calls start. Write tests with a stubbed getPointBalance; do not call the live service or spend credits. Use the type declarations of the installed huasheng-flow-sdk.
```

With insufficient points the Flow should offer a smaller batch before dispatching anything. A lookup error must not produce a false ‘out of points’ message. Neither test needs real credits.

## Give the model precise tools

- Use the official MCP SDK in `src/flow.ts`, with precise schemas, descriptions and model-readable
  results.
- Only read-only tools get `readOnlyHint: true`. Report failures with `isError`.
- Keep logs off MCP stdout.
- Prefer named object fields for model-facing parameters. The model gateway rejects some
  tuple-generated JSON Schemas: expose a gradient as `{ position: number, color: string }[]`, not
  `[number, string][]`.
- Wrap a handler in `withFlowErrors` to preserve a custom error code, message, retryability and
  detail.

## Report progress

Platform functions accept `GatewayOpts.onProgress` in their second argument. Official tools report
real progress when their upstream has it; forward it with
`onProgress: (p) => reportProgress(ctx, p)` so the user sees the current step.

## Split knowledge between instructions and skills

- Put business steps in `agents/main.md`.
- Put schema, units, editable fields, tool choices and completion criteria in the Flow's skills.
- Explain actual audio duration, incomplete assets and targeted edits without recreating the whole
  video.

## Use the platform instead of rebuilding it

- Use `listBgm`, `recommendBgm` and `ossUploadPresign` for existing platform capabilities.
- For common card interactions, check [Shared components](shared-components.en.md) first; when you build your own card, follow the [card design guide](card-design.en.md).
- The platform supplies and verifies user and project identity; never embed keys, and never implement
  a parallel HTTP or MCP client.
- For one-shot model judgements (picking or cropping images, splitting captions, choosing keywords,
  translating), call the SDK's `llm()` from plugin code: each call is one model request and the
  platform adds the credentials.

## Persist before you notify

Save first, then `await notifyFlowProjectUpdated()`. GUI handlers only need to return successfully;
the platform rereads. Card decisions belong in project files so a reload keeps them.

## Where to go next

| You want to | Read |
|---|---|
| Understand the snapshot contract | [Project snapshot](snapshot.en.md) |
| Write tools | [Tools](tools.en.md) |
| Publish | [Publishing](publishing.en.md) |
