// Everything else about a project: its menu, and the lists that it opens.
import { h, children, many, few, Up, list, stop, moment, dayOf, money, withPrice, price, cut, sign, SIGNS, without, untold } from './dom.js'
import { view, go, wayTo, lay, close, closing, draw, say, press, doing, absent, agree, choose, wide, here, failed } from './app.js'
import { get, maybe, act, ask, copy, forget, pictureAt } from './api.js'
import { known, stateOf, wrong, byMatter, record } from './model.js'
import { inline, plain, show, linesOf, changed, leads } from './text.js'
import { row, openLine, proposal, waiting, newRow } from './line.js'
import { offer, howStands } from './work.js'
import { isOwn } from './own.js'
import { holdUp, isLight, putOut, toBench } from './far.js'

const page = (name, title, ...inside) => h('div.page', { 'data-name': name, 'data-scroll': true }, h('h1', title), absent(), inside)
const crumb = text => () => [{ text, go: () => {} }]
const other = (k, id) => h('button.link', { onclick: () => go(wayTo('words', id)) }, k.title(id))

// ---- the menu

view('menu', { async open(k) {
  const on = here().name === 'words' ? here().rest.replace(/:\d+$/, '') : null
  const box = h('nav.menu', { 'aria-label': `Everything about ${k.name}` }), item = (words, way, note) => h('li', h('button', { onclick: typeof way === 'function' ? way : () => go(way) }, h('span', words), note ? h('span.quiet', note) : null))
  // At a page: its words, or the picture of a page that has no others in it.
  const at = here().name === 'picture' ? /^(.*?\.md)(?=$|[@:])/.exec(here().rest)?.[1] ?? k.first : on, atPage = k.pages.has(at) && (here().name === 'words' || here().name === 'picture' && !k.inside.has(at))
  const stands = p => isOwn(k.project.place) && p.state === 'never_built' ? 'your own is there, and no second one yet' : howStands(p).toLowerCase()
  const parts = () => { const all = [...k.parts.values()]; return all.length === 1 ? [item(k.parts.size > 1 ? 'The parts, and how each stands' : 'The one part, and how it stands', '/parts', stands(all[0]))]
    : all.length ? [item('The parts, and how each stands', '/parts'), h('li', h('ul.sub', all.map(p => item(p.name === '*' ? 'The whole' : k.call(p.name), '/parts', stands(p)))))] : [] }
  const spent = t => !t?.jobs ? null : t.unknown === t.jobs ? 'what it cost isn’t known' : `${money(t.cost)}${without(t.unknown)}`
  const paint = x => children(box, [h('ul', { key: 'l' }, item('Picture', '/picture', null), (k.docked ?? []).map(d => item(`${k.twice(d)}: today’s and the new one`, wayTo('docked', encodeURIComponent(d.part)), null)), !copy && k.status.decide ? item('Yours to decide', '/decide', String(k.status.decide)) : copy && x.decide?.list?.length ? item('What is open for the owner', '/decide', String(x.decide.list.length)) : null, parts(), k.proposals.length ? item('What is proposed', '/proposed', k.open.length ? String(k.open.length) : null) : null,
    item('Is it clear?', async () => { const lit = isLight(); if (!lit && atPage) return toBench(at); await closing(); if (lit) putOut(); else holdUp() }, isLight() ? 'on: press to put it out' : null),
    x.changes?.length ? item('What has changed', '/changes', x.changes[0] ? dayOf(x.changes[0].when ?? new Date()) : null) : null, x.wishes ? item('Wishes, and what could be better', '/wishes', String(x.wishes)) : null, x.tickets?.length ? item('Tickets', '/tickets', String(x.tickets.length)) : null, x.packs?.length ? item('Packs', '/packs') : null, x.jobs?.length || typeof k.status.left === 'number' ? item('Work, and what it cost', '/work', spent(x.costs?.total)) : null, x.explained ? item('What was explained', '/explained', dayOf(x.explained.when)) : null,
    k.looking ? null : item('Have it explained', () => offer({ kind: 'explain' })), k.looking ? null : item('Take stock', '/stock/new'), x.stocks?.list?.length ? item('What was taken stock of before', '/stock', String(x.stocks.list.length)) : null,
    k.looking || !x.git ? null : [item('Send it', send), item('Get the newest', press(bring))], k.looking && !copy ? [item('Get the newest', press(async () => { await act('fetch', {}); await closing(); forget(null); await draw(); say('This is the newest.') })), item('Show another branch', branch)] : null, item('How it stands, in full', '/stands'),
    ...(x.projects ?? []).filter(p => p.place !== k.project.place).slice(0, 8).map(p => item(p.name, press(async () => (await import('./log.js')).to(p, '/picture')), p.looking ? 'only for looking' : 'project'))),
    copy ? null : h('div.menu-end', { key: 'e' }, h('button', { onclick: press(async () => { await act('forget', { place: k.project.place }); await closing(); await go('/'); say(`${k.name} is off the list. Nothing was deleted.`) }) }, 'Take this project off the list'), h('p.quiet.small', 'To take Canon off this computer, type ', h('code', 'canon remove'), '.'))].filter(Boolean))
  paint({}); lay([h('div.row', h('h2', k.name), h('button', { onclick: close, 'aria-label': 'Close' }, '×')), box, h('div', { 'data-says': true })], { kind: 'side', label: `Everything about ${k.name}` })
  const q = (n, i) => maybe(n, i, null), [changes, ideas, said, packs, jobs, explained, stocks, projects, tickets, review, decide, costs] = await Promise.all([q('changes'), q('ideas'), copy ? null : q('said'), q('packs'), q('jobs'), q('explained'), q('stocks'), copy ? null : q('projects'), copy ? null : q('tickets'), q('review'), copy ? q('decide') : null, q('costs')])
  paint({ changes, wishes: (ideas ?? []).filter(i => i.state === 'kept').length + (said ?? []).filter(s => s.state === 'waiting').length, packs, jobs, explained, stocks, projects, tickets, decide, costs, git: !!review?.snapshot?.revision })
} })
function send() {
  const area = h('textarea', { rows: 2 })
  lay([h('h2', 'Send it'), h('p', 'The pages, what was built and what is known about it go into one commit, on a branch of its own. It is never the one that people get the software from.'), h('label.field-label', 'What has changed, in a few words', area), h('div', { 'data-says': true }), h('div.row.end', h('button', { onclick: close }, 'Not now'), h('button.main', { onclick: press(async () => { if (!area.value.trim()) return say('Write in a few words what has changed.'); const r = await act('send', { what: area.value.trim() }); await closing()
    lay([h('h2', 'It was sent'), h('p', 'It is on the branch ', h('code', r.branch), r.holds ? `, with ${typeof r.holds === 'string' ? r.holds : Array.isArray(r.holds) ? list(r.holds.slice(0, 6)) : many(r.holds, 'file')}` : '', '. Others, and your own other computers, get it only after that branch was taken in.'), r.address ? h('p', h('a', { href: /^https:\/\//.test(r.address) ? r.address : null, target: '_blank', rel: 'noopener' }, 'Take it in there')) : null, h('div.row.end', h('button.main', { onclick: close }, 'Close'))], { label: 'It was sent' }) }) }, 'Send it'))], { label: 'Send it' })
}
async function bring() { const r = await act('bring', {}), n = x => Array.isArray(x) ? x.length : x ?? 0; await closing(); await draw(true); say(n(r.pages) || n(r.lines) ? `${Up(many(n(r.lines), 'line'))} on ${many(n(r.pages), 'page')} ${n(r.lines) === 1 ? 'has' : 'have'} changed.${n(r.parts) ? ` To be built now: ${Array.isArray(r.parts) ? list(r.parts) : r.parts}.` : ''}` : 'There was nothing newer.') }
function branch() { const i = h('input', { type: 'text', class: 'mono', autocapitalize: 'off', spellcheck: 'false' }); lay([h('h2', 'Show another branch'), h('label.field-label', 'Its name', i), h('div', { 'data-says': true }), h('div.row.end', h('button', { onclick: close }, 'Not now'), h('button.main', { onclick: press(async () => { const p = await get('project'), { address } = await act('visit', { place: p.place, branch: i.value.trim() }); location.assign((await import('./api.js')).reach(address) + '/picture') }) }, 'Show it'))], { label: 'Show another branch' }) }

// ---- finding

export async function find() {
  const k = await known(), box = h('div.tree'), field = h('input', { type: 'text', enterkeyhint: 'search', placeholder: 'Some words', 'aria-label': 'Find lines that have certain words' }), lit = await import('./far.js')
  let timer
  const how = id => { const c = k.under.get(id); return c.wrong ? 'not_true' : c.unclear ? 'cannot_tell' : c.stale ? 'stale' : !c.tried ? 'untried' : c.good === c.lines ? 'true' : 'changed' }
  const words = { not_true: 'something isn’t true', cannot_tell: 'nobody could tell something', stale: 'something is out of date', untried: 'nobody has tried it', true: 'all of it is true', changed: 'not all of it was tried' }
  const branchOf = p => h('li', h('button.leaf', { onclick: () => go(wayTo('words', p.id)) }, h('span.at', { role: 'img', 'aria-label': words[how(p.id)] }, how(p.id) === 'changed' ? null : sign(how(p.id))), h('span', p.title), h('span.quiet.small', words[how(p.id)])), (k.inside.get(p.id) ?? []).length ? h('ul', k.inside.get(p.id).map(branchOf)) : null)
  const whole = () => children(box, [h('ul', { key: 'tree' }, branchOf(k.pages.get(k.first)))])
  field.oninput = () => { clearTimeout(timer); timer = setTimeout(async () => { const w = field.value.trim(); if (!w) { lit.shine(null); return whole() } const hits = await ask('find', { words: w }).catch(() => []); lit.shine(hits)
    children(box, [h('p.quiet', { key: 'n', role: 'status' }, hits.length ? `${Up(few(hits.length))} ${hits.length === 1 ? 'line has' : 'lines have'} these words.` : 'No line has these words.'), h('ul.plain', { key: 'hits' }, hits.slice(0, 80).map(x => h('li', h('button.hit', { onclick: () => go(wayTo('words', `${x.page}:${x.line}`)) }, h('span', cut(plain(x.text), 160)), h('span.quiet', ` ${k.title(x.page)}`)))))]) }, 200) }
  whole(); lay([h('div.row', h('h2', 'Find'), h('button', { onclick: close, 'aria-label': 'Close' }, '×')), field, box], { kind: 'side clear', label: 'Find', closed: () => draw() }); field.focus()
}

// ---- what is the owner's to decide

let at = null, own = null, edits = {}, beyond = false
view('decide', {
  crumbs: crumb('Yours to decide'),
  leave() { at = own = null; edits = {}; beyond = false },
  async draw(to, { arrived }) {
    const k = await known(), d = await get('decide'), all = d.list ?? []
    if (arrived && to.rest) at = Number(to.rest)
    const openOnes = all.filter(i => !['settled', 'dropped'].includes(i.state)), now = openOnes.find(i => i.number === at) ?? openOnes[0], waits = [...d.waits ?? []], decided = [...(d.by_builders ?? d.more ?? []).map(x => ({ ...x, whose: 'Whoever built it' })), ...(d.by_canon ?? []).map(x => ({ ...x, whose: 'Canon' }))]
    if (!copy && !k.looking) act('looked', {}).catch(() => {})
    return page('decide', copy ? 'What is open for the owner' : 'Yours to decide', d.happened?.length ? h('section.happened', { key: 'happened' }, [d.happened].flat().map(s => h('p', stop(s)))) : null,
      openOnes.length ? null : h('p', { key: 'none' }, 'Nothing waits for you.'),
      openOnes.map(i => i === now ? question(k, i) : h('button.card.turned', { key: i.number, onclick: () => { at = i.number; own = null; edits = {}; draw().then(() => document.querySelector('.question')?.scrollIntoView({ block: 'nearest' })) } }, plain(i.text), i.state === 'later' ? h('span.quiet', ' Left for later.') : null)),
      waits.length ? h('div', { key: 'waits' }, h('button.link', { 'aria-expanded': String(beyond), onclick: () => { beyond = !beyond; draw() } }, `${Up(few(waits.length))} more ${waits.length === 1 ? 'waits' : 'wait'} below these.`), beyond ? h('ul.plain', waits.map(i => h('li', plain(i.text ?? i.asked ?? '')))) : null) : null,
      decided.length ? h('details', { key: 'decided' }, h('summary', `${Up(few(decided.length))} ${decided.length === 1 ? 'thing was' : 'things were'} decided for you`), h('ul.plain', decided.map(x => mine(k, x)))) : null)
  },
})
const changesOf = (k, i, a) => (a.changes ?? []).map((c, n) => { const id = `${i.number}${a.letter}${n}`; return h('div.pairs', h('p.quiet', k.pages.has(c.page) ? ['On ', other(k, c.page), ':'] : `On ${c.page}:`), c.old ? h('p.was', h('s', plain(c.old))) : null, copy ? h('p', plain(c.new ?? 'It goes.')) : h('label.field-label', c.new === null ? 'This line would go' : 'The new words, which you can change', c.new === null ? null : h('textarea', { rows: 2, value: edits[id] ?? c.new, oninput: e => { edits[id] = e.target.value } }))) })
const CAME = { keep: 'The page says now what the software does already.', right: 'Written down: you say that it is so.', change: 'The page wants something new now, and the software has to follow. Nothing was started.', build: 'Only the software is wrong. It is mended when it is built again, and nothing was started.', use: 'That build is in use now.', any: 'Written down: it makes no difference, so whoever builds next may choose.', accept: 'It is accepted as it is.', nothing: 'Written down. No page was changed.' }
function question(k, i) {
  const say1 = a => press(async () => {
    const changes = a?.changes?.length ? a.changes.map((c, n) => ({ ...c, new: edits[`${i.number}${a.letter}${n}`] ?? c.new })) : null
    const r = await agree('decide', { number: i.number, answer: a?.letter ?? own.trim(), ...(changes ? { changes } : {}) }); if (r === null) return
    at = null; own = null; edits = {}; forget(null); await draw(); say(r?.says ?? CAME[a?.does] ?? 'Written down.'); const q = document.querySelector('.question'), b = document.querySelector('#main .page'); if (q && b) b.scrollTop += q.getBoundingClientRect().top - b.getBoundingClientRect().top - 16
  })
  const put = answer => press(async () => { await act('decide', { number: i.number, answer }); at = null; await draw(); say(answer === 'later' ? 'Left for later.' : 'Thrown away. It isn’t asked again.') })
  return h('section.card.question', { key: i.number }, h('h2', plain(i.text)), i.seen ? h('p', h('span.quiet', 'What was seen: '), stop(i.seen)) : null, i.picture ? h('img.saw', { src: pictureAt(i.picture), alt: 'What was seen, as a picture' }) : null,
    i.about?.length ? h('p.quiet', 'It is about: ', i.about.map((a, n) => [n ? ', ' : '', k.pages.has(a.page) ? h('button.link', { onclick: () => { const l = [...k.lines.values()].find(x => x.page === a.page && (x.text === a.line || x.number === a.line)); go(wayTo('words', a.page + (l ? ':' + l.number : ''))) } }, a.text || typeof a.line === 'string' ? `“${cut(plain(a.text ?? a.line), 70)}”` : k.title(a.page)) : a.page])) : null,
    h('ul.plain.answers', (i.answers ?? []).map(a => h('li', { key: a.letter, class: a.letter === i.recommended ? 'recommended' : '' }, copy || k.looking ? h('p', h('b', `${a.letter}. `), a.text) : h('button', { onclick: say1(a), class: a.letter === i.recommended ? 'main' : '' }, a.text), a.letter === i.recommended ? h('p', h('b', 'Recommended. '), stop(i.reason ?? '')) : null, a.changes?.length ? changesOf(k, i, a) : h('p.quiet.small', 'This changes no page.')))),
    i.recommended ? null : h('p.quiet', 'Nobody has gone through this yet, so there is no recommendation.'), i.continues || i.by_itself ? h('p.quiet', { key: 'else' }, h('b', 'If nobody answers: '), stop(i.continues ?? 'the rest goes on'), i.by_itself ? ` Canon takes what it recommends ${/^\d/.test(dayOf(i.by_itself)) ? 'on ' : ''}${dayOf(i.by_itself)}.` : ' Canon doesn’t decide this by itself.') : null,
    copy || k.looking ? null : [h('form.mini', { key: 'own', onsubmit: e => { e.preventDefault(); if (!own?.trim()) return say('Write something first.'); say1(null).call(e.target.querySelector('button'), e) } }, h('label.field-label', 'Or in your own words', h('textarea', { rows: 1, value: own ?? '', oninput: e => { own = e.target.value } })), h('button', { type: 'submit' }, 'Answer with this')), h('div.row', { key: 'put' }, h('button', { onclick: put('later') }, 'Leave it for later'), h('button', { onclick: put('drop') }, 'Throw it away'))])
}
function mine(k, x) {
  const tell = answer => press(async () => { await act('decide', { number: x.number, answer }); await draw(); say(answer === 'keep' ? 'It stays so.' : answer === 'any' ? 'Whoever builds next may choose.' : 'Written down.') }), area = h('textarea', { rows: 1 })
  return h('li.card', { key: 'd' + x.number }, h('p', h('b', stop(x.asked ?? x.text ?? ''))), h('p', stop(x.decided ?? '')), h('p.quiet', `${x.whose} chose this${x.part && x.part !== '*' ? `, in ${k.call(x.part)}` : ''}. ${stop(x.why ?? '')}`), x.answer ? h('p.quiet', `Your answer: ${stop(x.answer === 'keep' ? 'keep it' : x.answer === 'any' ? 'it makes no difference' : x.answer)}`) : copy || k.looking || x.number == null ? null : h('div', h('div.row', h('button', { onclick: tell('keep') }, 'Keep it like that'), h('button', { onclick: tell('any') }, 'It makes no difference')), h('details', h('summary', 'Something else'), h('label.field-label', 'What you want instead', area), h('button', { onclick: press(() => area.value.trim() ? tell(area.value.trim()).call(null, new Event('x')) : say('Write something first.')) }, 'I want this'))))
}

// ---- what is proposed, and tickets

view('proposed', { crumbs: crumb('What is proposed'), async draw() { const k = await known(); return page('proposed', 'What is proposed', k.proposals.length ? k.proposals.map((p, i) => proposal(k, p, { main: i === 0, full: true })) : h('p', 'Nothing is proposed.')) } })
const TICKET = { proposed: 'proposed', making: 'being made', done: 'done', back: 'back to you' }
view('tickets', { crumbs: crumb('Tickets'), async draw() { const k = await known(), all = await maybe('tickets', undefined, []); return page('tickets', 'Tickets', h('ul.plain', all.map(t => h('li.card', { key: t.id }, h('p', h('b', t.title ?? t.id), h('span.quiet', `, ${TICKET[t.state] ?? t.state}`)), t.question ? h('p', stop(t.question)) : null, (t.lines ?? []).map(l => h('p', h('button.link', { onclick: () => openLine({ page: l.page, number: l.line }) }, cut(plain(l.text), 120)), l.saw ? h('span.quiet', ' ' + stop(l.saw)) : null)))))) } })

// ---- what has changed

view('changes', { crumbs: crumb('What has changed'), async draw() {
  const k = await known(), all = await get('changes')
  const nameOf = c => typeof c.what === 'string' && c.what ? c.what.split('\n')[0] : c.id === null ? 'Not in git yet' : 'Saved'
  return page('changes', 'What has changed', newRow(k),
    all.length ? h('ul.plain', all.map((c, i) => h('li', { key: String(c.id ?? 'now') + i }, h('details.change', h('summary', h('b', nameOf(c)), h('span.quiet', `, ${c.when ? moment(c.when) : 'just now'}`)), (c.pages ?? []).map(p => h('div', h('p', k.pages.has(p.page) ? other(k, p.page) : p.page), h('ul.plain', (p.lines ?? []).map(l => h('li', l.was ? h('p.was', h('s', words(l.was, l.is))) : null, l.is ? h('p', words(l.is, l.was)) : h('p.quiet', 'It was taken out.')))))), c.made ? h('p.quiet', 'What was built changed as well.') : null)))) : h('p', 'Nothing has changed yet.'))
} })
/** A line with the words marked that the other one doesn't have. */
function words(a, b) { a = plain(a); if (!b) return a; const has = new Set(plain(b).split(/\s+/)), out = []; for (const w of a.split(/(\s+)/)) out.push(!w.trim() || has.has(w) ? w : h('mark', w)); return out }

// ---- wishes, and what could be better

view('wishes', { crumbs: crumb('Wishes'), async draw() {
  const k = await known(), [ideas, said] = await Promise.all([maybe('ideas', undefined, []), copy ? [] : maybe('said', undefined, [])]), kept = ideas.filter(i => i.state === 'kept'), waits = said.filter(s => s.state === 'waiting'), on = said.filter(s => ['to_decide', 'to_build'].includes(s.state)), pick = new Set()
  const box = h('ul.plain', { key: 'said' }, waits.map(s => h('li.card', { key: s.number }, h('label.check', h('input', { type: 'checkbox', onchange: e => { e.target.checked ? pick.add(s.number) : pick.delete(s.number) } }), h('span', s.text)), s.picture ? h('img.thumb', { src: pictureAt(s.picture), alt: 'The picture that came with it' }) : null, h('p.quiet', `You said this ${moment(s.when)}.`), h('div.row', h('button', { onclick: () => offer({ kind: 'say', said: [s.number] }) }, 'Take it up'), h('button', { onclick: press(async () => { await act('say', { number: s.number, state: 'settled' }); await draw() }) }, 'It is settled')))))
  return page('wishes', 'Wishes, and what could be better', h('p.quiet', 'Nothing waits for these.'), waits.length ? [h('h2', 'Kept for later'), box, waits.length > 1 && !k.looking ? h('button', { key: 'some', onclick: () => pick.size ? offer({ kind: 'say', said: [...pick] }) : say('Choose one or more of them first.') }, 'Take up the chosen ones together') : null] : null,
    on.length ? [h('h2', 'What you said, and isn’t settled yet'), h('ul.plain', on.map(s => h('li', { key: 'o' + s.number }, h('p', s.text), h('div.row', s.about?.page ? other(k, s.about.page) : null, copy ? null : h('button', { onclick: press(async () => { await act('say', { number: s.number, state: 'settled' }); await draw() }) }, 'It is settled')))))] : null,
    kept.length ? [h('h2', 'Could be better'), h('ul.plain', kept.map(i => h('li.card', { key: 'i' + i.number }, h('p', stop(i.text)), h('p.quiet', i.page && k.pages.has(i.page) ? [other(k, i.page), ', '] : '', moment(i.when)), k.looking ? null : h('div.row', h('button', { onclick: () => offer({ kind: 'say', text: i.text }) }, 'Take it up'), h('button', { onclick: press(async () => { await act('idea', { number: i.number, state: 'dropped' }); await draw() }) }, 'Drop it')))))] : null, !waits.length && !on.length && !kept.length ? h('p', 'Nothing was kept.') : null)
} })

// ---- packs

view('packs', { crumbs: crumb('Packs'), async draw(at) {
  const k = await known(), all = await get('packs'), one = at.rest && all.find(p => p.name === at.rest)
  if (one) { const full = (await maybe('packs', { name: one.name }, [one]))[0] ?? one, id = `packs/${one.name}.md`, here = k.pages.has(id), parts = [...k.parts.keys()].filter(p => p !== '*'), users = new Set(full.used_by?.map(u => k.pages.get(u)?.part).filter(Boolean)), pick = h('select', parts.map(p => h('option', { value: p }, k.call(p)))), change = more => press(async () => { await act('pack', { name: one.name, ...more }); await draw(); say('Done.') })
    return page('packs', full.title ?? one.name, h('p', full.about), full.from ? h('p.quiet', `From ${full.from}.`) : null, full.made_with?.length ? h('p', 'It leads to ', full.made_with.map((m, i) => [i ? ', ' : '', h('button.link', { onclick: () => go(wayTo('packs', m)) }, all.find(p => p.name === m)?.title ?? m)]), '.') : null,
      full.used_by?.length ? h('p', 'It is used by ', full.used_by.map((u, i) => [i ? ', ' : '', k.pages.has(u) ? other(k, u) : u]), '.') : h('p.quiet', full.chosen ? 'A builder chose it, and no page names it.' : 'No page names it.'), users.size ? h('p.quiet', `If it changes, ${many(users.size, 'part')} would have to be built again.`) : null,
      full.newer ? h('div.card', h('p', h('b', 'It has changed where it came from.')), (full.different ?? []).map(d => h('div', d.was ? h('p.was', h('s', plain(d.was))) : null, d.is ? h('p', plain(d.is)) : null)), k.looking ? null : h('button', { onclick: change({ update: true }) }, 'Take it over')) : null,
      k.looking || !parts.length ? null : h('div.row', parts.length > 1 ? h('label.field-label', 'For', pick) : null, h('button', { onclick: press(() => change({ parts: [pick.value || parts[0]], keep: true }).call(null, new Event('x'))) }, 'Keep it'), h('button', { onclick: press(() => change({ parts: [pick.value || parts[0]], keep: false }).call(null, new Event('x'))) }, 'Not wanted')), here ? h('button', { onclick: () => go(wayTo('words', id)) }, 'Open its page') : null, h('div.prose', show(full.text ?? ''))) }
  const used = all.filter(p => p.used_by?.length || p.chosen), rest = all.filter(p => !used.includes(p)), li = p => h('li', { key: p.name }, h('button.card', { onclick: () => go(wayTo('packs', p.name)) }, h('b', p.title ?? p.name), h('span', p.about), h('span.quiet', p.newer ? 'It has changed where it came from.' : p.chosen ? 'A builder chose it.' : '')))
  const name = h('input', { type: 'text', autocapitalize: 'off' }), from = h('input', { type: 'text', class: 'mono', autocapitalize: 'off', spellcheck: 'false' })
  return page('packs', 'Packs', h('p.quiet', 'A pack is a page that many projects can reuse.'), used.length ? [h('h2', 'Used here'), h('ul.plain', used.map(li))] : null, rest.length ? [h('h2', used.length ? 'Others on the shelf' : 'On the shelf'), h('ul.plain', rest.map(li))] : null, k.looking ? null : h('details', { key: 'from' }, h('summary', 'Take one from another project'), h('p.quiet', 'A pack tells an AI what to do on this computer, so read it before you use it.'), h('label.field-label', 'Its name', name), h('label.field-label', 'The folder or the address of the repository', from), h('button', { onclick: press(async () => { await act('pack', { name: name.value.trim(), from: from.value.trim() }); await go(wayTo('packs', name.value.trim())) }) }, 'Show it')))
} })

// ---- explained, and taking stock

view('explained', { crumbs: crumb('What was explained'), async draw() { const k = await known(), e = await maybe('explained', undefined, null); return page('explained', `${k.name}, explained`, e ? [h('p.quiet', `By an AI, ${moment(e.when)}.`), h('div.prose', show(e.text))] : h('p', 'Nobody has explained it yet.'), k.looking && copy ? null : h('button', { onclick: () => offer({ kind: 'explain' }) }, 'Have it explained again')) } })
const text = x => Array.isArray(x) ? x.map(y => stop(typeof y === 'string' ? y : y.text ?? '')).join('\n') : String(x ?? '')
const PARTS = [['can', 'What one can do with it'], ['wrong', 'What is wrong'], ['unknown', 'What nobody knows'], ['why', 'Why that is all right']]
let stock = null, side = []
view('stock', { crumbs: () => [{ text: 'Taken stock', go: () => go('/stock') }], leave() { side = [] }, async draw(at) {
  const k = await known(), s = await get('stocks'), all = s.list ?? [], costs = await maybe('costs', undefined, null)
  const quiet = (since, until) => untold((costs?.jobs ?? []).filter(j => (!since || j.ended > since) && (!until || j.ended <= until)))
  const span = x => quiet(all.filter(y => y.when < x.when).map(y => y.when).sort().at(-1), x.when)
  if (at.rest === 'new' && !k.looking) { const n = s.next ?? {}; stock ??= { name: '', ...Object.fromEntries(PARTS.map(([key]) => [key, text(n[key])])) }
    return page('stock', 'Take stock', h('p.quiet', 'This closes a version, so that you know what you have. It costs nothing, and changes neither the pages nor what is in use. You can change every word.'), typeof n.cost === 'number' ? h('p', `It cost ${money(n.cost)} since the last time${without(quiet(all.map(y => y.when).sort().at(-1)))}.`) : null, h('form', { onsubmit: e => { e.preventDefault(); if (!stock.name.trim()) return say('Give it a name first, such as 1.0.'); doing(e.target.querySelector('.main'), async () => { const r = await act('stock', { ...stock, name: stock.name.trim() }); stock = null; await go('/stock', { replace: true }); say(`It is kept${r?.number ? ` as number ${r.number}` : ''}.`) }) } }, h('label.field-label', 'Its name, such as 1.0', h('input', { type: 'text', value: stock.name, oninput: e => { stock.name = e.target.value } })), PARTS.map(([key, words]) => h('label.field-label', words, h('textarea', { rows: 3, value: stock[key], oninput: e => { stock[key] = e.target.value } }))), h('button.main', { type: 'submit' }, 'Take stock'))) }
  const open = x => (x.open ?? []).map(o => `${o.page}\n${o.text ?? o.line}`), one = x => h('section.card', { key: x.number }, h('h2', x.name ?? `Number ${x.number}`), h('p.quiet', `${Up(moment(x.when))}${typeof x.cost === 'number' ? `. It cost ${money(x.cost)} since the time before${without(span(x))}` : ''}.`), PARTS.map(([key, words]) => text(x[key]).trim() ? [h('h3', words), text(x[key]).split('\n').map(t => h('p', t))] : null), h('div.row', k.looking ? null : h('button', { onclick: press(async () => { const r = await agree('use', { stock: x.number, pages: true }); if (r) { say(`${x.name} is in use again, with its pages.`); await draw() } }) }, 'Put this version back'), all.length > 1 ? h('label.check', h('input', { type: 'checkbox', checked: side.includes(x.number), onchange: e => { side = e.target.checked ? [...side, x.number].slice(-2) : side.filter(n => n !== x.number); draw() } }), 'Beside another one') : null))
  const two = side.map(n => all.find(x => x.number === n)).filter(Boolean).sort((a, b) => a.when < b.when ? -1 : 1), c = two.length === 2 ? await maybe('compare', { from: `stock:${two[0].number}`, to: `stock:${two[1].number}` }, null) : null
  return page('stock', 'What was taken stock of', two.length === 2 ? h('section', { key: 'two' }, h('h2', `${two[0].name} beside ${two[1].name}`), became(k, c, two, open, span(two[1])), h('div.two-sides', two.map(x => h('div', h('h3', x.name), PARTS.map(([key, w]) => text(x[key]).trim() ? [h('h4', w), h('p', text(x[key]))] : null))))) : null, all.length ? all.map(one) : h('p', 'Nobody has taken stock yet.'), k.looking ? null : h('button', { key: 'new', onclick: () => go('/stock/new') }, 'Take stock'))
} })
function became(k, c, two, open, unknown) {
  const works = x => ['works', 'true', 'yes', 'accepted'].includes(x), b = c?.behaviour ?? [], good = b.filter(x => works(x.is) && !works(x.was)), bad = b.filter(x => works(x.was) && !works(x.is)), li = l => h('ul.plain', l.map(x => h('li', h('button.link', { onclick: () => { const m = /^(.*):(\d+)$/.exec(x.ref), r = [...k.records?.values() ?? []].find(y => y.ref === x.ref); if (r) openLine(r) } }, plain(x.text ?? [...k.records?.values() ?? []].find(y => y.ref === x.ref)?.text ?? x.ref)))))
  return h('div', good.length ? [h('h3', 'What became true in between'), li(good)] : null, bad.length ? [h('h3', 'What stopped being true'), li(bad)] : null, !good.length && !bad.length ? h('p', 'No line became true or stopped being true in between, as far as somebody has tried them.') : null, typeof two[1].cost === 'number' ? h('p', `It cost ${money(two[1].cost)}${without(unknown)}.`) : null)
}
export function day() {
  const i = h('input', { type: 'date', max: new Date().toISOString().slice(0, 10) })
  lay([h('h2', 'As it was on a day'), h('p', 'The pages and the software of that day are put back together, as long as those builds are still kept.'), h('label.field-label', 'The day', i), h('div', { 'data-says': true }), h('div.row.end', h('button', { onclick: close }, 'Not now'), h('button.main', { onclick: press(async () => { if (!i.value) return say('Choose a day first.'); const day = i.value, r = await agree('use', { day, pages: true }); if (!r) return; await closing(); await draw(true); say(`Everything is as it was at the end of ${new Date(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.`) }) }, 'Put it back'))], { label: 'As it was on a day' })
}
