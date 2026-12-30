// The rounds: read, build, try, sort, mend, look once more, say how it stands (canon/app/work/making.md). What a round
// has done so far stands in the memory after every step, so that one that was cut off goes on at the piece that broke off.
import fs from 'node:fs'
import path from 'node:path'
import * as say from './messages.js'
import { asideOf, floorOf, lastCost, leastOf, needOf, share, sparedForTurning, waitSays } from './money.js'
import { wouldBe } from './lines.js'
import { chunks } from './plans.js'
import { Refusal, cents, down, filesIn, flat, isFolder, listed, many, money, now, readJson, short, words } from './util.js'

const key = line => `${line.page}\n${line.text}`
const EPS = 1e-6
/** The pieces without the lines that are in `gone` already, each with the same part and way of looking. */
const without = (list, gone) => list.map(one => { const not = new Set(gone.filter(other => other.part === one.part && other.eyes === one.eyes).flatMap(other => other.lines.map(key))); return { ...one, lines: one.lines.filter(line => !not.has(key(line))) } }).filter(one => one.lines.length)
/** One amount for several pieces of work, some of which go on at the same time. */
export function purse(total, spent = 0) {
  const run = new Map(), wait = new Map(), booked = new Set(), sum = map => [...map.values()].reduce((all, n) => all + n, 0)
  // Those of one group, such as the goes of one check, stay within its limit all together.
  const groups = new Map(), used_ = new Map(), inGroup = group => [...run, ...wait].reduce((all, [id, n]) => all + (groups.get(id) === group ? n : 0), used_.get(group) ?? 0)
  return {
    total, spent: () => cents(spent), left: () => total - spent - sum(run) - sum(wait),
    set(id, amount, group) { booked.delete(id); if (group !== undefined) groups.set(id, group); wait.set(id, amount) },
    allot(id, least, limit, group, cap) { booked.delete(id); if (group !== undefined) groups.set(id, group); const kept = wait.get(id); wait.delete(id); const free = down(Math.min(limit, total - spent - sum(run) - sum(wait), group === undefined ? Infinity : cap - inGroup(group)) + EPS); if (free + 0.011 < Math.min(least, limit)) { if (kept) wait.delete(id); return null } run.set(id, Math.max(0.01, free)); return Math.max(0.01, free) },
    done(id, used) { if (booked.delete(id)) return; run.delete(id); wait.delete(id); spent += used; const group = groups.get(id); if (group !== undefined) used_.set(group, (used_.get(group) ?? 0) + used) },
    /** What a worker used is written down before the next one gets its place, so that it gets only what is left. */
    book(id, used) { this.done(id, used); booked.add(id) },
  }
}

