// The picture of one project, and what stands around it: the switch, the first sentences, and the next step.
import { h, morph, withPrice, many, Up, few, stop, kept, sign, money, price } from './dom.js'
import { view, go, rename, wayTo, here, wide, draw, absent, press, say, remember } from './app.js'
import { get, maybe, copy, act, pictureAt } from './api.js'
import { isOwn } from './own.js'
import { known, record, side, could, stateOf, wrong, byMatter, top } from './model.js'
import { picture } from './picture/picture.js'
import { bench } from './workbench/bench.js'
import { row, openLine, openChange, proposal, makeButton, handButton, waiting, newRow } from './line.js'
import { step, offer, buildRow } from './work.js'

const night = matchMedia('(prefers-color-scheme: dark)')
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
const pageOf = place => /^(.*?\.md)(?=$|[@:])/.exec(place ?? '')?.[1] ?? ''
let box = null, p = null, shown = null, cur = { place: '', page: null, reading: false }, lit = null, light = false, small = false, table = null, tour = null
// The page of the stop that the tour is at, and whether somebody has moved the picture by hand since it went there.
let stopAt = null, handled = false

const ink = () => ({ fill: css('--ink'), edge: css('--true'), waits: css('--waits'), ground: css('--proposed') })
const place = at => at.rest
const which = at => at.query.get('side') ?? 'now'
const pageHere = (k, at) => pageOf(at.rest) || k.first

function build(k) {
  box = h('div.pic-box'); box._own = true
  for (const kind of ['pointerdown', 'wheel', 'keydown']) box.addEventListener(kind, () => { handled = true }, { capture: true, passive: true })
  p = picture(box, k.project, {
    moved(to) {
      cur = to
      const at = here(); if (at?.name !== 'picture') return
      if (tour !== null && handled && to.page !== stopAt) tour = null
      const was = pageHere(k, at), alone = shown.project.pages.length < 2
      // Whoever has flown so close that the words can be read is at the words.
      if (to.reading && !lit && !alone && !at.query.get('bench')) { const row = /@r(\d+)/.exec(to.place)?.[1], mine = place(at) === to.place || pageOf(at.rest) === to.page; return void go(wayTo('words', to.page), { replace: mine, state: row > 1 ? { row: Number(row) } : {} }) }
      const way = wayTo('picture', to.place, Object.fromEntries(at.query))
      if (!lit || !to.reading) rename(way, { push: to.page !== was && !lit })
      draw()
    },
    opened(page) {
      const at = here(); if (at?.name !== 'picture') return true
      if (at.query.get('bench')) return false
      const twice = which(at) === 'now' && shown.docked?.find(d => d.page === page)
      if (twice) { import('./dockedview.js').then(m => go(m.wayOfDocked(twice.part))); return true }
      if (shown.project.pages.length < 2) return false
      const w = which(at), at1 = w === 'wrong' ? [...shown.lines.values()].filter(l => l.page === page && wrong(l)).sort((a, b) => byMatter(a, b) || a.number - b.number)[0]?.number : w === 'could' ? shown.changes.find(c => c.page === page)?.line : null
      go(wayTo('words', page + (at1 ? ':' + at1 : '')))
      return true
    },
    buttons: (page, line) => line === undefined ? copy || shown?.looking ? ['Read the words', 'Is it clear?'] : ['Edit', 'Read the words', 'Is it clear?'] : copy || shown?.looking ? ['Open the line', 'On the bench'] : ['Change the line', 'Open the line', 'On the bench'],
    press(word, page, line) {
      if (word === 'Edit') go(wayTo('words', page, { edit: 1 }))
      else if (word === 'Read the words') go(wayTo('words', page))
      else if (word === 'Change the line') go(wayTo('words', `${page}:${line}`, { change: 1 }))
      else if (word === 'Open the line') go(wayTo('words', `${page}:${line}`))
      else if (word === 'Is it clear?' && here().query.get('bench') === page) putOut()
      else toBench(page, line)
    },
  })
  shown = k
}
export const toBench = (page, line) => go(wayTo('picture', line ? `${page}:${line}` : page, { bench: page, ...(line ? { line } : {}) }))
export const isLight = () => light || !!here()?.query.get('bench')
/** Puts the light out: the picture's own, and the bench, from which it goes back to where one was. */
export async function putOut() {
  const page = here().query.get('bench'); light = false; p?.light(false)
  if (!page) return draw()
  if (history.length > 1) history.back(); else await go(wayTo('picture', page))
}
export async function holdUp() {
  light = !light
  if (here().name !== 'picture') await go('/picture'); else await draw()
  p?.light(light)
  if (light && ![...shown.pages.values()].some(q => q.light)) offer({ kind: 'light' }, { about: 'Several AIs get only the words, and each says what it would make of them. Where they differ, the words are loose.' })
}
night.addEventListener('change', () => { if (here()?.name === 'picture') setTimeout(() => draw(), 30) })

