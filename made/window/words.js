// The words: the pages as one reads them, with a sign at each line and what is proposed written into them.
import { h, sign, SIGNS, stop, moment, dayOf, clock, few, Up, many, withPrice, price, cut, list } from './dom.js'
import { view, go, rename, wayTo, wide, draw, say, unsay, press, doing, failed, absent, lay, close, closing, choose, agree, here } from './app.js'
import { act, get, maybe, copy, pictureAt, forget } from './api.js'
import { known, record, standing, stateOf, wrong } from './model.js'
import { blocks, linesOf, inline, plain, leads, linksOf, changed, withLine, withNew, sha, show } from './text.js'
import { seen, recordOf, makeButton, newRow } from './line.js'
import { step, offer, buildRow, follow } from './work.js'
import { toBench } from './far.js'

const parse = rest => { const m = /^(.*?)(?::(\d+))?$/.exec(rest ?? ''); return { page: m[1], line: m[2] ? Number(m[2]) : null } }
let open = new Set(), form = null, edit = null, done = null, names = new Map(), pictures = new Set()
const branches = new Set(); let sought = ''

// ---- the tree of pages

function tree(k, page) {
  if (!branches.size) branches.add(k.first)
  const words = sought.trim().toLowerCase(), hits = !words ? null : [...k.pages.values()].map(p => ({ p, lines: p.title.toLowerCase().includes(words) ? [] : [...k.lines.values()].filter(l => l.page === p.id && plain(l.text).toLowerCase().includes(words)) })).filter(x => x.lines.length || x.p.title.toLowerCase().includes(words))
  const note = p => { const c = k.under.get(p.id), bad = c.wrong + c.unclear; return [p.draft !== undefined ? h('span.small.quiet', 'not saved') : null, c.could ? h('span.plus', { 'aria-label': `${many(c.could, 'line')} proposed or not made yet` }, '+' + c.could) : null, bad ? h('span.bad', { 'aria-label': `${many(bad, 'line')} that ${bad === 1 ? 'isn’t' : 'aren’t'} true or that nobody could tell` }, sign('not_true'), String(bad)) : null] }
  const to = (id, line) => () => { const f = () => go(wayTo('words', id + (line ? ':' + line : ''))); f() }
  const one = (p, deep) => { const kids = k.inside.get(p.id) ?? [], is = branches.has(p.id); return h('li', { key: p.id, role: 'none' }, h('div.branch', { style: `--deep:${deep}` }, kids.length ? h('button.arrow', { 'aria-expanded': String(is), 'aria-label': `${is ? 'Close' : 'Open'} what belongs to ${p.title}`, onclick: () => { is ? branches.delete(p.id) : branches.add(p.id); redrawTree() } }, h('span', { 'aria-hidden': 'true' }, '›')) : h('span.arrow'), h('button.leaf', { 'aria-current': p.id === page ? 'page' : null, onclick: to(p.id) }, h('span', p.title), note(p))), kids.length && is ? h('ul', kids.map(c => one(c, deep + 1))) : null) }
  const orphans = [...k.pages.values()].filter(p => p.id !== k.first && !p.parent)
  return h('div.tree', { key: 'tree' }, h('input', { type: 'text', enterkeyhint: 'search', placeholder: 'Find a name or a word', 'aria-label': 'Find a page or a word', value: sought, oninput: e => { sought = e.target.value; redrawTree() } }),
    hits ? h('ul.found', { key: 'found' }, hits.length ? hits.slice(0, 60).map(({ p, lines }) => h('li', h('button.leaf', { onclick: to(p.id) }, h('span', p.title), note(p)), lines.slice(0, 4).map(l => h('button.hit', { onclick: to(p.id, l.number) }, cut(plain(l.text), 90))))) : h('li.quiet', 'No page has these words.'))
      : h('ul', { key: 'pages', 'aria-label': 'Pages' }, one(k.pages.get(k.first), 0), orphans.map(p => one(p, 0))))
}
let treeBox = null
const redrawTree = async () => { if (treeBox?.isConnected) { const { children } = await import('./dom.js'); children(treeBox, [tree(await known(), parse(here().rest).page)]) } else draw() }
async function openTree() { const k = await known(); treeBox = h('div', tree(k, parse(here().rest).page)); lay([h('div.row', h('h2', 'Pages'), h('button', { onclick: () => go(wayTo('picture', parse(here().rest).page === k.first ? '' : parse(here().rest).page)) }, 'In the picture'), h('button', { onclick: close, 'aria-label': 'Close' }, '×')), treeBox], { kind: 'side', label: 'Pages', closed: () => { treeBox = null } }) }

// ---- a line, opened

const mini = (key, kind) => form?.key === key && form.kind === kind
const begin = (key, kind, more = {}) => () => { form = mini(key, kind) ? null : { key, kind, text: '', ...more }; draw().then(() => document.querySelector('.mini textarea, .mini input')?.focus()) }
function field(label, words, f, { empty = true, more = null, value = '' } = {}) {
  return h('form.mini', { key: 'mini ' + label, onsubmit: e => { e.preventDefault(); const text = e.target.querySelector('textarea').value.trim(); if (!empty && !text) return say('Write something first.'); doing(e.target.querySelector('.main'), async () => { await f(text); await draw() }) } },
    h('label.field-label', label, h('textarea', { rows: 2, value: form?.text || value, oninput: e => { if (form) form.text = e.target.value } })), h('div.row', h('button.main', { type: 'submit' }, words), h('button', { onclick: () => { form = null; draw() } }, 'Not now'), more))
}
const give = (l, more) => act('answer', { part: l.part, line: l.number, text: l.text, ...more })

