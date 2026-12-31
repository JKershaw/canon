// Having it made: what it would cost and the yes, the work that is going on, and what one does after a build.
import { h, morph, children, many, few, Up, list, stop, money, price, withPrice, minutes, moment, since, dayOf, clock, kept, cut, ago, without, untold } from './dom.js'
import { view, go, wayTo, lay, close, closing, covered, draw, say, doing, press, failed, cost, agree, visit, absent, choose, wide, here } from './app.js'
import { ask, get, maybe, act, forget, copy } from './api.js'
import { known, stateOf, wrong } from './model.js'
import { isOwn, untried, thereAlready } from './own.js'
import { show, plain } from './text.js'
import { row, openLine } from './line.js'

const DOING = { build: 'being built', check: 'being tried', read: 'being read', sort: 'being gone through', say: 'Taking in what you said', take: 'Taking in the tickets', light: 'Being held to the light', explain: 'Being explained', contradictions: 'Looking for contradictions' }
export const KIND = { build: 'Built', check: 'Tried', read: 'Read', sort: 'Gone through', say: 'Taken in what you said', take: 'Taken in tickets', light: 'Held to the light', explain: 'Explained', contradictions: 'Looked for contradictions', round: 'Made' }
const STATE = { waiting: 'It waits for its turn.', running: 'It is going on.', done: 'It is done.', failed: 'It failed.', stopped: 'It was stopped.', cut_off: 'It was cut off.' }
export const doingWhat = (k, j) => ['build', 'check', 'read', 'sort'].includes(j.kind) ? `${k?.call(j.part) ?? j.part ?? 'It'} is ${DOING[j.kind]}` : DOING[j.kind] ?? 'Something is going on'

// ---- the next step

const PLACES = { projects: '/open', changes: '/changes', decide: '/decide', jobs: '/work', costs: '/work', rounds: '/work', tickets: '/tickets', proposed: '/proposed', stocks: '/stock', stock: '/stock', matters: '/stands', review: '/stands', compare: '/stands', ideas: '/wishes', said: '/wishes', packs: '/packs', explained: '/explained', status: '/parts', find: '/find' }
/** Goes to what a sentence or a button names. */
export async function follow(to, k) {
  if (!to) return
  if (typeof to.go === 'string') return go(k && !to.go.includes(':') && k.inside.has(to.go) ? wayTo('picture', to.go) : wayTo('words', to.go))
  if (to.show === 'docked') { const { wayOfDocked } = await import('./dockedview.js'); return go(wayOfDocked(to.part, { view: to.view })) }
  if (to.show) return to.show === 'proposed' && k?.open.length ? go(wayTo('picture', '', { side: 'could' })) : go(PLACES[to.show] ?? '/stands')
  if (to.open) return openPart(k, to.open)
  if (to.offer) return offer(to.offer)
  if (to.do === 'stock') return go('/stock')
  if (to.do === 'say') return (await import('./say.js')).open({})
  if (to.do) { await agree(to.do, {}); say('Done.'); await draw() }
}
export function step(next, k, { main = true } = {}) {
  const loose = !next.button && !next.to && /next\?|like\?/.test(next.text)
  return h('section.step', { key: 'step' }, h('p.say', next.text), next.button ? h('button', { class: main ? 'main' : '', onclick: press(() => follow(next.to, k)) }, withPrice(next.button, { usual: next.usual }))
    : loose && !k.looking ? h('button.field', { onclick: () => import('./say.js').then(s => s.open({})) }, 'What would you like?') : null)
}

// ---- before the yes

