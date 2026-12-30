// Where it stands: status, pages, find, matters, changes, stock, notes and costs.
import fs from 'node:fs'
import path from 'node:path'
import { Wrong, misread, whole } from './args.js'
import { lastPrinted, printed } from './reach.js'
import { capital, flat, left, listed, many, money, short, stop, time, typed, when } from './terminal.js'

export const STATES = { never_built: 'Not built yet', changed: 'Has to be built', not_true: 'Not everything is true', not_checked: 'Has lines that have to be tried', to_look_at: 'Somebody couldn\'t tell', perhaps_changed: 'Perhaps to be built again', done: 'Done', unknown: 'Nobody knows what was built' }
export const KINDS = { build: 'build', check: 'check', sort: 'sorting', read: 'reading', say: 'taking in what was said', take: 'taking in tickets', light: 'light', explain: 'explaining', contradictions: 'looking for contradictions', sentences: 'turning lines into sentences', verify: 'trying the tests' }
export const RUNNING = ['waiting', 'running']

// ---- names and lines

/** What a part is called here. The whole is `*` in files, which a terminal would read as something else. */
export const called = (ctx, part) => part === '*' ? ctx.project?.name ?? 'the whole' : part ?? 'the project'
export const partOf = (ctx, name) => name === ctx.project?.name && !ctx.parts?.some(one => one.name === name) ? '*' : name
export async function partsOf(ctx) { return ctx.parts ??= (await ctx.s.ask('status')).parts }
/** The part that somebody named, or a refusal that names all. */
export async function thePart(ctx, name) {
  const parts = await partsOf(ctx), found = parts.find(one => one.name === name) ?? parts.find(one => one.name === '*' && [ctx.project?.name, '*'].includes(name)) ?? parts.find(one => called(ctx, one.name).toLowerCase() === name.toLowerCase()) ?? (parts.length === 1 && ctx.project?.name === name ? parts[0] : null)
  if (!found) throw new Wrong('not_found', `There is no part called ${name}.`, `These are the parts: ${listed(parts.map(one => typed(called(ctx, one.name))))}.`)
  return found
}
/** Remembers the numbers that are printed: [{ part, line, text }]. */
export const remember = (ctx, rows) => printed(ctx.s.place, rows)
export const linesOf = parts => parts.flatMap(part => part.lines.map(line => ({ part: part.name, line: line.number, text: line.text })))
/**
 * The line with this number, if it still has the words that it had when it was last printed here, or that --text says.
 * Otherwise it is refused with what the line is now.
 */
export async function theLine(ctx, name, given, text = ctx.options.text) {
  const part = await thePart(ctx, name), number = whole(given, 'LINE', ctx.command), line = part.lines.find(one => one.number === number), before = text !== undefined ? flat(text) : lastPrinted(ctx.s.place, part.name, number), call = called(ctx, part.name)
  if (!line) throw new Wrong(before === undefined ? 'not_found' : 'changed', `${call} has no line ${number}${before === undefined ? '' : ' any more'}. Nothing was changed.`, `Its lines are 1 to ${part.lines.length}. \`${ctx.type('status')}\` shows them as they are now.`, { text: null })
  if (before !== undefined && flat(line.text) !== before) {
    const now = text === undefined ? null : part.lines.find(one => flat(one.text) === before)
    remember(ctx, [{ part: part.name, line: number, text: line.text }])
    throw new Wrong('changed', `Line ${number} of ${call} is another one now: "${line.text}" Nothing was changed.`, now ? `The line with these words has the number ${now.number} now.` : 'If you mean this one, say it again.', { text: line.text })
  }
  return { part, line, call }
}
const quote = text => `"${flat(text)}"`
/** A line with its number, as it can be named in another command. */
export const row = (ctx, part, line, text) => `  ${typed(called(ctx, part))} ${line ?? '-'}  ${quote(text)}`
export const STATE = line => line.accepted ? 'accepted' : line.conflicting ? 'two answers disagree' : line.stale ? 'out of date' : line.answer === true ? 'true' : line.answer === false ? 'not true' : line.answer === null ? 'nobody could tell' : 'not tried'
/** Who said it, in words. */
export const BY = by => ({ person: 'the owner', ai: 'an AI', builder: 'the builder', program: 'a program' })[by] ?? 'a checker'

