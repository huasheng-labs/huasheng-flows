# 工作流工程与运行目录

[English](project.en.md) · **简体中文**

开发时，先分清你要改的范围。让以后所有视频先确认文稿，改源码目录里的导演指令。改某一期的第二句，改那一期的项目数据。让同一个用户下次沿用偏好，再考虑用户目录。

## 目录布局

`hs flow init` 默认生成口播视频工程。下面是排查问题最常用的文件，实际以工程锁定的版本为准。

```text
science-video/
├── huasheng-flow.json
├── .mcp.json
├── settings.json
├── agents/
│   ├── director.md
│   └── script-writer.md
├── skills/
│   ├── storyboard/
│   ├── html-clip/
│   └── project-snapshot/
├── hooks/hooks.json
├── src/
│   ├── flow.ts
│   ├── storyboard-card.ts
│   ├── project.ts
│   └── provider.ts
├── scripts/build.ts
├── flow.pack.json
├── flow.runtime.json
├── package.json
├── bun.lock
├── tsconfig.json
├── DESCRIPTION.md
└── README.md
```

空白模板 `--template blank` 使用 `agents/main.md`，不会预装完整的口播流程。已有工程先读 `settings.json` 找真正生效的主 agent。

## 每个文件是做什么的

| 想改什么 | 看哪里 |
| --- | --- |
| 名称、版本、平台设置 | `huasheng-flow.json`。旧工程可能使用 `.claude-plugin/plugin.json`，两者同时存在时前者优先。 |
| 工具和项目数据服务的入口 | `.mcp.json`，检查它引用的 `dist/*.js` 是否实际进包。 |
| 导演什么时候写稿、何时等用户确认 | `settings.json` 选择 `agents/` 下的主 agent。委派写稿时也要把要求传给写手。 |
| 工具和交互 | `src/flow.ts` 注册模型可用的工具，`src/storyboard-card.ts` 处理分镜卡，`hooks/hooks.json` 声明生命周期钩子。 |
| 保存本期结果、转换时间线 | `src/project.ts` 读写项目文件并生成 `MTProject`。 |
| 给编辑器提供数据和操作 | `src/provider.ts` 实现 `FlowProjectProvider`，包括 `getSnapshot()` 和 `onProjectRename`。 |
| 给用户和维护者的说明 | `DESCRIPTION.md` 随发布提交为详情页，`README.md` 供开发者阅读。 |
| 依赖与类型检查 | `package.json`、`bun.lock` 和 `tsconfig.json`。依赖声明与锁文件一起保存。 |

## 三种 skills

| 位置 | 谁使用 | 举例 |
| --- | --- | --- |
| hs 插件的 `flows` | 帮你开发的编程助手 | 确认如何建工程、调试、打包。 |
| 工程的 `.claude/skills/project-snapshot/` | 开发时的助手 | 查看快照字段和时间线类型。 |
| 工作流的 `skills/` | 制作视频的导演 | 按 `storyboard` 断句，查 `project-snapshot` 组织成片。 |

初始化时，快照说明和类型会分别复制到开发用和运行用的 `project-snapshot` 目录。以后由工程维护，升级 SDK 后要自行对照新版本。只改开发助手的说明，用户运行中的工作流不会改变。

## SDK 和运行时版本

`flow.runtime.json` 中的 `sdkVersion` 和 `runtimeVersion` 锁定当前工程使用的版本。更新 hs 不会改变它们。查接口先读 `node_modules/huasheng-flow-sdk/docs/` 和包清单 `types` 指向的类型声明，或查[同版本的 SDK 参考](../../reference/README.md)。用 `hs flow upgrade --check` 比较推荐版本，再决定是否[升级工程](../guides/upgrading.md)。

## 构建步骤

`flow.pack.json` 指定构建命令和包内文件。默认模板的配置如下。

```json
{
  "build": { "command": "bun", "args": ["run", "build"] },
  "files": [
    "huasheng-flow.json", ".mcp.json", "settings.json",
    "hooks/**", "agents/**", "skills/**", "dist/**"
  ]
}
```

`hs flow dev` 启动前和 `hs flow pack` 打包前都会执行构建。默认的 `bun run build` 通过 `scripts/build.ts` 把服务入口及依赖打进 `dist/`。云端不会替你安装 `node_modules`。运行时要读取的额外资源也需要列入 `files`，再从打包清单中核对。

把 `flow.pack.json`、`flow.runtime.json` 和 `bun.lock` 跟源码一起管理。`.flow/` 是 hs 的本地工作目录，`dist/` 是构建结果。修改对应的源文件，避免下次构建覆盖手动编辑。

## dev 不监听文件

每次启动 `hs flow dev` 只构建并固定一份副本。改电脑上的源码后，按 Ctrl-C 停掉本次 dev，再启动。`hs flow shell <session-id>` 适合进入对应会话运行 `bun run typecheck` 或测试，里面的临时改动不会写回源码。

需要新依赖时，在装有 Bun 的电脑上进入源码目录，按实际包名替换 `<package>`。

```bash
bun add --lockfile-only <package>
```

这样会同时更新 `package.json` 和 `bun.lock`。重启 dev 后由 hs 在 Linux 安装依赖，避免在宿主机执行 `bun install` 覆盖 Linux 的 `node_modules`。只改声明可能触发 `FLOW_LOCK_OUTDATED`。安装音色卡等组件时可直接看[公共组件](../guides/shared-components.md)。

## 运行时目录

| 变量 | 作用范围 | 使用方式 |
| --- | --- | --- |
| `CLAUDE_PLUGIN_ROOT` | 当前工作流的程序与资源 | 通过变量定位随包文件。本地开发容器中通常是 `/plugin`。 |
| `CLAUDE_PROJECT_DIR` | 本期项目 | 保存 `doc.json`、本期素材和制作进度。本机默认在 `~/.hs/projects/<uuid>`。 |
| `FLOW_USER_DIR` | 同一用户在本工作流的跨项目数据 | 运行时提供时可保存栏目偏好，别的工作流读写不到。本机在 `~/.hs/users/<uid>/plugin-memory-data/<工作流 ID>/data`。 |
| `FLOW_SHARED_USER_DIR` | 同一用户在你发布的所有工作流之间共享的数据 | 一个工作流保存的图片、视频要给你的另一个工作流用时写在这里，别的作者读写不到。本机所有工作流共用 `~/.hs/users/<uid>/plugin-shared-data/local`。 |

代码读取环境变量，不写死上表中的路径。`FLOW_USER_DIR` 为空时只保存本期设置；`FLOW_SHARED_USER_DIR` 为空时不共享。两个目录都可能被并发写入（`FLOW_SHARED_USER_DIR` 还会被你的几个工作流同时写），要加锁或原子更新。项目文件也要考虑工具和编辑器同时修改，默认模板的 `update` 会在锁内重读文件再保存。

## 接下来读什么

[理解一次更新](concepts.md) · [编写工具](../guides/tools.md) · [调试](../guides/debugging.md) · [检查发布内容](../guides/publishing.md) · [完整示例](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples) · [开发指南](../README.md)
