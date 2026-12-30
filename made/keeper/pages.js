// Reading and changing the text of a page: its title, its lines, its links and the packs that it names
// (canon/app/keeper/lines.md, "What a line is"). Nothing here touches a file.
import path from 'node:path'
import { flat, alike } from './util.js'

const POINT = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(?=\S)/
const HEADING = /^ {0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/
const TABLE = /^\s*\|.*\|\s*$/
const RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/
const FENCE = /^\s*(`{3,}|~{3,})/
const QUOTE = /^\s*>/
const ROW = /^\s*\|.*(?<!\\)\|\s*$/
const BREAK = /^ {0,3}([-*_])(\s*\1){2,}\s*$/
const COMMENT = /^\s*<!--/

const cellsOf = row => row.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(cell => cell.trim())
/** The words of a row of a table, also if it was written as it stands in the file. Anything else stays as it is. */
export const rowWords = text => typeof text === 'string' && ROW.test(text) && !text.includes('\n') ? cellsOf(text).filter(Boolean).join(': ') : text
/** Words that are to stand in a row: a | among them isn't the end of a cell. */
export const inRow = words => rowWords(words).replace(/(?<!\\)\|/g, '\\|')
/** Whether this row of the file is the heading row of a table. */
export const headRow = (rows, i) => TABLE.test(rows[i] ?? '') && !RULE.test(rows[i]) && RULE.test(rows[i + 1] ?? '') && !TABLE.test(rows[i - 1] ?? '')
const LINK = /(!?)\[((?:[^\[\]\\]|\\.|\[[^\]]*\])*)\]\(\s*<?([^)\s>]*)>?(?:\s+"[^"]*")?\s*\)/g
const withoutCode = text => text.replace(/(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g, code => ' '.repeat(code.length))

/** The packs that a line names, if it does nothing else: { how: 'with' | 'without' | 'only', names: [{ name, link }] }, or null. */
export function packsIn(text) {
  const found = /^\**Made\s+(only with|without|with)\**\s*:?\s+(.+?)\.?\**$/is.exec(text.trim())
  if (!found) return null
  const names = [], rest = found[2].replace(LINK, (all, image, label, to) => { names.push({ name: label, link: to }); return ' \u0000 ' })
  for (const piece of rest.split(/\s*(?:,|;|\band\b|\0|&)\s*/i).map(one => one.replace(/^the packs?\s+/i, '').trim()).filter(Boolean)) {
    if (!/^[\p{Lu}\p{N}`][\p{L}\p{N}'’`_-]*(\s+[\p{L}\p{N}'’`_-]+){0,3}$/u.test(piece)) return null
    names.push({ name: piece.replace(/`/g, ''), link: null })
  }
  return names.length ? { how: found[1].toLowerCase() === 'only with' ? 'only' : found[1].toLowerCase(), names } : null
}

/**
 * A page as it is read: { title, opening, lines, links, packs, headings }. `lines` are
 * { row, end, last, text, firm, under, kind, mark }: `row` and `end` are its own rows, counted from 1, `last` the last row of what
 * belongs to it, `under` the row of its heading, `kind` one of `point`, `row`, `words` and `block`, `mark` the sign of the list.
 */
/** How many places a row is set in. */
const set = row => /^[ \t]*/.exec(row)[0].replaceAll('\t', '    ').length

