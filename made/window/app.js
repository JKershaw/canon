// The window: where somebody is, the way back, and what lies over it.
import { h, morph, wake, children, cannon, withPrice, money, price, minutes, stop, list, Up, kept } from './dom.js'
import * as api from './api.js'
import { known } from './model.js'

const $ = id => document.getElementById(id)
export const wide = () => matchMedia('(min-width: 900px) and (min-height: 421px)').matches
const views = new Map()
/** A view is { name, draw(way, state) → node, … }. `draw` is called again when something has changed. */
export const view = (name, made) => views.set(name, made)

// ---- where somebody is

let now = null            // { way, name, rest, query, state, view }
let turn = 0
export const here = () => now
function read(way) {
  const [path, query = ''] = way.split(/\?(?=[^?]*$)/), [, name = '', rest = ''] = /^\/?([^/]*)\/?(.*)$/.exec(path)
  const known = views.has(name) ? name : 'log'
  // A copy knows of no other project, so it has no log, and no way to open or start one.
  if (api.copy && ['log', 'open', 'start'].includes(known)) return { way: '/picture', name: 'picture', rest: '', query: new URLSearchParams() }
  return { way, name: known, rest, query: new URLSearchParams(query) }
}
const addressOf = way => '#' + encodeURI(way).replace(/#/g, '%23')
const wayHere = () => { try { return decodeURI(location.hash.slice(1)) } catch { return location.hash.slice(1) } }
export const wayTo = (name, rest = '', query = {}) => { const q = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== null && v !== undefined && v !== '')).toString(); return '/' + name + (rest ? '/' + rest : '') + (q ? '?' + q : '') }

/** Keeps in the history where somebody is on this page, so that the way back leads to the same place. */
export function remember(more = {}) {
  if (!now) return
  const scroll = document.querySelector('[data-scroll]')?.scrollTop ?? 0
  now.state = { ...now.state, ...now.view.state?.(), scroll, ...more }
  history.replaceState(now.state, '', location.href)
}
export function go(way, { replace = false, state = {} } = {}) {
  if (over) { const o = over; over = null; shut(o); replace = true } else remember()
  history[replace ? 'replaceState' : 'pushState'](state, '', addressOf(way))
  return arrive(way, state, true)
}
/** The same place with another address, without drawing anything. */
export function rename(way, { push = false } = {}) {
  if (push) remember()
  history[push ? 'pushState' : 'replaceState'](push ? {} : now.state, '', addressOf(way))
  now = { ...now, ...read(way), view: now.view, state: push ? {} : now.state }
}
// The views that show what a commit changes, of which no news tells.
const COMMITTED = ['stands', 'changes']
const again = () => { if (!document.hidden && COMMITTED.includes(now?.name)) api.retake() }
async function arrive(way, state) {
  const next = { ...read(way), state: state ?? {} }
  if (next.way !== way) history.replaceState(next.state, '', addressOf(next.way))
  next.view = views.get(next.name)
  if (now && now.view !== next.view) now.view.leave?.()
  const same = now?.view === next.view
  now = next
  await draw(!same || !next.view.keeps, true)
  again()
}
let drawing = null
/** Draws the view again with what is known now. What is the same stays. */
let owed = null
export async function draw(fresh = false, arrived = false) {
  // News can come before somebody is anywhere. What it tells of is asked for when they arrive.
  if (!now) return
  const mine = ++turn, at = now
  // Whoever is overtaken by a newer drawing leaves it what was owed to the arrival.
  if (arrived) owed = at; else if (owed === at) arrived = true
  if (owed === at && at.fresh === undefined) at.fresh = fresh; fresh ||= owed === at && at.fresh
  if (api.problem) return refused()
  let node
  try { node = await at.view.draw(at, { fresh, arrived }) } catch (error) { if (mine !== turn) return; node = trouble(error) }
  if (mine !== turn || !node) return
  const main = $('main')
  main.dataset.view = at.name
  const box = main.querySelector('[data-scroll]')
  if (box) at.view.before?.(box)
  if (fresh || main.firstElementChild?.dataset?.name !== node.dataset.name) { main.replaceChildren(node); wake(node) } else morph(main.firstElementChild, node)
  await bar()
  if (mine !== turn) return
  views.get('work').ribbon?.()
  at.view.after?.(at, { fresh, arrived })
  owed = null
  if (arrived) { const s = main.querySelector('[data-scroll]'); if (s && at.state.scroll !== undefined) s.scrollTop = at.state.scroll; else if (s && !at.view.places?.(at)) s.scrollTop = 0; const t = main.querySelector('h1'); document.title = t && at.name !== 'log' ? `${t.textContent}, Canon` : 'Canon' }
  place()
}
const trouble = error => h('div.page', { 'data-name': 'trouble', 'data-scroll': true }, h('h1', 'That didn’t work'), h('p', error instanceof api.Refused ? stop(error.message) : 'Something in this window went wrong. What was saved is safe.'), h('p.quiet', error.next ?? 'Load this page again. If it stays, type `canon` in the project’s folder.'), h('button', { onclick: () => go('/') }, api.copy ? 'To the picture' : 'To the log'), void (error instanceof api.Refused || console.error(error)))
function refused() {
  const p = api.problem
  $('bar').replaceChildren(h('span.brand', cannon(), h('span.mono', 'canon'))); $('foot').hidden = true
  $('main').replaceChildren(h('div.page.start', { 'data-name': 'alone' }, h('h1', 'Canon'), p.alone
    ? h('p', 'This address alone doesn’t open Canon: type ', h('code', 'canon'), ' in the folder of your project, and it opens the window.')
    : [h('p', stop(p.text)), h('p.quiet', p.next ?? 'Type `canon` in the folder of your project.')]))
}

