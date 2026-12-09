# Build your first Flow

[简体中文](quickstart.md) · **English**

A Flow is a program: its own agent, tools and editor integration, running on Huasheng. This page gets
a starter running locally. Everything after that (the project layout, the SDK, publishing) is in
the pages linked at the bottom.

**Hands-on:** create the starter, put the three-sentence, three-shot, approval-before-narration rule in the active director instructions, then follow the preview and packaging checks below. No coding assistant is required.

**Delegate the whole build:** [connect your assistant](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/connect.en.md), choose a writable workspace and send it this together with the [development brief](#give-your-coding-agent-a-brief) below. You don't need to run the initialization commands first:

```text
Please create a Flow here with hs flow init science-video (if science-video already exists, inspect it without overwriting it), then adapt the starter to the science brief that follows. Work against the SDK version the project pins: check sdkVersion in flow.runtime.json and read node_modules/huasheng-flow-sdk/docs/ and its type declarations; do not guess APIs from memory. When done, run bun run typecheck in the hs flow shell that hs flow dev prints, then stop dev and run hs flow pack. Return the project path, check results and preview instructions. Without my approval, do not spend credits on a trial run on the page and do not publish.
```

Each step on this page also has its own **Delegate to AI** and **Hands-on** instructions if you prefer to go one step at a time.

## What you need

- hs, installed and signed in ([install](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/install.en.md))
- Desktop Google Chrome. Other browsers are not supported for local development.
- macOS 13 or later, or Windows x64 with WSL 2. Intel Macs are supported, but full local Flow
  development has not yet been verified on Intel hardware.

## Create the starter

**Delegate to AI:** open the directory where you want the source in your coding agent and send it this:

```text
Please run hs version and hs auth status first to confirm hs is installed and signed in; if not signed in, run hs auth login and give me the sign-in address so I can approve it in my browser. Then run hs flow init science-video in the current directory to create a Flow starter; if science-video already exists, stop and tell me instead of overwriting it. When done, tell me the project path and the sdkVersion in flow.runtime.json. Do not start hs flow dev yet.
```

**Hands-on:** in the macOS terminal or Windows PowerShell, go to the directory where you want the source:

```bash
hs version
hs auth login
hs flow init science-video
cd science-video
```

`init` creates a narrated-video starter and installs its dependencies; `flow.runtime.json` pins the SDK and Runtime versions. For a minimal skeleton without the narration flow, add `--template blank`. Preview it unchanged, edit it by hand, or try the following change with a coding agent.

To start from a more complete Flow instead, clone this repository, enter one of the example directories under [`examples/`](../examples/) and run `hs flow dev` there. This page keeps using the `init` starter because its change is the smallest and easiest to check.

## Give your coding agent a brief

**Delegate to AI:** open `science-video` in your coding agent and paste this there, **not** into the Huasheng video chat:

```text
Adapt this starter for short science explainers. When I give you a science question and ask you to write the script, draft exactly three sentences: an observation, its explanation, and an everyday example. Put each sentence in its own shot on the storyboard card. If I supply a finished script instead, keep it verbatim. Wait for approval before producing audio or pictures.

Read settings.json and edit the active director instructions in both languages. Reuse the existing card and tools. For SDK questions use the version pinned in flow.runtime.json and the docs and type declarations under node_modules/huasheng-flow-sdk/, not a newer version online, and do not guess APIs from memory. When done, run bun run typecheck in the hs flow shell that hs flow dev prints, then stop dev and run hs flow pack. Show me the files you changed, the check results and how to check the result. Do not start a paid run, upgrade, or publish.
```

**Hands-on:** open `settings.json` to see which main agent it selects (`agents/director.md` in the starter) and write the same rule into those instructions: draft exactly three sentences (observation, explanation, everyday example), one shot per sentence, keep a finished script verbatim, and produce narration and pictures only after the user approves the storyboard card. No new tool or dependency is needed. Then preview and check it as described in the next two sections.

## Try the Flow in a local dev preview

**Delegate to AI:** send this to your coding agent:

```text
Please run hs flow dev in the background in science-video. When it is ready, send me the printed web URL and the hs flow shell command so I can try it in Chrome. Do not pass --script and do not send messages on the page for me: creating projects and chatting spends my credits. Stop it only when I say so.
```

**Hands-on:** from the starter directory, run:

```bash
hs flow dev
```

`dev` stays in the foreground and opens the Huasheng development page for a new project in your default Chrome profile. Allow local network access if Chrome asks. To use another profile, pass `--no-open` and open the printed Web URL yourself. Creating a project and chatting in dev spends account credits; use a short script.

Now give the **Flow running on the page** a video brief:

```text
Why do we see lightning before we hear thunder? Write the script for a short landscape video and let me approve it before production.
```

With the change above, look for **three shots** on the card. Read them in order: what we observe, why it happens, and an everyday example. The Flow should wait here, without starting narration. If you choose to continue, approve the card: pending shots should appear in the editor, then fill with narration and pictures. Play the result and check the narration against the approved draft.

## Check your changes

**Delegate to AI:** send this to your coding agent:

```text
Please check the changes in science-video: run bun run typecheck in the hs flow shell command printed by the running hs flow dev. Fix any error in the source directory on the computer (not in the shell's copy), restart dev and check again. When it passes, stop dev, run hs flow pack in the source directory and report the file list and findings. Do not publish.
```

**Hands-on:** while dev is running, copy its printed `hs flow shell <session-id>` command into another terminal and run `bun run typecheck` in that shell. Edit the source on your computer, not in the shell. `dev` builds once and runs a frozen copy: after an edit, stop it with Ctrl-C and restart it before testing the new behavior.

When finished, stop dev and run `hs flow pack` in the source directory. Inspect the file list and any findings. Packaging does not publish the Flow or prove that its storyboard works.

The first start downloads a reusable local engine (several hundred MiB). Source stays in `science-video`; hs keeps its own data under `~/.hs`.

## Where to go next

| You want to | Read |
|---|---|
| Understand the project layout and what each file does | [The project](project.en.md) |
| Show progress, subtitles and the result in the web page | [Project snapshot](snapshot.en.md) |
| Add tools the agent can call | [Tools](tools.en.md) |
| Find out why something failed | [Debugging](debugging.en.md) |
| Publish the Flow so others can use it | [Publishing](publishing.en.md) |
| Look up an SDK type or field | [SDK reference](../reference/README.en.md) |
| See how a complete Flow is organized | [Example Flows](../examples/) |
