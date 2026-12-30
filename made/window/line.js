// One line, as it stands in any list or on its page: its sign, what was seen, and the record behind it.
import { h, sign, SIGNS, stop, moment, dayOf, few, Up, cut, withPrice, many } from './dom.js'
import { go, wayTo, agree, draw, say, press, doing, visit, choose, cost, failed } from './app.js'
import { act, maybe, pictureAt, forget, get, copy } from './api.js'
import { stateOf, wrong } from './model.js'
import { plain, inline } from './text.js'

/** What was seen at a line, in words, with how it came that it isn't true any more. */
export function seen(l) {
  const state = stateOf(l), out = []
  if (l.stale) out.push(h('span', typeof l.stale === 'string' ? stop(l.stale) : 'Something beside it has changed since it was tried.'))
  if (l.saw) out.push(h('span', stop(l.saw)))
  else if (wrong(l)) out.push(h('span', 'What was seen is not recorded.'))
  if (l.turned !== undefined && ['not_true', 'cannot_tell', 'conflicting'].includes(state)) out.push(h('span', l.turned === 'software' ? 'It was true before, and the software has changed since.' : l.turned === 'harder' ? 'It was true before, and the software is the same: somebody looked harder.' : 'It was true before. Whether the software changed can’t be told.'))
  return out.flatMap((e, i) => i ? [' ', e] : [e])
}
const ANSWER = { yes: 'True', no: 'Not true', unclear: 'Nobody could tell', accepted: 'Accepted' }
/** Everything that was ever answered to a line, the oldest first. */
export function recordOf(k, l) {
  const r = k.records?.get(l.page + ':' + l.number), all = r?.observations
  if (!all) return h('p.quiet', l.answer === undefined && !l.accepted ? 'Nobody has tried this line.' : [h('b', SIGNS[stateOf(l)][0] + '. '), l.by ? `${l.by === 'person' ? 'You' : Up(String(l.by))} said so ` : '', l.when ? moment(l.when) + '.' : 'When is not recorded.'])
  if (!all.length) return h('p.quiet', stop(r.why ?? 'Nobody has ever tried this line'))
  return h('ol.record', all.map(o => h('li', { class: o.superseded ? 'past' : '' }, h('p', h('b', ANSWER[o.answer] ?? 'Not recorded'), `, ${o.when ? moment(o.when) : 'when is not recorded'}, by ${!o.by ? 'somebody who isn’t recorded' : o.by === 'person' ? 'the owner' : o.by}.`), h('p', o.saw ? stop(o.saw) : 'What was seen is not recorded.'),
    h('p.quiet.small', `${stop(Up([o.source, o.basis].filter(Boolean).join('. ') || 'Why it counts is not recorded'))} ${o.revision ? `On revision ${o.revision.slice(0, 12)}.` : 'On which revision is not recorded.'}`), o.superseded ? h('p.quiet.small', `Past: ${stop(typeof o.superseded === 'object' ? o.superseded.by ?? 'something later took its place' : 'something later took its place')}`) : null)))
}
/** The pages and lines that are new since somebody last pressed Seen, in the order of the pages. */
export const newOnes = k => [...k.pages.values()].flatMap(p => p.new ? [{ page: p.id }] : (p.lines ?? []).filter(l => l.new).map(l => ({ page: p.id, line: l.number })))
/**
 * Wherever something is marked as new: the way from one to the next, and Seen, which takes the marks away. `at` is the
 * line in view, and `told` is true where a sentence beside it says already what is new.
 */