addEventListener('popstate', event => {
  if (over) { const o = over; over = null; shut(o); if (event.state?.over === undefined && now && wayHere() === now.way) { now.state = event.state ?? {}; place(); return } }
  if (event.state?.over) return history.back()
  arrive(wayHere() || start(), event.state ?? {})
})
export const start = () => api.copy ? '/picture' : '/'

// ---- the top: the sign, the project's name, and where one is

async function bar() {
  const k = api.copy || now.name !== 'log' ? await known().catch(() => null) : null
  const crumbs = now.view.crumbs?.(now, k) ?? []
  children($('bar'), [
    h('button.brand', { key: 'sign', onclick: () => api.copy ? go('/picture') : go('/'), 'aria-label': api.copy ? 'Canon, to the picture' : 'Canon, to the log' }, cannon(), now.name === 'log' && !api.copy ? h('span.mono', 'canon') : null),
    k?.name && k.described && now.name !== 'log' ? h('button.name', { key: 'name', onclick: () => views.get('menu').open(k), 'aria-haspopup': 'dialog' }, h('b', k.name), h('span.down', { 'aria-hidden': 'true' }, '▾')) : null,
    crumbs.length ? h('nav.crumbs', { key: 'crumbs', 'aria-label': 'Where this is' }, crumbs.map((c, i) => [h('span.faint', { 'aria-hidden': 'true' }, '›'), h('button', { onclick: c.go, 'aria-current': i === crumbs.length - 1 ? 'page' : null, class: i === crumbs.length - 1 ? 'last' : '' }, c.text, c.tree ? h('span.down', { 'aria-hidden': 'true' }, ' ▾') : null)])) : null,
  ].filter(Boolean))
  const line = $('copy')
  if (api.copy) { line.hidden = false; children(line, [h('span', `A copy to look at, from ${new Date(api.copy.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. `, h('a', { href: 'https://github.com/JKershaw/canon', target: '_blank', rel: 'noopener' }, 'Get Canon'))]) }
}

// ---- messages: in their own row, so that they never lie over anything

