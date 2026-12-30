// Having it made: what costs money is said and asked first, and then followed until it is finished
// (canon/app/command.md, "What has work done").
import { Wrong, misread, whole } from './args.js'
import { KINDS, RUNNING, besideSays, called, jobName, linked, linesOf, nextCommand, partsOf, remember, row, theLine, thePart } from './stands.js'
import { about, capital, flat, listed, many, money, short, stop as full, time, typed, when } from './terminal.js'
import { find as findApp, readJson, running, unbudgeted } from './reach.js'
import path from 'node:path'

const sleep = ms => new Promise(done => setTimeout(done, ms))
const FLAGS = { cost: '--yes', trust: '--trust', replace: '--replace' }

// ---- the yes

/** What was agreed to beforehand. */
export const agreedTo = options => [options.yes && 'cost', options.trust && 'trust', options.replace && 'replace'].filter(Boolean)
/** What goes with everything that has work done. */
export const limits = ({ max, minutes, model, worker }) => Object.fromEntries(Object.entries({ dollars: max, minutes, model, worker }).filter(one => one[1] !== undefined))
const most = ({ dollars, minutes }) => dollars == null ? null : `Never more than ${money(dollars)}${minutes ? `, and at most ${time(minutes)}` : ''}.`
export const price = one => [one.usual === null || one.usual === undefined ? 'Nobody has done this yet, so what it usually costs isn\'t known.' : `${about(one.usual)}.`, most(one)].filter(Boolean).join(' ')

/**
 * Gets a yes to everything in `needs` that wasn't agreed to beforehand: in a terminal by asking, and otherwise by
 * refusing with what is missing. Gives the list for `agreed`.
 */
export async function agree(ctx, { needs, usual = null, dollars = null, minutes = null, command = null, files = [], go = 'Start it?' }) {
  const have = agreedTo(ctx.options), missing = ['trust', 'replace', 'cost'].filter(one => needs.includes(one) && !have.includes(one)), { t } = ctx
  if (!missing.length) return have
  const SAYS = { cost: () => `the cost${dollars === null ? '' : `, at most ${money(dollars)}`} (--yes)`, trust: () => `running this on this computer: ${String(command ?? '').split('\n').join(' and ')} (--trust)`, replace: () => `replacing ${files.length ? `what the app didn't put there: ${listed(files.slice(0, 6))}${files.length > 6 ? ` and ${files.length - 6} more` : ''}` : 'files that the app didn\'t put there'} (--replace)` }
  const no = why => new Wrong(missing[0], why, `If it is all right, say it beforehand: ${ctx.again(...missing.map(one => FLAGS[one]))}`, { missing, ...(dollars === null ? {} : { usual, dollars, minutes }), ...(missing.includes('trust') ? { command } : {}), ...(missing.includes('replace') ? { files } : {}) })
  if (!t.person) throw no(`Nothing was done, because nobody has agreed to ${listed(missing.map(one => SAYS[one]()))}.${missing.includes('cost') || dollars === null ? '' : ` It can cost at most ${money(dollars)}.`}`)
  for (const one of missing) {
    if (one === 'trust') t.tell(`This would run on this computer:\n  ${String(command ?? '').split('\n').join('\n  ')}`)
    if (one === 'replace') t.tell(`These files aren't from the app, or have changed since, and would be replaced:\n${files.slice(0, 20).map(name => `  ${name}`).join('\n')}${files.length > 20 ? `\n  and ${files.length - 20} more` : ''}`)
    if (!await t.yes({ cost: go, trust: 'May it run?', replace: 'May they be replaced?' }[one])) throw new Wrong(one, 'Nothing was done, because you didn\'t say yes.', 'The same command asks again.')
  }
  return [...new Set([...have, ...missing])]
}

/**
 * Does something that may first need a yes. What `do` refuses as not agreed to is asked for, or refused in the end with
 * what is missing. `input` gets `agreed`. `extra` gives what else is asked in the same go.
 */
export async function doing(ctx, name, input, { go, extra } = {}) {
  // The yes to the cost is only handed on after the cost was said, also if somebody gave it beforehand.
  const { s, t } = ctx, given = agreedTo(ctx.options); let agreed = given.filter(one => one !== 'cost')
  for (let i = 0; ; i++) {
    try { return await s.do(name, { ...input, agreed }) } catch (error) {
      if (!FLAGS[error.code] || agreed.includes(error.code) || i > 3) throw error
      const more = await extra?.(error).catch(() => null) ?? {}, needs = [error.code, ...(more.needs ?? []).filter(one => one !== error.code)], [usual, dollars, minutes] = ['usual', 'dollars', 'minutes'].map(key => more[key] ?? error[key] ?? null)
      if (error.code === 'cost') { for (const one of error.says ?? []) t.tell(one); if (dollars === null) t.tell(error.message); else t.tell(`\n${price({ usual, dollars, minutes })}`) } else t.tell(error.message)
      agreed = [...new Set([...agreed, ...await agree(ctx, { needs, usual, dollars, minutes, command: more.command ?? error.command, files: error.files ?? more.files, go })])]
    }
  }
}

// ---- too little money

const amounts = n => n === 0 ? '$0' : money(n), isMissing = n => `${money(n)} ${[1, 100].includes(Math.round(n * 100)) ? 'is' : 'are'} missing`
/**
 * A refusal for too little money, with the amount that does do. Work names the least of one piece, which can be far less
 * than what it has to be given. So offers are asked for, which start nothing, until the least that is taken is known.
 */
export async function enoughFor(ctx, input, error) {
  if (error.code !== 'budget') return error
  const { left = null } = await ctx.s.ask('status'), { max } = ctx.options, given = Math.min(max ?? Infinity, left ?? Infinity)
  if (given === Infinity) return error
  let free = null, least
  try {
    if (left !== null) free = await unbudgeted(ctx.s)
    const ask = free?.ask ?? (input => ctx.s.ask('offer', input))
    const takes = cents => ask({ ...input, ...limits(ctx.options), dollars: cents / 100 }).then(() => true, other => { if (other.code !== 'budget') throw other; return false })
    let low = Math.round(given * 100), high = Math.max(100, low * 2)
    while (!await takes(high)) { if (high > 100000) return error; low = high; high *= 2 }
    while (high - low > 1) { const half = Math.floor((low + high) / 2); if (await takes(half)) high = half; else low = half }
    least = high / 100
  } catch { return error } finally { await free?.end() }
  if (least <= given) return error
  const budget = left !== null && left < least ? `\`${ctx.type('budget', least)}\` sets a budget that is large enough` : null, more = max !== undefined && max < least ? `give --max ${least}` : null
  const next = budget ? `${budget}${more ? `, and then ${more}` : ''}. Or ask for less.` : `${capital(more ?? 'give more')}, or ask for less.`
  return new Wrong('budget', `${amounts(given)} isn't enough for this: ${money(least)} would be, so ${isMissing(Math.round((least - given) * 100) / 100)}.`, next)
}