export function newRow(k, { at = null, told = false } = {}) {
  const news = newOnes(k); if (copy || !news.length) return null
  const i = at ? news.findIndex(n => n.page === at.page && (n.line ?? null) === (at.line ?? null)) : -1, n = news[(i + 1) % news.length]
  return h('div.news', { key: 'news' }, told ? null : h('p.quiet', `${Up(few(news.length))} ${news.length === 1 ? 'line or page is' : 'lines or pages are'} new since you last looked.`),
    h('div.row', i >= 0 && news.length === 1 ? null : h('button', { onclick: () => go(wayTo('words', n.page + (n.line ? ':' + n.line : ''))) }, i >= 0 ? 'Next new one' : news.length === 1 ? 'Show it' : 'Show the first'),
      h('button', { onclick: press(async () => { await act('seen', {}); forget(null); await draw(); say('Seen.') }) }, 'Seen')))
}
export const openLine = l => go(wayTo('words', `${l.page}:${l.number}`))
/** Opens a page at a line of a proposal. A new one has no number on the page, so it is named by which change it is. */
export function openChange(k, l) {
  const i = k.changes.findIndex(c => c.change === l), number = i >= 0 ? k.changes[i].line : [...k.lines.values()].find(x => x.page === l.page && x.text === l.text)?.number
  return go(wayTo('words', l.page + (number ? ':' + number : '')), i >= 0 ? { state: { change: i } } : {})
}
/** A line in a list away from its page. */
export function row(k, l, { record = true, more = null } = {}) {
  const s = stateOf(l)
  return h('li.line-row', { key: `${l.page}:${l.number}` }, h('span.at', { role: 'img', 'aria-label': SIGNS[s][0] }, sign(s)), h('div', h('p', inline(l.text ?? '', null), l.matters ? [' ', star(l)] : null),
    h('p.quiet', s === 'untried' ? 'Nobody has tried it. ' : [h('b', SIGNS[s][0] + '. '), wrong(l) || s === 'stale' ? [seen(l), ' '] : null], h('span', k.title(l.page))),
    more, h('div.row', record ? h('details.record-of', h('summary', 'The record behind it'), recordOf(k, l)) : null, h('button', { onclick: () => openLine(l) }, 'Open the line'))))
}
export const star = l => h('span.star', { role: 'img', 'aria-label': 'Matters most', title: typeof l.matters === 'string' ? l.matters : null }, '★')

// ---- a proposal, and what one can do with it

export const waiting = p => ['waits', 'beside'].includes(p.state)
export async function make(p, more = {}) {
  const done = await agree('make', { number: p.number, ...more }, { title: more.beside ? `Try “${cut(p.name ?? 'it', 60)}” first` : `Make “${cut(p.name ?? 'it', 60)}”`, yes: more.beside ? 'Try it first' : more.then === 'take' ? 'Take it' : 'Make it' })
  if (!done) return
  forget(null)
  say(more.then === 'leave' ? 'It was left. Nothing was changed.' : more.then === 'back' ? 'It was put back: the pages and the software are as before.' : more.then === 'take' ? 'It is in use now.' : more.beside ? 'It is being made beside what is in use.' : done.round || done.jobs?.length ? 'It is being made. What is in use stays until it is finished.' : 'It waits until the work that is going on is finished, and then begins by itself.')
  await draw()
}
export const makeButton = (p, main = true) => p.state === 'beside'
  ? h('button', { class: main ? 'main' : '', onclick: press(() => make(p, { then: 'take' })) }, 'Take it')
  : h('button', { class: main ? 'main' : '', onclick: press(() => make(p)) }, withPrice(p.from?.many ? 'Make them' : 'Make it', p))
/** The button that makes what was changed by hand, with what that usually costs: the same in the picture and in the words. */
export async function handButton(k, hand, { main = true } = {}) {
  // The whole has no build of its own, so it is no part to ask for.
  const parts = [...new Set(hand.map(c => c.own.part).filter(part => part && part !== '*'))], input = { kind: 'round', parts, change: true }
  const cost = parts.length ? await maybe('offer', input, null) ?? await told(k, hand, parts) : null
  return h('button', { key: 'make', class: main ? 'main' : '', onclick: async () => (await import('./work.js')).offer(input) }, cost ? withPrice('Make them', cost) : 'Make them')
}
/** Where no offer can be had, as in a worker's folder: what the next step about each changed page says its part costs, or
 * else what building it cost the last time. */
