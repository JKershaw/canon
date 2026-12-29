// Pages as text: their blocks, their lines, and how they are shown. Everything becomes text nodes, so nothing in a page can run.
import { h } from './dom.js'

const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/, HEAD = /^(#{1,6})\s+(.*?)\s*#*\s*$/, RULE = /^\s*([-*_])(\s*\1){2,}\s*$/, FENCE = /^\s*(```+|~~~+)(.*)$/
const DIVIDE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/
const cells = row => row.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'))

/** A page's text as blocks: { kind, row, end, … }, with rows counted from 1. */
export function blocks(text) {
  const rows = String(text ?? '').split(/\r\n|\n/)
  function read(from, to, indent) {
    const out = []
    let i = from
    const bare = n => rows[n].slice(Math.min(indent, /^\s*/.exec(rows[n])[0].length))
    while (i < to) {
      const row = bare(i); let m
      if (!row.trim()) { i++; continue }
      if ((m = FENCE.exec(row))) {
        let n = i + 1; while (n < to && !rows[n].trim().startsWith(m[1])) n++
        out.push({ kind: 'code', row: i + 1, end: Math.min(n + 1, to), text: rows.slice(i + 1, n).map(r => r.slice(Math.min(indent, /^\s*/.exec(r)[0].length))).join('\n') }); i = n + 1; continue
      }
      if ((m = HEAD.exec(row))) { out.push({ kind: 'head', level: m[1].length, text: m[2], row: i + 1, end: i + 1 }); i++; continue }
      if (RULE.test(row) && !ITEM.test(row)) { out.push({ kind: 'rule', row: i + 1, end: i + 1 }); i++; continue }
      if (/^\s*>/.test(row)) { let n = i; while (n < to && /^\s*>/.test(rows[n])) n++; out.push({ kind: 'quote', row: i + 1, end: n, text: rows.slice(i, n).map(r => r.replace(/^\s*>\s?/, '')).join('\n') }); i = n; continue }
      if (row.includes('|') && i + 1 < to && DIVIDE.test(rows[i + 1]) && rows[i + 1].includes('-')) {
        const table = { kind: 'table', row: i + 1, head: cells(row), rows: [] }
        let n = i + 2; while (n < to && rows[n].trim() && rows[n].includes('|')) { table.rows.push({ row: n + 1, end: n + 1, cells: cells(rows[n]) }); n++ }
        table.end = n; out.push(table); i = n; continue
      }
      if ((m = ITEM.exec(row))) {
        const list = { kind: 'list', ordered: /\d/.test(m[2]), start: parseInt(m[2]) || 1, row: i + 1, items: [] }
        const deep = m[1].length
        while (i < to) {
          const r = bare(i), k = ITEM.exec(r)
          if (!r.trim()) { let n = i; while (n < to && !rows[n].trim()) n++; const next = n < to ? bare(n) : ''; if (n < to && (ITEM.exec(next)?.[1].length === deep || /^\s/.test(next) && /^\s*/.exec(next)[0].length > deep)) { i = n; continue } break }
          if (!k || k[1].length !== deep) break
          const inner = indent + deep + k[2].length + 1
          let n = i + 1, own = [k[3]]
          while (n < to && rows[n].trim() && !ITEM.test(rows[n]) && !FENCE.test(rows[n]) && !/^\s*>/.test(rows[n]) && !HEAD.test(rows[n])) own.push(rows[n++].trim())
          const ownEnd = n
          while (n < to && (!rows[n].trim() || /^\s*/.exec(rows[n])[0].length > indent + deep)) n++
          while (n > ownEnd && !rows[n - 1].trim()) n--
          list.items.push({ row: i + 1, end: ownEnd, text: own.join(' '), mark: /^\s*(?:[-*+]|\d+[.)])\s+/.exec(rows[i])[0], inside: read(ownEnd, n, Math.min(inner, indent + deep + 2)) })
          i = n
        }
        list.end = i; out.push(list); continue
      }
      let n = i + 1; const own = [row.trim()]
      while (n < to && rows[n].trim() && !HEAD.test(rows[n].trim()) && !ITEM.test(rows[n]) && !FENCE.test(rows[n]) && !/^\s*>/.test(rows[n]) && !(rows[n].includes('|') && n + 1 < to && DIVIDE.test(rows[n + 1]) && rows[n + 1].includes('-'))) own.push(rows[n++].trim())
      out.push({ kind: 'text', row: i + 1, end: n, text: own.join(' ') }); i = n
    }
    return out
  }
  return read(0, rows.length, 0)
}