function opened(k, l) {
  const key = l.page + ':' + l.number, state = stateOf(l), can = !k.looking && l.part, r = k.records?.get(key), before = k.parts.get(l.part)
  const out = [wrong(l) && !l.firm ? null : h('p', { key: 'state' }, wrong(l) ? null : h('b', state === 'untried' ? 'Nobody has tried this line yet. ' : SIGNS[state][0] + '. '), l.firm ? h('span.quiet', 'It is firm: it has to come out exactly as it is written.') : null)]
  if (l.accepted) out.push(h('p', { key: 'accepted' }, `Accepted: ${stop(l.accepted === true ? 'no reason was written down' : l.accepted)}`))
  if (l.saw && !wrong(l) && state !== 'stale') out.push(h('p', { key: 'saw' }, h('span.quiet', 'What was seen: '), stop(l.saw)))
  if (l.stale) out.push(h('p', { key: 'stale' }, seen(l)))
  if (l.matters) out.push(h('p', { key: 'why' }, h('span.star', '★'), ' It matters most: ', stop(typeof l.matters === 'string' ? l.matters : 'somebody said so')))
  if (l.words) out.push(h('p.quiet', { key: 'words' }, `Said in other words since it was tried. Before: “${plain(l.words)}”`))
  if (l.picture && !pictures.has(l.picture)) out.push(h('img.saw', { key: 'picture', src: pictureAt(l.picture), alt: 'What was seen, as a picture', onerror: () => { pictures.add(l.picture); draw() } }))
  if (l.unmade && l.unmade.was && done?.page !== l.page) out.push(threeWays(k, l, l.unmade.was, l.before))
  out.push(h('details.record-of', { key: 'record' }, h('summary', r?.observations?.length > 1 ? `The record behind it, ${r.observations.length} answers` : 'The record behind it'), recordOf(k, l)))
  if (can) {
    const bad = wrong(l)
    out.push(h('div.row', { key: 'can' }, l.part !== '*' && k.parts.get(l.part)?.built ? h('button', { onclick: () => offer({ kind: 'round', parts: [l.part] }) }, `Build ${k.call(l.part)} again`) : null,
      h('button', { onclick: () => change(k, l) }, 'Change the line'), state !== 'accepted' ? h('button', { onclick: begin(key, 'accept') }, 'Accept it as it is') : null,
      state !== 'true' || l.by !== 'person' ? h('button', { onclick: press(async () => { await give(l, { is: true }); form = null; say('Written down: you say that it is so.'); await draw() }) }, 'This is so') : null, h('button', { onclick: begin(key, 'not') }, 'This isn’t so'),
      h('button', { onclick: l.matters ? press(async () => { await act('matter', { part: l.part, line: l.number, matters: false }); await draw() }) : begin(key, 'matters') }, l.matters ? 'It doesn’t matter that much' : 'It matters most'), h('button', { onclick: () => toBench(l.page, l.number) }, 'On the bench')))
    if (mini(key, 'accept')) out.push(field('Why is it all right as it is?', 'Accept it', async t => { await give(l, { accept: t }); form = null }, { empty: false }))
    if (mini(key, 'matters')) out.push(field('Why does it matter most? One can leave this empty.', 'It matters most', async t => { await act('matter', { part: l.part, line: l.number, matters: true, ...(t ? { why: t } : {}) }); form = null }))
    if (mini(key, 'not')) out.push(field('What did you see?', 'This isn’t so', async t => { await give(l, { is: false, ...(t ? { saw: t } : {}) }); form = { key, kind: 'who', saw: t } }))
    if (mini(key, 'who')) out.push(h('div.mini', { key: 'who' }, h('p', h('b', 'What should change?')), h('div.row', h('button', { onclick: press(async () => { await give(l, { mend: true, ...(form.saw ? { saw: form.saw } : {}) }); form = null; say(`Written down. ${Up(k.call(l.part))} is to be mended: that is the next step.`); await draw() }) }, 'The software should do it'), h('button', { onclick: () => { form = null; change(k, l) } }, 'The words are wrong'))))
  } else if (!k.looking) out.push(h('div.row', { key: 'can' }, h('button', { onclick: () => change(k, l) }, 'Change the line'), h('button', { onclick: () => toBench(l.page, l.number) }, 'On the bench')))
  else out.push(h('div.row', { key: 'can' }, h('button', { onclick: () => toBench(l.page, l.number) }, 'On the bench')))
  return h('div.opened', { key: 'opened' }, out)
}
/** The one thing that is asked when the words of a line have changed. */
function threeWays(k, l, was, answer) {
  const key = l.page + ':' + l.number, chosen = done?.chosen?.[key], tell = async (fits, words) => { if (fits !== null) { if (l.part) await act('same', { part: l.part, line: l.number, ...(fits ? { fits: true } : {}) }) } if (done) done.chosen[key] = words; await draw() }
  if (chosen) return h('p.quiet', { key: 'three' }, chosen)
  return h('div.mini', { key: 'three' }, done?.page === l.page ? null : h('p', h('span.quiet', 'It said before: '), h('s', plain(was))), h('p', h('b', 'What does the change mean?')), h('div.row', h('button', { onclick: press(() => tell(false, 'It means the same, so what was known about it still holds.')) }, 'It means the same'), h('button', { onclick: press(() => tell(null, 'The software should follow. It does so when it is built again.')) }, 'The software should follow'), answer !== true ? h('button', { onclick: press(() => tell(true, 'It says now what the software does, so it only has to be tried.')) }, 'It says now what the software does') : null), h('p.quiet.small', 'Without a choice, the software should follow.'))
}

// ---- what is proposed

const nameOf = c => `p${c.proposal.number}:${c.page}:${c.change.line}:${c.change.was ?? ''}:${c.change.text ?? ''}`
/** Puts a new line into a proposal. `after` is what Asking and doing takes, the number of a line of the page or 0. A line
 * that is only proposed has no number, so `near`, its words, is tried first: then the new one stands right after it. */