/**
 * The jobs of the last check of this part, looked at in this way, as one: their cost, lines and minutes. The pieces of
 * one check are begun together, and what is left over is begun as soon as they have ended. So a job belongs to it if it
 * hadn't ended before the later ones began. Null if there is none, or if one of them didn't tell its cost.
 */
function lastRun(done, { part, eyes = 'lines' }) {
  const list = done.filter(job => job.kind === 'check' && job.part === part && (job.eyes ?? 'lines') === eyes).sort((a, b) => b.number - a.number)
  if (!list.length) return null
  const run = []; let from = Infinity
  for (const job of list) { if (run.length && Date.parse(job.ended) + 250 < from) break; run.push(job); from = Math.min(from, Date.parse(job.started)) }
  if (run.some(job => typeof job.cost !== 'number')) return null
  const sum = f => run.reduce((all, job) => all + f(job), 0)
  return { cost: sum(job => job.cost), lines: sum(job => job.lines ?? 0), minutes: sum(job => (Date.parse(job.ended) - Date.parse(job.started)) / 60000) }
}
const cents = n => Math.round(n * 100) / 100
/** What so many lines usually cost after such a check (canon/app/work/money.md, "Before" and "Sharing it out"). */
const usually = (run, lines, eyes = 'lines') => cents(Math.max(eyes === 'lines' ? Math.min(0.4, run.cost) : 0, lines && run.lines ? run.cost * lines / run.lines : run.cost))
/**
 * What a check usually costs, and what it cost the last time. The figures that come with an offer add up checks that
 * were made one after another (canon/app/command.md, "What has work done"), so for trying they are made from the jobs.
 */
async function rightCheck(ctx, offer) {
  const checks = offer.jobs.filter(job => job.kind === 'check')
  if (!checks.length) return
  const done = (await ctx.s.ask('jobs')).filter(job => job.state === 'done'), runs = new Map(checks.map(job => [job, lastRun(done, job)]))
  if (offer.usual !== null && offer.usual !== undefined) offer.usual = Math.min(offer.dollars ?? Infinity, cents(offer.jobs.reduce((all, job) => all + (runs.get(job) ? usually(runs.get(job), job.lines, job.eyes) : job.usual ?? 0), 0)))
  const parts = [...new Set(checks.map(job => job.part))], run = parts.length === 1 ? lastRun(done, { part: parts[0] }) : null
  if (offer.matters && run && offer.matters.usual !== null) offer.matters.usual = Math.min(offer.matters.dollars, usually(run, offer.matters.lines))
  if (offer.kind !== 'check' || !offer.last) return
  // Each part and way of looking once, however many pieces it is in now, and whatever else comes with it.
  const was = [...new Map(offer.jobs.map(job => [`${job.kind} ${job.part} ${job.eyes ?? 'lines'}`, job])).values()].map(job => {
    if (job.kind === 'check') return lastRun(done, job)
    const one = done.filter(other => other.kind === job.kind).sort((a, b) => a.number - b.number).at(-1)
    return typeof one?.cost === 'number' ? { cost: one.cost, minutes: (Date.parse(one.ended) - Date.parse(one.started)) / 60000 } : null
  })
  offer.last = was.every(Boolean) ? { cost: cents(was.reduce((all, one) => all + one.cost, 0)), minutes: was.reduce((all, one) => all + one.minutes, 0) } : null
}

// ---- what is offered

const WHAT = {
  read: () => 'Somebody reads all the pages, and builds nothing.', say: () => 'An AI reads what was said together with the pages.', explain: () => 'An AI explains what this is and what has been going on.', sort: () => 'An AI goes once more through what the last check found. No line is tried again.', contradictions: () => 'Two readers look for contradictions between the lines that are proposed and the pages.',
  sentences: () => null,
  light: offer => `Others say what they would make of these pages, and nothing is built: ${listed(offer.pages ?? [])}.`,
}
function show(ctx, offer) {
  const { t } = ctx, checks = offer.jobs.filter(job => job.kind === 'check')
  if (offer.kind === 'check') for (const job of checks) t.tell(job.eyes === 'wish' ? `Somebody who has seen no page tries ${called(ctx, job.part)} with a wish.` : `Somebody ${job.eyes === 'missed' ? 'looks for what was missed at' : 'tries'} ${many(job.lines ?? 0, 'line')} of ${called(ctx, job.part)}.`)
  else if (WHAT[offer.kind]?.(offer)) t.tell(WHAT[offer.kind](offer))
  // Whoever turns lines into sentences is named by itself (canon/app/work/money.md, "Before").
  const turned = offer.jobs.filter(job => job.kind === 'sentences'), lines = turned.reduce((all, job) => all + (job.lines ?? 0), 0)
  if (turned.length) t.tell(`An AI turns ${lines ? many(lines, 'line') : 'the lines'} into sentences that a program can try.`)
  // Said before the yes (canon/app/keeper/projects.md, "Explain"): what is only looked at was written by somebody else.
  if (offer.kind === 'explain' && ctx.project?.looking && offer.jobs.some(job => !['claude', 'harbour'].includes(job.worker))) t.tell('Somebody else\'s words go to your command, and they could ask it to do something.')
  const [first, later] = [[], []]; for (const one of offer.says ?? []) (/^(What it usually costs|That is what the worker|Nobody has done this yet)|of the budget/.test(one) ? later : first).push(one)
  for (const one of first) t.tell(one)
  t.tell(`\n${price(offer)}`)
  if (offer.last && offer.kind !== 'round') t.tell(`The last time it cost ${money(offer.last.cost)} and took ${time(offer.last.minutes)}.`)
  for (const one of later) if (!/^Nobody has done this yet/.test(one)) t.tell(one)
  if (offer.matters) t.tell(`Only the ${many(offer.matters.lines, 'line')} that ${offer.matters.lines === 1 ? 'matters' : 'matter'} most: ${price(offer.matters)} \`${ctx.type('check', ...ctx.args.map(typed), '--matters')}\``)
}
/** The parts that would be built, once each, with what the offer says about how. */
const built = offer => [...new Map(offer.jobs.filter(job => job.kind === 'build').map(job => [job.part, job])).values()]
/**
 * What `build` says beside what Work says: how to have a part that would be changed made from nothing, and at the first
 * build that somebody should have read the pages (canon/app/work/making.md, "What happens").
 */
