# 用卡片让用户确认方案

[English](gui.en.md) · **简体中文**

用户需要在对话中选择或修改内容时，可以用 MCP Apps 卡片。卡片不是项目快照：卡片用来收集决定，[快照](snapshot.md)告诉编辑器要预览和导出什么。默认模板的 `src/storyboard-card.ts` 就是一张能运行的分镜确认卡。也可以从更小的[标题卡示例](https://github.com/huasheng-labs/huasheng-flows/blob/main/docs/snippets/title-card.ts)读起。[从夯到拉排行榜示例](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples/tier-list/)用一张选图卡在出片前收集用户的选择。卡片的外观按[卡片设计规范](card-design.md)来做。

## 把工具连到卡片

**交给 AI**：在编程助手里打开工作流项目，把这段发给它：

```text
请给这个工作流加一张卡片，让用户在对话里 ［要确认或选择什么］。照 src/storyboard-card.ts（或 https://github.com/huasheng-labs/huasheng-flows/blob/main/docs/snippets/title-card.ts）的写法：卡片 HTML 注册成 ui:// 资源，出卡工具用 _meta.ui.resourceUri 指向它，卡片上的按钮走 visibility: ['app'] 的工具，再给模型一个效果相同的工具，方便直接在对话里回复的用户。决定写进项目文件，按方案 ID 拒绝过期或重复的操作。外观按 https://github.com/huasheng-labs/huasheng-flows/blob/main/docs/guides/card-design.md 来。以 flow.runtime.json 锁定的 SDK 版本为准，读 node_modules/huasheng-flow-sdk/docs/PLUGIN-SPEC.md 和类型声明，不要凭记忆猜接口。在主 agent 指令里写清什么时候出卡。改完在 hs flow shell 里跑 bun run typecheck，停掉 dev 后运行 hs flow pack，告诉我改了哪些文件和怎么在 dev 页面上验收。不要发布。
```

**自己动手**：

1. 把卡片 HTML 注册为 `ui://` 资源，MIME 类型设为 `text/html;profile=mcp-app`。工具的 `_meta.ui.resourceUri` 指向同一个 URI。
2. 用 `content` 给模型一句简短的说明，用 `structuredContent` 给卡片方案 ID 和展示数据。每次调用都产生一张新卡片，历史卡片不能假设自己展示的是最新方案。
3. 以「确认」按钮为例：在同一个服务上注册操作，设置 `_meta.ui.visibility: ['app']`。用户点击时，通过 `app.callServerTool` 传入方案 ID 和决定。写入项目数据前检查 ID；方案已过期或已处理时，拒绝重复操作。给模型提供一个效果相同的操作，方便不点卡片、直接回复的用户。

## 刷新后保留决定

把决定写入项目，不要只放在 iframe 变量或浏览器存储里。等用户交互时再按需读取，不要每次挂载就查询：重新打开对话可能一次挂载多张历史卡片。如果这次编辑改变了预览，保存后按[工作流概念](../concepts/concepts.md)里的方式通知页面刷新。

卡片调用工具时，客户端默认等待 60 秒。较慢的操作要显式设置超时并转发进度；即使在卡片里延长等待，平台的上限仍是 10 分钟。GUI 方法和卡片对外提供的工具有不同的时限，见[平台规则](platform-rules.md)。

改模板卡片时，把需求说具体。**交给 AI**：

```text
在现有分镜卡上加一个「需要修改」选项。指出点按钮和直接在对话里回复分别怎样更新同一份已保存方案。两种方式都不能把方案记为已确认，也不能开始配音。接口以项目已安装的 huasheng-flow-sdk 为准。改完跑 bun run typecheck 并运行 hs flow pack，不要发布。
```

用一份草稿分别试两种操作：你应该还能修改方案，旧卡片不能覆盖改后的版本。

## 在浏览器里验收

**交给 AI**：卡片要你自己在浏览器里点。把这段发给编程助手，让它把环境和清单准备好：

```text
请在后台运行 hs flow dev，把网页地址给我，再列出这张卡片的验收步骤：确认一次后刷新、点旧卡片、改用对话回复。不要替我在页面里发消息，创建项目和对话会花积分。我试完把结果告诉你，有问题再改源码并重启 dev。
```

**自己动手**：运行 `hs flow dev`，确认一次方案，刷新页面，再打开旧卡片。刷新后应该仍能看到已保存的决定，点击旧卡片不能再次应用它。再走一遍不点按钮、直接在对话里回复的路径。类型检查和打包通过，都不能代替这三项交互验证。