export function parse(source) {
  const rows = String(source ?? '').replace(/^﻿/, '').split(/\r\n|\n|\r/)
  const blocks = [], headings = [], named = []
  let title = null, open = null, last = null, under = null, fence = null, comment = false, table = false, alone = null, quoting = false, indented = false
  const close = () => { open = null }
  const begin = one => { const block = { under, ...one, last: one.end }; blocks.push(block); last = block; return block }
  // What belongs to the line before it: a quote or a block of code.
  const attach = (at, row) => {
    if (alone) { alone.rows.push(row.trim()); alone.end = alone.last = at }
    else if (last && last.kind !== 'block') { last.more ??= []; last.more.push(row.trim()); last.last = at }
    else alone = begin({ row: at, end: at, rows: [row.trim()], kind: 'block', mark: '' })
  }
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i], at = i + 1
    if (fence) { if (row.trim()) attach(at, row); if (new RegExp(`^\\s*${fence[0]}{${fence.length},}\\s*$`).test(row)) { fence = null; alone = null } continue }
    if (comment) { if (row.includes('-->')) comment = false; continue }
    if (COMMENT.test(row)) { close(); comment = !row.includes('-->'); continue }
    if (!row.trim()) { close(); table = false; quoting = false; if (!indented) alone = null; continue }
    // Code that is set off by being set in, four places further than the paragraph or the point that it follows.
    if (!open && !FENCE.test(row) && set(row) >= 4 + (last?.kind === 'point' ? last.mark.length + 1 : 0)) { attach(at, row); indented = true; continue }
    if (indented) { indented = false; alone = null }
    const code = FENCE.exec(row)
    if (code) { close(); quoting = false; alone = null; attach(at, row); fence = code[1]; continue }
    if (QUOTE.test(row)) { close(); attach(at, row); quoting = !/^[\s>]*$/.test(row); continue }
    // A quote goes on in a row without its mark, as long as nothing else begins there.
    if (quoting && !HEADING.test(row) && !POINT.test(row) && !BREAK.test(row) && !TABLE.test(row)) { attach(at, row); continue }
    quoting = false
    alone = null
    const head = HEADING.exec(row)
    if (head) { close(); table = false; under = at; last = null; const text = flat(head[2] ?? ''); if (title === null && head[1].length === 1) title = text; headings.push({ row: at, level: head[1].length, text }); continue }
    if (TABLE.test(row)) {
      close()
      if (!table) { table = true; if (RULE.test(rows[i + 1] ?? '')) { i++; continue } }
      if (RULE.test(row)) continue
      begin({ row: at, end: at, rows: [cellsOf(row).filter(Boolean).join(': ')], kind: 'row', mark: '|' })
      continue
    }
    table = false
    if (BREAK.test(row)) { close(); continue }
    const point = POINT.exec(row)
    if (point && !(open && open.kind === 'words' && /^\d/.test(point[2]) && !/^1[.)]/.test(point[2]))) {
      open = begin({ row: at, end: at, rows: [row.slice(point[0].length).trim()], kind: 'point', mark: point[1] + point[2] + point[3] })
      continue
    }
    if (open) { open.rows.push(row.trim()); open.end = open.last = at } else open = begin({ row: at, end: at, rows: [row.trim()], kind: 'words', mark: '' })
  }
  const lines = []
  for (const { rows: own, more, ...block } of blocks) {
    const words = own.filter(Boolean).join(' '), packs = more ? null : packsIn(words)
    const line = { ...block, text: [words, ...(more ?? [])].join(' ').trim(), words, more: Boolean(more) }
    if (packs) { named.push({ ...packs, row: line.row, end: line.end }); continue }
    if (line.text) lines.push(line)
  }
  // What "All of this is firm" covers goes on to the next heading of the same or a higher level.
  const levelAt = row => headings.findLast(one => one.row <= row)?.level ?? 0
  let until = null
  for (const line of lines) {
    const level = levelAt(line.row)
    if (until !== null && headings.some(one => one.row > until.row && one.row < line.row && one.level <= until.level)) until = null
    line.firm = until !== null || /\bThis is firm\b/.test(line.text) || /(^|[\s*_])Firm\.[*_)]*$/.test(line.words)
    if (/\bAll of this is firm\b/.test(line.text)) { line.firm = true; until ??= { row: line.row, level: Math.max(1, level) } }
  }
  const links = [], clean = withoutCode(maskFences(rows).join('\n'))
  for (const found of clean.matchAll(LINK)) links.push({ image: found[1] === '!', label: found[2], to: found[3] })
  const first = lines.find(line => line.kind === 'words')
  return { title, opening: first?.text ?? null, lines, links, packs: named, headings }
}
function maskFences(rows) {
  let fence = null
  return rows.map(row => { if (fence) { if (new RegExp(`^\\s*${fence[0]}{${fence.length},}\\s*$`).test(row)) fence = null; return '' } const code = FENCE.exec(row); if (code) { fence = code[1]; return '' } return row })
}