/** Shows the lines behind a sentence, in the picture, and ends that. */
function show(lines) { lit = lines; p?.show(lines ? lines.map(l => ({ page: l.page, line: l.line })) : undefined) }

const sideWords = { now: 'Now', wrong: 'Wrong', could: 'Could be' }
function switcher(k, at) {
  const sum = k.under.get(k.first) ?? {}, n = { now: 1, wrong: (sum.wrong ?? 0) + (sum.unclear ?? 0), could: sum.could ?? 0 }
  return h('div.switch', { role: 'group', 'aria-label': 'What the picture shows', key: 'switch' }, Object.entries(sideWords).map(([key, words]) => h('button', {
    'aria-pressed': String(which(at) === key), disabled: !n[key], class: key, onclick: () => { tour = null; show(null); go(wayTo('picture', place(here()), key === 'now' ? { side: 'now' } : { side: key }), { replace: true }) },
  }, words, key === 'wrong' && !n.wrong ? h('small', sum.tried ? ' nothing' : ' Nobody has looked yet') : null)))
}

/** The lines that a sentence is about. */
const linesOf = (k, s) => (s.lines ?? []).map(l => k.lines.get(`${l.page}:${l.line}`) ?? null).filter(Boolean).sort((a, b) => byMatter(a, b))
function sentence(k, s, i, open, toggle) {
  const lines = linesOf(k, s), long = lines.length > 30
  return h('div.sentence', { key: 'sentence' + i }, lines.length ? h('button.say', { 'aria-expanded': String(open), onclick: toggle }, s.text) : h('p.say', s.text),
    s.to?.show === 'docked' ? h('button', { onclick: () => import('./work.js').then(m => m.follow(s.to, k)) }, s.button ?? (s.to.view === 'you' ? 'Look at them' : `Open ${k.twice(k.docked?.find(d => d.part === s.to.part) ?? { part: s.to.part })}`)) : null,
    open ? h('ul.plain.lines', lines.slice(0, 30).map(l => row(k, l)), long ? h('li.quiet', `and ${lines.length - 30} more. All of them are in `, h('button.link', { onclick: () => go('/stands') }, 'how it stands'), '.') : null) : null)
}

