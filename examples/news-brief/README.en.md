[简体中文](README.md) · **English**

# News Brief (news-brief)

Name a topic and this Flow finds today's (or this week's) news, writes a script, records narration, picks visuals and renders a 9:16 vertical news brief of about one minute. It focuses on tech / AI, world politics and finance, and also covers games, cars, science, space, film and anime. The Flow's prompts and output are in Chinese.

<img src="docs/phone-cover.png" width="240" alt="Opening cover: column title, date and the list of today's 5 stories">

Original author: **jinghuan**. This is a cleaned-up public version for Flow authors to study and copy.

## What this example demonstrates

- **Chat cards (MCP Apps), checked before shown**: the news picker in `src/news.ts` and the storyboard card in `src/storyboard-card.ts` are inline HTML resources (`ui://…`) that talk to the platform over JSON-RPC on postMessage. A tool with a card leaves a card every time it is called, even when it fails, so content checks live in card-less `check_news` / `check_storyboard`, and the argument-free `save_news` / `save_storyboard` show the card only after a check passes. Decisions on the card go through `decide_*` (`visibility: ['app']`, hidden from the model); agreement in chat goes through `confirm_*`. Both write the same state.
- **Progressive snapshot**: once the storyboard is confirmed, the snapshot has one `userData.pending: true` placeholder per clip, so the project page switches to the editor right away. Each finished narration line and each recorded segment saves `doc.json` and calls `notifyFlowProjectUpdated()`, replacing clips one by one. See `toMt()` in `src/project.ts`.
- **HTML clips with a fixed layout**: `src/visuals.ts` generates 1080×1920 HTML pages for the opening, news pages and closing, and records them with the sandbox's `html-to-video` command. All clips of one story are laid out on one page and recorded once; the snapshot uses `start` / `end` to point each clip at its part of the recording. Stock video sits on a media track below the HTML and shows through a transparent window in the page.
- **Line breaking in code**: `src/lines.ts` breaks headlines and captions by character width and word boundaries (never inside English names, or between numbers and units). The recorded page measures again, and overflows come back to the model as `layout_problems` to shorten.
- **Look before recording**: `pick_media` chooses one visual per clip (article image, stock video or image search) and writes a thumbnail. The model reads every thumbnail, then calls `review_media` with `ok` / `cut` (crop a corner watermark) / `alternative` / `search`. `make_visuals` refuses clips that were not reviewed.
- **Voices**: `src/voices.ts` lists recommended newscaster voices. If the user picked a voice outside the list when creating the project, the agent asks once with `ask_question` before starting. Switching voices first re-voices every clip and only swaps when all succeed (`swapVoice`).
- **Project state injected every turn**: the `UserPromptSubmit` hook in `hooks/hooks.json` calls `inject_context` (platform-only) to give the model progress, cards awaiting a decision, the host name and voice hints.
- **Settings remembered across projects**: host name, per-section column titles and accent color are saved in the user directory (`FLOW_USER_DIR`) and reused for the next issue of the same section. See `src/host.ts`.
- **Two writers, one data file**: tools and web edits write `doc.json` through `update()` (SQLite file lock, re-read under the lock, atomic replace); the runtime agent may also edit the file directly and then call `notify_flow_project_updated`. Unknown fields are kept.
- **Typed tool errors**: `withFlowErrors` in `src/tool-errors.ts` keeps `FlowProjectError` codes and retry advice across the MCP call.

## Run

Install and log in to the hs CLI first; see the [install guide](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/install.en.md).

**Delegate to AI:** open this directory in your coding agent and send it this:

```text
This is the Huasheng Flow example news-brief. Please read README.md and AGENTS.md first and run hs auth status to confirm I am signed in (if not, run hs auth login and give me the sign-in address so I can approve it in my browser). Then run hs flow dev in the background in this directory and give me the printed web URL and hs flow shell command so I can try it in Chrome. Do not send messages on the page for me: one issue costs about 200–225 credits.
```

**Hands-on:** in this directory:

```sh
hs auth login
hs flow dev
```

hs installs dependencies inside a Linux container; you do not need `bun install` on the host to run it. Open the page printed by dev and type a topic, for example 「做一期今天的 AI 新闻」 ("make today's AI news"). When the card appears, pick stories, confirm the column title and host name, and click 「开始制作」 (start). Preview and export in the editor when it finishes. Restart `hs flow dev` after editing source.

