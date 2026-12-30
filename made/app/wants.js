// Saying what one wants: a first page, remarks, tickets, proposals and decisions.
import fs from 'node:fs'
import path from 'node:path'
import { Wrong, misread, whole } from './args.js'
import { isFolder, readJson } from './reach.js'
import { STATE, called, partsOf } from './stands.js'
import { TICKET, doing, enoughFor, follow, limits, marks, price, run, unlike } from './work.js'
import { capital, flat, left as isLeft, listed, many, short, stop, typed, when } from './terminal.js'

export async function fresh(ctx) {
  const { t, s, args, options } = ctx
  if (Boolean(args[0]) === Boolean(options.pages)) throw misread(options.pages ? 'Either a sentence or --pages, and not both.' : 'Say in one sentence what you would like to make, in quotes. Or take over the pages that lie here with --pages.', 'new')
  const out = await s.do('new', options.pages ? { pages: true } : { sentence: args[0] })
  if (t.json) { t.value(out); return 0 }
  t.say(options.pages ? `${many(out.pages.length, 'page was', 'pages were')} taken over: ${listed(out.pages)}.` : 'The first page is written.')
  if (out.page) t.say(`The page about the whole is canon/${out.page}. Nothing was started, and it cost nothing.`)
  for (const one of [out.says ?? []].flat()) t.say(one)
  if (!out.page) { t.say(`\nChoose it: ${ctx.type('status', '--first', typed(out.pages[0]))}`); return 0 }
  t.say(`\nWrite down there what you want, one thing in each line. Then have somebody read it: ${ctx.type('read')}\nOr have it made: ${ctx.type('round')}`)
  return 0
}

const KIND = { '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.gif': 'gif', '.webp': 'webp' }
export async function say(ctx) {
  const { t, s, args, options } = ctx; let picture
  if (options.picture) {
    const kind = KIND[path.extname(options.picture).toLowerCase()]
    if (!kind) throw new Wrong('bad_input', `${options.picture} isn't a picture that can be taken.`, 'Give a PNG, JPEG, GIF or WebP.')
    try { picture = `data:image/${kind};base64,${fs.readFileSync(path.resolve(options.picture)).toString('base64')}` } catch { throw new Wrong('not_found', `The picture ${options.picture} can't be read.`, 'Look whether it is there.') }
  }
  if (!options.later) return run(ctx, { kind: 'say', text: args[0], ...(picture ? { picture } : {}) })
  const out = await s.do('say', { text: args[0], ...(picture ? { picture } : {}), later: true })
  if (t.json) t.value(out); else t.say(`It is kept with the number ${out.number}, and cost nothing. \`${ctx.type('wishes')}\` shows what was kept.`)
  return 0
}

export async function wishes(ctx) {
  const { t, s, options } = ctx, [ideas, said] = await Promise.all([s.ask('ideas'), s.ask('said')])
  const kept = said.filter(one => one.state === 'waiting'), better = ideas.filter(one => one.state === 'kept')
  if (options.drop !== undefined) {
    // Only what is on the list can be taken off: what was dropped, taken up or read since isn't on it any more.
    const n = options.drop, idea = better.find(one => one.number === n), remark = idea ? null : kept.find(one => one.number === n)
    if (!idea && !remark) throw new Wrong('not_found', `There is nothing with the number ${n} on the list. Nothing was changed.`, `\`${ctx.type('wishes')}\` shows what there is.`)
    const out = idea ? await s.do('idea', { number: n, state: 'dropped' }) : await s.do('say', { number: n, state: 'settled' })
    if (t.json) t.value(out); else t.say(`This is off the list: ${short((idea ?? remark).text, 200)}`)
    return 0
  }
  if (t.json) { t.value({ ideas, said }); return 0 }
  if (!kept.length && !better.length) t.say('Nothing was kept, and nobody has written down what could be better.')
  if (kept.length) { t.head('Kept for later'); for (const one of kept) t.say(`${String(one.number).padStart(4)}. ${flat(one.text)}${one.picture ? ' (with a picture)' : ''}  ${when(one.when).slice(0, 10)}`, 6) }
  if (better.length) { t.head('What could be better'); for (const one of better) t.say(`${String(one.number).padStart(4)}. ${flat(one.text)}${one.page ? `  (${one.page})` : ''}${typeof one.from === 'number' ? `, from job ${one.from}` : ''}`, 6) }
  if (kept.length) t.say(`\nTo have one read: ${ctx.type('say', '"TEXT"')}. What was kept is read along with it.`)
  if (kept.length || better.length) t.say(`To take one off: ${ctx.type('wishes', '--drop', 'NUMBER')}`)
  return 0
}