async function around(k, at) {
  const page = pageHere(k, at), part = page === k.first ? undefined : { page }, w = which(at), open = at.query.get('open')
  const [sentences, status] = await Promise.all([maybe('standing', part, null), part ? maybe('status', part, k.status) : k.status])
  let all = sentences ?? status.sentences ?? []
  const next = copy ? status.next?.to?.show === 'docked' ? status.next : null : status.next, own = all.filter(s => s.kind !== 'help')
  const toggle = i => () => { tour = null; const on = open !== String(i); show(on ? own[i].lines ?? [] : null); rename(wayTo('picture', place(here()), { ...Object.fromEntries(here().query), open: on ? i : null })); draw() }
  const listed = f => own.map((s, i) => f(s) ? sentence(k, s, i, open === String(i), toggle(i)) : null)
  const c = could(k, page)
  const head = []
  if (w === 'could' && c) {
    const mine = [...new Set(c.all.map(x => x.proposal).filter(Boolean))], hand = c.all.filter(x => x.own), first = c.all[0]
    head.push(h('p.say', { key: 'could' }, c.text),
      h('div.row', { key: 'make' }, !copy && !k.looking && mine.length === 1 ? makeButton(mine[0]) : null, !copy && !k.looking && !mine.length && hand.length ? await handButton(k, hand) : null,
        h('button', { onclick: () => first.proposal ? openChange(k, first.change) : openLine({ page: first.page, number: first.line }) }, 'Read the lines')),
      mine.length ? h('div', { key: 'proposals' }, mine.map((x, i) => mine.length > 1 ? proposal(k, x, { main: i === 0 }) : null), h('button.link', { onclick: () => go('/proposed') }, 'More about what is proposed')) : null)
  } else if (w === 'wrong') {
    const bad = [...k.lines.values()].filter(l => wrong(l) && (page === k.first || l.page === page || k.up(l.page).includes(page))), most = bad.filter(l => l.matters).length
    const told = listed(s => ['wrong', 'unknown'].includes(s.kind) && linesOf(k, s).some(wrong))
    if (told.some(Boolean)) head.push(...told); else head.push(h('p.say', { key: 'wrong' }, !bad.length && !k.under.get(k.first)?.tried ? 'Nobody has looked yet.' : bad.length ? `${Up(few(bad.length))} ${bad.length === 1 ? 'line isn’t true, or nobody could tell' : 'lines aren’t true, or nobody could tell'}.` : 'Nothing is wrong here.'))
    if (most) head.push(h('p.quiet', { key: 'star' }, h('span.star', '★'), ' marks where something that matters most isn’t true.'))
  } else {
    if (k.looking && !copy) head.push(h('p.quiet', { key: 'looking' }, 'This project is only for looking.'))
    // For a folder that began with one sentence beside its software, the app's answers don't say that it was there.
    if (!copy && isOwn(k.project.place) && ![...k.parts.values()].some(x => x.built) && !own.some(s => /stays as it is/.test(s.text))) head.push(h('p.say', { key: 'own' }, `Your own ${k.name} stays as it is. Building makes a second one beside it, from these pages alone, so that you can see whether they say everything.`))
    head.push(...listed(() => true))
  }
  return [absent(), k.copy && tour !== null ? tourBox(k) : null, ...head, newRow(k, { told: w === 'now' && own.some(s => s.kind === 'new') }), k.copy && tour === null ? tourBox(k) : null,
    w !== 'could' && next && !(k.looking && !next.button) ? step(next, k, { main: true }) : null,
    h('div.row.quiet-row', { key: 'more' }, k.looking ? !copy ? h('button', { onclick: press(() => import('./start.js').then(s => s.ownCopy(k))) }, 'Make my own copy') : null : h('button', { onclick: () => import('./say.js').then(s => s.open({ page: page === k.first ? null : page })) }, 'Say it'),
      h('button', { onclick: () => import('./more.js').then(m => m.find()) }, 'Find'), h('button', { onclick: () => go('/stands') }, 'How it stands')),
    !k.looking && w === 'now' ? buildRow(k, page) : null]
}

// ---- the bench, beside the picture or over it

