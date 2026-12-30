// How a project stands as one object, and two versions side by side (canon/app/keeper/snapshot.md).
import { canonical, hash, day, listed, short, many, byBytes } from './util.js'
import { valueOf, isOwner, RUNNING } from './state.js'
import { beside } from './pages.js'

export const LISTS = ['works', 'fails', 'unclear', 'untried', 'stale', 'conflicting']
const listFor = { true: 'works', accepted: 'works', not_true: 'fails', cannot_tell: 'unclear', untried: 'untried', stale: 'stale', conflicting: 'conflicting' }
const WORDS = { works: 'true', fails: 'not true', unclear: 'something that nobody could tell', untried: 'not tried', stale: 'out of date', conflicting: 'something that two answers disagree about', gone: 'not on the pages' }
export const idOf = object => { const { sentences, decisions, working, spend, ...rest } = object, { id, taken, ...own } = rest.snapshot; return hash(canonical({ ...rest, snapshot: own })) }

/** One line with all that was ever answered to it. */
export function lineOf(s, line, name) {
  const ref = `${line.part === '*' ? name : line.part}:${line.number}`, shown = line.shown?.entry ?? null
  const observations = line.list.map(one => {
    const { entry, how, past } = one
    const owner = line.list.slice(0, line.list.indexOf(one)).findLast(other => isOwner(other.entry) && (other.entry.accepted || other.entry.answer === true))
    const basis = s.basisOf(entry, how, !isOwner(entry) && owner && entry.answer !== true ? owner.entry : null)
    return { answer: valueOf(entry), by: entry.by ?? null, source: s.sourceOf(entry), revision: entry.revision ?? null, when: entry.when ?? null, basis, saw: entry.saw || (entry.accepted ? entry.accepted : null), superseded: one === line.shown || !past ? null : { by: past } }
  })
  const list = listFor[line.kind], out = { ref, part: line.part, number: line.number, page: line.page, text: line.text, firm: line.firm, answer: null, by: null, when: null, saw: null, revision: null, carried: null, turned: line.turned ?? null, observations }
  if (shown) Object.assign(out, { answer: valueOf(shown), by: shown.by ?? null, when: shown.when ?? null, saw: shown.saw || shown.accepted || null, revision: shown.revision ?? null, carried: line.carried ?? null })
  if (list === 'untried') { const last = line.list.at(-1)?.entry; out.why = last ? `Only an earlier build was tried${last.when ? `, on ${day(last.when, true)}` : ''}.` : 'Nobody has ever tried it.' }
  if (list === 'stale') out.why = line.stale
  return { list, out }
}