async function beforeBuilding(ctx, offer) {
  const jobs = built(offer), out = []
  for (const job of jobs) if (job.anew === false) out.push(`\`${ctx.type('build', typed(called(ctx, job.part)), '--new')}\` makes it from nothing instead.`)
  // A round reads by itself.
  if (offer.jobs.some(job => job.kind === 'read')) return out
  const [parts, done] = await Promise.all([partsOf(ctx), ctx.s.ask('jobs')]), first = parts.every(part => !part.built)
  if ((first || jobs.length > 1) && !done.some(job => job.kind === 'read' && job.state === 'done')) out.push(`${first ? 'Nothing is built here yet' : 'More than one part is to be built'}, so somebody should read the pages first. That costs little and finds most of the gaps: ${ctx.type('read')}`)
  return out
}
/**
 * Offers it, asks, starts it and follows it. `after` gets what came of it, and gives what else belongs to the answer.
 * `agreeing` asks in place of the usual way, and gives the list for `agreed`.
 */
export async function run(ctx, input, { pages, after, agreeing = offer => agree(ctx, { ...offer, needs: offer.needs }) } = {}) {
  const { s } = ctx; await s.app(); if (s.said) ctx.t.tell(s.said)
  const offer = await s.ask('offer', { ...input, ...limits(ctx.options) }).catch(async error => { throw await enoughFor(ctx, input, error) }); if (pages) offer.pages = pages
  await rightCheck(ctx, offer)
  show(ctx, offer)
  if (ctx.command === 'build') for (const one of await beforeBuilding(ctx, offer)) ctx.t.tell(one)
  const agreed = await agreeing(offer)
  const before = await marks(ctx), out = await s.do('start', { offer: offer.offer, agreed })
  return follow(ctx, offer.kind, out, before, after)
}
/** What is there already, so that what came of the work can be told from it. */
export async function marks(ctx) {
  const { s } = ctx, [proposed, decide, rounds, jobs, tickets, said] = await Promise.all([s.ask('proposed'), s.ask('decide'), s.ask('rounds'), s.ask('jobs'), s.ask('tickets'), s.ask('said')])
  return { proposed: new Map(proposed.map(one => [one.number, JSON.stringify(one.lines)])), decide: new Set([...decide.list, ...decide.waits ?? []].map(one => one.number)), rounds: new Set(rounds.map(one => one.round)), last: Math.max(0, ...jobs.map(job => job.number)), over: new Map(jobs.filter(job => !RUNNING.includes(job.state)).map(job => [job.number, job.ended])), tickets: new Map(tickets.map(one => [one.id, one.state])), said: Math.max(0, ...said.map(one => one.number)) }
}

// ---- following it

