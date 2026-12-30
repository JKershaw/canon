// What could be: changes to the pages that somebody wants, line by line (canon/app/work/proposals.md).
import { Refusal, flat, alike, now, isObject, words, short, listed } from './util.js'
import { parse, write, lineWith, target, packsIn, rowWords, inRow, headRow } from './pages.js'
import { describe, parsed, isPack } from './describe.js'
import path from 'node:path'

const inIt = line => line.out == null
export const OPEN = ['waits', 'beside']
const isPage = id => typeof id === 'string' && /^[^/\\.][^\\]*\.md$/.test(id) && !id.split('/').some(step => !step || step.startsWith('.'))

/** The texts of all pages as they would be: { texts, lost }. `lost` are the lines whose place isn't clear any more. */
export function wouldBe(d, proposal) {
  const texts = new Map([...d.pages.values()].map(page => [page.id, page.text])), lost = []
  const lines = proposal.lines.filter(inIt)
  for (const page of new Set(lines.map(line => line.page))) {
    const mine = lines.filter(line => line.page === page)
    const own = mine.map(line => ({ line, was: line.was ?? null, text: line.text, after: line.after ?? null, moves: line.was != null && line.was === line.text }))
    if (!texts.has(page)) {
      if (mine.some(line => line.was != null)) { lost.push(...mine.filter(line => line.was != null)); }
      const head = mine.find(line => line.title)
      if (!head && !mine.some(line => line.was == null)) continue
      const { text, lost: gone } = write(`# ${head?.title ?? titleOf(page)}\n`, own.filter(one => one.was === null).map((one, i, all) => ({ ...one, after: one.after ?? all[i - 1]?.text ?? null })))
      texts.set(page, text.replace(/\n*$/, '\n')); lost.push(...gone.map(one => one.line))
      const under = head?.under
      if (under && texts.has(under) && !parse(texts.get(under)).links.some(link => target(under, link.to) === page)) texts.set(under, leadTo(texts.get(under), under, page, head?.title ?? titleOf(page)))
      continue
    }
    const done = write(texts.get(page), own)
    texts.set(page, done.text)
    lost.push(...done.lost.map(one => one.line))
  }
  return { texts, lost }
}
const titleOf = page => { const word = path.posix.basename(page, '.md').replace(/[-_]+/g, ' '); return word[0].toUpperCase() + word.slice(1) }
/** A page that leads to a new one gets a line for it. */
export function leadTo(text, page, to, title) {
  const end = text.includes('\r\n') ? '\r\n' : '\n', way = path.posix.relative(path.posix.dirname(page), to), line = `[${title}](${way}).`
  const points = parse(text).lines.filter(one => one.kind === 'point')
  return write(text, [{ was: null, text: line, after: points.at(-1)?.text ?? parse(text).lines.at(-1)?.text ?? null }]).text.replace(/\s*$/, end)
}

/** A name is words. One that was wrapped once more is taken out again. */
const nameIn = value => typeof value === 'string' ? value : isObject(value) ? nameIn(value.name) : ''
const KINDS = [['sort', /^the sorter/i], ['tickets', /ticket/i], ['read', /^(who|the one who|somebody who) read|^the reader/i], ['pages', /^(the )?(pages|branch|folder)/i]]
/** Who a proposal came from, as { kind, when, name } with words in each, or null. */
export function fromOf(one) {
  if (isObject(one.from)) return { kind: words(one.from.kind) ?? 'pages', when: words(one.from.when) ?? one.when, name: nameIn(one.from.name) }
  return typeof one.from === 'string' ? { kind: KINDS.find(([, test]) => test.test(one.from))?.[0] ?? 'said', when: one.when, name: one.from } : null
}