let said = []
const says = $('says')
/** Says something once, for as long as it holds. `more` can be a button: { text, press }. */
export function say(text, { key = text, more = null, stay = false, next = null } = {}) {
  said = said.filter(s => s.key !== key && s.more).slice(-1)
  const one = { key, text, more, next, on: over?.d ?? null }; said.push(one); place()
  if (!stay) setTimeout(() => { if (said.includes(one)) { said = said.filter(s => s !== one); place() } }, more || next ? 14000 : 7000)
}
export const unsay = key => { if (!said.some(s => s.key === key)) return; said = said.filter(s => s.key !== key); place() }
export const failed = error => { if (!(error instanceof api.Refused)) console.error(error); say(stop(error instanceof api.Refused ? error.message : 'That didn’t work.'), { next: error.next ?? null }) }
function place() {
  const box = says, slot = document.querySelector('dialog[open] [data-says]') ?? document.querySelector('#main [data-says]') ?? $('foot')
  if (box.parentElement !== slot) slot.append(box)
  // What was said about something that lies over the rest belongs there, and ends with it.
  const mine = said.filter(s => s.on === (over?.d ?? null))
  children(box, mine.map(s => h('div.message', { key: s.key, role: 'status' }, h('p', s.text, s.next ? h('span.quiet', ' ', s.next) : null), s.more ? h('button', { onclick: () => { unsay(s.key); s.more.press() } }, s.more.text) : null, h('button.plain', { onclick: () => unsay(s.key), 'aria-label': 'Close this message' }, '×'))))
  box.hidden = !mine.length
}
/** Says quietly that the app has ended, where it is said how things stand. */
export const absent = () => api.away() ? h('p.away', { key: 'away', role: 'status' }, 'Canon isn’t answering. If it has ended, type ', h('code', 'canon'), ' in the project’s folder. This window goes on by itself when it is back.') : null

/** Does something, shows on the button that it was felt, and says what went wrong. */
export async function doing(button, f) {
  if (button?.dataset?.busy) return
  if (button?.dataset) { button.dataset.busy = '1'; button.setAttribute('aria-busy', 'true') }
  try { return await f() } catch (error) { failed(error) } finally { if (button?.dataset) { delete button.dataset.busy; button.removeAttribute('aria-busy') } }
}
export const press = f => function (event) { event.stopPropagation(); return doing(this, () => f(event)) }

// ---- what lies over the rest: one thing at a time, and the way back closes it

let over = null
/** Opens something over the window. `kind` is '' for a sheet in the middle, 'half' for the lower half, and 'side' for a list at the left. */
export function lay(what, { kind = '', label, closed, redraw } = {}) {
  if (over) { const o = over; over = null; shut(o) } else { remember(); history.pushState({ over: true }, '', location.href) }
  const d = h('dialog', { class: kind, 'aria-label': label, onclick: e => { if (e.target === d && e.clientX) close() }, oncancel: e => { e.preventDefault(); close() } }, h('div.inside', what))
  document.body.append(d)
  over = { d, closed, redraw }
  d.showModal(); place()
  return d
}
function shut(o) { said = said.filter(s => s.on !== o.d); o.d.close(); o.d.remove(); o.closed?.(); place() }
export function close() { if (over) history.back() }
export const covered = () => over
export const closing = () => new Promise(done => { if (!over) return done(); addEventListener('popstate', () => setTimeout(done), { once: true }); history.back() })

/** Asks something with a few answers. Gives the value of the one that was pressed, or null. */
export function choose(title, text, answers) {
  return new Promise(done => {
    let value = null
    lay([h('h2', title), [text].flat().map(t => t instanceof Node ? t : h('p', t)), h('div.row.end', answers.map(a => h('button', { class: a.main ? 'main' : '', onclick: () => { value = a.value; close() } }, a.text))), h('div', { 'data-says': true })], { label: title, closed: () => setTimeout(() => done(value)) })
  })
}

