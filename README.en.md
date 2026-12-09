<div align="center">

<img src=".github/assets/banner.en.png" alt="Huasheng Flows" width="100%">

<p></p>

[![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![Examples](https://img.shields.io/badge/examples-2-00a1d6?style=flat-square)](examples)
[![SDK](https://img.shields.io/badge/SDK-0.6-00a1d6?style=flat-square)](reference/sdk)

[简体中文](README.md) · **English**

</div>

---

The official kit for building Huasheng Flows: tutorials, SDK specifications stored per version, runnable example Flows, and shared card components.
**Who it is for:** authors who use [hs](https://github.com/huasheng-labs/huasheng-cli) to build their own Flows and publish them to the Huasheng Flow library, and the coding agents that write code for them. If you only want to make videos with Flows, [huasheng-cli](https://github.com/huasheng-labs/huasheng-cli) is all you need.

## How this relates to huasheng-cli

| | [huasheng-cli](https://github.com/huasheng-labs/huasheng-cli) | huasheng-flows (this repository) |
|---|---|---|
| What it is | The `hs` command-line tool: makes videos and is used to develop Flows | Tutorials, specifications, examples and components for building Flows |
| What it covers | Installing, connecting AI clients, making videos, command reference, `hs flow` commands | How to design and implement a Flow, SDK specifications, example code |
| When it changes | When hs releases a new version | When the SDK releases a new version or practice improves |

This repository does not collect authors' own Flows. Develop your Flow in your own project and publish it to the Huasheng Flow library with `hs flow publish`.

## Start from an example

Each step below can be done two ways: copy the **Delegate to AI** text to your coding agent (DeepSeek Harness, Codex, Claude Code, Cursor and others), or run the **Hands-on** commands yourself.

### 1. Install hs and sign in

**Delegate to AI:** send this to your coding agent:

```text
Please install the Huasheng CLI (hs) and connect it to yourself. Run the command for this system:

macOS / Linux: curl -fsSL https://raw.githubusercontent.com/huasheng-labs/huasheng-cli/main/install.sh | sh
Windows PowerShell: irm https://raw.githubusercontent.com/huasheng-labs/huasheng-cli/main/install.ps1 | iex
Windows CMD: powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/huasheng-labs/huasheng-cli/main/install.ps1 | iex"

Then connect hs to the client you are running in: if you are DeepSeek Harness, install the Huasheng plugin github:huasheng-labs/dsh-huasheng (use plugin_manager install_bundle if you have it, otherwise tell me to enter that address under Plugins → Add plugin in the sidebar) and remind me to restart DeepSeek Harness; in any other client run hs docs read connect and follow it. Tell me if I need to start a new session. Next run hs auth login and give me the sign-in address so I can approve it in my browser. Finally run hs account to check my account and credit balance. Do not create any video or spend credits in this step.
```

**Hands-on:**

macOS / Linux:

```bash
curl -fsSL https://raw.githubusercontent.com/huasheng-labs/huasheng-cli/main/install.sh | sh
hs auth login
```

Windows, in PowerShell:

```powershell
irm https://raw.githubusercontent.com/huasheng-labs/huasheng-cli/main/install.ps1 | iex
hs auth login
```

`hs auth login` opens your browser; approve it there and you are signed in. For npm, updating and uninstalling, see the [install guide](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/install.en.md).

### 2. Clone this repository and run an example

**Delegate to AI:** send this to your coding agent:

```text
Please clone https://github.com/huasheng-labs/huasheng-flows.git into the current directory, go to examples/news-brief and run hs flow dev in the background. The first start downloads a local engine of several hundred MiB; when it is ready, give me the printed web URL and the hs flow shell command so I can try it in Chrome. Do not pass --script and do not send messages on the page for me: creating projects and chatting spends my credits. Stop dev only when I say so.
```

**Hands-on:**

```bash
git clone https://github.com/huasheng-labs/huasheng-flows.git
cd huasheng-flows/examples/news-brief
hs flow dev
```

`hs flow dev` stays in the foreground and opens the local dev page in your default Chrome profile. Give the page a topic, for example "today's AI news". Creating projects and chatting in dev spends account credits; start with a short brief. Press Ctrl-C to stop.

### 3. Turn it into the Flow you want

**Delegate to AI:** open the directory where you keep your Flows in your coding agent and send it this:

```text
I want my own Flow based on examples/news-brief from the huasheng-flows repository: [what video it makes, what the user provides, which step the user approves]. Copy that example directory to [new directory name] (if it exists, stop and ask me) and change name in package.json and huasheng-flow.json to [new name]. Read README.md, AGENTS.md and agents/director.md first, then change agents/ and src/ for my brief.
Work against the SDK version the project pins: check sdkVersion in flow.runtime.json and read node_modules/huasheng-flow-sdk/docs/ and its type declarations (before node_modules exists, read the same version under reference/sdk/ in the huasheng-flows repository); do not guess APIs from memory. When done, run bun run typecheck in the hs flow shell that hs flow dev prints, then stop dev and run hs flow pack. Tell me which files you changed, the check results and how to test it on the dev page. Do not publish, and do not spend credits on a trial run on the page unless I agree.
```

**Hands-on:**

1. Copy the whole `examples/news-brief` (or `examples/tier-list`) directory to a place of your own and change `name` in `package.json` and `huasheng-flow.json`.
2. Follow the [tutorials](docs/README.en.md) to change the instructions in `agents/` and the tools in `src/`. Use the APIs of the SDK version pinned in the project's `flow.runtime.json`; see the [SDK reference](reference/README.en.md).
3. Restart `hs flow dev` to try it. `dev` does not watch files: stop it and start it again after editing source.
4. Stop dev and run `hs flow pack` to check the package. When you are ready, publish it as described in [Publishing](docs/publishing.en.md).

To start from the smallest starter instead, use `hs flow init`; see [Build your first Flow](docs/quickstart.en.md).

## Contents

### Tutorials (docs/)

| Page | Covers |
|---|---|
| [Tutorial index and learning path](docs/README.en.md) | Where to start reading |
| [Build your first Flow](docs/quickstart.en.md) | Run the starter, change instructions, preview, pack |
| [Flow concepts](docs/concepts.en.md) · [The project](docs/project.en.md) | How a Flow connects to Huasheng, what each file does |
| [Project snapshot](docs/snapshot.en.md) · [Tools](docs/tools.en.md) | Timeline, progressive output, captions; narration, footage, generation, upload |
| [Cards](docs/gui.en.md) · [Card design guide](docs/card-design.en.md) · [Shared components](docs/shared-components.en.md) | Collecting user decisions in the conversation |
| [Platform rules](docs/platform-rules.en.md) · [Best practices](docs/best-practices.en.md) · [Debugging](docs/debugging.en.md) | Limits, recommended practice, troubleshooting |
| [Publishing](docs/publishing.en.md) · [Upgrading](docs/upgrading.en.md) | Detail page, review, versions; upgrading the SDK |

### SDK reference (reference/)

The [SDK reference](reference/README.en.md) stores the author handbook, plugin specification, snapshot contract and type declarations that ship with each SDK version. They are generated from the SDK and read-only. Read the version your project pins in `flow.runtime.json`.

### Example Flows (examples/)

| Example | What it shows |
|---|---|
| [Tier-list ranking video](examples/tier-list/) | Tier-list ranking videos from a script, a voiceover or a topic: an image-picker card (MCP Apps), the voice-picker component, HTML recorded to video, in-browser cutout, progressive snapshots, credit balance checks, and a hook that guards generated files |
| [News brief](examples/news-brief/) | Turns a topic's news of the day into a ~1-minute vertical brief: news and storyboard cards (checked before they are shown), fixed-layout HTML frames, progressive snapshots, recommended voices, and settings remembered across projects |

### Shared components (packages/)

| Package | Purpose |
|---|---|
| [voice-picker](packages/voice-picker/) | Voice picker card: public and cloned voices, audition, confirmation |

See [Using shared components](docs/shared-components.en.md) for how to use them.

## Feedback

- Problems with the tutorials, specifications, examples or components: [open an issue](https://github.com/huasheng-labs/huasheng-flows/issues) in this repository, naming the page or directory, what you expected and what you found.
- Problems with the `hs` command itself: report them in [huasheng-cli issues](https://github.com/huasheng-labs/huasheng-cli/issues).
- To change docs or examples, see the [contributing guide](CONTRIBUTING.en.md).

Do not paste credentials, signed media URLs or user data into an issue.

## License

The tutorials, example Flows and shared components in this repository are released under the [MIT License](LICENSE). Copy, modify and use them in your own Flows, including commercially.