/** Shows what would be done and what it could cost, with one button that starts it. */
export function offer(input, { about = null, title = null } = {}) {
  const make = ['build', 'round'].includes(input.kind), s = { kind: make ? 'round' : input.kind, parts: input.parts ?? null, ways: {}, builders: input.builders ?? 1, missed: input.missed ? true : null, eyes: null, most: '', worker: null, model: '', command: '', change: false, only: !!input.matters }
  if (input.new === true || input.change === true) for (const p of s.parts ?? []) s.ways[p] = input.new === true ? 'new' : 'change'
  let answer = null, error = null, k = null, settings = null, turn = 0, timer = null, starting = false
  const box = h('div.offer')
  const asked = () => {
    const { parts, ...rest } = input, out = { ...rest, kind: s.kind, ...(s.parts ? { parts: s.parts } : {}) }
    delete out.new; delete out.change
    if (make) { const n = Object.keys(s.ways).filter(p => s.ways[p] === 'new' && (!s.parts || s.parts.includes(p))), c = Object.keys(s.ways).filter(p => s.ways[p] === 'change' && (!s.parts || s.parts.includes(p))); if (n.length) out.new = n; if (c.length) out.change = c }
    if (s.kind === 'round' && s.builders > 1) out.builders = s.builders
    if (s.missed === true) out.missed = input.missed || true
    if (s.missed === false) { delete out.missed; out.eyes = s.eyes }
    if (s.only) out.matters = true
    if (Number(s.most) > 0) out.dollars = Number(s.most)
    if (s.worker === 'claude') out.worker = 'claude'; else if (s.worker === 'command' && s.command.trim()) out.worker = s.command.trim()
    if (s.model.trim()) out.model = s.model.trim()
    return out
  }
  const renew = (soon = 0) => { const mine = ++turn; clearTimeout(timer); timer = setTimeout(async () => {
    try { const a = await ask('offer', asked()); if (mine === turn) { answer = a; error = null } } catch (e) { if (mine === turn) { error = e; if (e.code !== 'not_found' || !answer) answer = null } }
    if (mine === turn) paint()
  }, soon) }
  const remembered = async () => {
    const one = s.worker === 'command' ? { kind: 'command', command: s.command.trim() } : { kind: 'claude' }
    if (s.worker === 'command' && !s.command.trim()) return
    if (s.model.trim()) one.model = s.model.trim()
    await act('settings', { workers: { ...settings?.workers, build: one, check: one }, ...(typeof settings?.messages === 'boolean' ? { messages: settings.messages } : {}) }).catch(failed)
  }
  const what = () => title ?? (s.kind === 'round' ? `Make ${names()}` : s.kind === 'build' ? `Build ${names()}` : s.kind === 'check' ? `Check ${names()}` : { read: 'Have it read', sort: 'Go through what was found', light: 'Is it clear?', explain: 'Explain this project', say: 'Take in what you said', contradictions: 'Look for contradictions' }[s.kind] ?? 'Before it starts')
  const names = () => { const l = s.parts ?? [...new Set((answer?.jobs ?? []).map(j => j.part).filter(Boolean))]; return !k ? 'it' : l.length > 3 || !l.length ? k.name : list(l.map(p => k.call(p))) }
  function parts() {
    const jobs = answer?.jobs ?? [], builds = jobs.filter(j => j.kind === 'build'), seen = new Set()
    if (!make) return s.kind === 'check' && jobs.length ? h('ul.plain', jobs.map(j => h('li', h('b', k?.call(j.part) ?? ''), `, ${{ lines: 'line by line', missed: 'by somebody who looks for what was missed', wish: 'by somebody who has never seen it, with a few wishes' }[j.eyes] ?? (j.kind === 'sort' ? 'and what came of it is gone through' : 'tried')}, by ${j.worker}${j.model ? ` with ${j.model}` : ''}`))) : null
    const free = [...k?.parts.values() ?? []].filter(p => p.name !== '*')
    return h('div', { key: 'parts' }, h('h3', free.length > 1 ? 'Which parts' : 'How'), free.length > 1 && s.parts ? h('div.checks', free.map(p => h('label.check', h('input', { type: 'checkbox', checked: s.parts.includes(p.name), onchange: e => { s.parts = e.target.checked ? [...s.parts, p.name] : s.parts.filter(x => x !== p.name); if (!s.parts.length) s.parts = [p.name]; paint(); renew() } }), k.call(p.name)))) : null,
      h('ul.plain', builds.filter(j => !seen.has(j.part) && seen.add(j.part)).map(j => h('li', { key: j.part }, h('p', h('b', k?.call(j.part) ?? j.part), ' is ', j.anew ? 'made anew' : 'changed', `, by ${j.worker}${j.model ? ` with ${j.model}` : ''}. `, h('span.quiet', stop(j.why))),
        h('button', { onclick: () => { s.ways[j.part] = j.anew ? 'change' : 'new'; paint(); renew() } }, j.anew ? 'Only change it' : 'Make it anew')))),
      builds.length > 1 ? h('p.quiet', `${Up(list(builds.map(j => k?.call(j.part) ?? j.part).filter((x, i, a) => a.indexOf(x) === i)))} are built in the same round.`) : null)
  }
  function outgoing() {
    const all = (answer?.jobs ?? []).filter(j => j.goes || j.message); if (!all.length) return null
    return h('details', { key: 'goes' }, h('summary', 'What goes out'), all.map(j => { const g = j.goes; return h('div.goes', h('h4', `To whoever ${j.kind === 'build' ? 'builds' : j.kind === 'check' ? 'tries' : 'reads'} ${j.part ? k?.call(j.part) ?? '' : 'it'}`), g ? [
      h('p', `${many(g.pages?.length ?? 0, 'page')}: ${list(g.pages ?? [])}.`), g.packs?.length ? h('p', `${many(g.packs.length, 'pack')}: ${list(g.packs)}.`) : null, h('p', `${many(g.lines ?? 0, 'line')} to ${j.kind === 'build' ? 'build' : 'try'}.`),
      (g.folders ?? []).map(f => h('div', h('p', h('code', f.at), f.from === null ? ' is empty.' : f.from === 'here' ? ' is what lies in the project' : ` is build ${f.from}`, f.from === null ? '' : `, ${many(f.files?.length ?? 0, 'file')}${f.left?.length ? `, and ${many(f.left.length, 'file')} left out` : ''}.`), f.notes?.length ? h('p', `Among them a builder’s notes or decisions: ${list(f.notes)}.`) : null, f.tests?.length ? h('p', `Among them tests: ${list(f.tests)}.`) : null, f.files?.length ? h('p.files.small', f.files.join('  ')) : null)),
      g.also?.length ? h('p.files.small', g.also.join('  ')) : null, g.missing?.length ? h('p', h('b', 'Not there: '), list(g.missing.map(m => m.part ? `${m.part}, which isn’t built` : `${m.to}, which ${m.page} leads to`)), '.') : null] : null,
      h('p.quiet', `At most ${money(j.dollars)} and ${minutes(j.minutes ?? 0)}.`), j.message ? h('details', h('summary', 'The message'), h('pre', { tabindex: 0 }, j.message)) : null) }))
  }
  function who() {
    const found = settings?.found, missing = settings && !found && !settings.workers?.build?.command, now = s.worker ?? (settings?.workers?.build?.kind === 'command' || settings?.workers?.build?.command ? 'command' : settings?.workers?.build?.kind === 'harbour' ? 'harbour' : missing ? 'command' : 'claude')
    const pick = kind => { s.worker = kind; paint(); renew(); if (kind === 'claude') remembered() }
    return h('div', { key: 'who' }, missing ? h('div.card', { key: 'missing' }, h('p', h('b', 'Claude Code isn’t on this computer. '), 'It is the AI that does the work. Get it from ', h('a', { href: 'https://claude.com/claude-code', target: '_blank', rel: 'noopener' }, 'claude.com/claude-code'), ', and start ', h('code', 'claude'), ' once to sign in: it has its own sign-in, and Canon has none. Any other command that takes a message will do as well.')) : null,
      h('details', { key: 'worker', open: missing || s.change, ontoggle: e => { s.change = e.target.open } }, h('summary', `Who does it: ${now === 'harbour' ? 'Harbour' : now === 'command' ? 'a command of your own' : 'Claude Code'}${s.model || settings?.workers?.build?.model ? `, with ${s.model || settings.workers.build.model}` : ''}`),
        h('div.checks', h('label.check', h('input', { type: 'radio', name: 'worker', checked: now === 'claude', disabled: !!missing, onchange: () => pick('claude') }), `Claude Code${found ? ` ${found}` : ''}`), h('label.check', h('input', { type: 'radio', name: 'worker', checked: now === 'command', onchange: () => pick('command') }), 'Another command')),
        now === 'command' ? h('label.field-label', { key: 'command' }, 'The command. It gets the message as its input.', h('input', { type: 'text', class: 'mono', value: s.command || settings?.workers?.build?.command || '', autocapitalize: 'off', spellcheck: 'false', onfocus: () => { if (!s.command) s.command = settings?.workers?.build?.command ?? '' }, oninput: e => { s.command = e.target.value; s.worker = 'command' }, onchange: () => { remembered(); renew() } })) : null,
        h('label.field-label', { key: 'model' }, 'Which model. Left empty, it is the usual one.', h('input', { type: 'text', value: s.model || settings?.workers?.build?.model || '', autocapitalize: 'off', spellcheck: 'false', oninput: e => { s.model = e.target.value }, onchange: () => { remembered(); renew() } })), h('p.quiet.small', 'That is kept for the next time.')))
  }
  const steps = () => make ? h('label.check', { key: 'until' }, h('input', { type: 'checkbox', checked: s.kind === 'round', onchange: e => { s.kind = e.target.checked ? 'round' : 'build'; paint(); renew() } }), h('span', h('b', 'Until it’s right'), h('span.quiet', '. Somebody else tries it, and what is wrong is mended until it is right or the money is used. Without this it is only built.'))) : null
  // Who else looks is part of what would be done, so the box says what the offer holds.
  const looks = () => [...new Set((answer?.jobs ?? []).filter(j => j.kind === 'check').map(j => j.eyes ?? 'lines'))]
  const missed = () => s.missed ?? looks().includes('missed')
  const look = on => { s.missed = on; const others = looks().filter(x => x !== 'missed'); s.eyes = others.length ? others : ['lines']; renew() }
  const choices = () => make || s.kind === 'check' ? h('div', { key: 'choices' }, s.kind === 'round' ? h('label.field-label', { key: 'builders' }, 'By how many builders. The best one is taken.', h('select', { onchange: e => { s.builders = Number(e.target.value); renew() } }, [1, 2, 3, 4].map(n => h('option', { value: n, selected: n === s.builders }, String(n))))) : null,
    s.kind !== 'build' ? h('label.check', { key: 'missed' }, h('input', { type: 'checkbox', checked: missed(), onchange: e => look(e.target.checked) }), h('span', h('b', 'Look for what was missed'), h('span.quiet', '. Somebody sees what the first one found, and looks only for something else.'))) : null) : null
  const most = () => h('label.field-label.most', { key: 'most' }, 'The most that it may cost, in dollars', h('input', { type: 'text', inputmode: 'decimal', value: s.most || (answer?.dollars ?? ''), oninput: e => { s.most = e.target.value.replace(',', '.').replace(/[^\d.]/g, ''); renew(500) } }))
  function paint() {
    const waits = !answer && !error, trust = answer?.needs?.includes('trust'), replace = answer?.needs?.includes('replace')
    children(box, [h('h2', { key: 'title' }, Up(what())), about ? h('p', { key: 'about' }, about) : null,
      error ? h('div.card', { key: 'error', role: 'status' }, h('p', stop(error.message)), error.next ? h('p.quiet', error.next) : null) : null,
      answer?.says?.length ? h('div', { key: 'says' }, answer.says.map(t => h('p', stop(t)))) : null, steps(),
      answer ? cost(answer) : waits ? h('p.quiet', { key: 'cost' }, 'One moment: this works out what it would cost.') : null,
      answer?.last ? h('p.quiet', { key: 'last' }, `The last time it cost ${money(answer.last.cost)}${answer.last.minutes ? ` and took ${minutes(answer.last.minutes)}` : ''}.`) : null,
      s.kind === 'check' && answer?.matters?.lines ? h('div.card', { key: 'matters' }, h('p', `To be sure only of what matters most, ${many(typeof answer.matters.lines === 'number' ? answer.matters.lines : answer.matters.lines.length, 'line')}, costs ${price(answer.matters)}.`), h('label.check', h('input', { type: 'checkbox', checked: s.only, onchange: e => { s.only = e.target.checked; renew() } }), 'Only what matters most')) : null,
      trust ? h('div.card', { key: 'trust' }, h('p', 'This runs a command that came with the project. It can do on this computer whatever you can.'), answer.command ? h('pre', { tabindex: 0 }, answer.command) : null) : null,
      replace ? h('p', { key: 'replace' }, 'Files that the app didn’t put there would be replaced', answer.files?.length ? `: ${list(answer.files.slice(0, 8))}` : '', '.') : null,
      parts(), answer || error ? who() : null, choices(), answer || error || s.most ? most() : null, outgoing(),
      h('div', { key: 'message', 'data-says': true, made: e => { e._own = true } }),
      h('div.row.end.sticky', { key: 'go' }, h('button', { onclick: close }, 'Not now'), h('button.main', { disabled: !answer || starting, onclick: press(begin) }, answer ? withPrice('Start', answer) : 'Start'))].filter(Boolean))
  }
  async function begin() {
    starting = true
    try {
      let done
      try { done = await act('start', { offer: answer.offer, agreed: answer.needs ?? [] }) } catch (e) {
        if (['trust', 'replace', 'cost'].includes(e.code)) { answer = { ...answer, needs: [...new Set([...answer.needs ?? [], e.code])], ...(e.command ? { command: e.command } : {}), ...(e.files ? { files: e.files } : {}), ...(e.usual !== undefined ? { usual: e.usual } : {}), ...(e.dollars !== undefined ? { dollars: e.dollars } : {}) }; starting = false; paint(); say('Look at this once more, and press Start again if you agree.'); return }
        if (e.code === 'not_found') { answer = null; renew() }
        throw e
      }
      await closing(); await draw(); say(`${Up(what())}: it has begun. What is in use stays until it is finished.`)
      return done
    } finally { starting = false; if (box.isConnected) paint() }
  }
  lay(box, { label: 'What would be done', closed: () => { turn++; clearTimeout(timer) } }); paint(); renew()
  known().then(x => { k = x; paint() }); get('settings').then(x => { settings = x; paint() }, () => {})
}

