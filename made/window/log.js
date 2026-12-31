// The log: what somebody can say, what waits for them, what is under way, and what came true, in all their projects.
import { h, shot, STAGES, withPrice, price, many, few, Up, stop, dayOf, minutes, money, cut, ago } from './dom.js'
import { view, go, wayTo, draw, remember, press, say, failed as tellFailed, absent, choose, wide, agree } from './app.js'
import { get, maybe, act, reach, forget } from './api.js'
import { field, current } from './say.js'
import { follow, doingWhat, stopIt, progress, facts, later } from './work.js'
import { known } from './model.js'
import { plain } from './text.js'
import { sawWork, hasSeen } from './own.js'

let mine = null, chosen = null, all = false, full = null, opened = false, going = null, names = false, shown = null, cards = new Map(), saying = null, offered = null
const mark = (kind, p, x) => `${kind} ${p.place} ${x.number ?? x.text}`
/** Words as they are compared: the app gives them shortened, on one row and without their last full stop. */
const alike = text => plain(text).replace(/\s+/g, ' ').replace(/[.:\s…]+$/, '').trim()
/** Which thing a card for somebody is about, the same whether `projects` gave it or it was worked out here. */
const thing = w => w.to?.go ?? `${w.to?.show} ${alike(w.text).slice(0, 60)}`

