# 做第一个工作流

[English](quickstart.en.md) · **简体中文**

做一个可反复使用的科普栏目。观众给一个问题，工作流就写三句话，分别讲现象、原因和生活中的例子。每句一个分镜，先给用户看，确认后再配音和制作画面。用户带来定稿时，保留原文。

这次沿用默认模板的卡片和工具，只改导演指令。最后换一道题，看看同样的规则是否依然生效。

## 需要什么

- 在 macOS 13 或更高版本、或带 WSL 2 的 Windows x64 上[安装 hs](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/install.md)。支持 Intel Mac，完整流程尚未在 Intel 硬件上验证。
- 准备桌面版 Google Chrome 和一个可写的空目录。首次使用会下载几百 MiB 的本地引擎，后续复用。hs 的数据默认保存在 `~/.hs`。
- **开发页创建项目和对话会消耗账号积分**，配音、生成画面也可能产生费用。只想先看工程时可以停在改完指令这一步。

选择[交给编程助手](#把开发需求交给编程助手)或[自己动手](#创建起始项目)，做完一种就进入[试用](#在本地开发页试用工作流)。

## 把开发需求交给编程助手

先[连接助手](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/connect.md)，在允许它写入的空目录里，把下面这一整段发给**编程助手**。它会从创建工程开始。登录由你本人确认。

```text
请在当前目录开发一个花生科普工作流。先运行 hs version 和 hs auth status 检查环境。未登录时运行 hs auth login 并把登录地址交给我确认。用 hs flow init science-video 创建工程，若同名目录已存在就停下，保留原文件。
从 settings.json 找到生效的导演指令，修改中英文的写稿规则。用户提出科普问题并请你写稿时，用三个简短完整的句子依次讲现象、原因和一个生活中的例子，每句一个分镜。用户给了定稿时保留原文。两种情况都先展示分镜卡，用户确认后才制作配音和画面。沿用现有卡片和工具。
以 flow.runtime.json 锁定的 SDK 为准，核对 node_modules/huasheng-flow-sdk/docs/ 和类型声明。先告诉我工程位置、改动和版本。未经我同意，不试制、不花积分、不升级、不发布。
我同意预览后，在 science-video 里运行 hs flow dev，不加 --script，交回网页地址和打印的 shell 命令。由我在网页上测试。你在对应的 hs flow shell 中运行 bun run typecheck。我试完后停掉本次 dev，在源码目录运行 hs flow pack。报告文件清单、警告和未验证项。
```

助手给出地址后，直接去[试用工作流](#在本地开发页试用工作流)。如果只让助手改了指令，下面有手动启动预览的方法。

## 创建起始项目

**自己动手**时，在空目录的终端或 PowerShell 中运行以下命令。若 `hs auth status` 显示未登录，先执行 `hs auth login`，在浏览器确认后再建工程。

```bash
hs version
hs auth status
```

```bash
hs flow init science-video
cd science-video
```

`init` 创建带配音流程的模板，安装依赖，把 SDK 和运行时版本锁在 `flow.runtime.json`。另有 `--template blank` 最小骨架，本课用默认模板。

打开 `settings.json`。默认的 `"agent": "director"` 指向 `agents/director.md`。找到允许代写文稿的步骤，同步修改中文和英文对应段落，保留原有的分镜确认、余额检查和制作步骤。

```text
当用户提出科普问题并明确请你写稿时，写三个简短完整的句子，依次讲现象、原因、生活中的例子。一句一个分镜。用户提供定稿时，保留原文。两种情况都先展示分镜卡，用户确认后才制作配音和画面。

When asked to write a science explainer, draft three short, complete sentences covering an observation, the reason and an everyday example. Give each sentence its own shot. Keep any supplied final script verbatim. In both cases, show the storyboard and wait for approval before making narration and visuals.
```

准备试用时，在工程目录运行以下命令，保持终端打开。

```bash
hs flow dev
```

## 在本地开发页试用工作流

`dev` 会打印会话 ID、网页地址和进入会话的命令。默认使用 Chrome 的默认配置打开开发页。需要其他浏览器配置时，用 `--no-open` 启动，自己在 Chrome 打开打印的网址。若提示本地网络访问，请允许。

现在把问题发给**花生开发页里的工作流**。不要在问题里提示写几句。先试第一行，愿意继续花积分时再试其他两行。每个输入都用新的项目，结束上一次测试后重新启动 `hs flow dev`，打开这次打印的地址。

| 要验证什么 | 给工作流的输入 | 预期结果 |
| --- | --- | --- |
| 规则生效 | 为什么先看见闪电，后听见雷声？请写一段科普旁白。 | 分镜卡上三句三镜，先说现象，再讲原因，最后举例，等待确认。 |
| 换题复用 | 冰为什么浮在水上？请写一段科普旁白。 | 换了内容，结构和确认步骤保持不变。 |
| 尊重定稿 | 请用这份定稿做视频。“桌上的冰块渐渐融化了。杯底留下了一小摊水。” | 保留两句原文，仍然等你确认。 |

只有准备继续制作时才确认卡片。编辑器应该先显示生成中的分镜，再逐镜补上配音和画面。播放预览，核对旁白与确认稿是否一致。

## 验证改动

1. 保持 `dev` 运行，在另一终端粘贴这次打印的完整 `hs flow shell <session-id>` 命令。在该会话内运行 `bun run typecheck`，完成后退出 shell。
2. 有错误时在电脑上的源码目录修改。`dev` 运行的是启动时的副本，改完要用 Ctrl-C 停掉本次会话，重新启动再测。
3. 试用结束后停掉本次 `dev`，在 `science-video` 源码目录运行 `hs flow pack`，确认清单包含改过的导演文件，查看 `findings`。若提示详情页仍是模板，准备发布时再按[发布指南](../guides/publishing.md)补齐。

分别记录工程检查和网页试用的结果。打包不会发布工作流。跳过了试制，就把实际配音和画面标为未验证。若只有长句或短句的分镜数量不对，检查模板的 `skills/storyboard/SKILL.md` 有没有拆分长句或合并短句。

## 接下来读什么

- [把自己的栏目写成规则](../concepts/design.md)，决定哪些要求要用代码检查。
- [跟踪一次分镜确认](../concepts/concepts.md)或[查看工程结构](../concepts/project.md)。
- [排查开发问题](../guides/debugging.md)或[查对应版本的 SDK](../../reference/README.md)。
- [浏览完整示例](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples)或[返回开发指南](../README.md)。