async function addAfter(number, line, after, near) {
  const give = after => act('propose', { number, lines: [{ ...line, after }] })
  if (near === null || near === undefined) return give(after)
  try { return await give(near) } catch (error) { if (error.code !== 'bad_input') throw error; return give(after) }
}
/** What a new line can be put after: the number of the line of the page that `c` changes or follows. */
const numberFor = c => c.change.was !== null && c.change.was !== undefined ? c.line ?? c.change.was : c.after ?? c.change.after ?? 0
async function changeProposed(c, text) {
  const p = c.proposal, l = c.change
  if (text === l.text) return
  const more = one => one.for ? { for: one.for } : {}
  // A line is named by its words: its number in a proposal is that of where it would stand, not of a line of the page.
  if (l.was !== null && l.was !== undefined) return act('propose', { number: p.number, lines: [{ page: l.page, was: l.was, text, ...more(l) }] })
  // A new line has no words on the page to be named by, so the new ones are put where the old ones were, and those are taken
  // out. Whatever was to follow the old words follows the same line as they did.
  const follow = p.lines.filter(x => x !== l && x.page === l.page && x.was === null && x.after === l.text)
  if (follow.length) await act('propose', { number: p.number, lines: follow.map(x => ({ page: x.page, after: c.after ?? l.after ?? 0, text: x.text, ...more(x) })) })
  // Where another new line stands right before it, it stays behind that one.
  const before = p.lines.find(x => x !== l && x.page === l.page && x.was === null && x.line === l.line - 1)
  await addAfter(p.number, { page: l.page, text, ...more(l) }, numberFor(c), before?.text ?? (c.after === null ? l.after : null))
  const now = (await get('proposed')).find(x => x.number === p.number)?.lines.find(x => x.page === l.page && x.was === null && x.text === l.text)
  if (now) await act('unpropose', { number: p.number, line: now.line, page: l.page, why: 'Its words were changed.' })
}
function proposedLine(k, c, link) {
  const key = nameOf(c), l = c.change, p = c.proposal, is = open.has(key), gone = l.text === null
  const more = is ? h('div.opened', { key: 'opened' }, h('p.quiet', p.name ? `From “${plain(p.name)}”` : `From proposal ${p.number}`, l.for ? `, for ${[l.for].flat().join(', ')}` : '', '.', l.chosen ? ` The reader chose this by itself: ${stop(l.chosen === true ? 'the ticket left it open' : l.chosen)}` : ''),
    (l.found ?? []).map(f => h('p', h('b', 'It goes against '), h('button.link', { onclick: () => go(wayTo('words', f.page + (f.line ? ':' + f.line : ''))) }, k.title(f.page)), `: ${stop(f.text)}`, f.is ? ` This would settle it: “${plain(typeof f.is === 'string' ? f.is : f.is.text ?? '')}”` : '')),
    (p.clashes ?? []).filter(x => x.line === l.line).map(x => h('p', h('b', `It can’t be true together with proposal ${x.number}`), x.other ? `: “${plain(String(x.other))}”` : '.')), l.saw ? h('p', stop(l.saw)) : null,
    k.looking ? null : h('div.row', { key: 'can' }, h('button', { onclick: begin(key, 'out') }, 'Take it out'), gone ? null : h('button', { onclick: begin(key, 'other', { text: l.text }) }, 'Change the line'), l.was && !gone && !l.same ? h('button', { onclick: press(async () => { await act('propose', { number: p.number, lines: [{ page: l.page, was: l.was, text: l.text, same: true }] }); say('It means the same, so its answer is kept.'); await draw() }) }, 'It means the same') : null, h('button', { onclick: begin(key, 'add') }, 'Add a line')),
    l.same ? h('p.quiet', 'It means the same as before, so its answer goes along.') : null,
    mini(key, 'out') ? field('Why? One can leave this empty.', 'Take it out', async t => { await act('unpropose', { number: p.number, line: l.line, page: l.page, ...(t ? { why: t } : {}) }); form = null; say('It was taken out of the proposal.') }) : null,
    mini(key, 'other') ? field('The line', 'Change it', async t => { await changeProposed(c, t); form = null }, { empty: false, value: l.text }) : null,
    mini(key, 'add') ? field('The new line, which comes after this one', 'Add it', async t => { await addAfter(p.number, { page: l.page, text: t }, numberFor(c), l.was === null ? l.text : null); form = null }, { empty: false }) : null) : null
  return [signButton('proposed', is, l.text ?? l.was, () => flip(key), l.place === 'lost' ? 'The place of this line isn’t clear any more' : null), h('div.own', { onclick: tap(() => flip(key)) }, l.was && l.place === 'lost' ? h('p.was', h('s', inline(l.was, link))) : null, gone ? h('p', h('i', 'This line would go.')) : h('p', inline(l.text, link)), l.place === 'lost' ? h('p.quiet', 'The page has changed since, so this line has to be looked at again.') : null), more]
}

// ---- the page itself

const signButton = (state, is, text, f, label) => h('button.sign', { key: 'sign', class: state, 'aria-expanded': String(is), 'aria-label': `${label ?? SIGNS[state][0]}: ${cut(plain(text), 100)}`, onclick: e => { e.stopPropagation(); f() } }, sign(state))
const tap = f => e => { if (e.target.closest('a,button,input,textarea,summary,select,.opened') || String(getSelection()).length) return; e.stopPropagation(); f() }
function flip(key) { if (open.has(key)) open.delete(key); else open.add(key); if (form?.key === key && !open.has(key)) form = null; draw() }