async function typedIn() { const parts = []; for await (const part of process.stdin) parts.push(part); return Buffer.concat(parts).toString('utf8') }
export async function take(ctx) {
  const { t, s, args, options } = ctx, input = { ...limits(options) }
  if (args[0] && options.harbour) throw misread('Either a file with tickets or --harbour, and not both.', 'take')
  if (options.harbour) input.harbour = path.resolve(options.harbour)
  else if (args[0]) {
    if (args[0] === '-') { if (t.person) t.tell('Write the list of tickets as JSON, and end it with Ctrl+D.'); input.pile = await typedIn() } else try { input.pile = fs.readFileSync(path.resolve(args[0]), 'utf8') } catch { throw new Wrong('not_found', `The file ${args[0]} can't be read.`, 'Name a file with a list of `{ "id": "…", "title": "…", "text": "…", "from": "…" }`.') }
  }
  await s.app(); if (s.said) t.tell(s.said)
  t.tell('An AI reads all tickets together with the pages, once, and makes one proposal of them. No page is changed by that.')
  await within(ctx, null)
  const before = await marks(ctx), out = await doing(ctx, 'take', input, { go: 'Have them read?' })
  if (!out.jobs.length) { if (t.json) t.value({ jobs: [], proposed: [] }); else t.say(out.says ?? 'There was nothing to take.'); return 0 }
  return follow(ctx, 'take', out, before)
}
/** With a budget nobody is asked, so what it can cost is said here. `one` is a proposal, which knows its own price. */
async function within(ctx, one) {
  const { t, s, options } = ctx, { left } = await s.ask('status'); if (left === null || left === undefined) return
  const dollars = Math.min(left, options.max ?? one?.dollars ?? left)
  const { kinds } = one ? {} : await s.ask('costs'), known = kinds?.find(kind => kind.kind === 'take')
  t.tell(`${price({ usual: one ? one.usual : known?.cost != null ? known.cost / Math.max(1, known.jobs - known.unknown) : null, dollars })} ${isLeft(left)} of the budget.`)
}
export async function tickets(ctx) {
  const { t, s } = ctx, list = await s.ask('tickets')
  if (t.json) { t.value(list); return 0 }
  if (!list.length) t.say(`No ticket was taken yet. \`${ctx.type('take', 'FILE')}\` takes a pile of them.`)
  for (const one of list) {
    t.say(`${one.id}  ${flat(one.title)}: ${TICKET[one.state] ?? one.state}.${one.question ? ` ${stop(flat(one.question))}` : ''}`, 4)
    for (const line of one.lines) { t.say(`    ${line.page}${line.line != null ? ` ${line.line}` : ''}  "${flat(line.text)}" ${capital(STATE({ answer: { true: true, not_true: false, cannot_tell: null }[line.answer] ?? line.answer }))}.${line.saw ? ` Seen: ${stop(flat(line.saw))}` : ''}`, 6) }
    if (one.from) t.say(`    ${one.from}`)
    if (one.untold) t.say(`    It couldn't be passed on yet: ${stop(flat(one.untold))}`, 6)
    else if (one.told && one.told !== one.state) t.say(`    Its list was told that it is ${TICKET[one.told] ?? one.told}.`)
  }
  return 0
}

// ---- proposals

