# Flow development tutorials

[简体中文](README.md) · **English**

These pages cover the craft of building a Flow: how to organize the project, deliver snapshots, build cards and check a release. They apply to the current SDK and hs; for the exact definition of a field or a command, the [SDK reference](../reference/README.en.md) and the hs [command reference](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/reference/cli.en.md) are authoritative.

Every page offers two routes: **Delegate to AI** is a brief you can copy to a coding agent (DeepSeek Harness, Codex, Claude Code, Cursor and others), and **Hands-on** gives the complete manual steps and how to check the result. The briefs tell the agent to work against the SDK version the project pins, type-check and pack, and stop for your approval before publishing, making a Flow public or spending credits.

## Learning path

Building your first Flow? Read in this order:

| Step | Page | What you can do afterwards |
|---|---|---|
| 1 | [Build your first Flow](quickstart.en.md) | Run the starter locally, change one director instruction, preview and pack |
| 2 | [Flow concepts](concepts.en.md) | Tell apart the Flow calling Huasheng and Huasheng calling the Flow, and know who refreshes the page |
| 3 | [The project](project.en.md) | Know what each file does, what gets packaged and how to add dependencies |
| 4 | [Project snapshot](snapshot.en.md) | Deliver a valid timeline, with progressive output and captions |
| 5 | [Tools](tools.en.md) | Call narration, footage, generation and upload, and handle media URLs correctly |
| 6 | [Let a user confirm a plan with a card](gui.en.md) | Collect decisions with a card in the conversation and keep them after reload |
| 7 | [Publishing](publishing.en.md) | Check the package, write the detail page, publish and manage versions |

## Browse by topic

| Topic | Page |
|---|---|
| How cards and pages look | [Card and page design guide](card-design.en.md) |
| Reuse a ready-made card interaction | [Using shared components](shared-components.en.md) |
| Timeouts, packages, error codes and other platform limits | [Platform rules and limits](platform-rules.en.md) |
| Checks before spending credits, tool design | [Best practices](best-practices.en.md) |
| Logs, the dev shell, common errors | [Debugging](debugging.en.md) |
| Upgrade the SDK a project pins | [Upgrading a Flow project](upgrading.en.md) |
| Card code you can copy | [Title card example](snippets/title-card.ts) |

## More resources

| Resource | What it holds |
|---|---|
| [SDK reference](../reference/README.en.md) | Specifications and type declarations stored per SDK version, read-only |
| [Example Flows](../examples/) | Complete Flows you can run and adapt |
| [Shared components](../packages/) | Card components installed from git tags |
| [huasheng-cli docs](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/overview.en.md) | Installing hs, connecting AI clients, making videos and the command reference |
