// The picture: a whole project as circles in circles that one can fly into. It loads nothing else.
//
// What everything rests on:
// - Every page is a circle with a place in one plane. The camera is { x, y, k }: what is in the middle, and points per unit.
//   At the first look k is 1, so the outermost circles are laid out in points, for this very screen.
// - Shapes are drawn on a canvas. Names are buttons that keep their size. Each page's words are one <article>, which is
//   small from afar and is the same one when somebody reads it.
// - While somebody reads, that article lies in a box that the browser itself scrolls.
// - `at` says where somebody is, and a place is that as a text.

const TAU = Math.PI * 2, UP = -Math.PI / 2
const clamp = (v, a, b) => v < a ? a : v > b ? b : v
const mix = (a, b, t) => a + (b - a) * t
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t) }
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
const blended = new Map()
const blend = (a, b, t) => {
  t = Math.round(clamp(t, 0, 1) * 64) / 64
  const key = a + b + t
  if (!blended.has(key)) { const x = hex(a), y = hex(b); blended.set(key, '#' + x.map((v, i) => Math.round(mix(v, y[i], t)).toString(16).padStart(2, '0')).join('')) }
  return blended.get(key)
}

// ---------------------------------------------------------------- colours

// Each part's flat colour, the stronger tone of what lies deeper, and the one for its roads. Neighbours differ in lightness too.
const LIGHT = {
  paper: '#ffffff', sheet: '#fffefc', ink: '#1d1b2b', quiet: '#565264', line: '#d9d5cf', sand: ['#eee4d4', '#dfd0b8', '#6d5a3a'],
  road: '#a59db0', pale: '#eceae6', paleInk: '#5f5c69', yes: '#0f766e', onYes: '#ffffff', red: '#cf2a33', grey: '#5c5a66', link: '#1f4f86',
  parts: [['#a9d0fb', '#7db3f1', '#1f4f86'], ['#f5e294', '#e3c654', '#6b5600'], ['#86c5bd', '#5fb0a7', '#155e58'], ['#fbd4e9', '#f0abd3', '#8a2f68'], ['#b3a7e6', '#9789d9', '#4a3a93'], ['#dbf2b1', '#b7da7c', '#48660f'], ['#c5cfdc', '#a2b0c3', '#3d4c60']],
}
const DARK = {
  paper: '#0e151c', sheet: '#18212a', ink: '#eceff3', quiet: '#b0bac4', line: '#34424e', sand: ['#3b362d', '#50493c', '#d8c9ac'],
  road: '#68707f', pale: '#1d262f', paleInk: '#a3adb7', yes: '#5eead4', onYes: '#0e151c', red: '#ff7078', grey: '#b9b7c4', link: '#a9d0fb',
  parts: [['#264e7a', '#34679f', '#a9d0fb'], ['#5f5118', '#7d6b22', '#f0d877'], ['#17524d', '#227069', '#8fd6cc'], ['#87496f', '#a35a88', '#fbc4e1'], ['#483d80', '#6053a4', '#c6bcf5'], ['#4d632a', '#668238', '#d5f0a3'], ['#414c5b', '#586679', '#cbd6e4']],
}
/** A part's flat colour, stronger tone and road colour. After the seven chosen ones, more are made: each a little further
 *  round the colour wheel, none of them orange or red, and none that another part has already. */