/** Opens another project at a place in it, or this one. */
export async function to(p, way) {
  if (p.place === mine) return go(way)
  try { const { address } = await act('visit', { place: p.place, ...(p.branch ? { branch: p.branch } : {}) }); location.assign(reach(address) + way) } catch (error) {
    if (error.code !== 'not_found') throw error
    if (await choose(`${p.name} isn’t there any more`, stop(error.message), [{ text: 'Leave it on the list', value: null }, { text: 'Take it off the list', value: true, main: true }])) { await act('forget', { place: p.place }); await draw() }
  }
}
export const gone = p => !p.looking && p.when === null || /folder (is(n’t|n't) there|is gone)/i.test(p.how ?? '')
const WHERE = { proposed: '/picture?side=could', decide: '/decide', jobs: '/work', changes: '/changes', projects: '/open', stock: '/stock', stocks: '/stock', tickets: '/tickets' }
const wayOf = t => !t ? '/picture' : t.show === 'docked' ? wayTo('docked', encodeURIComponent(t.part), { view: t.view && t.view !== 'overview' ? t.view : null }) : typeof t.go === 'string' ? wayTo('words', t.go) : t.show ? WHERE[t.show] ?? '/stands' : '/picture'

const stageOf = j => ['say', 'take', 'read'].includes(j.kind) ? [0, 'Said, and being read'] : ['light', 'explain', 'contradictions'].includes(j.kind) ? [.25, j.kind === 'contradictions' ? 'Proposed, and being looked through' : j.kind === 'light' ? 'Being held to the light' : 'Being explained'] : j.kind === 'build' ? [.4, 'Being made'] : j.kind === 'check' ? [.62, 'Being tried'] : [.75, 'Tried, and being gone through']
function work(p, j, several, seen) {
  const failed = !['waiting', 'running'].includes(j.state), [at, name] = stageOf(j), took = j.started ? (Date.now() - new Date(j.started)) / 6e4 : 0, left = typeof j.usual_minutes === 'number' ? j.usual_minutes - took : null
  const title = `${several ? p.name + ': ' : ''}${j.name ?? (j.part && j.part !== '*' ? j.part : j.kind === 'say' ? 'what you said' : j.kind === 'take' ? 'the tickets' : 'the whole')}`
  return h('div.card.job-card', { key: mark('job', p, j) }, h('h3', title), failed ? [h('p', `${{ failed: 'It failed', cut_off: 'It was cut off', stopped: 'It was stopped' }[j.state] ?? 'It has ended'}${j.why ? `: ${stop(j.why)}` : '.'}`), h('p.quiet', /logged in|sign/i.test(j.why ?? '') ? ['Start ', h('code', 'claude'), ' once in a terminal and sign in there. Then try again.'] : 'What was finished is kept. Look at it, and try again what failed.'),
    h('div.row', h('button', { onclick: press(() => to(p, wayTo('job', j.number))) }, 'Look at it'), h('button', { onclick: press(async () => { await (p.place === mine ? act('looked', {}) : act('seen', { place: p.place })); if (p.place !== mine) sawWork(p.place, j); shown = shown.filter(key => key !== mark('job', p, j)); cards.delete(mark('job', p, j)); await draw() }) }, 'I have seen it'))]
    : [shot(at), h('div.row', h('p', h('b', j.state === 'waiting' ? `${name}, and it waits for its turn` : name), '. ', left === null ? '' : h('span.quiet', left > 1 ? `About ${minutes(left)} left.` : 'Any moment now.')), h('button', { onclick: stopIt(j, p.place === mine ? null : p.place) }, 'Stop')), j.state === 'running' ? h('p.quiet.small', `${j.started ? `${ago(j.started)} so far. ` : ''}${facts(seen?.answer, seen?.stays)}`) : null])
}
function card(p, w, several, first, key) {
  const at = typeof w.to?.go === 'string' ? /^(?:.*\/)?([^/]+)\.md(:\d+)?$/.exec(w.to.go) : null, lead = at ? `${Up(at[1].replaceAll('-', ' '))}${at[2] ? ': This line isn’t true' : ''}` : null
  return h('div.wait', { key }, h('p.quiet.small', [several ? p.name : null, lead].filter(Boolean).join(', ') || null), h('button.card.for-you', { class: first ? 'waits' : '', onclick: press(() => to(p, wayOf(w.to))) }, h('span.two', plain(w.text)), h('span.quiet', [stop(Up(w.from ?? '')), typeof w.usual === 'number' ? `${Up(price(w))}.` : ''].filter(Boolean).join(' '))))
}
/** All that waits in this project, in the order in which `projects` gives the first three of it. */
async function waiting(p) {
  const [k, d, proposed] = await Promise.all([known(), get('decide'), get('proposed')]), given = p.waits ?? []
  // The app's sentence about what is wrong has every such line, also those that are changed since, and none that was set aside.
  const wrong = (k.status.sentences?.find(s => s.kind === 'wrong')?.lines ?? []).map(at => k.lines.get(`${at.page}:${at.line}`)).filter(l => l?.matters).map(l => ({ text: bare(l.text), from: `It isn't true, and it matters most: ${stop(cut(plain(String(l.matters)), 90))}`, usual: l.mend ? given.find(w => w.matters && typeof w.usual === 'number' && k.lines.get(String(w.to?.go))?.part === l.part)?.usual ?? null : null, to: { go: `${l.page}:${l.number}` }, matters: true }))
  const lines = new Set(wrong.map(w => w.to.go))
  const decide = [...(d.list ?? []).filter(i => i.state === 'open'), ...d.waits ?? []].filter(i => !(i.about ?? []).some(a => lines.has(`${a.page}:${a.line}`))).map(i => ({ text: i.text, from: { not_true: 'Somebody tried it, and it isn\'t so', cannot_tell: 'Nobody but you can tell', said: 'It comes from what somebody said', round: 'It came of the last work' }[i.kind] ?? 'It is yours to decide', to: { show: 'decide' } }))
  const open = [...proposed].filter(x => ['waits', 'beside'].includes(x.state)).sort((a, b) => a.number - b.number).map(x => ({ text: x.about ?? x.name, from: x.from?.name ? `It came from ${x.from.name}` : 'Somebody proposed it', to: { show: 'proposed' } }))
  return [...wrong, ...decide, ...open]
}
/** Of all that waits, what `projects` didn't give. */
function beyond(list, given) {
  const is = (a, b) => a.to?.go ? a.to.go === b.to?.go : a.to?.show === b.to?.show && alike(b.text).startsWith(alike(a.text).slice(0, 60))
  const left = [...given]
  return list.filter(w => { const i = left.findIndex(x => is(x, w)); if (i < 0) return true; left.splice(i, 1); return false })
}
/** Asks for it, and draws again if that changes what is shown. Nothing waits for it, so the button says at once that it is on its way. */
async function fetchRest(here) {
  try {
    const list = await waiting(here)
    if (!all || JSON.stringify(list) === JSON.stringify(full)) return
    full = list; await draw()
  } catch (error) { if (!all) return; all = false; remember(); tellFailed(error); await draw() }
}

/** A line without the words that only make it firm, which the app leaves out of `came` as well. */
const bare = text => String(text ?? '').replace(/([.!?])\s+(\*\*|_)?(This is firm|Firm)\.?(\*\*|_)?\s*$/i, '$1')
/**
 * The lines of the open project that came true in the last seven days and aren't in what `projects` gives, which has only
 * those that weren't true before or were wished for: here also one that was true when it was first tried.
 */
async function cameHere(p) {
  const review = await maybe('review', undefined, null), week = Date.now() - 7 * 86400000, had = new Set((p.came ?? []).map(c => plain(c.text))), out = []
  for (const l of review?.works ?? []) {
    // Since when it has been true without a break: a line that is only tried again didn't come true again.
    const seen = l.observations ?? []; let i = seen.length; while (i && seen[i - 1].answer === 'yes') i--
    const when = seen[i]?.when ?? l.when
    const text = plain(bare(l.text))
    if (Date.parse(when) > week && !had.has(text)) out.push({ when, text })
  }
  return out
}

const COMMON = new Set('about after again also always another anybody before being could does every everything first from have here into isn’t made make more most much never nobody nothing only other should some somebody something such than that their them then there these they thing this those what when where which while will with without would your says like doesn aren'.split(' '))
/** Another project, or something in one, that the words name. */
function named(list, text) {
  const t = ' ' + text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ', has = s => { s = String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); return s.length > 2 && t.includes(` ${s} `) }
  const alike = s => { const w = new Set((plain(s).toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter(x => !COMMON.has(x))); let n = 0; for (const x of w) if (t.includes(` ${x} `)) n++; return n >= 2 }
  for (const p of list) { if (p.place === chosen) continue
    if (has(p.name)) return { p, why: `Is it for ${p.name}?` }
    const part = [p.parts ?? []].flat().map(x => typeof x === 'string' ? x : x?.name).find(x => x !== '*' && has(x)); if (part) return { p, why: `${Up(part)} is a part of ${p.name}. Is it for that?` }
    const thing = [...p.waits ?? [], ...p.came ?? []].find(x => alike(x.text)); if (thing) return { p, why: `Is it about “${cut(plain(thing.text), 70)}”, in ${p.name}?` } }
  return null
}

view('log', {
  leave() { shown = null; all = false; full = null; opened = false; going = null },
  state: () => ({ all }),
  async draw(at, { fresh, arrived }) {
    if (arrived) all = !!at.state.all || at.query.get('all') === '1'
    const [projects, project] = await Promise.all([get('projects'), get('project')])
    mine = project.place
    const own = projects.filter(p => !p.looking), here = own.find(p => p.place === mine), order = [here, ...own.filter(p => p !== here)].filter(Boolean), several = own.length > 1
    if (!chosen || !own.some(p => p.place === chosen)) chosen = here?.place ?? order[0]?.place ?? mine
    const asked = all && !!here?.more && !gone(here)
    // Only who comes back to a place further down needs them before anything is drawn.
    if (asked && arrived && at.state.scroll) full = await waiting(here).catch(() => full)
    if (asked) fetchRest(here); else full = null
    const further = asked && full ? beyond(full, here.waits ?? []) : [], coming = asked && !full
    const waits = order.flatMap(p => (gone(p) ? [] : [...p.waits ?? [], ...p === here ? further : []]).map((w, i) => ({ p, w, i, further: i >= (p.waits?.length ?? 0) }))).sort((a, b) => !!b.w.matters - !!a.w.matters || a.i - b.i), jobs = order.flatMap(p => (p.working ?? []).filter(j => ['waiting', 'running'].includes(j.state) || !hasSeen(p.place, j)).map(j => ({ p, j })))
    const hidden = order.reduce((a, p) => a + (gone(p) ? 0 : p.more ?? 0), 0)
    // What is there stays where it is, and what is new waits until somebody asks for it.
    const times = new Map(), keyOf = x => { const key = `wait ${x.p.place} ${thing(x.w)}`, n = times.get(key) ?? 0; times.set(key, n + 1); return n ? `${key} ${n}` : key }
    const keys = new Map([...waits.map(x => [keyOf(x), { ...x, kind: 'wait' }]), ...jobs.map(x => [mark('job', x.p, x.j), { ...x, kind: 'job' }])])
    if (arrived || !shown) { shown = [...keys.keys()]; cards = new Map() }
    // What somebody has just asked to see goes below what was there. What comes later is new, as anywhere.
    for (const [key, x] of keys) if (x.further && !opened && !shown.includes(key)) shown.push(key)
    opened = all && (!asked || !!full)
    const news = [...keys.keys()].filter(key => !shown.includes(key) && !(keys.get(key).kind === 'job' && shown.some(s => s.startsWith('job ' + keys.get(key).p.place) && !keys.has(s))))
    for (const key of [...keys.keys()].filter(x => !shown.includes(x) && !news.includes(x))) { const i = shown.findIndex(s => s.startsWith('job ' + keys.get(key).p.place) && !keys.has(s)); shown[i] = key }
    for (const [key, x] of keys) cards.set(key, x)
    const mineNow = kind => shown.map(key => ({ key, now: keys.has(key), ...cards.get(key) })).filter(x => x.kind === kind)
    const w = mineNow('wait'), j = mineNow('job'), top = all ? w : w.slice(0, 3), more = w.length - top.length + (all ? 0 : hidden)
    // Of another project the app gives only three, so the others are opened in its own log.
    const left = p => p.more - (p === here ? further.length : 0)
    const elsewhere = order.filter(p => p !== here && !gone(p) && p.more > 0)
    // Where all that is left lies in one other project, whose log alone has it, the first press leads there.
    const only = !all && w.length <= 3 && !(here && !gone(here) && here.more) && elsewhere.length === 1 ? elsewhere[0] : null
    const onward = (p, key, text) => h('button', { key, 'aria-busy': going === p.place ? 'true' : null, onclick: press(async event => { going = p.place; event.currentTarget.textContent = 'On the way…'; try { await to(p, p.place === mine ? '/picture' : '/?all=1') } catch (error) { going = null; await draw(); throw error } going = null }) }, going === p.place ? 'On the way…' : text)
    const open = () => { all = true; remember(); draw() }
    const over = x => h('div.card.over', { key: x.key }, h('p.quiet', x.kind === 'job' ? `${x.p.name}: this piece of work is over.` : 'This is settled.'))
    const seen = new Map(await Promise.all(j.filter(x => x.now && x.j.state === 'running').map(async x => [x.key, { answer: await progress(x.j, x.p.place === mine ? null : x.p.place), stays: (await maybe('status', undefined, null))?.stays }])))
    if (seen.size) later()
    const waitCard = (x, i) => x.now ? card(x.p, x.w, several, i === 0, x.key) : over(x)
    if (!saying) saying = field({ label: 'What would you like?', where: () => chosen && chosen !== mine ? chosen : null, extra: some => { const list = view.list ?? [], hint = some ? named(list.filter(p => !p.looking), current().text) : null
      return [hint ? h('div.row', { key: 'hint' }, h('p', hint.why), h('button', { onclick: () => { chosen = hint.p.place; saying.renew(0); draw() } }, `Yes, ${hint.p.name}`)) : null] }, sent: async () => { forget(null); shown = null; await draw() } })
    view.list = projects
    // In the order in which they were, so that a finger finds them where they were.
    const chips = order.length ? h('div.chips', { key: 'chips', role: 'group', 'aria-label': 'Which project it is for', class: names ? 'all' : '' }, h('span.chip-list', order.map(p => h('button', { key: p.place, 'aria-pressed': String(p.place === chosen), onclick: () => { chosen = p.place; names = false; saying.renew(0); draw() } }, p.name))), h('button.more-names', { 'aria-expanded': String(names), onclick: () => { names = !names; draw() } }, names ? 'Fewer' : 'More')) : null
    const own7 = here && !gone(here) ? await cameHere(here) : []
    const days = new Map(); for (const p of order) for (const c of p === here ? [...p.came ?? [], ...own7].sort((a, b) => a.when < b.when ? 1 : -1) : p.came ?? []) { const d = dayOf(c.when); if (!days.has(d)) days.set(d, []); days.get(d).push({ p, c }) }
    const came = [...days].sort((a, b) => a[1][0].c.when < b[1][0].c.when ? 1 : -1)
    const needy = p => gone(p) ? 3 : p.waits?.some(x => x.matters) ? 0 : p.waits?.length ? 1 : 2
    const listed = [...order.sort((a, b) => needy(a) - needy(b)), ...projects.filter(p => p.looking)]
    const example = await import('./start.js').then(s => s.example())
    const main = [absent(), h('div.log-say', { key: 'say', made: e => { e._own = true; e.append(saying.box); saying.paint(); saying.renew(0) } }), chips, h('div.new-slot', { key: 'news', role: 'status' }, news.length ? h('button.new-ones', { onclick: () => { shown = null; draw() } }, `${news.length} new`) : null),
      w.length ? h('section', { key: 'for' }, h('h2', 'For you'), top.map(waitCard), coming ? h('button', { key: 'more', 'aria-busy': 'true' }, `${here.more} more on the way…`) : more > 0 && !all ? only ? onward(only, 'more', `${more} more`) : h('button', { key: 'more', onclick: function () { this.textContent = `${more} more on the way…`; this.setAttribute('aria-busy', 'true'); open() } }, `${more} more`) : null, all ? order.filter(p => !gone(p) && left(p) > 0 && !(p === here && coming)).map(p => onward(p, 'more ' + p.place, `${left(p)} more in ${p.name}`)) : null) : null,
      j.length ? h('section', { key: 'under' }, h('h2', 'Under way'), j.map(x => x.now ? work(x.p, x.j, several, seen.get(x.key)) : over(x))) : null]
    const list = h('section.projects', { key: 'projects' }, h('h2', 'Your projects'), h('ul.plain', listed.map(p => h('li', { key: p.place + (p.branch ?? '') }, h('button.card', { onclick: press(() => to(p, '/picture')) }, h('b', p.name), h('span.quiet', p.looking ? stop(p.how && !/^(not fetched|works)/i.test(p.how) ? `Only for looking. ${p.how}` : 'Only for looking') : stop(p.how ?? ''))), gone(p) ? h('button', { onclick: press(async () => { await act('forget', { place: p.place }); await draw() }) }, 'Take it off the list') : null)), example ? h('li', { key: 'example' }, example) : null), h('button', { key: 'another', onclick: () => go('/open') }, 'Open another'))
    const past = came.map(([day, items]) => h('section', { key: 'came ' + day }, h('h2', day), h('ul.plain.came', items.map(({ p, c }) => h('li', h('span.dot', { 'aria-hidden': 'true' }), h('p', several ? h('span.quiet', p.name + ': ') : null, plain(c.text)))))))
    return h('div.log', { 'data-name': 'log', class: wide() ? 'wide' : '', 'data-scroll': true }, h('h1.unseen', 'The log'), wide() ? [list, h('div.log-main', { key: 'main' }, main, past)] : h('div.log-main', { key: 'main' }, main, list, past))
  },
  after() {
    // The names take up two rows at most.
    const c = document.querySelector('.chips'); if (!c) return
    const l = c.querySelector('.chip-list'); c.classList.toggle('long', names || l.scrollHeight > l.clientHeight + 4)
  },
})
