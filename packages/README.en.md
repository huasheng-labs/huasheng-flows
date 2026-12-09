[简体中文](README.md) · **English**

# Shared workflow components (packages/)

Components shared by Huasheng workflow authors: MCP Apps cards, common interactions, and pickers for assets and voices. They are **not platform features**. They are not part of the SDK or the official MCP tool list; they are ordinary packages in this repository that authors install from git by version tag when they need them. The packages are not published to npm.

## Boundary with official features

| | Official features (SDK / official MCP tools) | Shared components (this directory) |
|---|---|---|
| Maintained by | Platform team | Maintainers and contributors of this repo |
| How to use | Built into `huasheng-flow-sdk` | `@huasheng-labs/*`, added as your own dependency |
| Billing / permissions | Handled by the platform | Components call no platform tools; authors pass in the data |
| When something breaks | Wait for a platform release | Open an issue or PR here; a fixed version gets published |
| Platform aware of it | Yes | **No**, the runtime knows nothing about it |

**Rule of thumb**: anything that needs platform support (new tools, new protocol fields, new permissions) belongs in the SDK or the official MCP tools; do not work around that here. If it is "one card + a few tools + an interaction spec", it belongs here.

## Directory layout

```
packages/
  README.md                     ← this file (Chinese): conventions and index
  README.en.md
  <name>/
    package.json
    tsconfig.json
    bun.lock
    README.md                   ← Chinese: install, integration, options
    README.en.md                ← English twin with matching headings
    CHANGELOG.md
    src/
      index.ts                  ← exports registerXxx(server, options)
      card.ts                   ← MCP Apps page (single-file HTML string)
      types.ts
    test/
      *.test.ts
```

- Each package is an **independent project** with its own `package.json`, lockfile, and tests. The root has no workspace.
- Lockfiles must resolve only to public sources (public npm or a public git repository such as this one). Do not commit URLs that point to a private registry or a private repository.

## Naming

- Package name `@huasheng-labs/<name>`, where `<name>` uses lowercase letters, digits, and hyphens and matches the directory name.
- The exported register function is `registerXxx(server, options)`; card-internal tools share a prefix, for example `voice_picker_*`.

## Dependencies

- Put whichever of `@modelcontextprotocol/server`, `zod`, and `huasheng-flow-sdk` you use in `peerDependencies` with compatible version ranges. Do not bundle your own copy through `dependencies`. Put the versions used for development and tests in `devDependencies`.
- Use explicit ranges in `devDependencies` (such as `^5.9.3`), never `latest`.
- Keep runtime dependencies at zero where possible.

## Card pages

- Write card pages as **single-file HTML strings** in TS, with no build chain. Workflows inline them into `dist` through `Bun.build`, so no extra files are needed at runtime.
- Use the standard MCP Apps handshake (`ui/initialize`, size reporting, `ui/message`) and no host-specific private APIs.
- The caller declares origins for remote images, audio, and other resources through `resourceDomains`. Component code must not hard-code private hosts, and failed resource loads need a neutral placeholder.

## Versioning

Follow semantic versioning: breaking changes bump major, new features bump minor, bug fixes bump patch.

For every release:

1. Bump `version` in the package's `package.json`, record the changes in `CHANGELOG.md`, and merge to `main`.
2. A maintainer splits the package directory into a commit that contains only that directory, tags that commit `<name>-v<version>`, and pushes the tag. For voice-picker 2.5.3:

```bash
git subtree split --prefix=packages/voice-picker -b split/voice-picker
git tag -a voice-picker-v2.5.3 split/voice-picker -m "voice-picker 2.5.3"
git push origin voice-picker-v2.5.3
```

The tag's root is the package directory, which is what lets authors install straight from the tag. A pushed tag is a published version: **never move, re-create, or reuse it**; ship a new version to fix a problem. Before tagging, check that the version in `package.json` matches the tag.

Each package's `package.json` must include `name`, `version`, `license`, and `repository`:

```json
{
  "name": "@huasheng-labs/<name>",
  "version": "1.0.0",
  "license": "MIT",
  "repository": {
    "type": "git",
    "url": "git+https://github.com/huasheng-labs/huasheng-flows.git",
    "directory": "packages/<name>"
  }
}
```

## How authors use a package

Packages are not on npm. Install them from this repository's git URL by version tag; no `.npmrc` or token is needed. In the Flow source directory, run:

```bash
bun add --lockfile-only @huasheng-labs/voice-picker@github:huasheng-labs/huasheng-flows#voice-picker-v2.5.3
```

Then restart `hs flow dev`. `bun.lock` pins the commit the tag points to; to upgrade, run the command again with the new version's tag. Only `<name>-v<version>` tags work: a branch such as `#main` installs the root of the whole repository, and bun has no syntax for a subdirectory. See [Using shared components](../docs/shared-components.en.md).

Then register it in your MCP server:

```ts
import { registerVoicePicker } from '@huasheng-labs/voice-picker'

export function setup(server: McpServer) {
  registerVoicePicker(server, { ... })
}
```

A workflow's `dist` is a single-file bundle with component code inlined at build time, so nothing is fetched at runtime.

## How to test

```bash
cd packages/<name>
bun install
bun run typecheck
bun test
```

Tests should at least cover the registered tool names and schemas, the card handshake, server-side validation, and the main interaction branches. Card scripts can run against a mock DOM in tests; see `voice-picker/test/index.test.ts`.

## Package index

| Package | Purpose | Status |
|---|---|---|
| [`@huasheng-labs/voice-picker`](voice-picker/README.en.md) | Standard voice card: public / cloned voices, real TTS preview and confirm | Pilot |

## New package checklist

- [ ] `README.md` and `README.en.md` explain what to install, how to register, what each option means, when to use it, and its limits
- [ ] Runnable tests cover the registered tool names, schemas, and main branches
- [ ] `peerDependencies` declare version ranges for the SDK / MCP packages you use
- [ ] `package.json` has `name`, `version`, `license`, and `repository.directory`; `CHANGELOG.md` has an entry for the current version
- [ ] No private hosts, private registries, or credentials in code, docs, or lockfiles
- [ ] A row is added to the package index in this file
- [ ] A maintainer has pushed the `<name>-v<version>` tag, and installing from the tag has been verified
- [ ] At least one real workflow has integrated and verified it