async function benchFor(k, at) {
  const page = at.query.get('bench'), one = await maybe('bench', { page }, null), loose = [...k.pages.values()].filter(q => q.light?.loose >= .15).sort((a, b) => b.light.loose - a.light.loose), i = loose.findIndex(q => q.id === page), next = loose[(i + 1) % Math.max(1, loose.length)]
  const there = one?.rounds?.length
  return h('section.bench', { key: 'bench', 'aria-label': `What others make of ${k.title(page)}` }, h('div.row.bench-top', h('button', { onclick: putOut }, 'Put the light out'), next && next.id !== page ? h('button', { onclick: () => { show(null); go(wayTo('picture', next.id, { bench: next.id }), { replace: true }) } }, `Next loose page: ${next.title}`) : null), k.copy && tour !== null ? h('div.pad.tour', { key: 'tour' }, tourBox(k)) : null,
    there ? h('div.bench-box', { key: 'bench ' + page, made: e => { e._own = true; laid(k, page, one, e, at) } })
      : h('div.pad', h('h2', k.title(page)), h('p', `Several AIs get only the words of this page and each says what it would make of them, so that where they differ the words turn out to be loose${copy || k.looking ? '' : await lightCost(k)}.`), copy ? h('p.quiet', 'Nobody has held this page to the light.') : k.looking ? null : h('button.main', { onclick: () => offer({ kind: 'light', pages: [page] }) }, 'Ask others about this page')))
}
/** The end of that sentence: what it usually costs. Without an offer, as in a worker's folder, what it cost before. */
async function lightCost(k) {
  const o = await maybe('offer', { kind: 'light', pages: [pageHere(k, here())] }, null)
  if (typeof o?.usual === 'number') return `, which usually costs ${price(o)}`
  if (typeof o?.dollars === 'number') return `; nobody has done this yet, so it costs ${money(o.dollars)} at most`
  const before = (k.costs?.jobs ?? []).filter(j => j.kind === 'light' && typeof j.cost === 'number')
  return before.length ? `, which has cost about ${money(before.reduce((a, j) => a + j.cost, 0) / before.length)} before` : '; nobody can say here what it usually costs'
}
const viewOf = b => ({ ...b, rounds: b.rounds.map(r => ({ ...r, things: r.things.map(t => ({ ...t, now: t.now ? { ...t.now, ...(t.now.picture ? { picture: pictureAt(t.now.picture) } : {}) } : null, sheets: t.sheets.map(s => ({ ...s, ...(s.picture ? { picture: pictureAt(s.picture) } : {}) })) })) })) })
function laid(k, page, data, e, at) {
  table = { page, data, b: bench(e, viewOf(data), {
    touched({ lines }) { lit = lines?.length ? lines : null; p?.show(lines?.length ? lines.map(line => ({ page, line })) : undefined) },
    ...(k.looking ? {} : { async chosen({ thing, sentence, mend }) {
      const t = table.data.rounds.flatMap(r => r.things).findLast(x => x.id === thing), lines = (t?.lines ?? []).map(n => shown.lines.get(`${page}:${n}`)).filter(Boolean)
      if (mend && lines.length) {
        const l = lines[0]
        try { await act('answer', { part: l.part, line: l.number, text: l.text, mend: true, saw: t?.now?.text ? `On the bench: ${t.now.text}` : 'On the bench it was seen that the software is what is wrong.' }); say(`${Up(k.call(l.part))} is to be mended: that is the next step.`); await draw() } catch (error) { (await import('./app.js')).failed(error) }
        return
      }
      const words = sentence ?? t?.groups?.find(g => g.group !== 0)?.sentence ?? t?.name
      ;(await import('./words.js')).putOn(page, lines.at(-1)?.number ?? null, words, mend ? 'The page doesn’t say this yet, so the next builder wouldn’t know. Save it first, and then build again.' : null)
    } }),
  }) }
  const line = Number(at.query.get('line')); if (line) table.b.show({ line })
}

// ---- for somebody who sees a copy for the first time

function tourStops(k) {
  const lines = [...k.lines.values()], tried = lines.find(l => l.saw && l.answer === false && !l.accepted) ?? lines.find(l => l.saw), wrote = lines.find(l => l !== tried && l.page !== tried?.page && k.pages.get(l.page)?.parent) ?? lines[0]
  const loose = [...k.pages.values()].filter(q => q.light).sort((a, b) => b.light.loose - a.light.loose)[0], open = [...k.pages.values()].find(q => q.questions?.length)
  return [wrote && { line: wrote, text: 'Somebody wrote this line. It says one thing that the software should do, in plain words.' },
    tried && { line: tried, text: `Somebody else tried this one, and wrote down what they saw: “${stop(tried.saw)}”` },
    loose ? { bench: loose.id, text: `Several AIs were asked what they would make of “${loose.title}”. Where their sheets lie apart, the words leave something open.` } : open && { page: open.id, text: `The page “${open.title}” leaves something open: ${stop(open.questions[0].text)}` }].filter(Boolean)
}
function tourBox(k) {
  const stops = tourStops(k); if (!stops.length) return null
  // A page is shown as its sheet: any closer and its words can be read, which would leave the picture.
  const to = async n => { tour = n; handled = false; const s = stops[n]; stopAt = s.bench ?? s.page ?? s.line.page
    if (s.bench) { show(null); return go(wayTo('picture', s.bench, { bench: s.bench })) }
    if (here().query.get('bench')) await go(wayTo('picture', ''))
    if (s.line) show([{ page: s.line.page, line: s.line.number }]); else { show(null); p.go(s.page + '@sheet') }
    await draw() }
  const end = () => { tour = null; show(null); kept.set('shown how', true); go(wayTo('picture', '')) }
  if (tour === null) return h('div.row', { key: 'tour' }, h('button', { class: kept.get('shown how') ? '' : 'main', onclick: () => to(0) }, 'Show me how it works'))
  return h('div.card.waits', { key: 'tour', role: 'status' }, h('p.quiet', `${tour + 1} of ${stops.length}`), h('p', stops[tour].text), h('div.row', tour < stops.length - 1 ? h('button.main', { onclick: () => to(tour + 1) }, 'Next') : null, h('button', { onclick: end }, tour < stops.length - 1 ? 'End' : 'Done')))
}

