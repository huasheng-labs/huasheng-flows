# Upgrading a Flow project

[简体中文](upgrading.md) · **English**

Each Flow project pins its own SDK and Runtime versions in `flow.runtime.json`. [Updating hs](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/install.en.md#update) does not change them; whether and when to upgrade is a decision you make per project.

## Check first, then decide

**Delegate to AI:** open the Flow project in your coding agent and send it this:

```text
Please check whether this Flow project should upgrade its SDK: run hs flow upgrade --check --json and tell me the pinned sdkVersion, the target version, and whether each release in between changes the SDK API. Go through every migration note, find the affected calls in our source (file and location), explain why the others do not apply, and list regression checks for the affected behavior. You can compare the specifications of both versions under https://github.com/huasheng-labs/huasheng-flows/tree/main/reference/sdk. This step is read-only: do not run hs flow upgrade and do not change dependencies.
```

**Hands-on:** in the Flow directory, compare the versions your project pins against those recommended by your installed hs:

```bash
hs flow upgrade --check
```

This starts no engine and changes no project files. The report tells you whether the project is up to date and flags changes that may require code edits. For the command's other options, such as JSON output for scripts, see the hs [command reference](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/reference/cli.en.md#flows).

Expect the agent to return file locations and behaviors to retest, not just two version numbers. The [SDK reference](../../reference/README.en.md) keeps each version's specifications in its own directory, so you can compare the same section across two versions.

## Upgrade and verify

**Delegate to AI:** once you have decided to upgrade, send this to your coding agent:

```text
I approve upgrading this project to the SDK version hs recommends. First confirm all changes are saved (if this is a git repository, show me git status), stop every hs flow dev for this project, then run hs flow upgrade. If validation fails, fix the source as reported and retry; do not edit flow.runtime.json by hand. After it succeeds, update the code affected by the migration notes using the newly installed node_modules/huasheng-flow-sdk/docs/ and type declarations, run bun run typecheck in the hs flow shell printed by hs flow dev, then stop dev and run hs flow pack. Tell me the new sdkVersion, the files you changed, the check results and the behaviors to retest on the dev page. Do not publish.
```

**Hands-on:** if you want the update, save your work and stop every `hs flow dev` session for this project. Then run:

```bash
hs flow upgrade
```

hs installs dependencies, type-checks, builds and loads the plugin in a temporary copy. It updates the project files only after validation succeeds. To move to a supported version other than the recommended one, add `--to <sdk-version>`. If validation fails, fix the reported issue and retry. After upgrading, verify any changed signatures against the newly installed SDK declarations.

Run `hs flow dev` and test the Flow on the page. Stop the session, then run `hs flow pack` to verify the package. A local upgrade does not publish anything; [publish a new Flow version](publishing.en.md) when you are ready.
