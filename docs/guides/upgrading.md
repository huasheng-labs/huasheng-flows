# 升级工作流项目

[English](upgrading.en.md) · **简体中文**

每个工作流项目在 `flow.runtime.json` 里锁定自己的 SDK 和运行时版本。[更新 hs](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/install.md#更新) 不会改动它们；升不升、什么时候升，按项目单独决定。

## 先检查，再决定

**交给 AI**：在编程助手里打开工作流项目，把这段发给它：

```text
请检查这个工作流项目要不要升级 SDK：运行 hs flow upgrade --check --json，告诉我当前锁定的 sdkVersion、目标版本、中间每个版本是否改了 SDK 接口。逐条核对迁移说明，在源码里找出受影响的调用（写出文件和位置），不适用的说明原因，再为受影响的行为列出回归检查。新旧版本的规范可以对照 https://github.com/huasheng-labs/huasheng-flows/tree/main/reference/sdk 下的两个版本目录。这一步只读，不要运行 hs flow upgrade，也不要改依赖。
```

**自己动手**：在工程目录运行以下命令，对比项目锁定的版本与本机 hs 推荐的版本：

```bash
hs flow upgrade --check
```

检查不会启动引擎，也不会改动项目文件。结果会说明项目是否需要更新，并标出可能需要改代码的变更。命令的其他参数（比如供脚本读取的 JSON 输出）见 hs 的[命令参考](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/reference/cli.md#工作流)。

助手交回的应该是具体代码位置和需要重试的行为，而不只是两个版本号。目标版本的规范在 [SDK 参考](../../reference/README.md)里按版本存放，可以对照两个版本的同一节。

## 升级并验收

**交给 AI**：决定升级后，把这段发给编程助手：

```text
我同意把这个项目升级到 hs 推荐的 SDK 版本。先确认改动都已保存（是 git 仓库就先告诉我 git status），停掉这个项目的所有 hs flow dev，再运行 hs flow upgrade。验证失败就按报错修源码后重试，不要手改 flow.runtime.json。成功后按新装的 node_modules/huasheng-flow-sdk/docs/ 和类型声明处理迁移说明里受影响的代码，在 hs flow dev 打印的 hs flow shell 里运行 bun run typecheck，停掉 dev 后运行 hs flow pack。告诉我新的 sdkVersion、改了哪些文件、检查结果和要在 dev 页面上重试的行为。不要发布。
```

**自己动手**：如果决定更新，先保存手头的改动，停掉该项目的所有 `hs flow dev` 会话，再运行：

```bash
hs flow upgrade
```

hs 会在临时副本里安装依赖、做类型检查、构建并加载插件，全部通过后才更新项目文件。想升到推荐版本以外的某个受支持版本，加 `--to <sdk-version>`。如果验证失败，按报错修正后重试。完成升级后，用新装的 SDK 类型声明核对变更过的签名。

运行 `hs flow dev`，在页面上测试工作流。停止会话后，运行 `hs flow pack` 检查打包结果。本地升级不会自动发布；准备好后再[发布工作流新版本](publishing.md)。
