# 最佳实践

[English](best-practices.en.md) · **简体中文**

SDK 手册推荐的做法，按你遇到它们的顺序。

## 花费前检查余额

会派发很多子 agent 或批量调用付费工具的工作流，能在几分钟内花光用户的全部积分，在用户看到任何计划之前。

在开始前、在派发一批子 agent 或工作流前调用 `getPointBalance`：

```ts
import { getPointBalance } from 'huasheng-flow-sdk'

// 返回 undefined 表示够用，否则返回先告诉用户什么
export async function budgetWarning(count: number, perAgent: number): Promise<string | undefined> {
  const { total_remain: left } = await getPointBalance({})
  const need = count * perAgent
  if (left >= need) return undefined
  return `这需要大约 ${need} 积分，还剩约 ${left} 积分。`
}
```

- 每次调用读取实时余额。来自一个用户的过多排队调用会以可重试的 `-503` 失败，所以在决策点检查而不是轮询。
- 如果余额读不出来，调用会以 `-502` 失败。不要把这当成积分不足。
- 把同样的规则加进 `agents/main.md`，让模型也知道要检查。

可以让编程助手审查批量派发，不必真的生成样片。**交给 AI**：

```text
请审查这个工作流的批量派发：先模拟余额低于估算，再模拟查余额失败。分别列出用户会收到的提示和实际发起的付费调用次数。用模拟的 getPointBalance 写测试，不要调用线上服务、不要花积分；接口以项目已安装的 huasheng-flow-sdk 类型声明为准。
```

余额不足时，工作流应先让用户选择缩小范围，而不是直接派发。查询失败时，不应误报积分用完。两个测试都不需要花真实积分。

## 给模型精确的工具

- 在 `src/flow.ts` 里用官方 MCP SDK，带精确的 schema、描述和模型可读的结果。
- 只有只读工具设 `readOnlyHint: true`。用 `isError` 报告失败。
- 别让日志进 MCP stdout。
- 面向模型的参数优先用命名对象字段。模型网关拒绝某些 tuple 生成的 JSON Schema：暴露渐变为
  `{ position: number, color: string }[]`，不是 `[number, string][]`。
- 用 `withFlowErrors` 包装处理器，保留自定义错误码、消息、可重试性和细节。

## 报告进度

平台函数在第二个参数接受 `GatewayOpts.onProgress`。官方工具在上游有进度时报告真实进度；
用 `onProgress: (p) => reportProgress(ctx, p)` 转发它，让用户看到当前步骤。

## 在指令和 skill 之间拆分知识

- 把业务步骤放进 `agents/main.md`。
- 把 schema、单位、可编辑字段、工具选择和完成标准放进工作流的 skill。
- 解释实际音频时长、不完整素材和针对性编辑时不要重新创建整个视频。

## 用平台而不是重建它

- 用 `listBgm`、`recommendBgm` 和 `ossUploadPresign` 获取现有平台能力。
- 常见的卡片交互先看[公共组件](shared-components.md)，自己做卡片时按[卡片设计规范](card-design.md)统一外观。
- 平台提供并验证用户和项目身份；不要嵌入密钥，不要实现并行的 HTTP 或 MCP 客户端。
- 一次性模型判断（选图或裁图、拆字幕、选关键词、翻译）从插件代码调 SDK 的 `llm()`：
  每次调用是一次模型请求，平台会加上凭据。

## 持久化后再通知

先保存，再 `await notifyFlowProjectUpdated()`。GUI 处理器只需要成功返回；平台会重读。
卡片决策属于项目文件，这样重载后能保留它们。

## 接下来读什么

| 你想做的事 | 去哪读 |
| --- | --- |
| 理解快照契约 | [项目快照](snapshot.md) |
| 写工具 | [工具](tools.md) |
| 发布 | [发布](publishing.md) |