/** The page that a link on `page` leads to, or null if it leads somewhere else. */
export function target(page, to) {
  if (!to || /^[a-z][a-z0-9+.-]*:|^\/\/|^#|^\//i.test(to)) return null
  let clean = to.split('#')[0].split('?')[0]
  try { clean = decodeURIComponent(clean) } catch {}
  if (!clean.toLowerCase().endsWith('.md')) return null
  const id = path.posix.normalize(path.posix.join(path.posix.dirname(page), clean))
  return id.startsWith('../') || id === '..' ? null : id
}
/** Any file among the pages that a link leads to, also a picture. */
export function fileAt(page, to) {
  if (!to || /^[a-z][a-z0-9+.-]*:|^\/\/|^#|^\//i.test(to)) return null
  let clean = to.split('#')[0].split('?')[0]
  try { clean = decodeURIComponent(clean) } catch {}
  const id = path.posix.normalize(path.posix.join(path.posix.dirname(page), clean))
  return id.startsWith('../') || id === '..' ? null : id
}
export const wayTo = (page, to) => { const way = path.posix.relative(path.posix.dirname(page), to); return way.split('/').map(one => one.replace(/[ ()%]/g, c => encodeURIComponent(c).replace('(', '%28').replace(')', '%29'))).join('/') }

/** The text of `page`, after the page `from` has become `to`: every link to it is changed. If it is the page itself, its own links are. */
export function relink(page, source, from, to) {
  const here = page === from ? to : page
  let fence = null
  return source.split(/(?<=\n)/).map(row => {
    if (fence) { if (new RegExp(`^\\s*${fence[0]}{${fence.length},}\\s*$`).test(row)) fence = null; return row }
    const code = FENCE.exec(row)
    if (code) { fence = code[1]; return row }
    const masked = withoutCode(row)
    return row.replace(LINK, (all, image, label, link, at) => {
      if (masked.slice(at, at + all.length) !== all) return all
      const goal = fileAt(page, link)
      if (goal === null) return all
      const next = goal === from ? to : goal
      if (next === goal && here === page) return all
      const tail = /[#?].*$/.exec(link)?.[0] ?? ''
      const i = all.lastIndexOf(link)
      return all.slice(0, i) + wayTo(here, next) + tail + all.slice(i + link.length)
    })
  }).join('')
}

const endOf = source => source.includes('\r\n') ? '\r\n' : '\n'
const cellsFor = (words, row, was = false) => {
  const cells = cellsOf(row), own = inRow(words).split(': '), filled = cells.flatMap((cell, i) => cell ? [i] : [])
  const fit = n => own.length > n ? [...own.slice(0, n - 1), own.slice(n - 1).join(': ')] : own
  // A row that is said anew keeps its empty cells where they were.
  const out = was && own.length === filled.length ? cells.map(cell => cell && own.shift()) : [...fit(cells.length), ...Array(Math.max(0, cells.length - own.length)).fill('')]
  return `|${out.map(cell => cell ? ` ${cell} ` : ' ').join('|')}|`
}
/** The line with these words. Words without the quote or the code that belongs to the line are enough. */
export const lineWith = (lines, words) => words == null ? undefined : lines.find(line => line.text === words) ?? lines.find(line => line.more && line.words === words) ?? (ROW.test(words) ? lines.find(line => line.kind === 'row' && line.text === rowWords(words)) : undefined)

/** The text of a page with these changes to its lines: [{ was, text, after, first }]. Each that has no place is left, and is in `lost`. */
export function write(source, changes) {
  const end = endOf(source)
  let rows = source.split(/\r\n|\n/)
  const lost = [], read = () => parse(rows.join('\n')).lines
  // What is new goes in first, while the lines that it stands after still have their old words.
  const put = (line, text, anchor) => {
    const lines = read(), after = anchor ? lineWith(lines, anchor.text) : null
    if (after) {
      const row = rows[after.row - 1]
      if (after.kind === 'row') rows.splice(after.last, 0, cellsFor(text, row))
      else if (after.kind === 'point') rows.splice(after.last, 0, after.mark.replace(/\d+/, n => String(Number(n) + 1)) + text)
      else rows.splice(after.last, 0, '', text, ...(rows[after.last]?.trim() ? [''] : []))
      return
    }
    // Under a heading, or before the first line of the page.
    const head = anchor?.heading ? rows.findIndex(row => row.trim() === anchor.heading) : -1
    const next = head >= 0 ? null : lines[0]
    let at = head >= 0 ? head + 1 : next ? next.row - 1 : rows.length
    if (head >= 0) while (at < rows.length && !rows[at].trim()) at++
    if (!next && head < 0) while (at > 0 && !rows[at - 1].trim()) at--
    const there = POINT.exec(rows[at] ?? ''), table = TABLE.test(rows[at] ?? '')
    // First in the table whose heading row it follows.
    if (head >= 0 && headRow(rows, head)) { rows.splice(head + 2, 0, cellsFor(text, rows[head])); return }
    if (table && next) { rows.splice(at, 0, cellsFor(text, rows[at])); return }
    rows.splice(at, 0, ...(at > 0 && rows[at - 1].trim() && !there ? [''] : []), (there ? there[0].replace(/\d+/, '1') : '') + text, ...(!there && (rows[at] ?? '').trim() ? [''] : []), ...(at >= rows.length ? [''] : []))
  }
  const fresh = changes.filter(one => one.was == null), others = changes.filter(one => one.was != null)
  const lastAfter = new Map()
  for (const change of fresh) {
    const lines = read()
    if (lineWith(lines, change.text)) continue
    const key = change.after ?? ''
    let anchor = lastAfter.get(key) ?? null
    if (!anchor && change.after != null && change.after !== '') {
      const line = lineWith(lines, change.after)
      if (line) anchor = { text: line.text }
      else if (rows.some((row, i) => row.trim() === change.after && (HEADING.test(row) || headRow(rows, i)))) anchor = { heading: change.after }
      else { lost.push(change); continue }
    }
    put(change, change.text, anchor)
    lastAfter.set(key, { text: flat(change.text) })
  }
  for (const change of others) {
    const lines = read(), at = lineWith(lines, change.was)
    if (!at) { if (!(change.text !== null && lineWith(lines, change.text))) lost.push(change); continue }
    const quoted = at.text.slice(at.words.length)
    const words = change.text === null ? null : quoted && change.text.endsWith(quoted) ? change.text.slice(0, -quoted.length) : change.text
    if (change.moves) {
      if (change.after === change.was) continue
      const block = rows.slice(at.row - 1, at.last), whole = at.kind === 'row' ? at.text : at.words
      rows.splice(at.row - 1, at.last - at.row + 1)
      const line = change.after ? lineWith(read(), change.after) : null
      const heading = !line && change.after && rows.some(row => row.trim() === change.after) ? { heading: change.after } : null
      if (change.after && !line && !heading) { rows.splice(at.row - 1, 0, ...block); lost.push(change); continue }
      put(change, whole, line ? { text: line.text } : heading)
      if (at.last > at.end) { const put = lineWith(read(), at.words); if (put) rows.splice(put.last, 0, ...block.slice(at.end - at.row + 1)) }
      continue
    }
    if (words === null) {
      rows.splice(at.row - 1, at.last - at.row + 1)
      // Two empty rows where a paragraph was become one.
      if (at.kind === 'words' && !rows[at.row - 2]?.trim() && !rows[at.row - 1]?.trim()) rows.splice(at.row - 1, 1)
    } else rows.splice(at.row - 1, at.end - at.row + 1, at.kind === 'row' ? cellsFor(words, rows[at.row - 1], true) : at.mark + words)
  }
  return { text: rows.join(end), lost }
}

/**
 * The lines of two lists beside each other: [{ change, was, is }] with the places in both lists, in the order of the new one.
 * `edited` is a line that stands where another one stood, between the same neighbours. Where more went than came, or more
 * came than went, each that stays is paired with the one most like it, in their order.
 */
export function beside(was, is) {
  const best = Array.from({ length: was.length + 1 }, () => new Uint32Array(is.length + 1))
  for (let i = was.length - 1; i >= 0; i--) for (let j = is.length - 1; j >= 0; j--) best[i][j] = was[i] === is[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1])
  const out = [], stretches = []
  let here = null
  for (let i = 0, j = 0; i < was.length || j < is.length;) {
    if (i < was.length && j < is.length && was[i] === is[j]) { here = null; out.push({ change: 'unchanged', was: i, is: j }); i++; j++; continue }
    if (!here) { here = { gone: [], come: [] }; stretches.push(here); out.push(here) }
    if (i < was.length && (j === is.length || best[i + 1][j] >= best[i][j + 1])) here.gone.push(i++); else here.come.push(j++)
  }
  // The same words in another place have moved.
  const come = new Map()
  for (const one of stretches) for (const j of one.come) come.set(is[j], [...come.get(is[j]) ?? [], j])
  const movedFrom = new Map(), movedAway = new Set()
  for (const one of stretches) for (const i of one.gone) { const list = come.get(was[i]); if (list?.length) { movedFrom.set(list.shift(), i); movedAway.add(i) } }
  const rows = []
  for (const one of out) {
    if (one.change) { rows.push(one); continue }
    const gone = one.gone.filter(i => !movedAway.has(i)), fresh = one.come.filter(j => !movedFrom.has(j)), pairs = pair(gone.map(i => was[i]), fresh.map(j => is[j]))
    const paired = new Map(pairs.map(([a, b]) => [fresh[b], gone[a]])), used = new Set(paired.values())
    let left = gone.filter(i => !used.has(i))
    for (const j of one.come) {
      if (movedFrom.has(j)) { rows.push({ change: 'moved', was: movedFrom.get(j), is: j }); continue }
      if (paired.has(j)) { for (const i of left.filter(i => i < paired.get(j))) rows.push({ change: 'removed', was: i, is: null }); left = left.filter(i => i > paired.get(j)); rows.push({ change: 'edited', was: paired.get(j), is: j }) }
      else rows.push({ change: 'added', was: null, is: j })
    }
    for (const i of left) rows.push({ change: 'removed', was: i, is: null })
  }
  return rows
}
/** Pairs two lists in their order, so that as many as possible are paired and the pairs are as alike as they can be. */
function pair(a, b) {
  if (!a.length || !b.length) return []
  if (a.length === b.length) return a.map((_, i) => [i, i])
  const score = Array.from({ length: a.length + 1 }, () => new Float64Array(b.length + 1))
  const like = a.map(x => b.map(y => 1 + alike(x, y)))
  // Each pair counts one, so the shorter list is paired as a whole.
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) score[i][j] = Math.max(score[i + 1][j], score[i][j + 1], like[i][j] * 1 + score[i + 1][j + 1] + 1000)
  const out = []
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (score[i][j] === like[i][j] + score[i + 1][j + 1] + 1000) { out.push([i, j]); i++; j++ }
    else if (score[i + 1][j] >= score[i][j + 1]) i++; else j++
  }
  return out
}

