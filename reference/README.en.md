# Flow developer reference

[简体中文](README.md) · **English**

For Flow packages, the sandbox, APIs and editor contracts, start with your project's `flow.runtime.json`. For commands, review and publication, start with `hs version`. If you are building your first Flow, see the [developer tutorials](../docs/README.en.md).

## Read the version your project pins

`sdkVersion` identifies the API and type declarations. `runtimeVersion` identifies the execution environment. Updating hs leaves both unchanged. If dependencies are installed, check `node_modules/huasheng-flow-sdk/docs/` and follow the `types` entry in the SDK's `package.json`. When working with a coding assistant, ask it to identify both versions, the relevant declarations and the files it plans to edit.

### Versions

This archive covers selected releases. Open the row matching your project. If your version is missing, use the documentation and declarations in the installed SDK.

| SDK | Runtime | Author handbook | Package and plugin | Project snapshot | Types |
|---|---|---|---|---|---|
| [0.6.30](sdk/0.6.30/) | 0.2.0-preview.44 | [Build and test](sdk/0.6.30/DEVELOPMENT.en.md) | [Plugin spec](sdk/0.6.30/PLUGIN-SPEC.en.md) | [Snapshot spec](sdk/0.6.30/PROJECT-SNAPSHOT.en.md) | [Declarations](sdk/0.6.30/index.d.ts) |
| [0.6.28](sdk/0.6.28/) | 0.2.0-preview.42 | [Build and test](sdk/0.6.28/DEVELOPMENT.en.md) | [Plugin spec](sdk/0.6.28/PLUGIN-SPEC.en.md) | [Snapshot spec](sdk/0.6.28/PROJECT-SNAPSHOT.en.md) | [Declarations](sdk/0.6.28/index.d.ts) |
| [0.6.26](sdk/0.6.26/) | 0.2.0-preview.40 | [Build and test](sdk/0.6.26/DEVELOPMENT.en.md) | [Plugin spec](sdk/0.6.26/PLUGIN-SPEC.en.md) | [Snapshot spec](sdk/0.6.26/PROJECT-SNAPSHOT.en.md) | [Declarations](sdk/0.6.26/index.d.ts) |
| [0.6.24](sdk/0.6.24/) | 0.2.0-preview.38 | [Build and test](sdk/0.6.24/DEVELOPMENT.en.md) | [Plugin spec](sdk/0.6.24/PLUGIN-SPEC.en.md) | [Snapshot spec](sdk/0.6.24/PROJECT-SNAPSHOT.en.md) | [Declarations](sdk/0.6.24/index.d.ts) |

## Specifications by subject

The next two tables link to **SDK 0.6.28**. For another version, use the table above.