export function rounds(ctx) {
  const { k, place, mem, looks, plans, works, wants, made, times } = ctx
  let going = null, starting = 0; const queue = []

  // ---- trying, for a round and for a check of its own

  /**
   * Tries lines: `list` is [{ part, eyes, lines, builds, known, wishes }]. Begins all of it at once. Gives { numbers, over },
   * where `over` is a promise of what came of each.
   */
  async function trying(l, list, { bag, limit, minutes, round = null, worker, proposal, id = '', state = null, matters = false }) {
    const pieces = []
    for (const one of list) for (const [i, lines] of (one.number !== undefined ? [one.lines] : one.eyes === 'wish' ? [[]] : chunks(one.lines)).entries()) pieces.push({ ...one, lines, id: `${id}${one.part}:${one.eyes}:${(one.builds ?? []).join('+')}:${one.number ?? i}` })
    // One that was begun already, and of which the tests have told everything, ends here. One that was stopped is over.
    const going_ = pieces.some(one => one.number !== undefined) ? new Map((await k.ask('jobs')).map(job => [job.number, job.state])) : null
    for (const one of [...pieces]) if (one.number !== undefined) {
      const over = !['waiting', 'running'].includes(going_.get(one.number)), told = one.eyes !== 'wish' && !one.lines.length
      if (!over && !told) continue
      pieces.splice(pieces.indexOf(one), 1)
      if (!over) { await k.job(one.number, { state: 'done', why: 'The tests from the pages tried all of its lines, so nobody had to.', worker: null, lines: 0, ended: now(), cost: 0 }); mem.set('mine', one.number, null) }
    }
    // What was tried already takes nothing from what is left.
    const open = pieces.filter(one => !state?.done[one.id])
    const wanted = open.map(one => ({ least: floorOf(l, leastOf(l.jobs, { kind: 'check', part: one.part, lines: one.lines.length, eyes: one.eyes })), last: lastCost(l.jobs, { kind: 'check', part: one.part, eyes: one.eyes }), lines: Math.max(one.lines.length, one.eyes === 'wish' ? 10 : 1), limit: limit(one.part, one.eyes), group: `${one.part} ${one.eyes}`, cap: limit(one.part, one.eyes) }))
    const shares = share(Math.max(0, bag.left()), wanted), begun = [], out = [], leftOut = []
    for (const one of pieces) {
      const done = state?.done[one.id]; if (done) { out.push({ ...one, ...done }); continue }
      const i = open.indexOf(one)
      const old = state?.begun[one.id], saved = old != null ? mem.get('jobs', old)?.saved : null
      if (saved) { begun.push({ one, number: old, saved, folder: mem.get('jobs', old).folder, record: l.jobs.find(job => job.number === old)?.harbour, dollars: l.jobs.find(job => job.number === old)?.dollars ?? wanted[i].least, least: wanted[i].least, limit: wanted[i].limit }); continue }
      if (shares.dollars[i] === null) {
        leftOut.push({ ...one, number: undefined, enough: wanted[i].least })
        if (one.number !== undefined) { await k.job(one.number, { state: 'failed', why: 'It wasn\'t started, because what is left isn\'t enough to begin with.', ended: now(), cost: null }); mem.set('mine', one.number, null) }
        continue
      }
      if (one.number !== undefined) { bag.set(one.id, shares.dollars[i], wanted[i].group); await k.job(one.number, { lines: one.lines.length, dollars: shares.dollars[i] }); begun.push({ one, number: one.number, held: true, dollars: shares.dollars[i], least: wanted[i].least, limit: wanted[i].limit }); continue }
      let first; try { first = await k.begin({ kind: 'check', part: one.part, eyes: one.eyes, ...(one.eyes === 'wish' ? {} : { lines: one.lines.map(line => line.number) }), worker: worker.kind, model: worker.model, effort: worker.effort, dollars: shares.dollars[i], minutes: minutes(), round: round ?? undefined, state: 'waiting', ...(proposal != null ? { proposal } : {}) }) } catch (error) { if (error.code !== 'nothing') throw error; continue }
      bag.set(one.id, shares.dollars[i], wanted[i].group); if (state) { state.begun[one.id] = first.number; mem.save() }
      begun.push({ one: { ...one, lines: one.lines.filter(line => !first.left?.some(other => other.line === line.number)) }, number: first.number, dollars: shares.dollars[i], least: wanted[i].least, limit: wanted[i].limit })
    }
    ctx.tell(['jobs', 'status'])
    const over = Promise.all(begun.map(async ({ one, number, held, saved, folder, record, dollars, least, limit: most }) => {
      const message = await plans.checkMessage(l, one.part, one.eyes, one.eyes === 'missed' ? one.lines.filter(line => line.answer !== false) : one.lines, one.builds ?? [])
      const end = await works.check({ kind: 'check', number, held, part: one.part, eyes: one.eyes, lines: one.lines, worker, dollars, minutes: minutes(), builds: one.builds ?? [], proposal, round, saved, folder, record, allot: () => bag.allot(one.id, least, most, `${one.part} ${one.eyes}`, most), book: used => bag.book(one.id, used), then: state?.then, asker: state?.asker, message: more => message({ ...more, known: one.known }) })
      if (end.left_) return null
      bag.done(one.id, end.used); const result = { number, answers: end.answers, left: end.left, state: end.state, why: end.why, short: end.short, found: end.found ?? null, ...(end.never ? { never: true } : {}) }
      if (state && ['done', 'cut_off'].includes(end.state)) { state.done[one.id] = result; state.spent = bag.spent(); mem.save() }
      return { ...one, ...result }
    }))
    return { numbers: begun.map(one => one.number), leftOut, enough: shares.enough, matters, over: over.then(list => ({ list: [...out, ...list.filter(Boolean)], gone: list.some(one => one === null) })) }
  }

  /**
   * Begins the jobs of a check that wait for the tests, so that whoever asked for the check has them from the start. Gives
   * them as `trying` takes them up again.
   */
  async function hold(l, list, { dollars, minutes, worker }) {
    const out = []
    for (const [n, one] of list.entries()) for (const lines of one.eyes === 'wish' ? [[]] : chunks(one.lines)) {
      let first; try { first = await k.begin({ kind: 'check', part: one.part, eyes: one.eyes, ...(one.eyes === 'wish' ? {} : { lines: lines.map(line => line.number) }), worker: worker.kind, model: worker.model, effort: worker.effort, dollars: down(dollars[n] / Math.max(1, chunks(one.lines).length)), minutes: minutes(), state: 'waiting', why: 'The tests from the pages are tried first.' }) } catch (error) { if (error.code !== 'nothing') throw error; continue }
      out.push({ ...one, number: first.number, lines: lines.filter(line => !first.left?.some(other => other.line === line.number)) })
    }
    return out
  }

  /**
   * What is left over at the end of a check goes to the lines that nobody could tell only because the money or the time
   * had run out: in another go, and in one more, until none is left or the amount is used up. `rows` are what came of the
   * goes so far, and `never` those that weren't started. Gives { rows, still: how many it couldn't get to, gone }.
   */
  async function leftovers(l, rows, never, options, { stopped = () => false, begun = () => {} } = {}) {
    const open = row => row.short && row.eyes !== 'wish' ? row.lines.filter(line => row.left.includes(line.number)) : []
    const from = list => list.map(row => ({ row, part: row.part, eyes: row.eyes, lines: open(row), builds: row.builds, known: row.known })).filter(one => one.lines.length)
    let pending = [...from(rows), ...never.map(one => ({ part: one.part, eyes: one.eyes, lines: one.lines, builds: one.builds, known: one.known }))].filter(one => one.lines?.length)
    const more = []
    for (let i = 1; i < 50 && pending.length && !stopped(); i++) {
      if (options.minutes() <= 0.05 || options.bag.left() + EPS < Math.min(...pending.map(one => floorOf(l, leastOf(l.jobs, { kind: 'check', part: one.part, lines: one.lines.length, eyes: one.eyes }))))) break
      const go = await trying(l, pending.map(({ row, ...one }) => one), { ...options, id: `${options.id ?? ''}more${i}:` })
      if (!go.numbers.length) break
      begun(go.numbers)
      const waiting = new Set(go.leftOut.map(one => `${one.part}\n${one.eyes}`))
      // What is handed on isn't counted twice, and a go that is made up for isn't one that went wrong.
      for (const { row, part, eyes } of pending) if (row && !waiting.has(`${part}\n${eyes}`)) { row.left = []; if (row.state === 'failed') row.state = 'cut_off' }
      const got = await go.over; if (got.gone) return { rows: more, still: 0, gone: true }
      more.push(...got.list)
      pending = [...from(got.list), ...pending.filter(one => waiting.has(`${one.part}\n${one.eyes}`))]
      if (!got.list.some(row => row.answers.length)) break
    }
    return { rows: more, still: pending.reduce((sum, one) => sum + one.lines.length, 0), gone: false }
  }

  // ---- sorting

  const lastSort = l => Math.max(0, ...l.jobs.filter(job => job.kind === 'sort' && job.state === 'done').map(job => job.number))
  /** All that a sorter goes through, or null if there is nothing. */
  async function findings(l, checks, { decided = [], proposal = null, all = false } = {}) {
    const rows = [], seen = new Set()
    const add = (part, line, answer, saw, by) => { const id = `${part}\n${key(line)}`; if (seen.has(id)) return; seen.add(id); const old = l.part(part)?.lines.find(one => key(one) === key(line)); rows.push(`- ${l.call(part)}, ${line.page}: "${flat(line.text)}"${old?.firm ? ' (firm)' : ''}${old?.matters ? ' (matters most)' : ''}\n  ${answer === false ? 'Not true' : 'Nobody could tell'}${by ? `, said ${by}` : ''}: ${flat(saw) || 'no word about why'}${old?.accepted ? `\n  The owner had accepted it: ${flat(old.accepted)}. ${old.saw && old.saw !== saw ? `What was seen then: ${flat(old.saw)}` : ''}` : old?.by === 'person' && old.answer === true ? '\n  The owner had said that it is right.' : ''}`) }
    for (const one of checks) for (const row of one.answers ?? []) if (row.answer !== true) add(one.part, row, row.answer, row.saw, one.eyes === 'missed' ? 'somebody who looked for what was missed' : null)
    if (all) for (const part of l.parts) for (const line of part.lines) if ((line.answer === false || line.answer === null) && !line.accepted && !line.mend) add(part.name, line, line.answer, line.saw, line.by === 'person' ? 'the owner' : null)
    const wishes = checks.filter(one => one.eyes === 'wish' && one.found).map(one => `### Somebody who had never seen it\n\n${typeof one.found.said === 'string' ? one.found.said : JSON.stringify(one.found, null, 1)}`)
    const since = lastSort(l), used = new Set(l.jobs.filter(job => job.kind === 'build' && job.in_use && job.number > since).map(job => job.part ?? null)), known = proposal == null ? looks.known('decided.json', {}) : {}
    const own = [...decided, ...Object.entries(known).filter(([part]) => used.has(part) || (!l.cut && used.size)).flatMap(([part, list]) => (Array.isArray(list) ? list : []).filter(one => one.by !== 'canon' && one.answer === undefined).map(one => ({ ...one, part })))].filter((one, i, list) => list.findIndex(other => other.asked === one.asked && other.decided === one.decided) === i)
    if (!rows.length && !wishes.length && !own.length) return null
    const said = wants.saidNow().filter(one => one.state === 'waiting').slice(0, 20)
    return [rows.length ? `### Lines\n\n${rows.join('\n')}` : null, ...wishes, own.length ? `### What the builders decided\n\n${own.map(one => `- ${one.part ? `${l.call(one.part)}, ` : ''}${one.page ?? 'no page'}${one.line ? `, "${flat(one.line)}"` : ''}: ${flat(one.asked)} ${flat(one.decided)}${one.undone ? ` (can be undone ${one.undone})` : ''}`).join('\n')}` : null, said.length ? `### What the owner has said and nobody has read\n\n${said.map(one => `- ${flat(one.text)}`).join('\n')}` : null].filter(Boolean).join('\n\n')
  }
  /** Somebody goes through it. Gives { mend, decide, number } or null. */
  async function sorting(l, text, { bag, minutes, round = null, worker, proposal = null, builds = [], id = 'sort', state = null, begun = () => {}, tested = [] }) {
    const asked = new Set((state?.asked ?? []).map(one => one.slice(one.indexOf('\n') + 1)))
    if (state?.done[id]) return state.done[id]
    const old = state?.begun[id], saved = old != null ? mem.get('jobs', old)?.saved : null, least = leastOf(l.jobs, { kind: 'sort' }), most = (await k.price({ kind: 'sort' })).dollars, job = saved && l.jobs.find(job => job.number === old)
    let number = old, dollars = job?.dollars
    if (!saved) {
      dollars = down(Math.min(most, bag.left() + EPS)); if (dollars + 0.011 < Math.min(least, most)) return null
      ;({ number } = await k.begin({ kind: 'sort', worker: worker.kind, model: worker.model, effort: worker.effort, dollars, minutes: minutes(), round: round ?? undefined, state: 'waiting', ...(proposal != null ? { proposal } : {}) }))
      if (state) { state.begun[id] = number; mem.save() }
    }
    begun(number)
    // The notes of what was only just built; the Keeper gives those of what is in use.
    const notes = {}
    for (const n of builds) { const one = await k.ask('job', { number: n }).catch(() => null); if (one?.job?.part && words(one.notes)) notes[one.job.part.replace(/[\\/]/g, '-')] = one.notes }
    const before = folder => { for (const [name, text] of Object.entries(notes)) { fs.mkdirSync(path.join(folder, 'notes'), { recursive: true }); fs.writeFileSync(path.join(folder, 'notes', `${name}.md`), text) } }
    const end = await works.plain({ kind: 'sort', before, then: state?.then, book: used => bag.book(id, used), number, worker, dollars, minutes: minutes(), round, builds, proposal: proposal ?? undefined, saved, folder: saved ? mem.get('jobs', number).folder : undefined, record: job?.harbour, message: more => say.sort({ name: l.name, findings: text, tests: tested.length > 0, matters: l.parts.flatMap(part => part.lines).filter(line => line.matters), proposal, ...more }) })
    if (end.left) return { gone: true }
    bag.done(id, end.used)
    // A sort that goes wrong takes nothing away from what was built.
    let out = null
    if (end.result && end.state !== 'stopped') try { out = { number, ...await wants.sorted(number, end.result, { proposal, builds, mended: state?.mended ? new Set(Object.keys(state.mended)) : null, asked }) } } catch (error) { await k.job(number, { state: 'failed', why: `What it gave back couldn't be taken in: ${error.message}` }); end.why = error.message; end.state = 'failed' }
    out ??= { number, mend: [], decide: [], failed: end.why, state: end.state }
    if (!out.failed && tested.length) out.tests = await ctx.tests.sorted(l, tested, end.result)
    if (state) { state.spent = bag.spent(); if (!out.failed) state.done[id] = out; mem.save() }
    return out
  }

  // ---- tests from the pages

  /** Tries the tests of these parts, one after the other. `tried` gets for each what came of it. */
  async function tryTests(names, options) {
    const tried = {}
    for (const name of names) {
      const got = await ctx.tests.tryPart(name, options)
      if (got) tried[name] = got
    }
    return tried
  }
  /**
   * What the tests can tell by themselves: a "no" for a line, and a "yes" for one that doesn't matter most.
   * `lines.json` says "yes" only where a sentence has noticed a planted fault and says all of the line.
   */
  function told(l, tried) {
    const out = new Map()
    for (const [part, got] of Object.entries(tried)) for (const row of got.lines ?? []) {
      const line = l.part(part)?.lines.find(one => one.page === row.page && one.text === row.text); if (!line) continue
      if (row.answer === 'yes' && got.complete && !line.matters) out.set(`${part}\n${key(line)}`, { answer: true, saw: `Tried by ${many(row.yes, 'test')}.` })
      else if (row.answer === 'no') out.set(`${part}\n${key(line)}`, { answer: false, saw: got.noes.filter(no => no.page === row.page && no.line === row.text).map(ctx.tests.plain).join(' ') })
    }
    return out
  }
  const rest_ = (list, verdicts) => list.map(one => one.eyes !== 'lines' ? one : { ...one, lines: one.lines.filter(line => !verdicts.has(`${one.part}\n${key(line)}`)) }).filter(one => one.eyes !== 'lines' || one.lines.length)
  /** The lines that somebody has turned and found to be nothing for a program: nobody has to wait for these. */
  async function untestable(list) {
    const out = []
    for (const one of list.filter(one => one.eyes === 'lines')) {
      const info = await ctx.tests.about(one.part)
      const none = new Set((info?.packs.length ? info.turned?.lines ?? [] : []).filter(row => !row.sentences?.length && row.why).map(row => `${row.page}\n${row.line}`))
      const lines = one.lines.filter(line => none.has(key(line))); if (lines.length) out.push({ ...one, lines })
    }
    return out
  }
  /** Sets aside for turning lines into tests only what trying doesn't need. Gives a row for each part that gets something. */
  async function planTurns(l, S, names, bag, spare, again = '') {
    const rows = [], sent = []
    for (const name of names) {
      const lines = await ctx.tests.todo(l, name), id = `turn:${S.turn}:${name}${again}`
      // One that was sent to Harbour before the app was ended is waited for, and not sent once more.
      const old = S.begun[id], saved = old != null && !S.done[id] ? mem.get('jobs', old)?.saved : null, job = saved && l.jobs.find(job => job.number === old)
      if (saved) { const dollars = job?.dollars ?? (await k.price({ kind: 'sentences', part: name })).dollars; bag.set(id, dollars); sent.push({ name, id, lines, price: { minutes: job?.minutes ?? 10 }, dollars, number: old, saved, folder: mem.get('jobs', old).folder, record: job?.harbour }) }
      else if (lines.length && !S.done[id]) rows.push({ name, id, lines, price: await k.price({ kind: 'sentences', part: name }) })
    }
    const got = sparedForTurning(spare, rows.map(row => row.price.dollars), floorOf(l, leastOf(l.jobs, { kind: 'sentences' })))
    rows.forEach((row, i) => { row.dollars = got[i]; if (got[i] !== null) bag.set(row.id, got[i]) })
    const out = rows.filter((row, i) => got[i] !== null)
    if (out.length < rows.length) (S.cannot ??= {}).turning = `Turning the lines of ${listed(rows.filter(row => row.dollars === null).map(row => l.call(row.name)))} into tests was left out, because what is left of the money is needed to try what was built.`
    else if (rows.length) delete S.cannot?.turning
    return [...sent, ...out]
  }
  /** Turns the lines that are new or have changed, out of the round's money. */
  async function turnFor(one, l, S, rows, { bag, builds, minutesLeft, byProposal }) {
    await Promise.all(rows.map(async ({ name, id, lines, price, dollars: kept, number: old, saved, folder, record }) => {
      const dollars = saved ? kept : bag.allot(id, floorOf(l, leastOf(l.jobs, { kind: 'sentences' })), kept); if (dollars === null) return
      const minutes = Math.max(0.01, Math.min(price.minutes, minutesLeft()))
      const number = saved ? old : (await k.begin({ kind: 'sentences', part: name, lines: lines.map(line => line.number), worker: S.checker.kind, model: S.checker.model, effort: S.checker.effort, dollars, minutes, round: S.round, state: 'waiting', ...(byProposal != null ? { proposal: byProposal } : {}) })).number
      S.begun[id] = number; mem.save(); one.first([number])
      const end = await ctx.tests.turn(number, name, { worker: S.checker, dollars, minutes, round: S.round, then: S.then, asker: S.asker, builds: builds(), proposal: byProposal, saved, folder, record, book: used => bag.book(id, used) })
      if (end.left) return
      bag.done(id, end.used ?? 0); S.done[id] = true
    }))
  }
  const testParts = (l, S) => [...Object.keys(S.place), ...(l.cut && l.part('*')?.lines.length ? ['*'] : [])]
  /** Runs them for this round, and takes in what they can tell. */
  async function testRound(one, l, S, { byProposal, builds, suite, faults }) {
    // Whoever stopped them doesn't want to wait, so this round doesn't begin them again.
    if (S.noTests) return new Map()
    // How long they take is no reason to leave anything out, so it doesn't count against the round's time.
    const from = Date.now(), tried = await tryTests(testParts(l, S), { builds: builds(), proposal: byProposal, round: S.round, suite, faults, record: !S.beside, begun: n => one.first([n]), stopped: () => one.stopped || one.leaving })
    one.testMs = (one.testMs ?? 0) + Date.now() - from
    if (Object.values(tried).some(got => got.halted) && !one.stopped && !one.leaving) S.noTests = true
    S.byTests ??= {}
    for (const [part, got] of Object.entries(tried)) {
      if (got.needs) { (S.cannot ??= {})[`tests ${part}`] = got.needs; continue }
      delete S.cannot?.[`tests ${part}`]
      S.byTests[part] = { noes: got.noes, turn: S.turn, whole: Boolean(got.whole) }
    }
    const verdicts = told(l, tried)
    for (const [id, is] of verdicts) S.answers[id] = { ...is, turn: S.turn, tests: true }
    return verdicts
  }
  const noesOf = S => Object.entries(S.byTests ?? {}).map(([part, one]) => ({ part, noes: one.noes }))

  // ---- a round

  /** The parts one after the other: those that need no other one first. */
  function levels(l, names) {
    const out = [], left = new Set(names), // One that is only being changed is there and stays in use meanwhile, so nobody has to wait for it.
      needs = name => (l.part(name)?.uses ?? []).map(one => one?.name ?? one).filter(one => left.has(one) && one !== name && !l.inUse(one) && !l.part(one)?.own)
    while (left.size) { let now_ = [...left].filter(name => !needs(name).length); if (!now_.length) now_ = [[...left][0]]; out.push(now_); for (const name of now_) left.delete(name) }
    return out
  }
  /** A round works with the pages as they were when it began, or when it went on after an answer. */
  async function freeze(S) {
    const l = await looks.look()
    let pages = new Map([...l.pages].map(([id, page]) => [id, page.text]))
    if (S.beside) pages = new Map([...pages, ...wouldBe(pages, wants.rawOf(S.proposal).lines.filter(line => line.out == null)).texts])
    S.then = null; S.first = {}
    for (const name of S.parts) S.first[name] = await firstPlan(l, S, name)
    S.then = { pages: Object.fromEntries(pages), lines: Object.fromEntries(l.parts.map(part => [part.name, part.lines.map(({ number, page, text }) => ({ number, page, text }))])) }
  }
  /** What is known now, about the lines as they were then. What has been changed since is the next step afterwards. */
  function asThen(l, S) {
    if (!S.then || S.beside) return l
    const parts = l.parts.map(part => { const then = S.then.lines[part.name]; if (!then) return part; const known = new Set(then.map(key)); return { ...part, lines: part.lines.filter(line => known.has(key(line))) } })
    return { ...l, parts, free: l.free.map(free => ({ ...free, lines: parts.find(part => part.name === free.name).lines })), part: name => parts.find(part => part.name === name) ?? (name == null && !l.cut ? parts[0] : null) }
  }
  const limitOf = async (S, part) => { const n = (await k.price({ kind: 'build', part: part === '*' ? null : part })).dollars; return Math.min(n, S.dollars) }

  /** Begins a round. `S` holds everything that it goes by. Gives its number and a promise of the jobs that begin first. */
  async function begin(input) {
    const { parts, dollars, minutes, builders = 1, proposal = null, beside = false, worker, checker, eyes, news = {}, agreed = [], again = [], anew = {}, asker = null } = input
    const { round } = await k.round({ parts, dollars, spent: 0, builders, state: 'running', why: null, ...(proposal != null ? { proposal } : {}) })
    const l = await looks.look(), before = {}
    for (const part of l.parts) for (const line of part.lines) if ('answer' in line && !line.unmade) before[`${part.name}\n${key(line)}`] = { answer: line.answer, stale: Boolean(line.stale), accepted: Boolean(line.accepted) }
    const S = { round, parts, dollars, minutes, used: 0, spent: 0, builders, proposal, beside, worker, checker, eyes, news, agreed, again, anew, done: {}, begun: {}, place: {}, answers: {}, mended: {}, turn: 0, stage: 'read', advice: null, before, left: [], failed: {}, decided: [], checks: [], once: input.once ?? null, asker }
    await freeze(S)
    mem.set('rounds', String(round), S); if (proposal != null) await k.proposal(proposal, beside ? { state: 'beside', round } : { state: 'making', round })
    return launch(mem.get('rounds', String(round)))
  }
  function launch(S) {
    let first; const started = new Promise(done => { first = done }), one = { S, stopped: false, numbers: new Set(), first: numbers => { for (const n of numbers) one.numbers.add(n); if (numbers.length) first(numbers) } }
    going = one
    one.over = drive(one).catch(async error => { if (process.env.CANON_DEBUG) console.error(error); await finish(one, 'failed', `Something went wrong: ${error.message} What is finished is kept.`) }).finally(async () => { first([]); if (going === one) going = null; ctx.tell(['rounds', 'status', 'jobs']); await next(); ctx.idle()
      // What the round found may settle what was said, and finish tickets.
      if (!one.leaving) await ctx.after?.().catch(() => {}) })
    return { round: S.round, started }
  }
  /** A proposal that was agreed to meanwhile begins when the round is over. */
  async function next() { if (going || !queue.length) return; const f = queue.shift(); starting++; await f().catch(error => { ctx.message(`What you agreed to couldn't begin: ${error.message}`) }).finally(() => { starting-- }) }
  async function finish(one, state, why, more = {}) {
    const { S } = one; S.state = state; S.why = why; mem.save()
    await k.round({ round: S.round, state, why, spent: cents(S.spent), ended: ['done', 'failed', 'stopped'].includes(state) ? now() : null, ...more })
    if (state === 'done') mem.set('rounds', String(S.round), null)
    ctx.tell(['rounds', 'status', 'decide', 'proposed', 'tickets'])
    const l = await looks.look().catch(() => null), name = l?.name ?? 'The project'
    if (!one.leaving) ctx.message(state === 'done' ? `${name}: it is finished. ${l?.status.sentences?.[0]?.text ?? ''}`.trim() : `${name}: ${why}`)
  }

  async function drive(one) {
    const { S } = one, bag = purse(S.dollars, S.spent), began = Date.now(), usedBefore = S.used, waited = () => one.testMs ?? 0
    const minutesLeft = () => S.minutes - usedBefore - (Date.now() - began - waited()) / 60000
    const note = () => { S.used = usedBefore + (Date.now() - began - waited()) / 60000; S.spent = bag.spent(); mem.save() }
    const over = async () => { note(); if (one.leaving) return true; if (one.stopped) { await stopped(one); return true } if (minutesLeft() <= 0.05) { await finish(one, 'cut_off', 'The time for it was used up. What is finished is kept.'); return true } return false }
    let l = asThen(await looks.look(), S)
    const partMinutes = name => async () => Math.max(0.01, Math.min((await k.price({ kind: 'build', part: name })).minutes, minutesLeft()))
    const others = async kind => Math.max(0.01, Math.min((await k.price({ kind })).minutes, minutesLeft()))
    const limits = Object.fromEntries(await Promise.all([...l.parts.map(part => part.name)].map(async name => [name, await limitOf(S, name)]))), minutesOf = Math.max(1, ...await Promise.all(S.parts.map(name => partMinutes(name)())))
    const builds = () => Object.values(S.place).filter(n => n != null), byProposal = S.proposal != null && S.beside ? S.proposal : undefined
    if (S.state && S.state !== 'running') { S.state = 'running'; await k.round({ round: S.round, state: 'running', why: null, ended: null }) }

    // 1. Read
    if (S.stage === 'read') {
      const never = l.free.every(part => !l.inUse(part.name)), old = S.begun.read, saved = old != null ? mem.get('jobs', old)?.saved : null
      if ((never || S.parts.length > 1) && !S.once && !S.done.read && !S.beside) {
        // Whoever reads gets only what the builds, and trying them, don't need at least.
        const needed = S.parts.reduce((sum, name) => { const lines = l.part(name)?.lines.length ?? 0; return sum + floorOf(l, leastOf(l.jobs, { kind: 'build', part: name, lines }) + Math.max(asideOf(l.jobs, { part: name, lines, limit: limits[name] }), leastOf(l.jobs, { kind: 'check', part: name, lines, sort: true }))) }, 0)
        const dollars = down(Math.min((await k.price({ kind: 'read' })).dollars, bag.left() / 3, Math.max(0, bag.left() - needed))), minutes = await others('read')
        if (dollars + EPS >= leastOf(l.jobs, { kind: 'read' }) || saved) {
          const job = saved && l.jobs.find(job => job.number === old), number = saved ? old : (await k.begin({ kind: 'read', worker: S.checker.kind, model: S.checker.model, effort: S.checker.effort, dollars, minutes, round: S.round, state: 'waiting' })).number
          S.begun.read = number; mem.save(); one.first([number])
          const build = { dollars: Math.max(...S.parts.map(name => limits[name])), minutes: minutesOf }
          const end = await works.plain({ kind: 'read', then: S.then, asker: S.asker, number, worker: S.checker, dollars: job?.dollars ?? dollars, minutes, round: S.round, saved, folder: saved ? mem.get('jobs', number).folder : undefined, record: job?.harbour, message: more => say.read({ name: l.name, build, cut: l.cut, ...more }) })
          if (end.left) return
          bag.done('read', end.used)
          if (await over()) return
          if (end.result) {
            const got = await wants.read(number, end.result); S.done.read = { number }; S.advice = got.advice; S.advised = got.proposal
            if (got.cut) { S.stage = 'done'; note(); await finish(one, 'asking', 'It is too large for one builder. A proposal says which parts it would have. Agree to it, and have them made.'); S.cut = got.proposal; mem.save(); return }
            if (got.ask.length) { S.asks = got.ask; S.stage = 'build'; note(); await finish(one, 'asking', `Somebody read the pages first, and ${got.ask.length === 1 ? 'one thing is' : `${got.ask.length} things are`} yours to say before anything is built, because it can't be changed afterwards. What is left of the money is kept.`); return }
          } else S.readFailed = end.why
        }
      }
      S.stage = 'build'; note()
    }
    if (S.asks) { S.asks = null; l = asThen(await looks.look(), S) }

    // 2. Build, 5. mend
    const linesOf = name => byProposal !== undefined && S.place[name] != null ? (readJson(looks.file('builds', String(S.place[name]), 'lines.json'), []) ?? []).filter(line => !line.whole).map(line => { const old = l.part(name).lines.find(one => one.text === line.line && one.page === line.page); return { ...old, number: line.number, page: line.page, text: line.line } }) : l.part(name)?.lines ?? []
    const answerOf = (name, line) => S.answers[`${name}\n${key(line)}`]
    for (;;) {
      l = asThen(await looks.look(), S)
      if (S.stage === 'build') {
        const work = S.turn ? Object.keys(S.toMend) : S.parts, pending = work.filter(name => !S.done[`built:${S.turn}:${name}`] && !S.failed[name])
        const plansOf = new Map()
        for (const name of work) plansOf.set(name, S.turn ? mendPlan(l, S, name, linesOf(name)) : S.first?.[name] ?? await firstPlan(l, S, name))
        const asides = Object.fromEntries(work.map(name => [name, asideOf(l.jobs, { part: name, lines: S.turn ? plansOf.get(name).lines : linesOf(name).length, limit: limits[name] })]))
        const kept = work.filter(name => S.done[`built:${S.turn}:${name}`] && !S.turn).reduce((sum, name) => sum + asides[name], 0)
        // Whoever had finished before it broke off needs no money any more.
        const n = S.turn ? 1 : S.builders, has = (name, i) => Boolean(S.done[`build:${S.turn}:${name}:${i}`]), wanted = pending.flatMap(name => Array.from({ length: n }, (_, i) => i).filter(i => !has(name, i)).map(i => ({ name, i, least: floorOf(l, leastOf(l.jobs, { kind: 'build', part: name, lines: plansOf.get(name).lines }) + Math.max(asides[name], leastOf(l.jobs, { kind: 'check', part: name, lines: plansOf.get(name).lines, sort: true }))), last: lastCost(l.jobs, { kind: 'build', part: name }) === null ? null : lastCost(l.jobs, { kind: 'build', part: name }) + asides[name] / 2, lines: plansOf.get(name).lines, limit: limits[name] / n })))
        const shares = share(Math.max(0, bag.left() - kept), wanted)
        for (const i of shares.left) if (!S.left.some(one => one.name === wanted[i].name)) S.left.push({ name: wanted[i].name, enough: shares.enough + bag.spent() })
        if (S.turn && wanted.length && shares.left.length === wanted.length && !pending.some(name => Array.from({ length: n }, (_, i) => has(name, i)).some(Boolean))) { S.note = 'What is left of the money isn\'t enough to mend the rest.'; S.stage = 'final'; note(); continue }
        const each = new Map(wanted.map((one, i) => [`${one.name}:${one.i}`, shares.dollars[i]])), leasts = new Map(wanted.map(one => [`${one.name}:${one.i}`, one.least])), ids = name => Array.from({ length: n }, (_, i) => i).filter(i => has(name, i) || each.get(`${name}:${i}`) != null)
        for (const name of pending) for (const i of ids(name)) if (!has(name, i)) bag.set(`build:${name}:${i}`, each.get(`${name}:${i}`))
        for (const level of levels(l, pending.filter(name => ids(name).length))) {
          const here = level.filter(name => !(l.part(name)?.uses ?? []).some(one => S.failed[one?.name ?? one] && !l.inUse(one?.name ?? one)))
          for (const name of level) if (!here.includes(name)) { S.failed[name] = 'What it needs couldn\'t be built.'; for (const i of ids(name)) bag.done(`build:${name}:${i}`, 0) }
          const begun = []
          for (const name of here) for (const i of ids(name)) {
            const id = `build:${S.turn}:${name}:${i}`, old = S.begun[id], saved = old != null && !S.done[id] ? mem.get('jobs', old)?.saved : null, job = saved && l.jobs.find(job => job.number === old), own = plansOf.get(name), minutes = await partMinutes(name)()
            if (S.done[id]) { begun.push({ name, id, done: S.done[id] }); bag.done(`build:${name}:${i}`, 0); continue }
            const dollars = down(Math.max(0.01, each.get(`${name}:${i}`) - asides[name])), others = { kind: 'build', part: name, worker: S.worker.kind, model: S.worker.model, effort: S.worker.effort, minutes }
            const number = saved ? old : (await k.begin({ ...others, dollars, round: S.round, state: 'waiting', ...(own.from != null ? { from: own.from, about: own.given } : {}), ...(byProposal !== undefined ? { proposal: byProposal } : {}) })).number
            S.begun[id] = number; mem.save()
            begun.push({ name, i, id, number, own, dollars: job?.dollars ?? dollars, minutes, saved, record: job?.harbour })
          }
          one.first(begun.filter(one => one.number).map(one => one.number)); ctx.tell(['jobs', 'status'])
          const results = await Promise.all(begun.map(async ({ name, i, id, number, own, dollars, minutes, saved, record, done }) => {
            if (done) return { name, end: done }
            const { message, before } = await plans.buildParts(l, own, { beside: here.filter(other => other !== name), advice: S.advice }), pocket = `build:${name}:${i}`
            const end = await works.build({ kind: 'build', number, part: name, call: l.call(name), worker: S.worker, dollars, minutes, builds: builds(), proposal: byProposal, round: S.round, message, before, then: S.then, asker: S.asker, book: used => bag.book(pocket, used), saved, folder: saved ? mem.get('jobs', number).folder : undefined, record, lines: null, allot: () => { const got = bag.allot(pocket, leasts.get(`${name}:${i}`), limits[name]); return got === null ? null : down(Math.max(0.01, got - asides[name])) } })
            if (end.left) return { name, end: null }
            bag.done(pocket, end.used); const result = { number, fine: end.fine, state: end.state, why: end.why, decided: end.decided, tests: end.tests, anew: own.anew, given: own.given, cannot: end.cannot, mend: (own.found ?? []).filter(one => !one.was).map(one => ({ part: one.whole ? '*' : name, page: one.page, text: one.text, saw: one.saw })) }
            if (end.state === 'done' || end.state === 'failed') S.done[id] = result
            note(); return { name, end: result }
          }))
          if (one.leaving || results.some(row => row.end === null)) return
          if (await over()) return
          for (const name of here) {
            const own = results.filter(row => row.name === name).map(row => row.end), fine = own.filter(end => end.fine)
            if (!own.length) continue
            if (!fine.length) { const last = own.at(-1); if (last.state === 'cut_off') { note(); await finish(one, 'cut_off', `${l.call(name)}: ${last.why}`); return } S.failed[name] = last.why ?? 'It couldn\'t be built.'; if (S.turn) S.done[`built:${S.turn}:${name}`] = true; continue }
            S.candidates ??= {}; if (fine.length > 1) S.candidates[name] = fine.map(end => end.number)
            S.place[name] = fine[0].number; S.fresh ??= {}; S.fresh[name] = { anew: fine[0].anew, given: fine[0].given, mend: S.turn ? [] : fine[0].mend ?? [] }; if (fine[0].cannot) (S.cannot ??= {})[name] = fine[0].cannot; S.tests = fine.at(-1).tests ?? S.tests ?? null
            for (const end of fine) S.decided.push(...(end.decided ?? []).map(row => ({ ...row, part: name })))
            S.done[`built:${S.turn}:${name}`] = true
          }
          note()
        }
        if (!Object.keys(S.place).length) {
          const why = Object.entries(S.failed).map(([name, why]) => `${l.call(name)}: ${why}`).join(' ') || (S.left.length ? waitSays(listed(S.left.map(one => l.call(one.name))), cents(Math.max(...S.left.map(one => one.enough)))) : 'Nothing was built.')
          if (S.beside) await k.proposal(S.proposal, { state: 'waits' })
          await finish(one, 'failed', why); return
        }
        S.stage = 'check'; note()
      }

      // 3. Try
      if (S.stage === 'check') {
        // Of several who built the same, the best is taken.
        for (const [name, numbers] of Object.entries(S.candidates ?? {})) {
          // One after the other, because a line that somebody is trying isn't tried by a second one at the same time.
          const got = { list: [] }
          for (const [i, number] of numbers.entries()) {
            const own = purse(down(bag.left() / (numbers.length - i + 1))), go = await trying(l, [{ part: name, eyes: 'lines', lines: linesOf(name), builds: [...builds().filter(n => n !== S.place[name]), number] }], { bag: own, limit: name => limits[name] ?? S.dollars, minutes: () => Math.max(0.01, Math.min(minutesOf, minutesLeft())), round: S.round, worker: S.checker, proposal: byProposal, state: S, id: 'best:' })
            one.first(go.numbers); const is = await go.over; bag.done('best', own.spent()); if (is.gone) return; if (await over()) return
            got.list.push(...is.list)
          }
          const points = number => got.list.filter(row => row.builds.at(-1) === number).flatMap(row => row.answers).reduce((sum, row) => { const line = linesOf(name).find(line => key(line) === key(row)); return sum + (row.answer === true ? line?.matters ? 5 : line?.firm ? 2 : 1 : 0) }, 0)
          const best = [...numbers].sort((a, b) => points(b) - points(a))[0]; S.place[name] = best; for (const row of got.list.filter(row => row.builds.at(-1) === best)) learn(S, row)
          // What counts is what was seen of the one that was taken, and not of the one that was tried last.
          for (const row of got.list.filter(row => row.builds.at(-1) === best && row.answers.length)) await k.tried(row.number, row.answers.map(({ line, page, answer, saw }) => ({ line, page, answer, saw, knew: got.list.map(other => other.number) })))
          S.checks.push(...got.list.filter(row => row.builds.at(-1) === best).map(slim)); delete S.candidates[name]; note()
        }
        const care = plans.careOf(l), list = S.turn ? againList(l, S, care, linesOf) : firstList(l, S, care, linesOf), sort = Math.max(0.4, leastOf(l.jobs, { kind: 'sort' }))
        // The lines first, then the others that these can touch, and then the whole.
        const waves = S.turn ? [list] : [list.filter(one => S.place[one.part] != null), list.filter(one => S.place[one.part] == null && one.part !== '*'), list.filter(one => one.part === '*')]
        const newcomer = !S.turn && (S.eyes ? S.eyes.includes('wish') : true) && Object.values(S.fresh ?? {}).some(one => one.anew || (one.given?.length ?? 0) > 10)
        if (newcomer) { const own = leastOf(l.jobs, { kind: 'check', part: l.cut ? '*' : l.free[0].name, eyes: 'wish' }); if (bag.left() - own >= list.reduce((sum, one) => sum + leastOf(l.jobs, { kind: 'check', part: one.part, lines: one.lines.length }), 0) + sort) bag.set('wish', own) }
        const rows = [], never = []
        // Lines that are nothing for a program are tried while the others still wait for the tests.
        const early = await untestable(waves[0] ?? []), leastFor = list => list.reduce((sum, one) => sum + leastOf(l.jobs, { kind: 'check', part: one.part, lines: one.lines.length }), 0)
        const needed = waves.flat().reduce((sum, one) => sum + needOf(l, { part: one.part, eyes: one.eyes, lines: one.lines.length, limit: limits[one.part] ?? S.dollars }), sort)
        const turns = await planTurns(l, S, testParts(l, S), bag, bag.left() - needed), turning = { bag, builds, minutesLeft, byProposal }
        const testing = turnFor(one, l, S, turns, turning).then(async () => {
          const first = await testRound(one, l, S, { byProposal, builds, suite: 'quick' })
          // A story that couldn't find something by its name goes out once more, with the names that there are.
          const names = testParts(l, S).filter(name => ctx.tests.dueAgain(name).length)
          const more = names.length && !one.stopped && !one.leaving ? await planTurns(await looks.look(), S, names, bag, bag.left() - needed, ':again') : []
          if (!more.length) return first
          await turnFor(one, l, S, more, turning)
          return new Map([...first, ...await testRound(one, l, S, { byProposal, builds, suite: 'quick' })])
        })
        const atOnce = !early.length ? null : (async () => {
          bag.set('later', Math.min(Math.max(0, bag.left()), leastFor(without(waves.flat(), early))))
          const go = await trying(l, early, { bag, limit: name => limits[name] ?? S.dollars, minutes: () => Math.max(0.01, Math.min(minutesOf, minutesLeft())), round: S.round, worker: S.checker, proposal: byProposal, state: S, id: `check:${S.turn}:early:` })
          bag.done('later', 0); one.first(go.numbers); return { got: await go.over, leftOut: go.leftOut }
        })()
        const [verdicts, first] = await Promise.all([testing, atOnce])
        if (one.leaving || first?.got.gone) return
        if (first) { for (const row of first.got.list) { learn(S, row); if (!S.checks.some(other => other.number === row.number)) S.checks.push(slim(row)) } rows.push(...first.got.list); never.push(...first.leftOut) }
        if (await over()) return
        for (let w = 0; w < waves.length; w++) waves[w] = rest_(without(waves[w], early), verdicts)
        for (const [w, wave] of waves.entries()) {
          if (!wave.length) continue
          bag.set('sort', Math.min(sort, Math.max(0, bag.left())))
          const go = await trying(l, wave, { bag, limit: name => limits[name] ?? S.dollars, minutes: () => Math.max(0.01, Math.min(minutesOf, minutesLeft())), round: S.round, worker: S.checker, proposal: byProposal, state: S, id: `check:${S.turn}:${w}:` })
          one.first(go.numbers); const got = await go.over; bag.done('sort', 0)
          if (got.gone || one.leaving) return
          for (const row of got.list) { learn(S, row); if (!S.checks.some(other => other.number === row.number)) S.checks.push(slim(row)) }
          rows.push(...got.list); never.push(...go.leftOut)
          if (await over()) return
        }
        bag.done('wish', 0)
        if (!S.turn) { const other = await otherEyes(one, l, S, { bag, limits, minutesLeft, minutesOf, care, linesOf, byProposal, builds }); rows.push(...other?.list ?? []); never.push(...other?.leftOut ?? []) }
        if (one.leaving) return
        if (await over()) return
        bag.set('sort', Math.min(sort, Math.max(0, bag.left())))
        const rest = await leftovers(l, rows, never, { bag, limit: name => limits[name] ?? S.dollars, minutes: () => Math.max(0.01, Math.min(minutesOf, minutesLeft())), round: S.round, worker: S.checker, proposal: byProposal, state: S, id: `check:${S.turn}:` }, { stopped: () => one.stopped, begun: one.first })
        bag.done('sort', 0); if (rest.gone || one.leaving) return
        for (const row of rest.rows) { learn(S, row); if (!S.checks.some(other => other.number === row.number)) S.checks.push(slim(row)) }
        S.untried = (S.untried ?? 0) + rest.still
        for (const row of [...rows, ...rest.rows]) if (row.state === 'failed' && !row.short) { S.broke = row.why; if (row.never) continue; S.untried += row.left.length }
        // What was mended and tried now has been mended once.
        if (!S.turn) for (const row of Object.values(S.fresh ?? {}).flatMap(one => one.mend ?? [])) if (S.answers[`${row.part}\n${key(row)}`]) S.mended[`${row.part}\n${key(row)}`] ??= row.saw ?? ''
        if (await over()) return
        S.stage = 'sort'; note()
      }

      // 4. Sort
      if (S.stage === 'sort') {
        const tested = ctx.tests.findings(l, noesOf(S))
        const mine = S.checks.filter(row => !row.sorted), text = [await findings(l, mine, { decided: S.turn ? [] : S.decided, proposal: S.proposal }), tested.text].filter(Boolean).join('\n\n')
        let got = null
        if (text) { got = await sorting(l, text, { bag, minutes: () => Math.max(0.01, Math.min(10, minutesLeft())), round: S.round, worker: S.checker, proposal: byProposal ?? null, builds: builds(), id: `sort:${S.turn}`, state: S, tested: tested.items, begun: n => one.first([n]) }); if (got?.gone || one.leaving) return }
        if (await over()) return
        for (const row of mine) row.sorted = true
        // Without a sorter only what the owner has marked already is clear.
        const mend = {}, twice = []
        // A "no" of a line of the pages that was said to be the software's fault earlier still is.
        const again_ = noesOf(S).flatMap(({ part, noes }) => noes.filter(no => no.is === 'mend').map(no => ({ part, no })))
        const wrong = new Set(got?.tests?.wrong ?? [])
        for (const id of wrong) if (S.answers[id]) S.answers[id].wrong = true
        const marked = [...got?.tests?.mend ?? [], ...again_.filter(({ no }) => no.from === 'page').map(({ part, no }) => ({ part, page: no.page, text: no.line, saw: ctx.tests.plain(no) }))]
        for (const row of [...got?.mend ?? [], ...marked.filter(row => !row.pack)].filter((row, i, all) => all.findIndex(other => `${other.part}\n${key(other)}` === `${row.part}\n${key(row)}`) === i && !wrong.has(`${row.part}\n${key(row)}`))) {
          const now_ = S.answers[`${row.part}\n${key(row)}`]
          if (now_?.answer !== false) continue
          const goals = row.part === '*' ? row.in : [row.part]
          if (S.mended[`${row.part}\n${key(row)}`] !== undefined) { twice.push(row); continue }
          for (const name of goals) if (l.part(name) && (S.place[name] != null || l.inUse(name))) (mend[name] ??= []).push({ page: row.page, text: row.text, number: row.number, part: row.part, saw: now_.saw })
        }
        // What a pack asks for has no line on the pages, and is mended all the same, once in a round.
        const asked_ = [...marked.filter(row => row.pack), ...(await Promise.all(Object.keys(S.byTests ?? {}).map(part => ctx.tests.packMends(part)))).flat().filter(row => S.byTests[row.part]?.turn === S.turn && S.byTests[row.part].noes.some(no => no.is === 'mend' && no.from !== 'page'))]
        await ctx.tests.stands(asked_.filter((row, i) => asked_.findIndex(other => key(other) === key(row) && other.part === row.part) === i))
        for (const row of asked_) { const id = `${row.part}\n${key(row)}`; if (S.mended[id] === undefined && (S.place[row.part] != null || l.inUse(row.part)) && !(mend[row.part] ?? []).some(one => key(one) === key(row))) (mend[row.part] ??= []).push(row) }
        await askAgain(l, S, twice)
        if (S.once === 'check' || !Object.keys(mend).length) { S.stage = 'final'; note(); continue }
        S.toMend = mend; S.turn++; S.stage = 'build'; note(); continue
      }

      // 6. Look once more
      if (S.stage === 'final') {
        if (S.turn && !S.final) {
          const list = []
          const built = Object.keys(S.place), uses = (a, b) => (l.part(a)?.uses ?? []).some(one => (one?.name ?? one) === b)
          for (const part of l.parts) {
            if (part.name !== '*' && S.place[part.name] == null && !l.inUse(part.name)) continue
            const touched = part.name === '*' || S.place[part.name] != null || built.some(name => uses(part.name, name) || uses(name, part.name))
            // Carried over: answered before what was mended last, or before the round, and not tried since.
            const lines = linesOf(part.name).filter(line => { const own = answerOf(part.name, line), was = S.before[`${part.name}\n${key(line)}`]; return !line.accepted && (own ? own.turn < S.turn : Boolean(was && !was.stale && !was.accepted && (touched || line.carried != null))) })
            if (lines.length) list.push({ part: part.name, eyes: 'lines', lines, builds: builds() })
          }
          if (list.length && bag.left() > 0.4) {
            const least = list.reduce((sum, one) => sum + leastOf(l.jobs, { kind: 'check', part: one.part, lines: one.lines.length }), 0)
            if (least <= bag.left()) { const go = await trying(l, list, { bag, limit: name => limits[name] ?? S.dollars, minutes: () => Math.max(0.01, Math.min(minutesOf, minutesLeft())), round: S.round, worker: S.checker, proposal: byProposal, state: S, id: 'final:' }); one.first(go.numbers); const got = await go.over; if (got.gone || one.leaving) return; for (const row of got.list) learn(S, row); if (one.stopped) { await stopped(one); return } await askAgain(l, S) }
            else S.note ??= 'The money wasn\'t enough to look at everything once more.'
          }
          S.final = true; note()
        }
        if (!one.stopped) {
          // All of them, once: what was just tried as a whole only has its faults still to be planted.
          const proof = !S.turn && Object.values(S.byTests ?? {}).every(one => one.whole)
          const verdicts = await testRound(one, l, S, { byProposal, builds, suite: proof ? 'proof' : 'whole', faults: true })
          if (one.leaving) return
          if (await over()) return
          const tested = ctx.tests.findings(l, noesOf(S))
          if (tested.items.length && verdicts && bag.left() > 0.01) { const got = await sorting(l, tested.text, { bag, minutes: () => Math.max(0.01, Math.min(10, minutesLeft())), round: S.round, worker: S.checker, proposal: byProposal ?? null, builds: builds(), id: 'sort:end', state: S, tested: tested.items, begun: n => one.first([n]) }); if (got?.gone || one.leaving) return; for (const id of got?.tests?.wrong ?? []) if (S.answers[id]) S.answers[id].wrong = true }
        }
        S.stage = 'end'; note()
      }
      if (S.stage === 'end') break
    }
    // 7. Say how it stands
    note(); await settle(one, l, linesOf)
  }

  const slim = ({ number, part, eyes, answers, found }) => ({ number, part, eyes, answers, found })
  /** Takes in what a check found, for this round. */
  function learn(S, row) {
    // What a checker that failed left without an answer.
    if (row.state === 'failed' && !row.never) for (const n of row.left ?? []) { const line = row.lines?.find(line => line.number === n); if (line) (S.unanswered ??= {})[`${row.part}\n${key(line)}`] = S.turn }
    for (const one of row.answers ?? []) { if (row.eyes === 'missed' && one.answer !== false) continue; S.answers[`${row.part}\n${key(one)}`] = { answer: one.answer, saw: one.saw, turn: S.turn, check: row.number }
    }
  }
  async function stopped(one) { const { S } = one; if (S.beside) await k.proposal(S.proposal, { state: 'waits' }).catch(() => {}); await finish(one, 'stopped', Object.keys(S.place).length ? `It was stopped. What was in use stays in use. What is finished is kept: ${listed(Object.values(S.place).map(n => `build ${n}`))}.` : 'It was stopped. What was in use stays in use.') }

  async function firstPlan(l, S, name) {
    const one = await plans.toBuild(l, name, S.news)
    if (!(S.proposal != null && S.beside)) return one
    // One that was tried already and has been changed since goes on from what was tried.
    const tried = mem.get('trials', `proposal ${S.proposal}`)?.before, was = tried?.place?.[name]
    if (was != null && !(S.news.new === true || S.news.new?.includes?.(name)) && l.jobs.some(job => job.number === was)) {
      const mine = line => wants.partOf(l, line.page) === (l.cut ? name : l.free[0].name), now_ = wants.rawOf(S.proposal).lines.filter(line => line.out == null && mine(line)), then = tried.list.filter(mine), same = (a, b) => a.page === b.page && (a.text ?? null) === (b.text ?? null)
      const fresh = now_.filter(line => !then.some(old => same(old, line))), gone = then.filter(old => !now_.some(line => same(old, line)))
      const rows = fresh.map(line => { const i = gone.findIndex(old => old.page === line.page && old.text !== null && (line.line == null || old.line === line.line)), old = i < 0 ? null : gone.splice(i, 1)[0]; return { page: line.page, number: line.line ?? null, was: old?.text ?? line.was ?? null, is: line.text ?? null } })
      for (const old of gone) rows.push({ page: old.page, number: null, was: old.text ?? null, is: old.was ?? null })
      const seen = now_.filter(line => line.answer === false && line.text && !rows.some(row => row.is === line.text)).map(line => ({ page: line.page, number: line.line ?? null, text: line.text, saw: line.saw, by: 'a checker' }))
      if ((rows.length || seen.length) && rows.length <= l.part(name).lines.length / 3) return { ...one, anew: false, why: 'it goes on from what was tried', from: was, rows, found: seen, given: [...rows.filter(row => row.is).map(row => ({ page: row.page, line: row.is })), ...seen.map(row => ({ page: row.page, line: row.text }))], lines: rows.length + seen.length, goesOn: null }
    }
    // The pages are as they would be, so what would change is worked out from the proposal.
    const lines = wants.rawOf(S.proposal).lines.filter(line => line.out == null && line.was !== line.text && !line.same && wants.partOf(l, line.page) === (l.cut ? name : l.free[0].name)), rows = [...one.rows, ...lines.map(line => ({ page: line.page, number: line.line ?? null, was: line.was ?? null, is: line.text }))]
    const own = l.inUse(name), chose = way => S.news[way] === true || S.news[way]?.includes?.(name)
    // As many lines as the part will have with the proposal in the pages.
    const all = l.part(name).lines.length + lines.filter(line => line.was == null).length - lines.filter(line => line.text === null).length
    const kept = one.anew && /made\.|made\b.*isn't here|pack|old words|never built/.test(one.why) && !/nothing on its pages/.test(one.why)
    const change = own && !chose('new') && (chose('change') || (!kept && rows.length <= all / 3))
    const why = chose('new') || chose('change') ? 'you chose that' : !own ? 'it was never built' : kept ? one.why : change ? `only ${rows.length} of its ${all} lines ${rows.length === 1 ? 'is' : 'are'} new, changed, gone or to mend` : `${rows.length} lines are new, changed, gone or to mend, and that is more than a third of its ${all}`
    return { ...one, why, anew: !change, from: change ? own.number : null, rows, given: change ? rows.filter(row => row.is).map(row => ({ page: row.page, line: row.is })) : null, lines: change ? rows.length : all, goesOn: null }
  }
  /** What a builder gets who mends: what this round has built, and every line that isn't true in it. */
  function mendPlan(l, S, name, lines) {
    const rows = S.toMend[name].map(row => ({ page: row.page, number: row.number, was: null, is: row.text, wrong: true, saw: row.saw, ...(row.part === '*' ? { whole: true } : {}), ...(row.pack ? { pack: true } : {}) })), own = S.place[name] ?? l.inUse(name)?.number, worst = one => { const line = l.part(one.whole ? '*' : name)?.lines.find(line => key(line) === key({ page: one.page, text: one.text ?? one.is })); return (line?.matters ? 0 : 2) + (line?.firm ? 0 : 1) }
    const seen = [...lines.filter(line => S.answers[`${name}\n${key(line)}`]?.answer === false && !l.part(name)?.lines.find(one => key(one) === key(line))?.accepted).map(line => ({ page: line.page, number: line.number, text: line.text, saw: S.answers[`${name}\n${key(line)}`].saw, by: 'a checker', matters: line.matters, firm: line.firm })), ...rows.filter(row => row.whole).map(row => ({ page: row.page, number: row.number, text: row.is, saw: row.saw, by: 'a checker', whole: true })), ...rows.filter(row => row.pack).map(row => ({ page: row.page, text: row.is, saw: row.saw, by: 'a checker', pack: true }))].sort((a, b) => worst(a) - worst(b))
    const count = rows.filter(row => !row.whole && !row.pack).length, change = count <= lines.length / 3
    return { part: name, anew: !change, why: change ? `only ${many(count, 'line')} of ${lines.length} ${count === 1 ? 'is' : 'are'} to mend` : `${many(count, 'line')} of ${lines.length} are to mend, and that is more than a third`, from: change ? own : null, rows: [], found: seen, given: change ? rows.map(row => ({ page: row.page, line: row.is })) : null, lines: change ? rows.length : lines.length, all: lines.length, goesOn: null }
  }
  const missing = line => !('answer' in line) || line.stale || line.conflicting
  /** What is tried after the first build: the part, what it can touch, and the whole. */
  function firstList(l, S, care, linesOf) {
    const out = [], builds = Object.values(S.place), anew = Object.entries(S.fresh ?? {}).filter(([, one]) => one.anew).map(([name]) => name)
    const cares = (lines, all) => { const own = care === 'little' ? all.filter(line => line.matters) : []; return care === 'little' && own.length ? lines.filter(line => line.matters) : lines }
    for (const [name, one] of Object.entries(S.fresh ?? {})) {
      const lines = linesOf(name), given = one.given?.map(row => `${row.page}\n${row.line}`), again = S.again.map(row => `${row.page}\n${row.text}`)
      const mine = lines.filter(line => !S.answers[`${name}\n${key(line)}`] && (one.anew || given?.includes(key(line)) || missing(line) || again.includes(key(line)) || (care === 'great' && line.matters)))
      // After a mend every line that the builder was given is tried, however little care the project needs.
      const due = one.mend?.length ? mine : cares(mine, lines); if (due.length) out.push({ part: name, eyes: 'lines', lines: due, builds })
    }
    if (S.proposal != null && S.beside) return out
    for (const part of l.parts) {
      if (S.place[part.name] != null) continue
      const near = part.name === '*' || (part.uses ?? []).some(one => anew.includes(one?.name ?? one)) || anew.some(name => (l.part(name).uses ?? []).some(one => (one?.name ?? one) === part.name))
      const again = S.again.map(row => `${row.page}\n${row.text}`), mended = new Set(Object.values(S.fresh ?? {}).flatMap(one => one.mend ?? []).filter(row => row.part === part.name).map(key))
      const open = part.lines.filter(line => !S.answers[`${part.name}\n${key(line)}`] && !line.accepted && (mended.has(key(line)) || (near && anew.length && ('answer' in line || part.name === '*')) || (part.name === '*' && missing(line)) || again.includes(key(line)))), cared = cares(open, part.lines), lines = open.filter(line => cared.includes(line) || mended.has(key(line)))
      if (part.name !== '*' && !l.inUse(part.name)) continue
      if (lines.length) out.push({ part: part.name, eyes: 'lines', lines, builds })
    }
    return out
  }
  /** After a mend: every line that the builder was given, and with great care those that matter most. */
  function againList(l, S, care, linesOf) {
    const out = [], builds = Object.values(S.place), whole = new Map()
    for (const [name, rows] of Object.entries(S.toMend)) {
      const lines = linesOf(name), given = new Set(rows.filter(row => row.part !== '*').map(key)), anew = S.fresh?.[name]?.anew
      if (S.failed[name] || !S.done[`built:${S.turn}:${name}`]) continue
      for (const row of rows) S.mended[`${row.part}\n${key(row)}`] ??= row.saw
      for (const line of lines) if (S.answers[`${name}\n${key(line)}`]?.answer === false) given.add(key(line))
      const mine = anew ? lines : lines.filter(line => given.has(key(line)) || (care === 'great' && line.matters)); if (mine.length) out.push({ part: name, eyes: 'lines', lines: mine, builds })
      for (const row of rows.filter(row => row.part === '*')) whole.set(key(row), row)
    }
    if (whole.size) out.push({ part: '*', eyes: 'lines', lines: l.part('*').lines.filter(line => whole.has(key(line))), builds })
    return out
  }
  /** Those who look in another way: for what was missed, and with a wish. */
  async function otherEyes(one, l, S, { bag, limits, minutesLeft, minutesOf, care, linesOf, byProposal, builds }) {
    const eyes = S.eyes ?? null, list = [], fresh = Object.entries(S.fresh ?? {})
    if (eyes ? eyes.includes('missed') : care !== 'little') for (const name of [...fresh.map(([name]) => name), ...(l.cut && !byProposal ? ['*'] : [])]) {
      const all = linesOf(name), lines = all.filter(line => (line.matters || S.everything) && S.answers[`${name}\n${key(line)}`]?.answer === true && S.answers[`${name}\n${key(line)}`].turn === S.turn)
      if (lines.length) list.push({ part: name, eyes: 'missed', lines, builds: builds(), known: all.filter(line => [false, null].includes(S.answers[`${name}\n${key(line)}`]?.answer)).map(line => ({ text: line.text, saw: S.answers[`${name}\n${key(line)}`].saw || 'nobody could tell', accepted: line.accepted })) })
    }
    if ((eyes ? eyes.includes('wish') : true) && fresh.some(([, one]) => one.anew || (one.given?.length ?? 0) > 10)) list.push({ part: l.cut ? '*' : l.free[0].name, eyes: 'wish', lines: [], builds: builds() })
    if (!list.length) return
    bag.set('sort', Math.min(Math.max(0.4, leastOf(l.jobs, { kind: 'sort' })), Math.max(0, bag.left())))
    const go = await trying(l, list, { bag, limit: name => limits[name] ?? S.dollars, minutes: () => Math.max(0.01, Math.min(minutesOf, minutesLeft())), round: S.round, worker: S.checker, proposal: byProposal, state: S, id: 'eyes:' })
    one.first(go.numbers); const got = await go.over; bag.done('sort', 0); if (got.gone) { one.leaving = true; return }
    for (const row of got.list) { learn(S, row); if (!S.checks.some(other => other.number === row.number)) S.checks.push(slim(row)) }
    return { list: got.list, leftOut: go.leftOut }
  }
  /** What this round has mended and finds wrong once more, and what else the sorter wanted mended a second time. */
  async function askAgain(l, S, more = []) {
    S.asked ??= []
    const rows = [...more]
    for (const id of Object.keys(S.mended)) if (S.answers[id]?.answer === false && S.answers[id].turn === S.turn && !rows.some(row => `${row.part}\n${key(row)}` === id)) { const [part, page, text] = id.split('\n'); rows.push({ part, page, text }) }
    const due = rows.map(row => ({ ...row, id: `${row.part}\n${key(row)}` })).filter(row => !S.asked.includes(row.id))
    S.asked.push(...due.map(row => row.id))
    await askTwice(l, due.map(row => ({ ...row, before: S.mended[row.id], after: S.answers[row.id]?.saw })), S.beside ? { proposal: S.proposal } : {})
  }
  /** What came out wrong again after it was mended is the owner's. `rows` are { part, page, text, in, before, after }. */
  async function askTwice(l, rows, more = {}) {
    const decide = rows.map(row => {
      const parts = row.part === '*' ? (row.in?.length ? row.in : l.free.map(part => part.name)) : [row.part]
      return { kind: 'not_true', sort: 'wrong', about: [{ page: row.page, line: row.text }], text: `This still isn't so after it was mended: "${short(row.text, 200)}"`, seen: `Before: ${flat(row.before) || 'no word about what'} Afterwards: ${flat(row.after) || 'no word about what'}`, anew: parts, answers: [{ letter: 'a', text: `Make ${listed(parts.map(l.call))} anew`, does: 'build' }, { letter: 'b', text: 'Accept it as it is', does: 'accept' }, { letter: 'c', text: 'Change the line', does: 'nothing' }], recommended: 'a', reason: 'Somebody who changed it didn\'t manage it, and one who begins from nothing isn\'t held by what is there.', continues: 'Everything else goes on. This line stays not true.', ...more }
    })
    // Takes the place of what the app or a sorter put there about the same line.
    if (decide.length) await k.sorted(null, { decide })
  }
  /** The same, where a part was mended and tried outside of a round. */
  async function againOutside(l, checks) {
    const open = looks.known('decide.json', []).filter(one => ['open', 'later'].includes(one.state) && one.anew), rows = []
    for (const check of checks) {
      const build = check.part !== '*' && l.inUse(check.part); if (!build) continue
      for (const row of check.answers ?? []) {
        if (row.answer !== false || open.some(one => one.about?.some(at => at.page === row.page && at.line === row.text))) continue
        const given = build.from == null || (build.changed ?? []).some(one => one.page === row.page && one.line === row.text)
        const then = given && looks.answers(check.part).findLast(one => one.page === row.page && one.line === row.text && one.answer === false && one.build !== build.number && (build.from != null || one.mend) && Date.parse(one.when) <= Date.parse(build.ended ?? build.started))
        if (then) rows.push({ part: check.part, page: row.page, text: row.text, before: then.saw, after: row.saw })
      }
    }
    await askTwice(l, rows)
  }

  // ---- when it is over

  const sameFiles = (a, b) => { const one = looks.file('builds', String(a), 'made'), two = looks.file('builds', String(b), 'made'); if (!isFolder(one) || !isFolder(two)) return false; const names = filesIn(one).filter(name => name !== 'NOTES.md'), other = filesIn(two).filter(name => name !== 'NOTES.md'); return names.length === other.length && names.every((name, i) => name === other[i] && fs.readFileSync(path.join(one, name)).equals(fs.readFileSync(path.join(two, name)))) }
  /** Whether the new whole is worse than the old one: { why } or null, and what it is better in. */
  function compare(l, S) {
    const lost = [], gained = [], bad = []
    const untouched = Object.entries(S.place).every(([name, n]) => { const old = l.inUse(name); return old && sameFiles(old.number, n) })
    for (const [id, now_] of Object.entries(S.answers)) {
      if (now_.wrong) continue
      const old = S.before[id], [part, page, text] = id.split('\n'), line = l.part(part)?.lines.find(one => key(one) === `${page}\n${text}`)
      // One that turned only because somebody looked harder doesn't count.
      if (old?.answer === true && now_.answer !== true && !untouched) { if (now_.answer === false) { lost.push(text); if (line?.matters || line?.firm) bad.push(text) } }
      if (old && old.answer === false && now_.answer === true) gained.push(text)
    }
    const before = Object.keys(S.place).map(name => l.inUse(name)?.tests).filter(Boolean).at(-1), tests = S.tests, fails = tests && !tests.passed ? before ? (tests.not_ok ?? []).filter(row => !(before.not_ok ?? []).includes(row)) : tests.not_ok ?? [] : [], testsWorse = tests && !tests.passed && (before ? before.passed || fails.length > 0 : false)
    const why = bad.length ? `${many(bad.length, 'line')} that matter${bad.length === 1 ? 's' : ''} most or ${bad.length === 1 ? 'is' : 'are'} firm ${bad.length === 1 ? 'was' : 'were'} true before and ${bad.length === 1 ? 'isn\'t' : 'aren\'t'} now: "${short(bad[0], 140)}"` : testsWorse ? `one of the project's own tests fails that didn't before${fails[0] ? `: ${short(fails[0], 140)}` : ''}` : lost.length > gained.length ? `${many(lost.length, 'line')} went from true to not true, and only ${gained.length} the other way round` : null
    return { why, gained: gained.length, lost: lost.length }
  }
  async function settle(one, l, linesOf) {
    const { S } = one, builds = Object.values(S.place), { why, gained, lost } = compare(l, S)
    let untried = 0; for (const name of Object.keys(S.place)) untried += linesOf(name).filter(line => !S.answers[`${name}\n${key(line)}`] && (S.fresh?.[name]?.anew || !('answer' in line) || line.unmade)).length
    const failed = Object.entries(S.failed), rest = [...Object.values(S.cannot ?? {}), gained || lost ? `${gained ? `Better in ${many(gained, 'line')}` : 'Better in no line'}${lost ? `, and worse in ${lost}` : ''}${untried ? `, and ${untried} weren't tried${S.untried ? ' because the money was used up' : ''}.` : '.'}` : untried ? `${many(untried, 'line')} ${untried === 1 ? 'wasn\'t' : 'weren\'t'} tried${S.untried ? ' because the money was used up' : ''}.` : null, S.left.length ? waitSays(listed([...new Set(S.left.map(one => l.call(one.name)))]), cents(Math.max(...S.left.map(one => one.enough)))) : null, ...failed.map(([name, why]) => `${l.call(name)} stays as it was: ${why}`), S.broke ? `Trying it went wrong: ${S.broke}` : null, S.readFailed ? `Nobody could read the pages first: ${S.readFailed}` : null, S.note].filter(Boolean).join(' ') || null
    if (one.stopped) return stopped(one)
    // A checker that answered no line has failed, and then the round isn't done as long as nobody else has answered.
    const silent = Object.entries(S.unanswered ?? {}).some(([id, turn]) => !S.answers[id] || S.answers[id].turn < turn)
    if (S.beside) { S.result = { builds, why, rest }; mem.save(); await k.proposal(S.proposal, { state: 'beside', round: S.round, builds, why: rest }); await finish(one, silent ? 'failed' : 'done', rest); if (silent) mem.set('rounds', String(S.round), null); mem.set('trials', `proposal ${S.proposal}`, { builds, place: S.place, round: S.round }); await wants.tell(); return ctx.trialReady(S.proposal, builds).catch(() => {}) }
    if (why) {
      const { numbers } = await k.sorted(null, { beside: true, decide: [{ kind: 'round', sort: 'question', round: S.round, about: [], text: `What was just made is worse than what is in use: ${why}. ${rest ?? ''}`.trim(), seen: null, answers: [{ letter: 'a', text: 'Keep what is in use', does: 'nothing' }, { letter: 'b', text: 'Put the new one in use all the same', does: 'use' }], recommended: 'a', reason: 'Nothing is lost by it: the new one is kept, and can be put in use at any time.', continues: 'What was in use stays in use.' }] })
      S.asks = numbers; S.worse = why
      return finish(one, 'asking', `The new one isn't in use, because it is worse: ${why}. ${rest ?? ''}`.trim())
    }
    const held = await take(S, builds); if (held) return finish(one, 'asking', held)
    await finish(one, silent ? 'failed' : S.left.length || (S.untried && untried) ? 'cut_off' : 'done', rest)
    // What is left to try is tried again from the job that failed, and not by going on with the round.
    if (S.state === 'failed') mem.set('rounds', String(S.round), null)
    if (S.state === 'cut_off') { mem.set('rounds', String(S.round), null); await k.round({ round: S.round, state: 'done', ended: now() }) }
  }
  /** Puts what was made in use, all of it together. */
  async function take(S, builds) {
    const files = made.foreign, l = await looks.look(), others = Object.keys(S.place).flatMap(name => files(l, name))
    if (others.length && !S.agreed.includes('replace')) { const { numbers } = await k.sorted(null, { beside: true, decide: [{ kind: 'round', sort: 'question', round: S.round, about: [], text: `What was made is ready, but there ${others.length === 1 ? 'is a file' : 'are files'} in its place that Canon didn't put there: ${listed(others.slice(0, 5))}.`, answers: [{ letter: 'a', text: 'Leave them, and keep the new one aside', does: 'nothing' }, { letter: 'b', text: 'Replace them', does: 'use' }], recommended: 'a', reason: 'Somebody has changed them by hand, and that would be gone.', continues: 'What is there stays.' }] }); S.asks = numbers; S.worse = 'files'; return 'What was made is ready, but there are files in its place that Canon didn\'t put there. It waits for your answer.' }
    await k.use(builds, { agreed: ['replace'] })
    for (const number of builds) works.became(number, { used: true, why: null })
    if (S.proposal != null) await k.proposal(S.proposal, { state: 'made', round: S.round })
    await ctx.after()
  }

  // ---- from outside

  /** Goes on with one that was cut off or that waits. */
  async function goOn(number) {
    if (going) throw new Refusal('busy', `Round ${going.S.round} is going on, and only one works on a project at a time.`, 'Wait until it is over.')
    const S = mem.get('rounds', String(number)), [last] = (await k.ask('rounds')).filter(one => one.round === Number(number))
    if (!S || !last) throw new Refusal('not_found', `Nothing is known any more about how round ${number} would go on.`, 'Have it made anew. What is finished is kept.')
    if (!['cut_off', 'waiting', 'stopped', 'failed'].includes(last.state)) throw new Refusal('bad_input', last.state === 'asking' ? 'It waits for your answers.' : `Round ${number} is ${last.state === 'running' ? 'going on already' : 'over'}.`, 'Look at what is with `canon status`.')
    if (S.stage === 'done') S.stage = 'build'
    S.failed = {}; S.left = []; S.broke = null; delete S.stopped
    // A piece that broke off is done again, and one that is somewhere else is waited for.
    for (const id of Object.keys(S.begun)) { const job = mem.get('jobs', S.begun[id]); if (!S.done[id] && (!job?.saved || job.over)) delete S.begun[id] }
    if (S.used > S.minutes - 5) S.minutes = S.used + 30
    // After an answer it goes on with the pages as they are by then.
    if (last.state === 'waiting') await freeze(S)
    if (going) throw new Refusal('busy', `Round ${going.S.round} is going on, and only one works on a project at a time.`, 'Wait until it is over.')
    return launch(S)
  }
  /** The last answer to what a round waits for lets it go on. */
  async function answered() {
    const open = new Set(looks.known('decide.json', []).filter(one => ['open', 'later'].includes(one.state)).map(one => one.number))
    for (const one of await k.ask('rounds')) if (one.state === 'asking') { const S = mem.get('rounds', String(one.round)); if (!S?.asks || S.asks.some(n => open.has(n))) continue; if (S.worse || S.stage === 'end') { await k.round({ round: one.round, state: 'done', ended: now() }); mem.set('rounds', String(one.round), null) } else await k.round({ round: one.round, state: 'waiting', why: `Everything is answered, and it can go on with the ${money(cents(S.dollars - S.spent))} that are left.` }) }
  }
  /** Whether all of its jobs go to the spool: what it has sent goes on at Harbour, and it goes on with it by itself. */
  const away = S => Boolean(S && process.env.CANON_HARBOUR_SPOOL && S.worker?.kind === 'harbour' && S.checker?.kind === 'harbour')
  return {
    away, trying, hold, told, untestable, without: rest_, minus: without, leftovers, sorting, findings, begin, goOn, answered, levels, firstPlan, againOutside, over: round => going?.S.round === round ? going.over : null,
    going: () => going, wait: f => queue.push(f), queued: () => queue.length, starting: () => starting > 0, next,
    async stop(numbers) {
      // Stopping the tests alone leaves the round going: what was tried by then counts.
      if (!going || (numbers && (!numbers.some(n => going.numbers.has(Number(n))) || numbers.every(n => ctx.tests.has(Number(n)))))) return []
      // One job alone is stopped, and the round goes on with the others. With nothing else at work, it is the round that is stopped.
      if (numbers) { const l = await looks.look(), own = numbers.map(Number); if (l.jobs.some(job => going.numbers.has(job.number) && !own.includes(job.number) && ['running', 'waiting'].includes(job.state))) return [] }
      const one = going; one.stopped = true; one.S.stopped = true; mem.save(); queue.length = numbers ? queue.length : 0; return [...one.numbers] },
    leave() { if (going) going.leaving = true },
    /** After a start: a round that was going on says so. One whose work goes on somewhere else goes on by itself. */
    async sweep(back) {
      for (const one of await k.ask('rounds')) if (one.state === 'running') {
        const S = mem.get('rounds', String(one.round)); if (!S) continue; S.state = 'cut_off'; mem.save()
        const mine = back.filter(({ job }) => job.round === one.round)
        await k.round({ round: one.round, ...(S.stopped ? { state: 'stopped', why: 'It was stopped.' } : { state: 'cut_off', why: 'The app was ended while it was going on. What is finished is kept, and it can go on from there.' }) })
        if (!S.stopped && (mine.length || away(S)) && !going) { await goOn(one.round); for (const row of mine) row.taken = true } else if (S?.proposal != null && !S.beside) await k.proposal(S.proposal, { state: 'making', round: one.round }).catch(() => {})
      }
      return back.filter(one => !one.taken)
    },
    words, short,
  }
}
