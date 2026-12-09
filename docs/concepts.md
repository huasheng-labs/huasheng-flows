# 工作流概念

[English](concepts.en.md) · **简体中文**

工作流（Flow）是可复用的视频创作程序。它理解用户输入、使用生产工具、持久化项目状态，
并把结果暴露给花生用于预览和导出。

## SDK 连接的两个方向

工作流运行在容器里，与花生双向通信。

| 方向 | API | 做什么 |
| --- | --- | --- |
| 工作流调花生 | `tts`、`asr`、`materialSearch`、其他生成的函数 | 生产能力。模型也有相同的官方网关工具 |
| 工作流通知花生 | `notifyFlowProjectUpdated()` | 持久化变更后让主机重读快照 |
| 工作流唤醒 agent | `notifyAgent({ id, message })` | 插件拥有的后台作业有结果；agent 空闲时主机会启动一轮让它继续 |
| 花生调工作流 | `FlowProjectProvider`、`serveFlowProject` | 你实现的项目快照和 GUI 操作 |

## 你要写的文件

| 文件 | 用途 |
| --- | --- |
| `huasheng-flow.json` | 身份、版本、平台配置 |
| `.mcp.json`、`settings.json` | 进程入口和主 agent 选择 |
| `agents/main.md` | 业务步骤、工具、完成标准 |
| `skills/` | 给工作流自己的运行时 agent 的业务知识 |
| `src/project.ts` | 持久化数据和时间线转换 |
| `src/provider.ts` | 快照 getter 和 GUI 处理器 |
| `src/flow.ts` | 面向模型的业务工具 |
| `package.json`、`bun.lock`、`flow.runtime.json` | 依赖和执行版本固定 |
| `flow.pack.json` | 你的构建和 ZIP 文件选择 |

项目数据文件你自己命名和设计；平台只定义 `getSnapshot` 返回什么（starter 用 `doc.json`）。
模型工具和 provider 是独立进程：它们共享文件，不共享模块内存。

想在自己的工作流里看清这条边界，**交给 AI**：

```text
从点击分镜确认按钮开始，追到第一个生成中的分镜出现。指出处理函数、它写入的文件，以及平台随后读取的 provider 方法。先不要改代码。
```

按回答中的位置对照源码：这条路径中间应该有一次项目文件写入，仅修改工具进程里的内存变量不能更新编辑器。

## 快照

`getSnapshot` 返回 `{ revision, timeline, presentation? }`，不是裸的时间线，并且每次读取
都从当前业务文件推导出来。getter 不能跑模型、合成音频或改数据。

`revision` 是非负、不递减的整数；更低的值会被拒绝。

## 谁刷新页面

| 写入者 | 页面怎么更新 |
| --- | --- |
| 模型直接编辑文件 | 内置 `notify_flow_project_updated` |
| 工作流工具、hook 或后台任务 | 保存，然后 `await notifyFlowProjectUpdated()` |
| GUI 处理器 | 成功返回；平台自动重读 |
| 没有显式通知 | 运行时在结束 run 前重读 |

## 接下来读什么

| 你想做的事 | 去哪读 |
| --- | --- |
| 做第一个工作流 | [快速开始](quickstart.md) |
| 了解工程结构 | [工作流工程](project.md) |
| 提供预览和导出所需的时间线 | [项目快照](snapshot.md) |
| 在对话里请用户做决定 | [交互卡片](gui.md) |
| 写模型能调的工具 | [工具](tools.md) |