| Subject | Specification |
|---|---|
| Flow package | [Directory layout](sdk/0.6.30/PLUGIN-SPEC.en.md#directory-structure) · [huasheng-flow.json](sdk/0.6.30/PLUGIN-SPEC.en.md#huasheng-flowjson) · [flow.pack.json](sdk/0.6.30/PLUGIN-SPEC.en.md#packaging-configuration-optional) |
| Processes and instructions | [.mcp.json](sdk/0.6.30/PLUGIN-SPEC.en.md#mcpjson) · [Main agent and settings.json](sdk/0.6.30/PLUGIN-SPEC.en.md#settingsjson) · [Hooks](sdk/0.6.30/PLUGIN-SPEC.en.md#hookshooksjson) |
| Sandbox and data | [Plugin, project and user directories](sdk/0.6.30/DEVELOPMENT.en.md#3-files-and-runtime-directories) · [Variables](sdk/0.6.30/PLUGIN-SPEC.en.md#available-variables) · [Local assets and shared storage](sdk/0.6.30/PLUGIN-SPEC.en.md#users-assets-and-cross-project-data) |
| Execution | [Model tools](sdk/0.6.30/PLUGIN-SPEC.en.md#model-tools) · [Background tasks](sdk/0.6.30/PLUGIN-SPEC.en.md#plugin-owned-background-tasks) · [Concurrency and cost](sdk/0.6.30/PLUGIN-SPEC.en.md#concurrency-and-cost) |
| Interaction | [Questions](sdk/0.6.30/PLUGIN-SPEC.en.md#asking-the-user-questions) · [Card declarations and actions](sdk/0.6.30/PLUGIN-SPEC.en.md#ui-cards-mcp-apps) · [Card sandbox and resources](sdk/0.6.30/PLUGIN-SPEC.en.md#sandbox-and-resources) |
| Editor | [Project provider](sdk/0.6.30/DEVELOPMENT.en.md#4-implement-the-provider) · [Persist and refresh](sdk/0.6.30/DEVELOPMENT.en.md#5-persist-and-refresh) · [Edit methods](sdk/0.6.30/PLUGIN-SPEC.en.md#edit-methods) |
| Snapshot and timeline | [Structure](sdk/0.6.30/PROJECT-SNAPSHOT.en.md#structure) · [Entering the editor](sdk/0.6.30/PROJECT-SNAPSHOT.en.md#when-the-page-enters-the-editor) · [Progressive output](sdk/0.6.30/PROJECT-SNAPSHOT.en.md#progressive-production-submit-a-skeleton-then-replace-each-shot) · [Subtitles and script](sdk/0.6.30/PROJECT-SNAPSHOT.en.md#subtitles-finished-video-subtitles-and-the-sidebar-script-are-separate) |
| Media | [Resource URLs](sdk/0.6.30/PLUGIN-SPEC.en.md#resource-urls) · [ffmpeg](sdk/0.6.30/PLUGIN-SPEC.en.md#ffmpeg) · [html-to-video](sdk/0.6.30/PLUGIN-SPEC.en.md#the-html-to-video-command) |
| Runtime errors | [Error codes, load failures and logs](sdk/0.6.30/PLUGIN-SPEC.en.md#error-codes-and-logs) |

For example, keep the script for one episode in `CLAUDE_PROJECT_DIR`. To reuse the presenter credit in future episodes, check whether `FLOW_USER_DIR` is available. If it is empty, keep the setting in the current project only. Never guess a user directory.

### APIs by capability

[Official tools](sdk/0.6.30/PLUGIN-SPEC.en.md#official-tools) lists the tools available to the model. For TypeScript, look up the function in [index.d.ts](sdk/0.6.30/index.d.ts). Use the tool name in its signature to find the corresponding [GatewayToolArgs](sdk/0.6.30/index.d.ts#L814) and [GatewayToolResults](sdk/0.6.30/index.d.ts#L1115) entries. For example, `listVoices()` uses `list_voices`.

| Capability | Declarations |
|---|---|
| Models and agent notifications | [llm, notifyAgent](sdk/0.6.30/index.d.ts#L792-L812) |
| Voices, narration, speech recognition and music | [listVoices, tts, asr, recommendBgm, listBgm, generateBgm](sdk/0.6.30/index.d.ts#L1532-L1547) |
| Export, matting and search | [mtToVideo, personMatting, materialSearch, webSearch, webImageSearch](sdk/0.6.30/index.d.ts#L1553-L1569) |
| Image and video generation | [imageGeneration, videoGeneration](sdk/0.6.30/index.d.ts#L1578-L1597) |
| Uploads and asset library | [ossUploadPresign, assetList, assetGet and related functions](sdk/0.6.30/index.d.ts#L1600-L1621) |
| Credit balance | [getPointBalance](sdk/0.6.30/index.d.ts#L1624) |
| Editor data types | [project-snapshot.d.ts](sdk/0.6.30/project-snapshot.d.ts) · [mt-project.d.ts](sdk/0.6.30/mt-project.d.ts) |

## Commands, review and publication

hs has its own release cycle. Publishing examples in archived SDK documents reflect earlier behavior. Check the hs version you use, especially before assuming that approval makes a version public or submitting another version while review is in progress.

| Topic | Local command | Online |
|---|---|---|
| Commands and flags | `hs help flow` | [Flow commands](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/reference/cli.en.md#flows) |
| Review, testing a new version and going public | `hs docs read flows/publishing --lang en` | [Publishing guide](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/flows/publishing.en.md) |
| Command errors | `hs help errors` | [Error codes](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/reference/errors.en.md) |

## Sources and checksums

Each read-only `sdk/<version>/` directory comes from a release archive. [Report an issue](https://github.com/huasheng-labs/huasheng-flows/issues) so a future release can correct it.

- [source.json](sdk/0.6.30/source.json) records the source, version, download URL, archive checksum and file SHA-256 hashes. Earlier versions also record edits and hashes for the public copies under [public_edits](sdk/0.6.26/source.json).
- [translations.json](sdk/0.6.24/translations.json) records the English plugin and snapshot specifications translated separately for 0.6.24. The English documents ship with SDK 0.6.26 and 0.6.28. The Chinese original takes precedence if the versions differ.
- [public-links.json](sdk/0.6.30/public-links.json) records SHA-256 hashes after obsolete links were replaced. The public copies for 0.6.28 match that record.

**Verify the public plugin specs for 0.6.24 and 0.6.26.** These releases replaced obsolete links and then revised public wording and examples. The older hashes describe intermediate copies. To verify the final Chinese and English files, run `shasum -a 256 -c public-specs.sha256` from `huasheng-flows/reference/`. Expect four `OK` results. See the [public copy checksums](public-specs.sha256).

For the downloaded SDK archive, compare its SHA-256 with `sdk_sha256` in that version’s `source.json`. Use the SDK installed in your project to check the original API contract.
