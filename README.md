# 花生 Flow 开发手册

[English](README.en.md) · **简体中文**

Flow 把你的创作方法变成可以反复运行的工作流。换个题目，花生依然按你的规则写稿、等你确认、制作成片。

**[做第一个工作流](docs/tutorials/quickstart.md)** · [按功能找做法](docs/README.md) · [查 SDK 与规格](reference/README.md)

只想用一个已有的工作流拍视频？[直接用它出片](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/videos/with-a-flow.md)，不需要先写工程。

## 拆开看一眼

一个栏目，每期拆开一件日用品。[机械表样片](https://www.huasheng.cn/studio/53)只供参考，本仓库不含它的源码。把下面这段和三个输入一起发给 AI 助手，先做文字演练。

> 看到一个物件，先拍动作，再拆开讲原理，最后装回去重放。给了定稿就保留原文。先给我看分镜，等我点头再制作。请用下面三个输入试写，不登录花生、不创建项目、不花积分。
>
> 1. **机械表。** 从秒针走动开始，拆开机芯，再回到表盘。
> 2. **换成圆珠笔。** 保留三镜顺序，镜头全换。结构不明确时先要资料。
> 3. **给两句定稿。** “慢一点。再看一次，藏在笔杆里的动作。” 保留这两句，别为了凑三镜再加一句。

准备把规则写进工程时，先[安装 hs](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/install.md)，需要时[接入编程助手](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/connect.md)，再按[默认模板教程](docs/tutorials/quickstart.md)创建、修改和验证。**在开发页创建项目和对话会消耗积分。**

## 已经有一个工程

- **先让用户选声音。** [音色卡](docs/guides/shared-components.md) · [配音](docs/guides/narration.md)
- **改完稿再开拍。** [交互卡片](docs/guides/gui.md) · [工具](docs/guides/tools.md)
- **做完一镜先显示一镜。** [快照与时间线](docs/guides/snapshot.md)
- **从完整实现学起。** [资讯快报和排行榜](docs/examples/README.md)

查包格式、沙箱和 API，先看工程 `flow.runtime.json` 中的 `sdkVersion`，对照本机 SDK 与[对应版本参考](reference/README.md)。

## 交给别人用

[用 hs 调试和打包](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/flows.md) · [发布前检查](docs/guides/publishing.md) · [审核与公开](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/flows/publishing.md)

在花生工作流库发布自己的作品。想改进教程、示例或组件，请看[贡献指南](CONTRIBUTING.md)。本仓库资料遵循 [MIT 许可证](LICENSE)。

[反馈开发资料问题](https://github.com/huasheng-labs/huasheng-flows/issues) · [反馈 hs 命令问题](https://github.com/huasheng-labs/huasheng-cli/issues)。请附版本、最小输入、预期和实际结果，去掉凭据、带签名的链接和用户数据。
