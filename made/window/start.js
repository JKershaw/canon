// Where somebody begins: an empty folder, loose pages, software without a description, or a folder that has nothing to do with it. And finding another project.
import { h, children, stop, list, moment, dayOf, Up, few } from './dom.js'
import { view, go, wayTo, lay, close, closing, draw, say, press, doing, absent, choose, here } from './app.js'
import { get, maybe, act, ask, reach, forget } from './api.js'
import { known } from './model.js'
import { remember } from './own.js'
import { to } from './log.js'

const CANON = 'https://github.com/JKershaw/canon'
/** Opens a folder, at its picture or at the way that is given. */
const goTo = async (place, way = '/picture') => { const mine = (await maybe('project', undefined, null))?.place; if (place === mine) return go(way); const { address } = await act('visit', { place }); location.assign(reach(address) + encodeURI(way)) }
export const ownCopy = async k => { const name = h('input', { type: 'text', value: k.name.replace(/[^\p{L}\p{N} _-]/gu, ''), autocapitalize: 'off' }); lay([h('h2', 'Make my own copy'), h('p', 'Everything as it is now goes into a new folder in your home folder, and opens there for reading and writing.'), h('label.field-label', 'The name of the folder', name), h('div', { 'data-says': true }), h('div.row.end', h('button', { onclick: close }, 'Not now'), h('button.main', { onclick: press(async () => { const { place } = await act('copy', name.value.trim() ? { name: name.value.trim() } : {}); await closing(); await goTo(place, here().name === 'words' ? wayTo('words', here().rest) : '/picture') }) }, 'Make my own copy'))], { label: 'Make my own copy' }) }

/** The copy to show that came with the package, if there is one. */
let shown
export async function example() {
  shown ??= fetch(new URL('example/project.json', location.href.split('#')[0]), { cache: 'force-cache' }).then(r => r.ok && /json/.test(r.headers.get('content-type') ?? '') ? r.json() : null).then(v => v?.ask?.project ? { day: v.day, revision: v.ask.review?.snapshot?.revision ?? null } : null).catch(() => null)
  const e = await shown
  return e ? h('a.card', { key: 'example', href: 'example/' }, h('b', 'See how Canon stood on itself'), h('span.quiet', `From ${new Date(e.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}${e.revision ? `, revision ${e.revision.slice(0, 12)}` : ''}. It needs no network and starts nothing.`)) : null
}
const itself = projects => { const p = projects.find(x => x.looking && x.place === CANON); return h('button.card', { key: 'itself', onclick: press(() => to(p ?? { name: 'Canon itself', place: CANON }, '/picture')) }, h('b', 'Canon itself'), h('span.quiet', 'Canon’s own description, only for looking.')) }

