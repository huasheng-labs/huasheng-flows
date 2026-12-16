# Prepare your Flow for publication

[简体中文](publishing.md) · **English**

Check that someone else can finish a video with your Flow. Packing checks the files. Submitting for review and making the Flow public are separate decisions.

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

Write for the user: what to provide, what they get, how long it takes, roughly how many credits it costs, and what it does not support. Installation, debugging and source layout belong in `README.md`, not on the detail page. The template from `hs flow init` starts with a `<!-- hs:description-template -->` marker; delete it when you are done. Keep screenshots and sample videos in a directory that is not packaged, such as `docs/`; when you reference them by relative path, hs uploads them and replaces the path with an https URL before publishing. Size limits and supported formats are in the author handbook for the version your project pins (for 0.6.28, "Detail page" in section 8 of [DEVELOPMENT.en.md](https://github.com/huasheng-labs/huasheng-flows/blob/main/reference/sdk/0.6.28/DEVELOPMENT.en.md)); `hs help flow-description` shows them too.

Make the name say what kind of video the Flow makes, make the summary one sentence on who it is for and what it does, and use a real frame of output as the cover. The [AI news video example](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples/news-brief/) includes a detail page you can compare against.

When the agent returns a draft, read it as a first-time user and check that you have seen every claim happen in dev.

## Verify with different inputs

- Try two different inputs. Revise a draft and reopen a project. An obsolete card must not restart production.
- Compare the preview and export with the approved script. Agree on a trial budget before creating a project, chatting or producing media.
- Separate build checks from behavior you tested and list anything still unverified.

## After submission

Check `hs version` and use the [publishing guide](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/flows/publishing.en.md) to submit and track the review. Resubmitting just to check progress can replace a pending version. If a public version already exists, [check which version you test](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/flows/publishing.en.md#test-a-video-with-your-own-flow) before [making it public](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/flows/publishing.en.md). For stages, permissions and options, read `hs docs read flows/publishing --lang en` in your installed hs.