/** Build and Check, named, and what each usually costs. */
const costs = new Map()
function usually(input) {
  const key = JSON.stringify(input)
  if (!costs.has(key)) { costs.set(key, null); get('offer', input).then(o => { costs.set(key, o); draw() }, e => { costs.set(key, { none: true, code: e.code }) }) }
  const o = costs.get(key)
  return !o || o.none ? 'It asks first.' : `It asks first. ${typeof o.usual === 'number' ? `Usually ${price(o)}.` : `Nobody has done this yet: ${money(o.dollars)} at most.`}`
}
export function buildRow(k, page, { words = false } = {}) {
  const whole = page === k.first, part = whole && k.parts.size !== 1 ? '*' : k.pages.get(page)?.part ?? (whole ? [...k.parts.keys()][0] : null)
  if (!part || !k.parts.size) return null
  const free = [...k.parts.keys()].filter(p => p !== '*'), all = part === '*' ? free : [part], name = k.call(part), here = k.parts.get(part), busy = (k.status.working ?? []).some(j => j.part === part)
  const why = here && part !== '*' && !words && here.state !== 'never_built' ? h('p.quiet', stop(here.why ?? '')) : null
  // Software that was there already is tried first: until then no build is offered and no price named for one.
  // Of the whole, what is built leaves such a part out.
  const parts = all.filter(p => !untried(k.parts.get(p)))
  return h('div.build', { key: 'build' }, why, busy ? null : [!parts.length ? null : h('div.pair', h('button', { onclick: () => offer({ kind: 'round', parts }) }, `Build ${parts.length === 1 && all.length > 1 ? k.call(parts[0]) : name}`), h('p.quiet', words ? 'An AI writes the software from these pages, and somebody else tries it. ' : '', usually({ kind: 'round', parts }))),
    h('div.pair', h('button', { onclick: () => offer({ kind: 'check', parts: [part] }) }, `Check ${name}`), h('p.quiet', words ? 'An AI that didn’t build it tries the lines, one after the other. ' : '', usually({ kind: 'check', parts: [part] })))], here?.built && part !== '*' ? after(k, here) : null)
}