/** The ways to open something: what is nearby, choosing a folder, and typing. */
async function ways({ first = 99, fresh = true } = {}) {
  const [f, projects, project] = await Promise.all([maybe('folders', {}, { near: [] }), maybe('projects', undefined, []), maybe('project', undefined, {})]), near = (f.near ?? []).filter(n => n.at !== project.place), before = projects.filter(p => !p.looking && p.place !== project.place && !near.some(n => n.at === p.place)), typed = h('input', { type: 'text', class: 'mono', 'aria-label': 'A folder, or the address of a repository', placeholder: 'NAME/PROJECT', autocapitalize: 'off', spellcheck: 'false' })
  const all = [...near.map(n => h('li', { key: n.at }, h('button.card', { onclick: press(() => goTo(n.at)) }, h('b', n.name), h('span.quiet', h('span.mono', n.at), n.changed ? `, changed ${moment(n.changed)}` : '')))), ...before.map(p => h('li', { key: p.place }, h('button.card', { onclick: press(() => to(p, '/picture')) }, h('b', p.name), h('span.quiet', stop(p.how ?? ''), ' ', h('span.mono', p.place)))))]
  return { projects, list: all.slice(0, first), rest: all.slice(first), buttons: h('div.row', { key: 'ways' }, fresh ? h('button', { onclick: () => startNew(f.at ?? project.place) }, 'Start something new') : null, h('button', { onclick: press(chooseFolder) }, 'Choose a folder…')),
    typing: h('form.typing', { key: 'typing', onsubmit: e => { e.preventDefault(); const v = typed.value.trim(); if (!v) return say('Type a folder or an address first.'); doing(e.target.querySelector('button'), () => goTo(v)) } }, h('label.field-label', 'Or type a folder, or the address of a repository', typed), h('button', { type: 'submit' }, 'Open it')) }
}
async function chooseFolder() {
  try { const { place } = await act('choose', {}) ?? {}; if (place) await goTo(place) } catch (error) { if (error.code !== 'not_found') throw error; browse() }
}
/** The folders, in the window's own list, where the computer has none for that. `then` gets the folder that was chosen. */
async function browse(from = null) {
  const box = h('div.folders')
  const show = async at => { const f = await ask('folders', at ? { at } : {}), sep = f.at.includes('\\') ? '\\' : '/', steps = f.at.split(sep).filter(Boolean); let way = f.at.startsWith(sep) ? '' : null
    const crumbs = steps.map(s => { way = way === null ? s : way + sep + s; const w = way; return h('button.link', { onclick: press(() => show(w)) }, s) }), name = h('input', { type: 'text', placeholder: 'Its name', 'aria-label': 'The name of the new folder' }), sorted = [...f.folders].sort((a, b) => !!b.has - !!a.has || !!b.leads - !!a.leads || a.name.localeCompare(b.name))
    children(box, [h('p.where', { key: 'where' }, f.at.startsWith(sep) ? h('button.link', { onclick: press(() => show(sep)) }, 'This computer') : null, crumbs.map(c => [' › ', c])), h('ul.plain.folder-list', { key: f.at, tabindex: 0 }, f.up ? h('li', h('button', { onclick: press(() => show(f.up)) }, '‹ One up')) : null, sorted.map(d => h('li', h('button', { onclick: press(() => show(f.at.replace(/[\\/]$/, '') + sep + d.name)) }, d.name, d.has ? h('b.mark', ' has a description') : d.leads ? h('span.quiet', ' leads to one with a description') : null))), sorted.length ? null : h('li.quiet', 'There is no folder in it.')),
      h('div.row.sticky', { key: 'end' }, h('form.row', { onsubmit: e => { e.preventDefault(); if (!name.value.trim()) return say('Give the new folder a name first.'); doing(e.target.lastElementChild, async () => { const r = await act('folder', { at: f.at, name: name.value.trim() }); await show(r.place) }) } }, name, h('button', { type: 'submit' }, 'New folder')), h('button.main', { onclick: press(async () => { await closing(); await goTo(f.at) }) }, 'Open this one')), h('div', { key: 'says', 'data-says': true })]) }
  lay([h('div.row', h('h2', 'Choose a folder'), h('button', { onclick: close, 'aria-label': 'Close' }, '×')), box], { label: 'Choose a folder' })
  await show(from)
}
function startNew(at) {
  const name = h('input', { type: 'text' })
  lay([h('h2', 'Start something new'), h('label.field-label', 'What it is called', name), h('p.quiet', `A folder of this name is made in ${at}.`), h('div', { 'data-says': true }), h('form.row.end', { onsubmit: e => { e.preventDefault(); if (!name.value.trim()) return say('Give it a name first.'); doing(e.target.lastElementChild, async () => { const { place } = await act('folder', { at, name: name.value.trim() }); await closing(); await goTo(place) }) } }, h('button', { onclick: close }, 'Not now'), h('button.main', { type: 'submit' }, 'Make the folder'))], { label: 'Start something new' }); name.focus()
}
view('open', { crumbs: () => [{ text: 'Open a project', go: () => {} }], async draw() {
  const w = await ways(), ex = await example()
  return h('div.page', { 'data-name': 'open', 'data-scroll': true }, h('h1', 'Open a project'), absent(), w.list.length ? h('ul.plain', { key: 'list' }, w.list) : h('p.quiet', { key: 'list' }, 'No other project was found near here.'), w.buttons, w.typing, h('h2', 'Examples'), h('div.col', { key: 'examples' }, itself(w.projects), ex))
} })

