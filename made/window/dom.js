// Making and renewing what is on the screen. Text always goes in as text, so nothing in a page or an answer can run.

const SVG = 'http://www.w3.org/2000/svg'
const PROPS = new Set(['value', 'checked', 'disabled', 'hidden', 'selected', 'open', 'indeterminate'])

/** One element: h('button.quiet', { onclick, title }, 'Words', more). `on…` are listeners, and null or false leaves out. */
export function h(what, props, ...inside) {
  if (props instanceof Node || typeof props !== 'object' || props === null || Array.isArray(props)) { inside.unshift(props); props = {} }
  const [, tag, id, classes] = /^([\w-]*)(?:#([\w-]+))?((?:\.[\w-]+)*)$/.exec(what)
  const e = document.createElement(tag || 'div')
  if (id) e.id = id
  if (classes) e.className = classes.slice(1).replaceAll('.', ' ')
  if (tag === 'button') e.type = 'button'
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) { if (value) listen(e, key.slice(2), value) }
    else if (key === 'class') { if (value) e.className = [e.className, value].filter(Boolean).join(' ') }
    else if (key === 'key') e._key = value
    else if (key === 'made') e._made = value
    else if (PROPS.has(key)) { if (value !== undefined && value !== null) e[key] = value; if (key === 'open' && value) e.setAttribute('open', '') }
    else if (value !== null && value !== undefined && value !== false) e.setAttribute(key, value === true ? '' : value)
  }
  put(e, inside)
  return e
}
function put(e, list) { for (const one of list) { if (one === null || one === undefined || one === false || one === '') continue; Array.isArray(one) ? put(e, one) : e.append(one instanceof Node ? one : String(one)) } }

// Each element has one listener for each kind of event, and what it does can be exchanged when the screen is renewed.
function listen(e, kind, f) { e._on ??= {}; if (!(kind in e._on)) e.addEventListener(kind, event => e._on[kind]?.call(e, event)); e._on[kind] = f }

/** Lets everything in it that asked for it know that it is on the screen now. */
export function wake(node) { node._made?.(node); if (node.querySelectorAll) for (const e of node.querySelectorAll('*')) e._made?.(e) }

/** Makes `old` the same as `next`, and leaves alone what is the same already: what has the focus, what was typed, where it was scrolled to. */
export function morph(old, next) {
  if (old === next) return old
  if (old.nodeType !== next.nodeType || old.nodeName !== next.nodeName || (old._key ?? null) !== (next._key ?? null)) { old.replaceWith(next); wake(next); return next }
  if (old.nodeType === 3) { if (old.data !== next.data) old.data = next.data; return old }
  if (old._own) return old
  for (const { name } of [...old.attributes]) if (!next.hasAttribute(name) && !(name === 'open' && old.tagName === 'DETAILS')) old.removeAttribute(name)
  for (const { name, value } of next.attributes) if (old.getAttribute(name) !== value && !(name === 'open' && old.tagName === 'DETAILS')) old.setAttribute(name, value)
  for (const kind of new Set([...Object.keys(old._on ?? {}), ...Object.keys(next._on ?? {})])) { if (next._on?.[kind]) listen(old, kind, next._on[kind]); else old._on[kind] = null }
  if (old.disabled !== undefined) old.disabled = next.disabled
  if (old.tagName === 'INPUT' && ['checkbox', 'radio'].includes(old.type)) old.checked = next.checked
  else if (old.tagName === 'TEXTAREA' || old.tagName === 'INPUT') { if (document.activeElement !== old && !old._typed) old.value = next.value; if (old.tagName === 'TEXTAREA') return old }
  children(old, [...next.childNodes])
  if (old.tagName === 'SELECT') old.value = next.value
  return old
}
export function children(old, list) {
  list = [list].flat(Infinity).filter(n => n !== null && n !== undefined && n !== false && n !== '').map(n => n instanceof Node ? n : document.createTextNode(String(n)))
  const keyed = new Map([...old.childNodes].filter(n => n._key !== undefined).map(n => [n._key, n]))
  let at = old.firstChild
  for (const next of list) {
    const same = next._key !== undefined ? keyed.get(next._key) : null
    if (same) { keyed.delete(next._key); if (same !== at) old.insertBefore(same, at); else at = at.nextSibling; morph(same, next) }
    else if (at && at._key === undefined && next._key === undefined) { const after = at.nextSibling; morph(at, next); at = after }
    else { old.insertBefore(next, at); wake(next) }
  }
  while (at) { const after = at.nextSibling; at.remove(); at = after }
}

export function svg(width, height, inside, more = {}) {
  const e = document.createElementNS(SVG, 'svg')
  e.setAttribute('viewBox', `0 0 ${width} ${height}`); e.setAttribute('aria-hidden', 'true')
  for (const [k, v] of Object.entries(more)) e.setAttribute(k, v)
  for (const [tag, props] of inside) { const p = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(props)) p.setAttribute(k, v); e.append(p) }
  return e
}
/** The sign: a cannon and its ball. */
export const cannon = (size = 28) => svg(24, 24, [
  ['g', {}], ['path', { d: 'M16.2 6.2 5.6 10.4a3 3 0 0 0 2.2 5.6L18.4 11.8z', class: 'gun' }], ['path', { d: 'M15.2 4.4l4.3 9', class: 'gun' }],
  ['circle', { cx: 9, cy: 18, r: 3.6, class: 'gun wheel' }], ['path', { d: 'M2 21.6h3', class: 'gun' }], ['circle', { cx: 22, cy: 5, r: 1.6, class: 'ball' }]].slice(1), { width: size, height: size, class: 'cannon' })

