# 工作流 SDK 参考

[English](README.en.md) · **简体中文**

这里按 SDK 版本存放工作流 SDK 自带的规范和类型声明。文件从 SDK 发布归档生成，**只读**：发现错误请提 issue，修正会随 SDK 新版本发布，不在这里直接改。教程和做法建议在 [docs/](../docs/README.md)。

## 先读你项目锁定的版本

工作流项目在 `flow.runtime.json` 里用 `sdkVersion` 和 `runtimeVersion` 锁定版本。更新 hs 不会改变它们。读文档时以这个版本为准：

- 同样的文档就在项目里：`node_modules/huasheng-flow-sdk/docs/`。类型入口按包清单的 `types` 字段找，发布包的声明位于 `dist/index.d.ts`、`dist/project-snapshot.d.ts` 和 `dist/mt-project.d.ts`。
- 本目录只收录部分版本。项目锁定的版本不在下表里时，以项目 `node_modules` 里的那份为准，不要拿更新版本的规范去写旧项目。
- 想换版本，见[升级工作流项目](../docs/upgrading.md)。

请编程助手加一项能力时，让它先给你三样东西：工程安装的 SDK 版本、准备调用的接口声明、准备改的文件。比如要加配音，先让它说明音色从哪里取、音频时长从哪里读。助手写出的函数签名不是依据；要对照已安装版本的声明，改完再做类型检查。

**交给 AI**：在给助手的需求前面加上这段，让它按锁定的版本读规范：

```text
动手前先读这个项目锁定的 SDK 规范：看 flow.runtime.json 的 sdkVersion，读 node_modules/huasheng-flow-sdk/docs/ 下的 DEVELOPMENT.md、PLUGIN-SPEC.md、PROJECT-SNAPSHOT.md 和包清单 types 指向的类型声明；还没有 node_modules 时，读 https://github.com/huasheng-labs/huasheng-flows/tree/main/reference/sdk 下同版本的目录。不要凭记忆或更新版本的文档猜接口。开始改之前告诉我：SDK 版本、准备调用的接口声明（文件和行号）、准备改的文件。
```

**自己动手**：打开 `flow.runtime.json` 记下 `sdkVersion`，到 `node_modules/huasheng-flow-sdk/docs/` 或下表里同版本的目录读规范，函数签名查 `index.d.ts`。

## 版本

| SDK 版本 | 运行时版本 | 目录 |
|---|---|---|
| 0.6.28 | 0.2.0-preview.42 | [sdk/0.6.28/](sdk/0.6.28/) |
| 0.6.26 | 0.2.0-preview.40 | [sdk/0.6.26/](sdk/0.6.26/) |
| 0.6.24 | 0.2.0-preview.38 | [sdk/0.6.24/](sdk/0.6.24/) |

## 每个版本里有什么

| 任务 | 参考资料（以 0.6.28 为例） |
|---|---|
| 开发和测试工作流 | [作者手册](sdk/0.6.28/DEVELOPMENT.md) · [English](sdk/0.6.28/DEVELOPMENT.en.md) |
| 实现插件工具和资源 | [插件规范](sdk/0.6.28/PLUGIN-SPEC.md) · [English](sdk/0.6.28/PLUGIN-SPEC.en.md) |
| 描述编辑器中的视频 | [快照规范](sdk/0.6.28/PROJECT-SNAPSHOT.md) · [English](sdk/0.6.28/PROJECT-SNAPSHOT.en.md) |
| 查 SDK 函数签名 | [index.d.ts](sdk/0.6.28/index.d.ts) · [project-snapshot.d.ts](sdk/0.6.28/project-snapshot.d.ts) · [mt-project.d.ts](sdk/0.6.28/mt-project.d.ts) |

元数据文件：

- [source.json](sdk/0.6.28/source.json)：SDK 归档的来源提交、版本号、下载地址和各文件的 SHA-256。
- `translations.json`（只有 0.6.24 有）：0.6.24 的 `PLUGIN-SPEC.en.md` 和 `PROJECT-SNAPSHOT.en.md` 不在 SDK 归档里，是对中文原文的译本，这个文件记录它们。0.6.28 起所有英文文档都随 SDK 归档发布。
- [public-links.json](sdk/0.6.28/public-links.json)：公开副本替换了规范里已失效的链接，这个文件记录替换后文件的 SHA-256，所以 `PLUGIN-SPEC` 的校验值与 `source.json` 不同。

中英文不一致时，以中文原文为准。
