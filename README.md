![花生 Flow 开发手册 · 花生在工作台上观察机械表](.github/assets/studio.webp)

<div align="center">

把每一集的拍法写进 **Flow**。

**[第一课](docs/tutorials/quickstart.md)** · [指南](docs/README.md) · [SDK](reference/README.md) · <sub>[English](README.en.md) · **简体中文**</sub>

</div>

## 拆开看一眼

[机械表的秒针为什么会动？](https://www.huasheng.cn/studio/53) 如果下一集讲圆珠笔，你会保留哪几个镜头？

试着把下面的规则交给 AI 助手。样片只供参考，这里没有收录它的源码。

```text
做一个拆解日用品的花生 Flow。
拍动作，拆开讲原理，装回去重放。
给了定稿就逐字保留，分镜等我确认。
只写文字，不登录、不建项目、不花积分。

先拍机械表，从秒针走动开始。
再换成圆珠笔，保留顺序，重写镜头。
结构不清楚时先问我要资料。
最后试试这两句定稿，不加台词。
“慢一点。
再看一次，藏在笔杆里的动作。”
```

准备把规则写进工程时，先[安装 hs](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/install.md)，需要时[接入编程助手](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/connect.md)，再按[默认模板教程](docs/tutorials/quickstart.md)创建、修改和验证。**在开发页创建项目和对话会消耗积分。**

只想按现成的拍法出片？[用 hs 运行已有的 Flow](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/videos/with-a-flow.md)。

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