function pageBody(k, page) {
  const p = k.pages.get(page) ?? { text: '', lines: [] }, byRow = new Map(p.lines.map(l => [l.row, { ...l, ...k.lines.get(`${page}:${l.number}`), row: l.row }])), mine = k.open.flatMap(q => q.lines.filter(l => l.page === page).map(l => ({ proposal: q, change: l, page, ...standing(k, q, l) })))
  const link = linker(k, page), olds = new Map(), after = new Map(), lostOnes = []
  // Each stands by the line of the page that it changes or follows, and those that follow the same one in their own order.
  for (const c of mine.sort((a, b) => (a.change.line ?? 0) - (b.change.line ?? 0))) {
    const old = c.change.was !== null && c.change.was !== undefined, at = old ? c.line : c.after ?? c.head
    if (c.change.place === 'lost' || at === null) lostOnes.push(c)
    else { const map = old ? olds : after; if (!map.has(at)) map.set(at, []); map.get(at).push(c) }
  }
  const news = n => (after.get(n) ?? [])
  function line(l, words, tag, inside, cols) {
    if (olds.has(l.number)) words = Array.isArray(words) && tag === 'tr' ? words.map(w => h('s', w)) : h('s', words)
    const key = `${page}:${l.number}`, state = stateOf(l), is = open.has(key), prop = olds.get(l.number) ?? [], agreed = l.unmade?.proposal, mark = agreed ? 'agreed' : state, mineNow = done?.page === page ? done.list.find(c => c.is === l.text || c.is === linesOf(k.pages.get(page).text).find(x => x.row === l.row)?.text) : null
    const flipIt = () => flip(key), changing = edit?.page === page && edit.kind === 'line' && edit.line === l.number
    const own = changing ? lineEditor(k, l) : [signButton(mark, is, l.text, flipIt), l.matters ? h('button.star', { key: 'star', 'aria-label': `Matters most: ${typeof l.matters === 'string' ? l.matters : ''}`, onclick: e => { e.stopPropagation(); if (!open.has(key)) flipIt() } }, '★') : null]
    const under = changing ? null : [agreed && l.unmade.was ? h('p.was', { key: 'was' }, h('s', plain(l.unmade.was))) : null]
    const below = changing ? null : [wrong(l) ? h('p.seen', { key: 'seen' }, h('b', SIGNS[state][0] + '. '), seen(l)) : null, mineNow ? h('div.after', { key: 'after' }, mineNow.was ? h('p', h('span.quiet', 'It said before: '), h('s', plain(mineNow.was))) : h('p.quiet', 'This line is new.'), h('div.row', h('button', { onclick: press(() => putBack(k, l, mineNow)) }, 'Put it back')), mineNow.had ? threeWays(k, l, mineNow.was, mineNow.answer) : null) : null, is ? opened(k, l) : null]
    const cls = `line ${mark}${is ? ' open' : ''}${prop.length ? ' would' : ''}`, props = prop.map(c => h(tag === 'tr' ? 'div.line.proposed' : 'div.line.proposed', { key: nameOf(c), id: idOf(c) }, proposedLine(k, c, link)))
    if (tag === 'tr') return [h('tr', { key: 'l' + l.number, class: cls, 'data-n': l.number, 'data-row': l.row, onclick: tap(flipIt) }, words.map((w, i) => h('td', i ? null : own, i || changing ? null : under, i && changing ? null : i === 0 && changing ? null : w))), below?.some(Boolean) || props.length ? h('tr.below', { key: 'b' + l.number }, h('td', { colspan: cols }, below, props)) : null]
    const el = h(tag, { key: 'l' + l.number, class: cls, 'data-n': l.number, 'data-row': l.row }, own, under, changing ? null : h('div.own', { key: 'own', onclick: tap(flipIt) }, h('p', words)), below, props, inside)
    return [el]
  }
  const fresh = (n, tag) => news(n).map(c => h(tag, { key: nameOf(c), id: idOf(c), class: 'line proposed' }, proposedLine(k, c, link)))
  const idOf = c => `change-${k.changes.findIndex(x => x.change === c.change)}`
  function each(list) {
    return list.flatMap(b => {
      if (b.kind === 'head') { const under = fresh(b.text.trim(), 'div'); return b.level === 1 && b.row <= 3 ? under : [h(`h${Math.min(6, Math.max(2, b.level))}`, { key: 'h' + b.row, 'data-row': b.row }, inline(b.text, link)), under] }
      if (b.kind === 'code') return [h('pre', { key: 'c' + b.row, tabindex: 0 }, h('code', b.text))]
      if (b.kind === 'rule') return [h('hr', { key: 'r' + b.row })]
      const l = byRow.get(b.row)
      if (b.kind === 'quote') return [l ? line(l, show(b.text, link), 'div') : h('blockquote', { key: 'q' + b.row }, show(b.text, link)), l ? fresh(l.number, 'div') : null]
      if (b.kind === 'text') return [l ? line(l, inline(b.text, link), 'div') : h('p', { key: 'p' + b.row, 'data-row': b.row }, inline(b.text, link)), l ? fresh(l.number, 'div') : null]
      if (b.kind === 'table') { const cols = Math.max(b.head.length, ...b.rows.map(r => r.cells.length)), extra = b.rows.flatMap(r => { const x = byRow.get(r.row); return x ? news(x.number) : [] })
        return [h('div.table', { key: 't' + b.row, class: cols > 5 ? 'many' : '', tabindex: cols > 5 ? 0 : null }, h('table', h('thead', h('tr', b.head.map(c => h('th', inline(c, link))))), h('tbody', b.rows.map(r => { const x = byRow.get(r.row), cells = [...r.cells, ...Array(cols - r.cells.length).fill('')].map(c => inline(c, link)); return x ? line(x, cells, 'tr', null, cols) : h('tr', { key: 'r' + r.row }, cells.map(c => h('td', c))) })))), extra.map(c => h('div.line.proposed', { key: nameOf(c), id: idOf(c) }, proposedLine(k, c, link)))] }
      return [h(b.ordered ? 'ol' : 'ul', { key: 'u' + b.row, start: b.ordered && b.start !== 1 ? b.start : null }, b.items.map(i => { const x = byRow.get(i.row); return [x ? line(x, inline(i.text, link), 'li', each(i.inside)) : h('li', { key: 'i' + i.row, 'data-row': i.row }, inline(i.text, link), each(i.inside)), x ? fresh(x.number, 'li') : null] }))]
    })
  }
  return [lostOnes.map(c => h('div.line.proposed', { key: nameOf(c), id: idOf(c) }, proposedLine(k, c, link))), fresh(0, 'div'), each(blocks(p.text)),
    [...(done?.page === page ? done.list.filter(c => c.is === null) : [])].map((c, i) => h('div.after', { key: 'gone' + i }, h('p', h('span.quiet', 'This line was taken out: '), h('s', plain(c.was))), h('button', { onclick: press(() => putBack(k, null, c)) }, 'Put it back')))]
}
const linker = (k, page) => (words, to) => {
  const t = leads(page, to); if (!t) return h('span', words)
  if (t.out) return h('a', { href: t.out, target: '_blank', rel: 'noopener noreferrer' }, words)
  if (!/\.md$/.test(t.page)) return h('span', words)
  if (!k.pages.has(t.page)) { names.set(t.page, words.map?.(w => w.textContent ?? w).join('') ?? ''); return h('span.nowhere', { title: 'This page isn’t written yet' }, words) }
  return h('a', { href: '#' + encodeURI(wayTo('words', t.page)), onclick: e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); e.stopPropagation(); go(wayTo('words', t.page), { state: t.at ? { at: t.at } : {} }) } }, words)
}

// ---- changing the words