const MADE = /^\**Made (only )?with(out)?\b/i
/** The lines of a text that can be true: { row, end, text }. */
export function linesOf(text) {
  const out = []
  let first = true, led = false
  const walk = list => { for (const b of list) {
    if (b.kind === 'head') { first = led = false; continue }
    // A quote that follows no line is a line of its own, marks and all, as the Keeper reads it.
    if (b.kind === 'quote' && !led) out.push({ row: b.row, end: b.end, text: b.text.split('\n').map(r => `> ${r}`.trim()).join(' '), quote: true })
    if (b.kind === 'text' || b.kind === 'table' || b.kind === 'list') led = true
    if (b.kind === 'text' && !MADE.test(b.text)) out.push({ row: b.row, end: b.end, text: b.text })
    if (b.kind === 'table') for (const r of b.rows) out.push({ row: r.row, end: r.end, text: r.cells.join(': '), table: true })
    if (b.kind === 'list') for (const i of b.items) { if (!MADE.test(i.text)) out.push({ row: i.row, end: i.end, text: i.text, mark: i.mark }); walk(i.inside) }
    first = false
  } }
  walk(blocks(text))
  return out
}

/** Words as they are read, without their Markdown. */
export const plain = s => String(s ?? '').replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|`)(.+?)\1/g, '$2').replace(/(^|\W)[*_]([^*_]+)[*_](?=\W|$)/g, '$1$2')

/** Where a link on a page leads: { page, at } inside the description, { out } outside of it, or null. */
export function leads(from, to) {
  if (/^https?:\/\//i.test(to)) return { out: to }
  if (/^[a-z][a-z0-9+.-]*:/i.test(to)) return null
  const [way, at] = to.split('#')
  if (!way) return { page: from, at }
  const steps = from.split('/').slice(0, -1)
  for (const s of way.split('/')) { if (s === '..') { if (!steps.length) return null; steps.pop() } else if (s && s !== '.') { try { steps.push(decodeURIComponent(s)) } catch { steps.push(s) } } }
  return { page: steps.join('/'), at }
}
/** All links of a text to other pages: [{ page, name }]. */
export const linksOf = (id, text) => { const out = []; for (const b of String(text ?? '').replace(/```[\s\S]*?```/g, '').matchAll(/(?<!!)\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g)) { const to = leads(id, b[2]); if (to?.page && /\.md$/.test(to.page) && to.page !== id) out.push({ page: to.page, name: plain(b[1]) }) } return out }

const INLINE = /(`+)(.+?)\1|!\[([^\]]*)\]\(([^)\s]*)[^)]*\)|\[((?:[^\[\]]|\[[^\]]*\])*)\]\(([^)\s]+)[^)]*\)|\*\*(.+?)\*\*|__(.+?)__|~~(.+?)~~|(?<![\w*])\*([^*\s](?:[^*]*[^*\s])?)\*(?![\w*])|(?<![\w_])_([^_\s](?:[^_]*[^_\s])?)_(?![\w_])|\\([\\`*_{}\[\]()#+.!|~-])/g
/** Text with its Markdown, as nodes. `link(words, to)` makes a link, or gives null. */
export function inline(text, link) {
  const out = []; let last = 0
  for (const m of String(text).matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index))
    last = m.index + m[0].length
    if (m[1]) out.push(h('code', m[2].trim() || m[2]))
    else if (m[3] !== undefined) out.push(h('span.drawing', m[3] ? `A picture: ${m[3]}` : 'A picture', h('span.faint', ` (${m[4]})`)))
    else if (m[5] !== undefined) out.push(link?.(inline(m[5], null), m[6]) ?? h('span', inline(m[5], null)))
    else if (m[7] ?? m[8]) out.push(h('strong', inline(m[7] ?? m[8], link)))
    else if (m[9]) out.push(h('s', inline(m[9], link)))
    else if (m[10] ?? m[11]) out.push(h('em', inline(m[10] ?? m[11], link)))
    else out.push(m[12])
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** Notes or an answer, shown as text with its Markdown. */
export function show(text, link) {
  const each = list => list.map(b => b.kind === 'head' ? h(`h${Math.min(6, b.level + 2)}`, inline(b.text, link)) : b.kind === 'code' ? h('pre', { tabindex: 0 }, h('code', b.text)) : b.kind === 'rule' ? h('hr') : b.kind === 'quote' ? h('blockquote', show(b.text, link))
    : b.kind === 'table' ? h('div.wide', { tabindex: 0 }, h('table', h('thead', h('tr', b.head.map(c => h('th', inline(c, link))))), h('tbody', b.rows.map(r => h('tr', r.cells.map(c => h('td', inline(c, link))))))))
      : b.kind === 'list' ? h(b.ordered ? 'ol' : 'ul', b.items.map(i => h('li', inline(i.text, link), each(i.inside)))) : h('p', inline(b.text, link)))
  return each(blocks(text))
}

export async function sha(text) {
  if (!globalThis.crypto?.subtle) return undefined
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('')
}

/** What is different between two lists of lines: [{ was, is, at }], with `at` as the place in the new one. */
export function changed(old, now) {
  const a = old.map(l => l.text), b = now.map(l => l.text), n = a.length, m = b.length
  let s = 0; while (s < n && s < m && a[s] === b[s]) s++
  let e = 0; while (e < n - s && e < m - s && a[n - 1 - e] === b[m - 1 - e]) e++
  const A = a.slice(s, n - e), B = b.slice(s, m - e), out = []
  const T = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1))
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) T[i][j] = A[i] === B[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1])
  let i = 0, j = 0, went = [], came = []
  const close = () => { for (let k = 0; k < Math.max(went.length, came.length); k++) out.push({ was: went[k] ?? null, is: came[k]?.text ?? null, at: came[k]?.at ?? null }); went = []; came = [] }
  while (i < A.length || j < B.length) {
    if (i < A.length && j < B.length && A[i] === B[j]) { close(); i++; j++ }
    else if (j >= B.length || i < A.length && T[i + 1][j] >= T[i][j + 1]) went.push(A[i++])
    else { came.push({ text: B[j], at: s + j }); j++ }
  }
  close()
  // What went in one place and came in another has only moved.
  const moved = new Set(out.filter(c => c.is && out.some(d => d.was === c.is)).map(c => c.is))
  return out.map(c => ({ ...c, was: moved.has(c.was) ? null : c.was, is: moved.has(c.is) ? null : c.is })).filter(c => c.was !== null || c.is !== null)
}

/** A page's text with other words in one line, or without it if they are null. The sign of a list and the form of a table stay. */
export function withLine(text, line, words) {
  const end = text.includes('\r\n') ? '\r\n' : '\n', rows = text.split(/\r\n|\n/), row = rows[line.row - 1]
  if (words === null) { rows.splice(line.row - 1, line.end - line.row + 1); return rows.join(end) }
  words = words.replace(/\s*\n\s*/g, ' ').trim()
  let put
  if (line.quote) put = '> ' + words.replace(/^>\s*/, '').replaceAll(' > ', ' ')
  else if (line.table) { const count = cells(row).length, own = words.split(': '); put = `| ${(own.length > count ? [...own.slice(0, count - 1), own.slice(count - 1).join(': ')] : [...own, ...Array(count - own.length).fill('')]).map(c => c.replace(/\|/g, '\\|')).join(' | ')} |` }
  else put = (line.mark ?? /^\s*/.exec(row)[0]) + words
  rows.splice(line.row - 1, line.end - line.row + 1, put)
  return rows.join(end)
}
/** A page's text with a new line after another one, or at its end. */
export function withNew(text, after, words) {
  const end = text.includes('\r\n') ? '\r\n' : '\n', rows = text.replace(/\s+$/, '').split(/\r\n|\n/), all = linesOf(text), put = words.replace(/\s*\n\s*/g, ' ').trim()
  const at = after ?? all.at(-1)
  if (!at || at.table || !at.mark) { const n = at && !at.table ? at.end : rows.length; rows.splice(n, 0, '', '- ' + put, ...(rows[n]?.trim() ? [''] : [])) }
  else rows.splice(at.end, 0, at.mark.replace(/\d+/, '1') + put)
  return rows.join(end) + end
}
