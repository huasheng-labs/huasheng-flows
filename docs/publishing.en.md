# Publishing

[简体中文](publishing.md) · **English**

Publishing adds a Flow to the Huasheng Flow library so others can make videos with it. This page covers what to get right before you publish: what goes into the package, the detail page, the name and cover, and what review and versions mean for the people who use your Flow. For every option of each command, see the hs [command reference](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/reference/cli.en.md#flows).

## Pack and check

**Delegate to AI:** open the Flow project in your coding agent and send it this:

```text
Please run a pre-publish check: stop hs flow dev for this project and run hs flow pack --json. Report the complete file list and findings, match each entrypoint in .mcp.json to a file in the archive, and flag paths that look like private media, credentials or test project data (list the paths only, do not print their contents). If you are unsure of the steps, run hs docs read flows/publishing first. Stop there; do not publish.
```

**Hands-on:** stop dev sessions and pack:

```bash
hs flow pack
```

`pack` prints its checks and the package contents. Make sure no credentials, user data, project data or private footage is included. It also checks that `DESCRIPTION.md` exists and is not still the template. An error-level finding fails pack with `FLOW_PACK_INVALID`; fix what `findings` lists and pack again.

A check is not a release approval. Review the agent's list of suspect paths and warnings yourself. A clean package is not a listed Flow.

## Write the detail page

The body of a Flow's detail page on Huasheng is the `DESCRIPTION.md` at the project root. Everything before the first “How to use” style heading is shown as the description; everything after it is shown as usage. Without this file, users can only guess what the Flow does from the cover and a one-line summary.

**Delegate to AI:** send this to your coding agent:

```text
Please write DESCRIPTION.md for this Flow: run hs help flow-description first for the format rules, then read agents/ and src/ and write it for users under "What it does, Examples, How to use, Notes". Only state times and credits I measured in dev; mark anything unmeasured and ask me. Leave out installation and source layout, delete the template marker, and run hs flow pack to confirm there are no detail page warnings. Do not publish.
```

**Hands-on:** write it in the recommended structure:

```markdown
# Flow name
> One line: what video it makes and who it is for

## What it does
- Input: what the user provides (script, topic, footage...)
- Output: aspect ratio, rough length, style, narration and captions or not
- Good for: situations and audiences

## Examples
![Screenshot of a finished video](docs/sample.png)

## How to use
1. Create a project with this Flow and enter...
2. Confirm the storyboard, the voice...
3. When it finishes, preview, adjust and export in the editor

## Notes
- Rough time and credits, what is not supported, known limits
```

Write for the user: what to provide, what they get, how long it takes, roughly how many credits it costs, and what it does not support. Installation, debugging and source layout belong in `README.md`, not on the detail page. The template from `hs flow init` starts with a `<!-- hs:description-template -->` marker; delete it when you are done. Keep screenshots and sample videos in a directory that is not packaged, such as `docs/`; when you reference them by relative path, hs uploads them and replaces the path with an https URL before publishing. Size limits and supported formats are in the author handbook for the version your project pins (for 0.6.26, "Detail page" in section 8 of [DEVELOPMENT.en.md](../reference/sdk/0.6.26/DEVELOPMENT.en.md)); `hs help flow-description` shows them too.

Make the name say what kind of video the Flow makes, make the summary one sentence on who it is for and what it does, and use a real frame of output as the cover. The [AI news video example](../examples/news-brief/) includes a detail page you can compare against.

When the agent returns a draft, read it as a first-time user and check that you have seen every claim happen in dev.

## Publish and review

After submission the version goes through machine review (`reviewing`), then through human review if it needs one, and finally it is either public or kept to you. If it is rejected (`rejected`), `review_reason` says why.

| `stage` | What it means | Who can use it |
|---|---|---|
| `reviewing` | Machine review is checking the package | Nobody |
| `self-only` | Passed review, and you did not ask for automatic release | You alone |
| `staged` | Passed review, waiting for Huasheng to approve it for the website | Nobody until it is public |
| `listed` | Public | Everyone |
| `rejected` | Did not pass review | Nobody |

**Test with the default self-only version.** Publish without `--auto-release` and the version that passes is a real version only you can see: make a video with it, check the result, then make it public.

### First publication

**Delegate to AI:** publishing needs your own go-ahead. Once you have settled the name, summary and cover, send this to your coding agent:

```text
I approve publishing this Flow as a self-only version; do not add --auto-release. Name: [name, 1–10 characters]. Summary: [one-line summary]. Cover: [cover image path or https URL]. First stop hs flow dev and run hs flow pack to confirm there are no errors or detail page warnings, then run hs flow publish --cover [cover] --name "[name]" --summary "[summary]". Tell me the flow_id, version_code and stage; if stage is reviewing, run hs flow publish --resume a few minutes later to follow it. If it is rejected, give me review_reason verbatim. Do not run hs flow release.
```

**Hands-on:**

```bash
hs flow publish --cover ./cover.png --name "Science in a minute" --summary "A one-minute narrated explainer from your script"
```

The first publication needs a cover, a name and a summary. `publish` packs again and submits `DESCRIPTION.md` as the detail page. It returns the Flow ID (`flow_id`), the version number (`version_code`) and the `stage`.

If it returns `reviewing`, run `hs flow publish --resume` later to follow the review; it does not pack, upload or submit again. `hs flow show <id>` or `hs flow ls --mine` shows the state of your Flows.

### Test a video with the self-only version

**Delegate to AI:** this step spends credits. Send this to your coding agent:

```text
Please make a test video with my self-only Flow [Flow ID]: first run hs flow show [Flow ID] to confirm the version passed review, then run hs account and tell me my balance. Only after I agree, run hs make --flow [Flow ID] --script "[a one-line test brief]" --out ./test.mp4. When it finishes, tell me the project ID, the video file path and what it actually cost. Do not make the Flow public.
```

**Hands-on:**

```bash
hs make --flow 123 --script "Three facts about West Lake" --out ./test.mp4
```

While the Flow has no public version, `hs make --flow <id>` creates the project with the self-only version. Once the Flow is public and you are testing its next version, it still uses the public version, so the entry other people use never switches to an untested version; test a new version with `hs flow dev`.

### Make it public

**Delegate to AI:** once public, everyone on the website can use it. When you have decided to make it public, send this to your coding agent:

```text
I approve making Flow [Flow ID] public. Please run hs flow release [Flow ID] and tell me the returned version_code, stage and live_on_website. If it reports FLOW_NOTHING_TO_RELEASE or FLOW_RELEASE_STALE, stop, run hs flow show [Flow ID] and give me the current state; do not publish again.
```

**Hands-on:**

```bash
hs flow release 123
```

`release` turns the self-only version into the public one; only the author can do it. To go public as soon as review passes and skip this step, add `--auto-release` when you publish, the first time or later:

```bash
hs flow publish --cover ./cover.png --name "Science in a minute" --summary "A one-minute narrated explainer from your script" --auto-release
```

A version published with `--auto-release` can stop at `staged` after review, waiting for Huasheng to approve it. The commands to check progress, resume an upload and see the state of your Flows are in the [command reference](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/reference/cli.en.md#flows).

## Versions

Running `hs flow publish` again from the same directory adds a new version of the same Flow, and the new version goes through review too. The previous version stays live until the new one goes public: when you run `hs flow release`, or as soon as it passes review if you published with `--auto-release`. Users' existing projects keep running the version they were created with, and new projects get the latest live version. So when you change your data format, make sure old projects still open as they were.

### Publish again

**Delegate to AI:** once you have decided to publish a new version, send this to your coding agent:

```text
I approve publishing a new version of this Flow, kept self-only; do not add --auto-release. First run bun run typecheck in the hs flow shell printed by hs flow dev; when it passes, stop dev and run hs flow pack to confirm there are no errors. Then run hs flow publish --changelog "[what changed]". Tell me the flow_id, version_code and stage; while it is reviewing, follow it with hs flow publish --resume. Do not run hs flow release.
```

**Hands-on:**

```bash
hs flow publish --changelog "Storyboard card gets a Needs changes option"
```

hs reuses the Flow ID saved for this directory; `--id <flow_id>` picks one explicitly. Later publications do not need the cover, name or summary again. Only one version of a Flow is reviewed at a time: while the previous one is still in review you get `FLOW_REVIEW_IN_PROGRESS`, so follow it with `hs flow publish --resume` first. The new version is self-only after review as well; run `hs flow release <id>` when you are happy.

### Change only the name, summary, cover or detail page

**Delegate to AI:** send this to your coding agent:

```text
Please update only the display content of Flow [Flow ID], without code changes: [the new name, summary, cover or detail page]. For the detail page, edit DESCRIPTION.md and run hs flow edit [Flow ID] --description DESCRIPTION.md; for the name, summary or cover use --name, --summary or --cover. Show me what you are about to submit and wait for my approval before running it. Then tell me the version_code and stage.
```

**Hands-on:**

```bash
hs flow edit 123 --description DESCRIPTION.md
hs flow edit 123 --summary "A one-minute narrated explainer from your script"
```

`hs flow edit` submits a content-only version, which is also reviewed. `hs flow fields` lists the other display fields you can fill, and `--field <key>=<value>` submits them. `hs flow rm` deletes a Flow permanently and cannot be undone; do not use it to take a Flow down temporarily.

## Where to go next

| You want to | Read |
|---|---|
| Understand the project layout | [The project](project.en.md) |
| Show progress and the result | [Project snapshot](snapshot.en.md) |
| Add tools the agent can call | [Tools](tools.en.md) |
| Find out why something failed | [Debugging](debugging.en.md) |
| Upgrade the SDK after publishing | [Upgrading a Flow project](upgrading.en.md) |