/** Reads what `propose` was given for one change, in either of its two forms, and says what is wrong with it. */
function read(d, given, index, before) {
  const no = message => new Refusal('bad_input', `Line ${index} of the list ${message}`, 'Look at the page as it is now, and name the line again.', { number: index })
  if (!isObject(given)) throw no('isn\'t a change.')
  if (!isPage(given.page)) throw no('names no page.')
  const page = given.page.replace(/^canon\//, ''), there = d.pages.get(page), lines = there?.lines ?? []
  const byNumber = n => lines.find(line => line.number === n)
  const out = { page }
  for (const key of ['for', 'chosen', 'found', 'title', 'under']) if (given[key] !== undefined) out[key] = given[key]
  if (given.same === true) out.same = true
  if (given.title !== undefined && !words(given.title)) throw no('has a title without words.')
  if (given.under !== undefined && !d.pages.has(given.under)) throw no(`names ${given.under} as the page that leads to it, and there is none.`)
  if (!there && !before.some(line => line.page === page) && given.was == null && given.line == null && !given.title && !words(given.text)) throw no('has no words.')
  if (given.text != null && typeof given.text !== 'string') throw no('has no words.')
  let text = given.text === null ? null : given.text === undefined ? undefined : flat(given.text)
  const asRow = text !== rowWords(text)
  text = rowWords(text)
  if (text === '') throw no('has no words.')
  if (text && parse(text.replace(/^([-*+]|\d+[.)]|#+|>)\s+/, '')).lines.length > 1) throw no('is more than one line.')
  if (text && (/^#{1,6}\s/.test(text) || /^([-*+]|\d+[.)])\s/.test(text))) throw no('begins with a sign of Markdown for a heading or a list. Write only its words.')
  // One that only moves.
  if (isObject(given.to)) {
    const line = byNumber(given.line)
    if (!line) throw no(`names line ${given.line} of ${page}, which isn't there.`)
    const goal = given.to.page ?? page, other = d.pages.get(goal)
    if (!other) throw no(`moves to ${goal}, and there is no such page.`)
    const after = given.to.after ? other.lines.find(one => one.number === given.to.after) : null
    if (given.to.after && !after) throw no(`is to stand after line ${given.to.after} of ${goal}, which isn't there.`)
    if (goal === page) return [{ ...out, text: line.text, was: line.text, after: after?.text ?? null }]
    return [{ ...out, text: null, was: line.text, moved: goal }, { ...out, page: goal, text: line.text, was: null, after: after?.text ?? null, moved: page }]
  }
  if (typeof given.line === 'number' && given.was == null && given.after === undefined && (byNumber(given.line) || !there || given.text === null || given.line > lines.length + 1)) {
    const line = byNumber(given.line)
    if (!line) throw no(`names line ${given.line} of ${page}, which isn't there.`)
    if (text === undefined) throw no('doesn\'t say what it would be.')
    return finishOne({ ...out, text: text !== null && lineWith(there.is.lines, line.text)?.kind === 'row' ? inRow(text) : text, was: line.text })
  }
  if (given.was != null) {
    const was = flat(given.was), line = lineWith(there?.is.lines ?? [], was)
    if (!line) throw no(`has old words that aren't on ${page}: "${short(was, 60)}".`)
    if (text === undefined) throw no('doesn\'t say what it would be.')
    if (line.kind === 'row' && text !== null) text = inRow(text)
    return finishOne({ ...out, text: text !== null && line.more && line.words === was ? text + line.text.slice(line.words.length) : text, was: line.text, ...(typeof given.after === 'string' ? { after: flat(given.after) } : {}) })
  }
  if (text == null) throw no('is to go, and doesn\'t say which one it is.')
  let after = null
  if (typeof given.after === 'number' && given.after > 0) { const line = byNumber(given.after); if (!line) throw no(`is to stand after line ${given.after} of ${page}, which isn't there.`); after = line.text }
  else if (typeof given.after === 'string' && given.after.trim()) {
    const wanted = flat(given.after), line = lineWith(there?.is.lines ?? [], wanted), head = there?.text.split(/\r\n|\n/).find(row => row.trim() === wanted && /^#{1,6}\s/.test(wanted))
    const top = there?.text.split(/\r\n|\n/).find((row, i, rows) => row.trim() === wanted && headRow(rows, i))
    if (line) after = line.text
    else if (head || top) after = wanted
    else if (before.some(one => one.page === page && one.text === wanted)) after = wanted
    else throw no(`is to stand after "${short(wanted, 60)}", which isn't on ${page}.`)
  } else if (given.after === undefined && there?.lines.length && typeof given.line !== 'number') after = there.lines.at(-1).text
  else if (typeof given.line === 'number' && given.line > 1) after = lines.findLast(line => line.number < given.line)?.text ?? null
  // A row that is to stand at the top of a page or under a heading goes into the table that is there.
  const rows = there?.text.split(/\r\n|\n/) ?? []
  if (asRow && !lineWith(there?.is.lines ?? [], after)) {
    let at = after === null ? 0 : rows.findIndex(row => row.trim() === after)
    while (at >= 0 && at < rows.length && !headRow(rows, at) && !(after !== null && at > rows.findIndex(row => row.trim() === after) && /^#{1,6}\s/.test(rows[at]))) at++
    if (headRow(rows, at)) after = rows[at].trim()
  }
  const last = lineWith(there?.is.lines ?? [], after)
  if (last?.kind === 'row' || rows.some((row, i) => row.trim() === after && headRow(rows, i))) text = inRow(text)
  if (lineWith(there?.is.lines ?? [], text)) throw no(`stands on ${page} already.`)
  return [{ ...out, text, was: null, after }]
  function finishOne(line) {
    if (line.text !== null && line.text === line.was) throw no('has the same words as before.')
    if (line.text !== null && lineWith(there.is.lines.filter(one => one.text !== line.was), line.text)) throw no(`would say the same as another line of ${page}.`)
    if (line.same && line.text === null) throw no('is to go, so it can\'t say the same in other words.')
    return [line]
  }
}

/** Makes a proposal, or changes one. Gives the new list of all proposals and the number. */
export function propose(d, list, input) {
  const { number } = input
  const one = number == null ? null : list.find(one => one.number === number)
  if (number != null && !one) throw new Refusal('not_found', `There is no proposal ${number}.`, 'Look which ones there are.')
  if (one && !OPEN.includes(one.state)) throw new Refusal('bad_input', `Proposal ${number} ${one.state === 'left' ? 'was left' : one.state === 'made' ? 'is made already' : 'is being made'}, and isn't changed any more.`, 'Make a new one.')
  if (!Array.isArray(input.lines)) throw new Refusal('bad_input', 'It wasn\'t said which lines.', 'Give `lines`, or `pages`.')
  if (!input.lines.length && !one) throw new Refusal('bad_input', 'There is nothing to propose.', 'Name at least one line.')
  const lines = one ? structuredClone(one.lines) : [], fresh = []
  input.lines.forEach((given, i) => {
    const no = message => new Refusal('bad_input', `Line ${i + 1} of the list ${message}`, 'Leave one of the two out.', { number: i + 1 })
    for (const line of read(d, given, i + 1, [...lines, ...fresh])) {
      if (fresh.some(other => other.page === line.page && other.was !== null && other.was === line.was)) throw no('is about a line that another one of the list is about too.')
      if (line.text !== null && line.was !== line.text && fresh.some(other => other.page === line.page && other.text === line.text)) throw no('has the same words as another one of the list.')
      if (line.was === null && line.after && fresh.some(other => other.page === line.page && other.was === line.after && other.text === null)) line.after = before(d, line.page, line.after, fresh)
      fresh.push(Object.assign(line, { from: i }))
    }
  })
  for (const line of fresh) {
    // A change to the same line takes the place of the one that the proposal has.
    const at = lines.findIndex(old => old.page === line.page && (line.was !== null ? old.was === line.was : old.was == null && old.text === line.text))
    if (at >= 0) { const { out, ...old } = lines[at]; lines[at] = { from: line.from, ...line, ...(line.for === undefined && old.for !== undefined ? { for: old.for } : both(old.for, line.for)), ...(line.chosen === undefined && old.chosen !== undefined ? { chosen: old.chosen } : {}) } } else lines.push(line)
  }
  // Whatever can't be carried onto its page is named, so that a proposal counts only what it carries.
  const { texts } = wouldBe(d, { lines }), stands = new Map()
  const onPage = (page, text) => { if (!stands.has(page)) stands.set(page, parse(texts.get(page) ?? '').lines); return Boolean(lineWith(stands.get(page), text)) }
  input.lines.forEach((given, i) => {
    for (const line of fresh) if (line.from === i && line.text !== null && !packsIn(line.text) && !onPage(line.page, line.text)) throw new Refusal('bad_input', `Line ${i + 1} of the list can't be written onto ${line.page} as it is: "${short(line.text, 60)}".`, 'Say it in words that can stand there as one line.', { number: i + 1 })
  })
  for (const line of lines) delete line.from
  const touches = input.touches === undefined ? one?.touches ?? [] : touchesOf(d, input.touches)
  if (one) return { number, list: list.map(old => old !== one ? old : { ...one, lines, touches, ...(words(input.name) ? { name: input.name.trim() } : {}), ...(words(input.about) ? { about: input.about.trim() } : {}), ...(input.from !== undefined && !one.from ? { from: input.from } : {}) }) }
  const next = Math.max(0, ...list.map(one => one.number || 0)) + 1
  return { number: next, list: [...list, { number: next, when: now(), name: words(input.name) ?? nameOf(lines), about: words(input.about) ?? null, from: input.from ?? null, state: 'waits', lines, touches, round: null, beside: null }] }
}
const both = (a, b) => { if (b === undefined) return {}; if (a === undefined) return { for: b }; const all = [...new Set([a, b].flat())]; return { for: all.length === 1 && !Array.isArray(b) ? all[0] : all } }
const before = (d, page, text, gone) => { const lines = d.pages.get(page)?.lines ?? []; let at = lines.findIndex(line => line.text === text) - 1; while (at >= 0 && gone.some(one => one.page === page && one.was === lines[at].text && one.text === null)) at--; return at >= 0 ? lines[at].text : null }
const nameOf = lines => { const line = lines.find(line => line.text) ?? lines[0]; return short(line?.text ?? line?.was ?? 'A change', 70) }
function touchesOf(d, given) {
  if (!Array.isArray(given)) throw new Refusal('bad_input', '`touches` is what a reader says that it touches, and that is a list.', 'Leave it out if there is nothing.')
  return given.map(one => {
    const page = isObject(one) ? d.pages.get(one.page) : null, line = page && (typeof one.line === 'number' ? page.lines.find(line => line.number === one.line)?.text : typeof one.line === 'string' ? lineWith(page.is.lines, flat(one.line))?.text : null)
    if (!page || (one.line != null && !line)) throw new Refusal('bad_input', `What a reader says that it touches isn't there: ${isObject(one) ? `${one.page}${one.line != null ? `, line ${one.line}` : ''}` : 'it names no page'}.`, 'Name a line that is there.')
    return { page: page.id, line: line ?? null, why: words(one.why) ?? 'It says something about the same.' }
  })
}

/** Takes a line out, or leaves the whole. */
export function unpropose(d, list, { number, line, page, why }) {
  const one = list.find(one => one.number === number)
  if (!one) throw new Refusal('not_found', `There is no proposal ${number}.`, 'Look which ones there are.')
  if (!OPEN.includes(one.state)) throw new Refusal('bad_input', `Proposal ${number} ${one.state === 'left' ? 'was left already' : 'was agreed to, so nothing is taken out of it any more'}.`, 'Only one that waits can be changed.')
  const reason = words(why) ?? ''
  if (line == null) return list.map(old => old === one ? { ...one, state: 'left', beside: null, ...(reason ? { why: reason } : {}) } : old)
  const numbers = numbered(d, one), hits = one.lines.filter((old, i) => inIt(old) && numbers[i] === line && (page == null || old.page === page || old.page === `${page}.md`))
  if (!hits.length) throw new Refusal('not_found', `Proposal ${number} has no line ${line}${page ? ` on ${page}` : ''}.`, 'Look at its lines with their numbers.')
  if (hits.length > 1) throw new Refusal('bad_input', `Proposal ${number} has more than one line ${line}: on ${listed(hits.map(one => one.page))}.`, 'Say the page as well.')
  const hit = hits[0], pair = hit.moved ? one.lines.find(other => other !== hit && other.moved && (other.text ?? other.was) === (hit.text ?? hit.was)) : null
  const lines = one.lines.map(old => old === hit || old === pair ? { ...old, out: reason } : old)
  return list.map(old => old === one ? { ...one, lines, ...(lines.some(inIt) ? {} : { state: 'left', beside: null }) } : old)
}

/** The number at which each line stands or would stand, none twice on a page. */
export function numbered(d, one) {
  const open = !['made', 'left'].includes(one.state)
  const next = open ? describe(d.raw, { chosen: d.first, texts: wouldBe(d, one).texts }) : d
  const taken = new Map(), out = []
  const free = (page, n) => { const own = taken.get(page) ?? new Set(); taken.set(page, own); while (own.has(n)) n++; own.add(n); return n }
  one.lines.forEach((line, i) => { if (line.text !== null && inIt(line)) { const n = next.pages.get(line.page)?.lines.find(one => one.text === line.text)?.number; if (n) out[i] = free(line.page, n) } })
  one.lines.forEach((line, i) => { if (out[i] === undefined && inIt(line)) { const n = d.pages.get(line.page)?.lines.find(one => one.text === line.was)?.number ?? null; out[i] = n === null ? null : free(line.page, n) } })
  return one.lines.map((_, i) => out[i] ?? null)
}

/** The parts that have to be built or tried for it, with the lines of each: [{ part, lines, build }]. */
export function partsOf(d, s, one) {
  const next = describe(d.raw, { chosen: d.first, texts: wouldBe(d, one).texts }), out = new Map()
  for (const line of one.lines.filter(inIt)) {
    if (line.was != null && line.was === line.text || line.moved) continue
    const part = (next.pages.get(line.page) ?? d.pages.get(line.page))?.part
    if (part == null) continue
    const mine = out.get(part) ?? { part, lines: 0, anew: false, all: (next.part(part) ?? d.part(part)).lines.length }
    if (!line.same) mine.lines++
    out.set(part, mine)
  }
  return [...out.values()].filter(mine => mine.lines).map(mine => ({ ...mine, anew: !s.builds.get(mine.part)?.now || mine.lines > mine.all / 3 }))
}

/** What the app can work out by itself about what a proposal touches, and which lines of two can't both be true. */
export function around(d, s, list, one) {
  const touches = [], clashes = [], lines = one.lines.filter(inIt), numbers = numbered(d, one)
  const nameOf = part => part === '*' ? 'the whole' : part
  if (!OPEN.includes(one.state)) return { touches, clashes }
  const mine = new Set(lines.flatMap(line => [line.was, line.text]).filter(Boolean))
  const add = (page, line, why) => { if (!touches.some(old => old.page === page && old.line === line)) touches.push({ page, line, why, sure: true }) }
  // Lines whose answers won't count any more.
  for (const line of lines) if (line.was != null && line.text !== line.was && !line.same) {
    const known = s?.allLines.find(one => one.page === line.page && one.text === line.was)
    if (known && !['untried', 'stale'].includes(known.kind)) add(line.page, line.was, 'Its answer won\'t count any more, and it will be tried again.')
  }
  // Lines elsewhere that say much the same.
  for (const line of lines) {
    const said = [line.was, line.text].filter(Boolean)
    for (const page of d.pages.values()) if (!isPack(page.id)) for (const other of page.lines) {
      if (mine.has(other.text) && page.id === line.page) continue
      if (said.some(text => text.length > 20 && other.text.length > 20 && alike(text, other.text) >= 0.6)) add(page.id, other.text, line.text === null ? 'It says much the same as a line that goes.' : 'It says much the same, and may have to change too.')
    }
  }
  // The parts that use a changed part through the page about how they meet.
  const parts = [...new Set(lines.map(line => d.pages.get(line.page)?.part).filter(Boolean))]
  if (d.cut && lines.some(line => line.page === d.meet && !line.same && line.was !== line.text)) for (const part of d.parts) if (part.name !== '*') add(part.page, null, `${part.name} goes by the page about how the parts meet, and may have to be built again.`)
  if (d.cut && !parts.includes('*')) {
    const rest = d.parts.filter(part => part.name !== '*' && !parts.includes(part.name))
    if (rest.length && parts.length) add(d.first, null, `${rest.length > 3 ? `${rest.length} other parts don't` : `${listed(rest.map(part => nameOf(part.name)))} ${rest.length === 1 ? 'doesn\'t' : 'don\'t'}`} have to be built for it, because no line there changes.`)
  }
  for (const one of parts) for (const user of d.parts) if (user.name !== '*' && !parts.includes(user.name) && user.uses.includes(one)) add(user.page, null, `${user.name} uses ${one}, and is tried again if ${one} is made anew.`)
  // Two proposals about the same line that say something else.
  const theirNumbers = new Map(), numbersOf = other => { if (!theirNumbers.has(other)) theirNumbers.set(other, numbered(d, other)); return theirNumbers.get(other) }
  lines.forEach(line => {
    for (const other of list) if (other.number !== one.number && OPEN.includes(other.state)) for (const [i, old] of other.lines.entries()) {
      if (!inIt(old) || old.page !== line.page) continue
      const clash = line.was != null && old.was === line.was ? old.text !== line.text : line.was == null && old.was == null && line.text !== old.text && alike(line.text, old.text) > 0.6
      const gone = line.was == null && old.text === null && old.was === line.after
      if (!clash || gone) continue
      const number = numbers[one.lines.indexOf(line)], theirs = numbersOf(other)[i]
      if (!clashes.some(have => have.number === other.number && have.line === number && have.other === theirs)) clashes.push({ number: other.number, page: line.page, line: number, other: theirs })
      add(line.page, line.was ?? line.after ?? null, `Proposal ${other.number} would have this line ${old.text === null ? 'go' : `read "${short(old.text, 80)}"`}. Both can't be true.`)
    }
  })
  return { touches: once(d, touches), clashes }
}
/** What would be said at many places in the same words is said once, with the number of them. */
function once(d, touches) {
  const many = {
    'Its answer won\'t count any more, and it will be tried again.': n => `${n} lines have answers that won't count any more, and will be tried again`,
    'It says much the same, and may have to change too.': n => `${n} other lines say much the same, and may have to change too`,
    'It says much the same as a line that goes.': n => `${n} other lines say much the same as a line that goes`,
  }
  const out = [], done = new Set()
  for (const one of touches) {
    const same = many[one.why] ? touches.filter(other => other.why === one.why) : [one]
    if (same.length <= 3) { out.push(one); continue }
    if (done.has(one.why)) continue
    done.add(one.why)
    const pages = [...new Set(same.map(other => d.pages.get(other.page)?.title ?? other.page))]
    out.push({ page: one.page, line: null, why: `${many[one.why](same.length)}, on ${pages.length === 1 ? 'this page' : pages.length > 4 ? `${pages.length} pages` : listed(pages)}.`, sure: true })
  }
  return out
}

/** The changes that lead from one set of pages to another, in the form of `propose`. */
export function between(d, texts) {
  const out = []
  for (const [page, text] of texts) {
    if (isPack(page) || !d.pages.has(page) && !parsed(text).lines.length) continue
    const was = d.pages.get(page)?.is.lines ?? [], is = parsed(text).lines
    const have = was.map(line => line.text), want = is.map(line => line.text)
    const rows = besideOf(have, want)
    let after = null
    if (!d.pages.has(page)) { const up = [...texts].find(([id, other]) => id !== page && d.pages.has(id) && parsed(other).links.some(link => target(id, link.to) === page))?.[0]; want.forEach((line, i) => out.push({ page, text: line, ...(i ? { after: want[i - 1] } : { title: parsed(text).title ?? titleOf(page), ...(up ? { under: up } : {}) }) })); continue }
    for (const row of rows) {
      if (row.change === 'removed') out.push({ page, was: have[row.was], text: null })
      else if (row.change === 'edited') out.push({ page, was: have[row.was], text: want[row.is] })
      else if (row.change === 'added') out.push({ page, text: want[row.is], ...(after !== null ? { after } : { after: 0 }) })
      if (row.is !== null && row.change !== 'added') after = have[row.was]
    }
  }
  for (const page of d.pages.values()) if (!texts.has(page.id) && !isPack(page.id)) for (const line of page.is.lines) out.push({ page: page.id, was: line.text, text: null })
  return out
}
import { beside as besideOf } from './pages.js'
