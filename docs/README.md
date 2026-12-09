# 工作流开发教程

[English](README.en.md) · **简体中文**

这些页面讲怎么做好一个工作流：项目怎么组织、快照怎么交、卡片怎么做、发布前查什么。它们适用于当前的 SDK 和 hs；某个字段、某条命令的准确定义，分别以 [SDK 参考](../reference/README.md)和 hs 的[命令参考](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/reference/cli.md)为准。

每页都给两条路：「交给 AI」是可以直接复制给编程助手（DeepSeek Harness、Codex、Claude Code、Cursor 等）的需求，「自己动手」是完整的手动步骤和验收方法。提示词会让助手以项目锁定的 SDK 版本为准、做类型检查和打包，并在发布、公开或花积分前停下等你同意。

## 学习路径

第一次做工作流，按顺序读：

| 步骤 | 页面 | 读完能做什么 |
|---|---|---|
| 1 | [做第一个工作流](quickstart.md) | 在本地跑起模板，改一条导演指令，预览并打包 |
| 2 | [工作流概念](concepts.md) | 分清工作流调花生、花生调工作流两个方向，知道谁负责刷新页面 |
| 3 | [项目结构](project.md) | 知道每个文件做什么、哪些进包、怎么加依赖 |
| 4 | [项目快照](snapshot.md) | 交出合法的时间线，做渐进出片和字幕 |
| 5 | [工具](tools.md) | 调用配音、素材、生成和上传，按规则处理媒体地址 |
| 6 | [用卡片让用户确认方案](gui.md) | 在对话里用卡片收集决定，刷新后不丢 |
| 7 | [发布](publishing.md) | 检查包内容，写好详情页，发布并管理版本 |

## 按主题查

| 主题 | 页面 |
|---|---|
| 卡片和页面的外观 | [卡片与页面设计规范](card-design.md) |
| 复用现成的卡片交互 | [使用公共组件](shared-components.md) |
| 超时、包、错误码等平台限制 | [平台规则与限制](platform-rules.md) |
| 花积分前的检查、工具设计 | [最佳实践](best-practices.md) |
| 日志、dev shell、常见错误 | [调试](debugging.md) |
| 升级项目锁定的 SDK | [升级工作流项目](upgrading.md) |
| 可以直接复制的卡片代码 | [标题卡示例](snippets/title-card.ts) |

## 其他资料

| 资料 | 内容 |
|---|---|
| [SDK 参考](../reference/README.md) | 按 SDK 版本存放的规范和类型声明，只读 |
| [示例工作流](../examples/) | 可以直接运行、拿来改的完整工作流 |
| [公共组件](../packages/) | 按 git 标签引用的卡片组件 |
| [huasheng-cli 文档](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/overview.md) | hs 的安装、AI 客户端接入、做视频和命令参考 |
