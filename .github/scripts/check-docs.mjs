#!/usr/bin/env node
// Documentation checks for this repository. No dependencies; runs on Node 18+ or Bun.
//
// 1. Every local Markdown link and image in every *.md file resolves to a file or directory
//    in this repository, and every #anchor resolves to a heading in the target Markdown file.
//    External links (http:, https:, mailto:, ...) are not fetched.
// 2. Every authored page X.md under BILINGUAL_SCOPE has an X.en.md twin (and the reverse),
//    both carry the language switch line, and both have the same sequence of heading levels.
//
// Usage: node .github/scripts/check-docs.mjs

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', '.flow'])

// Authored bilingual pages. Paths are repository-relative; a directory covers everything below it.
const BILINGUAL_SCOPE = ['README.md', 'CONTRIBUTING.md', 'docs', 'reference']
// Copied verbatim from the SDK archive; not subject to the bilingual rule.
const BILINGUAL_EXCLUDE = ['reference/sdk']

const toPosix = (p) => p.split(sep).join('/')
const rel = (abs) => toPosix(relative(ROOT, abs))

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue
    const abs = join(dir, name)
    const st = statSync(abs)
    if (st.isDirectory()) walk(abs, out)
    else if (name.endsWith('.md')) out.push(abs)
  }
  return out
}

// Returns the lines of a Markdown file that are outside fenced code blocks, with line numbers.
function proseLines(text) {
  const lines = text.split(/\r?\n/)
  const out = []
  let fence = null
  lines.forEach((line, i) => {
    const m = line.match(/^ {0,3}(`{3,}|~{3,})/)
    if (m) {
      if (!fence) fence = m[1]
      else if (m[1][0] === fence[0] && m[1].length >= fence.length && line.trim() === m[1]) fence = null
      return
    }
    if (!fence) out.push({ line, no: i + 1 })
  })
  return out
}

function headings(text) {
  const out = []
  for (const { line } of proseLines(text)) {
    const m = line.match(/^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/)
    if (m) out.push({ level: m[1].length, text: m[2] })
  }
  return out
}

// GitHub-style heading anchors.
function slugify(raw) {
  const text = raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/`/g, '')
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\p{Pc}\- ]/gu, '')
    .replace(/ /g, '-')
}

const anchorCache = new Map()
function anchorsOf(abs) {
  if (anchorCache.has(abs)) return anchorCache.get(abs)
  const text = readFileSync(abs, 'utf8')
  const set = new Set()
  const seen = new Map()
  for (const h of headings(text)) {
    const base = slugify(h.text)
    const n = seen.get(base) ?? 0
    set.add(n === 0 ? base : `${base}-${n}`)
    seen.set(base, n + 1)
  }
  for (const m of text.matchAll(/<a\s+(?:name|id)="([^"]+)"/g)) set.add(m[1])
  anchorCache.set(abs, set)
  return set
}

function linksOf(text) {
  const out = []
  for (const { line, no } of proseLines(text)) {
    const prose = line.replace(/`[^`]*`/g, '')
    for (const m of prose.matchAll(/!?\[[^\]]*\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+"[^"]*")?\s*\)/g)) {
      out.push({ target: m[1].replace(/^<|>$/g, ''), no })
    }
    const def = prose.match(/^ {0,3}\[[^\]]+\]:\s*(\S+)/)
    if (def) out.push({ target: def[1].replace(/^<|>$/g, ''), no })
  }
  return out
}

const errors = []
const files = walk(ROOT)

// 1. Links and anchors
let checkedLinks = 0
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  for (const { target, no } of linksOf(text)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//')) continue
    checkedLinks++
    const hash = target.indexOf('#')
    const pathPart = hash === -1 ? target : target.slice(0, hash)
    const anchor = hash === -1 ? '' : target.slice(hash + 1)
    let decoded
    try {
      decoded = decodeURIComponent(pathPart)
    } catch {
      errors.push(`${rel(file)}:${no}: malformed link ${target}`)
      continue
    }
    const dest = pathPart === ''
      ? file
      : decoded.startsWith('/') ? join(ROOT, decoded) : resolve(dirname(file), decoded)
    if (!toPosix(dest).startsWith(toPosix(ROOT))) {
      errors.push(`${rel(file)}:${no}: link leaves the repository: ${target}`)
      continue
    }
    if (!existsSync(dest)) {
      errors.push(`${rel(file)}:${no}: missing target ${target}`)
      continue
    }
    if (anchor && dest.endsWith('.md') && statSync(dest).isFile()) {
      let a
      try { a = decodeURIComponent(anchor).toLowerCase() } catch { a = anchor }
      if (!anchorsOf(dest).has(a)) errors.push(`${rel(file)}:${no}: missing anchor #${anchor} in ${rel(dest)}`)
    }
  }
}

// 2. Bilingual pairs and heading parity
const inScope = (p) =>
  BILINGUAL_SCOPE.some((s) => p === s || p.startsWith(`${s}/`)) &&
  !BILINGUAL_EXCLUDE.some((s) => p === s || p.startsWith(`${s}/`))

let pairs = 0
for (const file of files) {
  const p = rel(file)
  if (!inScope(p) || p.endsWith('.zh.md')) continue
  const name = p.split('/').pop()
  if (p.endsWith('.en.md')) {
    if (!existsSync(file.replace(/\.en\.md$/, '.md'))) errors.push(`${p}: no Chinese page ${name.replace(/\.en\.md$/, '.md')}`)
    continue
  }
  const enFile = file.replace(/\.md$/, '.en.md')
  const enName = name.replace(/\.md$/, '.en.md')
  if (!existsSync(enFile)) {
    errors.push(`${p}: no English page ${enName}`)
    continue
  }
  pairs++
  const zh = readFileSync(file, 'utf8')
  const en = readFileSync(enFile, 'utf8')
  if (!zh.includes(`[English](${enName}) · **简体中文**`)) errors.push(`${p}: missing switch line "[English](${enName}) · **简体中文**"`)
  if (!en.includes(`[简体中文](${name}) · **English**`)) errors.push(`${rel(enFile)}: missing switch line "[简体中文](${name}) · **English**"`)
  const zl = headings(zh).map((h) => h.level)
  const el = headings(en).map((h) => h.level)
  if (zl.join() !== el.join()) {
    const i = zl.findIndex((l, k) => l !== el[k])
    const at = i === -1 ? Math.min(zl.length, el.length) : i
    errors.push(`${p}: heading levels differ from ${enName} at heading ${at + 1} (zh ${zl.length} headings [${zl.join('')}], en ${el.length} headings [${el.join('')}])`)
  }
}

console.log(`Checked ${files.length} Markdown files, ${checkedLinks} local links, ${pairs} bilingual pairs.`)
if (errors.length) {
  console.error(`\n${errors.length} problem(s):`)
  for (const e of errors) console.error(`  ${e}`)
  process.exit(1)
}
console.log('All documentation checks passed.')
