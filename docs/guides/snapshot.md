# 项目快照

[English](snapshot.en.md) · **简体中文**

项目快照是 `getSnapshot()` 返回的东西：视频时间线和展示元数据。平台调它来显示预览、时间轴和文稿，以及导出视频。这页讲快照约定、渐进出片和常见模式。

## 快照约定

以[资讯快报示例](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/news-brief/src/project.ts)为例，`load` 读取项目文件。`src/provider.ts` 里的 `getSnapshot()` 用这一次读取的内容生成时间线和编辑页展示数据。

```ts
import { serveFlowProject, type FlowProjectProvider } from 'huasheng-flow-sdk'
import { load, toMt, presentation } from './project.ts'

const provider: FlowProjectProvider = {
  async getSnapshot() {
    const doc = load()
    return {
      revision: doc.revision,
      timeline: toMt(doc),
      presentation: presentation(doc),
    }
  },
}

await serveFlowProject(provider)
```

快照有三个字段：

| 字段 | 类型 | 规则 |
|---|---|---|
| `revision` | number | 非负整数，不会减小。数据变了就增加它 |
| `timeline` | MTProject | 视频：决定预览和导出。必填字段：`id`、`composition.size`、`composition.duration` |
| `presentation` | object | 可选。分段（`chapters: number[]`，升序切分点，不含 0 和片尾）和文稿（`scripts.cues`，每句 `{start, end, text}`，建议按起点排序、避免重叠） |

每次调用都从项目文件推导快照；不要单独存一份「已发布」副本。新项目还没有分镜时，返回一个合法的空时间线。`null` 明确表示没有快照；页面停在全屏对话。读错误时抛异常而不是返回 `null`，让平台保留上一版有效快照。

## 渐进出片

通过先交骨架、再逐镜替换占位来显示进度。用户看到视频一点点成形，不用等全部完成。

**第 1 步：确认分镜后，立刻交骨架**

分镜一确定，配音和画面还没生成之前，交一版快照，每个分镜放一个生成中的占位：

```json
{
  "type": "placeholder",
  "duration": 3.5,
  "userData": { "pending": true }
}
```

把这些占位存进项目文件，调 `notifyFlowProjectUpdated()`。页面进入编辑页，每个分镜显示「生成中」。

**第 2 步：逐镜替换占位**

配音好了，在独立音轨上添加 `audio` 节点并更新时长，保留画面轨上的占位。画面好了，把占位换成带 `src` 的 `video` 或 `image` 节点。每次替换后都保存并通知。

**第 3 步：标记失败**

分镜失败时，标记占位：

```json
{ "type": "placeholder", "duration": 3, "userData": { "pending": false, "failed": true } }
```

页面显示失败分镜。重试成功后换成真实节点。

**常见错误：**
- 等全部完成才第一次通知 → 用户看不到进度。
- 用不带 `pending: true` 的普通 `placeholder` 节点 → 页面不会进入编辑页。
- 先交音频或字幕 → 页面还在对话页。画面轨至少要有一个带 `src` 的节点或一个 `pending` 占位。

**交给 AI**：让编程助手按这三步改出片流程，并写一个双分镜用例：

```text
请把这个工作流改成渐进出片：分镜一确认就交骨架快照（每镜一个 userData.pending: true 的占位），配音和画面好一镜换一镜，失败的镜标 failed，每步先保存项目文件再 await notifyFlowProjectUpdated()。以项目锁定版本的 node_modules/huasheng-flow-sdk/docs/PROJECT-SNAPSHOT.md 和类型声明为准，不要凭记忆猜字段。按已安装的 SDK 类型写一个双分镜测试：先测刚确认时的状态，再测只有第一镜有画面时的状态，用模拟的素材结果，不要真的生成画面。跑 bun test 和 bun run typecheck，告诉我改了哪些文件。
```

**自己动手**：按上面三步改 `src/project.ts` 里的时间线转换和写入流程，再写同样的双分镜测试。第二份快照里，第一镜画面应该有 `src`，第二镜仍在生成中，版本号不能倒退。连续读取同一份数据两次也不应触发制作。[从夯到拉排行榜示例](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples/tier-list/)按这三步渐进出片，可以对照它的 provider 和测试。

[设置左侧文稿和画面字幕](subtitles.md)

## 校验与拒收

SDK 在返回快照前校验字段。平台采纳前检查媒体地址，采纳后再在后台保存。排查时先看失败发生在哪一步。

| 检查项 | 核对方法 |
|---|---|
| 项目 | 提供 `timeline.id`、`timeline.composition.size` 和 `timeline.composition.duration`。每次项目数据变化都要递增 `revision`。 |
| 媒体 | 云端使用平台支持的 HTTPS 地址。本地文件先上传，再把返回的 `url` 写进快照。 |
| 分段 | `presentation.chapter.chapters` 中的切分点必须严格递增，排除 0 和片尾。 |
| 文稿 | `presentation.scripts.cues` 每句都要满足 `0 <= start < end`。句子之间重叠或乱序只会提示，快照仍可被采纳。 |

**交给 AI**　把下面的任务交给编程助手。

```text
请在 src/provider.ts 调用 serveFlowProject(provider) 前添加 onSnapshotRejected 回调，把事件的 version、stage 和 reason 输出到 stderr，保持项目数据不变。以项目锁定的 huasheng-flow-sdk 类型为准。在 hs flow shell 里执行 bun run typecheck。
```

**自己动手**　在上面的示例中，调用 `serveFlowProject(provider)` 之前给 provider 添加可选回调。

```ts
provider.onSnapshotRejected = ({ version, stage, reason }) => {
  console.error('Snapshot', version, stage, reason)
}
```

`adopt` 表示平台没有采纳这版快照。根据 `reason` 中的字段位置修正写入逻辑。`persist` 表示平台已采纳，但后台保存失败。先检查上传的文件是否存在、能否读取。平台已记录原因，避免再用 `log.*` 重复上报。

## 接下来读什么

| 你想做的事 | 去哪读 |
|---|---|
| 理解项目布局 | [项目结构](../concepts/project.md) |
| 加 agent 能调的工具 | [工具](tools.md) |
| 找出为什么某处失败了 | [调试](debugging.md) |
| 发布工作流 | [发布](publishing.md) |