// ---- after a build

export async function openPart(k, part, more = {}) {
  const done = await agree('open', { part, ...more })
  if (!done) return
  forget(['status', 'jobs']); const name = k.call(part)
  if (done.address) { visit(done.address, name); return draw() }
  const job = (await maybe('jobs', undefined, []))?.find(j => j.part === part && j.in_use), start = /^Start:\s*(.+)$/m.exec((job && (await maybe('job', { number: job.number }, null))?.notes) ?? '')?.[1]
  const folder = (await maybe('project', undefined, {}))?.place
  lay([h('h2', `${name} has no address`), h('p', done.printed?.trim() ? 'It is a program for the terminal, or it has ended. This is what it printed:' : 'It is a program for the terminal, or it has ended. It printed nothing.'), done.printed?.trim() ? h('pre', { tabindex: 0 }, done.printed) : null,
    h('p', 'To use it, type this in a terminal, in its folder', folder && part ? '' : '', ':'), h('pre', { tabindex: 0 }, start ?? `canon open ${part ?? ''}`.trim()), h('div.row.end', h('button.main', { onclick: close }, 'Close'))], { label: `${name} has no address` })
  draw()
}
/** What the work on a part has cost so far, all together, and how much of it nobody knows. */
function spentOn(k, part) {
  const jobs = (k.costs?.jobs ?? []).filter(ofPart(k, part)), unknown = untold(jobs)
  if (!jobs.length) return null
  return h('p.quiet', { key: 'spent' }, unknown === jobs.length ? 'What it cost isn’t known.' : `Building and trying it has cost ${money(jobs.reduce((all, j) => all + (j.cost ?? 0), 0))}${without(unknown)}.`)
}
const ofPart = (k, part) => j => k.parts.size === 1 ? j.part && j.part !== '*' : j.part === part
function after(k, part) {
  return h('div.row', { key: 'after ' + part.name }, spentOn(k, part.name), h('button', { onclick: press(() => openPart(k, part.name)) }, `Open ${k.call(part.name)}`), part.back ? [h('button', { onclick: press(() => different(k, part)) }, 'What is different'), h('button', { onclick: press(() => putBack(k, part)) }, `Put the earlier one back, from ${dayOf(part.back).toLowerCase().replace(/^(\w+day)$/, (m, d) => /yester|to/.test(d) ? d : Up(d))}`)] : null, h('button', { onclick: () => go(wayTo('notes', part.name)) }, 'The builder’s notes'))
}
const lost = part => (part.lines ?? []).filter(l => l.before === true && l.answer !== true && l.answer !== undefined || l.turned !== undefined)
async function different(k, part) {
  const jobs = await get('jobs'), was = jobs.filter(j => j.kind === 'build' && j.part === part.name && !j.in_use && j.was_in_use).sort((a, b) => a.was_in_use < b.was_in_use ? 1 : -1)[0], gone = lost(part)
  lay([h('h2', `What is different in ${k.call(part.name)}`), h('p', gone.length ? `${Up(few(gone.length))} ${gone.length === 1 ? 'line was' : 'lines were'} true in the one before, and ${gone.length === 1 ? 'isn’t' : 'aren’t'} now:` : 'Every line that was true in the one before is still true, as far as somebody has tried it.'), gone.length ? h('ul.plain.lines', gone.map(l => row(k, { ...l, part: part.name }))) : null,
    part.gone?.length ? h('p.quiet', `${Up(few(part.gone.length))} ${part.gone.length === 1 ? 'line was' : 'lines were'} taken out since: ${part.gone.map(g => `“${plain(g.was)}”`).join(', ')}`) : null,
    h('div.row', h('button', { onclick: press(() => openPart(k, part.name)) }, 'Open the one in use'), was ? h('button', { onclick: press(() => openPart(k, part.name, { number: was.number })) }, `Open the one before, from ${since(was.ended ?? was.started)}`) : null), h('div', { 'data-says': true }), h('div.row.end', h('button', { onclick: close }, 'Close'))], { label: 'What is different' })
}
async function putBack(k, part) { const done = await agree('use', { part: part.name }); if (!done) return; say(`${Up(k.call(part.name))} from ${since(part.back)} is in use again.`, { more: { text: 'Put the newer one back', press: () => agree('use', { part: part.name }).then(() => draw()).catch(failed) } }); await draw() }

