# 发布

[English](publishing.en.md) · **简体中文**

发布让工作流进入花生的工作流库，别人能用它做视频。这页讲发布前要做好的事：检查包里有什么、写详情页、选名称和封面，以及审核和版本对使用者意味着什么。每条命令的完整参数见 hs 的[命令参考](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/reference/cli.md#工作流)。

## 打包和检查

**交给 AI**：在编程助手里打开工作流项目，把这段发给它：

```text
请做发布前检查：停掉这个项目的 hs flow dev，运行 hs flow pack --json。把完整文件清单和 findings 报给我，把 .mcp.json 的每个入口对应到包里的文件，标出疑似私有素材、凭据或测试项目数据的路径（只列路径，不要打印内容）。不确定步骤就先运行 hs docs read flows/publishing --lang zh。到这里就停，不要发布。
```

**自己动手**：停掉 dev 会话，打包：

```bash
hs flow pack
```

`pack` 打印检查结果和包内容。确保没有凭据、用户数据、项目数据或私有素材进去。它也检查 `DESCRIPTION.md` 存在且不再是模板。有错误级别的问题时打包失败（`FLOW_PACK_INVALID`），按 `findings` 修好再打包。

不要把检查当成发布授权。自己复核助手列出的可疑路径和警告；打包检查通过不等于工作流已上架。

## 写好详情页

花生的工作流详情页正文就是项目根目录的 `DESCRIPTION.md`。第一个「如何使用」类标题之前的内容显示为描述，之后的内容显示为使用方法。没有这份文件，使用者只能看封面和一句简介来猜工作流能做什么。

**交给 AI**：把这段发给编程助手：

```text
请为这个工作流写 DESCRIPTION.md：先运行 hs help flow-description 看格式要求，再读 agents/ 和 src/，按「能做什么、效果展示、如何使用、注意事项」写给使用者看。耗时和积分只写我在 dev 里实测过的数，没测过的标出来问我。不写安装和源码结构，删掉模板标记，运行 hs flow pack 确认没有详情页警告。不要发布。
```

**自己动手**：按推荐结构写：

```markdown
# 工作流名称
> 一句话：做什么视频、适合谁

## 能做什么
- 输入：用户要提供什么（文稿、主题、素材……）
- 产出：画幅、大致时长、风格、是否带配音和字幕
- 适合：场景和人群

## 效果展示
![成片截图](docs/sample.png)

## 如何使用
1. 选择这个工作流新建项目，填入……
2. 确认分镜、配音……
3. 制作完成后在编辑页预览、调整并导出

## 注意事项
- 大概耗时与积分、不支持的内容、已知限制
```

写给使用者看：说清要提供什么、能得到什么、要等多久、大概花多少积分、不支持什么。安装、调试、源码结构属于 `README.md`，不要写进详情页。`hs flow init` 生成的模板第一行是 `<!-- hs:description-template -->` 标记，写完删掉。截图和样片放在 `docs/` 这类不进包的目录；用相对路径引用时，hs 发布前会上传并替换成 https 地址。大小上限和支持的格式以项目锁定版本的作者手册为准（0.6.26 见 [DEVELOPMENT.md](../reference/sdk/0.6.26/DEVELOPMENT.md) 第 8 节的「详情页说明」），也可以运行 `hs help flow-description` 查看。

名称说清做哪类视频，简介用一句话写清给谁、做什么，封面用一帧真实的成片画面。[资讯快报示例](../examples/news-brief/)带有一份可以对照的详情页。

助手交回草稿后，以第一次使用的人的身份读一遍，核对每条说法都在 dev 里见过。

## 发布与审核

提交后版本先过机器审核（`reviewing`），再看它要不要人工审核，最后决定公开还是只给你自己用。被拒（`rejected`）时 `review_reason` 说明原因。

| `stage` | 什么意思 | 谁能用 |
|---|---|---|
| `reviewing` | 机器审核正在检查包 | 谁都不能 |
| `self-only` | 过审了，但你没勾自动公开 | 只有你 |
| `staged` | 过审了，等花生审核通过后公开 | 谁都不能，直到公开 |
| `listed` | 已公开 | 所有人 |
| `rejected` | 没过审 | 谁都不能 |

**测试阶段就用默认的仅自见。** 不带 `--auto-release` 发布，过审后就是一个只有你看得见的正式版本：用它做一条视频，看效果没问题再公开。

### 第一次发布

**交给 AI**：发布要你本人同意。确认名称、简介和封面后，把这段发给编程助手：

```text
我同意把这个工作流发布成仅自见版本，不要加 --auto-release。名称：［名称，1–10 个字］，简介：［一句话简介］，封面：［封面图片路径或 https 地址］。先停掉 hs flow dev，运行 hs flow pack 确认没有错误和详情页警告，再运行 hs flow publish --cover ［封面］ --name "［名称］" --summary "［简介］"。把 flow_id、version_code 和 stage 告诉我；stage 是 reviewing 就过几分钟运行 hs flow publish --resume 跟进。被拒时把 review_reason 原样给我。不要运行 hs flow release。
```

**自己动手**：

```bash
hs flow publish --cover ./cover.png --name "一分钟科普" --summary "把你的文稿做成一分钟带旁白的科普短片"
```

第一次发布需要封面、名称和简介。`publish` 会重新打包，并把 `DESCRIPTION.md` 作为详情页一起提交。它返回工作流 ID（`flow_id`）、版本号（`version_code`）和 `stage`。

返回 `reviewing` 时，稍后运行 `hs flow publish --resume` 跟进审核；它不会重新打包、上传或提交新版本。用 `hs flow show <id>` 或 `hs flow ls --mine` 查看自己工作流的状态。

### 用仅自见版本测一条视频

**交给 AI**：这一步会花积分。把这段发给编程助手：

```text
请用我仅自见的工作流 ［工作流 ID］ 做一条测试视频：先运行 hs flow show ［工作流 ID］ 确认版本已过审，再运行 hs account 告诉我余额。等我同意后再运行 hs make --flow ［工作流 ID］ --script "［一句测试需求］" --out ./test.mp4。完成后告诉我项目号、视频文件路径和实际花费。不要公开工作流。
```

**自己动手**：

```bash
hs make --flow 123 --script "三个关于西湖的冷知识" --out ./test.mp4
```

工作流还没有公开版本时，`hs make --flow <id>` 直接用仅自见版本建项目。工作流已经公开、你又在测下一个版本时，它仍然用公开版本，免得把别人在用的入口换成没验证的新版；要测新版本就用 `hs flow dev`。

### 公开

**交给 AI**：公开后网站上所有人都能用。确认要公开时，把这段发给编程助手：

```text
我同意公开工作流 ［工作流 ID］。请运行 hs flow release ［工作流 ID］，把返回的 version_code、stage 和 live_on_website 告诉我。报 FLOW_NOTHING_TO_RELEASE 或 FLOW_RELEASE_STALE 时停下，运行 hs flow show ［工作流 ID］ 把当前状态给我，不要重新发布。
```

**自己动手**：

```bash
hs flow release 123
```

`release` 把仅自见的版本转为公开版本，只有作者能做。想过审后直接公开、跳过这一步，第一次或以后发布时加 `--auto-release`：

```bash
hs flow publish --cover ./cover.png --name "一分钟科普" --summary "把你的文稿做成一分钟带旁白的科普短片" --auto-release
```

加了 `--auto-release` 的版本过审后可能停在 `staged`，等花生审核通过后公开。查进度、续传和查看自己工作流状态的命令见[命令参考](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/reference/cli.md#工作流)。

## 版本

从同一个目录再次运行 `hs flow publish` 会给同一个工作流加一个新版本，新版本同样要过审核。新版本公开之前（默认要你运行 `hs flow release`，加了 `--auto-release` 则在审核通过后），线上一直是旧版本。使用者已有的项目继续跑创建时的版本，新项目用最新上线版本。所以改动数据格式时，要让旧项目仍能按原样打开。

### 再次发布

**交给 AI**：确认要发新版本后，把这段发给编程助手：

```text
我同意给这个工作流发一个新版本，保持仅自见，不要加 --auto-release。先在 hs flow dev 打印的 hs flow shell 里运行 bun run typecheck，通过后停掉 dev，运行 hs flow pack 确认没有错误。然后运行 hs flow publish --changelog "［这次改了什么］"。把 flow_id、version_code 和 stage 告诉我；reviewing 时用 hs flow publish --resume 跟进。不要运行 hs flow release。
```

**自己动手**：

```bash
hs flow publish --changelog "分镜卡加上「需要修改」选项"
```

hs 会沿用这个目录保存的工作流 ID，也可以用 `--id <flow_id>` 指定。以后发布不需要再传封面、名称和简介。同一个工作流同时只审一个版本：上一个还在审时会报 `FLOW_REVIEW_IN_PROGRESS`，先用 `hs flow publish --resume` 跟进完再发。过审后同样是仅自见，满意了再 `hs flow release <id>`。

### 只改名称、简介、封面或详情页

**交给 AI**：把这段发给编程助手：

```text
请只更新工作流 ［工作流 ID］ 的展示内容，不改代码：［要改的名称、简介、封面或详情页］。改详情页就先改 DESCRIPTION.md，再运行 hs flow edit ［工作流 ID］ --description DESCRIPTION.md；改名称、简介、封面分别用 --name、--summary、--cover。运行前把要提交的内容给我看，等我同意。完成后告诉我 version_code 和 stage。
```

**自己动手**：

```bash
hs flow edit 123 --description DESCRIPTION.md
hs flow edit 123 --summary "把你的文稿做成一分钟带旁白的科普短片"
```

`hs flow edit` 提交一个只含展示内容的版本，它也要过审核。可以填的其他展示字段用 `hs flow fields` 查看，用 `--field <key>=<value>` 提交。`hs flow rm` 永久删除工作流，不能撤销，不要用它临时下架。

## 接下来读什么

| 你想做的事 | 去哪读 |
|---|---|
| 理解项目布局 | [项目结构](project.md) |
| 显示进度和结果 | [项目快照](snapshot.md) |
| 加 agent 能调的工具 | [工具](tools.md) |
| 找出为什么某处失败了 | [调试](debugging.md) |
| 发布后升级 SDK | [升级工作流项目](upgrading.md) |
