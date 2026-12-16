# 给工作流添加工具

[English](tools.en.md) · **简体中文**

想直接使用现有能力？先看[配音和试听](narration.md)或[素材、上传和 HTML 录制](media.md)。当一组操作需要重复执行或要校验输入时，把它写成工作流自己的工具。

## 给 agent 加一个工具

**交给 AI**：在编程助手里打开工作流项目，把这段发给它：

```text
请给这个工作流加一个模型能调的工具：［工具做什么、输入什么、返回什么、要不要花积分］。照 src/flow.ts 里现有工具的写法用官方 MCP SDK 注册，写清 title、description 和 inputSchema；需要平台能力就调 huasheng-flow-sdk 的函数。以项目锁定的 SDK 版本为准：看 flow.runtime.json 的 sdkVersion，读 node_modules/huasheng-flow-sdk/docs/ 和它的类型声明，不要凭记忆猜接口。结果要写进项目文件的，保存后调用 notifyFlowProjectUpdated()。在 agents/ 的主 agent 指令里写清什么时候调用；frontmatter 有 tools: 就把新工具加进去。改完在 hs flow shell 里跑 bun run typecheck，停掉 dev 后运行 hs flow pack。告诉我改了哪些文件、怎么在 dev 页面上验收。不要在页面里试制花积分，也不要发布。
```

**自己动手**：

1. 在 `src/flow.ts`（或 `.mcp.json` 里声明模型工具的那个服务）用官方 MCP SDK 注册工具：精确的输入 schema、给模型看的描述、模型能读懂的结果。只读工具设 `readOnlyHint: true`，失败用 `isError` 报告。做法见[最佳实践](best-practices.md#给模型精确的工具)。
2. 在处理函数里调对应的 SDK 函数。函数签名以项目锁定版本的类型声明为准（`node_modules/huasheng-flow-sdk/`，或 [SDK 参考](../../reference/README.md)里同版本的 `index.d.ts`）。
3. 结果要进预览时，先写进项目文件，再 `await notifyFlowProjectUpdated()`。
4. 在 `agents/` 的主 agent 指令里写一句什么时候调用它。frontmatter 用 `tools:` 收窄了工具时，把新工具加进去，名字形如 `mcp__plugin_<工作流名>_<服务名>__<工具名>`（见[从夯到拉排行榜示例](https://github.com/huasheng-labs/huasheng-flows/blob/main/examples/tier-list/agents/main.md)）。
5. 重启 `hs flow dev`，在 `hs flow shell` 里运行 `bun run typecheck`，在页面上让 agent 调一次；停掉 dev 后运行 `hs flow pack`。

## 先查余额

**SDK 调用**　`getPointBalance({})`

**模型工具**　`mcp__huasheng-tools__get_point_balance`

派很多子 agent 或批量调付费工具的工作流，能在几分钟内花光用户的积分。开始批量工作前，先查余额：

```ts
import { getPointBalance } from 'huasheng-flow-sdk'

export async function checkBatchBalance(agentCount: number, costPerAgent: number) {
  const { total_remain } = await getPointBalance({})
  const estimatedCost = agentCount * costPerAgent
  return { total_remain, estimatedCost, enough: total_remain >= estimatedCost }
}
```

查询只读，不花积分。`total_remain` 已去掉过期和冻结的积分，进行中的调用可能还没扣款，估算时要留余量。若 `enough` 为 `false`，先暂停派发，告诉用户余额和预计花费，让用户决定是否缩小范围。查询失败时提示余额暂时查不到。

## 接下来读什么

| 你想做的事 | 去哪读 |
|---|---|
| 理解项目布局 | [项目结构](../concepts/project.md) |
| 显示进度和结果 | [项目快照](snapshot.md) |
| 找出为什么某处失败了 | [调试](debugging.md) |
| 发布工作流 | [发布](publishing.md) |
