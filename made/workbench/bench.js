// The workbench: what others would make of a page's words, laid over what is really there.
// bench(element, view, { touched, chosen }) fills the element and gives back { update, show }.

const LIGHT = { blue: '#2791ab', red: '#e4574b', grey: '#6d6d72' }
const DARK = { blue: '#38b6d8', red: '#ff5d4a', grey: '#a9adb5' }
const PAGE = 1000 // how wide the page is that every `place` is meant on

const h = (tag, props, ...kids) => {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x)
    else el.setAttribute(k, v === true ? '' : v)
  }
  el.append(...kids.flat(9).filter(k => k != null && k !== false))
  return el
}
const lerp = (a, b, f) => a + (b - a) * f
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const many = (n, all) => n === all ? (n === 1 ? 'The one builder' : `All ${n} builders`) : n === 1 ? 'One builder' : `${n} of the ${all} builders`
const plain = text => String(text ?? '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|`/g, '')

/* ---------- What a thing is like ---------- */

/** How far the builders differ, and how far they don't match what is there. */
function state(t) {
  const n = t?.sheets?.length ?? 0
  if (!n) return { n: 0, loose: 0, red: 0, still: true, clear: false, asks: false }
  const count = new Map()
  for (const s of t.sheets) count.set(s.group, (count.get(s.group) ?? 0) + 1)
  const loose = 1 - Math.max(...count.values()) / n
  const red = t.now ? 1 - (count.get(0) ?? 0) / n : 0
  return { n, count, loose, red, still: !loose, clear: !!t.now && !loose && !red, asks: !!t.now && !loose && red > 0 }
}

/** The different versions: the original first, then those of the builders, the one that most gave before the others. */
function versions(t, lies = () => true) {
  const out = t.now ? [{ now: true, group: 0, text: t.now.text, sheets: [] }] : []
  t.sheets.forEach((s, i) => {
    if (!lies(i)) return
    let v = out.find(v => v.group === s.group)
    if (!v) out.push(v = { now: false, group: s.group, text: s.text, sheets: [] })
    v.text ??= s.text
    v.sheets.push(s)
  })
  for (const v of out) v.sentence = t.groups?.find(g => g.group === v.group)?.sentence
  return out.sort((a, b) => b.now - a.now || b.sheets.length - a.sheets.length)
}

/* ---------- What texts have in common ---------- */

const SMALL = new Set('a an the of to in on at it its is are be and or with for by from as that this than then not no so but one they them their he his him she her you your i we our who which when what where if after before into only also'.split(' '))
const WHO = new Set('visitor somebody someone user person people reader'.split(' '))
const bare = w => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
const stem = w => bare(w).replace(/['’]s$/, '').replace(/(sses|shes|ches|xes)$/, m => m.slice(0, -2)).replace(/([^s])s$/, '$1')

/** Common runs of words once, and between them each way that was given. */
function together(list) {
  const words = list.map(v => (v.text ?? '').split(/\s+/).filter(Boolean))
  const ways = parts => {
    const out = []
    parts.forEach((p, i) => {
      const text = p.join(' '), key = p.map(bare).join(' '), v = list[i]
      let w = out.find(w => w.key === key)
      if (!w) out.push(w = { key, text, now: false, count: 0 })
      w.now ||= v.now; w.count += v.sheets.length
    })
    return out
  }
  const run = parts => {
    if (parts.every(p => !p.length)) return []
    const keys = parts.map(p => p.map(bare))
    let best = null
    for (let i = 0; i < keys[0].length; i++) {
      let at = keys.slice(1).map(k => k.map((_, j) => j))
      for (let len = 1; i + len <= keys[0].length; len++) {
        const w = keys[0][i + len - 1]
        at = at.map((starts, k) => starts.filter(j => keys[k + 1][j + len - 1] === w))
        if (at.some(a => !a.length)) break
        const heavy = keys[0].slice(i, i + len).filter(x => x && !SMALL.has(x)).length
        const score = heavy * 2 + len
        const whole = parts.every(p => p.length === len)
        if ((whole || (heavy && len > 1)) && (!best || score > best.score)) best = { score, len, starts: [i, ...at.map(a => a[0])] }
      }
    }
    if (!best) return [{ ways: ways(parts) }]
    return [...run(parts.map((p, i) => p.slice(0, best.starts[i]))), { all: parts[0].slice(best.starts[0], best.starts[0] + best.len).join(' '), len: best.len }, ...run(parts.map((p, i) => p.slice(best.starts[i] + best.len)))]
  }
  if (list.length < 2 || list.some(v => !v.text)) return [{ ways: ways(words) }]
  const out = run(words), shared = out.reduce((n, s) => n + (s.len ?? 0), 0)
  // A few scattered words that happen to be the same would only make it hard to read.
  return shared * 4 >= Math.min(...words.map(w => w.length)) && out.filter(s => s.ways).length <= 2 ? out : [{ ways: ways(words) }]
}

const sense = step => new Set(step.split(/\s+/).map(stem).filter(w => w && !SMALL.has(w) && !WHO.has(w)))
function sameStep(a, b) {
  const x = sense(a), y = sense(b)
  if (!x.size || !y.size) return a.trim() === b.trim()
  const both = [...x].filter(w => y.has(w)).length
  return both / (x.size + y.size - both) >= .7
}
/** Steps as a path that forks where the versions part. */
function path(list) {
  const nodes = []
  let at = list.map(v => ({ v, steps: (v.text ?? '').split('\n').map(s => s.trim()).filter(Boolean) }))
  for (;;) {
    const heads = []
    for (const p of at) {
      const first = p.steps[0], cut = first?.indexOf(': ') ?? -1
      const fits = s => s == null ? first == null : first != null && (sameStep(s, first) || (cut > 0 && sameStep(s, first.slice(0, cut))))
      let g = heads.find(g => fits(g.step))
      if (!g) heads.push(g = { step: first ?? null, at: [] })
      const half = first != null && g.step !== first && !sameStep(g.step, first)
      g.at.push({ v: p.v, steps: half ? [first[cut + 2].toUpperCase() + first.slice(cut + 3), ...p.steps.slice(1)] : p.steps.slice(1) })
    }
    if (heads.length > 1) return [...nodes, { ways: heads.map(g => ({ who: g.at.map(p => p.v), nodes: g.step == null ? [] : path(g.at.map((p, i) => ({ ...p.v, text: [g.step, ...p.steps].join('\n') }))) })) }]
    if (!heads.length || heads[0].step == null) return nodes
    nodes.push({ step: heads[0].step }); at = heads[0].at
  }
}

/* ---------- Ink ---------- */

const images = new Map()
const image = url => {
  if (!images.has(url)) images.set(url, new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = () => { images.delete(url); no(new Error(url)) }; i.src = url }))
  return images.get(url)
}
/** Prints a picture in one ink. What is light in it lets the paper through, and on a dark table it glows. */
function print(canvas, img, ink, dark) {
  const w = canvas.width = img.naturalWidth || 300, k = canvas.height = img.naturalHeight || 150, c = canvas.getContext('2d')
  const fill = (mode, colour) => { c.globalCompositeOperation = mode; c.fillStyle = colour; c.fillRect(0, 0, w, k) }
  c.drawImage(img, 0, 0, w, k)
  fill('saturation', '#808080')
  if (dark) { fill('difference', '#fff'); fill('multiply', ink) } else fill('screen', ink)
  c.globalCompositeOperation = 'destination-in'
  c.drawImage(img, 0, 0, w, k)
}

/* ---------- The look ---------- */

const CSS = `
:host { all: initial; display: block; }
.bench { --desk: #edebdf; --paper: #fffcf4; --ink: #2b2523; --soft: #625b53; --line: #cfcabb; --blue: #12677d; --red: #b2372c; --grey: #55555a; --press: #dedacb; --sheet: #ffffffb0; --lit: #12677d;
  position: absolute; inset: 0; display: flex; flex-direction: column; overflow: hidden; container: bench / size; background: var(--desk); color: var(--ink); font: 400 16px/1.45 var(--face); overflow-wrap: break-word; -webkit-text-size-adjust: 100%; }
.dark { --desk: #11161a; --paper: #1a2126; --ink: #ece8df; --soft: #b2b2ac; --line: #3a444b; --blue: #6fd0ea; --red: #ff9488; --grey: #c3c6cb; --press: #2b353c; --sheet: #ffffff0c; --lit: #6fd0ea; }
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
h2, h3, h4, p { margin: 0; font-size: 1em; font-weight: 400; }
h2 { font-size: 1.25em; font-weight: 600; line-height: 1.25; }
h3, h4 { font-weight: 600; }
.soft { color: var(--soft); }
button { font: inherit; font-size: .9375em; color: inherit; min-height: 44px; min-width: 44px; padding: 8px 14px; border: 1px solid var(--soft); border-radius: 9px; background: var(--paper); cursor: pointer; touch-action: manipulation; }
button { overflow-wrap: normal; }
button:active { background: var(--press); }
button.full { background: var(--ink); color: var(--paper); border-color: var(--ink); }
button.full:active { opacity: .8; }
:focus-visible { outline: 3px solid var(--lit); outline-offset: 2px; }
.stage { flex: 1; min-height: 0; display: flex; }
.scroll { flex: 1; min-width: 0; overflow: hidden auto; padding: 16px; position: relative; }
.head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; max-width: 1200px; margin: 0 auto; }
.pull { display: flex; flex-wrap: wrap; gap: 8px; }
.pull button { padding: 0; border: 0; background: none; display: grid; place-items: center; }
.pull i { display: grid; place-items: center; width: 32px; height: 36px; border-radius: 3px; border: 1px solid var(--red); background: color-mix(in srgb, var(--red) 16%, var(--paper)); font-style: normal; transform: rotate(var(--turn)); transition: transform .25s; }
.pull.none i { border-color: var(--grey); background: color-mix(in srgb, var(--grey) 16%, var(--paper)); }
.pull [aria-pressed=false] i { background: none; border-style: dashed; transform: translateY(5px) rotate(0); color: var(--soft); }
.says { max-width: 1200px; margin: 8px auto 16px; color: var(--soft); }
.says b { font-weight: 600; } .says .b { color: var(--blue); } .says .r { color: var(--red); } .says .g { color: var(--grey); }
.desk { max-width: 1200px; margin: 0 auto; display: grid; gap: 24px; }
.paper { position: relative; width: 100%; max-width: 720px; margin: 0 auto; background: var(--paper); border-radius: 6px; box-shadow: 0 2px 14px #0002; isolation: isolate; overflow: clip; touch-action: pan-y pinch-zoom; user-select: none; -webkit-user-select: none; cursor: grab; }
.thing { position: absolute; cursor: pointer; border-radius: 6px; outline-offset: 5px; transition: opacity .25s; -webkit-tap-highlight-color: transparent; }
.thing::after { content: ''; position: absolute; left: 50%; top: 50%; width: 100%; height: 100%; min-width: 44px; min-height: 44px; transform: translate(-50%, -50%); }
.thing > * { pointer-events: none; }
.own, .blue, .lay { position: absolute; display: block; transition: opacity .2s; }
.dark .own.pic { background: #f4efe3; box-shadow: 0 0 0 5px #f4efe3; border-radius: 2px; }
.sheets { position: absolute; inset: 0; mix-blend-mode: multiply; }
.sheets.off { transform: translateX(110cqw) !important; opacity: 0; }
.sheets { transition: opacity .35s; } .sheets.glide { transition: transform .45s cubic-bezier(.3,.7,.3,1), opacity .45s; }
.lay { mix-blend-mode: multiply; transform: translate(var(--ax, 0), var(--ay, 0)); }
.dark .sheets, .dark .lay { mix-blend-mode: screen; }
.word { overflow: visible; line-height: 1.2; color: var(--tone); display: flex; align-items: center; }
.sways { animation: sway var(--t, 5s) ease-in-out infinite alternate; }
@keyframes sway { from { transform: translate(calc(var(--ax) * .3), calc(var(--ay) * .3)) } to { transform: translate(var(--ax), var(--ay)) } }
.lit { outline: 2px solid var(--lit); }
.dims .thing:not(.lit) { opacity: .25; }
.dims.words .thing:not(.lit) { opacity: .45; }
.pin { flex: none; display: inline-block; width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--lit); background: var(--lit); }
.pin.no { background: var(--paper); border-color: var(--ink); }
.paper .pin { position: absolute; right: -4px; top: -7px; width: 12px; height: 12px; }
.paper .chip { position: absolute; left: 0; top: 0; pointer-events: auto; white-space: nowrap; }
.chip { display: inline-block; font-size: .8125em; line-height: 1.3; font-weight: 600; padding: 3px 9px; border-radius: 99px; background: var(--ink); color: var(--paper); }
.words { display: grid; gap: 8px; align-content: start; }
.words .thing { position: relative; padding: 12px 14px; background: var(--paper); border-radius: 6px; outline-offset: 1px; }
.words .thing > * { position: relative; }
.words .rest { padding: 9px 14px; font-size: .9375em; }
.words .rest .same { color: inherit; }
.words .name { font-weight: 600; margin-right: 8px; }
.words .foot { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 8px; font-size: .9375em; }
.none { display: inline-flex; align-items: center; gap: 7px; }
.text { margin-top: 6px; } .ask { color: var(--soft); }
.ways { display: grid; justify-items: start; margin: 6px 0 6px 6px; padding-left: 12px; border-left: 2px solid var(--line); }
.way { max-width: 100%; padding: 3px 10px 4px; margin-top: 3px; border-radius: 3px; background: var(--sheet); color: var(--tone); border: 1px solid color-mix(in srgb, var(--tone) 45%, transparent); box-shadow: var(--stack, none); transform: translate(var(--ax, 0), 0); }
.way.sways { animation-name: slip; }
@keyframes slip { from { transform: translateX(calc(var(--ax) * -1)) } to { transform: translateX(var(--ax)) } }
.t-now { --tone: var(--blue); } .t-red { --tone: var(--red); } .t-grey { --tone: var(--grey); } .t-both { --tone: var(--ink); }
.step { display: flex; gap: 10px; padding: 3px 0; } .step::before { content: ''; flex: none; width: 8px; height: 8px; margin-top: .5em; border-radius: 50%; background: currentColor; }
.forks { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr)); gap: 10px 14px; margin: 4px 0 0 3px; padding: 6px 0 2px 14px; border-left: 2px solid var(--line); }
.forks .way { margin: 0; }
.pins { display: grid; gap: 2px; align-content: start; }
.pins h3 { margin: 4px 0; } .pins h3:not(:first-child) { margin-top: 16px; }
.pins button { display: flex; gap: 10px; align-items: baseline; text-align: left; width: 100%; background: none; border: 0; padding: 10px 6px; font-size: .9375em; }
.pins button .pin { width: 12px; height: 12px; background: none; translate: 0 1px; }
.pins button[aria-pressed=true] { background: var(--paper); } .pins button[aria-pressed=true] .pin { background: var(--lit); }
.side { display: none; }
.foot-bar { flex: none; display: flex; flex-wrap: wrap; gap: 0 12px; align-items: center; padding: 4px 16px 8px; border-top: 1px solid var(--line); }
.wave { flex: 1 1 100%; height: 48px; min-width: 100px; touch-action: pan-y; cursor: ew-resize; border-radius: 6px; } .wave.one { cursor: default; }
.wave svg { display: block; width: 100%; height: 100%; overflow: visible; }
.wave path { fill: none; stroke: var(--ink); stroke-width: 2; stroke-linecap: round; } .wave .later { opacity: .28; } .wave circle { fill: var(--ink); }
.foot-bar button { flex: 1; }
.bar { display: flex; gap: 12px; align-items: center; padding: 8px 16px; border-top: 2px solid var(--lit); background: var(--paper); }
.bar p { flex: 1; max-height: 4.4em; overflow: auto; font-size: .9375em; }
.hand { position: absolute; left: 0; right: 0; bottom: 0; max-height: 64%; overflow: hidden auto; overscroll-behavior: contain; background: var(--desk); border-top: 1px solid var(--soft); border-radius: 14px 14px 0 0; box-shadow: 0 -6px 24px #0003; padding: 0 16px 16px; animation: up .28s ease-out; }
@keyframes up { from { transform: translateY(40%); opacity: 0 } }
.hand .top { position: sticky; top: 0; z-index: 5; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; background: var(--desk); padding: 8px 0; } .hand .top h3 { flex: 1 1 6em; font-size: 1.125em; line-height: 1.25; }
.hand .turn { margin: 10px 0; } .hand .acts { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0; }
.cards { display: flex; gap: 12px; overflow-x: auto; scroll-snap-type: x proximity; margin: 8px -16px; padding: 10px 16px 14px; align-items: flex-start; }
.card { flex: 0 0 min(300px, 80%); scroll-snap-align: center; display: grid; gap: 8px; padding: 12px; border-radius: 9px; background: var(--paper); border-top: 5px solid var(--tone); box-shadow: 0 2px 10px #0002; transform: rotate(var(--turn)); }
.card h4 { color: var(--tone); } .card .said { white-space: pre-line; }
.card .pics { display: flex; flex-wrap: wrap; gap: 6px; background: #fffcf4; border-radius: 4px; } .dark .card .pics { background: #f4efe3; padding: 6px; }
.card img { display: block; max-width: 100%; max-height: 170px; object-fit: contain; } .card img:not(:first-child) { max-width: calc(50% - 3px); max-height: 80px; }
.card .sentence { border-top: 1px solid var(--line); padding-top: 8px; font-style: italic; }
textarea { font: inherit; font-size: max(16px, 1em); color: inherit; width: 100%; min-height: 72px; padding: 10px; border: 1px solid var(--soft); border-radius: 9px; background: var(--paper); resize: vertical; display: block; margin: 6px 0 8px; }
.empty { padding: 24px; }
@container bench (min-width: 480px) { .wave { flex: 1 1 0; } .foot-bar button { flex: none; } }
@container bench (max-height: 480px) { .wave { height: 44px; } .foot-bar { padding-block: 2px 4px; } .hand { max-height: 72%; } }
@container bench (min-width: 600px) and (max-height: 480px) { .hand { left: 45%; top: 0; bottom: var(--foot); max-height: none; border-radius: 0; } }
@container bench (min-width: 860px) and (min-height: 481px) {
  .scroll { padding: 24px; } .scroll .pins { display: none; }
  .side { display: block; flex: none; width: 380px; overflow: hidden auto; padding: 24px 16px; border-left: 1px solid var(--line); }
  .hand { left: auto; top: 0; bottom: var(--foot); width: 380px; max-height: none; border-radius: 0; border-top: 0; border-left: 1px solid var(--line); box-shadow: none; animation-name: in; }
  .cards { flex-direction: column; align-items: stretch; overflow: visible; } .card { flex: none; } }
@keyframes in { from { transform: translateX(20px); opacity: 0 } }
@container bench (min-width: 1240px) and (min-height: 481px) { .desk.both { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); align-items: start; } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
`

/* ---------- The bench ---------- */

export function bench(element, view, { touched, chosen } = {}) {
  const night = matchMedia('(prefers-color-scheme: dark)'), less = matchMedia('(prefers-reduced-motion: reduce)')
  const host = h('div'), root = host.attachShadow({ mode: 'open' })
  // Beside `all: initial`, the letters stay those of whoever uses the bench.
  const own = getComputedStyle(element)
  Object.assign(host.style, { width: '100%', height: '100%', minHeight: element.clientHeight ? '0' : '480px', position: 'relative', overflow: 'hidden' })
  const box = h('div', { class: 'bench', style: { '--face': own.fontFamily, 'font-size': own.fontSize } })
  root.append(h('style', null, CSS), box)
  element.replaceChildren(host)

  let rounds = [], pos = 0, open = null, line = null, off = new Set(), piles = new Map(), boost = 1, playing = 0, dragging = false
  let shownRound = -1, seenAs = '', handAs = '', handOf = null, given = '', calm = false
  // The show that nobody asked for, and where a slide that somebody asked for is going.
  let showing = false, started = false, heading = null
  const drafts = new Map(), sent = new Map()
  const last = () => rounds.length - 1
  const at = () => clamp(Math.round(pos), 0, Math.max(0, last()))
  const things = (r = at()) => rounds[r]?.things ?? []
  const thing = (id, r = at()) => things(r).find(t => t.id === id)
  const lies = i => !off.has(i)
  const builders = () => Math.max(0, ...things().map(t => t.sheets.length))
  const bare = () => builders() > 0 && off.size >= builders()
  const looseOf = r => { const l = things(r).map(t => state(t).loose); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0 }
  const weight = t => { const s = state(t); return s.loose * 10 + s.red }
  const loosest = (list = things()) => list.map((t, i) => ({ t, i })).sort((a, b) => weight(b.t) - weight(a.t) || a.i - b.i).map(x => x.t)
  const memo = id => `canon-bench ${view.name} ${id}`

  const title = h('h2'), pull = h('div', { class: 'pull', role: 'group', 'aria-label': 'Sheets that lie on it' }), says = h('p', { class: 'says', 'aria-live': 'polite' })
  const paper = h('div', { class: 'paper' }), words = h('div', { class: 'words' }), desk = h('div', { class: 'desk' }, paper, words)
  const pins = h('div', { class: 'pins' }), side = h('div', { class: 'side pins' })
  const scroll = h('div', { class: 'scroll' }, h('div', { class: 'head' }, title, pull), says, desk)
  desk.append(pins)
  const wave = h('div', { class: 'wave' }), next = h('button', { onclick: () => step() }, 'Show the loosest'), lift = h('button', { onclick: () => liftAll() })
  const foot = h('div', { class: 'foot-bar' }, wave, next, lift)
  const bar = h('div', { class: 'bar', hidden: true, role: 'status' }), hand = h('div', { class: 'hand', hidden: true, role: 'dialog' })
  box.append(h('div', { class: 'stage' }, scroll, side), bar, foot, hand)

  /* ----- Where something is ----- */

  // Where it is laid out, and not where a movement is just showing it.
  const placeIn = el => { let y = 0; for (; el && el !== scroll; el = el.offsetParent) y += el.offsetTop; return y }
  const span = el => { const top = scroll.getBoundingClientRect().top + placeIn(el) - scroll.scrollTop; return { top, bottom: top + el.offsetHeight, height: el.offsetHeight } }
  /** The part of the page that nothing lies over. */
  function free() {
    const s = scroll.getBoundingClientRect()
    // The hand may still be sliding in, so its height counts and not where it is.
    const under = !hand.hidden && hand.offsetWidth > box.clientWidth * .8
    return { top: s.top, end: under ? Math.min(s.bottom, box.getBoundingClientRect().bottom - hand.offsetHeight) : s.bottom }
  }
  const inView = el => { const r = span(el), f = free(); return r.bottom > f.top + 4 && r.top < f.end - 4 }
  const shownThings = () => [...box.querySelectorAll('.thing')].filter(el => !el.hidden)

  /** Before something is made anew: how to give the keyboard back to what had it. */
  function holdFocus() {
    const el = root.activeElement
    const home = el && [pull, words, paper, pins, side, hand, bar].find(c => c.contains(el))
    if (!home) return () => {}
    const key = x => x.dataset.k ?? x.dataset.id ?? x.dataset.line ?? x.getAttribute('aria-label') ?? x.textContent
    const tag = el.tagName, k = key(el)
    return () => {
      if (el.isConnected && !el.closest('[hidden]')) { if (root.activeElement !== el) el.focus({ preventScroll: true }); return }
      [...home.querySelectorAll('button, textarea, [tabindex]')].find(x => x.tagName === tag && key(x) === k)?.focus({ preventScroll: true })
    }
  }

  /* ----- Things that one sees, where they are on the page ----- */

  const pictured = t => t.now?.picture || t.sheets.some(s => s.picture)
  const spot = t => t.kind === 'happens' ? null : t.now?.place ?? t.sheets.find(s => s.picture && s.place)?.place ?? null
  const placed = t => t.kind !== 'happens' && !!(spot(t) || pictured(t))

  function layOut() {
    for (const p of piles.values()) p.el.remove()
    piles = new Map()
    const all = new Map()
    for (let r = last(); r >= 0; r--) for (const t of things(r)) {
      if (!placed(t)) continue
      const had = all.get(t.id)
      if (!had || (!had.place && spot(t))) all.set(t.id, { t, place: spot(t) })
    }
    let bottom = 0
    for (const x of all.values()) if (x.place) bottom = Math.max(bottom, x.place[1] + x.place[3])
    // What has a picture and no place of its own lies below the others.
    for (const x of all.values()) if (!x.place) { x.place = [60, bottom + 60, 880, 300]; bottom += 360 }
    const order = loosest([...all.values()].map(x => thing(x.t.id) ?? x.t))
    for (const t of order) {
      const place = all.get(t.id).place
      const sheets = h('div', { class: 'sheets' }), pin = h('i', { class: 'pin no' }), chip = h('span', { class: 'chip' }, 'Who is right?')
      const el = h('div', { class: 'thing', role: 'button', tabindex: 0, 'data-id': t.id, style: { 'z-index': Math.round(2000 - Math.sqrt(place[2] * place[3])) }, onclick: () => touch(t.id), onkeydown: press }, sheets, pin, chip)
      piles.set(t.id, { id: t.id, place, el, sheets, pin, chip, layers: new Map() })
      paper.append(el)
    }
    paper.hidden = !piles.size
    paper.tall = bottom + 60
    desk.classList.toggle('both', !!piles.size && things().some(t => !placed(t)))
  }

  function press(e) { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.currentTarget.click() } }

  /** One layer of a thing: its picture in ink or in its own colours, or the words where there is no picture. */
  function layer(p, key, make) {
    if (!p.layers.has(key)) { const l = make(); p.layers.set(key, l) }
    return p.layers.get(key)
  }
  const inkOf = kind => (night.matches ? DARK : LIGHT)[kind]
  function pic(p, url, ink, place, group, cls) {
    const el = h('canvas', { class: cls, style: { opacity: 0 } }), l = { el, place, ink, group }
    image(url).then(img => {
      l.ratio = img.naturalWidth / img.naturalHeight || 2
      l.draw = () => print(el, img, inkOf(ink), night.matches)
      l.draw(); fit(p, l)
    }, () => {})
    return l
  }
  /** The builder's version lies upon the original's: as large as fits there, and on the side where the original stands. */
  function fit(p, l) {
    const k = paper.clientWidth / PAGE, [x, , w, t] = p.place, W = w * k, T = t * k
    if (l.word) { Object.assign(l.el.style, { left: 0, top: 0, width: Math.max(W, Math.min(200, paper.clientWidth - x * k - 4)) + 'px', minHeight: T + 'px', fontSize: clamp(Math.sqrt(W * T / (l.word * .62)), 12, 17) + 'px' }); return }
    const ratio = l.ratio ?? (l.place ? l.place[2] / l.place[3] : w / t)
    let a = Math.min(W * 1.15, T * 1.3 * ratio, Math.sqrt(W * T * ratio))
    if (l.original) a = Math.min(W, T * ratio)
    if (l.place && !l.original) a = Math.min(a, l.place[2] * k * 1.8)
    const b = a / ratio, left = l.original ? 0 : a > W * .8 ? (W - a) / 2 : x < 120 ? 0 : x + w > 880 ? W - a : (W - a) / 2
    Object.assign(l.el.style, { left: Math.max(left, 4 - x * k) + 'px', top: (T - b) / 2 + 'px', width: a + 'px', height: b + 'px' })
  }

  function placeAll() {
    const k = paper.clientWidth / PAGE
    paper.style.height = paper.tall * k + 'px'
    for (const p of piles.values()) {
      const [x, y, w, t] = p.place
      Object.assign(p.el.style, { left: x * k + 'px', top: y * k + 'px', width: w * k + 'px', height: t * k + 'px' })
      for (const l of p.layers.values()) fit(p, l)
    }
    tags()
  }

  /** The questions stand below what they are about, and never on each other. */
  function tags() {
    const taken = [], k = paper.clientWidth / PAGE
    for (const p of [...piles.values()].filter(p => !p.chip.hidden && !p.el.hidden).sort((a, b) => a.place[1] - b.place[1])) {
      const w = p.chip.offsetWidth, t = p.chip.offsetHeight, [x, y, W, T] = p.place.map(n => n * k)
      let left = clamp(x + (W - w) / 2, 4, paper.clientWidth - w - 4), top = y + T - t / 2
      for (const o of taken) if (left < o.x + o.w + 4 && left + w + 4 > o.x && top < o.y + o.t + 4 && top + t + 4 > o.y) top = o.y + o.t + 5
      taken.push({ x: left, y: top, w, t })
      p.chip.style.transform = `translate(${left - x}px, ${top - y}px)`
    }
  }

  function paint() {
    const a = Math.floor(clamp(pos, 0, last())), b = Math.min(last(), a + 1), f = clamp(pos, 0, last()) - a, k = paper.clientWidth / PAGE
    const none = bare()
    for (const p of piles.values()) {
      const want = new Map(), t0 = thing(p.id)
      const add = (l, x) => want.set(l, (want.get(l) ?? 0) + x)
      let loose = 0
      for (const [r, w] of f ? [[a, 1 - f], [b, f]] : [[a, 1]]) {
        const t = thing(p.id, r)
        if (!t || !placed(t)) continue
        const s = state(t), quiet = s.clear || (none && t.now), n = Math.max(1, s.n), each = 1 - (night.matches ? .01 : .06) ** (1 / n)
        loose += s.loose * w
        if (t.now?.picture) {
          const url = t.now.picture
          add(layer(p, 'own ' + url, () => {
            const el = h('img', { class: 'own pic', src: url, alt: '', draggable: 'false', style: { opacity: 0 } }), l = { el, original: true, place: t.now.place }
            el.addEventListener('load', () => { l.ratio = el.naturalWidth / el.naturalHeight || l.ratio; fit(p, l) })
            p.el.prepend(el); fit(p, l); return l
          }), quiet ? w : 0)
          add(layer(p, 'blue ' + url, () => { const l = pic(p, url, 'blue', t.now.place, 0, 'blue'); l.original = true; p.el.prepend(l.el); fit(p, l); return l }), quiet ? 0 : w)
        } else if (t.now) {
          add(layer(p, 'now ' + t.now.text, () => { const el = h('div', { class: 'blue word' }, t.now.text), l = { el, word: t.now.text.length }; p.el.prepend(el); fit(p, l); return l }), w)
        }
        const groups = [...new Set(t.sheets.map(s => s.group).filter(g => g || !t.now))]
        t.sheets.forEach((s, i) => {
          const ink = t.now ? 'red' : 'grey'
          // Those who mean the same lie exactly on each other, so that only what differs lies beside. The hand shows what each made.
          // Who made a page without this thing has nothing to lay there.
          const said = rounds[r].how !== 'made' || !t.now?.picture, from = t.now?.picture && s.group === 0 ? t.now : t.sheets.find(x => x.group === s.group && x.picture)
          const url = from?.picture
          const text = url || !said ? null : versions(t).find(v => v.group === s.group).text
          if (!url && !text) return
          const l = layer(p, `${r} ${i}`, () => {
            let l
            if (url) l = pic(p, url, ink, from.place, s.group, 'lay')
            else { const el = h('div', { class: 'lay word' }, text); l = { el, word: text.length, ink, group: s.group } }
            if (from && from === t.now) l.original = true
            const g = groups.indexOf(s.group), turn = g < 0 ? null : g * 2.4 + .5
            l.dx = turn == null ? 0 : Math.cos(turn); l.dy = turn == null ? 0 : Math.sin(turn) * .7
            l.el.style.setProperty('--t', 4.2 + g * .9 + 's')
            p.sheets.append(l.el); fit(p, l); return l
          })
          l.el.style.setProperty('--tone', `var(--${ink})`)
          add(l, lies(i) && !(quiet && !none) ? w * each : 0)
        })
      }
      // As far as the builders differ, and not at all where they agree.
      const reach = loose * clamp(k * 80, 28, 44) * boost
      for (const l of p.layers.values()) {
        const x = want.get(l) ?? 0
        l.el.style.opacity = x
        l.el.style.visibility = x ? '' : 'hidden'
        if (l.dx != null) {
          l.el.style.setProperty('--ax', l.dx * reach + 'px'); l.el.style.setProperty('--ay', l.dy * reach + 'px')
          l.el.classList.toggle('sways', !!x && !!reach && !!(l.dx || l.dy))
        }
      }
      p.loose = loose
      p.sheets.classList.toggle('off', none)
      const s = t0 && state(t0)
      p.el.hidden = !t0
      if (!t0) continue
      p.pin.hidden = !!t0.lines.length; p.chip.hidden = !s.asks || none
      p.el.setAttribute('aria-label', about(t0))
    }
    tags()
  }

  /** What the picture says of a thing, for whoever has it read out. */
  function about(t) {
    const s = state(t)
    return `${t.name}. ${s.clear ? 'As it really is.' : s.asks ? 'All builders agree on something else than what is there. Who is right?' : s.still ? 'All builders agree.' : 'The builders differ.'}${t.lines.length ? '' : ' No line says this.'}`
  }

  /* ----- Things that one can't see, in words ----- */

  const tone = (v, nothing) => nothing ? 't-grey' : v.now ? (v.count ? 't-both' : 't-now') : 't-red'
  const stack = n => n > 1 ? Array.from({ length: Math.min(n, 6) - 1 }, (_, i) => `${(i + 1) * 3}px ${(i + 1) * 3}px 0 -1px var(--paper), ${(i + 1) * 3}px ${(i + 1) * 3}px 0 0 color-mix(in srgb, var(--tone) 55%, transparent)`).join(',') : 'none'
  const readout = (w, t) => t.now && w.now ? (w.count ? 'As it is, and also from builders: ' : 'As it is: ') : 'From builders: '
  function way(w, t, i, kids) {
    const { loose } = state(t), sways = loose > 0 && !w.now
    return h('div', { class: `way ${tone(w, !t.now)}${sways ? ' sways' : ''}`, style: { '--stack': stack(w.now ? w.count + 1 : w.count), 'margin-bottom': `${Math.max(0, Math.min((w.now ? w.count + 1 : w.count), 6) - 1) * 3 + 3}px`, '--ax': (sways ? loose * 12 * (i % 2 ? -1 : 1) : 0) + 'px', '--t': 4 + i * .8 + 's' } }, h('span', { class: 'sr', style: { position: 'absolute', 'clip-path': 'inset(50%)', width: '1px', height: '1px', overflow: 'hidden' } }, readout(w, t)), kids)
  }
  function walk(nodes, t) {
    return nodes.map(n => n.step != null ? h('div', { class: 'step' }, h('span', null, n.step)) : h('div', { class: 'forks' }, n.ways.map((w, i) => {
      const v = { now: w.who.some(v => v.now), count: w.who.reduce((n, v) => n + v.sheets.length, 0) }
      return way(v, t, i, w.nodes.length ? walk(w.nodes, t) : w.who.every(v => v.text == null) ? 'Nothing of the kind' : 'It ends here.')
    })))
  }
  function body(t) {
    const list = bare() ? versions(t, () => false) : versions(t, lies)
    if (!list.length) return h('div', { class: 'text soft' }, 'There is nothing yet.')
    if (t.kind === 'happens') return h('div', { class: 'text' }, walk(path(list), t))
    return h('div', { class: 'text' }, together(list).map(s => s.all ? h('div', null, s.all) : s.ways.length === 1 && (list.length > 1 || bare()) ? h('div', null, s.ways[0].text) : h('div', { class: 'ways' }, s.ways.map((w, i) => way(w, t, i, w.text || (list.some(v => v.text == null) ? 'Nothing of the kind' : 'Nothing more'))))))
  }
  const noLine = () => h('span', { class: 'none' }, h('i', { class: 'pin no' }), 'No line says this.')

  function sayWords() {
    const list = loosest(things().filter(t => !placed(t)))
    const before = wordTops()
    words.replaceChildren(...list.map(t => {
      const s = state(t), rest = s.clear || (s.still && !t.now && s.n > 0)
      return h('div', { class: `thing${rest ? ' rest' : ''}`, role: 'button', tabindex: 0, 'data-id': t.id, 'aria-label': about(t), onclick: () => touch(t.id), onkeydown: press },
        rest && !bare()
          ? [h('span', { class: 'name' }, t.name), h('span', { class: 'same' }, (t.now?.text ?? versions(t)[0].text ?? 'Nothing of the kind').replace(/\n/g, ' '))]
          : [h('h3', null, t.name), h('p', { class: 'ask' }, t.ask), body(t)],
        !t.lines.length || (s.asks && !bare()) ? h('div', { class: 'foot' }, s.asks && !bare() ? h('span', { class: 'chip' }, 'Who is right?') : null, t.lines.length ? null : noLine()) : null)
    }))
    words.hidden = !list.length
    if (!calm) slideWords(before)
  }
  const wordTops = () => new Map([...words.children].map(el => [el.dataset.id, el.getBoundingClientRect().top]))
  /** What was there moves to its new place, so that the eye can follow it. */
  function slideWords(before) {
    if (!less.matches && before.size) for (const el of words.children) {
      const was = before.get(el.dataset.id), dy = was == null ? 0 : was - el.getBoundingClientRect().top
      if (dy) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 260, easing: 'ease-out' })
    }
  }

  /* ----- The lines, each a pin ----- */

  function sayLines() {
    const held = n => things().some(t => t.lines.includes(n))
    const make = () => {
      const unsaid = loosest(things().filter(t => !t.lines.length)), used = view.lines.filter(l => held(l.number)), idle = view.lines.filter(l => !held(l.number))
      const row = l => h('button', { 'data-line': l.number, 'aria-pressed': String(line === l.number), onclick: () => touchLine(l.number) }, h('i', { class: 'pin' }), h('span', null, plain(l.text)))
      return [
        used.length ? [h('h3', null, 'The words that hold these things'), used.map(row)] : null,
        unsaid.length ? [h('h3', null, 'Nobody has written about'), unsaid.map(t => h('button', { onclick: () => touch(t.id, true) }, h('i', { class: 'pin no' }), h('span', null, t.name)))] : null,
        idle.length ? [h('h3', null, used.length ? 'The other lines' : 'The lines of this page'), idle.map(row)] : null,
      ].flat(3).filter(Boolean)
    }
    pins.replaceChildren(...make()); side.replaceChildren(...make())
  }

  function light() {
    const t = open && thing(open), ids = t ? [t.id] : line != null ? things().filter(t => t.lines.includes(line)).map(t => t.id) : []
    for (const el of box.querySelectorAll('.thing')) el.classList.toggle('lit', ids.includes(el.dataset.id))
    for (const el of [paper, words]) el.classList.toggle('dims', !!ids.length)
    const lines = t ? t.lines : line != null ? [line] : []
    for (const el of box.querySelectorAll('[data-line]')) el.setAttribute('aria-pressed', String(lines.includes(+el.dataset.line)))
    bar.hidden = line == null || !!open
    const said = bar.hidden ? '' : plain(view.lines.find(l => l.number === line)?.text), as = JSON.stringify([line, said, !ids.length])
    if (!bar.hidden && bar.dataset.as !== as) { bar.dataset.as = as; bar.replaceChildren(h('i', { class: 'pin' }), h('p', null, said, ids.length ? null : h('b', null, ' None of these things hangs on this line.')), h('button', { onclick: () => letGo() }, 'Let go')) }
    return ids
  }

  /* ----- Touching ----- */

  let focusBack = null
  function touch(id, look) {
    if (moved) return
    stopShow()
    if (!thing(id)) return
    if (open === id) return letGo()
    const byKey = root.activeElement?.matches?.(':focus-visible')
    focusBack = holdFocus()
    line = null; open = id
    refresh(true)
    if (hand.contains(root.activeElement) || byKey) hand.querySelector('.close')?.focus({ preventScroll: true })
    bring(id, look)
    touched?.({ thing: id, lines: [...(thing(id)?.lines ?? [])] })
  }
  function touchLine(n) {
    stopShow()
    if (line === n && !open) return letGo()
    open = null; line = n
    refresh()
    const ids = light()
    if (ids.length) bring(ids[0])
    touched?.({ thing: null, lines: [n] })
  }
  function letGo(silent) {
    const was = open != null || line != null
    open = null; line = null
    refresh()
    if (silent) return
    focusBack?.(); focusBack = null
    if (was) touched?.({ thing: null, lines: [] })
  }
  /** Moves so that the thing is in the part that the hand leaves free. */
  function bring(id) {
    const el = [...box.querySelectorAll('.thing')].find(el => el.dataset.id === id && !el.hidden)
    if (!el) return
    const r = span(el), f = free(), room = f.end - f.top
    const to = r.height > room - 24 ? r.top - f.top - 12 : (r.top + r.bottom) / 2 - (f.top + f.end) / 2
    if (r.top < f.top + 8 || r.bottom > f.end - 8) scroll.scrollBy({ top: to, behavior: less.matches ? 'auto' : 'smooth' })
  }
  const worth = () => loosest(things()).filter(t => { const s = state(t); return s.loose || s.asks })
  function step() {
    stopShow()
    const list = worth(), i = list.findIndex(t => t.id === open)
    if (!list.length) return
    const id = list[(i + 1) % list.length].id
    if (id !== open) touch(id)
  }

  /* ----- The versions, in one's hand ----- */

  /** The card that somebody is looking at: how to put it back where it was once the cards are made anew. */
  function holdCard() {
    const strip = () => hand.querySelector('.cards'), now = strip()
    if (!now) return () => {}
    const at = c => ({ x: c.offsetLeft - strip().offsetLeft - strip().scrollLeft, y: c.offsetTop - hand.scrollTop })
    const all = [...now.children], under = hand.querySelector('.top').offsetHeight
    const seen = all.filter(c => at(c).y + c.offsetHeight > under && at(c).y < hand.clientHeight)
    // In a row it is the one nearest the middle, and in a column the first that can be seen.
    const off = c => Math.abs(at(c).x + c.offsetWidth / 2 - now.clientWidth / 2)
    const card = (seen.length ? seen : all).reduce((a, b) => off(b) < off(a) - 1 ? b : a)
    const was = at(card), { said, group } = card.dataset, moved = hand.scrollTop > 0 && seen.length
    return () => {
      const cards = [...strip().children]
      // By what it says, because the numbers of the groups can change from one round to the next.
      const c = cards.find(c => c.dataset.said === said) ?? cards.find(c => c.dataset.group === group)
      if (!c) return
      strip().scrollLeft += at(c).x - was.x
      if (moved) hand.scrollTop += at(c).y - was.y
    }
  }

  function deal(fresh) {
    const t = open && thing(open)
    hand.hidden = !t
    if (!t) { handAs = ''; handOf = null; scroll.style.paddingBottom = ''; return }
    const now = JSON.stringify([t, at(), at() === last(), builders(), view.lines, sent.get(t.id)])
    if (now === handAs) return
    const typing = root.activeElement?.matches?.('textarea') ? [root.activeElement.selectionStart, root.activeElement.selectionEnd] : null, top = hand.scrollTop, same = handAs && !fresh && handOf === t.id
    const card = same ? holdCard() : null
    handAs = now; handOf = t.id
    const s = state(t), can = chosen && at() === last(), list = versions(t), done = sent.get(t.id)
    const tell = (key, what) => { sent.set(t.id, key); chosen({ thing: t.id, ...what }); const back = holdFocus(); deal(); back() }
    const put = (group, sentence, label) => { const key = 'g' + group; return h('button', { 'data-k': key, onclick: () => tell(key, { group, sentence }) }, done === key ? 'It goes on the page' : label) }
    const zero = list.find(v => v.now)
    const turn = s.clear ? (s.n ? `${many(s.n, s.n)} would make it as it is.` : '') : s.asks
      ? (t.sheets.every(x => x.text == null) ? 'Nobody else has it. Who is right?' : 'All of them agree, and it isn’t what is there. Who is right?')
      : s.still ? (s.n ? 'All of them mean the same.' : 'Nobody has said anything about it.') : t.now ? 'They don’t agree. A sentence would settle it.' : 'They don’t agree, and nothing is there yet to compare with. A sentence would settle it.'
    const cards = list.map((v, i) => {
      const pics = [...(v.now && t.now.picture ? [t.now.picture] : []), ...v.sheets.map(x => x.picture).filter(Boolean)]
      const ownIdea = v.sheets.length && v.sheets.every(x => x.own)
      return h('div', { class: `card ${v.now ? 't-now' : t.now ? 't-red' : 't-grey'}`, 'data-said': `${v.now} ${v.text}`, 'data-group': `${v.now} ${v.group}`, style: { '--turn': [-.8, .7, -.5, .9][i % 4] + 'deg' }, onclick: e => e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: less.matches ? 'auto' : 'smooth' }) },
        h('h4', null, v.now ? 'How it is' : many(v.sheets.length, s.n)),
        pics.length ? h('div', { class: 'pics' }, [...new Set(pics)].map(src => h('img', { src, alt: '' }))) : null,
        h('p', { class: 'said' }, v.text ?? 'Nothing of the kind'),
        v.now && v.sheets.length ? h('p', { class: 'soft' }, `${many(v.sheets.length, s.n)} would make the same.`) : null,
        !v.now && ownIdea ? h('p', { class: 'soft' }, 'Their own choice, and not from the words.') : null,
        v.sentence ? [h('p', { class: 'sentence' }, v.sentence), can && !(v.now && s.clear && t.lines.length) ? put(v.group, v.sentence, 'Put this on the page') : null] : null)
    })
    const field = h('textarea', { 'aria-label': 'A sentence of your own', placeholder: 'How it should be, in one sentence', oninput: e => { drafts.set(t.id, e.target.value); keep(t.id, e.target.value) } })
    field.value = drafts.get(t.id) ?? kept(t.id) ?? ''
    const list2 = worth(), more = list2.some(x => x.id !== t.id)
    hand.setAttribute('aria-label', t.name)
    hand.replaceChildren(...[
      h('div', { class: 'top' }, h('h3', null, t.name), more ? h('button', { 'data-k': 'next', onclick: () => step() }, 'Next') : null, h('button', { class: 'close', 'data-k': 'close', onclick: () => letGo() }, 'Close')),
      h('p', { class: 'soft' }, t.ask),
      turn ? h('p', { class: 'turn' }, turn) : null,
      s.asks && can ? h('div', { class: 'acts' },
        zero.sentence ? h('button', { class: 'full', 'data-k': 'right', onclick: () => tell('right', { group: 0, sentence: zero.sentence }) }, done === 'right' ? 'It goes on the page' : 'The words need to say it') : null,
        h('button', { class: 'full', 'data-k': 'mend', onclick: () => tell('mend', { mend: true }) }, done === 'mend' ? 'It is to be built again' : 'The software needs to be built again')) : null,
      h('div', { class: 'cards', 'data-k': 'cards', tabindex: 0, role: 'group', 'aria-label': 'The versions' }, cards),
      can ? h('form', { onsubmit: e => { e.preventDefault(); const text = field.value.trim(); if (!text) return field.focus(); drafts.delete(t.id); keep(t.id, ''); tell('own', { group: null, sentence: text }) } }, h('h4', null, 'Or say it yourself'), field, h('button', { 'data-k': 'own' }, done === 'own' ? 'It goes on the page' : 'Put my sentence on the page')) : null,
      h('div', { class: 'pins turn' }, t.lines.length
        ? [h('h3', null, t.lines.length > 1 ? 'The lines that hold it' : 'The line that holds it'), t.lines.map(n => h('button', { 'data-line': n, 'aria-pressed': 'true', onclick: () => touchLine(n) }, h('i', { class: 'pin' }), h('span', null, plain(view.lines.find(l => l.number === n)?.text))))]
        : h('p', null, h('span', { class: 'none' }, h('i', { class: 'pin no' }), h('b', null, 'No line says this.')), s.still && s.n ? ' They all did the same with it, but nobody has written it down.' : ''))].filter(Boolean))
    hand.scrollTop = same ? top : 0
    card?.()
    if (typing && same) { const f = hand.querySelector('textarea'); f?.focus({ preventScroll: true }); f?.setSelectionRange(...typing) }
    scroll.style.paddingBottom = hand.offsetWidth > box.clientWidth * .8 ? hand.offsetHeight + 'px' : ''
  }
  // What is half written is still there after the phone was put away.
  function keep(id, text) { try { text ? sessionStorage.setItem(memo(id), text) : sessionStorage.removeItem(memo(id)) } catch {} }
  function kept(id) { try { return sessionStorage.getItem(memo(id)) } catch { return null } }

  /* ----- Pulling sheets off, and shaking them ----- */

  function sheetsRow() {
    const n = builders(), none = !things().some(t => t.now)
    pull.classList.toggle('none', none)
    if (pull.children.length !== n) pull.replaceChildren(...Array.from({ length: n }, (_, i) => h('button', { onclick: () => { stopShow(); off.has(i) ? off.delete(i) : off.add(i); refresh() } }, h('i', { style: { '--turn': [-5, 4, -3, 6][i % 4] + 'deg' } }, String(i + 1)))))
    ;[...pull.children].forEach((b, i) => { b.setAttribute('aria-pressed', String(lies(i))); b.setAttribute('aria-label', `Sheet of builder ${i + 1}`) })
    lift.textContent = bare() ? 'Lay the sheets on' : 'Lift the sheets'
    lift.hidden = !n; foot.hidden = !n
    next.hidden = !worth().length; next.textContent = things().some(t => state(t).loose) ? 'Show the loosest' : 'Show what is red'
  }
  function liftAll() {
    stopShow()
    glide()
    if (bare()) off.clear(); else for (let i = 0; i < builders(); i++) off.add(i)
    refresh()
  }
  function glide() { for (const p of piles.values()) { p.sheets.classList.add('glide'); setTimeout(() => p.sheets.classList.remove('glide'), 500) } }

  let moved = false, grab = null, springs = 0
  const shift = (el, x) => { el.style.transform = x ? `translateX(${x}px)` : '' }
  /** What is held stays put, and what is loose comes along. Far enough, the whole sheet does. */
  const pullBy = d => { const far = Math.max(0, Math.abs(d) - 90) * Math.sign(d); for (const p of piles.values()) { p.x = clamp(d, -90, 90) * Math.min(1, p.loose * 1.2) + far; shift(p.sheets, p.x) } }
  paper.addEventListener('pointerdown', e => { if (e.button || !e.isPrimary) return; grab = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false }; moved = false })
  paper.addEventListener('pointermove', e => {
    if (!grab || e.pointerId !== grab.id || bare()) return
    const d = e.clientX - grab.x
    if (!grab.on) {
      if (Math.abs(d) < 8 || Math.abs(d) < Math.abs(e.clientY - grab.y)) return
      grab.on = moved = true; stopShow(); cancelAnimationFrame(springs)
      try { paper.setPointerCapture(e.pointerId) } catch {}
    }
    pullBy(d)
  })
  const release = e => {
    if (!grab || e.pointerId !== grab.id) return
    const { on, x } = grab, d = e.clientX - x
    grab = null
    if (!on) return
    setTimeout(() => { moved = false }, 0)
    if (e.type === 'pointerup' && Math.abs(d) > Math.max(150, paper.clientWidth * .45)) { for (const p of piles.values()) shift(p.sheets, 0); return liftAll() }
    if (less.matches) { for (const p of piles.values()) shift(p.sheets, 0); return }
    let was = performance.now()
    for (const p of piles.values()) p.v = 0
    const swing = now => {
      const dt = Math.min(.032, (now - was) / 1000); was = now
      let busy = false
      for (const p of piles.values()) {
        if (!p.x && !p.v) continue
        // Loose things swing for a while, and firm ones are back at once.
        p.v += (-180 * p.x - (22 - 17 * Math.min(1, p.loose * 1.5)) * p.v) * dt; p.x += p.v * dt
        if (Math.abs(p.x) < .3 && Math.abs(p.v) < 4) p.x = p.v = 0; else busy = true
        shift(p.sheets, p.x)
      }
      if (busy) springs = requestAnimationFrame(swing)
    }
    springs = requestAnimationFrame(swing)
  }
  paper.addEventListener('pointerup', release); paper.addEventListener('pointercancel', release)

  /* ----- The rounds, as a wave ----- */

  function drawWave() {
    const w = wave.clientWidth, t = wave.clientHeight, one = rounds.length < 2
    wave.classList.toggle('one', one)
    if (!w) return
    const pad = 12, high = t / 2 - 7, x0 = pad, x1 = w - pad, turns = Math.max(3, Math.round(w / 42))
    const amp = f => { const p = f * last(), i = Math.floor(p), j = Math.min(last(), i + 1); return Math.min(1, lerp(looseOf(i), looseOf(j), p - i) / .5) * high }
    const y = f => t / 2 - Math.sin(f * turns * 2 * Math.PI) * amp(f)
    const f0 = one ? 1 : clamp(pos / last(), 0, 1)
    const line = (a, b) => { let d = ''; for (let x = a; x <= b + .1; x += 1.5) d += `${d ? 'L' : 'M'}${x.toFixed(1)} ${y((x - x0) / (x1 - x0)).toFixed(1)}`; return d }
    const mid = lerp(x0, x1, f0)
    wave.innerHTML = `<svg viewBox="0 0 ${w} ${t}" aria-hidden="true"><path class="later" d="${line(mid, x1)}"/><path d="${line(x0, mid)}"/><circle cx="${mid}" cy="${y(f0)}" r="${one ? 5 : 9}"/></svg>`
    const names = { role: one ? 'img' : 'slider', tabindex: one ? null : 0, 'aria-label': one ? 'How loose this page is' : 'Rounds', 'aria-valuemin': one ? null : 1, 'aria-valuemax': one ? null : rounds.length, 'aria-valuenow': one ? null : at() + 1, 'aria-valuetext': one ? null : `Round ${at() + 1} of ${rounds.length}, ${day(at())}` }
    for (const [k, v] of Object.entries(names)) v == null ? wave.removeAttribute(k) : wave.setAttribute(k, v)
  }
  const day = r => { const d = new Date(rounds[r]?.when); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) }
  function goTo(p) {
    pos = clamp(p, 0, Math.max(0, last()))
    if (at() !== shownRound) refresh(); else { paint(); drawWave() }
  }
  let sliding = 0
  function slide(to, ms = 260) {
    cancelAnimationFrame(sliding)
    heading = null
    if (less.matches || ms <= 0) return goTo(to)
    heading = to
    const from = pos, start = performance.now()
    const go = now => { const f = clamp((now - start) / ms, 0, 1); goTo(lerp(from, to, f < .5 ? 2 * f * f : 1 - 2 * (1 - f) ** 2)); if (f < 1) sliding = requestAnimationFrame(go); else heading = null }
    sliding = requestAnimationFrame(go)
  }
  const waveTo = e => { const r = wave.getBoundingClientRect(); goTo((e.clientX - r.left - 12) / (r.width - 24) * last()) }
  wave.addEventListener('pointerdown', e => { if (rounds.length < 2 || e.button) return; stopShow(); dragging = true; try { wave.setPointerCapture(e.pointerId) } catch {}; waveTo(e) })
  wave.addEventListener('pointermove', e => { if (dragging) waveTo(e) })
  const waveEnd = () => { if (dragging) { dragging = false; slide(at(), 180) } }
  wave.addEventListener('pointerup', waveEnd); wave.addEventListener('pointercancel', waveEnd)
  wave.addEventListener('keydown', e => {
    const to = { ArrowLeft: at() - 1, ArrowDown: at() - 1, ArrowRight: at() + 1, ArrowUp: at() + 1, Home: 0, End: last() }[e.key]
    if (to == null || rounds.length < 2) return
    e.preventDefault(); stopShow(); slide(clamp(to, 0, last()))
  })
  box.addEventListener('keydown', e => { if (e.key === 'Escape' && (open || line != null)) { e.stopPropagation(); letGo() } })

  /** For somebody who hasn't touched it yet, once: how it comes to rest. */
  function showOnce() {
    if (less.matches || !rounds.length || !things(last()).length) return
    try { if (localStorage.getItem('canon-bench-seen')) return; localStorage.setItem('canon-bench-seen', '1') } catch { return }
    const mine = ++playing
    const wait = ms => new Promise(r => setTimeout(r, ms))
    const run = (ms, each) => new Promise(done => { const start = performance.now(); const go = now => { if (mine !== playing) return done(); started = true; const f = clamp((now - start) / ms, 0, 1); each(f); f < 1 ? requestAnimationFrame(go) : done() }; requestAnimationFrame(go) })
    const ended = () => { if (mine === playing) stopShow() }
    showing = true
    if (rounds.length > 1) {
      goTo(0)
      Promise.race([Promise.all(pictures(0).concat(pictures(1)).map(u => image(u).catch(() => {}))), wait(4000)]).then(() => wait(1800)).then(async () => {
        for (let r = 0; r < last() && mine === playing; r++) { await run(900, f => goTo(r + f)); if (mine === playing) await wait(300) }
        ended()
      })
    } else run(2600, f => { boost = 1 + 2 * (1 - f) ** 2; paint() }).then(ended)
  }
  /** Ends what moves by itself: the show at today, and a slide where it was going. */
  function stopShow() {
    const shown = showing, to = shown ? last() : heading ?? at()
    playing++; showing = false; heading = null; cancelAnimationFrame(sliding)
    if (boost !== 1) { boost = 1; paint() }
    if (!dragging && pos !== to) goTo(to)
    if (shown) { says.dataset.as = ''; const back = holdFocus(); refresh(); back() }
  }
  /** The program took the show away before anything had moved: nobody has seen it, so it is still to come. */
  function unseen() { if (showing && !started) try { localStorage.removeItem('canon-bench-seen') } catch {} }
  // A finger or a key holds the show still at once. It goes to today only when the press is over,
  // because what lies under the finger must not be made anew before the press has arrived.
  const settle = (ms = 0) => setTimeout(() => { if (showing) stopShow() }, ms)
  box.addEventListener('pointerdown', () => {
    if (!showing) return
    playing++
    const over = e => { removeEventListener('pointerup', over, true); removeEventListener('pointercancel', over, true); settle(e.type === 'pointerup' ? 400 : 0) }
    addEventListener('pointerup', over, true); addEventListener('pointercancel', over, true)
  }, true)
  box.addEventListener('keydown', () => { if (showing) playing++ }, true)
  box.addEventListener('keyup', () => { if (showing) settle(400) }, true)
  box.addEventListener('wheel', () => { if (showing) settle() }, { capture: true, passive: true })
  // Tab can bring the keyboard here from outside, and then the key went down elsewhere.
  box.addEventListener('focusin', e => { if (showing && e.target.matches(':focus-visible')) { playing++; settle(400) } })
  const pictures = r => things(r).flatMap(t => [t.now?.picture, ...t.sheets.map(s => s.picture)]).filter(Boolean)

  /* ----- All of it ----- */

  function caption() {
    const list = things(), n = builders(), made = rounds[at()]?.how === 'made', s = list.map(state)
    const past = at() < last() ? `Round ${at() + 1} of ${rounds.length}. ` : ''
    if (!n) return ['Nobody has looked at this page yet.']
    const has = list.some(t => t.now)
    if (bare()) return [has ? 'This is only what is really there.' : 'Nothing is there yet.']
    if (!has) return [past, h('b', { class: 'g' }, `Each sheet is one of ${n} builders`), ` who got only the words. ${s.some(x => x.loose) ? `Where they agree it is ${night.matches ? 'bright' : 'dark'}, and where they don’t, it sways.` : 'They all understood the same.'}`]
    if (s.every(x => x.clear)) return [past, `${n} builders got only the words, and all of them ${made ? 'made' : 'would make'} what is really there.`]
    const key = [past, h('b', { class: 'b' }, 'Blue'), ' is what is there. ', h('b', { class: 'r' }, 'Red'), ` is what ${n} builders ${made ? 'made' : 'would make'} from only the words. `]
    if (s.every(x => x.still)) return [...key, 'They all agree, so what is red may be wrong in the software and not in the words.']
    return key
  }

  function refresh(fresh) {
    shownRound = at()
    title.textContent = view.name ?? ''
    const c = caption(), as = c.map(x => x.textContent ?? x).join('')
    if (says.dataset.as !== as) { says.replaceChildren(...c.filter(Boolean)); says.dataset.as = as; says.setAttribute('aria-live', showing ? 'off' : 'polite') }
    const now = JSON.stringify([shownRound, [...off]])
    if (now !== seenAs) { seenAs = now; sheetsRow(); sayWords(); sayLines() }
    paint(); drawWave(); deal(fresh); light()
  }

  function take(v) {
    given = JSON.stringify(v ?? null)
    view = { name: v?.name ?? '', lines: v?.lines ?? [], rounds: v?.rounds ?? [] }
    rounds = view.rounds.map(r => ({ ...r, things: (r.things ?? []).map(t => ({ ...t, lines: t.lines ?? [], sheets: t.sheets ?? [] })) }))
    seenAs = ''; shownRound = -1
  }
  function dress() { box.classList.toggle('dark', night.matches); for (const p of piles.values()) for (const l of p.layers.values()) l.draw?.() }

  take(view); pos = Math.max(0, last()); dress(); layOut(); refresh(); placeAll()
  let wide = 0
  const watch = new ResizeObserver(() => { const w = paper.clientWidth; if (w !== wide) { wide = w; placeAll(); paint() } drawWave(); box.style.setProperty('--foot', foot.offsetHeight + 'px'); if (!hand.hidden) scroll.style.paddingBottom = hand.offsetWidth > box.clientWidth * .8 ? hand.offsetHeight + 'px' : '' })
  watch.observe(box); watch.observe(paper); watch.observe(hand)
  const change = () => { if (host.isConnected) { dress(); refresh() } else night.removeEventListener('change', change) }
  night.addEventListener('change', change)
  showOnce()
  // The pictures of the other rounds come afterwards, so that the finger finds them there.
  ;(async () => { for (let r = last(); r >= 0 && host.isConnected; r--) await Promise.all(pictures(r).map(u => image(u).catch(() => {}))) })()

  /** What somebody is looking at: how to put it back where it was once the page is made anew. */
  function holdView() {
    const top = scroll.scrollTop, edge = free().top, tops = wordTops(), focus = holdFocus()
    const what = id => JSON.stringify(thing(id))
    const chosenOne = el => el.dataset.id === open || el.classList.contains('lit')
    // What is open or lit first, and then what stands nearest the upper edge.
    const seen = shownThings().filter(inView).sort((a, b) => chosenOne(b) - chosenOne(a) || Math.abs(span(a).top - edge) - Math.abs(span(b).top - edge))
      .map(el => ({ id: el.dataset.id, y: placeIn(el), held: chosenOne(el), was: what(el.dataset.id) }))
    const openSeen = seen.some(x => x.id === open)
    return () => {
      scroll.scrollTop = top
      const els = shownThings(), find = id => els.find(el => el.dataset.id === id)
      // One that has changed may have moved to another end of the list, and isn't followed unless it is held.
      const anchor = seen.find(x => find(x.id) && (x.held || (top > 0 && x.was === what(x.id))))
      if (anchor) scroll.scrollTop = top + placeIn(find(anchor.id)) - anchor.y
      if (openSeen && open && find(open) && !inView(find(open))) bring(open)
      slideWords(tops)
      focus()
    }
  }

  return {
    update(v) {
      if (JSON.stringify(v ?? null) === given) return
      unseen(); stopShow()
      const before = { last: at() === last(), number: rounds[at()]?.number }, back = holdView()
      take(v)
      const same = rounds.findIndex(r => r.number === before.number)
      pos = before.last || same < 0 ? Math.max(0, last()) : same
      if (open && !thing(open)) open = null
      if (line != null && !view.lines.some(l => l.number === line)) line = null
      calm = true; layOut(); refresh(); placeAll(); calm = false
      back()
    },
    show({ thing: id, line: n } = {}) {
      unseen(); stopShow()
      if (id == null && n == null) return letGo(true)
      if (id != null) {
        // A thing that only an earlier round had is shown in that round.
        if (!thing(id)) { const r = rounds.findLastIndex(r => r.things.some(t => t.id === id)); if (r < 0) return; pos = r }
        line = null; open = id; refresh(true); bring(id)
      } else { open = null; line = +n; refresh(); const ids = light(); if (ids.length) bring(ids[0]) }
    },
  }
}
