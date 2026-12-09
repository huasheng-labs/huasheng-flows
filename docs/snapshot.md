# 项目快照

[English](snapshot.en.md) · **简体中文**

项目快照是 `getSnapshot()` 返回的东西：视频时间线和展示元数据。平台调它来显示预览、时间轴和文稿，以及导出视频。这页讲快照约定、渐进出片和常见模式。

## 快照约定

`getSnapshot()` 是 `src/provider.ts` 里 `FlowProjectProvider` 上的方法：

```ts
import { serveFlowProject, type FlowProjectProvider } from 'huasheng-flow-sdk'
import { load, toMt } from './project.ts'

const provider: FlowProjectProvider = {
  async getSnapshot() {
    const doc = load()
    return {
      revision: doc.revision,
      timeline: toMt(doc),
      presentation: {
        chapter: { chapters: [12.5, 40] },
        scripts: { cues: [{ start: 0, end: 2.4, text: '第一句' }] },
      },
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
| `presentation` | object | 可选。分段（`chapters: number[]`，升序切分点，不含 0 和片尾）和文稿（`scripts.cues`，每句 `{start, end, text}`，排序且不重叠） |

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

配音好了，把占位换成 audio 节点，更新时长。画面好了，把占位换成带 `src` 的 `video` 或 `image` 节点。每次替换后都保存并通知。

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

**自己动手**：按上面三步改 `src/project.ts` 里的时间线转换和写入流程，再写同样的双分镜测试。第二份快照里，第一镜画面应该有 `src`，第二镜仍在生成中，版本号不能倒退。连续读取同一份数据两次也不应触发制作。[从夯到拉排行榜示例](../examples/tier-list/)按这三步渐进出片，可以对照它的 provider 和测试。

## 字幕：两件事是独立的

视频里的字幕和左侧文稿是独立的：

| 字段 | 影响哪里 | 不影响哪里 | 必填吗？ |
|---|---|---|---|
| `timeline.subtitles` | 视频：压进预览和导出里 | 左侧的文稿列表 | 可选。平台能帮你压字幕；你决定用不用 |
| `presentation.scripts` | 左侧文稿列表（只读，点一句跳转） | 视频：预览和导出里不显示 | 可选，但建议给 |

三种模式三选一：

**模式 1：字幕已经在画面里**

你的 html 分镜里有文字，或你自己把字幕烧进了视频。**不要设** `timeline.subtitles`，否则视频里出现两层字幕。照样设 `presentation.scripts`，给文稿列表。

**模式 2：让平台压字幕**

同时设 `timeline.subtitles`（srt/vtt/ass 文件）和 `presentation.scripts`，从同一份逐句时间戳生成。用户改字时一起改。

```json
{
  "subtitles": [{ "src": "https://boss.hdslb.com/.../voice.srt" }],
  "presentation": {
    "scripts": {
      "cues": [
        { "start": 0, "end": 3.5, "text": "第一句。" },
        { "start": 3.5, "end": 7.2, "text": "第二句。" }
      ]
    }
  }
}
```

**模式 3：成片不要字幕**

不设 `timeline.subtitles`。`presentation.scripts` 仍可以给，当文稿。

## 校验与拒收

SDK 在返回快照前校验。不合格的快照被拒收；页面停在上一版。原因返回给 `notifyFlowProjectUpdated()` 的调用方。

常见校验失败：

| 问题 | 错误 |
|---|---|
| 缺必填字段（`id`、`composition.size`、`composition.duration`） | 字段路径和「is required」 |
| `revision` 减小了 | 「revision must not decrease」 |
| 地址不合法（不是 https、读不到的域名） | 节点名和「invalid media URL」 |
| `presentation.chapter.chapters` 没升序或超出范围 | 「chapters must be ascending and within duration」 |
| `presentation.scripts.cues` 重叠或 `start >= end` | 「cues must not overlap」 |

**交给 AI**：把这段发给编程助手：

```text
请在 src/provider.ts 的 provider 上实现 onSnapshotRejected，把每次拒收的 error.message 和 error.detail 记进日志（用 SDK 的 log 或 stderr），不要在回调里改项目数据。签名以 node_modules/huasheng-flow-sdk/ 里锁定版本的类型声明为准。改完在 hs flow shell 里跑 bun run typecheck。
```

**自己动手**：在 provider 上实现 `onSnapshotRejected` 来看开发时的拒收：

```ts
const provider: FlowProjectProvider = {
  async getSnapshot() { /* ... */ },
  async onSnapshotRejected(error, context) {
    console.error('快照被拒：', error.message, error.detail)
  },
}
```

这个回调是可选的；它只记录拒收。把项目文件改对，让下一版快照合法。

## 接下来读什么

| 你想做的事 | 去哪读 |
|---|---|
| 理解项目布局 | [项目结构](project.md) |
| 加 agent 能调的工具 | [工具](tools.md) |
| 找出为什么某处失败了 | [调试](debugging.md) |
| 发布工作流 | [发布](publishing.md) |
