# 使用公共组件

[English](shared-components.en.md) · **简体中文**

公共组件是工作流作者共用的现成交互，比如音色选择卡。它们放在本仓库的 [`packages/`](https://github.com/huasheng-labs/huasheng-flows/tree/main/packages/) 目录，包名是 `@huasheng-labs/*`。组件不发布到 npm，作者按版本标签从本仓库的 git 地址安装。组件**不是平台能力**：不在 SDK 里，也不在官方工具清单里，平台运行时不知道它们的存在。用不用、用哪个、什么时候升级，都由你决定。

## 什么时候用

**适合用**：你需要一张已经有人做好的卡片交互，不想从零画页面、写卡片和工具之间的通信。

**不适合用**：你需要平台的新能力（新工具、新协议字段、新权限）。这类需求要由平台加进 SDK，组件包解决不了。

每个包的 README 写了它的参数、注册出的工具和限制。当前的包见 [`packages/`](https://github.com/huasheng-labs/huasheng-flows/tree/main/packages/)。

## 安装

每个组件版本对应本仓库的一个 git 标签，命名为 `<包名>-v<版本>`，例如 `voice-picker-v2.5.3`。标签指向的提交只包含这个组件的目录。以 `@huasheng-labs/voice-picker` 2.5.3 为例，在电脑上的工作流源码目录里运行：

```bash
bun add --lockfile-only @huasheng-labs/voice-picker@github:huasheng-labs/huasheng-flows#voice-picker-v2.5.3
```

这条命令只更新 `package.json` 和 `bun.lock`：`package.json` 里写入 `"@huasheng-labs/voice-picker": "github:huasheng-labs/huasheng-flows#voice-picker-v2.5.3"`，`bun.lock` 锁定标签对应的提交。然后重启 `hs flow dev`，由 hs 在 Linux 容器里安装依赖（原因见[项目结构](../concepts/project.md#dev-不监听文件)）。把 `package.json` 和 `bun.lock` 一起提交。

有哪些版本，看组件的 `CHANGELOG.md` 或本仓库的[标签页](https://github.com/huasheng-labs/huasheng-flows/tags)。升级时把命令里的标签换成新版本再运行一次，然后重启 dev。

只能用组件的版本标签。`#main` 这类分支名会装上整个仓库的根目录，而不是组件；bun 也没有指定子目录的写法。

## 在代码里注册

示例使用 SDK 0.6.28 和 voice-picker 2.5.3。把代码保存到 `src/voice-picker.ts`，在 `src/flow.ts` 里创建 MCP 服务时调用 `registerProjectVoicePicker(server, readVoice, saveVoice)`。按项目文件格式实现 `readVoice`（读取当前音色，未选时返回 `null`）和 `saveVoice`（写回用户的选择）。模板已包含组件所需的依赖 `@modelcontextprotocol/server` 和 `zod`。

```ts
import type { McpServer } from '@modelcontextprotocol/server'
import { registerVoicePicker, type VoiceRef } from '@huasheng-labs/voice-picker'
import { listVoices } from 'huasheng-flow-sdk'

export function registerProjectVoicePicker(
  server: McpServer,
  readVoice: () => VoiceRef | null,
  saveVoice: (choice: VoiceRef) => Promise<void>,
) {
  registerVoicePicker(server, {
    listPublicVoices: async () => (await listVoices({ voice_type: 0 })).voices,
    listClonedVoices: async () => (await listVoices({ voice_type: 1 })).voices,
    getCurrentVoice: readVoice,
    volume: false,
    resourceDomains: ['https://boss.hdslb.com', 'https://jssz-boss.hdslb.com', 'https://i0.hdslb.com'],
    onConfirm: async ({ engine, voice }) => {
      await saveVoice({ voice_id: engine.voice_id, voice_type: voice.voice_type })
      return `已确认口播：${voice.name}`
    },
  })
}
```

组件会注册卡片、`ui://` 资源和工具。按封面和样音的实际来源填写 `resourceDomains`，只列出需要的可信来源，包含 `https://`。宿主会拦截未声明的来源。示例只保存音色，因此关闭了音量滑杆。另见[刷新后保留决定](gui.md#刷新后保留决定)。

**只用预录样音试听**　保留每个音色版本可选的 `preview_url` 和签名，省略 `previewVoice`，避免为试听付费合成。用两条模拟数据检查，有样音时能播放，缺样音时不发起合成。确认选择后重开项目，核对音色仍然正确。[看排行榜实现](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/tier-list/src/flow.ts#L588-L625)

## 告诉 agent 什么时候调用

组件注册出来的是普通 MCP 工具，工作流自己的 agent 要知道什么时候调用它。在 `agents/` 下的主 agent 指令或对应 skill 里写一句：

```md
确认配音音色：调用 `show_voice_picker`，等用户在卡片里试听并确认。不要自己在对话里问用户要哪个音色。
```

如果主 agent 的 frontmatter 用 `tools:` 收窄了可用工具，把组件注册的模型工具也加进去。不写这些，agent 可能不知道有这个工具，或者改用一连串文字提问。

## 打包与云端

不需要额外配置。`hs flow pack` 先运行构建，把组件连同它的依赖一起打进 `dist/`。云端沙箱只跑打包产物，不安装 npm 依赖。运行时无需再下载组件。获取音色列表、加载远程封面和播放样音仍需访问相应服务。

## 交给 AI 接入

**交给 AI**：在编程助手里打开工作流项目，把这段发给它：

```text
请给这个工作流接入公共组件 ［包名，例如 voice-picker］。组件不在 npm 上，按 git 标签安装：从 https://github.com/huasheng-labs/huasheng-flows/tags 或组件的 CHANGELOG.md 找到它最新的版本标签（形如 voice-picker-v2.5.3），在工作流源码目录运行 bun add --lockfile-only @huasheng-labs/［包名］@github:huasheng-labs/huasheng-flows#［版本标签］，然后重启 hs flow dev。读 node_modules/@huasheng-labs/［包名］/README.md，按它的 registerXxx(server, options) 在声明模型工具的 MCP 服务里注册；选项里的数据用项目已安装 SDK（flow.runtime.json 锁定的版本）的官方函数取，不要凭记忆猜接口，用户的选择写进项目文件。接入 voice-picker 时保留 engines[].preview_url，按实际来源设置 resourceDomains，不要为试听调用 tts 或提供 previewVoice。在主 agent 指令里写清这个工具什么时候调用；如果 tools: 收窄了工具，把它加进去。在 hs flow shell 里跑 bun run typecheck，停掉 dev 后运行 hs flow pack，告诉我改了哪些文件、怎么在 dev 页面上验收。不要发布。
```

**自己动手**：按上面「安装」「在代码里注册」「告诉 agent 什么时候调用」三节操作。

交回后，在 `hs flow dev` 里打开卡片，确认一次，刷新页面，再点旧卡片：已保存的选择应该还在，旧卡片不能再次写入。

## 排查

| 现象 | 原因 | 怎么办 |
|---|---|---|
| dev 停在 `FLOW_LOCK_OUTDATED` | 改了 `package.json`，`bun.lock` 没跟着更新 | 用同一个 git 地址重新运行 `bun add --lockfile-only @huasheng-labs/<包名>@github:huasheng-labs/huasheng-flows#<包名>-v<版本>`，再重启 dev |
| 云端报找不到模块 | 改完依赖没重新构建就打包 | 重新运行 `hs flow pack`，确认 `dist/` 里有新代码 |
| 远程封面或样音加载失败，浏览器报告 CSP 拦截 | 资源来源没有声明 | 把对应的可信来源加入 `resourceDomains` |
| 装了但 agent 不调用 | agent 指令里没写用法，或 `tools:` 没有包含它 | 在主 agent 指令里加一句用法，并检查 `tools:` |

## 贡献新组件

想新增或修改组件，读 [`packages/`](https://github.com/huasheng-labs/huasheng-flows/tree/main/packages/) 下的目录约定和上线检查单，以及[贡献指南](../../CONTRIBUTING.md)。卡片外观按[卡片设计规范](card-design.md)来做。