// ---- jobs

export function linked(job) {
  if (!job.harbour) return null
  const { dispatch_id: id, stop, stop_at: at, gone } = job.harbour
  return [id ? `linked to dispatch ${id} at Harbour` : 'not linked to a dispatch at Harbour yet', stop === 'confirmed' ? `Stop was confirmed${at ? ` at ${when(at)}` : ''}` : stop === 'asked' ? 'Stop was asked for and isn\'t confirmed yet' : null, gone ? 'its folder is gone' : null].filter(Boolean).join(', ')
}
export const jobName = (ctx, job) => `Job ${job.number}, ${KINDS[job.kind] ?? job.kind}${job.part ? ` of ${called(ctx, job.part)}` : ''}${{ missed: ', for what was missed', wish: ', with a wish' }[job.eyes] ?? ''}`

// ---- parts beside one that was built again

/**
 * The parts that nobody has tried since a part beside them was built again without them (canon/app/keeper/due.md,
 * "Trying"), as a sentence and the command. Null if there are none.
 */
export function besideSays(ctx, parts, jobs) {
  const own = parts.filter(part => part.name !== '*')
  if (own.length < 2) return null
  const builds = jobs.filter(job => job.kind === 'build'), used = name => builds.find(job => job.part === name && job.in_use)
  const again = name => builds.filter(job => job.part === name && (job.in_use || job.was_in_use)).length > 1
  const together = (a, b) => (a.round != null && a.round === b.round) || Math.abs(Date.parse(a.started) - Date.parse(b.started)) < 2000
  const tried = (name, since) => jobs.some(job => job.kind === 'check' && job.part === name && job.number > since && ['done', ...RUNNING].includes(job.state))
  const causes = new Set(), due = own.filter(part => {
    const mine = used(part.name)
    const since = mine ? own.filter(other => { const its = other !== part && used(other.name); return its && again(other.name) && its.number > mine.number && !together(its, mine) && !tried(part.name, its.number) }) : []
    for (const other of since) causes.add(other.name)
    return since.length > 0
  })
  if (!due.length) return null
  const names = list => listed(list.map(name => called(ctx, name)))
  // What has an answer is only tried again when that is asked for.
  const command = ctx.type('check', ...due.map(part => typed(called(ctx, part.name))), ...(due.every(part => part.due?.length) ? [] : ['--again']))
  return { says: `${names([...causes])} ${causes.size === 1 ? 'was' : 'were'} built again, and ${names(due.map(part => part.name))} beside ${causes.size === 1 ? 'it' : 'them'} ${due.length === 1 ? 'hasn\'t' : 'haven\'t'} been tried since. It is worth trying ${due.length === 1 ? 'it' : 'them'}:`, command }
}

// ---- status