async function told(k, hand, parts) {
  const usual = await Promise.all(parts.map(async part => { const page = hand.find(c => c.own.part === part).page, next = (await maybe('status', { page }, null))?.next, to = next?.to?.offer; if (['build', 'round'].includes(to?.kind) && to.parts?.length === 1 && to.parts[0] === part && typeof next.usual === 'number') return next.usual
    return (k.costs?.jobs ?? []).find(j => j.kind === 'build' && j.state === 'done' && (k.parts.size === 1 || j.part === part) && typeof j.cost === 'number')?.cost ?? null }))
  return usual.every(n => typeof n === 'number') ? { usual: usual.reduce((a, b) => a + b, 0) } : null
}
export function proposal(k, p, { main = false, full = false } = {}) {
  const parts = new Set(p.lines.map(l => l.page)), open = waiting(p) && !k.looking
  return h('section.card.proposal', { key: 'proposal' + p.number, class: waiting(p) && main ? 'waits' : '' }, h('h3', plain(p.name ?? `Proposal ${p.number}`)), p.about ? h('p', p.about) : null,
    h('p.quiet', `${many(p.lines.length, 'line')} on ${many(parts.size, 'page')}. `, { waits: 'It waits for you.', beside: 'It is tried beside what is in use.', making: 'It is being made.', made: 'It was made.', left: 'It was left.' }[p.state] ?? ''),
    open ? cost(p, { rows: full }) : null,
    p.clashes?.length ? h('p', `${Up(few(p.clashes.length))} of its lines can’t be true together with ${p.clashes.map(c => `proposal ${c.number}`).filter((s, i, a) => a.indexOf(s) === i).join(' and ')}: `, p.clashes.map(c => `“${cut(plain(c.other ?? ''), 80)}”`).join(', ')) : null,
    h('div.row', open ? makeButton(p, main) : null, p.lines.length ? h('button', { onclick: () => openChange(k, p.lines[0]) }, 'Read the lines') : null,
      open && p.beside ? h('button', { onclick: () => visit(p.beside, 'The trial') }, 'Open the trial') : null,
      open && p.state === 'waits' ? h('button', { onclick: press(() => make(p, { beside: true })) }, 'Try it first') : null,
      open ? h('button', { onclick: press(() => p.state === 'beside' ? make(p, { then: 'leave' }) : act('unpropose', { number: p.number }).then(() => { say('It was left. The pages stay as they are.'); return draw() })) }, 'Leave it') : null,
      p.state === 'made' && !k.looking ? h('button', { onclick: press(() => make(p, { then: 'back' })) }, 'Put it back') : null),
    open ? h('div', p.lines.length > 20 ? h('p.quiet', 'More than twenty lines would change, so it is worth having somebody look for contradictions first.') : null, full || p.lines.length > 20 ? h('button', { onclick: () => import('./work.js').then(w => w.offer({ kind: 'contradictions', number: p.number })) }, 'Look for contradictions') : null) : null,
    p.touches?.length ? h('details', { open: false }, h('summary', `What else it touches: ${many(p.touches.length, 'place')}`), h('ul.plain', p.touches.map(t => h('li', t.page ? [h('button.link', { onclick: () => go(wayTo('words', t.page + (t.line ? ':' + t.line : ''))) }, k.title(t.page)), ': '] : null, stop(t.why), h('span.quiet', t.sure === false ? ' A reader said so.' : ' The app worked this out.'))))) : null,
    full ? h('details', h('summary', 'Its lines'), h('ul.plain', p.lines.map(l => h('li', l.was ? h('p', h('s.quiet', plain(l.was))) : null, h('p', l.text === null ? 'It goes.' : plain(l.text)), l.saw ? h('p.quiet', stop(l.saw)) : null, h('button.link', { onclick: () => openChange(k, l) }, k.title(l.page)))))) : null)
}