const dot = (cls, more = []) => svg(20, 20, [['circle', { cx: 10, cy: 10, r: 6, class: cls }], ...more], { width: 20, height: 20 })
/** The signs at a line, each with the words for it. */
export const SIGNS = {
  true: ['True', () => dot('is')],
  accepted: ['Accepted as it is', () => dot('is-ring', [['circle', { cx: 10, cy: 10, r: 2.5, class: 'is' }]])],
  not_true: ['Not true', () => svg(20, 20, [['path', { d: 'M5 5l10 10M15 5L5 15', class: 'cross' }]], { width: 20, height: 20 })],
  cannot_tell: ['Nobody could tell', () => dot('ring')],
  conflicting: ['Two answers disagree', () => svg(20, 20, [['circle', { cx: 7.5, cy: 10, r: 5, class: 'ring' }], ['circle', { cx: 12.5, cy: 10, r: 5, class: 'ring' }]], { width: 20, height: 20 })],
  stale: ['Out of date', () => dot('pale', [['path', { d: 'M10 6.5V10l2.6 1.6', class: 'thin' }]])],
  changed: ['Changed since it was tried', () => svg(20, 20, [['path', { d: 'M4.5 14.8l.8-3 7.6-7.6 2.3 2.3-7.6 7.6zM4 17h11', class: 'thin' }]], { width: 20, height: 20 })],
  proposed: ['Proposed', () => dot('waits')],
  agreed: ['Agreed to, and not made yet', () => dot('waits-ring')],
  untried: ['Nobody has tried it', () => svg(20, 20, [], { width: 20, height: 20 })],
}
export const sign = state => SIGNS[state][1]()

/** The curve of the shot: how far something has come, from 0 to 1, with its five stations. */
export const STAGES = ['said', 'proposed', 'made', 'tried', 'live']
export function shot(at) {
  const W = 400, H = 64, x = t => 14 + t * (W - 28), y = t => 54 - 4 * t * (1 - t) * 42, inside = [], many = 32
  for (let i = 0; i <= many; i++) { const t = i / many, station = i % (many / 4) === 0; inside.push(['circle', { cx: x(t).toFixed(1), cy: y(t).toFixed(1), r: station ? 4 : 2, class: t <= at ? 'is' : 'yet' }]) }
  const e = svg(W, H, inside, { class: 'shot' }), g = document.createElementNS(SVG, 'circle')
  g.setAttribute('r', 7.5); g.setAttribute('class', 'waits'); g.setAttribute('style', `transform:translate(${x(at).toFixed(1)}px,${y(at).toFixed(1)}px)`); e.append(g)
  return e
}

const FEW = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
export const Up = s => s ? s[0].toUpperCase() + s.slice(1) : s
export const few = n => FEW[n] ?? String(n)
export const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`
export const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`
export const stop = s => { s = String(s ?? '').trim(); return !s || /[.!?…]["”’)]*$/.test(s) ? s : s + '.' }
export const cut = (s, n = 90) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…'
export const money = n => typeof n !== 'number' ? 'not known' : n && n < 1 ? `${Math.max(1, Math.round(n * 100))} ${Math.round(n * 100) <= 1 ? 'cent' : 'cents'}` : `$${n.toFixed(n % 1 >= .005 && n < 20 ? 2 : 0)}`
/** After a sum in which something isn't known: how many (canon/app/work/money.md). */
export const without = n => n ? `, without ${few(n)} that nobody knows` : ''
/** How many of these pieces of work told no cost. */
export const untold = jobs => jobs.filter(j => typeof j.cost !== 'number').length
/** What it usually costs first, and the most it can cost. */
export const price = o => typeof o?.usual === 'number' ? `about ${money(o.usual)}` : typeof o?.dollars === 'number' ? `at most ${money(o.dollars)}` : ''
export const withPrice = (words, o) => { const p = price(o); return p ? `${words}, ${p}` : words }
export const minutes = n => n < 1 ? 'less than a minute' : n < 90 ? many(Math.round(n), 'minute') : many(Math.round(n / 6) / 10, 'hour')
const day0 = t => new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()
export function dayOf(when) {
  const t = new Date(when); if (!when || isNaN(t)) return 'not recorded'
  const days = Math.round((day0(new Date()) - day0(t)) / 864e5)
  if (days === 0) return 'Today'; if (days === 1) return 'Yesterday'
  return days > 0 && days < 7 ? t.toLocaleDateString('en-GB', { weekday: 'long' }) : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(t.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) })
}
export const clock = when => new Date(when).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
export const moment = when => { const d = dayOf(when); return d === 'not recorded' ? d : `${/day$/.test(d) && d.length < 10 && !/^(Today|Yesterday)$/.test(d) ? 'on ' + d : /^\d/.test(d) ? 'on ' + d : d.toLowerCase()}, ${clock(when)}` }
/** The same after a “from”. */
export const since = when => moment(when).replace(/^on /, '')
export const ago = when => minutes(Math.max(0, (Date.now() - new Date(when)) / 6e4))

/** Something of this browser alone, which may be gone the next time. */
export const kept = {
  get(key, or = null) { try { return JSON.parse(localStorage.getItem('canon ' + key)) ?? or } catch { return or } },
  set(key, value) { try { value === null ? localStorage.removeItem('canon ' + key) : localStorage.setItem('canon ' + key, JSON.stringify(value)) } catch {} },
}
