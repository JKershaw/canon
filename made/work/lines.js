// Writes the lines of a proposal into the text of a page. What a line is stands in canon/app/keeper/lines.md.
import path from 'node:path'
import { flat } from './util.js'

const POINT = /^(\s*)([-*+]|\d+[.)])(\s+)/, HEAD = /^ {0,3}#{1,6}(\s|$)/, TABLE = /^\s*\|/, RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/, FENCE = /^\s*(```+|~~~+)/, QUOTE = /^\s*>/
const cells = row => row.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map(one => one.trim())
/** The lines of a page with their place: { kind, from, end, last, text, words, mark }. `last` counts what belongs to it below. */
export function linesOf(text) {
  const rows = text.split(/\r\n|\n/), out = []
  let open = null, last = null, fence = null, comment = false, table = false, alone = null
  const attach = (i, row) => { if (alone) { alone.text += ' ' + row.trim(); alone.end = alone.last = i } else if (last) { last.text += ' ' + row.trim(); last.last = i } else out.push(alone = { kind: 'block', from: i, end: i, last: i, text: row.trim(), words: row.trim(), mark: '' }) }
  const begin = (kind, i, words, mark) => { last = { kind, from: i, end: i, last: i, text: words, words, mark }; out.push(last); return last }
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    if (fence) { if (row.trim()) attach(i, row); if (new RegExp(`^\\s*${fence[0]}{${fence.length},}\\s*$`).test(row)) { fence = null; alone = null } continue }
    if (comment) { comment = !row.includes('-->'); continue }
    if (/^\s*<!--/.test(row)) { open = null; comment = !row.includes('-->'); continue }
    if (!row.trim()) { open = null; table = false; alone = null; continue }
    const code = FENCE.exec(row)
    if (code) { open = null; alone = null; attach(i, row); fence = code[1]; continue }
    if (QUOTE.test(row)) { open = null; attach(i, row); continue }
    alone = null
    if (HEAD.test(row)) { open = null; table = false; last = null; continue }
    if (TABLE.test(row)) { open = null; if (!table) { table = true; if (RULE.test(rows[i + 1] ?? '')) { i++; continue } } if (!RULE.test(row)) begin('row', i, cells(row).filter(Boolean).join(': '), '|'); continue }
    table = false
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(row)) { open = null; continue }
    const point = POINT.exec(row)
    if (point && !(open?.kind === 'words' && /^\d/.test(point[2]) && !/^1[.)]/.test(point[2]))) { open = begin('point', i, row.slice(point[0].length).trim(), point[0]); continue }
    if (open) { open.text += ' ' + row.trim(); open.words = open.text; open.end = open.last = i } else open = begin('words', i, row.trim(), '')
  }
  return out.map(one => ({ ...one, text: flat(one.text) }))
}
const asRow = (text, like) => { const n = Math.max(1, cells(like).length), parts = text.split(/: /), own = parts.length > n ? [...parts.slice(0, n - 1), parts.slice(n - 1).join(': ')] : parts; return `| ${[...own, ...Array(Math.max(0, n - own.length)).fill('')].join(' | ')} |` }
const find = (lines, text) => lines.find(one => one.text === text) ?? lines.find(one => one.words === text)