/** What an amount means, in words: what it usually costs first, and the most beside it in smaller words. */
export function cost(o, { rows = true } = {}) {
  const usual = typeof o.usual === 'number', most = typeof o.dollars === 'number'
  return h('div.cost', { key: 'cost' }, h('p', usual ? [h('b', `${Up(price(o))}.`), most ? h('span.quiet', ` Never more than ${money(o.dollars)}.`) : null] : [h('b', 'Nobody has done this yet.'), most ? h('span.quiet', ` It can cost ${money(o.dollars)} at most.`) : null]),
    typeof o.usual_minutes === 'number' || typeof o.minutes === 'number' ? h('p.quiet', [typeof o.usual_minutes === 'number' ? `It usually takes ${minutes(o.usual_minutes)}` : null, typeof o.minutes === 'number' ? `${typeof o.usual_minutes === 'number' ? ', and' : 'It takes'} ${minutes(o.minutes)} at most` : null, '.']) : null,
    rows ? h('p.quiet.small', 'That is what the AI reports. With a subscription it counts towards that, and isn’t charged.') : null)
}

/** Does something, and if somebody has to agree first, asks them and does it then. */
export async function agree(name, input, { title = 'Before it starts', yes = 'Start' } = {}) {
  const agreed = [...input.agreed ?? []]
  for (let turns = 0; turns < 5; turns++) {
    try { return await api.act(name, { ...input, ...(agreed.length ? { agreed } : {}) }) } catch (error) {
      if (!['cost', 'trust', 'replace'].includes(error.code) || agreed.includes(error.code)) throw error
      const answer = await choose(error.code === 'trust' ? 'This runs a program' : error.code === 'replace' ? 'Something else is there' : title,
        [stop(error.message), error.code === 'cost' ? cost(error) : null, error.command ? [h('p', name === 'open' ? 'An AI wrote it. It can do on this computer whatever you can.' : 'It can do on this computer whatever you can.'), h('pre', { tabindex: 0 }, h('code', error.command))] : null, error.files?.length ? h('ul.plain', error.files.slice(0, 20).map(f => h('li', h('code', f)))) : null, error.next && error.code !== 'cost' ? h('p.quiet', error.next) : null].flat().filter(Boolean),
        [{ text: 'Not now', value: null }, { text: error.code === 'cost' ? withPrice(yes, error) : error.code === 'trust' ? 'Run it' : 'Replace them', value: true, main: true }])
      if (!answer) return null
      agreed.push(error.code)
    }
  }
}

/** Opens an address of this computer in a tab of its own, and leaves the address there in case the browser doesn't. */
export function visit(address, name) {
  const at = api.reach(address), tab = window.open(at, '_blank')
  say(tab ? `${name} is open at ${address}.` : `${name} is ready.`, { key: 'open ' + name, more: { text: 'Go to it', press: () => window.open(at, '_blank') } })
}

// ---- beginning

export async function run() {
  await Promise.all(['log', 'far', 'words', 'work', 'say', 'more', 'stands', 'start', 'dockedview'].map(name => import(`./${name}.js`)))
  const way = await api.begin()
  if (api.problem) return refused()
  addEventListener('scroll', () => { clearTimeout(run.t); run.t = setTimeout(() => over || remember(), 150) }, true)
  addEventListener('resize', () => { clearTimeout(run.r); run.r = setTimeout(() => { const w = wide(); if (w !== run.w) { run.w = w; draw(true) } }, 120) })
  run.w = wide()
  addEventListener('keydown', event => { if (event.key === 'Escape' && !over) now?.view.escape?.() })
  api.onNews(names => {
    if (names.includes('problem')) return refused()
    const wait = $('wait'); if (wait) wait.replaceChildren(...(api.away() ? [absent()] : ['One moment.']))
    clearTimeout(run.n); run.n = setTimeout(async () => { if (over?.redraw) over.redraw(names); await draw(); views.get('work').news?.(names) }, 40)
  })
  setInterval(again, 5000)
  setInterval(() => { if (!document.hidden) document.querySelectorAll('[data-since]').forEach(e => { e.textContent = minutes(Math.max(0, (Date.now() - new Date(e.dataset.since)) / 6e4)) }) }, 15000)
  let first = way || start()
  if (!api.copy && !way) { const p = await api.get('project').catch(() => null); if (p && p.kind && p.kind !== 'described') first = '/start' }
  history.replaceState({}, '', first === '/' && !way ? location.pathname + location.search : addressOf(first))
  await arrive(first, {})
}