/** Which kind of folder this is, and the one command that goes on from there. */
export function kindSays(ctx) {
  const { project } = ctx, begin = ctx.type('new', '"SENTENCE"')
  if (project.looking) return { says: 'There is no description in this repository, so there is nothing to look at.', next: null }
  if (project.kind === 'loose') { const names = (project.loose ?? []).map(one => one.title), more = names.length - 6; return { says: `There are pages here, and no description yet: ${listed([...names.slice(0, 6), ...(more > 0 ? [many(more, 'more', 'more')] : [])])}. If they are your description, they are copied into canon/, and the old ones stay where they are.`, next: ctx.type('new', '--pages') } }
  if (project.kind === 'software') return { says: 'There is software here, and no description of it yet. Nothing that is there will be touched. Say in one sentence what this software is for.', next: begin }
  if (project.kind === 'elsewhere') return { says: 'This folder has nothing to do with one piece of software, as a home folder hasn\'t. Make a new folder, go there, and say in one sentence what you would like to make.', next: 'canon new "SENTENCE"' }
  return { says: 'This folder is empty. Say in one sentence what you would like to make. Writing it down costs nothing.', next: begin }
}
/** The next step as a command. */
export function nextCommand(ctx, to, parts = []) {
  if (!to) return null
  const names = list => (list ?? []).map(name => typed(called(ctx, name)))
  if (to.do) return { new: ctx.project.kind === 'loose' ? ctx.type('new', '--pages') : ctx.type('new', '"SENTENCE"'), first: ctx.type('status', '--first', 'PAGE'), copy: ctx.type('copy'), say: ctx.type('say', '"TEXT"') }[to.do] ?? null
  if (to.open) return ctx.type('open', typed(to.open))
  if (to.show) return ctx.type(...({ changes: ['changes'], decide: ['decide'], proposed: ['proposed'], stocks: ['stock', '"NAME"'], jobs: ['wait'], status: ['status'], folders: ['projects'] }[to.show] ?? ['status']))
  if (to.offer) { const { kind, failed, round, parts } = to.offer; return failed != null ? ctx.type('again', failed) : round != null ? ctx.type('again') : ctx.type(kind === 'sort' ? 'decide' : kind, ...(kind === 'sort' ? ['--again'] : []), ...names(parts)) }
  if (typeof to.go === 'string') {
    const hit = /^(.*):(\d+)$/.exec(to.go); if (!hit) return to.go ? ctx.type('light', typed(to.go)) : null
    const part = parts.find(one => one.lines.some(line => line.page === hit[1] && line.number === Number(hit[2])))
    return part ? ctx.type('answer', typed(called(ctx, part.name)), hit[2], 'mend') : null
  }
  return null
}
export function counts(part) {
  const untried = part.lines.length - part.true - part.not_true - part.cannot_tell - part.accepted - part.conflicting - part.stale, rows = [[part.true, 'true', 'true'], [part.accepted, 'accepted', 'accepted'], [part.not_true, 'not true', 'not true'], [part.conflicting, 'with two answers that disagree', 'with two answers that disagree'], [part.cannot_tell, 'that nobody could tell', 'that nobody could tell'], [untried, 'not tried', 'not tried'], [part.stale, 'out of date', 'out of date']]
  return `${many(part.lines.length, 'line')}${part.lines.length ? `: ${rows.filter(one => one[0]).map(([n, word]) => `${n} ${word}`).join(', ')}` : ''}.${part.carried ? ` ${part.carried} of the answers ${part.carried === 1 ? 'was' : 'were'} carried over.` : ''}`
}
/** What the tests from the pages said last about one part, in a sentence (canon/app/work/verifying.md, "What one sees"). */
export function testsSay(one) {
  if (one.needs) return `The tests from the pages can't be tried here: ${stop(flat([one.needs].flat().join(' ')))}`
  if (one.left) return `The tests from the pages are being tried: ${one.left.tried} of ${one.left.of}, ${one.left.no} said no, about ${time(one.left.seconds / 60)} still.`
  return `${many(one.tests, 'test')} from the pages: ${one.yes} yes, ${one.no} no, ${one.unknown} that nobody could tell. ${one.with_test} of its ${many(one.lines, 'line')} ${one.with_test === 1 ? 'has' : 'have'} one.`
}
/** What `verified` answers. An app that knows nothing about such tests has none. */
export const verified = ctx => ctx.s.ask('verified').catch(error => { if (['not_found', 'bad_input'].includes(error.code)) return []; throw error })
export async function status(ctx) {
  const { t, s, project } = ctx, value = await s.ask('status'); ctx.parts = value.parts; remember(ctx, linesOf(value.parts))
  if (t.json) { t.value(value); return 0 }
  if (project.kind !== 'described') { const { says, next } = kindSays(ctx); t.say(says); if (next) t.say(`\n  ${next}`); return 0 }
  const { sentences, next, parts } = value
  for (const one of sentences) if (one.kind !== 'help') t.say(one.text)
  const command = nextCommand(ctx, next?.to, parts)
  if (next) { t.say(`\nNext: ${next.text}`); if (command) t.say(`  ${command}`) }
  if (next?.to?.go && /:\d+$/.test(next.to.go) && command) t.say(`  or: ${command.replace(' answer ', ' accept ').replace(/ mend\b/, ' "WHY"')}`)
  const near = parts.length > 1 ? besideSays(ctx, parts, await s.ask('jobs')) : null
  if (near) t.say(`\n${near.says}\n  ${near.command}`)
  const tests = await verified(ctx)
  t.head('The parts')
  for (const part of parts) {
    // While a part is being built, how it stood before would read as if nothing went on.
    const at = value.working.find(job => job.kind === 'build' && job.part === part.name), state = at ? `${at.state === 'waiting' ? 'Waits to be built' : 'Being built'}${part.built ? ' again' : ''}, by job ${at.number}.` : `${STATES[part.state] ?? part.state}. ${stop(part.why ?? '')}`
    t.say(`${called(ctx, part.name)}${part.name === '*' ? ', the whole' : ''}: ${state}`, 2)
    t.say(`  ${counts(part)}`)
    for (const one of tests.filter(one => one.part === part.name)) t.say(`  ${testsSay(one)}`, 4)
  }
  const rows = parts.flatMap(part => part.lines.map(line => ({ ...line, part: part.name }))), list = (title, keep, more) => { const mine = rows.filter(keep); if (!mine.length) return; t.head(title); for (const line of mine) { t.say(row(ctx, line.part, line.number, line.text), 4); const saw = more?.(line); if (saw) t.say(`    ${saw}`) } }
  const saw = line => [line.matters && `It matters most: ${stop(flat(line.matters))}`, line.saw ? `${line.by ? `${capital(BY(line.by))} saw` : 'Seen'}: ${stop(flat(line.saw))}` : 'What was seen: not recorded.', line.turned === 'software' ? 'It was true before, and the software has changed since.' : line.turned === 'harder' ? 'It was called true before, and somebody looked harder.' : null, line.mend ? 'It is to be mended.' : null, line.waits].filter(Boolean).join(' ')
  list('What isn\'t true', line => line.answer === false && !line.accepted && !line.stale && !line.conflicting, saw)
  list('Where two answers disagree', line => line.conflicting, line => line.against ? `One says ${STATE({ answer: line.answer })}: ${short(line.saw ?? 'not recorded', 300)} The other says ${STATE({ answer: line.against.answer })}: ${short(line.against.saw ?? 'not recorded', 300)}` : null)
  list('What nobody could tell', line => line.answer === null && !line.accepted && !line.stale && !line.conflicting, saw)
  list('What is out of date', line => line.stale, line => line.stale)
  const due = rows.filter(line => parts.find(part => part.name === line.part).due?.includes(line.number) && line.answer === undefined && !line.stale)
  if (due.length && parts.some(part => part.built || part.own)) { t.head('What has to be tried'); for (const line of due.slice(0, 20)) t.say(row(ctx, line.part, line.number, line.text), 4); if (due.length > 20) t.say(`  and ${many(due.length - 20, 'more line')}. \`${ctx.type('review')}\` counts all of them.`) }
  if (value.working.length) { t.head('Under way'); for (const job of value.working) t.say(`${jobName(ctx, job)}, ${job.state === 'waiting' ? 'waits to begin' : `since ${when(job.started)}`}${job.harbour ? `, ${linked(job)}` : ''}.${job.why ? ` ${job.why}` : ''}`, 2) }
  if (value.decide) t.say(`\n${many(value.decide, 'thing')} ${value.decide === 1 ? 'waits' : 'wait'} for the owner: ${ctx.type('decide')}`)
  t.say(`\nWhat it cost so far: ${value.cost === null ? 'not known' : `${money(value.cost)}, as the workers report it`}.${value.left !== null && value.left !== undefined ? ` ${capital(left(value.left))} of the budget.` : ''}`)
  if (value.failed) t.say(`The newest couldn't be fetched: ${stop(value.failed.said ?? '')} ${value.failed.next ?? ''}`)
  return 0
}