// ---- the work that is going on

/** Which files, and how long ago the last one was. */
export function written(files) {
  if (!files?.length) return 'No file written yet'
  const newest = [...files].sort((a, b) => new Date(b.when) - new Date(a.when)), more = files.length - 3
  return `${many(files.length, 'file')} written: ${newest.slice(0, 3).map(f => f.name).join(', ')}${more > 0 ? ` and ${more} more` : ''}. The last one ${ago(newest[0].when)} ago`
}
/** What a running piece of work has written, asked again every few seconds, because no news tells of it. */
const seenOf = new Map()
export async function progress(j, place = null) {
  const key = `${place ?? ''} ${j.number}`, last = seenOf.get(key)
  if (!last || Date.now() - last.at > 4000) { const one = { at: Date.now(), answer: last?.answer ?? null }; seenOf.set(key, one); one.answer = await ask('job', { number: j.number, ...(place ? { place } : {}) }).catch(() => one.answer) }
  return seenOf.get(key).answer
}
/** The rest that is known about work that is going on: its files, its cost if the worker tells, and the window. */
export const facts = (one, stays) => [one ? `${written(one.files)}.` : null, typeof one?.job?.cost === 'number' ? `It has cost ${money(one.job.cost)} so far.` : null, stays ? 'This window can be closed meanwhile.' : 'Keep this window open: the work ends with it.'].filter(Boolean).join(' ')
let again = null
export const later = () => { again ??= setTimeout(() => { again = null; if (here()?.name === 'log') draw(); else ribbon() }, 5000) }
export const stopIt = (j, place) => press(async () => { const r = await act('stop', { number: j.number, ...(place ? { place } : {}) }); say(r?.asked?.length ? 'It goes on somewhere else, and was asked to stop. That isn’t confirmed yet.' : 'It was stopped. What is in use stays, and what was finished is kept.'); await draw() })
/** One row for the work that is going on, in view wherever somebody is. */
export async function ribbon() {
  const box = document.getElementById('work'), at = here()
  if (copy || !at) { box.hidden = true; return }
  const status = await maybe('status', undefined, null), all = status?.working ?? []
  if (status) passOn(status)
  box.hidden = !all.length || at.name === 'job' || at.name === 'log'
  if (box.hidden) return children(box, [])
  const k = await known().catch(() => null), running = all.filter(x => x.state === 'running'), rows = running.length ? running : all.slice(0, 1), waiting = all.length - rows.length
  const seen = await Promise.all(rows.map(j => j.state === 'running' ? progress(j) : null))
  if (here()?.name === 'job' || here()?.name === 'log') return
  children(box, rows.map((j, i) => h('div.going', { key: 'job ' + j.number }, h('p', { key: 'what' }, h('span.ball', { 'aria-hidden': 'true' }), h('b', doingWhat(k?.described ? k : null, j)), i === rows.length - 1 && waiting ? h('span.quiet', ` and ${few(waiting)} more`) : null, h('span.quiet', ', ', h('span', { 'data-since': j.started ?? '' }, j.started ? ago(j.started) : 'it waits'))),
    h('button', { key: 'look', onclick: () => go(wayTo('job', j.number)) }, 'Look'), h('button', { key: 'stop', onclick: stopIt(j) }, 'Stop'),
    j.state === 'running' ? h('p.quiet.small.facts', { key: 'facts' }, facts(seen[i], status.stays)) : null)))
  if (running.length) later()
}

