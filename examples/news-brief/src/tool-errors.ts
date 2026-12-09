import type { CallToolResult } from '@modelcontextprotocol/server'
import { ErrorCode, normalizePluginCode, readErrorPayload } from 'huasheng-flow-sdk'

/** Keep the code and retry advice when MCP serializes an author's error, including on SDK 0.6.12. */
export function flowErrorResult(err: unknown): CallToolResult {
  const payload = readErrorPayload(err, ErrorCode.PLUGIN_ERROR)
  const message = payload?.message ?? (err instanceof Error ? err.message : String(err))
  const { code, changed } = normalizePluginCode(payload?.code)
  return {
    isError: true,
    content: [{ type: 'text', text: message }],
    structuredContent: { ...payload, code, message, retryable: !changed && (payload?.retryable ?? false) },
  }
}

export function withFlowErrors<A extends unknown[], R extends CallToolResult>(handler: (...args: A) => R | Promise<R>) {
  return async (...args: A): Promise<CallToolResult> => {
    try { return await handler(...args) }
    catch (err) { return flowErrorResult(err) }
  }
}
