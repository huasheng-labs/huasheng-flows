# Let a user confirm a plan with a card

[简体中文](gui.md) · **English**

Use an MCP Apps card when the user needs to choose or change something in the conversation. A card is not a project snapshot: the card collects a decision; the [snapshot](snapshot.en.md) tells the editor what to preview and export. The default starter’s `src/storyboard-card.ts` has a working storyboard approval card. For a smaller example, see the [title card](https://github.com/huasheng-labs/huasheng-flows/blob/main/docs/snippets/title-card.ts). The [Hangdaola ranking video example](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples/tier-list/) uses a picture-picking card to collect the user's choices before rendering. Follow the [card design guide](card-design.en.md) for the card's look.

## Connect the tool to the card

**Delegate to AI:** open the Flow project in your coding agent and send it this:

```text
Please add a card to this Flow so the user can [what to confirm or choose] in the conversation. Follow src/storyboard-card.ts (or https://github.com/huasheng-labs/huasheng-flows/blob/main/docs/snippets/title-card.ts): register the card HTML as a ui:// resource, point the tool that shows it at that URI with _meta.ui.resourceUri, route the card's buttons through tools with visibility: ['app'], and give the model an equivalent tool for users who reply in chat. Save the decision in the project file and reject stale or repeated actions by plan ID. Follow https://github.com/huasheng-labs/huasheng-flows/blob/main/docs/guides/card-design.en.md for its look. Work against the SDK version pinned in flow.runtime.json: read node_modules/huasheng-flow-sdk/docs/PLUGIN-SPEC.en.md and the type declarations; do not guess APIs from memory. Say in the main agent instructions when to show the card. Then run bun run typecheck in hs flow shell, stop dev and run hs flow pack. Tell me which files you changed and how to test it on the dev page. Do not publish.
```

**Hands-on:**

1. Register the card HTML as a `ui://` resource with MIME type `text/html;profile=mcp-app`. Set the tool’s `_meta.ui.resourceUri` to that same URI.
2. Return a short `content` message for the model and `structuredContent` with the plan ID and the data the card displays. Each invocation opens a new card, so an older card must not assume it represents the current plan.
3. For a button such as **Confirm**, register an action on the same server with `_meta.ui.visibility: ['app']`. On click, use `app.callServerTool` with the plan ID and decision. Validate the ID and reject a stale or already-decided plan before writing project data. Offer an equivalent model-facing action for users who reply in chat instead.

## Keep the decision after reload

Write the decision to the project, not an iframe variable or browser storage. Read it back on user interaction; do not query on every mount, since reopening a conversation can mount many historical cards. After saving an edit that changes the preview, notify the host as described in [Flow concepts](../concepts/concepts.en.md).

A card’s tool call defaults to a 60-second client timeout. Set an explicit timeout and forward progress for longer actions; a card cannot extend the platform’s 10-minute ceiling. See [Platform rules](platform-rules.en.md) for the separate limits on GUI methods and tools provided by cards.

When adapting the starter card, be specific. **Delegate to AI:**

```text
Use the existing storyboard card to add a Request changes decision. Show how the button and a chat reply reach the same saved plan. Neither path should approve that plan or start narration. Use the installed huasheng-flow-sdk as the API reference. Then run bun run typecheck and hs flow pack; do not publish.
```

Try both paths with a draft: you should be able to revise it, and an old card must not overwrite the revision.

## Test it in the browser

**Delegate to AI:** you click the card yourself in the browser. Send this to your coding agent so it prepares the session and a checklist:

```text
Please run hs flow dev in the background, give me the web URL, and list the test steps for this card: confirm once and reload, click an old card, then use a chat reply instead. Do not send messages on the page for me; creating projects and chatting spends credits. I will report the results; if something fails, fix the source and restart dev.
```

**Hands-on:** in `hs flow dev`, confirm once, reload, then open an older card. The saved decision should survive reload, and clicking the old card must not apply it again. Repeat using a chat reply instead of clicking. Passing a type check or packaging the Flow does not test any of these interactions.
