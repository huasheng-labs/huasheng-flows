# Flow SDK reference

[简体中文](README.md) · **English**

This directory holds the specifications and type declarations that ship with the Flow SDK, one directory per SDK version. The files are generated from the SDK release archive and are **read-only**: if you find a mistake, open an issue; fixes arrive with a new SDK release rather than as edits here. Tutorials and recommended practice are in [docs/](../docs/README.en.md).

## Read the version your project pins

A Flow project pins `sdkVersion` and `runtimeVersion` in `flow.runtime.json`. Updating hs does not change them. Read the documentation for that version:

- The same documents are already in your project, under `node_modules/huasheng-flow-sdk/docs/`. Follow the package manifest's `types` entry for the declarations; the released SDK uses `dist/index.d.ts`, `dist/project-snapshot.d.ts` and `dist/mt-project.d.ts`.
- This directory keeps only some versions. If your pinned version is not in the table below, the copy in your project's `node_modules` is authoritative. Do not write an older project against a newer specification.
- To change versions, see [Upgrading a Flow project](../docs/upgrading.en.md).

When asking a coding assistant to add a capability, request the installed SDK version, the declaration it will call, and the file it plans to change. For example, before adding narration, have it show where the voice and audio duration come from. A proposed signature is not evidence; check it against the installed declaration and type-check the implementation.

**Delegate to AI:** put this in front of your brief so the agent reads the specification of the pinned version:

```text
Before changing anything, read the SDK specification this project pins: check sdkVersion in flow.runtime.json and read DEVELOPMENT.en.md, PLUGIN-SPEC.en.md and PROJECT-SNAPSHOT.en.md under node_modules/huasheng-flow-sdk/docs/, plus the type declarations the package manifest's types entry points to. Before node_modules exists, read the same version under https://github.com/huasheng-labs/huasheng-flows/tree/main/reference/sdk. Do not guess APIs from memory or from newer docs. Before you start editing, tell me the SDK version, the declarations you will call (file and line) and the files you will change.
```

**Hands-on:** open `flow.runtime.json`, note `sdkVersion`, and read the specification under `node_modules/huasheng-flow-sdk/docs/` or in the matching version directory in the table below; look up function signatures in `index.d.ts`.

## Versions

| SDK version | Runtime version | Directory |
|---|---|---|
| 0.6.28 | 0.2.0-preview.42 | [sdk/0.6.28/](sdk/0.6.28/) |
| 0.6.26 | 0.2.0-preview.40 | [sdk/0.6.26/](sdk/0.6.26/) |
| 0.6.24 | 0.2.0-preview.38 | [sdk/0.6.24/](sdk/0.6.24/) |

## What each version contains

| Task | Reference (0.6.28 as the example) |
|---|---|
| Build and test a Flow | [Author handbook](sdk/0.6.28/DEVELOPMENT.en.md) · [中文](sdk/0.6.28/DEVELOPMENT.md) |
| Implement plugin tools and resources | [Plugin specification](sdk/0.6.28/PLUGIN-SPEC.en.md) · [中文](sdk/0.6.28/PLUGIN-SPEC.md) |
| Describe the video in the editor | [Snapshot contract](sdk/0.6.28/PROJECT-SNAPSHOT.en.md) · [中文](sdk/0.6.28/PROJECT-SNAPSHOT.md) |
| Look up SDK function signatures | [index.d.ts](sdk/0.6.28/index.d.ts) · [project-snapshot.d.ts](sdk/0.6.28/project-snapshot.d.ts) · [mt-project.d.ts](sdk/0.6.28/mt-project.d.ts) |

Metadata files:

- [source.json](sdk/0.6.28/source.json): the SDK archive's source commit, version, download URL and the SHA-256 of each file.
- `translations.json` (0.6.24 only): in 0.6.24, `PLUGIN-SPEC.en.md` and `PROJECT-SNAPSHOT.en.md` were not in the SDK archive and are translations of the pinned Chinese originals; this file records them. From 0.6.28 every English document ships in the SDK archive.
- [public-links.json](sdk/0.6.28/public-links.json): the public copies replace links in the specification that no longer work. This file records the SHA-256 of the files after replacement, which is why the `PLUGIN-SPEC` checksums differ from `source.json`.

Where the Chinese and English versions disagree, the Chinese original is authoritative.