/** `changes` are { was, text, after } as in proposals.json. Gives { text, lost }, with those that have no place in `lost`. */
export function writeLines(source, changes) {
  const end = source.includes('\r\n') ? '\r\n' : '\n', lost = [], behind = new Map()
  let rows = source.split(/\r\n|\n/)
  const now = () => linesOf(rows.join('\n'))
  const put = (text, after) => {
    const lines = now(), key = after ?? '', anchor = behind.get(key) ?? after, line = anchor ? find(lines, anchor) : null
    if (line) rows.splice(line.last + 1, 0, ...(line.kind === 'row' ? [asRow(text, rows[line.from])] : line.kind === 'point' ? [line.mark.replace(/\d+/, n => Number(n) + 1) + text] : ['', text, ...(rows[line.last + 1]?.trim() ? [''] : [])]))
    else {
      const head = anchor ? rows.findIndex(row => row.trim() === anchor && HEAD.test(row)) : -1
      if (anchor && head < 0) return false
      const next = lines.find(one => one.from > head), beyond = head < 0 ? -1 : rows.findIndex((row, i) => i > head && HEAD.test(row))
      if (next && (beyond < 0 || next.from < beyond)) rows.splice(next.from, 0, ...(next.kind === 'point' ? [next.mark.replace(/\d+/, '1') + text] : next.kind === 'row' ? [asRow(text, rows[next.from])] : [text, '']))
      else { let at = head >= 0 ? head + 1 : rows.findLastIndex(row => row.trim()) + 1; rows.splice(at, 0, '', text); if (rows[at + 2]?.trim()) rows.splice(at + 2, 0, ''); if (rows.at(-1) !== '') rows.push('') }
    }
    behind.set(key, text)
    return true
  }
  for (const one of changes) if (one.was == null) { if (!find(now(), one.text) && !put(one.text, one.after)) lost.push(one) }
  for (const one of changes) if (one.was != null) {
    const line = find(now(), one.was)
    if (!line) { if (one.text === null || !find(now(), one.text)) lost.push(one); continue }
    const more = line.text.slice(line.words.length)
    if (one.text === one.was) {
      // It only moves, with all that belongs to it.
      const block = rows.slice(line.from, line.last + 1), before = [...rows]
      rows.splice(line.from, block.length)
      if (!put(line.words, one.after)) { rows = before; lost.push(one); continue }
      if (line.last > line.end) { const there = find(now(), line.words); rows.splice(there.last + 1, 0, ...block.slice(line.end - line.from + 1)) }
    } else if (one.text === null) {
      rows.splice(line.from, line.last - line.from + 1)
      if (line.kind === 'words' && !rows[line.from - 1]?.trim() && !rows[line.from]?.trim()) rows.splice(line.from, 1)
    } else { const words = more && one.text.endsWith(more) ? one.text.slice(0, -more.length) : one.text; rows.splice(line.from, line.end - line.from + 1, line.kind === 'row' ? asRow(words, rows[line.from]) : line.mark + words) }
  }
  return { text: rows.join(end), lost }
}
/** All pages as they would be: { texts: Map, lost }. `pages` is a Map of the texts now, and `lines` those of the proposal. */
export function wouldBe(pages, lines) {
  const texts = new Map(), lost = [], get = page => texts.get(page) ?? pages.get(page) ?? null
  for (const page of new Set(lines.map(line => line.page))) {
    const own = lines.filter(line => line.page === page), head = own.find(line => line.title)
    if (get(page) === null) {
      if (own.some(line => line.was != null)) { lost.push(...own); continue }
      const name = path.posix.basename(page, '.md').replace(/[-_]+/g, ' '), title = head?.title ?? name[0].toUpperCase() + name.slice(1)
      let text = `# ${title}\n`
      own.forEach((line, i) => { const done = writeLines(text, [{ ...line, after: line.after ?? own[i - 1]?.text ?? null }]); text = done.text; lost.push(...done.lost) })
      texts.set(page, text.replace(/\n*$/, '\n'))
      const under = head?.under
      if (under && get(under) !== null) { const way = path.posix.relative(path.posix.dirname(under), page); if (!get(under).includes(`](${way}`)) { const all = linesOf(get(under)); texts.set(under, writeLines(get(under), [{ was: null, text: `[${title}](${way}).`, after: (all.findLast(one => one.kind === 'point') ?? all.at(-1))?.text ?? null }]).text) } }
    } else { const done = writeLines(get(page), own); texts.set(page, done.text); lost.push(...done.lost.map(one => own.find(line => line === one) ?? one)) }
  }
  return { texts, lost }
}
