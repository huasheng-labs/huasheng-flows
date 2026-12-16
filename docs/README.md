# 工作流开发手册

[English](README.en.md) · **简体中文**

**[做第一个工作流](tutorials/quickstart.md)**　从空目录开始，改一条导演指令，在开发页验证它，检查打包文件。完成这节课后按需要查阅下方内容。

## 理解工作流

1. [怎样设计一个栏目](concepts/design.md)　每期都遵守什么规则，哪些由用户决定？
2. [工作流怎样运行](concepts/concepts.md)　从一次对话到编辑器出现分镜，谁负责什么？
3. [工程和项目数据](concepts/project.md)　指令、工具、项目数据和用户偏好各放在哪里？

## 我想让用户看到什么变化？

| 任务 | 做法 | 验收 |
|---|---|---|
| 在对话里确认或修改方案 | [交互卡片](guides/gui.md) · [外观与交互规范](guides/card-design.md) | 刷新后选择仍在，旧卡片不能覆盖新稿。 |
| 选音色、听样音、配旁白 | [复用音色卡](guides/shared-components.md) · [配音](guides/narration.md) | 缺少样音时不意外合成，分镜采用真实音频时长。 |
| 搜索、生成或上传素材 | [媒体和 HTML 录制](guides/media.md) | 检查素材来源和预览，核对导出画面。 |
| 给导演加一项能力 | [编写工具](guides/tools.md) · [余额、错误与进度](guides/best-practices.md) | 模拟余额不足和查询失败，检查是否误发付费请求。 |
| 确认后逐镜显示进度 | [快照和时间线](guides/snapshot.md) | 第一镜已完成时，第二镜仍可显示生成中。 |
| 文稿能定位，成片只有一层字幕 | [字幕和文稿](guides/subtitles.md) | 预览和导出都检查一次，改稿后再查同步。 |

## 检查和交付

[排查故障](guides/debugging.md) · [平台限制](guides/platform-rules.md) · [打包与详情页](guides/publishing.md) · [评估升级影响](guides/upgrading.md)

[对照完整作品和源码](examples/README.md) · [查版本化 SDK 规格](../reference/README.md) · [查命令与审核行为](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/flows.md)
