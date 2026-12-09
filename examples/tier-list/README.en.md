[简体中文](README.md) · **English**

# Tier-list ranking video (tier-list)

A complete, runnable Huasheng Flow example. The user gives a voiceover script, a voiceover audio file, or just a topic, and the Flow produces a 「从夯到拉」 ("from top tier to trash") tier-list video: tiers in a left column, a whiteboard on the right. When the narration reaches an item, the item pops up in the center; when it names a tier, the item flies into that row. Subtitles run along the bottom.

Original Flow author: **litingyu**. This directory is a public example derived from the original, for Flow authors to read and adapt.

## What this example demonstrates

| Capability / pattern | How this example uses it | Code |
|---|---|---|
| Two MCP servers | `flow` hosts the model tools and hook tools; `provider` only serves the project snapshot. They share state only through files in the project directory | [.mcp.json](.mcp.json), [src/flow.ts](src/flow.ts), [src/provider.ts](src/provider.ts) |
| MCP Apps card (image picker) | `hd_pick_card` carries `_meta.ui.resourceUri` and shows a card in the chat: one row of candidate images per item; the user clicks to swap images, picks landscape or portrait, and submits once. The card-only tools `hd_card_state` / `hd_card_apply` use `visibility: ['app']`, so the model never sees them. After submit, the card sends a message on the user's behalf via `ui/message` and the agent continues from it | [src/lib/pick-card.ts](src/lib/pick-card.ts), [src/web/pick-card.js](src/web/pick-card.js) |
| Shared component: voice picker | `registerVoicePicker` from `@huasheng-labs/voice-picker` registers `show_voice_picker`. Previews use the official sample audio; confirming writes the voice back to `plan.json`. The volume slider is turned off (`volume: false`) because the final video does not apply a voice volume | [src/flow.ts](src/flow.ts), [src/lib/voice-choice.ts](src/lib/voice-choice.ts) |
| Progressive snapshot | As soon as the shot plan validates, a skeleton snapshot (one "generating" placeholder per shot) is submitted and the web UI switches to the editor. Real durations replace estimates once voiced; each recorded segment replaces its placeholder; failed segments are marked `failed`. Each step calls `notifyFlowProjectUpdated`; rejection reasons are appended to `exec/snapshot-rejections.jsonl` | [src/lib/snapshot.ts](src/lib/snapshot.ts), [src/lib/mt.ts](src/lib/mt.ts), [src/lib/render.ts](src/lib/render.ts) |
| Recording web pages (html-to-video) | The picture is a pure-function HTML tier board, cut at shot boundaries into ≤40 s segments and recorded in parallel with the sandbox's `html-to-video` command. Screenshots are extracted from the webm with the sandbox's `ffmpeg` | [src/lib/html-to-video.ts](src/lib/html-to-video.ts), [src/lib/recording-frames.ts](src/lib/recording-frames.ts), [src/web/board.js](src/web/board.js) |
| In-browser cutout | Search candidates are classified inside the recording browser (transparent / flat background / photo); only the selected image is actually cut out, and images that can't be cut out are shown as white-bordered cards | [src/web/cutout.js](src/web/cutout.js), [src/lib/images.ts](src/lib/images.ts) |
| Balance (花生米) checks | The first reply states the per-minute cost via `hd_estimate`; `get_point_balance` is checked before starting and before rendering; any paid call that reports insufficient balance stops the run, keeps finished work, and resumes after top-up | [src/lib/balance.ts](src/lib/balance.ts), [src/lib/estimate.ts](src/lib/estimate.ts), [agents/main.md](agents/main.md) |
| Hooks | `UserPromptSubmit` injects project progress each turn (`inject_context`); `PreToolUse` blocks the model from hand-editing the tool-generated `gen/` directory with Write / Edit / Bash (`guard_gen`). Both are `mcp_tool` hooks | [hooks/hooks.json](hooks/hooks.json), [src/lib/guard.ts](src/lib/guard.ts) |
| Background work | Voiceover runs in the background while images are searched; `hd_tts` collects the result before the picker card | [src/lib/voicing.ts](src/lib/voicing.ts), [src/lib/pool.ts](src/lib/pool.ts) |
| Uploaded-voiceover alignment | `hd_asr` transcribes the user's audio; `hd_align` maps shot text onto per-character timings with edit distance | [src/lib/align.ts](src/lib/align.ts) |
| Refreshing temporary URLs | Voiceover, uploaded audio, and the cover are saved locally before upload; before a snapshot, URLs close to expiry are re-uploaded from the local copy | [src/lib/voice-asset.ts](src/lib/voice-asset.ts), [src/lib/media-refresh.ts](src/lib/media-refresh.ts) |
| Project cover | On render, the final board is laid out as a 16:9 cover and written to the snapshot's `presentation.cover` | [src/lib/cover.ts](src/lib/cover.ts) |
| Prompt and tool scoping | The `tools:` list in `agents/main.md` contains only this Flow's tools and a few official ones; the prompt opens with a confidentiality section; every tool has a Chinese `title`, checked by a test | [agents/main.md](agents/main.md), [tests/tool-titles.test.ts](tests/tool-titles.test.ts) |

## Running

