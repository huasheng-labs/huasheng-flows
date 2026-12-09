[English](README.en.md) · **简体中文**

# 工作流公共组件（packages/）

花生工作流作者共用的组件：MCP Apps 卡片、常用交互、素材与音色的选择界面。它们**不是平台能力**，不在 SDK 里，也不在官方 MCP 工具清单里，只是本仓库里的普通包，作者按版本标签从 git 安装，按需引用。包不发布到 npm。

## 和官方能力的边界

| | 官方能力（SDK / 官方 MCP 工具） | 公共组件（本目录） |
|---|---|---|
| 谁维护 | 平台团队 | 本仓库维护者和贡献者 |
| 怎么用 | `huasheng-flow-sdk` 内置 | `@huasheng-labs/*`，自己加依赖 |
| 计费 / 权限 | 平台统一 | 组件本身不调平台工具，作者自己传数据 |
| 出了问题 | 等平台发版 | 在本仓库提 issue 或 PR，修好后发新版本 |
| 平台是否知道它 | 是 | **否**，运行时完全无感 |

**判断标准**：需要平台配合才能实现的东西（新工具、新协议字段、新权限）应该进 SDK 或官方 MCP 工具，不要在本目录绕过去。只是「一张卡片 + 几个工具 + 一套交互规范」的，放这里。

## 目录约定

```
packages/
  README.md                     ← 本文件：约定与索引
  README.en.md
  <name>/
    package.json
    tsconfig.json
    bun.lock
    README.md                   ← 中文：怎么装、怎么接、参数说明
    README.en.md                ← 英文版，标题与中文一一对应
    CHANGELOG.md
    src/
      index.ts                  ← 导出 registerXxx(server, options)
      card.ts                   ← MCP Apps 页面（单文件 HTML 字符串）
      types.ts
    test/
      *.test.ts
```

- 每个包是**独立项目**，有自己的 `package.json`、锁文件和测试。根目录不建 workspace。
- 锁文件只能解析到公开地址（公共 npm 或本仓库这样的公开 git 仓库），不要提交指向私有 registry 或私有仓库的地址。

## 命名

- 包名 `@huasheng-labs/<name>`，`<name>` 用小写字母、数字、连字符，目录名与 `<name>` 相同。
- 导出的注册函数叫 `registerXxx(server, options)`；卡片内部工具用统一前缀，例如 `voice_picker_*`。

## 依赖

- 用到的 `@modelcontextprotocol/server`、`zod`、`huasheng-flow-sdk` 一律写进 `peerDependencies`，声明兼容的版本范围，不要放进 `dependencies` 自带一份。开发和测试需要的版本写进 `devDependencies`。
- `devDependencies` 用明确的版本范围（如 `^5.9.3`），不用 `latest`。
- 尽量零运行时依赖。

## 卡片页面

- 卡片页面写成 TS 里的**单文件 HTML 字符串**，不引入构建链。工作流打包时经 `Bun.build` 内联进 `dist`，运行时不需要额外文件。
- 使用标准 MCP Apps 握手（`ui/initialize`、尺寸上报、`ui/message`），不依赖特定宿主的私有接口。
- 远程图片、音频等资源的来源由调用方通过 `resourceDomains` 声明；组件代码里不写死私有域名，资源加载失败时要有中性占位。

## 版本

遵循语义化版本：破坏性改动升主版本，新功能升次版本，修 bug 升修订号。

每次发版：

1. 在包的 `package.json` 里升 `version`，在 `CHANGELOG.md` 写明变更，合进 `main`。
2. 维护者把包目录拆成一个只含该目录的提交，在这个提交上打标签 `<name>-v<版本>` 并推送。以 voice-picker 2.5.3 为例：

```bash
git subtree split --prefix=packages/voice-picker -b split/voice-picker
git tag -a voice-picker-v2.5.3 split/voice-picker -m "voice-picker 2.5.3"
git push origin voice-picker-v2.5.3
```

标签的根目录就是包目录，作者才能直接按标签安装。已推送的标签等同已发布的版本：**不移动、不删除重打、不复用**，有问题就发新版本。打标签前核对 `package.json` 里的版本号和标签一致。

每个包的 `package.json` 需要包含 `name`、`version`、`license` 和 `repository`：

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

## 作者怎么引用

包不在 npm 上，按版本标签从本仓库的 git 地址安装，不需要配置 `.npmrc` 或 token。在工作流源码目录运行：

```bash
bun add --lockfile-only @huasheng-labs/voice-picker@github:huasheng-labs/huasheng-flows#voice-picker-v2.5.3
```

然后重启 `hs flow dev`。`bun.lock` 会锁定标签对应的提交；升级时换成新版本的标签再运行一次。只能用 `<name>-v<版本>` 标签：`#main` 这类分支名会装上整个仓库的根目录，bun 也没有指定子目录的写法。详见[使用公共组件](../docs/shared-components.md)。

然后在 MCP server 里注册：

```ts
import { registerVoicePicker } from '@huasheng-labs/voice-picker'

export function setup(server: McpServer) {
  registerVoicePicker(server, { ... })
}
```

工作流的 `dist` 是单文件 bundle，组件代码在打包时已经内联，运行时不需要再下载组件。

## 怎么测试

```bash
cd packages/<name>
bun install
bun run typecheck
bun test
```

测试至少覆盖：注册出来的工具名与 schema、卡片握手、服务端校验和主要交互分支。卡片脚本可以在测试里用模拟 DOM 运行，参考 `voice-picker/test/index.test.ts`。

## 包索引

| 包 | 用途 | 状态 |
|---|---|---|
| [`@huasheng-labs/voice-picker`](voice-picker/README.md) | 标准音色卡：公共 / 克隆音色、真实 TTS 试听与确认 | 试点 |

## 新包上线检查单

- [ ] `README.md` 和 `README.en.md` 写清：装什么、怎么注册、每个参数什么意思、什么时候用、有什么限制
- [ ] 有能跑的测试，覆盖注册出来的工具名、schema、主要分支
- [ ] `peerDependencies` 声明用到的 SDK / MCP 版本范围
- [ ] `package.json` 含 `name`、`version`、`license`、`repository.directory`，`CHANGELOG.md` 有当前版本的条目
- [ ] 代码、文档和锁文件里没有私有域名、私有 registry 或凭据
- [ ] 在本目录的包索引里加一行
- [ ] 维护者已打 `<name>-v<版本>` 标签并推送，按标签安装验证过
- [ ] 至少一个真实工作流接进去并验过