const claude = async () => { const s = await maybe('settings', undefined, null); return h('p', { key: 'claude' }, 'Canon has no account of its own. The work is done by Claude Code, which has its own sign-in.', s && !s.found && !s.workers?.build?.command ? [' It isn’t on this computer yet: get it from ', h('a', { href: 'https://claude.com/claude-code', target: '_blank', rel: 'noopener' }, 'claude.com/claude-code'), ', and start ', h('code', 'claude'), ' once to sign in.'] : null) }
const how = () => h('ol.how', { key: 'how' }, h('li', 'You write down what you want.'), h('li', 'An AI builds it.'), h('li', 'Every line then shows whether it is true.'))
let sentence = ''
/** `first` is what is said before the question, and `hint` after it. */
function asks(question, hint, button, first = null) {
  return h('form.first', { key: 'first', onsubmit: e => { e.preventDefault(); if (!sentence.trim()) return say('Write a sentence first.'); doing(e.target.querySelector('.main'), async () => { const p = await get('project'); await act('new', { sentence: sentence.trim() }); if (p.kind === 'software') remember(p.place); sentence = ''; await go('/picture', { replace: true }) }) } },
    first, h('label', { for: 'first' }, h('h1', question)), hint, h('textarea#first', { rows: 3, value: sentence, oninput: e => { sentence = e.target.value } }), h('button.main', { type: 'submit' }, button))
}
view('start', {
  async draw() {
    const p = await get('project'), wrap = (...inside) => h('div.page.start', { 'data-name': 'start', 'data-scroll': true }, absent(), inside)
    if (p.kind === 'described') { go('/', { replace: true }); return null }
    if (p.kind === 'unclear') return wrap(h('h1', 'Which page is about the whole?'), h('p', 'Several pages could be the first one. Choose the one that says what the whole thing is.'), h('ul.plain', (p.choose ?? []).map(c => { const id = c.page ?? c.id ?? c.file ?? c; return h('li', { key: id }, h('button.card', { onclick: press(async () => { await act('first', { page: id }); await go('/picture', { replace: true }) }) }, h('b', c.title ?? id), h('span.mono.quiet', id))) })))
    if (p.kind === 'loose' && p.loose?.length) { const names = p.loose.map(l => l.title ?? l.file), one = names.length === 1
      return wrap(h('h1', `There ${one ? 'is a page' : 'are pages'} here: ${list(names.length > 6 ? [...names.slice(0, 5), `${few(names.length - 5)} more`] : names)}.`), h('p', one ? 'Is it your description?' : 'Are they your description?'), h('ul.plain.mono', p.loose.map(l => h('li', l.file))), h('button.main', { onclick: press(async () => { await act('new', { pages: true }); await go('/picture', { replace: true }); say('From now on the pages in canon/ are the ones that count. The old ones are still where they were.', { stay: true }) }) }, 'Use them'), h('p.quiet', 'They are copied into ', h('code', 'canon/'), ', with their folders. The old ones stay where they are.'), h('button', { onclick: () => go('/open') }, 'Open another project'), await claude()) }
    if (p.kind === 'software') return wrap(asks('What is this software for, in one sentence?', h('p', { key: 'then' }, 'Your sentence becomes the first page of a description.'), 'Write it down, which costs nothing', h('p', { key: 'safe' }, h('b', 'Nothing that is here will be touched.'), ' There is software in this folder and no description yet.')), h('p', { key: 'on' }, 'How to go on from there: ', h('button.link', { onclick: existing }, 'Existing software'), '.'), h('button', { key: 'open', onclick: () => go('/open') }, 'Open a project'), await claude())
    const w = await ways({ first: 3 }), ex = await example()
    if (p.kind === 'elsewhere') return wrap(h('h1', { key: 't' }, 'Which project?'), w.list.length ? h('ul.plain.near', { key: 'near' }, w.list) : h('p.quiet', { key: 'near' }, 'No project was found near here.'), w.buttons, w.rest.length ? h('details', { key: 'rest' }, h('summary', `${w.rest.length} more`), h('ul.plain', w.rest)) : null, w.typing, how(), h('div.col', { key: 'examples' }, itself(w.projects), ex), await claude())
    return wrap(asks('What would you like to make?', null, 'Write it down, which costs nothing'), h('button', { key: 'open', onclick: () => go('/open') }, 'Open a project'), how(), await claude(), h('div.col', { key: 'examples' }, itself(w.projects), ex))
  },
  after() { document.getElementById('first')?.focus({ preventScroll: true }) },
})
/** How to go on with software that was there before, in a few words, and where the whole page is. */
function existing() {
  lay([h('h2', 'Existing software'), h('ol', ['Ask an AI once for the shortest description that would lead a builder to make the same thing.', 'Build from it. The builder sees the description, and never your software.', 'Use both side by side, and note where they behave differently.', 'Say of each difference whether it is a choice, an accident, or doesn’t matter. A choice becomes a line.', 'Go on until everyday use shows no difference that matters.'].map(t => h('li', t))), h('p.quiet', 'The whole page is in “Canon itself”, under Process.'), h('div', { 'data-says': true }), h('div.row.end', h('button', { onclick: press(() => to({ name: 'Canon itself', place: CANON }, '/words/process/existing.md')) }, 'Read the whole page'), h('button.main', { onclick: close }, 'Close'))], { label: 'Existing software' })
}