const hsl = (h, s, l) => '#' + [0, 8, 4].map(n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0') }).join('')
function tonesOf(C, i) {
  const list = C.parts
  for (let t = 0; list.length <= i; t++) {
    const hue = 50 + (list.length * 137.508 + t * 7) % 290, night = C === DARK, step = list.length % 4
    const light = night ? [.34, .25, .42, .3][step] : [.82, .72, .89, .77][step], soft = step % 2 ? .45 : .68
    const flat = hsl(hue, night ? soft * .7 : soft, light)
    if (t < 400 && list.some(x => x[0] === flat)) continue
    list.push([flat, hsl(hue, night ? soft * .7 : soft, light + (night ? .08 : -.1)), hsl(hue, .5, night ? .8 : .3)])
  }
  return list[i]
}
const isDark = c => { const m = /^#([0-9a-f]{3})$/i.exec(c); const [r, g, b] = hex(m ? '#' + [...m[1]].map(x => x + x).join('') : /^#[0-9a-f]{6}/i.test(c) ? c : '#ffffff'); return r * .299 + g * .587 + b * .114 < 128 }

// ---------------------------------------------------------------- signs and beads, in a field from -10 to 10

const ROUND = 'M-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0z', CORNERS = 'M0-10L10 0 0 10-10 0z'
const beadState = l => l.stale && l.answer ? 'stale' : l.answer === 'true' ? 'yes' : l.answer === 'not_true' ? 'no' : l.answer === 'cannot_tell' ? 'unclear' : 'untried'
const isOpen = q => q.decided === undefined || q.decided === null
const MEANS = { yes: 'True', no: 'Not true', unclear: 'Nobody could tell', stale: 'Out of date', untried: 'Not tried' }
const beadParts = (state, firm) => ({
  shape: firm ? CORNERS : ROUND,
  half: state === 'stale' ? (firm ? 'M0-10L10 0 0 10z' : 'M0-8a8 8 0 0 1 0 16z') : null,
  mark: { yes: 'M-3.8.2L-1.1 3.1 4-3', no: firm ? 'M-2.3-2.3L2.3 2.3M2.3-2.3L-2.3 2.3' : 'M-3.4-3.4L3.4 3.4M3.4-3.4L-3.4 3.4', unclear: 'M-4 0H4' }[state] ?? null,
})
const NS = 'http://www.w3.org/2000/svg'
const paths = new Map(), path = d => paths.get(d) ?? paths.set(d, new Path2D(d)).get(d)

// ---------------------------------------------------------------- Markdown

const plain = s => s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]*)\]\((?:[^()]|\([^)]*\))*\)/g, '$1').replace(/`([^`]*)`/g, '$1').replace(/(\*\*|__)(.+?)\1/g, '$2').replace(/(^|[^\w*])[*_]([^*_\s][^*_]*)[*_](?!\w)/g, '$1$2').replace(/\\([\\`*_[\]()#|])/g, '$1').trim()
/** The sentence that a page begins with. */
export const sentenceOf = text => {
  const rows = text.split('\n')
  let i = 0, out = ''
  while (i < rows.length && (!rows[i].trim() || /^\s*(#|\||```|---)/.test(rows[i]))) i++
  for (; i < rows.length && rows[i].trim(); i++) { if (out && /^\s*([-*+]|\d+[.)])\s/.test(rows[i])) break; out += ' ' + rows[i].trim() }
  out = plain(out.replace(/^\s*(?:[-*+]|\d+[.)]|>)\s+/, ''))
  return /^.*?[.!?…]["”’)]*(?=\s+["“‘(]?[\p{Lu}\d]|$)/u.exec(out)?.[0] ?? out
}
/** The file that an address on a page means, or null if it lies outside the project. */
const resolve = (from, to) => {
  if (/^[a-z][\w+.-]*:|^\/\//i.test(to)) return null
  let file = to.replace(/[#?].*$/, ''); try { file = decodeURIComponent(file) } catch {}
  if (!file) return from
  const out = file.startsWith('/') ? [] : from.split('/').slice(0, -1)
  for (const bit of file.split('/')) if (bit === '..') out.pop(); else if (bit && bit !== '.') out.push(bit)
  return out.join('/')
}

/** Text with its marks, as nodes. Nothing in it can run. */
function inline(text, link, into) {
  const add = s => { if (s) into.append(s.replace(/\\([\\`*_[\]()#|>-])/g, '$1')) }
  const re = /(`+)([^]*?[^`])\1(?!`)|(!?)\[((?:[^\[\]]|\[[^\]]*\])*)\]\(((?:[^()\s]|\([^)]*\))*)(?:\s+"[^"]*")?\)|\*\*(?=\S)([^]+?\S?)\*\*|(?<![\w*])\*(?=[^\s*])([^*]+?)\*(?!\w)|(?<!\w)_(?=\S)([^_]+?)_(?!\w)|<(https?:\/\/[^\s>]+)>/g
  let last = 0
  for (let m; (m = re.exec(text));) {
    if (text[m.index - 1] === '\\') { re.lastIndex = m.index + 1; continue }
    add(text.slice(last, m.index)); last = re.lastIndex
    let el
    if (m[1]) { el = document.createElement('code'); el.textContent = m[2].trim() }
    else if (m[3]) { el = document.createElement('i'); el.textContent = `[A picture${m[4] ? ': ' + plain(m[4]) : ''}]` }
    else if (m[5] !== undefined) { el = link(m[5]); inline(m[4], () => document.createElement('span'), el) }
    else if (m[9]) { el = link(m[9]); el.textContent = m[9] }
    else { el = document.createElement(m[6] ? 'strong' : 'em'); inline(m[6] ?? m[7] ?? m[8], link, el) }
    into.append(el)
  }
  add(text.slice(last))
  return into
}
/** A page as blocks. Each knows the row that it begins in. */
function markdown(text, link) {
  const out = document.createDocumentFragment(), rows = text.replace(/\r/g, '').split('\n'), lists = []
  const el = (tag, row, s) => { const e = document.createElement(tag); e.dataset.row = row + 1; if (s !== undefined) inline(s, link, e); return e }
  const cells = r => r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'))
  const isItem = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], item = isItem.exec(r)
    let m
    if (!r.trim()) continue
    if (!item && !/^\s/.test(r)) lists.length = 0
    const into = lists.at(-1)?.item ?? out
    if ((m = /^\s*(```+|~~~+)/.exec(r))) {
      const start = i, body = []
      while (++i < rows.length && !rows[i].trim().startsWith(m[1])) body.push(rows[i])
      const pre = el('pre', start); pre.textContent = body.join('\n'); into.append(pre)
    } else if ((m = /^(#{1,6})\s+(.*?)\s*#*$/.exec(r))) out.append(el('h' + m[1].length, i, m[2]))
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(r)) out.append(el('hr', i))
    else if (r.trim().startsWith('|') && /^\s*\|?[\s:|-]+\|?\s*$/.test(rows[i + 1] ?? '') && rows[i + 1].includes('-')) {
      const table = el('table', i), head = el('tr', i), names = cells(r), body = document.createElement('tbody')
      for (const c of names) head.append(inline(c, link, document.createElement('th')))
      const thead = document.createElement('thead'); thead.append(head); table.append(thead, body)
      for (i += 2; i < rows.length && rows[i].trim().startsWith('|'); i++) { const tr = el('tr', i); for (const c of cells(rows[i])) tr.append(inline(c, link, document.createElement('td'))); body.append(tr) }
      i--; into.append(table)
    } else if (/^\s*>/.test(r)) {
      const start = i, body = []
      while (i < rows.length && /^\s*>/.test(rows[i])) body.push(rows[i++].replace(/^\s*> ?/, ''))
      i--
      const quote = el('blockquote', start), inner = markdown(body.join('\n'), link)
      for (const e of inner.querySelectorAll('[data-row]')) e.dataset.row = Number(e.dataset.row) + start
      quote.append(inner); into.append(quote)
    } else if (item) {
      const deep = item[1].replace(/\t/g, '    ').length, kind = /\d/.test(item[2]) ? 'ol' : 'ul'
      while (lists.length && (lists.at(-1).deep > deep || (lists.at(-1).deep === deep && lists.at(-1).kind !== kind))) lists.pop()
      if (!lists.length || lists.at(-1).deep < deep) {
        const list = document.createElement(kind); if (kind === 'ol') list.start = parseInt(item[2])
        ;(lists.at(-1)?.item ?? out).append(list); lists.push({ deep, kind, list })
      }
      let s = item[3]; const start = i
      while (rows[i + 1]?.trim() && /^\s/.test(rows[i + 1]) && !isItem.test(rows[i + 1]) && !/^\s*(```|~~~|\||>)/.test(rows[i + 1])) s += ' ' + rows[++i].trim()
      const li = el('li', start), p = document.createElement('p'); inline(s, link, p); li.append(p)
      lists.at(-1).list.append(li); lists.at(-1).item = li
    } else {
      let s = r.trim(); const start = i
      while (rows[i + 1]?.trim() && !isItem.test(rows[i + 1]) && !/^\s*(#{1,6}\s|```|~~~|\||>)/.test(rows[i + 1])) s += ' ' + rows[++i].trim()
      into.append(el('p', start, s))
    }
  }
  return out
}

// ---------------------------------------------------------------- where the circles lie

/** The angle of each circle around the middle, counted clockwise from the first. It rises if they stand in their order. */
function turns(xs, ys, cx, cy) {
  const at = i => Math.atan2(ys[i] - cy, xs[i] - cx), first = at(0)
  // What has slipped a little behind the first one counts as behind it, and not as a whole turn further on.
  return xs.map((_, i) => { const a = ((at(i) - first) % TAU + TAU) % TAU; return i && a > TAU * .94 && i < xs.length / 2 ? a - TAU : a })
}
/** Turns neighbours that have passed each other back into their order. */
function reorder(xs, ys, cx, cy) {
  const n = xs.length, a = turns(xs, ys, cx, cy), least = .15 * TAU / n, was = [...a]
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 1; i < n; i++) { const o = a[i - 1] + least - a[i]; if (o > 0) { if (i > 1) a[i - 1] -= o / 2; a[i] += i > 1 ? o / 2 : o } }
    const o = a[n - 1] + least - TAU; if (o > 0) a[n - 1] -= o
  }
  for (let i = 1; i < n; i++) if (a[i] !== was[i]) {
    const t = a[i] - was[i], dx = xs[i] - cx, dy = ys[i] - cy
    xs[i] = cx + dx * Math.cos(t) - dy * Math.sin(t); ys[i] = cy + dx * Math.sin(t) + dy * Math.cos(t)
  }
}
const inOrder = (r, n) => { const a = turns(r.xs, r.ys, r.cx, r.cy); return a.every((v, i) => !i || v > a[i - 1]) && a[n - 1] < TAU }

/** The outline of one shape that holds all these circles, with a little room around each: what a band would take that
 *  is stretched around them. */
function around(circles, room) {
  const points = circles.flatMap(c => Array.from({ length: 48 }, (_, i) => [c.x + Math.cos(i / 48 * TAU) * (c.r + room), c.y + Math.sin(i / 48 * TAU) * (c.r + room)])).sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = list => { const out = []; for (const p of list) { while (out.length > 1) { const [a, b] = out.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; out.pop() } out.push(p) } out.pop(); return out }
  return [...half(points), ...half(points.toReversed())]
}

/** Lays circles around a middle one, clockwise in their order, as large as they fit. Gives the scale and the places. */
function pack(radii, core, box, gap, cap, hard) {
  const n = radii.length, area = box.R ? Math.PI * box.R ** 2 : box.w * box.h
  const hw = box.R ?? box.w / 2, hh = box.R ?? box.h / 2, sum = radii.reduce((a, r) => a + r * r, 0), top = Math.max(...radii)
  const smax = cap / top, coreGap = gap + (n > 1 ? 9 : 2)
  const relax = (xs, ys, cx, cy, rounds, ordered) => {
    let s = Math.min(smax, Math.sqrt(.3 * area / Math.PI / sum))
    const home = [cx, cy]
    for (let it = 0; it < rounds; it++) {
      let worst = 0
      for (let i = 0; i < n; i++) {
        let dx = xs[i] - cx, dy = ys[i] - cy, d = Math.hypot(dx, dy) || .01, o = radii[i] * s + core + coreGap - d
        if (o > 0) { worst = Math.max(worst, o); xs[i] += dx / d * o * .75; ys[i] += dy / d * o * .75; cx -= dx / d * o * .25; cy -= dy / d * o * .25 }
        for (let j = i + 1; j < n; j++) {
          dx = xs[j] - xs[i]; dy = ys[j] - ys[i]
          const need = (radii[i] + radii[j]) * s + gap
          if (Math.abs(dx) > need || Math.abs(dy) > need) continue
          d = Math.hypot(dx, dy) || .01; o = need - d
          if (o > 0) { worst = Math.max(worst, o); const f = o * .5 / d; xs[i] -= dx * f; ys[i] -= dy * f; xs[j] += dx * f; ys[j] += dy * f }
        }
      }
      for (let i = 0; i < n; i++) {
        const r = radii[i] * s
        if (box.R) { const d = Math.hypot(xs[i], ys[i]), m = box.R - r; if (d > m) { worst = Math.max(worst, d - m); xs[i] *= m / d; ys[i] *= m / d } }
        else {
          const x = clamp(xs[i], -hw + r, Math.max(-hw + r, hw - r)), y = clamp(ys[i], -hh + r, Math.max(-hh + r, hh - r))
          worst = Math.max(worst, Math.abs(x - xs[i]), Math.abs(y - ys[i])); xs[i] = x; ys[i] = y
        }
      }
      if (ordered) reorder(xs, ys, cx, cy)
      cx = mix(cx, home[0], .04); cy = mix(cy, home[1], .04)
      if (worst < 1.5) s = Math.min(smax, s * 1.012); else if (worst > 4) s *= .992
    }
    // What is left of overlaps goes, by making all a little smaller.
    s = smax
    for (let i = 0; i < n; i++) {
      s = Math.min(s, (Math.hypot(xs[i] - cx, ys[i] - cy) - core - coreGap * .7) / radii[i], (box.R ? box.R - Math.hypot(xs[i], ys[i]) : Math.min(hw - Math.abs(xs[i]), hh - Math.abs(ys[i]))) / radii[i])
      for (let j = i + 1; j < n; j++) s = Math.min(s, (Math.hypot(xs[i] - xs[j], ys[i] - ys[j]) - gap * .7) / (radii[i] + radii[j]))
    }
    return { s: Math.max(s, .02), xs, ys, cx, cy }
  }
  let best = null
  const total = radii.reduce((a, r) => a + r, 0), rounds = n > 40 ? 150 : 260
  // A hard search, for a first look that came out poor, starts in more ways and takes the largest of them.
  const offsets = box.R ? [[0, 0]] : box.h > box.w ? [[0, 0], [.2, 0], [-.2, 0], [.27, .08], [-.27, .08], ...(hard ? [[.1, 0], [-.1, 0], [.2, -.1], [-.2, -.1], [0, .12], [0, -.12]] : [])] : [[0, 0], [0, .15], [0, -.15], ...(hard ? [[.15, 0], [-.15, 0], [.25, .1], [-.25, .1], [.1, -.1]] : [])]
  if (n <= 9) for (const [ox, oy] of offsets) for (const turn of hard ? [0, .25, -.25, .5, -.5, .75, -.75, 1] : [0, .5, -.5, 1]) {
    const xs = [], ys = []
    let a = UP + turn * Math.PI / Math.max(n, 2)
    for (let i = 0; i < n; i++) { if (i) a += (radii[i - 1] + radii[i]) / total * Math.PI; xs.push(Math.cos(a) * hw * .6); ys.push(Math.sin(a) * hh * .6) }
    const r = relax(xs, ys, ox * hw * 2, oy * hh * 2, rounds)
    if (n > 2 && !inOrder(r, n)) continue
    if (!best || r.s > best.s * (hard ? 1.001 : 1.12)) best = r
  }
  if (n > 7) {
    // Too many for one plain ring stand nearer and further out in turn. They still go round once, in their order.
    for (let levels = 2; levels <= (n > 40 ? 6 : 4); levels++) {
      const xs = [], ys = []
      let a = 0
      for (let i = 0; i < n; i++) {
        a += radii[i] / total * Math.PI
        const out = .45 + .5 * (i % levels) / (levels - 1)
        xs.push(Math.cos(UP + a) * hw * out); ys.push(Math.sin(UP + a) * hh * out); a += radii[i] / total * Math.PI
      }
      const r = relax(xs, ys, 0, 0, rounds, true)
      if (inOrder(r, n) && (!best || r.s > best.s * 1.05)) best = r
    }
  }
  // At the very least they stand in one ring, however small that makes them.
  return best ?? relax(radii.map((_, i) => Math.cos(UP + i / n * TAU) * hw * .6), radii.map((_, i) => Math.sin(UP + i / n * TAU) * hh * .6), 0, 0, 0)
}

// ---------------------------------------------------------------- the look

const CSS = `
.canon-picture.canon-picture { position: relative; width: 100%; height: 100%; overflow: hidden; background: var(--paper); color: var(--ink); line-height: 1.5; text-align: left; -webkit-tap-highlight-color: transparent; contain: strict; }
.canon-picture *, .canon-picture *::before { box-sizing: border-box; }
.canon-picture > canvas { position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
.canon-picture .cp-space { position: absolute; inset: 0; overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; outline: none; }
.canon-picture .cp-space.cp-hot { cursor: pointer; }
.canon-picture .cp-name { all: unset; box-sizing: border-box; position: absolute; left: 0; top: 0; width: max-content; z-index: 2; color: var(--ink); cursor: pointer; }
.canon-picture .cp-name span { display: block; width: max-content; margin: 0 auto; white-space: pre; }
.canon-picture .cp-name .n, .canon-picture .cp-name .m { font-weight: 650; }
.canon-picture .cp-name.cp-titled:focus-visible, .canon-picture .cp-name:focus-visible .n { outline: 3px solid var(--ink); outline-offset: 3px; border-radius: 3px; }
.canon-picture .cp-sheet { position: absolute; left: 0; top: 0; transform-origin: 0 0; overflow: hidden; pointer-events: none; background: var(--sheet); border-radius: 6px; }
.canon-picture .cp-reader { position: absolute; inset: 0; overflow: hidden auto; overscroll-behavior: contain; touch-action: pan-y pinch-zoom; outline: none; }
.canon-picture .cp-reader[hidden], .canon-picture .cp-cards[hidden] { display: none; }
.canon-picture .cp-hold { margin: 0 auto; background: var(--sheet); border-radius: 6px; position: relative; }
.canon-picture article { all: revert; display: block; box-sizing: border-box; position: relative; margin: 0; padding: 1.6em 20px 3em 48px; font: inherit; font-size: calc(17px * var(--f)); line-height: 1.6; color: var(--ink); overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; }
.canon-picture article :is(h1,h2,h3,h4,h5,h6) { all: revert; position: relative; font-family: inherit; font-weight: 650; line-height: 1.25; margin: 1.5em 0 .5em; color: inherit; font-size: 1.05em; }
.canon-picture article h1 { font-size: 1.9em; margin: 0 0 .4em; }
.canon-picture article h2 { font-size: 1.3em; }
.canon-picture article h1.cp-blank { color: transparent; }
.canon-picture article p { all: revert; position: relative; margin: .65em 0; }
.canon-picture article :is(ul,ol) { all: revert; margin: .4em 0; padding-left: 1.1em; }
.canon-picture article li { all: revert; position: relative; margin: .35em 0; }
.canon-picture article li > p { margin: 0; }
.canon-picture article li::marker { color: var(--quiet); }
.canon-picture article code, .canon-picture article pre { all: revert; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .88em; }
.canon-picture article pre { position: relative; white-space: pre-wrap; padding: .8em 1em; border: 1px solid var(--line); border-radius: 8px; }
.canon-picture article code { background: color-mix(in srgb, var(--line) 45%, transparent); border-radius: 4px; padding: .1em .25em; }
.canon-picture article blockquote { all: revert; position: relative; margin: .8em 0; padding-left: .9em; border-left: 3px solid var(--line); }
.canon-picture article hr { all: revert; border: 0; border-top: 1px solid var(--line); margin: 1.6em 0; }
.canon-picture article a { all: revert; color: var(--link); text-underline-offset: 3px; }
.canon-picture article table { all: revert; width: 100%; border-collapse: collapse; margin: .8em 0; font: inherit; color: inherit; }
.canon-picture article tr { position: relative; }
.canon-picture article :is(th,td) { all: revert; position: relative; font: inherit; text-align: left; vertical-align: top; padding: .6em .8em .6em 0; border-bottom: 1px solid var(--line); }
.canon-picture article th { font-size: .85em; font-weight: 600; color: var(--quiet); }
.canon-picture.cp-narrow article :is(table,thead,tbody,tr,td) { display: block; }
.canon-picture.cp-narrow article thead th { display: inline; border: 0; padding: 0; }
.canon-picture.cp-narrow article thead th:not(:last-child)::after { content: ', '; }
.canon-picture.cp-narrow article td { border: 0; padding: 0; }
.canon-picture.cp-narrow article tbody tr { border-bottom: 1px solid var(--line); padding: .6em 0; }
.canon-picture.cp-narrow article td:first-child { font-weight: 600; }
.canon-picture .cp-bead { all: unset; position: absolute; width: 44px; height: 44px; cursor: pointer; border-radius: 50%; z-index: 1; }
.canon-picture .cp-bead svg { position: absolute; left: 12px; top: 12px; width: 20px; height: 20px; overflow: visible; }
.canon-picture .cp-bead.big svg { left: 8px; top: 8px; width: 28px; height: 28px; }
.canon-picture .cp-sheet .cp-bead svg { visibility: hidden; }
.canon-picture .cp-bead:active { background: var(--line); }
.canon-picture :is(.cp-bead,.cp-act,.cp-card,article a,.cp-reader):focus-visible { outline: 3px solid var(--ink); outline-offset: -2px; }
.canon-picture .cp-lit { background: color-mix(in srgb, var(--tone) 38%, transparent); border-radius: 6px; box-shadow: 0 0 0 5px color-mix(in srgb, var(--tone) 38%, transparent); }
.canon-picture .cp-dim article > :not(:has(.cp-lit)):not(.cp-lit), .canon-picture .cp-dim article li:not(.cp-lit):not(:has(.cp-lit)), .canon-picture .cp-dim article tr:not(.cp-lit):not(:has(.cp-lit)) { opacity: .45; }
.canon-picture .cp-said { font-size: .9em; line-height: 1.5; margin: .4em 0 .9em; padding: .6em .8em; border-left: 3px solid var(--tone); background: color-mix(in srgb, var(--tone) 14%, transparent); border-radius: 0 6px 6px 0; font-weight: 400; }
.canon-picture .cp-said p { margin: .2em 0; }
.canon-picture .cp-acts { display: flex; flex-wrap: wrap; gap: 8px; margin: .5em 0; }
.canon-picture .cp-act { all: unset; box-sizing: border-box; min-height: 44px; min-width: 44px; padding: 8px 16px; border: 1px solid var(--quiet); border-radius: 9px; font-size: calc(15px * var(--f)); font-weight: 600; line-height: 1.3; cursor: pointer; background: var(--sheet); color: var(--ink); text-align: center; }
.canon-picture .cp-act:active, .canon-picture .cp-card:active { background: var(--line); }
.canon-picture .cp-new { font-size: .8rem; font-weight: 600; letter-spacing: 0; white-space: nowrap; margin-left: .5em; vertical-align: middle; }
.canon-picture .cp-new::before { content: ''; display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: var(--ink); margin-right: 5px; }
.canon-picture .cp-q { position: relative; margin: .8em 0; }
.canon-picture .cp-q > b { position: absolute; left: -36px; top: 0; width: 24px; text-align: center; font-size: 1.15em; font-weight: 800; }
.canon-picture .cp-q p { margin: 0; }
.canon-picture .cp-cards { position: absolute; inset: 0; pointer-events: none; animation: cp-in .18s; }
.canon-picture .cp-card { all: unset; box-sizing: border-box; pointer-events: auto; position: absolute; min-height: 44px; padding: 8px 12px; border: 2px solid var(--edge); border-radius: 9px; background: var(--fill); color: var(--ink); font-size: calc(14px * var(--f)); line-height: 1.35; cursor: pointer; overflow-wrap: anywhere; }
.canon-picture .cp-card b { display: block; font-weight: 650; }
.canon-picture .cp-card.cp-more { --fill: var(--sheet); --edge: var(--quiet); text-align: center; font-weight: 650; }
.canon-picture .cp-cards.cp-flow { position: relative; inset: auto; margin: 0 auto; background: linear-gradient(var(--quiet), var(--quiet)) 25% 0 / 2px 100% no-repeat, linear-gradient(var(--quiet), var(--quiet)) 75% 0 / 2px 100% no-repeat; }
@keyframes cp-in { from { opacity: 0 } }
@media (prefers-reduced-motion: reduce) { .canon-picture .cp-cards { animation: none; } }
@media (pointer: coarse) { .canon-picture article :is(p,li,tr).cp-line { min-height: 44px; margin-bottom: 8px; } }
`

// ================================================================ the picture

export function picture(element, project, { buttons, press, moved, opened } = {}) {
  const make = (tag, cls, into) => { const e = document.createElement(tag); if (cls) e.className = cls; into?.append(e); return e }
  const root = make('div', 'canon-picture')
  if (getComputedStyle(element).position !== 'static') Object.assign(root.style, { position: 'absolute', inset: '0' })
  make('style', '', root).textContent = CSS
  const back = make('canvas', '', root), space = make('div', 'cp-space', root), front = make('canvas', '', root)
  const reader = make('div', 'cp-reader', root), g = back.getContext('2d'), f = front.getContext('2d')
  back.ariaHidden = front.ariaHidden = 'true'
  reader.hidden = true; reader.tabIndex = -1; space.tabIndex = -1
  element.replaceChildren(root)
  const measure = document.createElement('canvas').getContext('2d')
  const less = matchMedia('(prefers-reduced-motion: reduce)'), night = matchMedia('(prefers-color-scheme: dark)')

  let w = 0, h = 0, F = 1, C = LIGHT, W = 0, family = '', big = false
  let nodes = new Map(), top = null, given = project
  let cam = { x: 0, y: 0, k: 1 }, at = { id: null, mode: 'circle' }, flight = null, reading = null
  let told = { place: '', reading: false }, cards = null, standing = null, lit = null, light = false, lightness = 0
  let dirty = true, frame = 0, settle = 0, morph = null, pressed = null, steps = [], gone = false

  // ---------------------------------------------------------------- the size of words

  const widths = new Map()
  const wide = (s, font) => { const key = font + s; let v = widths.get(key); if (v === undefined) { measure.font = font; widths.set(key, v = measure.measureText(s).width) } return v }
  const type = () => { const n = (big ? 17 : 15.5) * F, s = (big ? 14.5 : 13.5) * F; return { name: { size: n, high: n * 1.2, font: `650 ${n}px ${family}` }, about: { size: s, high: s * 1.3, font: `400 ${s}px ${family}` } } }
  let T = null, fits = new Map()
  /** Breaks a name, and a sentence under it, into lines that lie inside a circle, or gives null. */
  function lay(name, about, r) {
    const key = `${name}\n${about}\n${r.toFixed(0)}`
    if (fits.has(key)) return fits.get(key)
    const words = [...name.split(/\s+/).map(s => ({ s, t: T.name })), ...(about ? about.split(/\s+/).map(s => ({ s, t: T.about })) : [])]
    const nameWords = name.split(/\s+/).length, rr = r - 7, tall = Math.max(4, r - (r > 40 ? 11 : 4))
    let found = null
    const gap = about ? 3 : 0
    for (let nameLines = 1; nameLines <= Math.min(nameWords, 5) && !found; nameLines++) for (let lines = about ? 1 : 0; lines < 30; lines++) {
      const H = nameLines * T.name.high + gap + lines * T.about.high
      if (H / 2 > tall) break
      const out = []; let y = -H / 2, i = 0, bad = false
      for (let l = 0; l < nameLines + lines && !bad; l++) {
        const t = l < nameLines ? T.name : T.about, end = l < nameLines ? nameWords : words.length
        if (l === nameLines) { if (i < nameWords) { bad = true; break } y += gap }
        const edge = Math.max(Math.abs(y + t.high * .12), Math.abs(y + t.high * .88)), room = Math.min(l < nameLines ? 1e9 : Math.max(190 * F, r * 1.15), 2 * Math.sqrt(Math.max(0, rr * rr - edge * edge)))
        let s = ''
        while (i < end) { const next = s ? s + ' ' + words[i].s : words[i].s; if (wide(next, t.font) > room) break; s = next; i++ }
        if (!s && i < end) { bad = true; break }
        if (s) out.push({ s, y, t, w: wide(s, t.font), kind: t === T.name ? 'n' : 's' })
        y += t.high
      }
      if (!bad && i === words.length) { found = out; const over = (out.at(-1).y + out.at(-1).t.high + out[0].y) / 2; for (const l of out) l.y -= over; break }
    }
    fits.set(key, found)
    return found
  }
  const least = (name, about) => { let a = 12, b = 400 * F; if (!lay(name, about, b)) return Infinity; while (b - a > 1) { const m = Math.round((a + b) / 2); if (lay(name, about, m)) b = m; else a = m } return b }

  // ---------------------------------------------------------------- the pages, and where they lie

  function build() {
    const old = nodes
    nodes = new Map()
    const pages = given.pages ?? []
    for (const p of pages) nodes.set(p.id, { id: p.id, page: p, title: p.title || p.id, about: sentenceOf(p.text ?? ''), kids: [], parent: null, level: 0, sheet: null, name: old.get(p.id)?.name ?? null, open: old.get(p.id)?.open ?? null, was: old.get(p.id) })
    top = nodes.get(given.first) ?? nodes.values().next().value ?? null
    for (const [id, o] of old) { o.sheet?.box.remove(); if (!nodes.has(id)) o.name?.remove() }
    if (!top) return
    const inside = new Set([top])
    for (const p of pages) {
      const n = nodes.get(p.id); if (n === top) continue
      let up = nodes.get(p.parent)
      for (let q = up, seen = new Set([n]); q && q !== top; q = nodes.get(q.page.parent)) { if (seen.has(q)) { up = null; break } seen.add(q) }
      n.parent = up && up !== n ? up : top; n.parent.kids.push(n)
    }
    // The order is the one in which a page names them. What it doesn't name comes last.
    const rank = new Map()
    for (const n of nodes.values()) if (n.kids.length) {
      const order = [...(n.page.text ?? '').matchAll(/\]\(([^)\s]+)/g)].map(m => resolve(n.id, m[1]))
      for (const c of n.kids) { const i = order.indexOf(c.id); rank.set(c, i < 0 ? 1e6 : i) }
      n.kids = n.kids.map((c, i) => [c, i]).sort((a, b) => rank.get(a[0]) - rank.get(b[0]) || a[1] - b[1]).map(x => x[0])
    }
    const visit = (n, level) => {
      n.level = level; let read = (n.page.text ?? '').length + 1, loose = n.page.light ? n.page.light.loose ?? 0 : null, red = n.page.light?.red ?? null, by = n.page.light?.by ?? 0
      const no = l => l.answer === 'not_true'
      n.own = { no: n.page.lines?.some(no), matters: n.page.lines?.some(l => no(l) && l.matters), ask: n.page.questions?.some(isOpen), fresh: !!n.page.new || n.page.lines?.some(l => l.new) }
      n.all = { ...n.own }
      for (const c of n.kids) {
        inside.add(c); visit(c, level + 1); read += c.read
        for (const key in n.all) n.all[key] ||= c.all[key]
        if (c.loose !== null) { loose = Math.max(loose ?? 0, c.loose); by = Math.max(by, c.by) }
        if (c.red !== null) red = Math.max(red ?? 0, c.red)
      }
      Object.assign(n, { read, loose, red, by })
    }
    visit(top, 0)
    top.kids.forEach((c, i) => { const tint = x => { x.tint = i; x.kids.forEach(tint) }; tint(c) })
    // What is new nearly everywhere isn't marked from afar.
    const fresh = [...nodes.values()].filter(n => n.own.fresh).length
    top.allNew = nodes.size > 4 && fresh > nodes.size * .8
    roads()
  }
  const tones = n => n === top ? C.sand : tonesOf(C, n.tint ?? 0)
  const flat = n => n === top ? C.sand[0] : blend(tones(n)[0], tones(n)[1], [0, 0, .45, .8, 1][Math.min(4, n.level)])
  const coreTone = n => n === top ? C.sand[0] : n.kids.length ? blend(tones(n)[0], tones(n)[1], [0, .45, .8, 1, 1][Math.min(4, n.level)]) : flat(n)
  const within = (n, up) => { for (let p = n; p; p = p.parent) if (p === up) return true; return false }
  /** The pages at the other ends of its roads. What lies inside it, or around it, needs none. */
  const ends = n => {
    const out = [], seen = new Set([n.id])
    const add = (id, into) => { const q = nodes.get(id); if (!q || seen.has(id) || within(q, n) || within(n, q)) return; seen.add(id); out.push({ q, into }) }
    for (const id of n.page.links ?? []) add(id, false)
    for (const q of nodes.values()) if (q.page.links?.includes(n.id)) add(q.id, true)
    return out
  }

  /** Lays out what is inside a page. `box` is in points, and so is what comes back. */
  function arrange(n, box, cap) {
    const kids = n.kids, many = kids.length > 40, most = Math.max(...kids.map(c => c.read)), order = kids.map((_, i) => i).sort((a, b) => kids[a].read - kids[b].read)
    const names = kids.map(c => least(c.title, '')), full = kids.map((c, i) => c.about ? least(c.title, c.about) + 1 : names[i])
    // Nothing with more to read is smaller than something with less.
    const rising = (values, skip) => { const out = []; let m = 0; order.forEach((i, j) => { m = Math.max(m, j === 0 && skip ? names[i] : values[i]); out[i] = m }); return out }
    const low = rising(names), high = rising(full, !box.R && kids.length > 2)
    const room = box.R ?? Math.min(box.w, box.h) / 2
    const ownName = least(n.title, ''), ownFull = n.about ? least(n.title, n.about) : ownName
    const small = Math.max(ownName + 2, many ? room * .14 : Math.min(room * .22, 70 * F)), cores = ownFull < room * (box.R ? .34 : .45) ? [ownFull + 3, small] : [small]
    const area = box.R ? Math.PI * box.R ** 2 : box.w * box.h, ratio = kids.map(c => Math.max(.02, (c.read + 150) / (most + 150)))
    /** The fullest of the ways in which each circle is at least as large as its words need. */
    const seek = (floors, core, hard) => {
      let best = null
      for (const p of many ? [.25] : [.42, .3, .2, .1, 0]) {
        const dense = Math.sqrt((hard ? .8 : .74) * area / Math.PI / ratio.reduce((s, v) => s + v ** (2 * p), 0))
        for (let i = 0, M = Math.min(cap, dense); i < (many ? 3 : 5); i++, M *= hard ? .94 : .88) {
          if (!p && i) break
          const r = ratio.map((v, j) => Math.max(floors[j], p && M * v ** p)), top = Math.max(...r)
          if (r.reduce((s, v) => s + v * v, 0) * Math.PI > area * .86) continue
          const o = pack(r, core, box, many || !p ? 5 : Math.min(box.R ? 10 : 12, 4 + room / 40), Math.max(cap, top), hard)
          if (r.some((v, j) => v * o.s < floors[j] - .5)) continue
          o.r = r.map(v => v * o.s); o.core = core; o.full = o.r.reduce((s, v) => s + v * v, 0) * (1 + p * .6) * (floors === high ? 1 : 1 + 5 * o.r.filter((v, j) => v >= full[j] - .5).length)
          if (!best || o.full > best.full * (hard ? 1.001 : 1.12)) best = o
          if (o.s > .99 && !hard) break
        }
      }
      return best
    }
    const search = hard => {
      for (const c of cores) { const o = seek(high, c, hard); if (o) return { ...o, all: true } }
      for (const c of cores.toReversed()) { const o = seek(low, c, hard); if (o) return o }
      return null
    }
    let best = search(false)
    // The first look is full: all but the smallest have their sentence where there is room, and there is more colour
    // than paper. Where the quick search didn't get there, a longer one looks again.
    const covers = o => Math.PI * (o.core ** 2 + o.r.reduce((s, v) => s + v * v, 0)) / (w * h)
    if (!box.R && !many && kids.length > 1 && !(best?.all && covers(best) >= .54)) {
      const again = search(true)
      if (again && (!best || (again.all && !best.all) || (!!again.all === !!best.all && covers(again) > covers(best)))) best = again
    }
    let named
    if (!best) {
      // Too crowded for that: a name may be wider than its circle here, and shows itself when none lies on another.
      const r = low.map(v => v ** .5); best = pack(r, small, box, 5, cap); best.r = r.map(v => v * best.s); best.core = small
      const free = t => {
        const boxes = [...kids.map((c, i) => [c.title, best.r[i] * t, (best.xs[i] - best.cx) * t, (best.ys[i] - best.cy) * t]), [n.title, small * t, 0, 0]].map(([s, r, x, y]) => { const l = lay(s, '', Math.floor(r)) ?? stack(s, r), wd = Math.max(...l.map(b => b.w)) / 2 + 3; return [x - wd, y + l[0].y, x + wd, y + l.at(-1).y + T.name.high] })
        return boxes.every((a, i) => boxes.every((b, j) => j <= i || a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3]))
      }
      for (named = .7; named < 6 && !free(named);) named *= 1.05
    }
    return { ...best, named: named ?? Math.max(...best.r.map((v, i) => names[i] / v)), told: Math.max(...best.r.map((v, i) => full[i] / v)) }
  }
  /** How large a page's circle is when somebody is at it, with room for the names at the ends of its roads. */
  function fitting(n) {
    if (!ends(n).length) return Math.min(w, h) / 2 - 12
    return Math.max(Math.min(h / 2 - 12, w / 2 - 172 * Math.min(F, 1.3)), Math.min(w / 2 - 8, h / 2 - 68))
  }
  function layout() {
    if (!top || !w || !h) return
    for (const n of nodes.values()) if (n.x !== undefined) n.old = { x: n.x, y: n.y, r: n.r, rc: n.rc }
    // A page that was there before moves from where it was, and one that is new grows out of its place.
    top.x = top.y = 0; top.r = Math.hypot(w, h) / 2; top.view = Math.min(w, h) / 2; top.names = 0
    const place = (n, k) => {
      if (!n.kids.length) { n.rc = n.r; n.cx = n.x; n.cy = n.y; n.view = fitting(n); n.names = Infinity; return }
      const whole = n === top
      let R = n.r
      if (!whole) { n.first = n.r * k; R = Math.max(60, fitting(n)) }
      const least = Math.min(...n.kids.map(c => c.kids.length ? fitting(c) : Infinity), Math.min(w, h) * .47)
      const got = arrange(n, whole ? { w: w - 24, h: h - 32 } : { R: R - 9 }, Math.max(30, least / 1.32))
      const u = whole ? 1 : n.r / R
      // From where on its inside is open: closer than it was seen from outside, and with room for each name.
      if (!whole) { n.names = Math.max(n.first * 1.13, R * got.named); n.wide = n.names * 1.12; n.view = Math.max(R, n.wide) }
      else { n.names = 0; n.wide = 0; n.view = R }
      n.told = whole ? 0 : R * got.told
      if (whole) { got.cy -= 6; got.ys = got.ys.map(y => y - 6) }
      n.cx = n.x + got.cx * u; n.cy = n.y + got.cy * u; n.rc = got.core * u
      n.kids.forEach((c, i) => { c.x = n.x + got.xs[i] * u; c.y = n.y + got.ys[i] * u; c.r = got.r[i] * u })
      const inner = whole ? 1 : n.view / n.r
      for (const c of n.kids) place(c, inner)
      // Its sheets show themselves together, a step closer.
      const leaves = [n.rc, ...n.kids.filter(c => !c.kids.length).map(c => c.r)], largest = Math.max(...leaves) / n.r
      const from = n.view * (whole ? 1.5 : 1.12)
      n.sheets = Math.max(from, Math.min(Math.max(from, (n.told ?? 0) * 1.08), readR() * .5 / largest))
    }
    place(top, 1)
    reshape()
    if (!top.kids.length) { top.rc = top.r; top.sheets = 0; top.cx = top.cy = 0 }
    lanes()
  }
  const reshape = () => { if (top) top.shape = top.kids.length ? around([...top.kids, { x: top.cx, y: top.cy, r: top.rc }], 9) : null }
  const readR = () => W / 1.05
  const closed = n => !n.kids.length || opening(n) < .5
  const opening = n => n === top ? 1 : n.kids.length ? smooth(n.r * cam.k, n.names, n.wide) : 0
  const sheeting = n => { const p = n.kids.length || n === top ? n : n.parent; return n === top && !top.kids.length ? 1 : smooth(p.r * cam.k, p.sheets, p.sheets * 1.2) }
  const scaleOf = n => 1.05 * n.rc * cam.k / W

  // ---------------------------------------------------------------- roads

  function roads() {
    for (const n of nodes.values()) n.roads = []
    const line = n => { const out = []; for (let p = n; p; p = p.parent) out.unshift(p); return out }
    const all = new Map()
    for (const a of nodes.values()) for (const id of a.page.links ?? []) {
      const b = nodes.get(id); if (!b || a === b) continue
      const x = line(a), y = line(b); let i = 0
      while (x[i] && x[i] === y[i]) i++
      if (!x[i] || !y[i]) continue   // one lies inside the other, and needs no road
      const up = x[i - 1], [p, q] = up.kids.indexOf(x[i]) < up.kids.indexOf(y[i]) ? [x[i], y[i]] : [y[i], x[i]], key = p.id + '\n' + q.id
      let road = all.get(key)
      if (!road) { all.set(key, road = { a: p, b: q, pairs: [], up }); up.roads.push(road) }
      road.pairs.push([a, b])
    }
  }
  /** Roads go around the words in the middle, side by side, and those that don't meet share a lane. */
  function lanes() {
    for (const n of nodes.values()) if (n.roads?.length) {
      const turn = c => Math.atan2(c.y - n.cy, c.x - n.cx), ends = new Map()
      for (const road of n.roads) {
        let a = turn(road.a), b = turn(road.b), d = ((b - a) % TAU + TAU) % TAU
        if (d > Math.PI) { [a, d] = [b, TAU - d]; road.turned = true } else road.turned = false
        Object.assign(road, { from: a, sweep: d, wide: Math.min(6, 1 + 1.1 * Math.sqrt(road.pairs.length)) })
        for (const c of [road.a, road.b]) ends.set(c, [...ends.get(c) ?? [], road])
      }
      const used = []
      for (const road of [...n.roads].sort((a, b) => a.sweep - b.sweep)) {
        const meets = o => { const d = ((road.from - o.from) % TAU + TAU) % TAU; return d <= o.sweep + .12 || TAU - d <= road.sweep + .12 }
        let i = 0; while (used[i]?.some(meets)) i++
        ;(used[i] ??= []).push(road); road.lane = i
      }
      n.lanes = used.length
      for (const [c, list] of ends) {
        const goes = r => { const first = r.turned ? r.b : r.a; return first === c ? 1 : -1 }
        list.sort((a, b) => goes(a) - goes(b) || (goes(a) > 0 ? b.sweep - a.sweep : a.sweep - b.sweep))
        list.forEach((r, i) => { (r.off ??= new Map()).set(c, i - (list.length - 1) / 2) })
      }
    }
  }
  /** Adds the way of a road to a path. */
  function trace(road, to) {
    const n = road.up, k = cam.k, [cx, cy] = screen(n.cx, n.cy), rc = n.rc * k
    const first = road.turned ? road.b : road.a, last = road.turned ? road.a : road.b
    let near = Infinity; for (const c of n.kids) near = Math.min(near, Math.hypot(c.x - n.cx, c.y - n.cy) - c.r)
    const band = Math.max(8, near * k - rc), space = Math.min(6, (band - 5) / (n.lanes + 1)), rho = rc + (band - space * (n.lanes - 1)) / 2 + space * (n.lanes - 1 - road.lane)
    const pitch = Math.min(6, 2.5 + road.wide)
    const leg = (c, off) => { const a = Math.atan2(c.y - n.cy, c.x - n.cx), d = off * pitch, out = Math.hypot(c.x - n.cx, c.y - n.cy) * k; return { a: a + Math.asin(clamp(d / rho, -.9, .9)), x: cx + Math.cos(a) * out - Math.sin(a) * d, y: cy + Math.sin(a) * out + Math.cos(a) * d } }
    const p = leg(first, road.off.get(first)), q = leg(last, road.off.get(last))
    let sweep = q.a - p.a; while (sweep < 0) sweep += TAU
    to.moveTo(p.x, p.y)
    const bend = Math.min(9, rho * Math.min(sweep, TAU - .01) / 2.2) / rho, on = a => [cx + Math.cos(a) * rho, cy + Math.sin(a) * rho]
    if (sweep > .03 && sweep < TAU - .1) {
      const lead = (e, a) => { const d = Math.hypot(e.x - a[0], e.y - a[1]) || 1, m = Math.min(9, d); return [a[0] + (e.x - a[0]) * m / d, a[1] + (e.y - a[1]) * m / d] }
      const A = on(p.a), B = on(q.a), a1 = lead(p, A), b1 = lead(q, B), b0 = on(q.a - bend)
      to.lineTo(...a1); to.quadraticCurveTo(...A, ...on(p.a + bend)); if (sweep > 2 * bend) to.arc(cx, cy, rho, p.a + bend, q.a - bend); else to.lineTo(...b0)
      to.quadraticCurveTo(...B, ...b1)
    }
    to.lineTo(q.x, q.y)
  }
  const stroke = (way, colour, width, alpha) => { g.globalAlpha = alpha; g.strokeStyle = colour; g.lineWidth = width; g.lineCap = 'butt'; g.stroke(way); g.globalAlpha = 1 }

  // ---------------------------------------------------------------- the sheets

  const link = n => to => {
    const a = document.createElement('a'), id = resolve(n.id, to), q = id !== null && nodes.get(id)
    if (q) { a.href = '#' + id; const head = /#(.+)$/.exec(to)?.[1]; a.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); follow(q, head) }); return a }
    if (/^(https?:|mailto:)/i.test(to)) { a.href = to; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a }
    return document.createElement('span')
  }
  const slug = s => s.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-')
  function follow(q, head) {
    let row
    if (head) { let name = head; try { name = decodeURIComponent(head) } catch {} row = (q.page.text ?? '').split('\n').findIndex(r => /^#+\s/.test(r) && slug(plain(r.replace(/^#+\s+/, ''))) === name) + 1 }
    if (row > 1) go(null, { id: q.id, mode: 'words', row, off: 24 }); else if (q === at.node && reading) reader.scrollTo({ top: 0, behavior: less.matches ? 'auto' : 'smooth' }); else visit(q)
  }
  const act = (word, n, number, into) => { const b = make('button', 'cp-act', into); b.type = 'button'; b.textContent = word; b.addEventListener('click', e => { e.stopPropagation(); press?.(word, n.id, number) }) }
  const para = (into, s, cls) => { const p = make('p', cls, into); p.textContent = s; return p }
  const stop = s => /[.!?…]["”’)]*$/.test(s) ? s : s + '.'

  /** The page's words. The same element from the smallest sheet to the one that is read. */
  function sheet(n) {
    if (n.sheet) return n.sheet
    const box = make('div', 'cp-sheet'), article = make('article', '', box)
    box.inert = true; box.style.width = W + 'px'; box.style.setProperty('--tone', tones(n)[1])
    article.style.minHeight = 1.35 * W + 'px'; article.dataset.page = n.id
    article.append(markdown(n.page.text ?? '', link(n)))
    let title = article.querySelector('h1')
    if (!title || title !== article.firstElementChild) { title = document.createElement('h1'); title.textContent = n.title; article.prepend(title) }
    if (n.page.new) { const s = make('span', 'cp-new', title); s.textContent = 'New' }
    let after = title
    const put = e => { after.after(e); after = e }
    const words = buttons?.(n.id) ?? []
    if (words.length) { const acts = make('div', 'cp-acts'); for (const word of words) act(word, n, undefined, acts); put(acts) }
    const open = (n.page.questions ?? []).filter(isOpen), done = (n.page.questions ?? []).filter(q => !open.includes(q))
    for (const q of open) { const d = make('div', 'cp-q'); make('b', '', d).textContent = '?'; para(d, 'The page leaves this open: ' + q.text); put(d) }
    if (done.length) {
      make('h2', '', article).textContent = 'What a builder had to decide'
      for (const q of done) { const d = make('div', 'cp-q', article); para(d, q.text); para(d, stop('It chose: ' + q.decided)) }
    }
    const s = n.sheet = { box, article, title, beads: [], high: 0, rows: [] }
    s.rows = [...article.querySelectorAll('[data-row]')].map(e => ({ row: Number(e.dataset.row), e }))
    const per = new Map()
    for (const l of n.page.lines ?? []) {
      let e = null
      for (const r of s.rows) { if (r.row > l.row) break; if (!['UL', 'OL', 'TABLE'].includes(r.e.tagName)) e = r.e }
      e ??= title
      const cell = e.tagName === 'TR' ? e.firstElementChild ?? e : e, many = per.get(cell) ?? 0; per.set(cell, many + 1)
      e.classList.add('cp-line')
      const b = make('button', 'cp-bead' + (l.matters ? ' big' : '')), state = beadState(l), parts = beadParts(state, l.firm)
      b.type = 'button'; b.dataset.line = l.number; b.setAttribute('aria-expanded', 'false')
      b.setAttribute('aria-label', `${MEANS[state]}${l.firm ? ', firm' : ''}${l.matters ? ', matters most' : ''}${l.new ? ', new' : ''}: ${plain(l.text ?? '')}`)
      const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '-10 -10 20 20'); svg.setAttribute('aria-hidden', 'true')
      const draw = (d, fill, stroke, width) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', fill); p.setAttribute('stroke', stroke); p.setAttribute('stroke-width', width); p.setAttribute('stroke-linecap', 'round'); svg.append(p) }
      beadPaint(state, parts, draw); b.append(svg)
      cell.append(b)
      if (l.new) { const t = make('span', 'cp-new'); t.textContent = 'New'; (cell.querySelector(':scope > p') ?? cell).append(t) }
      const entry = { l, b, e, cell, said: null, many, y: 0, x: 0, state }
      s.beads.push(entry)
      b.addEventListener('click', ev => { ev.stopPropagation(); toggle(n, entry) })
      if (state === 'no' || state === 'unclear') para(entry.why = make('div', 'cp-said'), `${MEANS[state]}. ${l.saw ? stop(l.saw) : 'Nobody wrote down what was seen.'}`)
      if (entry.why) under(entry, entry.why)
    }
    space.append(box); gauge(n)
    return s
  }
  const beadPaint = (state, parts, draw) => {
    draw(parts.shape, state === 'yes' ? C.yes : C.sheet, state === 'yes' ? C.yes : C.ink, state === 'no' ? 2.2 : 1.7)
    if (parts.half) draw(parts.half, C.ink, 'none', 0)
    if (parts.mark) draw(parts.mark, 'none', state === 'yes' ? C.onYes : C.ink, state === 'no' && parts.shape === ROUND ? 2.8 : 2.3)
  }
  const under = (entry, e) => { const host = entry.e.tagName === 'TR' ? entry.e.lastElementChild ?? entry.e : entry.e; if (host.tagName === 'LI') { const p = host.querySelector(':scope > p'); p ? p.after(e) : host.append(e) } else if (/^(P|H\d|PRE)$/.test(host.tagName)) host.after(e); else host.append(e) }
  /** Puts the beads at the left edge of the sheet, and notes where each line is. */
  function gauge(n) {
    const s = n.sheet, off = e => { let x = 0, y = 0; for (let p = e; p && p !== s.article; p = p.offsetParent) { x += p.offsetLeft + (p === e ? 0 : p.clientLeft); y += p.offsetTop + (p === e ? 0 : p.clientTop) } return [x, y] }
    if (reading?.n !== n) s.box.style.display = ''
    // First everything is read and then everything is written, so that the browser works it out only once.
    const looks = new Map(), look = e => { const key = e.tagName + e.className; let v = looks.get(key); if (!v) { const s = getComputedStyle(e); looks.set(key, v = [parseFloat(s.lineHeight) || 24, parseFloat(s.paddingTop) || 0]) } return v }
    const at = s.beads.map(b => { const [x, y] = off(b.cell); return [x + b.cell.clientLeft, y + b.cell.clientTop, y + look(b.cell)[1] + look(b.e.querySelector(':scope > p') ?? b.cell)[0] / 2 + b.many * 22] })
    const t = off(s.title); s.titleAt = [t[0], t[1] + s.title.offsetHeight / 2]; s.titleSize = parseFloat(getComputedStyle(s.title).fontSize)
    s.titleBox = { x: t[0], y: t[1], w: Math.min(s.title.offsetWidth, wide(s.title.textContent, `650 ${s.titleSize}px ${family}`)), h: s.title.offsetHeight }
    s.high = Math.max(1.35 * W, s.article.offsetHeight); for (const r of s.rows) r.y = off(r.e)[1]
    s.beads.forEach((b, i) => { const [x, y, mid] = at[i]; b.x = 24; b.y = mid; b.b.style.left = 2 - x + 'px'; b.b.style.top = mid - 22 - y + 'px' })
  }
  function toggle(n, entry, want) {
    const open = want ?? !entry.said
    if (open === !!entry.said) return
    if (open && want === undefined) for (const b of n.sheet.beads) if (b !== entry) toggle(n, b, false)
    entry.b.setAttribute('aria-expanded', String(open))
    if (open) {
      const { l, state } = entry, d = entry.said = make('div', 'cp-said')
      const means = { yes: 'True. Somebody tried it, and it was so.', no: 'Not true. Somebody tried it, and it wasn’t so.', unclear: 'Nobody could tell. Somebody tried it, and couldn’t say whether it is so.', stale: `Out of date. It was ${{ true: 'true', not_true: 'not true', cannot_tell: 'unclear' }[l.answer] ?? 'tried'} when somebody tried it, and something has changed since.`, untried: 'Not tried. Nobody has looked yet whether it is so.' }[state]
      para(d, (entry.why ? means.replace(/^[^.]*\. /, '') : means) + (l.firm ? ' It is firm: it has to come out exactly as it is written.' : ''))
      if (l.saw && !entry.why) para(d, 'What was seen: ' + stop(l.saw))
      if (l.stale) para(d, 'What has changed: ' + stop(typeof l.stale === 'string' ? l.stale : [l.stale].flat().map(x => x?.text ?? x).join(', ')))
      if (l.matters) para(d, 'It matters most: ' + stop(String(l.matters)))
      const words = buttons?.(n.id, l.number) ?? []
      if (words.length) { const acts = make('div', 'cp-acts', d); for (const word of words) act(word, n, l.number, acts) }
      if (entry.why) entry.why.after(d); else under(entry, d)
    } else { entry.said.remove(); entry.said = null }
    gauge(n)
    if (want === undefined) { note(); at.line = open ? entry.l.number : undefined; at.text = undefined; rest() }
    wake()
  }

  // ---------------------------------------------------------------- places

  /** What a place means. An id may hold anything, so the longest one that fits counts. */
  function parse(place) {
    place = String(place ?? '')
    if (!top) return null
    let id = place, more = ''
    if (!place) id = top.id
    else while (!nodes.has(id)) { const i = Math.max(id.lastIndexOf(':'), id.lastIndexOf('@')); if (i <= 0) return null; id = place.slice(0, i); more = place.slice(i) }
    const n = nodes.get(id), out = { id, mode: n.kids.length ? 'circle' : 'words' }
    let m
    if ((m = /:0(\d{6})$/.exec(more))) { out.turn = Number(m[1]); more = more.slice(0, m.index) }
    if ((m = /:(\d+)$/.exec(more))) { out.line = Number(m[1]); out.mode = 'words'; more = more.slice(0, m.index) }
    if (more === '@words') out.mode = 'words'
    else if (more === '@sheet') out.mode = 'sheet'
    else if ((m = /^@r(\d+),(-?\d+)$/.exec(more))) Object.assign(out, { mode: 'words', row: Number(m[1]), off: Number(m[2]) })
    else if ((m = /^@(-?[\d.]+),(-?[\d.]+),([\d.]+)$/.exec(more))) Object.assign(out, { mode: 'free', x: Number(m[1]), y: Number(m[2]), z: Number(m[3]) })
    else if (more) return null
    if (out.mode === 'circle' && n === top && !n.kids.length) out.mode = 'words'
    return out
  }
  function write(a) {
    const n = nodes.get(a.id), leaf = !n.kids.length
    let s = n === top && a.mode === 'circle' ? '' : a.id
    if (n === top && leaf && a.row === undefined && a.line === undefined && !a.turn) return ''
    if (a.mode === 'sheet') s += '@sheet'
    if (a.mode === 'words') s += a.row !== undefined ? `@r${a.row},${Math.round(a.off)}` : leaf || a.line !== undefined ? '' : '@words'
    if (a.mode === 'free') s += `@${a.x.toFixed(3)},${a.y.toFixed(3)},${a.z.toFixed(4)}`
    if (a.line !== undefined) s += ':' + a.line
    if (a.turn) s += ':0' + String(a.turn).padStart(6, '0')
    return s
  }
  const screen = (x, y) => [(x - cam.x) * cam.k + w / 2, (y - cam.y) * cam.k + h / 2]
  const world = (x, y) => [(x - w / 2) / cam.k + cam.x, (y - h / 2) / cam.k + cam.y]
  const sheetTop = n => n.cy - .71 * n.rc

  /** Where the camera stands at a place. For words it says too how far the sheet is scrolled. */
  function camera(a) {
    const n = nodes.get(a.id)
    if (a.mode === 'words') {
      const s = sheet(n), k = W / (1.05 * n.rc), start = cards?.flow ? cards.high : big ? 28 : 8
      let scroll = 0
      const line = a.line !== undefined && s.beads.find(b => b.l.number === a.line)
      if (a.row !== undefined) { const r = s.rows.findLast(r => r.row <= a.row); scroll = start + (r?.y ?? 0) - a.off }
      else if (line) scroll = start + line.y - 40 < h * .3 ? 0 : start + line.y - h * .3
      scroll = Math.round(clamp(scroll, 0, Math.max(0, start + s.high + 24 - h)))
      return { x: n.cx, y: sheetTop(n) + (h / 2 - start + scroll) / k, k, scroll, start }
    }
    if (a.mode === 'sheet') { const p = n.kids.length ? n : n.parent ?? n, k = Math.min(Math.max(.43 * Math.min(w, h) / n.rc, p.sheets * 1.25 / p.r), W * .5 / (1.05 * n.rc)); return { x: n.cx, y: n.cy, k } }
    if (a.mode === 'free') { const k = a.z * Math.min(w, h) / n.r; return { x: n.x + a.x * n.r, y: n.y + a.y * n.r, k } }
    if (n === top) return { x: 0, y: 0, k: 1 }
    const down = cards?.shift ?? 0, k = n.view / n.r
    return { x: n.x, y: n.y - down / k, k }
  }

  // ---------------------------------------------------------------- the names at the other ends

  /** The words that lead from one page to the other, around the link itself. */
  function leading(from, to, room) {
    for (const row of (from.page.text ?? '').split('\n')) for (const m of row.matchAll(/\[((?:[^\[\]]|\[[^\]]*\])*)\]\(([^)\s]+)[^)]*\)/g)) if (resolve(from.id, m[2]) === to.id) {
      const cell = row.trim().startsWith('|') ? s => s.replace(/\s*\|\s*/g, ': ').replace(/^: |: $/g, '') : s => s
      let a = plain(cell(row.slice(0, m.index)).replace(/^\s*(?:[-*+]|\d+[.)]|>|#+)\s+/, '').replace(/\*\*(?=[^*]*$)/, '')), b = plain(cell(row.slice(m.index + m[0].length)).replace(/^\*\*/, '')), mid = plain(m[1])
      const lead = /\s$/.test(row.slice(0, m.index).replace(/\*\*$/, '')) && a ? ' ' : '', tail = /^(\*\*)?\s/.test(row.slice(m.index + m[0].length)) ? ' ' : ''
      const from0 = Math.max(a.lastIndexOf('. '), a.lastIndexOf('? '), a.lastIndexOf('! ')); if (from0 >= 0) a = a.slice(from0 + 2)
      const end = /[.!?](?=\s|$)/.exec(b); if (end) b = b.slice(0, end.index + 1)
      let cutA = false, cutB = false
      const words = s => s.split(/\s+/).filter(Boolean), A = words(a), B = words(b)
      while ((A.join(' ') + mid + B.join(' ')).length > room && (A.length || B.length)) if (A.join(' ').length > B.join(' ').length) { A.shift(); cutA = true } else { B.pop(); cutB = true }
      return `“${cutA ? '… ' : ''}${A.join(' ')}${A.length ? lead : ''}${mid}${B.length ? tail : ''}${B.join(' ')}${cutB ? ' …' : ''}”`
    }
    return ''
  }
  /** Lays the names beside a page, or above and below it. As many as fit whole, and a way on to the others. */
  function deal(a) {
    const n = nodes.get(a.id), list = a.mode === 'words' || (a.mode === 'circle' && n !== top) ? ends(n) : []
    if (!list.length) return null
    const box = make('div', 'cp-cards'), words = a.mode === 'words', R = words ? W / 2 : n.view, side = w / 2 - R - (words ? 40 : 40), beside = side >= 118 * Math.min(F, 1.25)
    box.style.visibility = 'hidden'; root.append(box)
    const out = { box, list: [], flow: false, high: 0, id: a.id, mode: a.mode }
    const card = ({ q, into }, says) => {
      const b = make('button', 'cp-card', box), text = says ? leading(into ? q : n, into ? n : q, says) : ''
      b.type = 'button'; make('b', '', b).textContent = q.title
      if (text) make('span', '', b).textContent = (into ? 'It says: ' : '') + text
      b.style.setProperty('--fill', flat(q)); b.style.setProperty('--edge', tones(q)[2]); b.dataset.to = q.id
      b.addEventListener('click', e => { e.stopPropagation(); visit(q) })
      return b
    }
    const more = into => { const b = make('button', 'cp-card cp-more', into); b.type = 'button'; b.textContent = 'More'; b.setAttribute('aria-label', 'More pages that this one leans on, or that lean on it'); b.addEventListener('click', e => { e.stopPropagation(); turnTo(a, out.next) }); return b }
    let i = (a.turn ?? 0); if (i >= list.length) i = 0
    out.next = 0
    const started = i
    if (beside) {
      // Those that lie on the left of it stand on the left, as far as there is room.
      const wideC = Math.min(200 * Math.min(F, 1.3), side), roomH = h - 28, cols = [{ x: 14, cards: [], y: 0 }, { x: w - 14 - wideC, cards: [], y: 0 }]
      for (; i < list.length; i++) {
        const b = card(list[i], 100); b.style.width = wideC + 'px'
        const high = b.offsetHeight, last = i === list.length - 1 && !started, q = list[i].q
        const want = (q === top || q.x < n.x) ? 0 : 1, order = cols[want].y > cols[1 - want].y + 60 ? [1 - want, want] : [want, 1 - want]
        const col = order.find(c => cols[c].y + high + (last ? 0 : 0) <= roomH - (c === 1 && !last ? 58 : 0))
        if (col === undefined) { b.remove(); break }
        cols[col].cards.push({ b, high, to: q }); cols[col].y += high + 14
      }
      if (i < list.length || started) { out.next = i < list.length ? i : 0; const b = more(box); b.style.width = wideC + 'px'; const high = b.offsetHeight; cols[1].cards.push({ b, high }); cols[1].y += high + 14 }
      cols.forEach((c, j) => { let y = Math.max(14, (h - c.y + 14) / 2); for (const { b, high, to } of c.cards) { b.style.left = c.x + 'px'; b.style.top = y + 'px'; if (to) out.list.push({ x: j ? c.x : c.x + wideC, y: y + high / 2, far: j ? w : 0, near: j ? c.x + wideC : c.x, to }); y += high + 14 } })
    } else {
      const cols = w >= 640 ? 3 : 2, gap = 8, wideC = Math.floor((Math.min(w, words ? Math.max(W, 340) : w) - 16 - gap * (cols - 1)) / cols), left = (w - wideC * cols - gap * (cols - 1)) / 2
      const free = words ? Math.max(60, h * .34) : Math.max(60, h / 2 - n.view - 4), bands = words ? 1 : h / 2 - n.view >= 58 ? 2 : 1
      let y = 8, band = 0
      const rowsOut = [[], []]; let used = [8, 8]
      while (i < list.length && band < bands) {
        // A row at a time. The last place of the last row is for going on to the others.
        const row = []
        for (let c = 0; c < cols && i + row.length < list.length; c++) row.push(list[i + row.length])
        let made = row.map(e => { const b = card(e, words || free > 130 ? 64 : 0); b.style.width = wideC + 'px'; return b }), high = Math.max(...made.map(b => b.offsetHeight))
        const first = used[band] === 8
        if (used[band] + high > free && first) { made.forEach(b => b.remove()); made = row.map(e => { const b = card(e, 0); b.style.width = wideC + 'px'; return b }); high = Math.max(...made.map(b => b.offsetHeight)) }
        if (used[band] + high > free && !(first && band === 0)) { made.forEach(b => b.remove()); band++; continue }
        rowsOut[band].push({ made, high, y: used[band] }); used[band] += high + gap; i += row.length
      }
      if (i < list.length || started) {
        const b = more(box), rows = rowsOut.filter(r => r.length).at(-1), last = rows.at(-1)
        if (last.made.length === cols) { last.made.pop().remove(); i-- }
        b.style.width = wideC + 'px'; last.made.push(b); last.high = Math.max(...last.made.map(x => x.offsetHeight)); out.next = i < list.length ? i : 0
      }
      rowsOut.forEach((rows, j) => { const end = rows.length ? rows.at(-1).y + rows.at(-1).high : 0; for (const { made, high, y } of rows) made.forEach((b, c) => { const yy = j ? h - 8 - end + y : y; b.style.left = left + c * (wideC + gap) + 'px'; b.style.top = yy + 'px'; b.style.height = high + 'px'; if (!words && b.dataset.to) out.list.push({ x: left + c * (wideC + gap) + wideC / 2, y: j ? yy : yy + high, to: nodes.get(b.dataset.to), down: !j }) }) ; if (!j) y = end })
      out.high = y + 16
      if (words) { out.flow = true; box.classList.add('cp-flow'); box.style.height = out.high + 'px'; box.style.width = '100%' }
      else if (bands === 1) out.shift = out.high / 2 - 4
    }
    out.rects = [...box.children].map(b => { const x = b.offsetLeft, y = b.offsetTop, r = x + b.offsetWidth, d = y + b.offsetHeight; return beside ? [x < w / 2 ? 0 : x - 40, y, x < w / 2 ? r + 40 : w, d] : [x, y, r, d] })
    box.remove(); box.style.visibility = ''
    return out
  }
  function turnTo(a, next) {
    const focus = root.contains(document.activeElement)
    note()
    go(null, { ...at, node: undefined, text: undefined, turn: next || undefined, row: undefined, off: undefined }, true)
    if (focus) cards?.box.querySelector('.cp-more')?.focus({ preventScroll: true })
  }
  const showCards = () => { if (!cards || cards.box.isConnected) return; if (cards.flow) { if (reading) reader.prepend(cards.box) } else root.append(cards.box) }
  const hideCards = () => cards?.box.remove()

  // ---------------------------------------------------------------- moving

  /** Goes to a place, with `now` at once and otherwise in one smooth flight. */
  function go(place, where, now) {
    const a = where ?? parse(place)
    if (!a || !w) { if (a) at = a; return !!a }
    if (lit) lit.back = null
    if (reading) leave()
    hideCards()
    clearTimeout(settle)
    const before = at.id !== undefined && at.id !== a.id ? nodes.get(at.id) : null
    at = { ...a, node: nodes.get(a.id), text: place ?? undefined }
    if (before?.sheet) before.sheet.box.style.willChange = ''
    cards = deal(at)
    if (at.line !== undefined) { const s = sheet(at.node), entry = s.beads.find(b => b.l.number === at.line); for (const b of s.beads) if (b !== entry) toggle(at.node, b, false); if (entry) toggle(at.node, entry, true); else at.line = undefined }
    fly(camera(at), now)
    return true
  }
  function fly(to, now) {
    const from = { ...cam }, w0 = Math.max(w, h) / from.k, w1 = Math.max(w, h) / to.k, dx = to.x - from.x, dy = to.y - from.y, d = Math.hypot(dx, dy)
    if (now || less.matches || !frame && !told.seen) { cam = { x: to.x, y: to.y, k: to.k }; flight = { to, t: 1, done: true }; wake(); return }
    // The path that feels shortest: out as far as is needed, across, and in again.
    const q = 1.35, S = Math.log(w1 / w0)
    let path, long
    if (d < Math.min(w0, w1) * 1e-3) { long = Math.abs(S) / q; path = t => ({ x: mix(from.x, to.x, t), y: mix(from.y, to.y, t), k: from.k * Math.exp(-S * t) }) }
    else {
      const b = i => ((w1 * w1 - w0 * w0 + (i ? -1 : 1) * q ** 4 * d * d) / (2 * (i ? w1 : w0) * q * q * d)), r = i => Math.asinh(-b(i)), r0 = r(0), r1 = r(1)
      long = (r1 - r0) / q
      path = t => { const s = t * long, c = w0 / (q * q) * (Math.cosh(r0) * Math.tanh(q * s + r0) - Math.sinh(r0)), u = clamp(c / d, 0, 1), ww = w0 * Math.cosh(r0) / Math.cosh(q * s + r0); return { x: from.x + dx * u, y: from.y + dy * u, k: Math.max(w, h) / ww } }
    }
    flight = { to, path, start: performance.now(), time: clamp(380 + Math.abs(long) * 230, 350, 1300), t: 0 }
    wake()
  }
  /** The picture has come to rest: the words can be read, the names stand beside it, and whoever uses it is told. */
  function arrive() {
    flight = null
    if (at.mode === 'words') enter()
    showCards(); rest()
  }
  function rest() {
    told.seen = true
    const place = at.text ?? write(at), now = !!reading
    if (place === told.place && now === told.reading) return
    told.place = place; told.reading = now
    moved?.({ place, page: at.id, reading: now })
  }
  function enter() {
    const n = nodes.get(at.id), s = sheet(n), c = camera(at)
    reading = { n, start: c.start }
    const focus = space.contains(document.activeElement) || document.activeElement === document.body && root.dataset.keys
    s.box.style.display = 'none'; s.title.classList.remove('cp-blank')
    const hold = make('div', 'cp-hold'); hold.style.width = W + 'px'; hold.style.setProperty('--tone', tones(n)[1]); hold.style.marginBottom = '24px'
    if (!cards?.flow) hold.style.marginTop = c.start + 'px'
    if (lit?.on.has(n.id)) hold.classList.add('cp-dim')
    hold.append(s.article); reader.replaceChildren(hold); reader.hidden = false; showCards()
    reader.scrollTop = c.scroll; reading.scroll = reader.scrollTop
    if (focus) reader.focus({ preventScroll: true })
    space.inert = true
  }
  // A press on the sheet of the page that somebody is at. Links, buttons and words that somebody marks are their own.
  reader.addEventListener('click', e => {
    if (!reading || e.detail > 1 || !e.target.closest('article') || e.target.closest('a,button') || !getSelection().isCollapsed) return
    opened?.(reading.n.id)
  })
  /** Where somebody has scrolled to, so that the way back leads to the very same words. */
  function note() {
    if (!reading) return
    const s = reading.n.sheet, y = reader.scrollTop
    if (Math.abs(y - camera({ id: at.id, mode: 'words', line: at.line }).scroll) < 2) { at.row = at.off = undefined; return }
    let r = s.rows[0]; for (const x of s.rows) if (x.y + reading.start <= y + 8) r = x
    at.row = r?.row ?? 1; at.off = reading.start + (r?.y ?? 0) - y
  }
  function leave() {
    const { n, start } = reading, s = n.sheet, k = W / (1.05 * n.rc)
    cam = { x: n.cx, y: sheetTop(n) + (h / 2 - start + reader.scrollTop) / k, k }
    reading = null
    const focus = reader.contains(document.activeElement)
    space.inert = false; s.box.append(s.article); s.box.style.display = ''; reader.hidden = true; reader.replaceChildren()
    if (focus) space.focus({ preventScroll: true })
  }
  reader.addEventListener('scroll', () => {
    if (!reading) return
    clearTimeout(settle); settle = setTimeout(() => { if (!reading || Math.abs(reader.scrollTop - reading.scroll) < 2) return; reading.scroll = reader.scrollTop; note(); at.text = undefined; rest() }, 220)
  }, { passive: true })

  /** The page that somebody is at after moving by hand: the innermost circle that fills a good part of the picture. */
  function nearest() {
    let n = top
    for (;;) { const c = n.kids.find(c => Math.hypot(c.x - cam.x, c.y - cam.y) < c.r && c.r * cam.k > .3 * Math.min(w, h)); if (!c) return n; n = c }
  }
  function byHand() { if (reading) leave(); if (flight) flight = null; hideCards(); if (lit) lit.back = null; if (at.mode !== 'free') { at = { ...at, mode: 'free' }; steps = [] } bound(); wake(); clearTimeout(settle); settle = setTimeout(rested, 190) }
  function rested() {
    if (down.size || coast) return
    const n = nearest(), s = scaleOf(n)
    const inCore = Math.hypot(n.cx - cam.x, n.cy - cam.y) < n.rc * 1.1
    if (inCore && s > .62) return go(null, { id: n.id, mode: 'words' })
    if (cam.k < 1.06) return go('')
    const R = n.r * cam.k
    if (n !== top && n.kids.length && Math.abs(R / n.view - 1) < .2 && Math.hypot(n.x - cam.x, n.y - cam.y) < n.r * .25) return go(n.id)
    at = { id: n.id, node: n, mode: 'free', x: (cam.x - n.x) / n.r, y: (cam.y - n.y) / n.r, z: R / Math.min(w, h) }
    const exact = camera(parse(write(at))); cam = exact; wake(); rest()
  }
  function bound() {
    let most = 1
    for (let n = nearest(), all = [n, ...n.kids], i = 0; i < all.length; i++) most = Math.max(most, W / (1.05 * all[i].rc))
    cam.k = clamp(cam.k, Math.min(1, cam.k < 1 ? .92 : 1), most)
    const x = Math.max(0, w / 2 - w * .3 / cam.k), y = Math.max(0, h / 2 - h * .3 / cam.k)
    const free = smooth(cam.k, 1, 1.4); cam.x = clamp(cam.x, -x * free, x * free); cam.y = clamp(cam.y, -y * free, y * free)
  }
  function zoom(x, y, by) { const [a, b] = world(x, y); cam.k *= by; cam.x = a - (x - w / 2) / cam.k; cam.y = b - (y - h / 2) / cam.k; byHand() }

  const visit = q => go(q === top ? '' : q.id)
  const words = n => go(null, { id: n.id, mode: 'words' })
  function closer() {
    if (!top || at.mode === 'words') return
    const before = write(at), n = nodes.get(at.id)
    let to
    if (at.mode === 'sheet') to = { id: n.id, mode: 'words' }
    else if (at.mode === 'free') to = !n.kids.length || cam.k * n.r > n.view * 1.25 ? { id: n.id, mode: sheeting(n) > .5 && Math.hypot(n.cx - cam.x, n.cy - cam.y) < n.rc ? 'words' : 'sheet' } : { id: n.id, mode: 'circle' }
    else { const c = n.kids.includes(n.last) ? n.last : n.kids[0]; to = !c ? { id: n.id, mode: 'words' } : { id: c.id, mode: c.kids.length ? 'circle' : 'sheet' } }
    const list = steps; go(null, to); steps = [...list, { from: before, to: write(at) }]
  }
  function out() {
    if (asWhole()) return
    if (reading) note()
    const step = steps.at(-1), n = nodes.get(at.id)
    if (step && step.to === write(at)) { const list = steps.slice(0, -1); go(step.from); steps = list; return }
    if (!n.kids.length && n !== top || at.mode === 'circle' && n !== top) { n.parent.last = n; return visit(n.parent) }
    if (n === top || at.mode !== 'free' || cam.k * n.r > n.view) return visit(n)
    n.parent.last = n; visit(n.parent)
  }

  // ---------------------------------------------------------------- pressing, dragging, keys

  function hit(x, y) {
    if (!top) return null
    const [a, b] = world(x, y)
    if (lit) for (const o of lit.shown ?? []) if (Math.hypot(o.x - x, o.y - y) < 20) return { n: o.n, line: o.line }
    let n = top
    for (;;) {
      const c = opening(n) > .5 ? n.kids.find(c => Math.hypot(c.x - a, c.y - b) < Math.max(c.r, 22 / cam.k) && Math.hypot(c.x - a, c.y - b) < c.r + 8 / cam.k) : null
      if (!c) break; n = c
    }
    const inner = Math.hypot(n.cx - a, n.cy - b) < n.rc
    if (n.beads && sheeting(n) > .5) { let best = null, d = 16; for (const o of n.beads) { const e = Math.hypot(o.x - x, o.y - y); if (e < d) { d = e; best = o } } if (best) return { n, line: best.line } }
    return { n, core: inner && (n === top || opening(n) > .5), paper: n === top && !inner }
  }
  function pressAt(n, core) {
    const leaf = !n.kids.length
    if (leaf || core && (at.id === n.id || n === top)) { if (opened?.(n.id) === true) return; if (n.parent) n.parent.last = n; return leaf ? visit(n) : words(n) }
    if (n === top) return visit(n)
    if (at.id === n.id && at.mode === 'circle') return
    n.parent.last = n; visit(n)
  }
  const down = new Map()
  let drag = null, coast = null, moving = false
  const spot = e => { const b = root.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] }
  space.addEventListener('pointerdown', e => {
    if (e.button > 0) return
    delete root.dataset.keys
    if (!down.size) moving = false
    coast = null
    down.set(e.pointerId, spot(e)); drag = { two: down.size > 1, points: [...down.values()].map(p => [...p]), v: [0, 0], t: performance.now() }
    if (flight && !flight.done && down.size === 1) drag.caught = true
    const on = hit(...spot(e)); pressed = down.size === 1 ? named(e) ?? (on && !on.paper ? on.n : null) : null; wake()
  })
  space.addEventListener('pointermove', e => {
    const was = down.get(e.pointerId), now = spot(e)
    if (!was) { const on = hit(...now); space.classList.toggle('cp-hot', !!on && !on.paper && !(on.n.id === at.id && !on.core && on.n.kids.length && on.line === undefined)); return }
    if (!moving && down.size === 1 && Math.hypot(now[0] - drag.points[0][0], now[1] - drag.points[0][1]) < 7) return
    if (!moving) { moving = true; pressed = null; try { for (const id of down.keys()) space.setPointerCapture(id) } catch {} if (at.mode !== 'free') told.hand = true }
    const pair = [...down.keys()], a = pair.map(id => down.get(id))
    const mid = l => l.length > 1 ? [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2] : l[0], far = l => l.length > 1 ? Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]) : 1
    const m0 = mid(a), d0 = far(a); down.set(e.pointerId, now)
    const b = pair.map(id => down.get(id)), m1 = mid(b), d1 = far(b), t = performance.now(), dt = Math.max(1, t - drag.t)
    drag.v = [mix(drag.v[0], (m1[0] - m0[0]) / dt, .4), mix(drag.v[1], (m1[1] - m0[1]) / dt, .4)]; drag.t = t
    cam.x -= (m1[0] - m0[0]) / cam.k; cam.y -= (m1[1] - m0[1]) / cam.k
    if (b.length > 1 && d0 > 1) zoom(m1[0], m1[1], d1 / d0); else byHand()
  })
  const lift = e => {
    if (!down.delete(e.pointerId)) return
    pressed = null; wake()
    if (moving && !down.size) { if (!drag.two && performance.now() - drag.t < 60 && Math.hypot(...drag.v) > .25 && !less.matches) coast = drag.v; else byHand() }
  }
  space.addEventListener('pointerup', lift); space.addEventListener('pointercancel', lift)
  // A name belongs to its page, wherever its circle ends. Only a bead under it comes first.
  const named = e => nodes.get(e.target.closest?.('.cp-name')?.dataset.id)
  space.addEventListener('click', e => {
    const keys = e.detail === 0 || !e.clientX && !e.clientY, n = named(e)
    if (keys) { if (n) { root.dataset.keys = 1; pressAt(n, n.kids.length && at.id === n.id) } return }
    if (moving) { moving = false; return }
    const on = hit(...spot(e))
    if (on?.line !== undefined) return go(`${on.n.id}:${on.line}`)
    if (n) return pressAt(n, on?.n === n ? on.core : at.id === n.id)
    if (on && !on.paper) pressAt(on.n, on.core)
  })
  let wheeled = 0, wheelTop = false
  root.addEventListener('wheel', e => {
    const t = performance.now(), fresh = t - wheeled > 260; wheeled = t
    const by = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? h : 1)
    if (reading) {
      if (fresh) { wheelTop = reader.scrollTop <= 0 && by < 0; reading.quiet = false }
      // The turn of the wheel that led here doesn't move the words, and one that begins at their top leads out again.
      if (reading.quiet) return e.preventDefault()
      if (!(e.ctrlKey && by > 0) && !(wheelTop && by < 0)) { if (e.ctrlKey) e.preventDefault(); return }
      e.preventDefault(); if (!top.kids.length) return
      const n = reading.n; note(); byHand(); cam = { x: n.cx, y: n.cy, k: W * .6 / (1.05 * n.rc) }; byHand(); return
    }
    e.preventDefault()
    if (flight && at.mode === 'words') { flight.wheel = true; return }
    if (!top?.kids.length) return
    zoom(...spot(e), Math.exp(-clamp(by, -120, 120) * (e.ctrlKey ? .012 : .0022)))
    const n = nearest(); if (by < 0 && scaleOf(n) > .8 && Math.hypot(n.cx - cam.x, n.cy - cam.y) < n.rc * 1.1) { clearTimeout(settle); words(n); flight && (flight.wheel = true) }
  }, { passive: false })
  // Two fingers that come together lead out of the words. Apart, they make the page larger, as everywhere.
  let pinch = null
  const apart = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)
  reader.addEventListener('touchstart', e => { pinch = e.touches.length === 2 ? { d: apart(e) } : null }, { passive: true })
  reader.addEventListener('touchmove', e => {
    if (!pinch || e.touches.length !== 2 || (window.visualViewport?.scale ?? 1) > 1.01) return
    const by = apart(e) / pinch.d
    if (by < 1 && e.cancelable) e.preventDefault()
    if (by < .8 && top.kids.length) { pinch = null; out() }
  }, { passive: false })
  root.addEventListener('keydown', e => {
    if (e.altKey || e.metaKey || e.ctrlKey) return
    root.dataset.keys = 1
    const typed = e.key
    if (typed === '+' || typed === '=') { e.preventDefault(); return closer() }
    if (typed === '-' || typed === 'Escape') { if (!asWhole()) { e.preventDefault(); e.stopPropagation(); out() } return }
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[typed]
    if (!way || reading) return
    e.preventDefault()
    const from = nodes.get(document.activeElement?.dataset?.id), [fx, fy] = from ? screen(from.cx, from.cy) : [w / 2, h / 2]
    let best = null, least = Infinity
    for (const n of nodes.values()) if (n !== from && n.name && n.name.style.visibility !== 'hidden') { const [x, y] = screen(n.cx, n.cy), dx = x - fx, dy = y - fy, along = dx * way[0] + dy * way[1], off = Math.abs(dx * way[1]) + Math.abs(dy * way[0]); if (along > 4 && along + off * 2 < least) { least = along + off * 2; best = n } }
    best?.name.focus({ preventScroll: true })
  })
  const asWhole = () => !top || at.id === top.id && (at.mode === 'circle' || !top.kids.length)

  // ---------------------------------------------------------------- drawing

  function size(c) { const d = Math.min(2, window.devicePixelRatio || 1), W0 = Math.round(w * d), H0 = Math.round(h * d); if (c.width !== W0 || c.height !== H0) { c.width = W0; c.height = H0 } const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); return x }
  const circle = (c, x, y, r) => { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU) }
  const stood = n => standing?.pages?.[n.id]
  const tried = (s, prop, v) => v && CSS_ok(prop, v) ? v : null
  const CSS_ok = (p, v) => window.CSS.supports(p, v)
  /** The colour of a circle, with what is laid over the picture. */
  function paint(n, colour) {
    const own = stood(n), fill = own && tried(own, 'color', own.fill)
    if (fill) return fill
    if (standing?.pale && !own) return C.pale
    let c = colour
    if (lightness && n.loose === null) c = blend(c, C.paper, .72 * lightness)
    if (lit) c = lit.on.has(n.id) ? c : blend(c, C.paper, .6 * lit.t)
    return c
  }
  /** What lies under the roads: the sand of the whole, lighter than its middle. */
  const ground = () => paint(top, blend(C.paper, C.sand[0], .55))
  const inkOn = n => { const own = stood(n), fill = own && tried(own, 'color', own.fill); if (fill) return /^#/.test(fill) ? isDark(fill) ? '#ffffff' : '#1d1b2b' : C.ink; return standing?.pale && !own ? C.paleInk : C.ink }
  const seen = (x, y, r) => x + r > 0 && x - r < w && y + r > 0 && y - r < h

  function draw(time) {
    if (!top || !w) return
    size(back); size(front); g.clearRect(0, 0, w, h); f.clearRect(0, 0, w, h)
    const shut = [], shown = new Set(), sheets = new Set(), labels = []
    const read = reading?.n ?? nearest(), s0 = reading ? 1 : scaleOf(read), cover = reading ? 1 : Math.hypot(read.cx - cam.x, sheetTop(read) + W / 2 / cam.k - cam.y) < read.rc * 6 ? smooth(s0, .6, .78) : 0
    if (cover < 1) {
      // First the names, so that nothing is drawn across them.
      const walk = (n, a) => {
        const [x, y] = screen(n.x, n.y), R = n.r * cam.k
        if (!seen(x, y, R)) return
        const o = opening(n); n.now = { o, a, x, y, R }
        label(n, o, a * (1 - cover), labels)
        if (o > 0) for (const c of n.kids) walk(c, a * o)
      }
      walk(top, 1)
      const clip = new Path2D(); clip.rect(0, 0, w, h)
      for (const l of labels) if (l.a > .05) for (const b of l.lines) clip.rect(l.x + b.x - b.w / 2 - 3, l.y + b.y - 1, b.w + 6, b.t.high + 1)
      const circles = (n, a) => {
        const { x, y, R, o } = n.now ?? {}
        if (R === undefined || !shown.has(n)) return
        if (n === top && n.shape) {
          g.beginPath(); for (const [i, p] of n.shape.entries()) g[i ? 'lineTo' : 'moveTo'](...screen(...p)); g.closePath()
          g.fillStyle = ground(); g.fill(); g.strokeStyle = blend(C.sand[1], C.sand[2], .2); g.lineWidth = 1; g.stroke()
        }
        if (n !== top) {
          g.globalAlpha = a; g.fillStyle = paint(n, flat(n)); circle(g, x, y, R); g.fill()
          const own = stood(n)
          if (standing?.pale && !own) g.strokeStyle = C.line; else g.strokeStyle = pressed === n ? C.ink : at.id === n.id && at.mode !== 'free' ? tones(n)[2] : blend(flat(n), tones(n)[2], .3)
          g.lineWidth = pressed === n ? 3 : at.id === n.id && at.mode !== 'free' ? 2.5 : 1
          if (own?.edge && tried(own, 'color', own.edge)) { g.strokeStyle = own.edge; g.lineWidth = 3.5 }
          g.stroke()
          if (own) ring(n, x, y, R)
        }
        if (n.kids.length) {
          if (o < 1) for (const c of n.kids) {   // only a breath of what lies deeper
            const [cx, cy] = screen(c.x, c.y), r = c.r * cam.k; if (r < 1.5) continue
            const soft = g.createRadialGradient(cx, cy, 0, cx, cy, r), tone = paint(n, blend(flat(n), tones(n)[1], .7))
            soft.addColorStop(0, tone); soft.addColorStop(.5, tone); soft.addColorStop(1, /^#[0-9a-f]{6}$/i.test(tone) ? tone + '00' : 'transparent')
            g.globalAlpha = a * (1 - o) * (stood(n)?.fill || standing?.pale ? 0 : .55); g.fillStyle = soft; circle(g, cx, cy, r); g.fill()
          }
          if (o > 0) {
            g.save(); g.clip(clip, 'evenodd')
            const mine = nodes.get(at.id), on = r => mine !== top && at.mode !== 'free' && r.pairs.some(p => p.includes(mine)), faint = (lit ? 1 - .6 * lit.t : 1) * Math.min(1, Math.sqrt(26 / n.roads.length))
            const ways = new Map()
            for (const road of n.roads) if (!on(road)) { const wd = Math.round(road.wide * 2) / 2; if (!ways.has(wd)) ways.set(wd, new Path2D()); trace(road, ways.get(wd)) }
            for (const [wd, way] of ways) stroke(way, C.road, wd, a * o * .75 * faint)
            for (const road of n.roads) if (on(road)) { const p = road.pairs.find(p => p.includes(mine)), other = p[0] === mine ? p[1] : p[0]; const way = new Path2D(); trace(road, way); stroke(way, top.shape ? ground() : C.paper, road.wide + 4, a * o); stroke(way, tones(other)[2], road.wide + 1, a * o) }
            g.restore()
            const [cx, cy] = screen(n.cx, n.cy), rc = n.rc * cam.k
            g.globalAlpha = a * o; g.fillStyle = paint(n === top ? { ...top, loose: top.page.light ? 0 : null } : n, coreTone(n)); circle(g, cx, cy, rc); g.fill()
            g.strokeStyle = n === top && pressed === top ? C.ink : blend(coreTone(n), tones(n)[2], .3); g.lineWidth = n === top && pressed === top ? 3 : 1; g.stroke()
            if (n === top && stood(n)) { const own = stood(n); if (own.edge && tried(own, 'color', own.edge)) { g.strokeStyle = own.edge; g.lineWidth = 3.5; g.stroke() } ring(n, cx, cy, rc) }
            if (n.kids.length > 1 && rc > 26) {   // where to begin
              const c = n.kids[0], t = Math.atan2(c.y - n.cy, c.x - n.cx); g.save(); g.translate(cx + Math.cos(t) * (rc - 2), cy + Math.sin(t) * (rc - 2)); g.rotate(t); g.beginPath(); g.moveTo(8, 0); g.lineTo(-1, -6); g.lineTo(-1, 6); g.closePath(); g.fillStyle = tones(n)[2]; g.fill(); g.restore()
            }
            g.globalAlpha = 1
            for (const c of n.kids) circles(c, a * o)
          }
        }
        g.globalAlpha = 1
      }
      for (const n of nodes.values()) if (n.now?.frame === undefined && n.now) shown.add(n)
      circles(top, 1)
      if (lightness) for (const n of shown) {
        if (n !== top && n.loose !== null) hold(n, n.loose, n.red, n.by, n.now.x, n.now.y, n.now.R, n.now.a * (1 - cover), time, clip)
        if (n.kids.length && n.now.o > .3 && n.page.light) { const [x, y] = screen(n.cx, n.cy); hold(n, n.page.light.loose ?? 0, n.page.light.red ?? null, n.page.light.by, x, y, n.rc * cam.k, n.now.a * n.now.o * (1 - cover), time, clip) }
      }
    }
    if (cover > 0) { g.globalAlpha = cover; g.fillStyle = coreTone(read) === C.sand[0] ? C.sand[0] : coreTone(read); g.fillRect(0, 0, w, h); g.globalAlpha = 1 }
    for (const n of shown) { const a = sheeting(n) * n.now.a * (n.kids.length ? n.now.o : 1); if (a > .01 && (n === read || cover < 1)) sheets.add([n, a * (n === read ? 1 : 1 - cover)]) }
    if (cover >= 1 && !reading) sheets.add([read, 1])
    drawSheets(sheets, read, cover)
    if (cover < 1) for (const n of shown) {
      const { x, y, R, o, a } = n.now
      if (n !== top) signs(n, n.all, x, y, R, a * (1 - cover))
      if (n.kids.length && o > .3) { const [cx, cy] = screen(n.cx, n.cy); signs(n, n.own, cx, cy, n.rc * cam.k, a * o * (1 - cover)) }
    }
    drawCards()
    if (lit) drawLit(shown)
    for (const n of nodes.values()) { if (n.name && !labels.some(l => l.n === n)) { n.name.style.visibility = 'hidden' } n.now = undefined }
  }

  /** Puts a name, with its sentence if there is room for it, where it belongs. */
  function label(n, o, a, out) {
    if (a <= .02) return hide(n)
    const open = n.kids.length && o >= .5 || n === top, r = Math.min(400, (open ? n.rc : n.r) * cam.k), p = n.parent
    const st = sheeting(n) * (n.kids.length ? o : 1), s = scaleOf(n)
    if (st >= 1 && s * (n.sheet?.titleSize ?? 1e9) >= T.name.size) return onSheet(n, s, a, out)   // its title can be read on the sheet itself
    // Inside a part all have their sentence, or none.
    const some = p && p !== top ? p.r * cam.k >= p.told || n.kids.length && open : true
    let lines = some && st < .5 ? lay(n.title, n.about, Math.floor(r)) : null
    const fade = lines && n.kids.length && n !== top ? Math.abs(o * 2 - 1) : 1
    lines ??= lay(n.title, '', Math.floor(r)) ?? stack(n.title, r)
    if (p === top && n.kids.length + 1 && r < least1(n) * .8 && crowded(n, lines, r)) return hide(n)
    let [x, y] = screen(open ? n.cx : n.x, open ? n.cy : n.y)
    if (st > 0) {   // it moves to the top of the sheet, and becomes its title
      const up = -.71 * r - T.name.high * .75, L = n.sheet
      lines = stack(n.title, Math.max(r * .8, 60))
      const high = lines.length * T.name.high, y0 = up - high / 2 + T.name.high * .4
      if (L?.titleAt) { const t = smooth(s * L.titleSize / T.name.size, .55, 1); const tx = -.525 * r + L.titleAt[0] * s + Math.min(...[wide(n.title, T.name.font)]) / 2, ty = -.71 * r + L.titleAt[1] * s; x += tx * t * st; y += mix(mix(0, y0, st), ty, t * st) } else y += y0 * st
    }
    // Beside the names at the ends of its roads, no other name is half covered.
    if (cards?.box.isConnected && !reading && !within(n, nodes.get(cards.id)) && cards.rects.some(b => lines.some(l => x + l.w / 2 > b[0] && x - l.w / 2 < b[2] && y + l.y + l.t.high > b[1] && y + l.y < b[3]))) return hide(n)
    // A mark comes under the name where the name stands already. There the sentence begins, so it gives way.
    const mark = stood(n)?.mark
    if (mark) { const name = lines.filter(l => l.kind === 'n'), last = name.at(-1); lines = [...name, { s: String(mark), y: last.y + last.t.high, t: T.about, w: wide(String(mark), `650 ${T.about.size}px ${family}`), kind: 'm' }] }
    const key = lines.map(l => l.kind + l.s + l.y.toFixed(1) + ' ' + l.t.size).join('|') + C.ink + inkOn(n) + n.about
    const e = button(n)
    if (n.key !== key) {
      n.key = key; n.fade = null; e.style.color = inkOn(n); e.style.width = e.style.height = ''; e.classList.remove('cp-titled')
      // The lines stand one under the other, so that the button is as large as they are.
      n.high = lines[0].y
      let end = n.high
      e.replaceChildren(...lines.map(l => { const row = make('span', l.kind); row.textContent = l.s; row.style.cssText = `margin-top:${(l.y - end).toFixed(2)}px;font-size:${l.t.size}px;line-height:${l.t.high}px`; end = l.y + l.t.high; return row }))
      tell(n, mark)
    }
    seat(n, x, y + n.high, ' translateX(-50%)', a)
    if (n.fade !== fade) { n.fade = fade; for (const row of e.children) if (row.className === 's') row.style.opacity = fade.toFixed(3) }
    out.push({ n, x, y, a, lines: lines.map(l => ({ ...l, x: 0 })) })
  }
  /** Where the title can be read on the sheet, it is the name, and its button lies on those letters. */
  function onSheet(n, s, a, out) {
    const t = n.sheet?.titleBox
    if (!t) return hide(n)
    const [cx, cy] = screen(n.cx, n.cy), rc = n.rc * cam.k, x = cx - .525 * rc + t.x * s, y = cy - .71 * rc + t.y * s, wd = t.w * s, high = t.h * s
    if (x + wd < 0 || y + high < 0 || x > w || y > h) return hide(n)   // no letters in sight
    if (cards?.box.isConnected && !reading && !within(n, nodes.get(cards.id)) && cards.rects.some(b => x + wd > b[0] && x < b[2] && y + high > b[1] && y < b[3])) return hide(n)
    const e = button(n), mark = stood(n)?.mark, key = 'title ' + mark + n.about
    if (n.key !== key) { n.key = key; n.fade = null; e.classList.add('cp-titled'); e.replaceChildren(); tell(n, mark) }
    e.style.width = wd.toFixed(2) + 'px'; e.style.height = high.toFixed(2) + 'px'
    seat(n, x, y, '', a)
    out.push({ n, x, y, a, lines: [] })
  }
  function button(n) {
    if (!n.name) { n.name = make('button', 'cp-name'); n.name.type = 'button'; n.name.dataset.id = n.id }
    if (!n.name.isConnected) space.append(n.name)
    return n.name
  }
  /** What the button says to whoever has the picture read out. */
  function tell(n, mark) {
    const has = n === top ? n.own : n.all, says = [has.no && 'something here isn’t true', has.ask && 'something here is still open', has.fresh && 'something here is new'].filter(Boolean)
    n.name.setAttribute('aria-label', [n.title, mark, n.about, ...says].filter(Boolean).map(s => stop(String(s))).join(' '))
  }
  function seat(n, x, y, shift, a) {
    const st = n.name.style, dim = lit && !lit.on.has(n.id) ? 1 - .5 * lit.t : 1
    st.visibility = 'visible'; st.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)${shift}`; st.opacity = (a * dim).toFixed(3)
  }
  const hide = n => { if (n.name) n.name.style.visibility = 'hidden' }
  const least1 = n => n.leastName ??= least(n.title, '')
  /** A name that is wider than its circle, one line under the other. */
  function stack(name, r) {
    const out = []; let s = ''
    for (const word of name.split(/\s+/)) { const next = s ? s + ' ' + word : word; if (s && wide(next, T.name.font) > r * 1.7) { out.push(s); s = word } else s = next }
    out.push(s)
    return out.map((s, i) => ({ s, y: (i - out.length / 2) * T.name.high, t: T.name, w: wide(s, T.name.font), kind: 'n' }))
  }
  /** Whether a name at the first look would lie on another circle. Then it comes when somebody comes closer. */
  function crowded(n, lines, r) {
    const wideest = Math.max(...lines.map(l => l.w)) / 2, high = lines.length * T.name.high / 2
    return n.parent.kids.some(c => { if (c === n) return false; const dx = Math.max(0, Math.abs(c.x - n.x) * cam.k - wideest), dy = Math.max(0, Math.abs(c.y - n.y) * cam.k - high); return Math.hypot(dx, dy) < c.r * cam.k })
  }

  function ring(n, x, y, R) {
    const { ring: part, stale } = stood(n), r = R - 3, line = (a, b, width, alpha) => { if (b - a < .002) return; const old = g.globalAlpha; g.globalAlpha = old * alpha; g.strokeStyle = C.yes; g.lineWidth = width; g.beginPath(); g.arc(x, y, r, UP + a * TAU, UP + b * TAU); g.stroke(); g.globalAlpha = old }
    if (R < 9) return
    const done = clamp(Number(part) || 0, 0, 1)
    line(0, done, 5, 1); line(done, done + (1 - done) * clamp(Number(stale) || 0, 0, 1), 2.5, .6)
  }
  /** The circle as each builder would draw it, in thin lines that shine through each other. */
  function hold(n, loose, red, by, x, y, R, a, time, clip) {
    if (R < 8 || !by) return
    let seed = 0; for (const ch of n.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0
    const rand = i => { const v = Math.sin(seed % 9973 + i * 127.1) * 43758.5453; return v - Math.floor(v) }
    const far = Math.min(R * .3, 46) * clamp(loose, 0, 1), still = less.matches ? 0 : time / 1000
    g.save(); g.clip(clip, 'evenodd'); g.lineWidth = 1.6; g.globalCompositeOperation = C === DARK ? 'lighter' : 'multiply'
    for (let i = 0; i < by; i++) {
      const t = rand(i) * TAU + i / by * TAU, sway = still * (.5 + rand(i + 9) * .4) + rand(i + 3) * TAU
      const d = far * (.55 + .25 * Math.sin(sway)), r = R + far * (i / Math.max(1, by - 1)) * .55 + .5, cx = x + Math.cos(t + .3 * Math.sin(sway * .7)) * d, cy = y + Math.sin(t + .3 * Math.sin(sway * .7)) * d
      const share = clamp(red ?? 0, 0, 1), from = rand(i + 5) * TAU
      const arc = (a0, a1, colour) => { if (a1 - a0 < .001) return; g.globalAlpha = a * lightness * .7; g.strokeStyle = colour; g.beginPath(); g.arc(cx, cy, r, a0, a1); g.stroke() }
      arc(from, from + share * TAU, C.red); arc(from + share * TAU, from + TAU, C.grey)
    }
    g.restore()
  }
  /** What needs somebody: a cross, a question mark, a dot. All in ink, at the lower edge. */
  function signs(n, has, x, y, R, a) {
    const list = [has.no && (has.matters ? 'NO' : 'no'), has.ask && 'ask', has.fresh && !top.allNew && 'new'].filter(Boolean)
    if (!list.length || R < 15 || a < .05) return
    const wideOf = s => s === 'NO' ? 32 : s === 'new' ? 16 : 24, all = list.reduce((s, v) => s + wideOf(v) + 2, -2), rr = Math.max(R, 18)
    let along = all / 2
    for (const s of list) {
      const wd = wideOf(s), t = Math.PI / 2 + (along - wd / 2) / rr; along -= wd + 2
      const sx = x + Math.cos(t) * R, sy = y + Math.sin(t) * R
      if (cards?.box.isConnected && !reading && cards.rects.some(b => sx + 12 > b[0] && sx - 12 < b[2] && sy + 12 > b[1] && sy - 12 < b[3])) continue
      f.globalAlpha = a; f.fillStyle = C.sheet; circle(f, sx, sy, s === 'new' ? 7.5 : wd / 2 - 1.5); f.fill()
      if (s !== 'new') { f.strokeStyle = C.ink; f.lineWidth = 1.2; f.stroke() }
      f.strokeStyle = f.fillStyle = C.ink
      if (s === 'new') { circle(f, sx, sy, 5); f.fill() }
      else if (s === 'ask') { f.font = `800 15px ${family}`; f.textAlign = 'center'; f.textBaseline = 'middle'; f.fillText('?', sx, sy + 1) }
      else { const m = s === 'NO' ? 6.5 : 4; f.lineWidth = s === 'NO' ? 4 : 2.8; f.lineCap = 'round'; f.beginPath(); f.moveTo(sx - m, sy - m); f.lineTo(sx + m, sy + m); f.moveTo(sx + m, sy - m); f.lineTo(sx - m, sy + m); f.stroke() }
    }
    f.globalAlpha = 1
  }
  function bead(c, l, x, y, r, a) {
    const state = beadState(l), size = r / 10 * (l.matters ? 1.4 : 1)
    c.save(); c.globalAlpha = a; c.translate(x, y); c.scale(size, size); c.lineCap = 'round'
    beadPaint(state, beadParts(state, l.firm), (d, fill, stroke, width) => { if (fill !== 'none') { c.fillStyle = fill; c.fill(path(d)) } if (stroke !== 'none') { c.strokeStyle = stroke; c.lineWidth = Math.max(width, 1 / size); c.stroke(path(d)) } })
    c.restore()
  }
  function drawSheets(set, read, cover) {
    const start = performance.now(), used = new Set(), busy = !!flight || down.size || coast
    const near = [...set].sort((a, b) => Math.hypot(a[0].cx - cam.x, a[0].cy - cam.y) - Math.hypot(b[0].cx - cam.x, b[0].cy - cam.y))
    for (const [n, a] of near) {
      if (reading?.n === n) continue
      const rc = n.rc * cam.k, [x, y] = screen(n.cx, n.cy), s = scaleOf(n)
      if (!seen(x, y, rc * 1.2) && n !== read) continue
      // Sheets are written one after the other, so that the movement never waits for them.
      if (!n.sheet && performance.now() - start > 3) { dirty = true; continue }
      if (!n.sheet) dirty = true   // its title has a place only now, and the name's button goes on it
      const sh = sheet(n); used.add(n)
      const high = mix(1.35 * W, sh.high, n === read && cover >= 1 ? smooth(s, .78, .95) : 0), st = sh.box.style
      st.display = ''; st.transform = `translate(${(x - .525 * rc).toFixed(2)}px,${(y - .71 * rc).toFixed(2)}px) scale(${s})`; st.height = high.toFixed(1) + 'px'; st.opacity = a.toFixed(3); st.willChange = busy ? 'transform' : 'auto'
      sh.title.classList.toggle('cp-blank', s * sh.titleSize < T.name.size)
      const list = sh.beads, t = smooth(s, .56, .86), r0 = Math.min(6.5, Math.max(2.2, Math.PI * rc / Math.max(1, list.length) * .42)); n.beads = []
      list.forEach((b, i) => {
        // A line that the miniature has no room for keeps its bead on the rim.
        const turn = UP + (i + .5) / list.length * TAU, to = t * smooth(high - b.y, 0, 60), bx = mix(x + Math.cos(turn) * rc, x - .525 * rc + b.x * s, to), by = mix(y + Math.sin(turn) * rc, y - .71 * rc + b.y * s, to)
        if (!seen(bx, by, 20)) return
        // Until it stands at its line, it passes under the sheet, and not across the words.
        if (to < 1 && bx > x - .525 * rc + 36 * s && bx < x + .525 * rc + 6 && by > y - .71 * rc - 6 && by < y - .71 * rc + high * s + 6) return
        n.beads.push({ x: bx, y: by, line: b.l.number }); bead(f, b.l, bx, by, mix(r0, 10 * s, to), a)
      })
    }
    for (const n of nodes.values()) if (n.sheet && !used.has(n) && reading?.n !== n) { n.beads = null; if (n.sheet.box.style.display !== 'none') n.sheet.box.style.display = 'none' }
  }
  /** Beads that somebody asked for, on the circle where their page can be seen. */
  function drawLit(shown) {
    const per = new Map(); lit.shown = []
    for (const { n, l } of lit.list) {
      if (reading?.n === n) continue
      let v = n; while (v !== top && (!shown.has(v) || v.parent && opening(v.parent) < .5)) v = v.parent
      const inside = v === n && opening(n) > .5 || v === top, key = v.id + inside
      if (sheeting(n) > .6 && v === n && n.beads) { const o = n.beads.find(o => o.line === l.number); if (o) { glow(l, o.x, o.y, n); continue } }
      if (!per.has(key)) per.set(key, { v, inside, list: [] }); per.get(key).list.push({ n, l })
    }
    for (const { v, inside, list } of per.values()) {
      const [x, y] = screen(inside ? v.cx : v.x, inside ? v.cy : v.y), R = (inside ? v.rc : v.r) * cam.k, step = Math.min(24 / Math.max(R, 10), TAU / list.length)
      list.forEach(({ n, l }, i) => { const t = UP + (i - (list.length - 1) / 2) * step; glow(l, x + Math.cos(t) * R, y + Math.sin(t) * R, n) })
    }
  }
  function glow(l, x, y, n) { f.globalAlpha = .9 * lit.t; f.fillStyle = C.sheet; circle(f, x, y, 13); f.fill(); f.strokeStyle = C.ink; f.lineWidth = 2; f.stroke(); f.globalAlpha = 1; bead(f, l, x, y, 8, lit.t); lit.shown.push({ x, y, n, line: l.number }) }
  /** The ends of the roads: from the page to each name, and on to where that page lies. */
  function drawCards() {
    if (!cards?.box.isConnected || cards.flow) return
    const n = nodes.get(cards.id), [cx, cy] = reading ? [w / 2, h / 2] : screen(n.x, n.y), R = n.r * cam.k
    for (const c of cards.list) {
      const colour = tones(c.to)[2]
      const stroke = (width, col) => {
        g.strokeStyle = col; g.lineWidth = width; g.beginPath()
        if (c.far !== undefined) {
          const left = c.far === 0, edge = reading ? cx + (left ? -1 : 1) * W / 2 : cx + (left ? -1 : 1) * Math.sqrt(Math.max(0, R * R - Math.min(R * .92, Math.abs(c.y - cy)) ** 2)), yy = reading ? c.y : cy + clamp(c.y - cy, -R * .92, R * .92), mid = (c.x + edge) / 2
          g.moveTo(c.far, c.y); g.lineTo(c.near, c.y); g.moveTo(c.x, c.y); g.bezierCurveTo(mid, c.y, mid, yy, edge, yy)
        } else { const dx = clamp(c.x - cx, -R * .9, R * .9), yy = cy + (c.down ? -1 : 1) * Math.sqrt(Math.max(0, R * R - dx * dx)); if (c.down ? yy > c.y : yy < c.y) { g.moveTo(c.x, c.y); g.lineTo(cx + dx, yy) } }
        g.stroke()
      }
      stroke(6, top.shape ? ground() : C.paper); stroke(2.5, colour)
    }
  }

  // ---------------------------------------------------------------- one frame after the other

  const wake = () => { dirty = true; if (!frame && !gone) frame = requestAnimationFrame(tick) }
  let before = 0
  function tick(time) {
    frame = 0
    if (!root.isConnected) return
    const dt = Math.min(50, time - before || 16); before = time
    dirty = false
    let more = false
    if (morph) {
      const t = less.matches ? 1 : smooth(performance.now() - morph.start, 0, 420)
      for (const [n, a, b] of morph.list) for (const key in b) n[key] = mix(a[key], b[key], t)
      reshape()
      if (!flight && !reading) { const c = camera(at); cam = { x: c.x, y: c.y, k: c.k } }
      if (t >= 1) { morph = null; showCards() } else more = true
    }
    if (flight && !flight.done) {
      const t = clamp((performance.now() - flight.start) / flight.time, 0, 1), e = t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2
      cam = t >= 1 ? { x: flight.to.x, y: flight.to.y, k: flight.to.k } : flight.path(e); if (t >= 1) flight.done = true; more = true
    }
    if (coast) { cam.x -= coast[0] * dt / cam.k; cam.y -= coast[1] * dt / cam.k; const slow = Math.exp(-dt / 190); coast = [coast[0] * slow, coast[1] * slow]; bound(); if (Math.hypot(...coast) < .03) { coast = null; byHand() } more = true }
    if (lit && lit.t < 1) { lit.t = less.matches ? 1 : Math.min(1, lit.t + dt / 250); more = true }
    if (light ? lightness < 1 : lightness > 0) { lightness = less.matches ? +light : clamp(lightness + (light ? dt : -dt) / 350, 0, 1); more = true }
    if (light && !less.matches && !reading && !document.hidden) more = true
    if (flight?.done) { const wheel = flight.wheel; arrive(); if (reading && wheel) { reading.quiet = true } }
    draw(time)
    if (more || dirty) wake()
  }

  // ---------------------------------------------------------------- all of it anew

  function sizes() {
    const b = root.getBoundingClientRect(), nw = Math.round(root.clientWidth || b.width), nh = Math.round(root.clientHeight || b.height)
    const nf = clamp((parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16, .75, 3), nfam = getComputedStyle(root).fontFamily || 'system-ui, sans-serif'
    const same = nw === w && nh === h && nf === F && nfam === family
    w = nw; h = nh; F = nf; family = nfam; big = w >= 700 && h >= 480; T = type()
    W = Math.min(Math.round(720 * Math.min(F, 1.4)), w - 16)
    root.classList.toggle('cp-narrow', W < 560 * F)
    return !same
  }
  function dress() {
    C = night.matches ? DARK : LIGHT
    root.style.setProperty('--f', F)
    for (const key of ['paper', 'sheet', 'ink', 'quiet', 'line', 'link']) root.style.setProperty('--' + key, C[key])
  }
  /** Works everything out again, and keeps what somebody is looking at where it is. */
  function renew(smoothly) {
    if (!w || !h) return
    if (reading) note()
    const back = lit?.back   // showing the same again, at a new size or with new pages, is no going somewhere else
    const were = reading && document.activeElement?.closest?.('article,.cp-cards') ? { line: document.activeElement.dataset.line } : null
    const keep = { ...at }, mode = at.mode, open = reading?.n.sheet?.beads.filter(b => b.said).map(b => b.l.number) ?? []
    if (reading) leave()
    hideCards()
    const ghosts = new Map([...nodes].map(([id, n]) => [id, n.x === undefined ? null : { x: n.x, y: n.y, r: n.r, rc: n.rc, cx: n.cx, cy: n.cy }])), up = new Map([...nodes].map(([id, n]) => [id, n.parent?.id]))
    fits = new Map(); morph = null
    build(); if (!top) { at = { id: null, mode: 'circle' }; for (const e of space.querySelectorAll('.cp-name')) e.remove(); wake(); return }
    layout()
    for (const n of nodes.values()) { n.key = null; n.leastName = null; n.was = null }
    let id = keep.id; while (id && !nodes.has(id)) id = up.get(id)
    const flying = flight && !flight.done, lost = keep.id !== id
    const a = id && !lost ? keep : { id: id ?? top.id, mode: nodes.get(id ?? top.id).kids.length ? 'circle' : 'words' }
    if (a.mode === 'circle' && !nodes.get(a.id).kids.length) a.mode = 'words'
    flight = null
    if (lost || parse(a.text)?.mode !== a.mode && a.text !== undefined) a.text = undefined
    const seenAt = told.seen; go(null, { ...a, node: undefined }, true); at.text = a.text; told.seen = seenAt
    if (open.length && at.mode === 'words') { const s = sheet(at.node); for (const b of s.beads) if (open.includes(b.l.number)) toggle(at.node, b, true) }
    if (lit) { aim(lit.asked, true); if (lit) lit.back = back }
    if (smoothly && !less.matches && !flying && at.mode !== 'words') {
      const list = []
      for (const [id, n] of nodes) { const g0 = ghosts.get(id) ?? { x: n.x, y: n.y, r: n.r * .02, rc: n.rc * .02, cx: n.cx, cy: n.cy }, b = { x: n.x, y: n.y, r: n.r, rc: n.rc, cx: n.cx, cy: n.cy }; if (Object.keys(b).some(k => Math.abs(b[k] - g0[k]) > .01)) list.push([n, g0, b]) }
      if (list.length) { morph = { start: performance.now(), list }; for (const [n, g0] of list) Object.assign(n, g0) }
    }
    if (were) (were.line ? nodes.get(at.id).sheet?.beads.find(b => String(b.l.number) === were.line)?.b : null)?.focus({ preventScroll: true })
    wake()
  }

  const unlight = () => { for (const n of nodes.values()) n.sheet?.article.querySelectorAll('.cp-lit').forEach(e => e.classList.remove('cp-lit')) }

  /** Which lines are lit, and from where all of them can be seen. */
  function aim(asked, again) {
    const list = []
    for (const { page, line } of asked) { const n = nodes.get(page), l = n?.page.lines?.find(l => l.number === Number(line)); if (l) list.push({ n, l }) }
    const base = lit?.back ?? null, t = lit?.t ?? 0
    unlight()
    if (!list.length) { lit = null; wake(); return }
    const on = new Set([top.id]); for (const { n } of list) for (let p = n; p; p = p.parent) on.add(p.id)
    lit = { asked, list, on, t, back: base, shown: [] }
    const pages = [...new Set(list.map(e => e.n))], one = pages.length === 1 ? pages[0] : null
    const mark = () => { for (const { n, l } of list) { if (n.sheet || n === one) { const b = sheet(n).beads.find(b => b.l === l); b?.e.classList.add('cp-lit') } } }
    mark(); if (reading) reader.firstElementChild && reader.querySelector('.cp-hold').classList.toggle('cp-dim', on.has(reading.n.id))
    if (again) return
    // Nothing moves if all of them are in view already.
    const wanted = (() => {
      if (one && (at.id === one.id || at.mode !== 'circle' || at.id !== top.id || list.length > 0 && one)) {
        const s = sheet(one), ys = list.map(e => s.beads.find(b => b.l === e.l).y), a = Math.min(...ys) - 30, b = Math.max(...ys) + 60
        if (at.id === one.id && at.mode === 'words') { const c = flight?.to ?? { scroll: reader.scrollTop, start: reading?.start ?? 0 }; if (a + c.start >= c.scroll && b + c.start <= c.scroll + h) return null }
        if (at.id === top.id && at.mode === 'circle') return null   // from afar its bead is on the circle that it lies in
        if (b - a < h - 40) return { id: one.id, mode: 'words', row: list.find(e => s.beads.find(x => x.l === e.l).y - 30 === a)?.l.row, off: Math.max(20, (h - (b - a)) / 3) }
        return { id: one.id, mode: 'sheet' }
      }
      if (at.id === top.id && at.mode === 'circle') return null
      let p = pages[0]; while (!pages.every(q => { for (let x = q; x; x = x.parent) if (x === p) return true; return false })) p = p.parent
      return at.id === p.id && at.mode === 'circle' ? null : { id: p.id, mode: 'circle' }
    })()
    if (wanted) { const back = lit.back ?? { ...at, node: undefined }; go(null, wanted); lit.back = back }
    wake()
  }

  // ---------------------------------------------------------------- what others can do with it

  const api = {
    go(place) { steps = []; const a = parse(place); if (a) go(place); else console.warn(`The picture has no place “${place}”.`) },
    closer, back: out,
    update(project) { given = project; renew(true) },
    colour(page) { const n = nodes.get(page); return n && n !== top ? tones(n)[0] : C.sand[0] },
    show(lines) {
      const asked = Array.isArray(lines) ? lines : []
      if (!asked.length) {
        if (!lit) return
        const back = lit.back; lit = null
        unlight()
        reader.querySelector('.cp-hold')?.classList.remove('cp-dim')
        if (back && nodes.has(back.id)) { const text = back.text; go(null, back); at.text = text }
        return wake()
      }
      if (lit && JSON.stringify(lit.asked) === JSON.stringify(asked)) return
      if (top && w) aim(asked.map(l => ({ page: l.page, line: l.line }))); else later = asked
    },
    light(on) { light = !!on; wake() },
    stand(how) { standing = how && typeof how === 'object' ? how : null; for (const n of nodes.values()) n.key = null; wake() },
  }
  let later = null
  build(); sizes(); dress()
  if (top) { at = { id: top.id, mode: top.kids.length ? 'circle' : 'words' }; if (w && h) { layout(); go('', undefined, true) } }
  const watch = new ResizeObserver(() => { if (!root.isConnected) return; if (sizes() && w && h) { dress(); renew(false); if (later) { aim(later); later = null } } })
  watch.observe(root)
  const change = () => { if (!root.isConnected) return; dress(); if (w && h) renew(false) }
  night.addEventListener('change', change); less.addEventListener('change', () => wake())
  document.fonts?.addEventListener?.('loadingdone', () => { widths.clear(); change() })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake() })
  return api
}
