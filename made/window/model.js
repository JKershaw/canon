// What is known about the project, put together from its answers for whoever shows it.
import { get, maybe, copy } from './api.js'
import { few, Up, many, dayOf } from './dom.js'

const at = (page, number) => page + ':' + number
let last = null

/** Everything that the picture and the words need. The same object as before if nothing has changed. */
export async function known() {
  const [project, status, proposed, costs, parts] = await Promise.all([get('project'), get('status'), maybe('proposed', undefined, []), maybe('costs', undefined, null), maybe('docked', undefined, [])])
  if (last && last.project === project && last.status === status && last.proposals === proposed && last.costs === costs && last.docked === parts) return last
  const k = { project, status, costs, docked: Array.isArray(parts) ? parts : [], proposals: proposed ?? [], looking: !!project.looking || !!copy, copy: !!copy, described: project.kind === 'described' || !project.kind && project.pages?.length > 0 }
  k.pages = new Map((project.pages ?? []).map(p => [p.id, p]))
  k.first = project.first
  k.title = id => k.pages.get(id)?.title ?? id
  // What a part that exists twice is called to somebody: the title of its page, as it stands in the page's first line.
  k.twice = d => d?.page && k.pages.has(d.page) ? k.title(d.page) : d?.name ?? d?.part
  k.name = project.name
  k.inside = new Map()
  for (const p of k.pages.values()) if (p.parent) { if (!k.inside.has(p.parent)) k.inside.set(p.parent, []); k.inside.get(p.parent).push(p) }
  k.up = id => { const out = []; for (let p = k.pages.get(id)?.parent, n = 0; p && n < 40; p = k.pages.get(p)?.parent, n++) out.unshift(p); return out }
  k.parts = new Map((status.parts ?? []).map(p => [p.name, p]))
  k.call = part => part === '*' || !part || k.parts.size === 1 ? k.name : k.parts.get(part)?.page && !/[A-Z]/.test(part) ? k.title(k.parts.get(part).page) : part
  k.lines = new Map()
  for (const part of status.parts ?? []) for (const l of part.lines ?? []) k.lines.set(at(l.page, l.number), { ...l, part: part.name })
  const words = { true: true, not_true: false, cannot_tell: null }
  for (const p of k.pages.values()) for (const l of p.lines ?? []) {
    const key = at(p.id, l.number), s = k.lines.get(key)
    if (!s) k.lines.set(key, { number: l.number, page: p.id, text: l.text, firm: l.firm, part: p.part ?? null, saw: l.saw, matters: l.matters, stale: l.stale, ...(l.answer ? { answer: words[l.answer] } : {}) })
    else if (l.matters && !s.matters) s.matters = l.matters
  }
  k.open = k.proposals.filter(p => ['waits', 'beside'].includes(p.state))
  // What is proposed, and what was agreed to and isn't made yet, in the order of the pages.
  k.changes = []
  const order = new Map([...k.pages.keys()].map((id, i) => [id, i]))
  // The Keeper numbers a proposed line by where it would stand. The number here is that of the line as the page has it now,
  // and a new line has none: `near` is the line that it follows.
  for (const p of k.open) follows(k, p)
  for (const p of k.open) for (const l of p.lines) { const at = standing(k, p, l); k.changes.push({ page: l.page, line: at.line, near: at.after, proposal: p, change: l, kind: 'proposed' }) }
  for (const l of k.lines.values()) if (l.unmade) k.changes.push({ page: l.page, line: l.number, own: l, kind: l.unmade.proposal ? 'agreed' : 'hand' })
  k.changes.sort((a, b) => (order.get(a.page) ?? 1e9) - (order.get(b.page) ?? 1e9) || (a.line ?? a.near ?? 0) - (b.line ?? b.near ?? 0) || (a.change?.line ?? 0) - (b.change?.line ?? 0))
  // How many of each there are on a page, and on it and all below it.
  k.on = new Map(); k.under = new Map()
  const none = () => ({ lines: 0, good: 0, wrong: 0, unclear: 0, stale: 0, tried: 0, could: 0, matters: 0, changed: 0 })
  for (const id of k.pages.keys()) { k.on.set(id, none()); k.under.set(id, none()) }
  for (const l of k.lines.values()) {
    const c = k.on.get(l.page); if (!c) continue
    const s = stateOf(l); c.lines++
    if (s === 'true' || s === 'accepted') c.good++; if (s === 'not_true') c.wrong++; if (s === 'cannot_tell' || s === 'conflicting') c.unclear++; if (s === 'stale') c.stale++
    if (!['untried', 'changed'].includes(s)) c.tried++
    if (l.matters && ['not_true', 'cannot_tell', 'conflicting'].includes(s)) c.matters++
  }
  for (const c of k.changes) if (k.on.has(c.page)) k.on.get(c.page).could++
  for (const [id, c] of k.on) for (const up of [id, ...k.up(id)]) { const u = k.under.get(up); if (u) for (const key in c) u[key] += c[key] }
  return known.last = last = k
}
/** Which lines have two answers that disagree. Only the snapshot says that, so it comes a moment later. */
export async function record(k) {
  const review = await maybe('review', undefined, null)
  if (!review?.snapshot) return null
  if (k.review !== review) {
    k.review = review; k.records = new Map()
    for (const key of ['works', 'fails', 'unclear', 'untried', 'stale', 'conflicting']) for (const l of review[key] ?? []) {
      k.records.set(at(l.page, l.number), l)
      const own = k.lines.get(at(l.page, l.number)); if (own) own.conflicting = key === 'conflicting'
    }
  }
  return review
}