export async function propose(ctx) {
  const { t, s, options } = ctx
  if (!options.from) throw misread('Say where the other pages are: --from with a branch in git or a folder.', 'propose')
  const at = path.resolve(options.from.replace(/^~(?=\/)/, process.env.HOME ?? '~')), { number, says } = await s.do('propose', { pages: isFolder(at) ? at : options.from })
  const [one] = await s.ask('proposed', { number })
  if (t.json) { t.value({ number }); return 0 }
  if (says) t.say(says)
  t.say(`This is proposal ${number} now. No page was changed.\n`); show(ctx, one); return 0
}
const STATES = { waits: 'waits for a yes', beside: 'is being tried beside what is in use', making: 'is being made', made: 'was made', left: 'was left' }
const FROM = { said: 'what was said', tickets: 'tickets', sort: 'what a check found', read: 'somebody who read the pages', pages: 'other pages' }
function show(ctx, one, short_ = false) {
  const { t } = ctx, open = ['waits', 'beside'].includes(one.state)
  t.say(`Proposal ${one.number}: ${stop(flat(one.name))} It ${STATES[one.state] ?? one.state}.${one.from ? ` It comes from ${FROM[one.from.kind] ?? one.from.kind}${one.from.name && one.from.kind !== 'said' ? ` (${flat(one.from.name)})` : ''}${one.from.when ? `, ${when(one.from.when)}` : ''}.` : ''}`, 2)
  if (one.about) t.say(`  ${stop(flat(one.about))}`)
  if (short_ && !open) return
  for (const line of one.lines) {
    const ids = [line.for ?? []].flat().filter(id => typeof id === 'string'), now = STATE({ answer: { true: true, not_true: false, cannot_tell: null }[line.answer] ?? line.answer })
    t.say(`\n  ${line.page}, line ${line.line ?? '-'}${ids.length ? `, for ${listed(ids)}` : ''}${line.place === 'lost' ? '. Its place has changed: somebody has to look at it again' : ''}${line.same ? '. It means the same as before' : ''}`)
    if (line.was != null) t.say(`    Before: "${flat(line.was)}"${line.answer !== undefined ? ` (${now})` : ''}`, 6)
    t.say(line.text === null ? '    It goes.' : line.text === line.was ? '    It only moves.' : `    ${line.was == null ? 'New' : 'Now'}: "${flat(line.text)}"`, 6)
    if (line.chosen) t.say(`    Chosen where it was left open: ${stop(flat(line.chosen))}`, 6)
    for (const found of unlike(line.found ?? [])) t.say(`    A reader says: ${stop(flat(found.text))}${found.is ? ` This would settle it: "${flat(found.is)}"` : ''}`, 6)
  }
  if (one.touches?.length) { t.say('\n  What else it touches:'); for (const at of one.touches) t.say(`    ${at.page}${at.line != null ? ` ${at.line}${at.text ? `, "${short(at.text, 160)}"` : ''}` : ''}: ${stop(flat(at.why))}${at.sure ? '' : ' A reader says so.'}`, 6) }
  if (one.clashes?.length) { t.say('\n  What can\'t both be true:'); for (const at of one.clashes) t.say(`    Line ${at.line} here, and line ${at.other} of proposal ${at.number}.`) }
  if (!open) return
  t.say(`\n  What it costs to make: ${one.dollars ? price(one) : 'nothing. Nothing has to be built for it.'}`)
  if (one.beside) t.say(`  It is being tried here: ${one.beside}`)
  t.say(one.state === 'beside' ? `  To take it: ${ctx.type('make', one.number, '--take')}\n  To leave it: ${ctx.type('make', one.number, '--leave')}` : `  To have it made: ${ctx.type('make', one.number)}`)
}
/** The proposal that is meant: the one with this number, or the only one that waits. */
async function which(ctx, given, states, none) {
  const all = await ctx.s.ask('proposed')
  if (given !== undefined) { const number = whole(given, 'NUMBER', ctx.command), one = all.find(one => one.number === number); if (!one) throw new Wrong('not_found', `There is no proposal ${number}.`, `\`${ctx.type('proposed')}\` shows which ones there are.`); return one }
  const list = all.filter(one => states.includes(one.state))
  if (list.length === 1) return list[0]
  throw new Wrong(list.length ? 'bad_input' : 'nothing', list.length ? `It isn't clear which proposal is meant: ${listed(list.map(one => `${one.number} (${short(one.name, 60)})`))}.` : none, list.length ? 'Name its number as well.' : `\`${ctx.type('proposed')}\` shows which ones there are.`)
}
export async function proposed(ctx) {
  const { t, s, args, options } = ctx, ways = ['without', 'add', 'same', 'contradictions'].filter(one => options[one] !== undefined)
  if (ways.length > 1) throw misread(`One of ${listed(ways.map(one => `--${one}`))} at a time.`, 'proposed')
  if (options.why !== undefined && options.without === undefined) throw misread('--why goes with --without.', 'proposed')
  if (ways.length) {
    let one = await which(ctx, args[0], ['waits', 'beside'], 'No proposal waits.'); const { number } = one
    if (ways[0] === 'contradictions') return run(ctx, { kind: 'contradictions', number })
    if (ways[0] === 'add') await s.do('propose', { number, lines: [{ page: pageName(ctx, options.add[0]), text: options.add[1] }] })
    else {
      const given = options.without ?? options.same, hit = /^(?:(.+):)?(\d+)$/.exec(given)
      if (!hit) throw misread(`--${ways[0]} takes the number of a line, as \`canon proposed\` shows it, and not "${given}".`, 'proposed')
      const lines = one.lines.filter(line => line.line === Number(hit[2]) && (!hit[1] || line.page === pageName(ctx, hit[1])))
      if (!lines.length) throw new Wrong('not_found', `Proposal ${number} has no line ${given}.`, `\`${ctx.type('proposed', number)}\` shows its lines.`)
      if (lines.length > 1) throw new Wrong('bad_input', `Proposal ${number} has a line ${hit[2]} on ${listed(lines.map(line => line.page))}.`, `Name the page as well, such as --${ways[0]} ${lines[0].page}:${hit[2]}`)
      const [line] = lines; if (options.text !== undefined && ![line.text, line.was].filter(Boolean).map(flat).includes(flat(options.text))) throw new Wrong('changed', `Line ${given} of proposal ${number} is another one now: "${line.text ?? line.was}" Nothing was changed.`, 'If you mean this one, say it again without --text.', { text: line.text ?? line.was })
      if (options.without !== undefined) await s.do('unpropose', { number, page: line.page, line: line.line, ...(options.why ? { why: options.why } : {}) })
      else { if (line.was == null || line.text == null) throw new Wrong('bad_input', `Line ${given} is ${line.was == null ? 'a new one' : 'one that goes'}, so there are no words before and after that could mean the same.`, 'This is for a line that would read differently.'); await s.do('propose', { number, lines: [{ page: line.page, was: line.was, text: line.text, same: true }] }) }
    }
    ;[one] = await s.ask('proposed', { number }); if (t.json) t.value([one]); else show(ctx, one); return 0
  }
  const list = args[0] !== undefined ? [await which(ctx, args[0])] : await s.ask('proposed')
  if (t.json) { t.value(list); return 0 }
  if (!list.length) t.say(`Nothing is proposed. \`${ctx.type('say', '"TEXT"')}\` makes a proposal of what you have noticed, and \`${ctx.type('propose', '--from', 'BRANCH')}\` of other pages.`)
  list.forEach((one, i) => { if (i) t.say(''); show(ctx, one, args[0] === undefined) }); return 0
}
const pageName = (ctx, name) => { const id = name.replace(/^canon\//, ''); return ctx.project.pages.find(page => page.id === id || page.id === `${id}.md` || page.title === name)?.id ?? (id.endsWith('.md') ? id : `${id}.md`) }

export async function make(ctx) {
  const { t, s, args, options } = ctx, ways = ['back', 'try', 'take', 'leave'].filter(one => options[one])
  if (ways.length > 1) throw misread(`One of ${listed(ways.map(one => `--${one}`))} at a time.`, 'make')
  const [way] = ways, one = await which(ctx, args[0], { back: ['made', 'making'], take: ['beside'] }[way] ?? ['waits', 'beside'], { back: 'No proposal was made, so there is nothing to put back.', take: 'No proposal is being tried.' }[way] ?? 'No proposal waits.'), { minutes, ...given } = limits(options)
  if (minutes !== undefined) t.tell('A proposal has its own limit in time, so --minutes changes nothing here.')
  await s.app(); if (s.said) t.tell(s.said)
  t.tell(`Proposal ${one.number}: ${stop(flat(one.name))}`)
  const planned = [undefined, 'try'].includes(way) ? await enough(ctx, one, given) : null
  // Under a budget nobody is asked, and Work says whether each part is changed or made anew only when it asks. A proposal
  // that was tried before may go on from that, or not be built at all, so of such a one it is said once it has begun.
  const budget = planned && (await s.ask('status')).left != null, again = way === 'try' && one.state === 'beside'
  if (budget && !again) for (const row of changedOrAnew(ctx, one, planned)) t.tell(row)
  if (['try', undefined].includes(way) && one.dollars) await within(ctx, one)
  const before = await marks(ctx)
  /** What a command from the project needs is said together with the cost, and not only after that. */
  const extra = async error => { if (error.code !== 'cost') return {}; const { needs, command } = await s.ask('offer', { kind: 'round', ...given }); return needs.includes('trust') ? { needs: ['trust'], command } : {} }
  const out = await doing(ctx, 'make', { number: one.number, ...given, ...(way === 'try' ? { beside: true } : way ? { then: way } : {}) }, { go: way === 'try' ? 'Have it tried?' : 'Have it made?', extra }).catch(async error => {
    // Work puts the lines onto the pages before it finds that the money isn't enough.
    if (![undefined, 'try'].includes(way)) throw error
    const [now] = await s.ask('proposed', { number: one.number }).catch(() => [])
    if (one.state === 'waits' && now?.state === 'making') { error.next = `Its lines are on the pages now, and nothing was built from them. ${ctx.type('make', one.number, '--back')} takes them out again, and ${ctx.type('round')} builds them. ${error.next ?? ''}`.trim() }
    throw error
  })
  const address = async () => { const [now] = await s.ask('proposed', { number: one.number }), at = out.address ?? now?.beside; if (way === 'try' && now?.state === 'beside') { if (at) t.say(`It runs beside what is in use: ${typeof at === 'string' ? at : at.address}`); t.say(`To take it: ${ctx.type('make', one.number, '--take')}\nTo leave it: ${ctx.type('make', one.number, '--leave')}`) } }
  if (way === 'try') ctx.trying = one.number
  if (budget && again) for (const job of (await s.ask('jobs')).filter(job => job.kind === 'build' && out.jobs.includes(job.number))) t.tell(`${called(ctx, job.part)} is ${job.from != null ? `changed, going on from build ${job.from}` : 'made anew'}.`)
  if (out.jobs.length || out.waits) { const code = await follow(ctx, 'round', out, before); if (!options['no-wait']) await address(); return code }
  if (t.json) { t.value({ jobs: [], ...(out.round != null ? { round: out.round } : {}) }); return 0 }
  // Work names no page for a line that the proposal took out.
  t.say((out.says && placed(out.says, one.lines)) ?? { back: 'Its lines are out of the pages again.', take: 'It is on the pages now, and what was tried is in use.', leave: 'It was left. Nothing else has changed.', try: 'It was tried already.' }[way] ?? 'It is made.'); await address(); return 0
}

/**
 * Work puts the lines onto the pages before it finds that the money isn't enough to begin with. An offer of the same
 * round finds that out and changes nothing, so it is asked first. Gives the parts that the proposal is about, with the
 * lines that it has for each, and the offer. Gives null if nothing would be built.
 */
async function enough(ctx, one, given) {
  if (!['waits', 'beside'].includes(one.state)) return null
  const parts = (await partsOf(ctx)).filter(part => part.name !== '*'), changed = one.lines.filter(line => line.was !== line.text && !line.same)
  // A page that isn't there yet belongs to the part of the page that will lead to it, which the record of the proposal names.
  const raw = readJson(path.join(String(ctx.s.place), '.canon', 'proposals.json'), []).find(other => other.number === one.number)?.lines ?? []
  const partAt = (id, seen = new Set()) => { const page = ctx.project.pages.find(page => page.id === id); if (page) return page.part; seen.add(id); return raw.filter(line => line.page === id && line.under && !seen.has(line.under)).map(line => partAt(line.under, seen))[0] }
  const about = changed.map(line => [partAt(line.page), line])
  const list = !changed.length ? [] : parts.map(part => ({ part, lines: parts.length === 1 ? changed : about.filter(([name]) => name === part.name).map(([, line]) => line) })).filter(one => one.lines.length)
  if (!list.length) return null
  try { return { list, offer: await ctx.s.ask('offer', { kind: 'round', parts: list.map(one => one.part.name), ...given }) } } catch (error) {
    // Whatever else stands in the way is for `make` to say.
    if (error.code === 'budget') { const truly = await enoughFor(ctx, { kind: 'round', parts: list.map(one => one.part.name) }, error); throw new Wrong('budget', `${truly.message} Nothing was changed.`, truly.next) }
    return null
  }
}
/**
 * Whether each part is changed or made anew once the proposal is in the pages, and why (canon/app/keeper/due.md, "Changed
 * or made anew"). The offer knows only the pages as they are, so the lines of the proposal are counted with them, and the
 * words are Work's own.
 */
function changedOrAnew(ctx, one, { list, offer }) {
  return list.map(({ part, lines }) => {
    const now = offer.jobs.find(job => job.kind === 'build' && job.part === part.name)
    if (!now) return null
    const count = part.lines.filter(line => line.unmade).length + part.gone.length + lines.length
    const all = part.lines.length + lines.filter(line => line.was == null).length - lines.filter(line => line.text === null).length
    // Where it is made anew for more than its lines, such as for a changed pack, that stays so.
    const kept = now.anew && /made\.|made\b.*isn't here|pack|old words|never built/.test(now.why) && !/nothing on its pages/.test(now.why)
    const change = Boolean(part.built) && !kept && count <= all / 3
    const why = !part.built ? 'it was never built' : kept ? now.why : change ? `only ${count} of its ${all} lines ${count === 1 ? 'is' : 'are'} new, changed, gone or to mend` : `${count} lines are new, changed, gone or to mend, and that is more than a third of its ${all}`
    return `${called(ctx, part.name)} is ${change ? 'changed' : 'made anew'}, because ${why.replace(/\.$/, '')}.`
  }).filter(Boolean)
}
/**
 * Work names no page for a line that was taken out and can't be put back where it was. The proposal knows it. A line can
 * have quotation marks in it, so each is found by its own words and not by the marks around them.
 */
const placed = (says, lines) => says.split('" on undefined').reduce((done, next) => {
  // Where in what stands before the mark the words of a line begin: at their end, or cut short with "…".
  const at = line => { const words = flat(line.was ?? line.text), seen = flat(done); return !words ? -1 : seen.endsWith(`"${words}`) ? seen.length - words.length : seen.endsWith('…') ? seen.lastIndexOf(`"${words.slice(0, 40)}`) : -1 }
  const hit = lines.map(line => [at(line), line.page]).filter(one => one[0] >= 0).sort((a, b) => b[0] - a[0])[0]
  return `${done}"${hit ? ` on ${hit[1]}` : ''}${next}`
})

// ---- what is the owner's to decide

const DOES = { keep: 'The page then says what the software does already.', change: 'It changes the page, and the software has to follow.', build: 'It changes no page. The software has to be mended.', right: 'It changes no page. It is right as it is.', accept: 'It changes no page. It is accepted as it is.', any: 'It changes no page. Whoever builds next may choose.', use: 'It changes no page. What this round built is put in use.', nothing: 'It changes no page.' }
const UNDONE = { easily: '', hardly: ' It can hardly be undone.', never: ' It can\'t be undone.' }
export async function decide(ctx) {
  const { t, s, args, options } = ctx
  if (options.again) { if (args.length) throw misread('--again has the whole list made once more, so no number goes with it.', 'decide'); return run(ctx, { kind: 'sort' }) }
  if (args.length === 1) throw misread('Say the answer as well: a letter, later, drop, or your own words in quotes.', 'decide')
  if (args.length) {
    const number = whole(args[0], 'NUMBER', 'decide'), owner = ownerOnly(ctx), known = await s.ask('decide'), one = [...known.list, ...known.waits ?? [], ...known.by_builders ?? [], ...known.by_canon ?? []].find(one => one.number === number)
    // Whatever waits for this answer goes on by itself in the app, so it has to be there to notice.
    if (one?.kind === 'round' || one?.round != null || one?.tickets?.length || (await s.ask('said')).some(said => said.thing === number)) await s.app()
    const out = await doing(ctx, 'decide', { number, answer: args[1] }); await record(ctx, `To the question ${number}${one ? `, "${short(one.text ?? one.asked, 300)}"` : ''}, the answer is "${args[1]}".`, owner)
    if (t.json) { t.value(out); return 0 }
    if (out.state === 'later') t.say('It is left for later, and stays on the list.')
    else if (out.state === 'dropped') t.say('It is thrown away.')
    else {
      const hit = one?.answers?.find?.(answer => answer.letter === out.answer); if (hit) t.say(`${out.answer}: ${stop(flat(hit.text))}`)
      if (out.already) t.say('The page says so already, so nothing had to be written.')
      if (out.pages?.length) t.say(`This is on ${listed(out.pages)} now. ${out.needs === 'build' ? 'The page wants something new, and the software has to follow.' : 'It says what the software does already.'}`)
      else if (out.proposal != null) t.say(`It changes proposal ${out.proposal}, and no page. ${ctx.type('proposed', out.proposal)}`)
      else if (out.used) t.say('What was built is in use now.')
      else t.say(out.needs === 'build' ? 'No page was changed. Only the software is wrong, and it has to be mended.' : 'It is remembered, and no page was changed.')
      if (out.besides?.length) t.say('The page also has other changes that nobody has built yet, so it has to be built all the same.')
      if (out.needs) t.say(`No work was started. When you want it: ${ctx.type(out.needs === 'build' ? 'round' : 'check')}`)
    }
    const rest = await s.ask('decide'), next = rest.list.find(one => one.state === 'open' && one.number !== number)
    if (next) { t.say('\nThe next one:'); question(ctx, next) }
    return 0
  }
  const value = await s.ask('decide', options.old ? { old: true } : {})
  if (t.json) { t.value(value); return 0 }
  for (const one of value.happened ?? []) t.say(typeof one === 'string' ? one : one.text)
  if (value.happened?.length) t.say('')
  if (value.unsorted) t.say(typeof value.unsorted === 'string' ? value.unsorted : 'Nobody has sorted this yet, so it is what the app knows by itself, without recommendations.')
  if (!value.list.length) t.say(options.old ? 'Nothing was decided yet.' : 'Nothing waits for you.')
  value.list.forEach((one, i) => { if (i) t.say(''); question(ctx, one) })
  const by = [...(value.by_builders ?? []).map(one => ({ ...one, who: 'a builder' })), ...(value.by_canon ?? []).map(one => ({ ...one, who: 'Canon' }))]
  if (options.all) {
    if (value.waits?.length) { t.head('What waits beyond these'); value.waits.forEach((one, i) => { if (i) t.say(''); question(ctx, one) }) }
    if (by.length) { t.head('What was decided for you'); for (const one of by) { t.say(`${one.number}. ${flat(one.asked ?? one.text ?? '')} ${stop(flat(one.decided ?? ''))}${UNDONE[one.undone] ?? ''} ${capital(one.who)} decided it${one.part ? `, for ${called(ctx, one.part)}` : ''}.${one.reason ? ` ${stop(flat(one.reason))}` : ''}${one.answer ? ` Your answer: ${{ keep: 'keep it', any: 'it makes no difference' }[one.answer] ?? one.answer}.` : ''}`, 4) } t.say(`\n\`${ctx.type('decide', 'NUMBER', 'keep')}\` keeps one, \`any\` says that it makes no difference, and other words in quotes change it.`) }
  } else if (!options.old) {
    const waits = value.waits?.length ?? 0, says = [waits ? `${many(waits, 'more thing')} ${waits === 1 ? 'waits' : 'wait'} for you` : '', by.length ? `${many(by.length, 'thing')} ${by.length === 1 ? 'was' : 'were'} decided for you` : ''].filter(Boolean)
    if (says.length) t.say(`\n${listed(says)}. \`${ctx.type('decide', '--all')}\` shows ${says.length === 1 && (waits === 1 || by.length === 1) ? 'it' : 'them'}.`)
  }
  if (!t.person && !options.old && value.list.some(one => one.state === 'open')) t.say('\nOnly the owner decides. Pass on what they said with --owner "THEIR WORDS".')
  return 0
}
function question(ctx, one) {
  const { t } = ctx
  t.say(`${one.number}. ${flat(one.text)}${{ later: ' (left for later)', settled: ` (decided: ${one.answer})`, dropped: ' (thrown away)' }[one.state] ?? ''}`, 3)
  if (one.seen) t.say(`   Seen: ${stop(flat(one.seen))}`)
  if (one.picture) t.say(`   The picture: ${typeof one.picture === 'string' && one.picture.includes('/') ? one.picture : `seen/${one.picture}`}`)
  for (const answer of one.answers ?? []) {
    t.say(`   ${answer.letter}) ${stop(flat(answer.text))} ${answer.changes?.length ? 'It changes the page:' : DOES[answer.does] ?? ''}`.trimEnd(), 6)
    for (const { page, old, new: is } of answer.changes ?? []) { if (old != null) t.say(`        ${page}, before: "${short(old, 600)}"`, 10); t.say(is == null ? '        It goes.' : `        ${old == null ? `${page}, new` : 'now'}: "${short(is, 600)}"`, 10) }
  }
  if (!['settled', 'dropped'].includes(one.state)) {
    t.say(one.recommended ? `   Recommended: ${one.recommended}.${one.reason ? ` ${stop(capital(flat(one.reason)))}` : ''}` : '   Nothing is recommended.')
    if (one.continues) t.say(`   Without an answer: ${stop(flat(one.continues))}${one.by_itself ? ` Canon takes what it recommends on ${String(one.by_itself).slice(0, 10)}.` : ''}`)
    t.say(`   ${ctx.type('decide', one.number, one.recommended ?? one.answers?.[0]?.letter ?? '"YOUR OWN WORDS"')}`)
  }
}

/** Only the owner says this. Without a terminal, their own words have to be there. Gives them, or null in a terminal. */
export function ownerOnly(ctx) {
  const { t, options } = ctx; if (options.owner || t.person) return options.owner ?? null
  throw new Wrong('bad_input', 'Only the owner says this, and there is no terminal here in which they could. Nothing was changed.', `Ask them, and pass on what they said: ${ctx.again('--owner', '"THEIR WORDS"')}`, { missing: ['owner'] })
}
/** Keeps the owner's words beside what they decided, where what was said is kept. */
async function record(ctx, what, owner) {
  if (!owner) return
  const { number } = await ctx.s.do('say', { text: `The owner said: ${owner}\n${what}`, later: true }); await ctx.s.do('say', { number, state: 'settled' })
}