export async function pages(ctx) {
  const { t, project } = ctx
  if (t.json) { t.value(project); return 0 }
  const depth = new Map(); for (const page of project.pages) depth.set(page.id, page.parent && depth.has(page.parent) ? depth.get(page.parent) + 1 : 0)
  for (const page of project.pages) {
    const n = word => page.lines.filter(line => !line.stale && !line.conflicting && line.answer === word).length, bad = [[n('not_true'), 'not true'], [page.lines.filter(line => line.conflicting).length, 'with two answers that disagree'], [n('cannot_tell'), 'that nobody could tell'], [page.lines.filter(line => line.stale).length, 'out of date'], [page.lines.filter(line => line.answer === undefined).length, 'not tried']].filter(one => one[0]).map(([n, word]) => `${n} ${word}`)
    const how = page.part === null || page.state === null ? `${many(page.lines.length, 'line')}, and no part is made from it` : `${STATES[page.state]?.toLowerCase() ?? page.state}. ${many(page.lines.length, 'line')}${n('true') ? `, ${n('true')} true` : ''}${bad.length ? `, ${bad.join(', ')}` : ''}`
    t.say(`${'  '.repeat(depth.get(page.id))}${page.title} (${page.id}): ${how}.${page.new ? ' New.' : ''}`, depth.get(page.id) * 2 + 4)
  }
  for (const one of project.missing ?? []) t.say(`${one.page} leads to ${one.to}, which isn't there.`)
  return 0
}