Prerequisites: the Huasheng CLI `hs`, installed and logged in, and [Bun](https://bun.sh). See the [huasheng-cli install guide](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/install.en.md).

**Delegate to AI:** open this directory in your coding agent and send it this:

```text
This is the Huasheng Flow example tier-list. Please read README.md first, then run bun install, bun run typecheck and bun test in this directory and tell me the results. When they pass, run hs flow dev in the background and give me the printed web URL and hs flow shell command so I can try it in Chrome. Do not send messages on the page for me: creating projects and chatting spends my credits.
```

**Hands-on:** in this directory:

```sh
bun install
bun run typecheck
bun test
hs flow dev
```

Before starting, `hs flow dev` runs `bun run build` once, as configured under `build` in [flow.pack.json](flow.pack.json) ([scripts/build.ts](scripts/build.ts) bundles `src/flow.ts` and `src/provider.ts` into single files under `dist/`). Restart `hs flow dev` after changing source.

Use `hs flow pack` to check the package. It contains only `huasheng-flow.json`, `.mcp.json`, `agents`, `dist`, `hooks`, `settings.json`, and `skills`; READMEs and tests are not packaged.

## Adapting it with an AI coding assistant

Copy this directory, open your AI coding assistant in the copy, and give it a concrete brief.

**Delegate to AI:** for example, send it this:

```text
This is a Huasheng Flow example. Read README.md, agents/main.md and skills/tier-list/SKILL.md first. Turn it into a "shopping pitfalls" ranking: fix the tiers to three, 「闭眼买 / 看情况 / 别买」, colored green, yellow, red; add 「你踩过哪个坑？」 as the end title. Requirements:
1. Rename name in package.json and huasheng-flow.json to shopping-tier-list, and replace every mcp__plugin_tier-list_flow__ prefix in the tools: list of agents/main.md with mcp__plugin_shopping-tier-list_flow__;
2. Change DEFAULT_TIERS in src/lib/plan.ts and the default tiers in the skill docs, and update the tier-name examples in the prompt;
3. Do not touch the recording, snapshot, or image-picker code; use the SDK version pinned in flow.runtime.json and the docs and type declarations under node_modules/huasheng-flow-sdk/ as the API reference, without guessing;
4. Run bun run typecheck and bun test until everything passes, then run hs flow pack. Tell me which files you changed; making a three-item video in hs flow dev spends credits, so ask me first. Do not publish.
```

**Hands-on:** make the four changes above one by one, run `bun run typecheck`, `bun test` and `hs flow pack`, then make a three-item video in `hs flow dev`.

When changing tools: a new model tool needs a Chinese `title` and an entry in the `tools:` list of `agents/main.md`; tools used only by cards or hooks get `visibility: ['app']` and stay out of `tools:`.

## File map

| Path | Contents |
|---|---|
| [huasheng-flow.json](huasheng-flow.json) | Flow manifest: name, display name, description, reasoning toggle (`hs-thinking`) |
| [.mcp.json](.mcp.json) | Two MCP servers: `flow` (`dist/flow.js`) and `provider` (`dist/provider.js`) |
| [settings.json](settings.json) | Sets the main agent to `main` |
| [agents/main.md](agents/main.md) | Main agent prompt: confidentiality, production steps, interrupt-once rule, balance, fixing rejected snapshots |
| [skills/tier-list/](skills/tier-list/SKILL.md) | `script.md` / `plan.json` formats, event timing, sound effects; `references/` holds the image-check list and research rules |
| [skills/project-snapshot/](skills/project-snapshot/SKILL.md) | Project snapshot and MTProject spec with type declarations (a copy of the huasheng-flow-sdk docs) |
| [hooks/hooks.json](hooks/hooks.json) | The `UserPromptSubmit` and `PreToolUse` hooks |
| [src/flow.ts](src/flow.ts) | Registers the model tools (`hd_*`), the voice picker, and the hook tools |
| [src/provider.ts](src/provider.ts) | Project snapshot server: `getSnapshot`, rename, rejection log |
| [src/lib/](src/lib) | Step implementations: `plan.ts` validation, `timing.ts` timeline and subtitles, `images.ts` image search and contact sheets, `render.ts` segmented recording, `snapshot.ts` / `mt.ts` snapshot, `gateway.ts` official tool calls, and more |
| [fonts/](fonts) | Source Han Sans Heavy / Bold used by the tier board, plus their license; shipped in the package and uploaded once by `src/lib/fonts.ts` before rendering |
| [src/web/](src/web) | Browser-side scripts: `board.js` tier board, `cutout.js` cutout, `pick-card.js` image picker card |
| [tests/](tests) | `bun test` unit tests ([bunfig.toml](bunfig.toml) preloads `tests/setup.ts`, which points the project directory at a temp dir) |
| [scripts/build.ts](scripts/build.ts) | Bundles each server listed in `.mcp.json` into one file |
| [flow.pack.json](flow.pack.json) | Build command and packaged files |
| [flow.runtime.json](flow.runtime.json) | Pinned SDK and runtime versions (upgrade with `hs flow upgrade`; don't edit by hand) |

The opening cost estimate lives in `PER_MINUTE` / `MINUTES_PER_MINUTE` in [src/lib/estimate.ts](src/lib/estimate.ts) and must match the estimate on the skill's detail page. The runtime can't read the detail page, so update both together.

## Credits

The original Flow 「从夯到拉排行榜」 was designed and built by **litingyu**, including the tier-board visuals, animation timing, cutout, image picker card, and the whole production flow. This example removes the development log from the original, switches to the publicly released voice picker component, and ships Source Han Sans as its font.

Font: [Source Han Sans](https://github.com/adobe-fonts/source-han-sans) (Source Han Sans CN 2.005) by Adobe, licensed under the [SIL Open Font License 1.1](fonts/OFL.txt).