view('picture', {
  keeps: true,
  crumbs: (at, k) => { if (!k?.described) return []; const page = pageHere(k, at); if (page === k.first) return []; return [...k.up(page).slice(1), page].map(id => ({ text: k.title(id), go: () => go(wayTo('picture', id, { side: at.query.get('side') })) })) },
  async draw(at, { arrived }) {
    const k = await known()
    if (!k.described) { go('/start', { replace: true }); return null }
    if (!at.query.get('side')) { const turned = !k.looking && [...k.lines.values()].some(l => l.turned !== undefined && wrong(l)); at.query.set('side', at.rest || at.query.get('bench') || !turned ? 'now' : 'wrong') }
    const sum = k.under.get(k.first); if (which(at) === 'could' && !sum.could || which(at) === 'wrong' && !(sum.wrong + sum.unclear)) at.query.set('side', 'now')
    if (!p) build(k); else if (shown !== k) { shown = k; p.update(k.project) }
    record(k)
    const b = at.query.get('bench'), page = pageHere(k, at), reading = !!b || !!lit && cur.reading
    if (!b) table = null; else if (table?.page === b) maybe('bench', { page: b }, null).then(d => { if (d?.rounds && table && d !== table.data) { table.data = d; table.b.update(viewOf(d)) } })
    const inside = await around(k, at), out = page !== k.first || cur.place !== '' && here() === at
    const thin = !wide() && (small || reading)
    return h('div.far', { 'data-name': 'picture', class: b ? 'with-bench' : '' },
      h('div.far-main', h('div.far-top', switcher(k, at), h('button.out', { onclick: () => { handled = true; if (lit) { show(null); rename(wayTo('picture', place(here()), { side: which(here()) })); draw() } else p.back() }, class: out || lit ? '' : 'gone' }, lit ? 'Show all' : 'Back out'), h('button.closer', { onclick: () => { handled = true; p.closer() }, 'aria-label': 'Closer' }, '+')), h('div.pic', { key: 'pic' }, light ? null : null)),
      b ? await benchFor(k, at) : h('aside.side', { key: 'side', class: thin ? 'thin' : '', 'aria-label': 'How it stands' }, wide() ? null : h('button.grip', { onclick: () => { small = !small; if (!small && lit) show(null); draw() }, 'aria-expanded': String(!thin), 'aria-label': thin ? 'Show how it stands' : 'Make this smaller' }, h('span')), h('div.side-in', { key: 'in' }, inside), h('div.side-says', { key: 'says', 'data-says': true, made: e => { e._own = true } })))
  },
  after(at, { arrived }) {
    const slot = document.querySelector('#main .pic'); if (!slot) return
    if (box.parentElement !== slot) { slot.replaceChildren(box); slot._own = true }
    p.stand(side(shown, which(at), ink())); p.light(light || !!at.query.get('bench'))
    if (arrived) { const b = at.query.get('bench'), to = place(at); if (b && !lit) { if (cur.page !== b) p.go(b) } else if (cur.place !== to && !lit) p.go(to) }
  },
  leave() { show(null); tour = null },
  escape() { p?.back() },
})
/** Lights up the lines that somebody has found, or ends that. */
export function shine(lines) { if (here().name === 'picture') show(lines?.length ? lines.map(l => ({ page: l.page, line: l.line })) : null) }
