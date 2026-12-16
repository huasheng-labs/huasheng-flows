# 贡献指南

[English](CONTRIBUTING.en.md) · **简体中文**

欢迎修正教程、改进示例和组件。提交前请先读完这一页。

## 本仓库收什么

| 目录 | 收什么 | 不收什么 |
|---|---|---|
| `docs/` | 与具体 hs 版本无关的工作流开发做法 | hs 的安装和命令细节，这些属于 [huasheng-cli](https://github.com/huasheng-labs/huasheng-cli) |
| `reference/sdk/` | 只由维护者从 SDK 发布归档生成 | 手工修改。规范有错请提 issue |
| `examples/` | 演示某种做法的示例工作流的修正和改进 | 作者自己的工作流。请在自己的项目里开发，发布到花生工作流库 |
| `packages/` | 多个工作流共用的卡片组件 | 需要平台配合的能力（新工具、新协议字段、新权限） |

判断一句话放在哪：hs 变了它就要改，放 huasheng-cli；SDK 变了它就要改，属于 `reference/sdk/`；两边都成立的做法，放 `docs/`；有自己的代码和版本的，放 `examples/` 或 `packages/`。

## 文档

请修改 `docs/concepts/`、`docs/tutorials/` 或 `docs/guides/` 中的正文。旧地址的引导页由维护者生成。

- 每页两份：`X.md` 是中文，`X.en.md` 是英文，标题层级一致，命令和代码相同。
- 第一行标题下放语言切换：中文页写 `[English](X.en.md) · **简体中文**`，英文页写 `[简体中文](X.md) · **English**`。
- 中文正文里 Flow 写作「工作流」，credits 写作「积分」；命令、字段名和文件名不翻译。
- 教程写清输入、步骤和可观察结果。需要时附一段可独立复制的委托，手动和助手共用验收标准。在花积分、提交和公开之前写明影响。概念页解释原因，专题解决一个任务，`reference/README.md` 索引规格。
- 粗体标签写 `**交给 AI**：` 和 `**自己动手**：`，冒号放在粗体外面；`node .github/scripts/check-markdown-emphasis.mjs .` 会检查。
- 文档里出现的 `hs` 命令和参数必须在当前 hs 版本里存在，以 `hs help flow` 为准。
- 本仓库内的链接用相对路径；指向 hs 文档的链接用 `https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/` 开头的绝对地址，英文页指向 `.en.md`。

## 示例和组件

- 每个示例、每个包都是独立项目，有自己的 `package.json` 和 `bun.lock`，根目录不建 workspace。
- 改依赖时同时提交 `package.json` 和 `bun.lock`。示例的锁文件要能被 `hs flow dev` 容器里的 bun 接受：用 `hs flow upgrade` 或 `bun add --lockfile-only` 生成，生成后跑一次 `hs flow pack` 确认没有 `FLOW_LOCK_OUTDATED`。
- 卡片外观按[卡片设计规范](docs/guides/card-design.md)来做。
- 不要提交凭据、带签名的媒体链接、用户数据或测试项目数据。

## 本地检查

CI 会在每次推送和拉取请求时运行同样的检查：

```bash
# 文档：本地链接和锚点能解析、中英文成对、标题层级一致
node .github/scripts/check-docs.mjs

# 每个示例和包
cd examples/<名称>   # 或 packages/<名称>
bun install --frozen-lockfile
bun run typecheck    # 有 typecheck 脚本时
bun test             # 有测试时
```

## 提交前

- 说明改了什么、为什么改，以及你怎么验证的。
- 改了示例的行为时，写清在 `hs flow dev` 里实测了什么；类型检查通过不能代替页面上的验收。