export async function find(ctx) {
  const { t, s, args } = ctx, list = await s.ask('find', { words: args.join(' ') }), part = new Map(ctx.project.pages.map(page => [page.id, page.part]))
  remember(ctx, list.map(one => ({ part: part.get(one.page), line: one.line, text: one.text })))
  if (t.json) { t.value(list); return 0 }
  if (!list.length) { t.say(`No line has these words: ${args.join(' ')}`); return 0 }
  for (const one of list) { const own = part.get(one.page) ?? null; t.say(own === null ? `  ${one.page}:${one.line}  ${quote(one.text)}` : row(ctx, own, one.line, one.text), 4); t.say(`    on ${one.page}`) }
  return 0
}

export async function matters(ctx) {
  const { t, s, options } = ctx, { add, not, care } = options
  if ([add, not, care].filter(Boolean).length > 1) throw misread('One of --add, --not and --care at a time.', 'matters')
  if (care) {
    if (!['little', 'usual', 'great'].includes(care)) throw misread(`--care takes little, usual or great, and not "${care}".`, 'matters')
    const out = await s.do('matter', { care }); if (t.json) t.value(out); else t.say(`This project gets ${care} care from now on.`); return 0
  }
  if (add || not) {
    const [name, number, why] = add ?? not, { part, line, call } = await theLine(ctx, name, number), ai = !t.person && !options.owner
    // The record of what matters knows only the owner, so what an AI says is said with the reason.
    const said = options.owner ? `The owner said: ${options.owner}` : null, reason = ai ? `An AI says so${why ? `: ${why}` : '.'}` : [why, said].filter(Boolean).join(' ') || undefined
    const out = await s.do('matter', { part: part.name, line: line.number, text: line.text, matters: Boolean(add), ...(reason ? { why: reason } : {}), ...(ai ? { by: 'ai' } : {}) })
    if (t.json) t.value(out); else { t.say(add ? 'This line matters most from now on:' : 'This line doesn\'t matter most any more:'); t.say(row(ctx, part.name, line.number, line.text), 4); if (ai) t.say(`It is written down as given by an AI, for ${call}.`) }
    return 0
  }
  const value = await s.ask('matters'); remember(ctx, value.lines)
  if (t.json) { t.value(value); return 0 }
  if (!value.lines.length) t.say(`No line was named as one that matters most. \`${ctx.type('matters', '--add', 'PART', 'LINE', '"WHY"')}\` names one.`)
  for (const line of value.lines) {
    t.say(row(ctx, line.part, line.line, line.text), 4)
    t.say(`    ${capital(line.state === 'cannot_tell' ? 'nobody could tell' : line.state === 'conflicting' ? 'two answers disagree' : STATE({ answer: line.answer, accepted: line.accepted, stale: line.state === 'stale' }))}. It matters because: ${stop(flat(line.why))}${line.by === 'canon' ? ' Canon proposed it.' : ''}`)
    if (line.behind?.length) t.say(`    Of little use without it: ${listed(line.behind.map(one => one.line != null ? `${called(ctx, one.part)} ${one.line}` : called(ctx, one.part)))}.`)
  }
  t.say(`\nCare: ${typeof value.care === 'string' ? value.care : `Canon proposes ${value.care.proposed}.${value.care.why ? ` Its reason: ${stop(short(value.care.why, 300))}` : ''} \`${ctx.type('matters', '--care', value.care.proposed)}\` agrees`}.`)
  return 0
}

export async function changes(ctx) {
  const { t, s, options, args } = ctx
  if (options.seen) { const out = await s.do('seen'); if (t.json) t.value(out); else t.say('The marks of what is new are gone.'); return 0 }
  const part = args[0] === undefined ? undefined : (await thePart(ctx, args[0])).name, list = await s.ask('changes', { ...(options.since ? { since: options.since } : {}), ...(part !== undefined ? { part } : {}) })
  if (t.json) { t.value(list); return 0 }
  const fresh = (await s.ask('standing')).find(one => one.kind === 'new'); if (fresh) t.say(`${fresh.text} \`${ctx.type('changes', '--seen')}\` takes the marks away.\n`)
  if (!list.length) { t.say(options.since ? 'Nothing has changed since then, as far as is known.' : 'No change is known yet.'); return 0 }
  list.forEach((one, i) => {
    t.say(`${i ? '\n' : ''}${when(one.when)}${one.id ? `  ${one.id.slice(0, 12)}` : ''}  ${short(String(one.what ?? '').split('\n')[0], 200)}`)
    if (one.made) t.say('  What was built changed as well.')
    for (const page of one.pages) { t.say(`  ${page.page}`); for (const line of page.lines) { if (line.was !== null && line.was !== undefined) t.say(`    ${line.is == null ? 'Gone' : 'Before'}: ${quote(line.was)}`, 6); if (line.is !== null && line.is !== undefined) t.say(`    ${line.was == null ? 'New' : 'Now'}: ${quote(line.is)}`, 6) } }
  })
  return 0
}