const ENDED = { done: 'finished', failed: 'failed', cut_off: 'was cut off', stopped: 'was stopped' }
/** The first sentence of a text. */
const first = text => { const one = flat(text).replace(/^#+\s*/, ''); return short(/^(.{8,300}?[.!?])(\s|$)/.exec(one)?.[1] ?? one, 300) }
/** One line about a job that has ended. */
async function ended(ctx, job) {
  let said = ''; try { const { answer } = await ctx.s.ask('job', { number: job.number }); if (typeof answer === 'string' && !/^\s*[{[]/.test(answer)) said = first(answer) } catch {}
  return [`${jobName(ctx, job)}: ${ENDED[job.state] ?? job.state}${job.lines ? `, ${many(job.lines, 'line')}` : ''}${job.kind === 'verify' ? '' : `, ${typeof job.cost === 'number' ? money(job.cost) : 'cost not known'}`}.`, job.harbour ? `${capital(linked(job))}.` : null, job.why ? full(flat(job.why)) : null, said ? full(said) : null].filter(Boolean).join(' ')
}
export const TICKET = { proposed: 'proposed', making: 'being made', done: 'done', back: 'back to you' }
// Trying the tests costs nothing, and that they couldn't be tried is no fault of what was done before.
const priced = jobs => jobs.filter(job => job.kind !== 'verify')
const NEXT = { build: [], check: ['check', 'sort', 'sentences', 'verify'], say: ['say'], light: ['light'], take: ['take'] }

/** Stays until the work is over, and says what really came of it. `out` is what `start`, `take` or `make` answered. */
export async function follow(ctx, kind, out, before, after = came) {
  const { t, s, options } = ctx, mine = new Set(out.jobs ?? []); let round = out.round ?? null
  if (out.says) t.tell(out.says)
  // A round that goes on has jobs that ended before, and those aren't news.
  const all = async () => (await s.ask('jobs')).filter(job => !(before.over.has(job.number) && before.over.get(job.number) === job.ended) && (mine.has(job.number) || (round !== null ? job.round === round : (NEXT[kind] ?? []).includes(job.kind) && job.number > before.last && job.round == null && mine.size))).sort((a, b) => a.number - b.number)
  if (options['no-wait']) {
    const jobs = await all()
    const got = { jobs, ...(round !== null ? { round } : {}), ...(out.untold !== undefined ? { untold: out.untold } : {}) }
    if (t.json) { if (ctx.values) ctx.values.push(got); else t.value(got) }
    else { if (jobs.length) t.say(jobs.map(job => `${jobName(ctx, job)}, has begun.`).join('\n')); if (round !== null) t.say(`It is round ${round}.`); if (jobs.length || round !== null) t.say(`\`${ctx.type('wait', ...(jobs.length === 1 && round === null ? [jobs[0].number] : []))}\` waits until it is finished.`) }
    return 0
  }
  let asking = false, left = false, stopping = false, held = []
  const say = text => { if (asking) held.push(text); else t.tell(text, 2) }
  const interrupted = async () => {
    if (asking) return
    asking = true; t.tell('')
    const answer = await t.ask('Stop the work, or leave it going? [stop/leave]')
    if (/^s/i.test(answer ?? '')) {
      stopping = true; t.tell('Stopping it.')
      const live = (await all()).filter(job => RUNNING.includes(job.state)), numbers = live.length ? live.map(job => job.number) : [...mine].slice(-1)
      for (const number of round !== null ? numbers.slice(-1) : numbers) { const { asked = [] } = await s.do('stop', { number }).catch(() => ({})); if (asked.length) t.tell(`Stop was asked for at Harbour, for ${listed(asked.map(one => `job ${one?.number ?? one}`))}. It isn't confirmed yet.`) }
    } else left = true
    asking = false; const rows = held; held = []; rows.forEach(say)
  }
  if (t.person) process.on('SIGINT', interrupted)
  const told = new Map(); let quiet = 0, beat = Date.now(), missed = 0, jobs = []
  try {
    for (;;) {
      try { jobs = await all(); missed = 0 } catch (error) { if (++missed < 5) { await sleep(1000); continue } throw error }
      if (round === null && out.waits) { const next = (await s.ask('rounds')).find(one => !before.rounds.has(one.round)); if (next) { round = next.round; continue } }
      for (const job of jobs) {
        const was = told.get(job.number)
        if (was === job.state) continue
        told.set(job.number, job.state)
        if (job.state === 'running') say(`${jobName(ctx, job)}: has begun.`); else if (!RUNNING.includes(job.state)) say(await ended(ctx, job)); else if (job.why) say(`${jobName(ctx, job)}: ${job.why}`)
      }
      if (left) { t.tell(`The work goes on. \`${ctx.type('wait')}\` waits for it, and \`${ctx.type('stop')}\` stops it.`); if (t.json) t.value({ jobs, ...(round !== null ? { round } : {}) }); return 1 }
      const going = jobs.some(job => RUNNING.includes(job.state)), record = round === null ? null : (await s.ask('rounds')).find(one => one.round === round), roundGoes = record && RUNNING.includes(record.state)
      if (!going && !roundGoes && !asking) {
        const busy = await s.busy()
        if (out.waits && round === null && busy) { await sleep(1500); continue }
        // Other work can keep the app busy, so nobody waits for that for ever.
        if (busy !== true || ++quiet > 8) break
      } else quiet = 0
      if (kind === 'verify' && going && Date.now() - beat > 10000) {
        beat = Date.now()
        for (const one of await s.ask('verified').catch(() => [])) if (one.left) say(`${called(ctx, one.part)}: ${one.left.tried} of ${one.left.of} tried, ${one.left.no} said no, about ${time(one.left.seconds / 60)} still.`)
      }
      if (Date.now() - beat > 300000) { beat = Date.now(); for (const job of jobs.filter(job => job.state === 'running')) say(`${jobName(ctx, job)}: still going on, for ${time((Date.now() - Date.parse(job.started)) / 60000)} now.`) }
      await sleep(round === null ? 700 : 1200)
    }
  } finally { process.removeListener('SIGINT', interrupted) }
  return after(ctx, kind, { jobs, round, before, out, stopping })
}

/** What really came of it. */
async function came(ctx, kind, { jobs, round, before, out, stopping }) {
  const { t, s } = ctx, more = {}, fine = !stopping && priced(jobs).every(job => job.state === 'done')
  let ok = fine && (jobs.length > 0 || Boolean(out.says)); t.tell('')
  ctx.parts = null
  const fresh = async () => { const { list, waits = [] } = await s.ask('decide'); return [...list, ...waits].filter(one => !before.decide.has(one.number) && one.state === 'open') }
  const proposals = async () => (await s.ask('proposed')).filter(one => ['waits', 'beside'].includes(one.state) && before.proposed.get(one.number) !== JSON.stringify(one.lines))
  const showDecide = list => { if (list.length) { t.say(`${many(list.length, 'thing')} ${list.length === 1 ? 'is' : 'are'} yours to decide now:`); for (const one of list) t.say(`  ${one.number}. ${short(one.text, 300)}`, 4); t.say(`  ${ctx.type('decide')}`) } }
  const showProposed = list => { for (const one of list) { t.say(`Proposal ${one.number}: ${full(flat(one.name))} ${many(one.lines.length, 'line')}.`); for (const line of one.lines) t.say(`  ${line.page}: ${line.text === null ? `gone: "${flat(line.was)}"` : `"${flat(line.text)}"`}`, 4); t.say(`  ${ctx.type('proposed', one.number)}`) } }

  if (['say', 'take'].includes(kind)) {
    const list = await proposals(); more.proposed = list.map(one => one.number); showProposed(list)
    if (kind === 'take') { const tickets = await s.ask('tickets'); for (const one of tickets.filter(one => before.tickets.get(one.id) !== one.state)) t.say(`${one.id}: ${TICKET[one.state] ?? one.state}${one.question ? `. ${one.question}` : ''}`, 2) }
  }
  if (['read', 'say', 'check', 'sort', 'take'].includes(kind)) { const list = await fresh(); if (kind !== 'take' && kind !== 'sort') more.decide = list.map(one => one.number); showDecide(list) }
  if (kind === 'say') {
    const said = await s.ask('said'), numbers = new Set(jobs.flatMap(job => job.said ?? []))
    for (const one of said.filter(one => numbers.has(one.number) || one.number > before.said)) {
      if (one.answer) t.say(one.answer)
      if (one.state === 'to_build' && one.about?.length && !one.proposal) { const { parts } = await s.ask('status'); for (const at of one.about) for (const part of parts) for (const line of part.lines) if (line.page === at.page && line.text === (at.text ?? at.line)) { t.say('The page says so already, and the software doesn\'t do it. The line is marked as not true:'); t.say(row(ctx, part.name, line.number, line.text), 4) } }
      if (one.state === 'waiting') t.say(`Nobody has got to this yet: "${short(one.text, 200)}" It is kept under \`${ctx.type('wishes')}\`.`)
    }
  }
  if (kind === 'read') showProposed(await proposals())
  if (kind === 'check') {
    const parts = (ctx.parts = (await s.ask('status')).parts), numbers = new Set(jobs.filter(job => job.kind === 'check').map(job => `check ${job.number}`)), review = await s.ask('review'), lines = ['works', 'fails', 'unclear', 'untried', 'stale', 'conflicting'].flatMap(list => review[list])
    const got = lines.map(line => ({ line, one: line.observations.findLast(one => numbers.has(one.source)) })).filter(({ one }) => one), is = answer => got.filter(({ one }) => one.answer === answer)
    if (got.length) t.say(`${many(got.length, 'line')} ${got.length === 1 ? 'was' : 'were'} tried: ${is('yes').length} true, ${is('no').length} not true, ${is('unclear').length} that nobody could tell.`)
    for (const [answer, title] of [['no', 'Not true'], ['unclear', 'Nobody could tell']]) if (is(answer).length) { t.say(`${title}:`); for (const { line, one } of is(answer)) { t.say(row(ctx, line.part, line.number, line.text), 4); if (one.saw) t.say(`    Seen: ${full(flat(one.saw))}`) } }
    remember(ctx, got.map(({ line }) => ({ part: line.part, line: line.number, text: line.text })))
    // One of these parts can also hold a line that isn't true and wasn't tried now.
    remember(ctx, linesOf(parts))
    const names = new Set(jobs.map(job => job.part)), other = parts.filter(part => names.has(part.name)).flatMap(part => part.lines.filter(line => line.answer === false && !line.accepted && !line.stale && !got.some(({ line: one }) => one.part === part.name && one.number === line.number)))
    if (other.length) { t.say(`${many(other.length, 'other line')} there ${other.length === 1 ? 'isn\'t' : 'aren\'t'} true either, as was known before:`); for (const line of other) t.say(row(ctx, parts.find(part => part.lines.includes(line)).name, line.number, line.text), 4) }
    for (const job of jobs.filter(job => job.eyes === 'wish')) { const { answer } = await s.ask('job', { number: job.number }); if (typeof answer === 'string' && answer.trim() && !/^\s*[{[]/.test(answer)) t.say(`What came of the wishes, in the words of whoever had them:\n${answer.trim().split('\n').map(one => `  ${one}`).join('\n')}`) }
    ok = fine && jobs.some(job => job.kind === 'check') && !is('no').length && !other.length
  }
  if (kind === 'build' && round === null) {
    for (const job of jobs) { t.say(job.in_use ? `${called(ctx, job.part)} is built and in use, as build ${job.number}.` : `Build ${job.number} of ${called(ctx, job.part)} isn't in use. ${job.why ? full(flat(job.why)) : ''}`); if (!job.in_use) ok = false }
  }
  if (kind === 'light') { const { pages, things } = await lights(ctx, [...new Set(jobs.flatMap(job => job.pages ?? []))]); Object.assign(more, { pages, things }); showLight(ctx, pages, things) }
  if (kind === 'explain') { const one = await s.ask('explained'); if (one && fine) t.say(one.text) }
  if (kind === 'contradictions') { const list = await s.ask('proposed', { number: out.number }), found = unlike(list[0]?.lines.flatMap(line => line.found ?? []) ?? []); if (fine) t.say(found.length ? `They found ${many(found.length, 'thing')}:` : 'They found no contradiction.'); for (const one of found) showFound(ctx, one) }
  if (round !== null) {
    const record = (await s.ask('rounds')).find(one => one.round === round), used = (await s.ask('jobs')).filter(job => job.round === round && job.kind === 'build' && job.in_use)
    more.round = round; ok = !stopping && (record?.state === 'done' || (record?.state === 'asking' && used.length > 0))
    const HOW = { done: 'is finished', failed: 'failed', stopped: 'was stopped', cut_off: 'was cut off', asking: used.length ? 'is finished, and asks you something' : 'waits for your answers', waiting: 'waits, and can go on' }
    t.say(`Round ${round} ${HOW[record?.state] ?? `is ${record?.state}`}.${record?.why ? ` ${full(flat(record.why))}` : ''}`)
    if (used.length) t.say(`In use from it: ${listed(used.map(job => `${called(ctx, job.part)}, build ${job.number}`))}.`)
    if (ctx.trying) {
      // What was seen of these builds is only in the record, because none of them is in use.
      const builds = new Map(jobs.filter(job => job.kind === 'build').map(job => [job.part, job.number])), known = readJson(path.join(String(s.place), '.canon', 'answers.json'), {}), got = [...builds].flatMap(([part, number]) => [...new Map((known[part] ?? []).filter(one => one.build === number).map(one => [`${one.page}\n${one.line}`, one])).values()]), is = answer => got.filter(one => one.answer === answer)
      t.say(`It was tried beside what is in use, and neither the pages nor what is in use have changed. ${many(got.length, 'line')} ${got.length === 1 ? 'was' : 'were'} tried there: ${is(true).length} true, ${is(false).length} not true, ${is(null).length} that nobody could tell.`)
      for (const [answer, title] of [[false, 'Not true'], [null, 'Nobody could tell']]) if (is(answer).length) { t.say(`${title}:`); for (const one of is(answer)) t.say(`  ${one.page}  "${flat(one.line)}"${one.saw ? ` Seen: ${full(flat(one.saw))}` : ''}`, 4) }
    } else {
    const { sentences, next, parts } = await s.ask('status'), names = new Set(jobs.map(job => job.part)); ctx.parts = parts; for (const one of sentences) if (one.kind !== 'help' && one.kind !== 'new') t.say(one.text)
    for (const [answer, title] of [[false, 'Not true'], [null, 'Nobody could tell']]) { const list = parts.filter(part => names.has(part.name) || part.name === '*').flatMap(part => part.lines.filter(line => line.answer === answer && !line.accepted && !line.stale).map(line => ({ ...line, part: part.name }))); if (list.length) t.say(`${title}:`); for (const line of list) { t.say(row(ctx, line.part, line.number, line.text), 4); if (line.saw) t.say(`    Seen: ${full(flat(line.saw))}`) } }
    remember(ctx, linesOf(parts))
    if (next) { t.say(`Next: ${next.text}`); const command = nextCommand(ctx, next.to, parts); if (command) t.say(`  ${command}`) }
    }
  }
  if (['build', 'round'].includes(kind) || round !== null) {
    const parts = await partsOf(ctx), near = !ctx.trying && parts.length > 1 ? besideSays(ctx, parts, await s.ask('jobs')) : null
    if (near) t.say(`${near.says}\n  ${near.command}`)
  }
  const paid = priced(jobs), cost = paid.filter(job => typeof job.cost === 'number').reduce((sum, job) => sum + job.cost, 0), unknown = paid.filter(job => typeof job.cost !== 'number').length
  if (paid.length) t.say(`It cost ${unknown === paid.length ? 'an amount that isn\'t known' : `${money(Math.round(cost * 100) / 100)}${unknown ? `, and what ${many(unknown, 'job')} cost isn't known` : ''}`}.`)
  if (!fine && jobs.some(job => ['failed', 'cut_off'].includes(job.state)) && round === null && kind !== 'take') t.say(`\`${ctx.type('again')}\` does again only what is left of it.`)
  if (t.json) { if (ctx.values) ctx.values.push({ jobs, ...more }); else t.value({ jobs, ...more }) }
  return ok ? 0 : 1
}
/** Two readers can say the same in the same words. */
export const unlike = list => list.filter((one, i) => list.findIndex(other => flat(other.text) === flat(one.text) && other.is === one.is) === i)
export const showFound = (ctx, one) => { ctx.t.say(`  ${full(flat(one.text ?? ''))}`, 4); if (one.is) ctx.t.say(`    ${one.page}${one.line != null ? `, line ${one.line}` : ''} could read: "${flat(one.is)}"`, 6) }

// ---- the commands

const names = async ctx => { if (!ctx.args.length) return {}; const out = []; for (const name of ctx.args) out.push((await thePart(ctx, name)).name); return { parts: out } }
export const explain = ctx => run(ctx, { kind: 'explain' })
export const read = ctx => run(ctx, { kind: 'read' })
const theirs = part => part.state === 'unknown' && part.own
/** The parts that have to be built, as their state says. */
export const dueParts = parts => parts.filter(part => part.name !== '*' && ['never_built', 'changed', 'unknown'].includes(part.state) && !theirs(part))
/**
 * What `build` and `round` without a name go by (canon/app/keeper/due.md, "Building"). Work would build the only part of
 * a project although nothing has changed, and names what it leaves out only where that stands as perhaps to be built
 * again, so both are seen to here. A part with a line that is still to be tried doesn't stand like that, also when a page
 * about the whole has changed. Software that was there already is tried and not built.
 */
async function needing(ctx) {
  const parts = (await partsOf(ctx)).filter(part => part.name !== '*'), due = dueParts(parts), out = parts.filter(part => !due.includes(part)), name = part => called(ctx, part.name)
  if (!parts.length) return {}
  // With software of one's own beside them, Work is told which parts to build, and then names none that it leaves out.
  const told = due.length > 0 && parts.some(theirs)
  const reason = part => theirs(part) ? 'theirs' : part.state === 'perhaps_changed' ? full(part.why ?? '') : 'same'
  // Parts that are left out for the same reason are named together.
  const reasons = new Map(); for (const part of out) if (!due.length || told || part.state !== 'perhaps_changed') reasons.set(reason(part), [...reasons.get(reason(part)) ?? [], name(part)])
  const says = [...reasons].map(([why, names]) => {
    const one = names.length === 1, left = `${listed(names)} ${one ? 'is' : 'are'} left out`
    return why === 'same' ? `${left}, because nothing on ${one ? 'its own pages has changed since it was' : 'their own pages has changed since they were'} built.` : `${left}. ${why === 'theirs' ? 'This is software that was there already, which is tried and not built.' : why}`
  })
  if (due.length) { for (const one of says) ctx.t.tell(one); return told ? { parts: due.map(part => part.name) } : {} }
  // A round also tries, and there can be something to try although nothing has to be built.
  if (ctx.command === 'round' && parts.some(part => part.state === 'not_checked')) says.push(`\`${ctx.type('check')}\` tries what hasn't been tried.`)
  else if (ctx.command === 'round' && parts.some(part => part.state === 'not_true')) says.push(`\`${ctx.type('status')}\` shows what to do about what isn't true.`)
  throw new Wrong('not_found', ['Nothing has to be built.', ...says].join(' '), `To have ${out.length === 1 ? 'it' : 'a part'} built all the same, name it: ${ctx.type(ctx.command, typed(name(out[0])))}`, { left_out: out.map(part => part.name) })
}
export async function round(ctx) {
  const { options } = ctx, given = await names(ctx)
  if (options.everything && !given.parts) given.parts = (await partsOf(ctx)).filter(part => part.name !== '*').map(part => part.name)
  if (!given.parts) Object.assign(given, await needing(ctx))
  return run(ctx, { kind: 'round', ...given, ...(options.everything ? { everything: true } : {}), ...(options.builders ? { builders: options.builders } : {}) })
}
export async function build(ctx) {
  const { options } = ctx, given = await names(ctx)
  if (options.new && options.change) throw misread('--new and --change don\'t go together.', 'build')
  if (!given.parts) Object.assign(given, await needing(ctx))
  const input = { kind: 'build', ...given, ...(options.new ? { new: true } : {}), ...(options.change ? { change: true } : {}) }
  return options.inputs ? inputs(ctx, input) : run(ctx, input)
}
export async function check(ctx) {
  const { options } = ctx, given = await names(ctx), ways = ['matters', 'again', 'carried', 'lines'].filter(one => options[one] !== undefined)
  if (ways.length > 1) throw misread(`${listed(ways.map(one => `--${one}`))} don't go together.`, 'check')
  const input = { kind: 'check', ...given, ...Object.fromEntries(ways.filter(one => one !== 'lines').map(one => [one, true])), ...(options.missed ? { missed: true } : {}) }
  if (options.by !== undefined) { input.eyes = options.by.split(',').map(one => one.trim()).filter(Boolean); const wrong = input.eyes.find(one => !['lines', 'wish', 'missed'].includes(one)); if (wrong || !input.eyes.length) throw misread(`--by takes lines, wish and missed, with commas between them, and not "${options.by}".`, 'check') }
  if (options.lines !== undefined) {
    const numbers = options.lines.split(',').map(one => whole(one, '--lines', 'check')), parts = await partsOf(ctx), name = ctx.args.length === 1 ? ctx.args[0] : parts.length === 1 ? parts[0].name : null
    if (!name) throw misread('It isn\'t clear which part these lines belong to. Name one part as well.', 'check')
    if (options.text !== undefined && numbers.length > 1) throw misread('--text goes with one line.', 'check')
    for (const number of numbers) await theLine(ctx, called(ctx, name), number)
    input.lines = numbers; input.parts = [(await thePart(ctx, called(ctx, name))).name]
  }
  return options.inputs ? inputs(ctx, input) : run(ctx, input)
}
/** What goes out to each worker, file by file. Nothing is started. */
async function inputs(ctx, input) {
  const { t, s } = ctx; let short_ = null
  const offer = await s.ask('offer', { ...input, ...limits(ctx.options) }).catch(async error => {
    // Nothing is started, so what would go out is shown also when the money isn't enough to start it.
    if (error.code !== 'budget') throw error
    short_ = await enoughFor(ctx, input, error)
    const free = await unbudgeted(s), { dollars, ...others } = limits(ctx.options)
    try { return await free.ask({ ...input, ...others }) } finally { await free.end() }
  })
  if (t.json) { t.value(offer); return 0 }
  if (short_) t.say(`It couldn't be started like this: ${short_.message} ${short_.next}\n`)
  if (ctx.command === 'build') {
    for (const job of built(offer)) t.say(`${called(ctx, job.part)} is ${job.anew ? 'made anew' : 'changed'}${job.why ? `, because ${job.why.replace(/\.$/, '')}` : ''}.`)
    for (const one of await beforeBuilding(ctx, offer)) t.say(one)
  }
  for (const one of offer.says ?? []) if (/ left out\b/.test(one)) t.say(one)
  for (const job of offer.jobs) {
    t.head(`${capital(KINDS[job.kind] ?? job.kind)}${job.part ? ` of ${called(ctx, job.part)}` : ''}${{ missed: ', for what was missed', wish: ', with a wish' }[job.eyes] ?? ''}, by ${job.worker}`)
    const { goes } = job; if (!goes) { t.say(job.kind === 'sort' ? 'It gets the pages, and what comes of the check.' : 'It isn\'t known what goes out.'); continue }
    const text = one => typeof one === 'string' ? one : [one.name ?? one.page ?? one.path ?? one.at, one.why && `(${one.why})`].filter(Boolean).join(' '), list = (title, rows, name = text) => { if (!rows?.length) return; t.say(`${title}:`); for (const one of rows) t.say(`  ${name(one)}`, 4) }
    list('Pages', goes.pages, one => `canon/${text(one)}`); list('Packs', goes.packs)
    for (const one of goes.folders ?? []) { list(`Files in ${one.at}`, one.files); if (one.left?.length) t.say(`  Left out: ${listed(one.left)}.`, 4) }
    t.say(`Lines: ${typeof goes.lines === 'number' ? goes.lines : goes.lines?.length ?? job.lines ?? 0}.`); list('Missing', goes.missing); list('Also', goes.also)
    t.say('And the message that tells it what to do. `--json` shows it word for word, as `message`.')
  }
  t.say('\nNothing was started.'); return 0
}

export async function light(ctx) {
  const { t, options, project, args } = ctx, ids = args.map(name => { const page = project.pages.find(one => one.id === name || one.id === `${name}.md` || `canon/${one.id}` === name) ?? project.pages.find(one => one.title.toLowerCase() === name.toLowerCase()); if (!page) throw new Wrong('not_found', `There is no page ${name}.`, `\`${ctx.type('pages')}\` shows all of them.`); return page.id })
  if (options.show) {
    const { pages, things } = await lights(ctx, ids.length ? ids : project.pages.filter(page => page.light).map(page => page.id))
    if (t.json) t.value({ pages, things }); else showLight(ctx, pages, things); return 0
  }
  let list = ids
  if (!list.length) {
    // Those that nobody has looked at yet, or that have changed since.
    const known = new Set((await lights(ctx, project.pages.filter(page => page.light).map(page => page.id))).pages.filter(one => !one.old).map(one => one.page))
    list = project.pages.filter(page => !page.id.startsWith('packs/') && page.lines.length && !known.has(page.id)).map(page => page.id)
    if (!list.length) { t.say(`Every page was held to the light, and none has changed since. \`${ctx.type('light', '--show')}\` shows what is known.`); if (t.json) t.value({ jobs: [], pages: [], things: [] }); return 0 }
  }
  return run(ctx, { kind: 'light', pages: list }, { pages: list })
}
/** What is known about these pages from the last time that somebody looked at them. */
async function lights(ctx, ids) {
  const pages = [], things = [], { pages: known } = await ctx.s.ask('project')
  for (const id of ids) {
    const { light, text } = known.find(page => page.id === id) ?? {}, round = (await ctx.s.ask('bench', { page: id })).rounds.at(-1)
    if (!light || !round) continue
    const print = (await import('node:crypto')).createHash('sha256').update(text).digest('hex'), saw = readJson(path.join(String(ctx.s.place), '.canon', 'light', 'light.json'))?.rounds?.findLast(one => one.pages && id in one.pages)?.pages[id]
    pages.push({ page: id, by: light.by, loose: light.loose, red: light.red ?? null, ...(saw && saw !== print ? { old: true } : {}) }); things.push(...round.things)
  }
  return { pages, things }
}
function showLight(ctx, pages, things) {
  const { t } = ctx, part = n => `${Math.round(n * 100)}%`
  if (!pages.length) { t.say('None of these pages was held to the light yet.'); return }
  for (const one of pages) {
    t.say(`${one.page}: ${one.loose ? `loose by ${part(one.loose)}` : 'nothing is loose'}, ${one.red === null ? 'and what doesn\'t match isn\'t known' : one.red ? `and ${part(one.red)} doesn't match how it is now` : 'and everything matches how it is now'}, by ${many(one.by, 'reader')}.${one.old ? ' The page has changed since.' : ''}`)
    for (const thing of things.filter(thing => thing.page === one.page)) {
      const groups = new Map(); for (const sheet of thing.sheets ?? []) groups.set(sheet.group, (groups.get(sheet.group) ?? 0) + 1)
      const loose = groups.size > 1, off = thing.now && [...groups.keys()].some(group => group !== 0); if (!loose && !off) continue
      t.say(`  ${thing.name}${thing.lines?.length ? ` (${thing.lines.length === 1 ? 'line' : 'lines'} ${listed(thing.lines.map(String))})` : ', about which no line says anything'}: ${thing.ask ?? ''}`, 4)
      if (thing.now?.text) t.say(`    Now: ${short(thing.now.text, 300)}`)
      for (const [group, n] of groups) t.say(`    ${n} of ${thing.sheets.length}: ${short((thing.groups ?? []).find(one => one.group === group)?.sentence ?? thing.sheets.find(one => one.group === group)?.text ?? 'nothing of the kind', 300)}${thing.now && group === 0 ? ' (as it is now)' : ''}`)
    }
  }
}

export async function again(ctx) {
  const { s, args } = ctx, all = await s.ask('jobs'), jobs = all.filter(job => job.kind !== 'verify'), rounds = await s.ask('rounds'), FAILED = ['failed', 'cut_off', 'stopped'], waits = one => ['cut_off', 'waiting', 'stopped'].includes(one?.state)
  if (args[0] !== undefined) {
    const number = whole(args[0], 'NUMBER', 'again'), job = all.find(one => one.number === number)
    if (job?.kind === 'verify') throw new Wrong('nothing', 'Trying the tests costs nothing, and is simply done again.', `\`${ctx.type('verify')}\` does it.`)
    if (!job) throw new Wrong('not_found', `There is no job ${number}.`, `\`${ctx.type('costs')}\` lists them.`)
    return run(ctx, { kind: job.kind, failed: number })
  }
  const [last] = jobs, round = last?.round != null ? rounds.find(one => one.round === last.round) : null
  if (!last) throw new Wrong('nothing', 'No work was done here yet, so there is nothing to do again.', `\`${ctx.type('status')}\` shows the next step.`)
  if (round && waits(round)) {
    // A round that can go on begins at the piece that broke off, and needs no new yes.
    try { return await run(ctx, { kind: 'round', round: round.round }) } catch (error) { if (error.code !== 'not_found') throw error }
  }
  // The last piece of work can have been several jobs: only those that failed count.
  const same = jobs.filter(job => round ? job.round === round.round : job.round == null && (job.number === last.number || (job.kind === last.kind && Math.abs(Date.parse(job.started) - Date.parse(last.started)) < 60000))), failed = same.filter(job => FAILED.includes(job.state)).sort((a, b) => a.number - b.number)
  if (last.kind === 'sort' && !FAILED.includes(last.state)) failed.push(...jobs.filter(job => job.kind === 'check' && job.number < last.number && last.number - job.number < 10 && FAILED.includes(job.state) && !jobs.some(other => other.number > job.number && other.kind === 'check' && other.part === job.part && other.state === 'done')))
  if (!failed.length) throw new Wrong('nothing', `Nothing failed in the last piece of work: ${jobName(ctx, last)}, ${ENDED[last.state] ?? 'is going on'}.`, `\`${ctx.type('status')}\` shows the next step.`)
  // Several pieces are one command: they share the most that it may cost, and make one answer.
  if (failed.length > 1) { ctx.values = []; if (ctx.options.max !== undefined) ctx.options.max = Math.floor(ctx.options.max / failed.length * 100) / 100 }
  let code = 0
  for (const job of failed) code = Math.max(code, await run(ctx, { kind: job.kind, failed: job.number }))
  if (ctx.values && ctx.t.json) { const { values } = ctx, out = {}; for (const one of values) for (const [key, value] of Object.entries(one)) out[key] = Array.isArray(value) ? [...out[key] ?? [], ...value] : value; ctx.t.value(out) }
  return code
}

export async function wait(ctx) {
  const { t, s, args, options } = ctx, number = args[0] === undefined ? null : whole(args[0], 'NUMBER', 'wait'), until = options.minutes === undefined ? Infinity : Date.now() + options.minutes * 60000
  let jobs = await s.ask('jobs'); const goes = job => RUNNING.includes(job.state)
  if (number !== null && !jobs.some(job => job.number === number)) throw new Wrong('not_found', `There is no job ${number}.`, `\`${ctx.type('costs')}\` lists them.`)
  // What was going on when the app was ended has to be looked after by it again.
  if (!await s.find() && (number === null ? jobs.some(goes) : goes(jobs.find(job => job.number === number)))) { await s.app(); if (s.said) t.tell(s.said); jobs = await s.ask('jobs') }
  const mine = new Set(jobs.filter(job => number === null ? goes(job) : job.number === number).map(job => job.number)), told = new Set(), from = Math.max(0, ...jobs.map(job => job.number)); let quiet = 0, over = false
  if (!mine.size && !(await s.ask('rounds')).some(goes)) { if (t.json) t.value({ jobs: [] }); else t.say('Nothing is going on.'); return 0 }
  for (;;) {
    jobs = (await s.ask('jobs')).filter(job => mine.has(job.number) || (number === null && job.number > from)).sort((a, b) => a.number - b.number)
    for (const job of jobs) if (!goes(job) && !told.has(job.number)) { told.add(job.number); t.say(await ended(ctx, job)) }
    if (!jobs.some(goes)) { if (number !== null) break; const rounds = (await s.ask('rounds')).some(goes), busy = await s.busy(); if (!rounds && (busy !== true || ++quiet > 8)) break } else quiet = 0
    if (Date.now() >= until) { over = true; break }
    await sleep(Math.max(50, Math.min(1000, until - Date.now())))
  }
  if (over) for (const job of jobs.filter(goes)) t.say(`${jobName(ctx, job)}: isn't finished yet, ${job.state === 'waiting' ? 'and waits' : `since ${when(job.started)}`}.${job.harbour ? ` ${capital(linked(job))}.` : ''}`)
  if (t.json) t.value({ jobs })
  return over ? 3 : jobs.every(job => job.state === 'done') ? 0 : 1
}

export async function stop(ctx) {
  const { t, s, args, options } = ctx, out = { stopped: [], asked: [] }
  if (options.everywhere) {
    if (args.length) throw misread('--everywhere stops all, so no number goes with it.', 'stop')
    const list = running(); for (const one of list) { const there = await findApp(one.place, one.branch ?? null); if (!there) continue; const got = await there.do('stop', { app: true }); out.stopped.push(...got.stopped ?? []); out.asked.push(...got.asked ?? []); there.end(); t.say(`The app has ended for ${one.place}${one.branch ? `, ${one.branch}` : ''}.${work(got)}`) }
    if (!list.length) t.say('The app isn\'t running for any project.')
    if (t.json) t.value(out); return 0
  }
  const number = args[0] === undefined ? null : whole(args[0], 'NUMBER', 'stop')
  if (number !== null && options.all) throw misread('--all stops everything, so no number goes with it.', 'stop')
  let there = await s.find()
  if (number !== null) {
    const job = (await s.ask('jobs')).find(one => one.number === number)
    if (!job) throw new Wrong('not_found', `There is no job ${number}.`, `\`${ctx.type('costs')}\` lists them.`)
    if (!RUNNING.includes(job.state)) { if (t.json) t.value(out); else t.say(`${jobName(ctx, job)}, isn't going on: it ${ENDED[job.state] ?? job.state}${job.ended ? ` at ${when(job.ended)}` : ''}.${job.why ? ` ${full(flat(job.why))}` : ''}`); return 0 }
  }
  if (!there) {
    const jobs = await s.ask('jobs').catch(() => []), going = jobs.filter(job => RUNNING.includes(job.state))
    if (number !== null || going.length) there = await s.app()
    else { if (t.json) t.value(out); else { t.say(options.all ? 'The app isn\'t running for this project, and nothing is going on.' : 'Nothing is going on.'); others(ctx) } return 0 }
  }
  const rounds = number === null ? (await there.ask('rounds').catch(() => [])).filter(one => RUNNING.includes(one.state)) : []
  const got = await there.do('stop', { ...(number !== null ? { number } : {}), ...(options.all ? { app: true } : {}) })
  if (t.json) { t.value(got); return 0 }
  t.say(`${options.all ? 'The app has ended for this project.' : ''}${work(got, rounds.length ? `${options.all ? ' ' : ''}${listed(rounds.map(one => `Round ${one.round}`))} was stopped between two of its jobs.` : options.all ? '' : 'Nothing was going on.')}`.trim())
  if (got.asked?.length) t.say(`\`${ctx.type('wait')}\` says when it was confirmed.`)
  if (options.all) others(ctx)
  return 0
}
const work = ({ stopped = [], asked = [] }, none = '') => { const name = list => listed(list.map(one => one?.number ?? one).sort((a, b) => a - b).map(one => `job ${one}`)); return [stopped.length ? ` ${capital(name(stopped))} ${stopped.length === 1 ? 'was' : 'were'} stopped.` : '', asked.length ? ` Stop was asked for, and nobody has confirmed it yet, for ${name(asked)}.` : ''].join('') || none }
function others(ctx) { const list = running().filter(one => one.place !== ctx.s.place); if (list.length) { ctx.t.say('The app goes on running for:'); for (const one of list) ctx.t.say(`  ${one.place}${one.branch ? `, ${one.branch}` : ''}`) } }

export async function budget(ctx) {
  const { t, s, args } = ctx
  const now = async () => { const { left = null } = await s.ask('status').catch(() => ({})), one = readJson(path.join(s.home, 'places.json'), {})?.[s.place]?.budget; return { left, dollars: one?.dollars ?? null, since: one?.since ?? null, terminal: one?.terminal ?? null } }
  if (args[0] !== undefined) {
    const { amount } = await import('./args.js'), dollars = amount(args[0], 'budget', 'budget', { none: true }), input = { dollars, terminal: t.person }
    try { await s.do('budget', { ...input, agreed: agreedTo(ctx.options) }) } catch (error) {
      if (error.code !== 'cost') throw error
      t.tell(error.message)
      await s.do('budget', { ...input, agreed: await agree(ctx, { needs: ['cost'], dollars, go: 'Set it?' }) })
    }
  } else if (ctx.options.yes) throw misread('--yes goes with an amount.', 'budget')
  const { terminal, ...value } = await now()
  if (t.json) { t.value(value); return 0 }
  if (value.dollars === null) t.say(`No budget is set, so everything that costs money asks first. \`${ctx.type('budget', 'DOLLARS')}\` sets one.`)
  else t.say(`${value.dollars === 0 ? 'Nothing may be spent on this project, because its budget is $0.' : `${value.left === 0 ? 'Nothing' : money(value.left)} of ${money(value.dollars)} may still be spent on this project without asking again.`} It was set at ${when(value.since)}${terminal === false ? ', and not in a terminal' : ''}. The window can end it.`)
  return 0
}