let later = null
function keep(text) { const page = edit.page, base = edit.base; clearTimeout(later); later = setTimeout(() => act('draft', { page, text: text === base ? null : text }).catch(() => {}), 400) }
const wholeText = e => e.kind === 'page' ? e.text : withLine(e.base, e.at, e.text)
export function change(k, l) {
  const p = k.pages.get(l.page), at = linesOf(p.text).find(x => x.row === p.lines.find(y => y.number === l.number)?.row) ?? linesOf(p.text).find(x => x.text === l.text)
  if (!at) return say('This line can’t be changed by itself. Press Edit to change the page.')
  // The field holds the line's own words: not the sign of a quote, nor a quote or code that only belongs to it.
  const words = at.quote ? at.text.replace(/(^| )> ?/g, '$1') : l.text.startsWith(at.text + ' ') ? at.text : l.text
  edit = { kind: 'line', page: l.page, line: l.number, base: p.text, at, text: words }; done = null
  draw().then(() => { const t = document.querySelector('.line-edit textarea'); t?.focus(); t?.setSelectionRange(t.value.length, t.value.length) })
}
const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px' }
function lineEditor(k, l) {
  return h('form.line-edit', { key: 'edit', onsubmit: e => { e.preventDefault(); save(e.submitter) } }, h('textarea', { 'aria-label': 'The words of this line', rows: 2, value: edit.text, made: grow, oninput: e => { edit.text = e.target.value; grow(e.target); keep(wholeText(edit)) }, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(e.target.form.querySelector('.main')) } } }), h('div.row', h('button.main', { type: 'submit' }, 'Save'), h('button', { onclick: cancel }, 'Cancel')))
}
function editor(k, page) {
  return h('div.editor', { key: 'editor' }, h('p.quiet', 'A line that begins with “-” can be tried. “##” makes a heading. ', h('code', '[Prices](prices.md)'), ' leads to another page, and makes it possible to write it.'), edit.note ? h('p', { key: 'note' }, edit.note) : null,
    h('textarea#plain', { 'aria-label': `${k.title(page)}, as plain text`, spellcheck: 'true', value: edit.text, oninput: e => { edit.text = e.target.value; e.target._typed = true; keep(edit.text) } }))
}
/** Where in a text field a row begins, measured with the same text beside it. */
function toRow(t, row) {
  const start = t.value.split('\n').slice(0, Math.max(0, row - 1)).join('\n').length + (row > 1 ? 1 : 0), s = getComputedStyle(t), m = document.createElement('div')
  m.style.cssText = `position:absolute;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;font:${s.font};line-height:${s.lineHeight};width:${t.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)}px`
  m.textContent = t.value.slice(0, start) + '​'; document.body.append(m); const y = m.offsetHeight; m.remove()
  t.focus({ preventScroll: true }); t.setSelectionRange(start, start); t.scrollTop = Math.max(0, y - 80)
}
function reading() { const box = document.querySelector('#main .text'); if (!box) return 1; const top = box.getBoundingClientRect().top; for (const e of box.querySelectorAll('[data-row]')) if (e.getBoundingClientRect().bottom > top + 24) return Number(e.dataset.row); return 1 }
async function editPage(k, page, { text = null, row = null, note = null } = {}) {
  const p = k.pages.get(page), at = row ?? reading()
  edit = { kind: 'page', page, base: p?.text ?? null, text: text ?? p?.draft ?? p?.text ?? `# ${names.get(page) || Up(page.split('/').at(-1).replace(/\.md$/, '').replaceAll('-', ' '))}\n\n`, note }; done = null
  await draw(true); const t = document.getElementById('plain'); if (t) p ? toRow(t, at) : (t.focus(), t.setSelectionRange(t.value.length, t.value.length))
}
export async function putOn(page, after, words, note) {
  const k = await known(), p = k.pages.get(page), all = linesOf(p.text), at = after ? all.find(x => x.row === p.lines.find(l => l.number === after)?.row) : null, base = p.draft ?? p.text, text = withNew(base, p.draft ? null : at, words)
  await act('draft', { page, text }).catch(failed)
  await go(wayTo('words', page)); await editPage(await known(), page, { text, row: text.split('\n').findIndex(r => r.includes(words.split('\n')[0])) + 1, note: note ?? 'The sentence is on the page now, and isn’t saved yet. You can still change it.' })
}
function cancel() {
  const e = edit, was = wholeText(e); clearTimeout(later); edit = null
  if (e.base !== null) act('draft', { page: e.page, text: null }).catch(failed); else act('draft', { page: e.page, text: null }).catch(() => {})
  if (here().query.get('edit')) rename(wayTo('words', here().rest), {})
  // A page that was never there has nothing to show, so one is where the link to it stands.
  const back = e.base === null ? go(wayTo('words', [...(known.last?.pages.values() ?? [])].find(p => linksOf(p.id, p.text).some(l => l.page === e.page))?.id ?? ''), { replace: true }) : draw(e.kind === 'page')
  back.then(() => { if (was !== e.base) say('The change was thrown away.', { key: 'cancelled', more: { text: 'Bring it back', press: async () => { if (parse(here().rest).page !== e.page || here().name !== 'words') await go(wayTo('words', e.page)); edit = e; keep(was); await draw(true) } } }) })
}
const save = button => doing(button, async () => {
  const e = edit, k = await known(), text = wholeText(e)
  if (e.kind === 'line' && !e.text.trim()) return say('A line needs some words. Edit the page to take the line out.')
  if (text === e.base) { edit = null; act('draft', { page: e.page, text: null }).catch(() => {}); return draw(true) }
  clearTimeout(later)
  await put(k, e.page, e.base, text, e)
})
async function put(k, page, base, text, e = null) {
  try { await act('save', { page, text, ...(base !== null ? { was: await sha(base) } : {}) }) } catch (error) {
    if (error.code !== 'changed') throw error
    const theirs = error.text ?? ''
    // If the line that somebody changed is still there as it was, both changes are kept.
    if (e?.kind === 'line') { const there = linesOf(theirs).find(l => l.text === e.at.text); if (there) { say('Somebody else changed this page meanwhile. Both changes are kept.'); return put(k, page, theirs, withLine(theirs, there, e.text), null) } }
    const diff = changed(linesOf(base ?? ''), linesOf(theirs)), mine = changed(linesOf(base ?? ''), linesOf(text)), both = l => h('ul.plain', l.map(c => h('li', c.was ? h('s.quiet', plain(c.was)) : null, ' ', c.is ? plain(c.is) : h('i', 'taken out'))))
    const answer = await choose('Somebody else changed this page meanwhile', [h('h3', 'What they changed'), both(diff), h('h3', 'What you changed'), both(mine), h('p.quiet', 'Neither is lost: the other one stays under “As it was”, or as your change that isn’t saved.')], [{ text: 'Go on editing', value: null }, { text: 'Take theirs', value: 'theirs' }, { text: 'Save mine', value: 'mine', main: true }])
    if (answer === 'mine') return put(k, page, theirs, text, null)
    if (answer === 'theirs') { const old = edit; edit = null; await act('draft', { page, text: null }).catch(() => {}); forget(null); await draw(true); say('Theirs stays.', { more: { text: 'Bring mine back', press: async () => { edit = { kind: 'page', page, base: theirs, text }; keep(text); await draw(true) } } }) }
    return
  }
  const list = changed(linesOf(base ?? ''), linesOf(text)).map(c => { const l = c.was ? [...k.lines.values()].find(x => x.page === page && x.text === c.was) : null; return { ...c, had: !!c.is && !!l && (l.answer !== undefined || !!l.accepted), answer: l?.accepted ? true : l?.answer } })
  const plainly = edit?.kind === 'page'; done = { page, list, chosen: {} }; edit = null; form = null
  act('draft', { page, text: null }).catch(() => {})
  forget(null); unsay('cancelled')
  if (here().query.get('edit') || here().query.get('change')) rename(wayTo('words', here().rest))
  await draw(plainly); say('Saved.')
  const first = document.querySelector('.after'); if (first) bring(first)
}
async function putBack(k, l, c) {
  const p = k.pages.get(c.page ?? done.page), at = l && (linesOf(p.text).find(x => x.row === l.row) ?? linesOf(p.text).find(x => x.text === l.text)), text = l ? withLine(p.text, at, c.was) : withNew(p.text, null, c.was)
  await put(k, p.id, p.text, text, null); done = null; await draw()
}
const bring = e => { const box = e.closest('[data-scroll]'), r = e.getBoundingClientRect(), b = box?.getBoundingClientRect(); if (box && (r.top < b.top + 40 || r.bottom > b.bottom - 40)) box.scrollTop += r.top - b.top - b.height / 4 }