const WORDS = [['can', 'What one can do with it'], ['wrong', 'What is known to be wrong'], ['unknown', 'What nobody knows'], ['why', 'Why that is all right']]
const stockText = one => WORDS.map(([key, name]) => `${name}:\n${one[key] ?? 'not recorded'}`).join('\n\n')
/** The words in a file of the form that `canon stock --json` prints: `{ list, next: { can, wrong, unknown, why } }`. */
function stockFile(ctx, file) {
  const writes = `\`${ctx.type('stock', '--json')} > ${typed(file)}\` writes one with the words as they would be now, to change them.`
  let text; try { text = fs.readFileSync(path.resolve(file), 'utf8') } catch { throw new Wrong('not_found', `The file ${file} can't be read.`, writes) }
  let next; try { next = JSON.parse(text.replace(/^\uFEFF/, ''))?.next } catch {}
  const given = WORDS.filter(([key]) => next?.[key] !== undefined && next[key] !== null)
  if (!given.length || given.some(([key]) => typeof next[key] !== 'string')) throw new Wrong('bad_input', `${file} doesn't hold the words in the form that \`canon stock --json\` prints: \`next\`, with ${listed(WORDS.map(([key]) => `\`${key}\``))} as texts.`, writes)
  return Object.fromEntries(given.map(([key]) => [key, next[key]]))
}
export async function stock(ctx) {
  const { t, s, options, args } = ctx, value = await s.ask('stocks'), [name] = args
  if (options.list) {
    if (t.json) { t.value(value); return 0 }
    if (!value.list.length) t.say('Nobody has taken stock yet.')
    value.list.forEach((one, i) => { t.say(`${i ? '\n' : ''}stock:${one.number}  ${one.name}, ${when(one.when)}${one.revision ? `, at ${one.revision.slice(0, 12)}` : ''}. It cost ${money(one.cost)} since the time before.`); t.say(stockText(one)) })
    return 0
  }
  const words = options.edit ? stockFile(ctx, options.edit) : {}
  const next = { ...value.next, ...words }
  if (!name) {
    if (t.json) { t.value({ ...value, next }); return 0 }
    t.say(stockText(next)); t.say(`\nIt cost ${money(next.cost)} since the last time.`); t.say(`Kept with a name: ${ctx.type('stock', '"NAME"', ...(options.edit ? ['--edit', typed(options.edit)] : []))}`); return 0
  }
  const out = await s.do('stock', { name, can: next.can, wrong: next.wrong, unknown: next.unknown, why: next.why })
  if (t.json) { t.value(out); return 0 }
  t.say(stockText(next)); t.say(`\nThis is kept as ${name}, with the number ${out.number}. \`${ctx.type('compare', `stock:${out.number}`)}\` compares it with how it is later.`); return 0
}

