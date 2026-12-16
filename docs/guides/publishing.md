# 发布前检查和详情页

[English](publishing.en.md) · **简体中文**

先确认别人能用你的工作流做完一条视频。打包只检查交付的文件，提交审核和向所有人公开是后续两个决定。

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

写给使用者看：说清要提供什么、能得到什么、要等多久、大概花多少积分、不支持什么。安装、调试、源码结构属于 `README.md`，不要写进详情页。`hs flow init` 生成的模板第一行是 `<!-- hs:description-template -->` 标记，写完删掉。截图和样片放在 `docs/` 这类不进包的目录；用相对路径引用时，hs 发布前会上传并替换成 https 地址。大小上限和支持的格式以项目锁定版本的作者手册为准（0.6.28 见 [DEVELOPMENT.md](https://github.com/huasheng-labs/huasheng-flows/blob/main/reference/sdk/0.6.28/DEVELOPMENT.md) 第 8 节的「详情页说明」），也可以运行 `hs help flow-description` 查看。

名称说清做哪类视频，简介用一句话写清给谁、做什么，封面用一帧真实的成片画面。[资讯快报示例](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples/news-brief/)带有一份可以对照的详情页。

助手交回草稿后，以第一次使用的人的身份读一遍，核对每条说法都在 dev 里见过。

## 用不同输入验收

- 用两份不同的输入检查承诺的效果。试一次改稿和重新打开项目，确保过期卡片不会重复触发制作。
- 对照已确认的稿件检查编辑器预览和导出结果。创建项目、对话和制作可能消耗积分，先约定试做范围。
- 分开记录已通过的工程检查、实际试过的行为和还未验证的部分。

## 提交后怎么做

先看 `hs version`，按[对应的发布指南](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/flows/publishing.md)提交和跟进。只想查进度时不要重新提交，可能替换还在审核的版本。已有公开版时，先[核对试用的版本](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/flows/publishing.md#用自己的工作流测一条视频)，再决定是否[公开](https://github.com/huasheng-labs/huasheng-cli/blob/main/docs/flows/publishing.md#公开下架与再次发布)。审核状态、权限和参数以当前 hs 的 `hs docs read flows/publishing --lang zh` 为准。