For a fully automatic run, type: `做一期今天的 AI 科技资讯快报，你定，全自动做完` ("make today's AI tech brief, you decide, do it all"). Expect one turn with no questions and a 60–90 second video: opening cover, 5 stories (each starting with a "0N / 05" number) and a closing page.

Local checks and packing:

```sh
bun install          # only for local typecheck and tests
bun run typecheck
bun test
# stop hs flow dev first, then:
hs flow pack
```

One issue costs about 200–225 花生米 (platform credits) for a ~70 second video: roughly 100–120 for tools and the rest for the model. The main model and reasoning depth are set in the `model` and `effort` frontmatter of the main agent file [agents/director.md](agents/director.md); the reasoning toggle is `hs-thinking` in [huasheng-flow.json](huasheng-flow.json).

## Adapt it with an AI coding assistant

`AGENTS.md` (included by `CLAUDE.md`) holds the rules for coding assistants.

**Delegate to AI:** give your assistant a brief like this to add a new section:

```text
Add a "sports" section to this Flow: add a sport row to src/sections.ts (column title 「体育资讯快报」, daily window), and in the 「板块」 part of agents/director.md describe what sports news to include and exclude (only results and official announcements; scores name the event and time). Keep the six options of the opening topic question unchanged. Follow the rules in AGENTS.md, and use the SDK version pinned in flow.runtime.json and the docs under node_modules/huasheng-flow-sdk/ as the API reference. Then run bun run typecheck and bun test, run hs flow pack, and tell me how to verify it in hs flow dev. Do not publish.
```

**Hands-on:** add a section row to `src/sections.ts`, describe its rules in the 「板块」 part of `agents/director.md`, then run the checks and pack commands from the "Run" section above.

Other common changes: layout and colors (`src/visuals.ts`), recommended voices (`src/voices.ts`), length and transition-word rules (`LIMITS` and `leadWords` in `src/flow.ts`). When you change a tool's name, inputs or rules, update `agents/director.md` too.

## File map

| Path | Contents |
|---|---|
| `agents/director.md` | The runtime agent's full process: topic question, hands-off mode, section rules, daily / weekly, script, storyboard, voices, picking and reviewing visuals, rendering, edits |
| `skills/storyboard/` | Rules for splitting the script into clips (one sentence per clip, text unchanged) |
| `skills/project-snapshot/` | Snapshot guide and field types (copied from the SDK, owned by this project) |
| `src/flow.ts` | Model tools: `get_project`, `set_host`, `synthesize_voices`, `pick_media`, `review_media`, `make_visuals`, `edit_headline`, `update_clip_text`, `insert_clip`, plus the hook tool `inject_context` |
| `src/news.ts` | News picker card: `check_news`, `save_news`, `get_news`, `decide_news`, `confirm_news` |
| `src/storyboard-card.ts` | Storyboard card: `check_storyboard`, `save_storyboard`, `get_storyboard`, `decide_storyboard`, `confirm_storyboard` |
| `src/provider.ts` | Project data server: `getSnapshot` and web rename |
| `src/project.ts` | `doc.json` shape, locked `update()`, MTProject timeline, narration, media URL check |
| `src/visuals.ts` | Layouts (opening, news page, closing), per-story image pool, stock candidates, one recording per story |
| `src/lines.ts` | Width- and word-aware line breaking for headlines and captions; in-page measurement script |
| `src/sections.ts` | Section table: name, default column title, closing line, default time window |
| `src/voices.ts` | Recommended voices; how user-named and entry-selected voices are detected |
| `src/host.ts` | Host name, column titles per section and accent color, stored in the user directory |
| `src/tool-errors.ts` | `withFlowErrors`: keeps error codes and retry advice |
| `src/project.test.ts` | Unit tests for `mediaUrl` |
| `hooks/hooks.json` | Calls `inject_context` before each turn |
| `scripts/build.ts` | Bundles the servers in `.mcp.json` into single-file `dist/*.js` |
| `flow.pack.json` / `flow.runtime.json` | Pack list; pinned SDK and Runtime versions |
| `DESCRIPTION.md` | Detail page shown to users after publishing (Chinese) |
| `docs/` | Flow cover image, the HTML that renders it, two sample frames |

## Known limitations

- News comes from web search; users should check the facts.
- The agent occasionally misses small watermarks in the corners of article images.
- If the user deliberately picks the site's default voice at project creation, it is treated as no choice: the platform hint does not tell the two apart.
- Changing one sentence or one clip's visual re-records the whole story (same cost; wait time goes from about 5 to about 15 seconds).

## Credits

This Flow was designed and written by **jinghuan**. This repository contains a cleaned-up public version.