export async function notes(ctx) {
  const { t, s, args } = ctx, parts = (await partsOf(ctx)).filter(one => one.name !== '*'), jobs = await s.ask('jobs')
  const part = args[0] !== undefined ? await thePart(ctx, args[0]) : [...parts].filter(one => one.number != null).sort((a, b) => b.number - a.number)[0] ?? parts[0]
  const number = part?.number ?? jobs.find(job => job.kind === 'build' && job.part === part?.name)?.number
  // Nothing has gone wrong where nobody has built anything yet: there is just nothing to show.
  if (number == null) {
    if (t.json) { t.value({ job: null, notes: null }); return 0 }
    t.say(part?.name === '*' ? 'The whole has no builder of its own, so it has no notes.' : `Nobody has built ${part ? called(ctx, part.name) : 'anything'} yet, so there are no notes.`)
    if (parts.length > 1) t.say(`Name one of the parts: ${listed(parts.map(one => typed(one.name)))}.`); else t.say(`\`${ctx.type('build')}\` has it built.`)
    return 0
  }
  const value = await s.ask('job', { number })
  if (t.json) { t.value(value); return 0 }
  t.say(value.notes?.trim() || `The builder of ${called(ctx, part.name)} left no notes.`)
  if (args[0] === undefined && parts.length > 1) t.say(`\nThese are the notes of ${called(ctx, part.name)}, the last part that was built. Others have some of their own: ${listed(parts.filter(one => one !== part && one.number != null).map(one => typed(one.name))) || 'none yet'}.`)
  return 0
}

export async function costs(ctx) {
  const { t, s, args } = ctx, value = await s.ask('costs', args[0] === undefined ? {} : { part: (await thePart(ctx, args[0])).name })
  if (t.json) { t.value(value); return 0 }
  if (!value.jobs.length) { t.say('No work was done here yet, so nothing was spent.'); return 0 }
  const NAME = one => one.kind === 'check' ? { missed: 'Trying, for what was missed', wish: 'Trying, with a wish' }[one.eyes] ?? 'Trying, line by line' : { build: 'Building', sort: 'Sorting', read: 'Reading', say: 'Taking in what was said', take: 'Taking in tickets', light: 'Light', explain: 'Explaining', contradictions: 'Looking for contradictions' }[one.kind] ?? one.kind
  const sum = (name, one) => t.say(`${name}: ${one.cost === null ? 'not known' : money(one.cost)}, ${many(one.jobs, 'job')}, ${time(one.minutes)}${one.lines ? `, ${many(one.lines, 'line')}${one.again ? `, ${one.again} of them tried or built before` : ''}` : ''}.${one.unknown ? ` ${one.unknown} of the jobs didn't tell the cost.` : ''}`, 2)
  sum('Everything', value.total); for (const one of value.kinds) sum(`  ${NAME(one)}`, one)
  t.say(`Thrown away, because it failed or was never put in use: ${money(value.thrown)}.`); t.say('This is what the workers report. With a subscription it counts towards that, and isn\'t charged.\n')
  for (const job of value.jobs) t.say(`${String(job.number).padStart(4)}  ${when(job.ended).slice(0, 16)}  ${NAME(job)}${job.part ? `, ${called(ctx, job.part)}` : ''}: ${job.cost === null ? 'cost not known' : money(job.cost)}, ${time(job.minutes)}${job.lines ? `, ${many(job.lines, 'line')}${job.again ? ` (${job.again} again)` : ''}` : ''}${job.model ? `, ${job.model}` : ''}${job.state === 'done' ? '' : `, ${{ failed: 'failed', cut_off: 'was cut off', stopped: 'was stopped' }[job.state] ?? job.state}`}`, 6)
  return 0
}