// ---- what a page needs, and what can be done with it

async function needs(k, page) {
  const p = k.pages.get(page); if (!p || k.looking) return []
  const gone = linksOf(page, p.text).filter((l, i, a) => !k.pages.has(l.page) && a.findIndex(x => x.page === l.page) === i); if (!gone.length) return []
  const shelf = await maybe('packs', undefined, [])
  return gone.map(l => { const pack = /(^|\/)packs\/[^/]+\.md$/.test(l.page) ? shelf?.find(x => l.page.endsWith(`packs/${x.name}.md`)) : null; names.set(l.page, l.name)
    return h('button', { key: l.page, onclick: press(async () => { if (pack) await act('draft', { page: l.page, text: pack.text }).catch(() => {}); await go(wayTo('words', l.page)); await editPage(await known(), l.page, { text: pack?.text ?? null, note: pack ? 'This is what the pack says. The file is there once it has been saved.' : 'The page is there once it has been saved.' }) }) }, pack ? `Copy ${pack.title ?? l.name} here` : `Write “${l.name}”`) })
}
async function asItWas(page) {
  const k = await known(), all = await get('versions', { page }), now = k.pages.get(page)?.text ?? '', box = h('div')
  const { children } = await import('./dom.js')
  const paint = v => children(box, v ? [h('button', { key: 'b', onclick: () => paint(null) }, 'All versions'), h('h3', { key: 't' }, `As it was ${moment(v.when)}`), (d => d.length ? h('div', { key: 'd' }, h('p.quiet', 'What was different then:'), h('ul.plain', d.map(c => h('li', c.is ? [h('span.quiet', 'It says now: '), h('s', plain(c.is)), h('br')] : null, c.was ? plain(c.was) : h('i', 'this wasn’t there'))))) : h('p.quiet', { key: 'd' }, 'All its lines are the same as now.'))(changed(linesOf(v.text), linesOf(now))), h('details', { key: 'w' }, h('summary', 'The whole page'), h('div.prose', show(v.text))), k.looking ? null : h('button.main', { key: 'p', onclick: press(async () => { await act('back', { page, when: v.when }); await closing(); await draw(true); say(`The page is as it was ${moment(v.when)}.`) }) }, 'Put this version back')].filter(Boolean)
    : [h('ul.plain', { key: 'l' }, all.length ? all.map(v => h('li', h('button', { onclick: () => paint(v) }, `${Up(moment(v.when))}`, h('span.quiet', { app: ', saved here', git: ', from git', elsewhere: ', changed with another program' }[v.by] ?? '')))) : h('li.quiet', 'No earlier version was saved.'))])
  paint(null); lay([h('h2', `${k.title(page)}, as it was`), box, h('div', { 'data-says': true }), h('div.row.end', h('button', { onclick: close }, 'Close'))], { label: 'As it was' })
}
async function moveIt(page) {
  const k = await known(), hint = h('p.quiet', { role: 'status' }, 'The links that lead to it are changed as well.'), field = h('input', { type: 'text', class: 'mono', value: page, autocapitalize: 'off', spellcheck: 'false' }), sure = h('button.main', 'Look what changes')
  const others = [...k.pages.values()].filter(p => p.id !== page), into = h('select', h('option', { value: '' }, 'nowhere else'), others.map(p => h('option', { value: p.id }, p.title)))
  let tried = null; const reset = () => { tried = null; sure.textContent = 'Look what changes' }
  into.onchange = () => { field.value = into.value ? into.value === k.first ? page.split('/').at(-1) : into.value.replace(/\.md$/, '/') + page.split('/').at(-1) : page; reset() }; field.oninput = reset
  sure.onclick = press(async () => { const to = field.value.trim().replace(/(\.md)?$/, '.md')
    if (tried !== to) { const r = await act('move', { page, to, try: true }); tried = to; hint.textContent = r.changed?.length ? `Links would be changed on ${many(r.changed.length, 'page')}: ${list(r.changed.map(x => k.title(x.page ?? x)))}.` : 'No link leads to it, so nothing else changes.'; sure.textContent = 'Rename it'; return }
    const r = await act('move', { page, to }); await closing(); await go(wayTo('words', to), { replace: true }); say(r.changed?.length ? `It was renamed, and the links were changed on ${list(r.changed.map(x => k.title(x.page ?? x)))}.` : 'It was renamed.') })
  lay([h('h2', `Rename or move ${k.title(page)}`), h('label.field-label', 'Its file', field), h('label.field-label', 'Or move it into', into), hint, h('div', { 'data-says': true }), h('div.row.end', h('button', { onclick: close }, 'Not now'), sure)], { label: 'Rename or move' })
}
async function throwAway(page) {
  const k = await known(), r = await act('remove', { page, try: true })
  if (!await choose(`Throw ${k.title(page)} away?`, [r.changed?.length ? `Links that led to it are changed on ${list(r.changed.map(x => k.title(x.page ?? x)))}.` : 'No link leads to it.', 'It can be had back later.'], [{ text: 'Keep it', value: null }, { text: 'Throw it away', value: true, main: true }])) return
  await act('remove', { page }); await go(wayTo('words', k.pages.get(page)?.parent ?? k.first), { replace: true }); say(`${k.title(page)} was thrown away.${r.changed?.length ? ` The links were changed on ${list(r.changed.map(x => k.title(x.page ?? x)))}.` : ''}`, { more: { text: 'Bring it back', press: async () => { const v = (await get('versions', { page }))[0]; if (v) { await act('back', { page, when: v.when }); await go(wayTo('words', page)) } } } })
}

