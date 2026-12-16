# Flow developer handbook

[简体中文](README.md) · **English**

**[Build your first Flow](tutorials/quickstart.en.md)** Start in an empty directory, change a director instruction, test the behavior and inspect the package. Then look up just the material you need.

## Understand a Flow

1. [Design a series](concepts/design.en.md) — Which rules hold for every episode? What does the user decide?
2. [How a Flow runs](concepts/concepts.en.md) — Who does what between a message and the first scene in the editor?
3. [Project structure and data](concepts/project.en.md) — Where do instructions, tools, project files and user preferences belong?

## What should change for the user?

| Task | Guide | Check |
|---|---|---|
| Approve or revise a plan in chat | [Cards](guides/gui.en.md) · [Card design](guides/card-design.en.md) | A choice survives reload. An old card cannot overwrite a new draft. |
| Choose a voice, audition it and narrate | [Reuse the picker](guides/shared-components.en.md) · [Narration](guides/narration.en.md) | Missing samples never trigger unrequested synthesis. Scenes follow actual audio durations. |
| Find, generate or upload footage | [Media and HTML recording](guides/media.en.md) | Check the source, preview and exported frames. |
| Add a capability to the director | [Tools](guides/tools.en.md) · [Balance, errors and progress](guides/best-practices.en.md) | Simulate low credits and failed lookups. Check for unintended paid calls. |
| Show work as scenes complete | [Snapshots and the timeline](guides/snapshot.en.md) | Scene one can finish while scene two is still pending. |
| Seek by transcript without duplicate captions | [Captions and transcripts](guides/subtitles.en.md) | Check preview and export, then edit a line and check sync again. |

## Verify and deliver

[Troubleshooting](guides/debugging.en.md) · [Platform limits](guides/platform-rules.en.md) · [Package and detail page](guides/publishing.en.md) · [Assess an upgrade](guides/upgrading.en.md)

[Study examples and source](examples/README.en.md) · [Look up SDK contracts by version](../reference/README.en.md) · [Look up commands and review behavior](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/flows.en.md)
