# Using shared components

[简体中文](shared-components.md) · **English**

Shared components are ready-made interactions that Flow authors reuse, such as a voice picker card. They live in this repository's [`packages/`](https://github.com/huasheng-labs/huasheng-flows/tree/main/packages/) directory under package names `@huasheng-labs/*`. Components are not published to npm; you install them from this repository's git URL by version tag. A component is **not a platform capability**: it is not in the SDK or the official tool list, and the platform Runtime does not know it exists. Whether to use one, which one, and when to upgrade it are your decisions.

## When to use one

**Use one** when you need a card interaction someone has already built and do not want to draw the page and write the messaging between card and tools from scratch.

**Do not use one** when you need a new platform capability (a new tool, protocol field or permission). That has to be added to the SDK by the platform; a component package cannot provide it.

Each package's README describes its options, the tools it registers and its limits. See [`packages/`](https://github.com/huasheng-labs/huasheng-flows/tree/main/packages/) for the current packages.

## Install

Each component version has a git tag in this repository, named `<package>-v<version>`, for example `voice-picker-v2.5.3`. The tagged commit contains only that component's directory. Taking `@huasheng-labs/voice-picker` 2.5.3 as the example, run this in the Flow's source directory on your computer:

```bash
bun add --lockfile-only @huasheng-labs/voice-picker@github:huasheng-labs/huasheng-flows#voice-picker-v2.5.3
```

This updates only `package.json` and `bun.lock`: `package.json` gets `"@huasheng-labs/voice-picker": "github:huasheng-labs/huasheng-flows#voice-picker-v2.5.3"`, and `bun.lock` pins the commit the tag points to. Then restart `hs flow dev`, and hs installs the dependency inside the Linux container (see [The project](../concepts/project.en.md#dev-does-not-watch-files) for why). Commit `package.json` and `bun.lock` together.

To see which versions exist, check the component's `CHANGELOG.md` or this repository's [tags page](https://github.com/huasheng-labs/huasheng-flows/tags). To upgrade, change the tag in the command to the new version, run it again, and restart dev.

Only component version tags work. A branch such as `#main` installs the root of the whole repository instead of the component, and bun has no syntax for a subdirectory.

## Register it in code

The example uses SDK 0.6.28 and voice-picker 2.5.3. Save it as `src/voice-picker.ts`. In `src/flow.ts`, call `registerProjectVoicePicker(server, readVoice, saveVoice)` when creating the MCP server. Implement `readVoice` to read the current voice from the project file (return `null` if unset) and `saveVoice` to write the choice back. The starter already includes the peer dependencies `@modelcontextprotocol/server` and `zod`.

```ts
import type { McpServer } from '@modelcontextprotocol/server'
import { registerVoicePicker, type VoiceRef } from '@huasheng-labs/voice-picker'
import { listVoices } from 'huasheng-flow-sdk'

export function registerProjectVoicePicker(
  server: McpServer,
  readVoice: () => VoiceRef | null,
  saveVoice: (choice: VoiceRef) => Promise<void>,
) {
  registerVoicePicker(server, {
    listPublicVoices: async () => (await listVoices({ voice_type: 0 })).voices,
    listClonedVoices: async () => (await listVoices({ voice_type: 1 })).voices,
    getCurrentVoice: readVoice,
    volume: false,
    resourceDomains: ['https://boss.hdslb.com', 'https://jssz-boss.hdslb.com', 'https://i0.hdslb.com'],
    onConfirm: async ({ engine, voice }) => {
      await saveVoice({ voice_id: engine.voice_id, voice_type: voice.voice_type })
      return `Narration voice confirmed: ${voice.name}`
    },
  })
}
```

The component registers the card, its `ui://` resource and its tools. Set `resourceDomains` to the trusted origins serving your covers and audio samples, including `https://`. The host blocks undeclared origins. This example saves only the voice, so it hides the volume slider. See [Keep the decision after reload](gui.en.md#keep-the-decision-after-reload).

**Audition with recorded samples only.** Preserve each engine’s optional `preview_url` with its signature. Omit `previewVoice` to avoid paid synthesis. Test with two voices. One should play its sample and the other should have no sample and never trigger synthesis. Confirm a choice and reopen the project to verify it persisted. [See the tier list implementation](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/tier-list/src/flow.ts#L588-L625)

## Tell the agent when to call it

A component registers ordinary MCP tools, and the Flow's own agent needs to know when to call them. Add a line to the main agent instructions under `agents/` or to the relevant skill:

```md
To choose the narration voice, call `show_voice_picker` and wait for the user to audition and confirm in the card. Do not ask the user for a voice in chat yourself.
```

If the main agent's frontmatter narrows its tools with `tools:`, add the component's model tools there as well. Without this, the agent may not know the tool exists, or may ask a string of questions in text instead.

## Packaging and the cloud

No extra configuration is needed. `hs flow pack` runs the build first, which bundles the component and its dependencies into `dist/`. The cloud sandbox runs only the packaged output and installs no npm dependencies. The sandbox already has the component at run time. Fetching voice lists, loading remote covers and playing audio samples still require network access.

## Delegate the integration to AI

**Delegate to AI:** open the Flow project in your coding agent and send it this:

```text
Please integrate the shared component [package name, for example voice-picker] into this Flow. Components are not on npm; install by git tag. Find its latest version tag (like voice-picker-v2.5.3) at https://github.com/huasheng-labs/huasheng-flows/tags or in the component's CHANGELOG.md, run bun add --lockfile-only @huasheng-labs/[package name]@github:huasheng-labs/huasheng-flows#[version tag] in the Flow source directory, then restart hs flow dev. Read node_modules/@huasheng-labs/[package name]/README.md and register it with its registerXxx(server, options) in the MCP server that declares the model tools. Fetch the option data with the official functions of the SDK installed in this project (the version pinned in flow.runtime.json), without guessing APIs from memory, and save the user's choice to the project file. For voice-picker, preserve engines[].preview_url and set resourceDomains to the actual trusted origins. Do not call tts for previews or provide previewVoice. State in the main agent instructions when to call the tool; if tools: narrows the tool list, add it. Run bun run typecheck in hs flow shell, stop dev and run hs flow pack, then tell me which files changed and how to check it on the dev page. Do not publish.
```

**Hands-on:** follow the "Install", "Register it in code" and "Tell the agent when to call it" sections above.

When it is done, open the card in `hs flow dev`, confirm once, reload the page and click the old card. The saved choice should still be there, and the old card must not write again.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| dev stops with `FLOW_LOCK_OUTDATED` | `package.json` changed but `bun.lock` did not | Run `bun add --lockfile-only @huasheng-labs/<package>@github:huasheng-labs/huasheng-flows#<package>-v<version>` again with the same git spec, then restart dev |
| Module not found in the cloud | Packed without rebuilding after changing dependencies | Run `hs flow pack` again and check that `dist/` has the new code |
| Covers or audio samples fail to load and the browser reports a CSP violation | A resource origin is missing | Add the trusted origin to `resourceDomains` |
| Installed, but the agent never calls it | The agent instructions do not mention it, or `tools:` leaves it out | Add a usage line to the main agent instructions and check `tools:` |

## Contributing a component

To add or change a component, read the directory conventions and release checklist under [`packages/`](https://github.com/huasheng-labs/huasheng-flows/tree/main/packages/), and the [contributing guide](../../CONTRIBUTING.en.md). Follow the [card design guide](card-design.en.md) for the card's look.