let before = null, passed = null
/** Another project's log knows of this work only from what was kept when `projects` was last asked here. So it is asked
 * whenever the work that is going on has changed. */
export function passOn(s) {
  const is = (s.working ?? []).map(j => `${j.number} ${j.state}`).join()
  if (copy || is === passed) return
  passed = is; maybe('projects', undefined, [])
}
view('work', {
  ribbon: () => ribbon(),
  crumbs: () => [{ text: 'Work and what it cost', go: () => go('/work') }],
  /** Says when something has ended, also with a message from the computer if somebody wants that. */
  async news() {
    ribbon()
    const s = await maybe('status', undefined, null); if (!s) return
    passOn(s)
    const nowOn = new Map((s.working ?? []).map(j => [j.number, j])), ended = before ? [...before.values()].filter(j => !nowOn.has(j.number)) : []
    before = nowOn
    if (!ended.length || nowOn.size && ended[0].round) return
    const text = `${(await known().catch(() => null))?.name ?? 'Canon'}: ${s.next?.text ?? 'The work is finished.'}`
    const settings = await maybe('settings', undefined, null)
    if (settings?.messages && globalThis.Notification?.permission === 'granted') try { new Notification('Canon', { body: text }) } catch {}
  },
  async draw() {
    const [k, jobs, costs, settings] = await Promise.all([known(), maybe('jobs', undefined, []), maybe('costs', undefined, null), maybe('settings', undefined, null)])
    const on = jobs.filter(j => ['waiting', 'running'].includes(j.state)), left = k.status.left
    return h('div.page', { 'data-name': 'work', 'data-scroll': true }, h('h1', 'Work and what it cost'), absent(), on.length && !copy ? [h('h2', 'Going on'), h('ul.plain', on.map(j => h('li.card', { key: j.number }, h('p', h('b', doingWhat(k, j)), h('span.quiet', ', ', h('span', { 'data-since': j.started ?? '' }, j.started ? minutes((Date.now() - new Date(j.started)) / 6e4) : 'it waits'))), h('div.row', h('button', { onclick: () => go(wayTo('job', j.number)) }, 'Look'), h('button', { onclick: stopIt(j) }, 'Stop')))))] : null,
      copy ? null : h('details', { key: 'budget' }, h('summary', typeof left === 'number' ? `${money(left)} may still be spent` : 'No budget is set'), h('p.quiet', 'What is started counts towards a budget, and needs no other yes until it is used up.'), h('form.row', { onsubmit: e => { e.preventDefault(); const v = Number(new FormData(e.target).get('d')); if (v > 0) doing(e.target.lastElementChild, async () => { if (await agree('budget', { dollars: v }, { title: 'A budget', yes: 'Set it' })) { say(`${money(v)} may be spent from now on.`); await draw() } }) } }, h('label.field-label', 'Dollars', h('input', { name: 'd', inputmode: 'decimal' })), h('button', { type: 'submit' }, 'Set it')), typeof left === 'number' ? h('button', { onclick: press(async () => { await act('budget', { dollars: null }); say('The budget has ended.'); await draw() }) }, 'End it') : null),
      copy || !settings ? null : h('label.check', { key: 'tell' }, h('input', { type: 'checkbox', checked: !!settings.messages, onchange: e => { const on = e.target.checked; doing(null, async () => { if (on && globalThis.Notification?.permission === 'default') await Notification.requestPermission(); await act('settings', { workers: settings.workers ?? null, messages: on }); await draw() }) } }), 'Tell me with a message from the computer when work is over'),
      spent(k, costs, jobs))
  },
})
/** What each piece of work cost, with the sums above. */
export function spent(k, costs, jobs = []) {
  if (!costs?.jobs?.length) return jobs.some(j => j.ended) ? null : h('p.quiet', 'Nothing has cost anything yet.')
  const sum = kinds => { const l = costs.kinds.filter(x => kinds(x.kind)); return [l.reduce((a, x) => a + (x.cost ?? 0), 0), l.reduce((a, x) => a + (x.unknown ?? 0), 0)] }
  const cell = (words, [n, unknown]) => n || unknown ? h('li', n ? h('b', money(n)) : 'It isn’t known', n ? ` ${words}` : ` what it cost ${words}`, n && unknown ? h('span.quiet', `, and ${few(unknown)} didn’t tell`) : null) : null
  const used = new Set(jobs.filter(j => j.in_use || j.was_in_use).map(j => j.number))
  const lost = untold(costs.jobs.filter(j => j.state === 'failed' || j.kind === 'build' && !used.has(j.number) && (j.state !== 'done' || jobs.some(x => x.number === j.number))))
  return h('section', { key: 'spent' }, h('h2', 'What it cost'), h('p.quiet', 'As the AI reported it. None of this is what somebody was charged.'),
    h('ul.sums', cell('for building', sum(x => x === 'build')), cell('for trying', sum(x => x === 'check')), cell('for everything else', sum(x => !['build', 'check'].includes(x))), costs.thrown ? h('li', h('b', money(costs.thrown)), ` of that was thrown away${without(lost)}: it failed, or was never put in use`) : lost ? h('li', `What was thrown away isn’t known: ${few(lost)} that failed or ${lost === 1 ? 'was' : 'were'} never put in use didn’t tell.`) : null),
    h('ul.plain.costs', costs.jobs.map(j => h('li', { key: 'j' + j.number }, h('button.job', { onclick: () => go(wayTo('job', j.number)) }, h('span', h('b', KIND[j.kind] ?? j.kind), j.part ? ` ${k.call(j.part)}` : '', { missed: ', for what was missed', wish: ', with a wish' }[j.eyes] ?? ''), h('span.mono', j.cost === null || j.cost === undefined ? 'cost not known' : money(j.cost)),
      h('span.quiet', [j.ended ? moment(j.ended) : null, j.lines ? many(j.lines, 'line') + (j.again ? `, ${j.again} of them tried before` : '') : null, typeof j.minutes === 'number' ? minutes(j.minutes) : null, { failed: 'failed', cut_off: 'cut off', stopped: 'stopped' }[j.state]].filter(Boolean).join(', ')))))))
}
view('job', {
  crumbs: at => [{ text: 'Work', go: () => go('/work') }, { text: `Piece ${at.rest}`, go: () => {} }],
  async draw(at) {
    const [k, one] = await Promise.all([known(), get('job', { number: Number(at.rest) })]), j = one.job, going = ['waiting', 'running'].includes(j.state), on = going && !copy, hb = j.harbour, name = k.call(j.part), stays = k.status.stays
    if (on) { clearTimeout(view.t); view.t = setTimeout(() => { if (here()?.name === 'job') { forget(['job']); draw() } }, 5000) }
    const usual = (await maybe('costs', undefined, null))?.jobs?.find(x => x.kind === j.kind && x.part === j.part && x.state === 'done')?.minutes
    return h('div.page', { 'data-name': 'job', 'data-scroll': true }, h('h1', on ? doingWhat(k, j) : going ? `Work on ${name}` : j.kind === 'build' && j.state !== 'done' && thereAlready(k.project.place, k.parts.has(j.part) ? [k.parts.get(j.part)] : k.parts.values()) ? `Building the second ${name} didn’t finish` : j.state !== 'done' && { build: 1, check: 1, read: 1 }[j.kind] ? `${Up(name)} wasn’t ${{ build: 'built', check: 'tried to the end', read: 'read to the end' }[j.kind]}` : `${KIND[j.kind] ?? 'Work'}${j.part ? ` ${name}` : ''}`), absent(),
      h('p', { key: 'state' }, going && !on ? 'It wasn’t finished when this copy was made.' : STATE[j.state] ?? '', j.why ? ` ${stop(j.why)}` : ''),
      on ? h('ul.plain', { key: 'on' }, h('li', 'So far: ', h('span', { 'data-since': j.started ?? '' }, j.started ? minutes((Date.now() - new Date(j.started)) / 6e4) : 'it waits'), typeof usual === 'number' ? h('span.quiet', `. The last time it took ${minutes(usual)}.`) : '.'), h('li', { key: 'files' }, `${written(one.files)}.`), h('li', typeof j.cost === 'number' ? `It has cost ${money(j.cost)} so far.` : 'What it has cost isn’t told while it runs.', h('span.quiet', ` ${money(j.dollars)} at most.`)), h('li', stays ? 'This window can be closed meanwhile. The work goes on as long as the computer is on.' : 'Keep this window open: the work ends with it.'))
        : h('p.quiet', { key: 'over' }, [j.ended ? Up(moment(j.ended)) : null, j.worker ? `by ${j.worker}${j.model ? ` with ${j.model}` : ''}` : null, typeof j.cost === 'number' ? money(j.cost) : 'the cost isn’t known'].filter(Boolean).join(', ') + '.'),
      ['failed', 'cut_off'].includes(j.state) && !copy ? h('div.card.waits', { key: 'failed' }, h('p', /logged in|sign/i.test(j.why ?? '') ? ['Claude Code has a sign-in of its own. Start ', h('code', 'claude'), ' once in a terminal and sign in there. Then try again.'] : 'What was finished is kept, and what is in use stays as it was. Trying again does only what failed.'), h('button.main', { onclick: () => offer({ kind: j.round ? 'round' : j.kind, failed: j.number, ...(j.part ? { parts: [j.part] } : {}) }, { title: 'Try again' }) }, 'Try again')) : null,
      hb ? h('div', { key: 'harbour' }, h('p', hb.dispatch_id ? ['At Harbour it is linked to ', h('code', hb.dispatch_id), '.'] : copy ? 'Harbour did it.' : 'It isn’t linked to a job at Harbour yet.', hb.stop === 'asked' ? ' It was asked to stop, and that isn’t confirmed yet.' : ''), hb.dispatch_id && on && !copy && !one.files?.length ? h('button', { onclick: press(async () => { await act('refuse', { number: j.number }); say('That link was refused. The job waits for another one.'); await draw() }) }, 'Not this one') : null) : null,
      on && !copy ? h('div.row', { key: 'stop' }, h('button', { onclick: stopIt(j) }, 'Stop')) : null,
      one.files?.length ? h('details', { key: 'files', open: on }, h('summary', many(one.files.length, 'file')), h('ul.plain.small', [...one.files].sort((a, b) => a.when < b.when ? 1 : -1).slice(0, 200).map(f => h('li', h('code', f.name), h('span.quiet', f.when ? `, ${moment(f.when)}` : ''))))) : null,
      one.answer ? h('details', { key: 'answer', open: !on }, h('summary', 'What it said'), h('div.prose', show(one.answer))) : null, one.notes ? h('details', { key: 'notes' }, h('summary', 'The builder’s notes'), h('div.prose', show(one.notes))) : null, one.message ? h('details', { key: 'message' }, h('summary', 'What it was told'), h('pre', { tabindex: 0 }, one.message)) : null)
  },
})
view('notes', {
  crumbs: (at, k) => [{ text: 'The parts', go: () => go('/parts') }, { text: 'Notes', go: () => {} }],
  async draw(at) {
    const [k, jobs] = await Promise.all([known(), maybe('jobs', undefined, [])]), j = jobs.find(x => x.kind === 'build' && x.part === at.rest && x.in_use) ?? jobs.find(x => x.kind === 'build' && x.part === at.rest), one = j ? await maybe('job', { number: j.number }, null) : null
    return h('div.page', { 'data-name': 'notes', 'data-scroll': true }, h('h1', `Notes about ${k.call(at.rest)}`), j ? h('p.quiet', `Written by whoever built it, ${moment(j.ended ?? j.started)}.`) : null, h('div.prose', one?.notes ? show(one.notes) : h('p', 'Its builder has left no notes.')))
  },
})
/** How a part stands, in a few words. Software that was there before is not something that was built. */
export const howStands = p => untried(p) && ['unknown', 'not_checked', 'never_built'].includes(p.state) ? 'There already, and not tried yet' : HOW[p.state] ?? ''
export const HOW = { never_built: 'Not built yet', changed: 'Has to be built', not_true: 'A line isn’t true', not_checked: 'Has lines that nobody has tried', to_look_at: 'Somebody couldn’t tell', perhaps_changed: 'Perhaps to be built again', done: 'Done', unknown: 'Nobody knows what was built' }
view('parts', {
  crumbs: () => [{ text: 'The parts', go: () => go('/parts') }],
  async draw() {
    const k = await known()
    return h('div.page', { 'data-name': 'parts', 'data-scroll': true }, h('h1', k.parts.size > 1 ? 'The parts' : 'The one part'), absent(), [...k.parts.values()].map(p => h('section.part', { key: p.name }, h('h2', h('button.link', { onclick: () => go(wayTo('words', p.page ?? k.first)) }, k.call(p.name))), h('p', h('b', `${p.name === '*' && p.state === 'never_built' ? 'About the whole' : p.state === 'never_built' && isOwn(k.project.place) ? 'Your own is there, and no second one yet' : howStands(p)}. `), p.name === '*' || k.looking ? stop(p.why ?? '') : ''),
      h('p.quiet', [p.true && `${p.true} true`, p.accepted && `${p.accepted} accepted`, p.not_true && `${p.not_true} not true`, p.cannot_tell && `${p.cannot_tell} that nobody could tell`, p.conflicting && `${p.conflicting} with two answers that disagree`, p.stale && `${p.stale} out of date`, p.lines?.filter(l => stateOf(l) === 'untried').length && `${p.lines.filter(l => stateOf(l) === 'untried').length} not tried`, p.carried && `${p.carried} of the answers carried over`, typeof p.cost === 'number' && p.cost && money(p.cost) + without(untold((k.costs?.jobs ?? []).filter(j => ofPart(k, p.name)(j))))].filter(Boolean).join(', '), p.built ? `. Built ${moment(p.built)}` : '', '.'),
      p.built && k.looking && p.name !== '*' ? h('button', { onclick: () => go(wayTo('notes', p.name)) }, 'The builder’s notes') : null, k.looking ? null : buildRow(k, p.name === '*' ? k.first : p.page))), k.looking ? null : h('p.quiet', { key: 'day' }, h('button', { onclick: () => import('./more.js').then(m => m.day()) }, 'Put everything back as it was on a day')))
  },
})
