# 做第一个工作流

[English](quickstart.en.md) · **简体中文**

工作流是一个程序：它有自己的 agent、工具和编辑器集成，跑在花生上。这页让一个起始模板在本地跑起来。后面的事（项目布局、SDK、发布）在页底的链接里。

**自己开发**：从创建模板开始，在当前导演指令中写入“三句话、三个分镜、确认后配音”的规则，再按本页的预览和打包步骤检查。全程不需要编程助手。

**整单委托**：先[连接助手](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/connect.md)，选一个允许它写入的工作目录，把这段和下方[开发需求](#把开发需求交给编程助手)一起发给它，不必自己先跑初始化命令：

```text
请在这个目录用 hs flow init science-video 新建工作流（science-video 已存在就先检查，不要覆盖），再按后面的科普需求改模板。以项目锁定的 SDK 版本为准：看 flow.runtime.json 的 sdkVersion，读 node_modules/huasheng-flow-sdk/docs/ 和它的类型声明，不要凭记忆猜接口。改完在 hs flow dev 打印的 hs flow shell 里运行 bun run typecheck，停掉 dev 后运行 hs flow pack。交回工程路径、检查结果和预览方法。没有我的同意，不在页面里试制花积分，也不发布。
```

本页每个步骤也分开给了「交给 AI」和「自己动手」两种做法，可以一步一步来。

## 需要什么

- hs，装好并登录（[安装](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/install.md)）
- 桌面版 Google Chrome。本地开发不支持其他浏览器。
- macOS 13 或更新版本，或 Windows x64 带 WSL 2。支持 Intel Mac，但完整的本地工作流开发尚未在 Intel 硬件上验证过。

## 创建起始项目

**交给 AI**：在编程助手里打开想放源码的目录，把这段发给它：

```text
请先运行 hs version 和 hs auth status，确认 hs 已安装并登录；没登录就运行 hs auth login，把登录地址给我，由我在浏览器里确认。然后在当前目录运行 hs flow init science-video 创建工作流起始项目；science-video 已存在就停下告诉我，不要覆盖。完成后告诉我项目路径和 flow.runtime.json 里的 sdkVersion。先不要启动 hs flow dev。
```

**自己动手**：在 macOS 终端或 Windows PowerShell 里，进入想放源码的目录：

```bash
hs version
hs auth login
hs flow init science-video
cd science-video
```

`init` 创建带配音的视频起始模板并安装依赖，`flow.runtime.json` 锁定 SDK 和运行时版本。想要不带配音流程的最小骨架，加 `--template blank`。你可以直接预览原版、自己动手改，也可以先让编程助手做下面这个小改动。

想从更完整的工作流起步，也可以克隆本仓库，进入 [`examples/`](../examples/) 下的某个示例目录，同样运行 `hs flow dev`。本页仍以 `init` 模板为例，因为它的改动最小、最容易验收。

## 把开发需求交给编程助手

**交给 AI**：在编程助手里打开 `science-video` 目录，把下面的话发给它，**不是**发到花生网页的视频对话里：

```text
把这个模板改成制作科普短片的工作流。当用户提出科普问题并请你写稿时，只写三句话，依次是观察到的现象、原因和生活中的例子。用分镜卡展示草稿，一句话一个分镜。如果用户给的是现成文案，就保留原文。等用户确认后再制作配音和画面。

读 settings.json，找到当前使用的导演指令，中英文都改。复用现有卡片和工具。遇到 SDK 接口问题，以 flow.runtime.json 锁定的版本和项目 node_modules/huasheng-flow-sdk/ 下的文档、类型声明为准，不要照搬网上更新的版本，也不要凭记忆猜接口。改完在 hs flow dev 打印的 hs flow shell 里运行 bun run typecheck，停掉 dev 后运行 hs flow pack。告诉我改了哪些文件、检查结果、怎么验收。不要启动付费制作、升级或发布。
```

**自己动手**：打开 `settings.json`，看它选的是哪个主 agent（模板是 `agents/director.md`），在那份指令里写进同样的规则：写稿只写三句（现象、原因、生活中的例子），一句一个分镜，用户给的现成文案保留原文，用户确认分镜卡后才配音和出画面。不需要新增工具或依赖。改完按下面两节预览和检查。

## 在本地开发页试用工作流

**交给 AI**：把这段发给编程助手：

```text
请在 science-video 目录后台运行 hs flow dev。等它就绪后，把打印的网页地址和 hs flow shell 命令发给我，由我在 Chrome 里试用。不要加 --script，也不要替我在页面里发消息：创建项目和对话会花我的积分。我说停再停掉它。
```

**自己动手**：在模板目录运行：

```bash
hs flow dev
```

`dev` 在前台运行，用默认 Chrome 配置打开花生开发页，为这次预览创建项目。如果 Chrome 提示，请允许本地网络访问。要用另一个配置，传 `--no-open` 并自行打开终端打印的网址。开发时创建项目和对话都会消耗账号积分，先用短文案测试。

现在，把下面的**视频需求发给网页上运行的工作流**：

```text
为什么我们先看到闪电，后听到雷声？请写一段旁白，做成横屏短片。先让我确认文稿，再开始制作。
```

改过的版本应该在卡片上显示**三个分镜**：先讲现象，再解释原因，最后举一个生活中的例子。工作流应在这里等你决定，不开始配音。想继续制作时再确认卡片：编辑器应先出现生成中的分镜，再逐镜补上配音和画面。播放预览，核对旁白是否与确认过的文稿一致。

## 验证改动

**交给 AI**：把这段发给编程助手：

```text
请验证 science-video 的改动：在正在运行的 hs flow dev 打印的 hs flow shell 命令里运行 bun run typecheck。有错误就在电脑上的源码目录修（不要改 shell 里的副本），重启 dev 再查。通过后停掉 dev，在源码目录运行 hs flow pack，把文件清单和 findings 报给我。不要发布。
```

**自己动手**：保持 dev 运行，把它打印的 `hs flow shell <session-id>` 完整命令复制到另一个终端，在这个 shell 里运行 `bun run typecheck`。改代码要在电脑上的源码目录改，不要改 shell 里的副本。`dev` 只构建一次，运行的是冻结副本；改完用 Ctrl-C 停掉再启动，才能验证新版行为。

最后停掉 dev，在源码目录运行 `hs flow pack`，检查文件清单和打包提示。打包不会发布工作流，也不能代替分镜卡的交互验收。

首次启动会下载几百 MiB 的本地引擎，后续复用。源码留在 `science-video`；hs 自己的数据放在 `~/.hs` 下。

## 接下来读什么

| 你想做的事 | 去哪读 |
|---|---|
| 理解项目布局，每个文件是干什么的 | [项目结构](project.md) |
| 在网页里显示进度、字幕和结果 | [项目快照](snapshot.md) |
| 加 agent 能调的工具 | [工具](tools.md) |
| 找出为什么某处失败了 | [调试](debugging.md) |
| 发布工作流，让别人能用 | [发布](publishing.md) |
| 查一个 SDK 类型或字段 | [SDK 参考](../reference/README.md) |
| 看完整的工作流怎么组织 | [示例工作流](../examples/) |
