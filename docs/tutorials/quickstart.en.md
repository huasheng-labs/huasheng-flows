# Build your first Flow

[简体中文](quickstart.md) · **English**

Build a science series you can run with a different question each time. The Flow drafts three sentences covering an observation, an explanation and an everyday example. Each gets one shot. The user reviews the storyboard before narration and visuals begin. If the user supplies a final script, the Flow keeps it verbatim.

Keep the default starter's card and tools. Edit only the director instructions, then change the question to see whether the rule holds.

## What you need

- [Install hs](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/install.en.md) on macOS 13 or later, or Windows x64 with WSL 2. Intel Macs are supported, though the full workflow has yet to be verified on Intel hardware.
- Use desktop Google Chrome and an empty writable directory. First use downloads a reusable local engine of several hundred MiB. hs stores its data under `~/.hs` by default.
- **Creating a project and chatting on the dev page cost account credits.** Narration and generated visuals can incur further charges. To inspect the source only, stop after editing the instructions.

Choose [a coding assistant](#give-your-coding-agent-a-brief) or [the hands-on path](#create-the-starter). Take one path, then [try the Flow](#try-the-flow-in-a-local-dev-preview).

## Give your coding agent a brief

[Connect your assistant](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/connect.en.md) and open an empty directory where it may write files. Send this entire block to your **coding assistant**. It starts by creating the project. Approve sign-in yourself.

```text
Build a Huasheng science Flow in this directory. Check hs version and hs auth status first. If signed out, run hs auth login and give me the link so I can approve it. Create the starter with hs flow init science-video. Stop if science-video already exists and leave its files intact.
Find the active director through settings.json and update both the English and Chinese writing instructions. When asked to write a science explainer, draft three short, complete sentences covering an observation, the reason and an everyday example. Give each sentence its own shot. Keep any supplied final script verbatim. In both cases, show the storyboard and wait for approval before making narration and visuals. Reuse the card and tools.
Check the SDK pin in flow.runtime.json and the matching docs and types in node_modules/huasheng-flow-sdk/. Look in node_modules/huasheng-flow-sdk/docs/ for the manuals. Return the source path, changes and versions first. Do not run a trial, spend credits, upgrade or publish without my approval.
Once I approve the preview, run hs flow dev in science-video without --script and give me the web URL and printed shell command. I will test in the browser. Run bun run typecheck in the matching hs flow shell. After I finish testing, stop this dev session and run hs flow pack in the source directory. Report the file list, warnings and anything still unverified.
```

Once the assistant gives you the URL, go to [the preview](#try-the-flow-in-a-local-dev-preview). If the assistant only edited the instructions, the next section ends with the command to start a preview.

## Create the starter

**Hands-on** users can run the commands below in a terminal or PowerShell in the empty directory. If `hs auth status` reports that you are signed out, run `hs auth login` and approve sign-in in your browser before creating the project.

```bash
hs version
hs auth status
```

```bash
hs flow init science-video
cd science-video
```

`init` creates a narrated-video starter, installs dependencies and pins the SDK and Runtime in `flow.runtime.json`. A minimal skeleton is available with `--template blank`. Use the default starter for this lesson.

Open `settings.json`. The default `"agent": "director"` selects `agents/director.md`. Find the step that permits drafting a script. Update the corresponding English and Chinese instructions, keeping the existing approval, balance and production steps.

```text
When asked to write a science explainer, draft three short, complete sentences covering an observation, the reason and an everyday example. Give each sentence its own shot. Keep any supplied final script verbatim. In both cases, show the storyboard and wait for approval before making narration and visuals.
```

When ready to try it, run this in the source directory and leave the terminal open.

```bash
hs flow dev
```

## Try the Flow in a local dev preview

`dev` prints a session ID, a web URL and a shell command. It opens the dev page in your default Chrome profile. For another profile, pass `--no-open` and open the printed URL yourself in Chrome. Allow local network access if prompted.

Now send the question to the **Flow on the Huasheng dev page**. Leave the number of sentences out of the question. Try the first row, then the others only if you want to spend the additional credits. Use a fresh project for each input. End the previous test, restart `hs flow dev` and open the new URL.

| Test | Input to the Flow | Expected result |
| --- | --- | --- |
| Apply the rule | Why do we see lightning before we hear thunder? Write a science voiceover. | Three sentences in three shots on the card, in order from observation through explanation to example. Wait for approval. |
| Change the topic | Why does ice float on water? Write a science voiceover. | New content with the same structure and approval step. |
| Honor a final script | Make a video from this final script. “The ice on the table slowly melted. A little puddle formed at the bottom of the glass.” | Keep both sentences verbatim and wait for approval. |

Approve the card only when you want production to continue. The editor should show pending shots, then add narration and visuals as they arrive. Play the preview and compare the narration with the approved draft.

## Check your changes

1. Keep `dev` running. Paste its complete `hs flow shell <session-id>` command into another terminal, run `bun run typecheck` there, then exit the shell.
2. Fix errors in the source directory on your computer. `dev` runs a copy built at startup. Stop this session with Ctrl-C and restart it to test changes.
3. When done, stop this `dev` session. Run `hs flow pack` in the `science-video` source directory, check that the updated director file is listed and inspect `findings`. If the detail page is still a template, complete it using the [publishing guide](../guides/publishing.en.md) before submitting.

Record the engineering checks and browser tests separately. Packaging leaves the Flow unpublished. If you skipped production, mark the actual narration and visuals as unverified. If only long or short sentences produce unexpected shot counts, check how `skills/storyboard/SKILL.md` splits long sentences or merges short ones.

## Where to go next

- [Turn your own series into rules](../concepts/design.en.md) and decide what to enforce in code.
- [Trace a storyboard confirmation](../concepts/concepts.en.md) or [explore the project](../concepts/project.en.md).
- [Troubleshoot development](../guides/debugging.en.md) or [look up your SDK version](../../reference/README.en.md).
- [Browse complete examples](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples) or [return to the developer guide](../README.en.md).