/** `about` has what isn't in the files of the project: { app, revision, dirty, changed, sentences, decisions, left, budget, taken }. */
export function review(d, s, about) {
  const name = d.name ?? about.name ?? 'This project', lists = Object.fromEntries(LISTS.map(one => [one, []])), refs = new Map()
  for (const line of s.allLines) { const { list, out } = lineOf(s, line, name); lists[list].push(out); refs.set(`${line.part}\n${line.number}`, out.ref) }
  const refOf = (page, words) => { const line = s.allLines.find(one => one.page === page && one.text === words) ?? s.allLines.find(one => one.text === words); return line ? refs.get(`${line.part}\n${line.number}`) : null }
  const order = d.parts.map(part => part.name), sorted = list => [...list].sort((a, b) => order.indexOf(a.part) - order.indexOf(b.part) || a.number - b.number)
  const marked = new Set(s.allLines.filter(line => line.matters).map(line => refs.get(`${line.part}\n${line.number}`)))
  // What matters most and isn't true, or that nobody has tried, is named before all others.
  for (const one of ['fails', 'untried', 'stale', 'conflicting']) lists[one].sort((a, b) => marked.has(b.ref) - marked.has(a.ref))
  const gaps = []
  for (const group of [lists.fails.filter(one => marked.has(one.ref)), lists.fails.filter(one => one.firm), lists.fails, lists.conflicting, lists.unclear, lists.stale.filter(one => one.firm && one.answer !== 'yes'), lists.stale.filter(one => one.firm)]) for (const one of sorted(group)) if (!gaps.includes(one.ref) && gaps.length < 5) gaps.push(one.ref)
  const totals = Object.fromEntries(LISTS.map(one => [one, lists[one].length]))
  const quiet = [...new Set(s.raw.jobs.filter(job => job.ended && job.worker != null && typeof job.cost !== 'number').map(job => job.part ?? null))].map(part => part === '*' || part === null ? 'the whole' : part)
  const bare = Object.values(lists).flat().filter(line => line.observations.some(one => one.revision === null)).map(line => line.ref)
  const out = {
    snapshot: { id: null, taken: about.taken, revision: about.revision, dirty: about.dirty, app: about.app },
    project: { name, first: d.first },
    sentences: about.sentences.filter(one => one.kind !== 'new').map(one => ({ kind: one.kind, text: one.text, lines: one.lines.map(line => refs.get(`${line.part}\n${line.line}`)).filter(Boolean) })),
    matters: sorted(s.allLines.filter(line => line.matters)).map(line => ({ ref: refs.get(`${line.part}\n${line.number}`), why: line.matters, behind: (line.mark?.behind ?? []).map(one => one.part ? (one.part === '*' ? name : one.part) : refOf(one.page, one.line)).filter(Boolean) })),
    versions: { committed: about.revision, changed: about.changed.map(page => ({ page })) },
    totals: { lines: s.allLines.length, ...totals, carried: s.parts.reduce((sum, part) => sum + part.carried, 0) },
    ...lists, gaps,
    decisions: about.decisions.map(one => ({ number: one.number, question: one.text, options: (one.answers ?? []).map(({ letter, text }) => ({ letter, text })), recommended: one.recommended ?? null, reason: one.reason ?? null, continues: one.continues ?? null, by_itself: one.by_itself ?? null, about: (one.about ?? []).map(place => refOf(place.page, place.text ?? place.line)).filter(Boolean) })),
    working: s.raw.jobs.filter(job => RUNNING.includes(job.state)).map(job => ({ number: job.number, kind: job.kind, part: job.part ?? null, started: job.started ?? null, dispatch: job.harbour?.dispatch_id ?? null })),
    spend: { reported: Math.round(s.raw.jobs.reduce((sum, job) => sum + (typeof job.cost === 'number' ? job.cost : 0), 0) * 100) / 100, left: about.left, limit: about.budget ?? 'none' },
    unknown: [
      'How much is left of a subscription\'s or a Harbour workspace\'s allowance isn\'t known here.',
      ...(quiet.length ? [`The workers for ${listed(quiet)} didn't always tell what they cost.`] : []),
      ...(bare.length ? [`${bare.length === 1 ? 'One line has' : `${bare.length} lines have`} evidence whose revision wasn't recorded.`] : []),
      ...(s.raw.damaged.length ? [`These files couldn't be read: ${listed(s.raw.damaged)}.`] : []),
    ],
  }
  out.snapshot.id = idOf(out)
  return out
}

/** The pages of a snapshot, as far as it has them: only their lines. */
const pagesIn = snapshot => { const pages = new Map(); for (const line of LISTS.flatMap(one => snapshot[one] ?? [])) pages.set(line.page, [...pages.get(line.page) ?? [], line]); for (const lines of pages.values()) lines.sort((a, b) => a.number - b.number); return pages }

