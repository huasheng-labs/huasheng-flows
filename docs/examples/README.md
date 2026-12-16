# 从作品看实现

[English](README.en.md) · **简体中文**

先选你想改的行为，再顺着实现看它如何保存、验证和展示结果。完整示例可以独立运行。试用前看示例说明中的输入、依赖和费用，网页创建项目和对话会花积分。

## 资讯快报里的两种记忆

[运行资讯快报](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples/news-brief)　输入一个新闻方向，选择新闻、审核分镜，制作竖屏快报。

1. **当期的决定**　用户在卡片上确认，或直接在对话里表示同意。[两个入口](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/news-brief/src/storyboard-card.ts#L102-L147)都检查方案状态。[确认后建立分镜](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/news-brief/src/flow.ts#L248-L271)，写入本期项目。[编辑器读快照](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/news-brief/src/provider.ts#L10-L15)。
2. **下期的偏好**　[主播署名和主题色](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/news-brief/src/host.ts)在运行环境提供用户目录时可以跨项目沿用。没有用户目录时只保存到本期。
3. **改造练习**　增加一个体育板块。用同一用户新建两期，检查署名可以沿用，选题和确认决定没有带到下一期。重开首期也要能读到原稿。

[工程目录](../concepts/project.md) · [卡片](../guides/gui.md) · [渐进出片](../guides/snapshot.md)

## 排行榜如何让用户选择

[运行从夯到拉排行榜](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples/tier-list)　给一个主题、一段文字或一份口播，观察它怎样组织排名、选图和配音。

读[音色卡接入代码](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/tier-list/src/flow.ts#L588-L605)。把选音色这一步换到自己的工作流里，分别用有、无预录样音的输入测试。只试听时不应产生付费合成请求，确认后才更新选择。

[复用组件](../guides/shared-components.md) · [音色与配音](../guides/narration.md) · [媒体处理](../guides/media.md)
