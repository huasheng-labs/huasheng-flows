/** 联网查资料：官方 web_search 网页搜索，按网址去重累积进 exec/research.json，渲染成 exec/research.md 给模型读。 */

import { webSearch } from 'huasheng-flow-sdk'
import { FILES, readJson, writeFile, writeJson } from './files.ts'
import { truncate } from './images.ts'

const SNIPPET_MAX = 900

interface Db {
  queries: Array<{ q: string; range: { gte: string; lte: string } | null; new: number; error?: string }>
  results: Array<{ q: string; date: string; title: string; site: string; url: string; snippet: string }>
}

const today = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)

/** web_search 的 date 是 Unix 毫秒，换成北京时间的 YYYY-MM-DD；没有发布时间时为空串。 */
export const beijingDate = (ms?: number) => (ms === undefined || !Number.isFinite(ms) ? '' : new Date(ms + 8 * 3600_000).toISOString().slice(0, 10))

/** 起止日期一起给（对应 web_search 的 after / before），只给一端时另一端补齐。 */
function dateRange(days?: number, since?: string, until?: string) {
  if (since || until) return { gte: since ?? '2000-01-01', lte: until ?? today() }
  if (days) return { gte: new Date(Date.now() + 8 * 3600_000 - days * 86400_000).toISOString().slice(0, 10), lte: today() }
  return null
}

export async function research(
  opts: { queries: string[]; days?: number; since?: string; until?: string; top_k?: number; sites?: string[]; reset?: boolean },
  signal?: AbortSignal
): Promise<{ searched: Array<{ q: string; found: number; new: number; error?: string }>; total: number; file: string }> {
  const queries = opts.queries.map((q) => q.trim()).filter(Boolean)
  const db: Db = (!opts.reset && readJson<Db>(FILES.researchDb)) || { queries: [], results: [] }
  const seen = new Set(db.results.map((r) => r.url))
  const range = dateRange(opts.days, opts.since, opts.until)
  const res = await Promise.all(
    queries.map(async (q) => {
      try {
        // web_search 只搜网页：count / block_sites / after·before，结果读 url、site_name，date 是 Unix 毫秒
        const r = await webSearch(
          {
            query: truncate(q),
            count: Math.min(opts.top_k ?? 8, 50),
            block_sites: ['baijiahao.baidu.com'],
            ...(range ? { after: range.gte, before: range.lte } : {}),
            ...(opts.sites?.length ? { sites: opts.sites } : {}),
          },
          { signal }
        )
        return { q, list: r.results ?? [] }
      } catch (e) {
        return { q, list: [], error: (e instanceof Error ? e.message : String(e)).slice(0, 300) }
      }
    })
  )
  const searched = res.map(({ q, list, error }) => {
    let added = 0
    for (const x of list) {
      const url = x.url ?? ''
      if (!url || seen.has(url)) continue
      seen.add(url)
      added++
      db.results.push({ q, date: beijingDate(x.date), title: x.title ?? '', site: x.site_name ?? '', url, snippet: (x.summary ?? '').slice(0, SNIPPET_MAX) })
    }
    db.queries.push({ q, range, new: added, ...(error ? { error } : {}) })
    return { q, found: list.length, new: added, ...(error ? { error } : {}) }
  })
  writeJson(FILES.researchDb, db)
  writeFile(FILES.research, renderMd(db))
  return { searched, total: db.results.length, file: FILES.research }
}

function renderMd(db: Db): string {
  const out = ['# 联网资料', '', '由 hd_research 生成，不要手改。写稿和写 plan 只用这里有的事实；每条结尾是来源链接。', '', '## 搜过的词', '']
  for (const x of db.queries) {
    const rng = x.range ? `${x.range.gte} ~ ${x.range.lte}` : '不限时间'
    out.push(`- ${x.q}（${rng}，新增 ${x.new} 条${x.error ? `，失败：${x.error.slice(0, 60)}` : ''}）`)
  }
  out.push('', '## 结果（按发布日期从新到旧）', '')
  ;[...db.results]
    .sort((a, b) => b.date.localeCompare(a.date))
    .forEach((r, i) => {
      out.push(`### ${i + 1}. [${r.date || '日期不明'}] ${r.title}`, r.snippet.replace(/\n/g, ' '), `来源：${r.site ? `${r.site} ` : ''}${r.url}（搜索词：${r.q}）`, '')
    })
  return out.join('\n')
}