// ---- from one change to the next

function nextChange(k, at, usual) {
  if (!k.changes.length) return null
  const { page, line } = parse(at.rest), i = at.state.change ?? (line ? k.changes.findIndex(c => c.page === page && c.line === line) : -1)
  const to = i < 0 ? Math.max(0, k.changes.findIndex(c => c.page === page)) : (i + 1) % k.changes.length, c = k.changes[i < 0 ? to : i], p = c.proposal ?? (c.own ? null : k.open[0])
  const hand = k.changes.filter(x => x.own), make = { kind: 'round', parts: [...new Set(hand.map(x => x.own.part).filter(Boolean))] }
  return [h('button', { key: 'next', onclick: () => { const n = k.changes[to]; if (n.proposal) open.add(nameOf(n)); go(wayTo('words', `${n.page}${n.line ? ':' + n.line : ''}`), { state: { change: to } }) } }, `Next change${i >= 0 ? `, ${i + 1} of ${k.changes.length}` : ''}`),
    k.looking ? null : c.proposal || !hand.length ? p ? makeButton(p) : null : h('button.main', { key: 'make', onclick: () => offer(make) }, usual ? withPrice('Make them', usual) : 'Make them')]
}

view('words', {
  crumbs(at, k) { if (!k?.described) return []; const page = parse(at.rest).page || k.first; if (!wide()) return [{ text: page === k.first ? 'Pages' : k.title(page), tree: true, go: openTree }]; return page === k.first ? [] : [...k.up(page).slice(1), page].map(id => ({ text: k.title(id), go: () => go(wayTo('words', id)) })) },
  places: at => !!parse(at.rest).line || at.state.row || at.state.at,
  state: () => ({ open: [...open] }),
  leave() { form = null; done = null; if (edit) { act('draft', { page: edit.page, text: wholeText(edit) === edit.base ? null : wholeText(edit) }).catch(() => {}); edit = null } },
  escape() { if (edit) cancel() },
  async draw(at, { arrived }) {
    const k = await known()
    if (!k.described) { go('/start', { replace: true }); return null }
    let { page, line } = parse(at.rest); page ||= k.first
    if (arrived) {
      if (done && done.page !== page) done = null
      if (edit && edit.page !== page) { act('draft', { page: edit.page, text: wholeText(edit) === edit.base ? null : wholeText(edit) }).catch(() => {}); edit = null }
      open = new Set(at.state.open ?? []); if (line && !at.state.open) { open.add(`${page}:${line}`); for (const c of k.changes) if (c.proposal && c.page === page && c.line === line) open.add(nameOf(c)) }
      const meant = k.changes[at.state.change]; if (meant?.proposal) open.add(nameOf(meant))
      for (const up of k.up(page)) branches.add(up)
    }
    const p = k.pages.get(page), whole = page === k.first
    // A page that only a proposal has is read like any other, with its lines proposed.
    const coming = p ? [] : k.changes.filter(c => c.proposal && c.page === page)
    if (!p && !coming.length && edit?.page !== page) { edit = copy || k.looking ? null : { kind: 'page', page, base: null, text: `# ${names.get(page) || Up(page.split('/').at(-1).replace(/\.md$/, '').replaceAll('-', ' '))}\n\n`, note: 'This page isn’t there yet. It is there once it has been saved.' }; if (!edit) return h('div.page', { 'data-name': 'words', 'data-scroll': true }, h('h1', 'There is no such page'), h('button', { onclick: () => go(wayTo('words', k.first)) }, `To ${k.name}`)) }
    if (arrived && at.query.get('edit') && !edit) { setTimeout(() => editPage(k, page), 0) }
    if (arrived && at.query.get('change') && line && !edit) { const l = k.lines.get(`${page}:${line}`); if (l) setTimeout(() => change(k, l), 0) }
    const [status, extra] = p ? await Promise.all([maybe('status', whole ? undefined : { page }, k.status), needs(k, page)]) : [k.status, []]
    if (!k.records) record(k).then(r => { if (r && here() === at) draw() }); else await record(k)
    const plainly = edit?.kind === 'page', count = p ? k.under.get(page) : null, next = copy ? null : status.next
    const partless = p && !k.pages.get(page).part, stands = p && (partless ? 'No part is made from this page, so only its words can be looked at.' : next?.button ? next.text : count.lines ? !count.tried ? 'Nobody has tried its lines yet.' : `${count.good} of ${count.lines} lines are true${count.wrong ? `, and ${few(count.wrong)} ${count.wrong === 1 ? 'isn’t' : 'aren’t'}` : count.good === count.lines ? '' : ', and nothing is known to be wrong'}.` : 'There is nothing on it yet that can be true or not.')
    const look = k.looking && !copy ? h('p.quiet', { key: 'look' }, 'This project is only for looking. ', h('button', { onclick: press(() => import('./start.js').then(s => s.ownCopy(k))) }, 'Make my own copy')) : null
    const about = plainly ? [h('div.row', { key: 'save' }, h('button.main', { onclick: function () { save(this) } }, 'Save'), h('button', { onclick: cancel }, 'Cancel'))] : [look, h('p.stands', { key: 'stands' }, stands), absent(), next?.button && !partless && !k.looking ? h('button', { key: 'go', class: k.changes.length && wide() ? '' : 'main', onclick: press(() => follow(next.to, k)) }, withPrice(next.button, { usual: next.usual })) : null]
    const draft = p?.draft !== undefined && !edit && p.draft !== p.text ? h('div.card.draft', { key: 'draft' }, h('p', h('b', 'There is a change here that isn’t saved.')), h('div.row', h('button', { onclick: () => editPage(k, page, { text: p.draft, row: Math.max(1, p.draft.split('\n').findIndex((r, i) => r !== p.text.split('\n')[i]) + 1) }) }, 'Go on with it'), h('button', { onclick: press(async () => { const t = p.draft; await act('draft', { page, text: null }); await draw(); say('It was thrown away.', { more: { text: 'Bring it back', press: () => act('draft', { page, text: t }).then(() => draw()) } }) }) }, 'Throw it away'))) : null
    const canEdit = p && !k.looking, edits = canEdit ? h('button', { key: 'edit', onclick: () => editPage(k, page) }, 'Edit') : null
    const find = () => h('button', { key: 'find', onclick: () => import('./more.js').then(m => m.find()) }, 'Find')
    const clear = () => h('button', { key: 'clear', onclick: () => toBench(page) }, 'Is it clear?'), sayIt = k.looking ? null : h('button', { key: 'sayit', onclick: () => import('./say.js').then(s => s.open({ page, line })) }, 'Say it')
    const hands = [...new Set(k.changes.filter(c => c.own).map(c => c.own.part).filter(Boolean))], changes = nextChange(k, at, hands.length && !k.looking ? await maybe('offer', { kind: 'round', parts: hands }, null) : null), kids = k.inside.get(page) ?? [], from = [...k.pages.values()].filter(q => q.id !== page && q.parent !== page && q.id !== p?.parent && (q.links?.includes(page) || linksOf(q.id, q.text).some(l => l.page === page)))
    const ups = k.up(page)
    const text = h('div.text', { key: 'text', 'data-scroll': true, class: plainly ? 'plainly' : '' }, h('article.column', { key: page },
      p && ups.length ? h('nav.where', { key: 'where', 'aria-label': 'Where this page is' }, ups.map((id, i) => [i ? h('span.faint', ' › ') : null, h('button.link', { onclick: () => go(wayTo('words', id)) }, k.title(id))])) : null,
      h('h1', { key: 'title' }, p?.title ?? coming.find(c => c.change.title)?.change.title ?? names.get(page) ?? 'A new page', p?.new ? h('span.new', 'New') : null), wide() ? null : h('div.under', { key: 'under' }, about, !plainly && extra.length ? h('div.row', extra) : null), draft,
      !plainly && (p?.new || p?.lines?.some(l => l.new)) ? newRow(k, { at: { page, line } }) : null,
      plainly ? editor(k, page) : h('div.body', { key: 'body' }, pageBody(k, page)),
      plainly || !p ? null : h('footer.end', { key: 'end' }, k.looking ? null : [buildRow(k, page, { words: true }), h('div.pair', clear(), h('p.quiet', 'Several AIs say what they would make of this page. Where they differ, the words are loose.'))], k.looking ? h('div.row', clear()) : null,
        kids.length ? [h('h2.small-head', 'Opens into'), h('ul.pages', kids.map(q => { const c = k.under.get(q.id); return h('li', h('button', { onclick: () => go(wayTo('words', q.id)) }, h('b', q.title), c.could ? h('span.plus', `${c.could} to come`) : null, c.wrong + c.unclear ? h('span', `${c.wrong + c.unclear} not true or not clear`) : null)) }))] : null,
        from.length ? [h('h2.small-head', 'These pages lead here'), h('ul.pages', from.map(q => h('li', h('button', { onclick: () => go(wayTo('words', q.id)) }, q.title))))] : null,
        canEdit || copy ? h('div.row', { key: 'tools' }, h('button', { onclick: press(() => asItWas(page)) }, 'As it was'), canEdit ? h('button', { onclick: () => moveIt(page) }, 'Rename or move') : null, canEdit && !whole ? h('button', { onclick: press(() => throwAway(page)) }, 'Throw it away') : null) : null)))
    if (wide()) return h('div.words.wide', { 'data-name': 'words' }, h('nav.pages', { key: 'pages', 'aria-label': 'Pages' }, tree(k, page)), text, h('aside.beside', { key: 'beside' }, about, plainly ? null : h('div.col', { key: 'acts' }, edits, extra, p ? clear() : null, find(), sayIt), changes && !plainly ? h('div.col', { key: 'changes' }, changes) : null))
    return h('div.words', { 'data-name': 'words' }, text, h('div.bottom', { key: 'bottom' }, plainly ? about : [changes ? h('div.row', { key: 'changes' }, changes) : null, h('div.row', { key: 'acts' }, h('button', { key: 'back', onclick: () => history.back() }, 'Back'), edits, edits ? clear() : null, find(), sayIt)]))
  },
  after(at, { arrived }) {
    if (!arrived || at.state.scroll !== undefined) return
    const { line } = parse(at.rest), box = document.querySelector('#main .text'); if (!box) return
    let e = null
    if (at.state.change !== undefined) e = document.getElementById('change-' + at.state.change)
    e ??= line ? box.querySelector(`[data-n="${line}"]`) ?? null : null
    if (!e && at.state.row) e = [...box.querySelectorAll('[data-row]')].findLast(x => Number(x.dataset.row) <= at.state.row)
    if (!e && at.state.at) e = [...box.querySelectorAll('h2,h3,h4')].find(x => x.textContent.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-') === at.state.at)
    if (e) { box.scrollTop += e.getBoundingClientRect().top - box.getBoundingClientRect().top - Math.min(120, box.clientHeight / 5); if (line) e.querySelector('.sign')?.focus({ preventScroll: true }) } else box.scrollTop = 0
  },
})