/** One side: { kind, label, review, d, s } for one with files, or { kind: 'snapshot', review }. */
export function compare(from, to) {
  const sides = [from, to].map(side => {
    const pages = side.d ? new Map([...side.d.pages.values()].map(page => [page.id, page.lines.map(line => ({ text: line.text, ref: page.part === null ? null : `${page.part === '*' ? side.review.project.name : page.part}:${line.number}` }))])) : new Map([...pagesIn(side.review)].map(([id, lines]) => [id, lines.map(line => ({ text: line.text, ref: line.ref }))]))
    const lines = new Map(LISTS.flatMap(list => (side.review[list] ?? []).map(line => [`${line.part}\n${line.page}\n${line.text}`, { ...line, list }])))
    return { ...side, pages, lines }
  })
  const [a, b] = sides, pages = [], counts = { added: 0, removed: 0, edited: 0, moved: 0, unchanged: 0 }
  // A page of a side that only has lines isn't gone when it never had any.
  const ids = [...new Set([...b.pages.keys(), ...a.pages.keys()])].filter(id => (a.pages.has(id) && b.pages.has(id)) || (a.pages.has(id) ? b.d || !a.d || a.d.pages.get(id).part !== null : a.d || !b.d || b.d.pages.get(id).part !== null)).sort(byBytes)
  for (const id of ids) {
    const was = a.pages.get(id) ?? [], is = b.pages.get(id) ?? []
    const lines = beside(was.map(line => line.text), is.map(line => line.text)).map(row => ({ change: row.change, was: row.was === null ? null : was[row.was].text, is: row.is === null ? null : is[row.is].text, ref: (row.is === null ? was[row.was] : is[row.is]).ref }))
    pages.push({ page: id, change: !a.pages.has(id) ? 'added' : !b.pages.has(id) ? 'removed' : null, lines })
  }
  // A line that went to another page has moved, too.
  const gone = pages.flatMap(page => page.lines.filter(line => line.change === 'removed').map(line => ({ page, line })))
  for (const page of pages) for (const line of page.lines) if (line.change === 'added') { const i = gone.findIndex(one => one.line.was === line.is && one.page !== page); if (i >= 0) { const [old] = gone.splice(i, 1); line.change = 'moved'; line.was = old.line.was; old.page.lines = old.page.lines.filter(one => one !== old.line) } }
  for (const page of pages) {
    if (page.change === null) page.change = page.lines.some(line => line.change !== 'unchanged') || textOf(a, page.page) !== textOf(b, page.page) ? 'edited' : 'unchanged'
    for (const line of page.lines) counts[line.change]++
  }
  const behaviour = [], evidence = [], key = one => canonical({ answer: one.answer, by: one.by, source: one.source, when: one.when, saw: one.saw })
  const byWords = side => { const out = new Map(); for (const line of side.lines.values()) out.set(`${line.part}\n${line.text}`, line); return out }
  const old = byWords(a), seen = new Set()
  const was = line => a.lines.get(`${line.part}\n${line.page}\n${line.text}`) ?? old.get(`${line.part}\n${line.text}`) ?? null
  const say = (list, side) => list ? WORDS[list] : `not on the pages ${side}`
  for (const line of b.lines.values()) {
    const before = was(line)
    if (before) seen.add(before)
    if (before && before.list !== line.list) behaviour.push({ ref: line.ref, was: before.list, is: line.list, says: `"${short(line.text)}" was ${WORDS[before.list]}, and is ${WORDS[line.list]}.` })
    const have = new Set((before?.observations ?? []).map(key)), here = new Set((line.observations ?? []).map(key))
    const added = (line.observations ?? []).filter(one => !have.has(key(one))), removed = (before?.observations ?? []).filter(one => !here.has(key(one)))
    if (added.length || removed.length) evidence.push({ ref: line.ref, added, removed, says: `About "${short(line.text)}", ${[added.length && `${many(added.length, 'answer')} ${added.length === 1 ? 'is' : 'are'} only on the side it goes to`, removed.length && `${many(removed.length, 'answer')} ${removed.length === 1 ? 'is' : 'are'} only on the side it comes from`].filter(Boolean).join(', and ')}.` })
  }
  for (const line of a.lines.values()) if (!seen.has(line) && line.observations?.length) evidence.push({ ref: line.ref, added: [], removed: line.observations, says: `The line "${short(line.text)}" isn't on the side it goes to, and what was seen there is only on the side it comes from.` })
  const disagreements = []
  for (const [side, name] of [[b, 'the side it goes to'], [a, 'the side it comes from']]) for (const line of side.lines.values()) if (line.list === 'conflicting' && !disagreements.some(one => one.ref === line.ref && one.text === line.text)) disagreements.push({ ref: line.ref, page: line.page, text: line.text, says: `Two answers disagree about it on ${name}.` })
  const unknowns = [], unknownLines = [], add = (text, refs = []) => { unknowns.push(text); unknownLines.push(refs) }
  for (const [side, name] of [[a, 'The side it comes from'], [b, 'The side it goes to']]) {
    if (side.kind === 'snapshot') add(`${name} is a snapshot, which doesn't record what was built from its pages, or a page's words outside its lines.`)
    else if (side.about.built === false) add(`${name} isn't built, so nothing can be known about how it behaves.`)
    else if (side.about.built === 'partly') add(`${name} is built only in part: ${listed(Object.entries(side.about.parts).filter(one => !one[1]).map(one => one[0]))} ${Object.values(side.about.parts).filter(one => !one).length === 1 ? 'isn\'t' : 'aren\'t'} built from its pages.`)
    const bare = [...side.lines.values()].filter(line => ['untried', 'stale'].includes(line.list)).map(line => line.ref)
    if (bare.length) add(`${name} has ${bare.length === 1 ? 'one line that wasn\'t' : `${bare.length} lines that weren't`} tried on what is built there.`, bare)
    const none = [...side.lines.values()].filter(line => line.observations?.some(one => one.revision === null)).map(line => line.ref)
    if (none.length) add(`${name} has ${none.length === 1 ? 'one line' : `${none.length} lines`} with evidence whose revision wasn't recorded.`, none)
  }
  return { from: a.about, to: b.about, counts, pages, behaviour, evidence, disagreements, unknowns, unknownLines }
}
const textOf = (side, id) => side.d?.pages.get(id)?.text ?? null
/** Whether each part was built from the pages of its side, as far as its own records show. */
export function builtFrom(d, s) {
  const parts = {}
  for (const part of s.parts) if (part.name !== '*') parts[part.name] = Boolean(part.build) && !part.since.unknown && !part.since.rows.length && !(part.since.own ?? []).length
  const all = Object.values(parts)
  return { parts, built: all.length && all.every(Boolean) ? true : all.some(Boolean) ? 'partly' : false }
}