/** The text of a page without the links to `gone`: their words stay. */
export function unlink(page, source, gone) {
  let fence = null
  return source.split(/(?<=\n)/).map(row => {
    if (fence) { if (new RegExp(`^\\s*${fence[0]}{${fence.length},}\\s*$`).test(row)) fence = null; return row }
    const code = FENCE.exec(row)
    if (code) { fence = code[1]; return row }
    const masked = withoutCode(row)
    return row.replace(LINK, (all, image, label, link, at) => masked.slice(at, at + all.length) === all && !image && gone.has(target(page, link)) ? label : all)
  }).join('')
}
/** Puts a pack on a page, as `with` or `without`, or takes it from there with null. `link` is where it lies, if it is here. */
export function namePack(source, page, { id, title, link }, how, idOf) {
  const end = endOf(source), rows = source.split(/\r\n|\n/)
  const say = (how, names) => `Made ${how === 'only' ? 'only with' : how} ${names.map(one => one.link ? `[${one.name}](${one.link})` : one.name).reduce((all, one, i, list) => all + (i === 0 ? '' : i === list.length - 1 ? ' and ' : ', ') + one, '')}.`
  const found = parse(source).packs, mine = name => idOf(name.link ?? name.name) === id
  let done = false
  for (const one of [...found].reverse()) {
    let names = one.names
    const right = how !== null && (one.how === how || (how === 'with' && one.how === 'only'))
    if (names.some(mine)) { if (right) { done = true; continue } names = names.filter(name => !mine(name)) }
    else if (right && !done) { names = [...names, { name: title, link }]; done = true }
    else continue
    const sign = POINT.exec(rows[one.row - 1])?.[0] ?? ''
    if (names.length) rows.splice(one.row - 1, one.end - one.row + 1, sign + say(one.how, names))
    else { rows.splice(one.row - 1, one.end - one.row + 1); if (!rows[one.row - 2]?.trim() && !rows[one.row - 1]?.trim()) rows.splice(one.row - 1, 1) }
  }
  if (how !== null && !done) {
    while (rows.length && !rows.at(-1).trim()) rows.pop()
    const with_ = found.filter(one => one.how !== 'without').at(-1)
    rows.push(...(with_ && with_.end === rows.length ? [''] : ['']), say(how, [{ name: title, link }]), '')
  }
  return rows.join(end)
}