/** Which sign a line has. */
export function stateOf(l) {
  if (!l) return 'untried'
  if (l.unmade) return l.unmade.was === null || l.unmade.was === undefined ? 'untried' : 'changed'
  if (l.conflicting) return 'conflicting'
  if (l.stale) return 'stale'
  if (l.accepted) return 'accepted'
  return l.answer === true ? 'true' : l.answer === false ? 'not_true' : l.answer === null ? 'cannot_tell' : 'untried'
}
export const wrong = l => ['not_true', 'cannot_tell', 'conflicting'].includes(stateOf(l))
export const byMatter = (a, b) => !!b.matters - !!a.matters

/** Where the proposals come from, in words: "from what you said on Monday". */
export function whence(list) {
  const out = []
  for (const p of list) { const f = p.from; if (!f) continue
    const day = f.when ? dayOf(f.when) : null, on = !day ? '' : /^(Today|Yesterday)$/.test(day) ? ' ' + day.toLowerCase() : ' on ' + day
    const s = f.kind === 'said' ? `from what you said${on}` : f.kind === 'tickets' ? `from tickets${f.name ? ` in ${f.name}` : ''}${on}` : f.kind === 'sort' ? `from what the last check found${on}` : f.kind === 'read' ? `from somebody who read the pages${on}` : f.kind === 'pages' ? `from other pages${f.name ? `, ${f.name}` : ''}${on}` : ''
    if (s && !out.includes(s)) out.push(s) }
  return out.length > 2 ? `from ${few(out.length)} places` : out.join(' and ')
}
/** What could be, as one sentence, for what is in view. */
export function could(k, page) {
  const all = k.changes.filter(c => !page || page === k.first || c.page === page || k.up(c.page).includes(page))
  if (!all.length) return null
  const tops = new Set(all.map(c => top(k, c.page))), fresh = all.every(c => c.kind === 'proposed' && c.change.was === null || c.own && !c.own.unmade.was)
  const from = whence([...new Set(all.map(c => c.proposal).filter(Boolean))]), hand = all.filter(c => c.kind === 'hand').length, agreed = all.filter(c => c.kind === 'agreed').length
  const more = [from, hand && (hand === all.length ? 'changed by hand' : `${few(hand)} changed by hand`), agreed && (agreed === all.length ? 'agreed to, and not made yet' : `${few(agreed)} agreed to and not made yet`)].filter(Boolean)
  return { all, parts: tops.size, text: `${many(all.length, fresh ? 'new line' : 'changed line')} in ${many(tops.size, 'part')}${more.length ? ', ' + more.join(', ') : ''}.`, title: `${Up(few(all.length))} ${all.length === 1 ? 'line' : 'lines'}, ${few(tops.size)} ${tops.size === 1 ? 'part' : 'parts'}` }
}
export const top = (k, id) => { const up = k.up(id); return up[1] ?? id }

/** One side of how things stand, for the picture's `stand`. */
export function side(k, which, ink) {
  const pages = {}
  for (const [id, c] of k.under) {
    const whole = id === k.first ? k.on.get(id) : c
    if (which === 'now') { if (whole.tried && whole.lines) pages[id] = { ring: whole.good / whole.lines, ...(whole.stale ? { stale: whole.stale / Math.max(1, whole.lines - whole.good) } : {}) } }
    else if (which === 'wrong') { const n = whole.wrong + whole.unclear; if (n) pages[id] = { fill: ink.fill, mark: (whole.matters ? '★ ' : '') + n, ...(whole.matters ? { edge: ink.edge } : {}) } }
    else if (whole.could) pages[id] = { edge: ink.waits, fill: ink.ground, mark: '+' + whole.could }
  }
  return { pages, pale: which !== 'now' }
}

/** Asking and doing says where a new line would stand, as `line`, and not what it follows. So where the answer has no
 * `after`, it is worked out: the line that stands right before it when the whole proposal is in. */
function follows(k, p) {
  const unsaid = p.lines.filter(l => l.was === null && l.after === undefined)
  for (const page of new Set(unsaid.map(l => l.page))) {
    const fresh = p.lines.filter(l => l.page === page && l.was === null).sort((a, b) => a.line - b.line)
    const gone = new Set(p.lines.filter(l => l.page === page && l.text === null).map(l => l.was))
    const old = [...k.lines.values()].filter(l => l.page === page && !gone.has(l.text)).sort((a, b) => a.number - b.number)
    let before = null
    for (let at = 1; fresh.length; at++) {
      const next = fresh[0].line <= at || !old.length ? fresh.shift() : null
      if (next && unsaid.includes(next)) next.after = before
      before = next ? next.text : old.shift().text
    }
  }
}
/**
 * Where a line of a proposal stands on the page as it is now: `line` is the number of the one that it would change, or
 * null; a new one has `after`, the number of the line that it follows (0 for the beginning), or `head`, the words of
 * the heading that it stands under. Both are null if its place isn't to be found.
 */
export function standing(k, p, l, seen = new Set()) {
  const here = [...k.lines.values()].filter(x => x.page === l.page), find = words => here.find(x => x.text === words)?.number
  if (l.was !== null && l.was !== undefined) return { line: find(l.was) ?? null, after: null, head: null }
  if (l.after === null || l.after === undefined) return { line: null, after: 0, head: null }
  const after = find(l.after); if (after !== undefined) return { line: null, after, head: null }
  const other = p.lines.find(x => x !== l && !seen.has(x) && x.page === l.page && x.was === null && x.text === l.after)
  if (other) return standing(k, p, other, seen.add(l))
  return { line: null, after: null, head: /^#{1,6}\s/.test(l.after) ? l.after.replace(/^#+\s+|\s+#+\s*$/g, '') : null }
}
