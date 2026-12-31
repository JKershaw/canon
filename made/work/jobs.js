// One piece of work from its beginning to its record: the folder, the message, the worker, and what came back
// (canon/app/work/workers.md). Rounds and all else are put together from these.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import * as say from './messages.js'
import * as harbour from './kinds/harbour.js'
import { KINDS, mayStart } from './workers.js'
import { endAll } from './proc.js'
import { costsApart, usedBy } from './money.js'
import { picture } from './image.js'
import { Refusal, cents, filesIn, hash, isFile, isFolder, isObject, many, money, now, readJson, readText, remove, rowsOf, short, sleep, stop as stop_, words } from './util.js'

const OVER = ['done', 'failed', 'stopped', 'cut_off']
/** The object that somebody was asked for: from the file that the message names, or from the answer. */
export function resultOf(folder, answer) {
  for (const name of ['tries/result.json', 'result.json']) { const one = readJson(path.join(folder, name)); if (isObject(one)) return one }
  const text = String(answer ?? ''), tries = [...text.matchAll(/```(?:json)?\s*\n([\s\S]*?)```/g)].map(hit => hit[1])
  const from = text.indexOf('{'), to = text.lastIndexOf('}'); if (from >= 0 && to > from) tries.push(text.slice(from, to + 1))
  for (const one of tries) try { const value = JSON.parse(one); if (isObject(value)) return value } catch {}
  return null
}

export function works(ctx) {
  const { k, place, mem, looks, made, times } = ctx, live = new Map(), queue = []
  let busy = 0
  const slot = async one => { const { at_once = 3 } = looks.config().limits ?? {}; if (busy < Math.max(1, Math.floor(at_once)) && !queue.length) { busy++; one.holds = true; return true } return new Promise(done => queue.push({ one, done })) }
  const free = () => { busy--; const most = Math.max(1, Math.floor(looks.config().limits?.at_once ?? 3)); while (queue.length && busy < most) { busy++; const next = queue.shift(); next.one.holds = true; next.done(true) } }
  /** The other parts that somebody is building at this moment. */
  const alongside = spec => [...new Set([...live.values()].filter(other => other.holds && other.spec.kind === 'build' && other.spec.part !== spec.part).map(other => other.spec.part))]
  /**
   * The time in which jobs only waited for their turn at Harbour, and none was at work. It counts against nobody's
   * minutes: not against a job's, and not against those of the round or the offer that it belongs to.
   */
  let aside = 0, since = null
  const mark = () => { const all = [...live.values()], is = all.some(one => one.turn) && !all.some(one => one.holds && !one.turn); if (is && since === null) since = Date.now(); else if (!is && since !== null) { aside += Date.now() - since; since = null } }
  const waited = () => aside + (since === null ? 0 : Date.now() - since)
  /** Runs from now. `ms` is what counts as used by now, and what is done in `apart` doesn't count either. */
  function clock() {
    const from = Date.now(), was = waited(); let apart = 0
    return { ms: () => Date.now() - from - (waited() - was) - apart, apart: async promise => { const at = Date.now(), had = waited(); const got = await promise; apart += Date.now() - at - (waited() - had); return got } }
  }
  /** Jobs of this app that were stopped before anybody came to do them. */
  const cancelled = new Set()

  /**
   * Has a worker do a job that `k.begin` has given a number. `spec` is { number, kind, worker, dollars, minutes, builds,
   * proposal, message({ folder, dollars, minutes }), before(folder), lines, saved, folder }. Gives { ok, answer, cost, over,
   * why, next, folder, again({ message }) }, and leaves the record to `ends`.
   */
  async function hand(spec) {
    const { number, worker } = spec, kind = KINDS[worker.kind], one = { spec, stopped: false, handle: null, folder: spec.folder ?? null, files: null, seen: Date.now() }
    let stopping; one.halt = new Promise(done => { stopping = done })
    one.stop = async () => { one.stopped = true; stopping(); await one.handle?.stop() }
    live.set(number, one)
    if (cancelled.delete(number)) { one.stopped = true; one.slotless = true; return { ok: false, answer: '', cost: 0, over: 'stop', why: 'It was stopped before it began.', folder: null, never: true } }
    // From a worker's folder nothing is started, on whichever way it was asked for.
    if (!spec.saved) try { mayStart(place, worker, { worker: worker.command, from_worker: spec.asker }) } catch (error) { one.slotless = true; return { ok: false, answer: '', cost: 0, over: null, why: error.message, folder: null, never: true } }
    if (!spec.saved) { await Promise.race([slot(one), one.halt]) ; if (one.stopped) { const i = queue.findIndex(other => other.one === one); if (i >= 0) queue.splice(i, 1); else free(); one.slotless = true; return { ok: false, answer: '', cost: 0, over: 'stop', why: 'It was stopped before it began.', folder: null, never: true } } } else { busy++; one.holds = true }
    // What those before it have used beyond their share is known only now.
    if (spec.allot && !spec.saved) { const got = spec.allot(); if (got === null) { free(); one.slotless = true; return { ok: false, answer: '', cost: 0, over: null, short: true, why: 'It wasn\'t started, because those before it have used up more than their share, and what is left isn\'t enough to begin with.', folder: null, never: true } } spec.dollars = got }
    const time = clock(), waitedAll = { ms: 0 }, atHarbour = worker.kind === 'harbour'
    one.turn = atHarbour; mark()
    const session = spec.kind === 'build' ? crypto.randomUUID() : null
    if (!one.folder) {
      await k.job(number, { state: atHarbour ? 'waiting' : 'running', started: atHarbour ? null : now(), dollars: spec.dollars, minutes: cents(spec.minutes), why: null })
      one.folder = await k.folder(number, { builds: spec.builds ?? [], ...(spec.proposal != null ? { proposal: spec.proposal } : {}) })
      await spec.before?.(one.folder)
      if (spec.then) await asThen(number, one.folder, spec)
    }
    mem.set('jobs', number, { folder: one.folder, kind: worker.kind, round: spec.round ?? null })
    // What a builder is given is noted before they begin, so that it counts also if they take a line out.
    if (spec.kind === 'build') { spec.lines ??= mem.get('given', number)?.lines ?? await givenLines(number, one.folder); mem.set('given', number, { lines: spec.lines }) }
    let cost = 0, unknown = false
    const attempt = async (message, again) => {
      for (;;) {
        // Stopped while its folder was being made: nobody is started, and nothing is sent.
        if (one.stopped && !spec.saved && !again) return { ok: false, answer: '', cost: 0, over: 'stop', why: 'It was stopped before it began.', never: true }
        const dollars = Math.max(0.01, cents(spec.dollars - cost)), minutes = Math.max(0.05, spec.minutes - (time.ms() - waitedAll.ms) / 60000), text = message({ folder: one.folder, dollars, minutes: again ? minutes : spec.minutes, ...(spec.kind === 'build' ? { beside: alongside(spec) } : {}) })
        if (!again && !spec.saved) await k.wrote(number, { message: text })
        const task = { kind: spec.kind, place, folder: one.folder, message: text, dollars, minutes, command: worker.command, model: worker.model, effort: worker.effort, session, again, harbour: spec.record }
        one.handle = kind.start(task, {
          saved: spec.saved ?? null, noted: pids => mem.set('jobs', number, { pids }), heard: () => { one.seen = Date.now() }, beat: times.beat, turn: times.turn,
          save: async saved => { mem.set('jobs', number, { saved }); await k.job(number, { harbour: { job: saved.job, dispatch_id: null, refused: [], stop: null, stop_at: null } }) },
          linked: async (state, begun) => {
            spec.record = state; one.turn = !begun; mark()
            const turn = `Harbour hasn't given it its turn yet. The time for it, ${say.span(spec.minutes)}, begins when Harbour has begun with it.`
            await k.job(number, { harbour: state, started: begun, ...(begun ? { state: 'running', why: null } : { state: 'waiting', why: state.dispatch_id ? turn : `It isn't linked to a job at Harbour yet. \`canon relay\` carries it there. ${turn}` }) }); ctx.tell(['jobs', 'job', 'status'])
          },
        })
        if (one.stopped) one.handle.stop()
        const end = await one.handle.done
        if (!end) return null
        if (end.cost === null) unknown = true; else cost += end.cost
        if (one.stopped) return { ...end, ok: false, over: 'stop', why: 'It was stopped.' }
        if (end.ok || !end.passes) return end
        // A reason that passes: it waits and tries again, for six hours in all.
        if (waitedAll.ms >= times.patience) return { ...end, why: `${stop_(end.why)} It was tried again for ${say.span(Math.round(times.patience / 60000))}, and it didn't pass.` }
        const pause = Math.min(times.retry * 2 ** Math.min(5, one.tries = (one.tries ?? 0) + 1), times.patience - waitedAll.ms, times.retry * 30), next = new Date(Date.now() + pause)
        await k.job(number, { state: 'waiting', why: `${stop_(short(end.why, 300))} That usually passes. It is tried again at ${String(next.getHours()).padStart(2, '0')}:${String(next.getMinutes()).padStart(2, '0')}.` })
        const from = Date.now(); await Promise.race([sleep(pause), one.halt]); waitedAll.ms += Date.now() - from
        if (one.stopped) return { ...end, ok: false, over: 'stop', why: 'It was stopped.' }
        await k.job(number, { state: 'running', why: null })
      }
    }
    const full = end => end && { ...end, folder: one.folder, cost: unknown ? null : cents(cost), left: { dollars: unknown ? 0 : cents(spec.dollars - cost), minutes: spec.minutes - (time.ms() - waitedAll.ms) / 60000 } }
    const first = full(await attempt(spec.message, false))
    if (first) first.again = async message => full(await attempt(message, true))
    return first
  }
  /** The lines that a builder has to say something about. In a part that was only changed, those are the new, changed and to mend. */
  async function givenLines(number, folder) {
    const job = (await k.ask('job', { number })).job, rows = readJson(path.join(folder, 'lines.json'), [])
    return (job?.from != null && job.changed ? rows.filter(row => job.changed.some(one => one.page === row.page && one.line === row.line)) : rows).map(({ number, page, line }) => ({ number, page, line }))
  }
  /** A round works with the pages as they were when it began: the worker's folder and the job's record get those. */
  async function asThen(number, folder, spec) {
    const then = spec.then, canon = path.join(folder, 'canon')
    if (isFolder(canon)) {
      for (const name of filesIn(canon)) if (name.endsWith('.md') && !name.startsWith('packs/') && !(name in then.pages)) remove(path.join(canon, name))
      for (const [id, text] of Object.entries(then.pages)) { fs.mkdirSync(path.dirname(path.join(canon, id)), { recursive: true }); fs.writeFileSync(path.join(canon, id), text) }
    }
    if (spec.kind === 'build' && then.lines[spec.part]) {
      const at = path.join(folder, 'lines.json'), there = readJson(at, []), same = (a, b) => a.page === b.page && a.line === b.line
      const own = then.lines[spec.part].map(line => ({ number: line.number, page: line.page, line: line.text, seen: null, open: null }))
      // What goes on from a build keeps what was said there, and the lines of the whole come along.
      const whole = there.filter(one => !own.some(other => same(one, other)) && (then.lines['*'] ?? []).some(line => line.page === one.page && line.text === one.line))
      fs.writeFileSync(at, JSON.stringify([...own.map(one => { const was = there.find(other => same(one, other)); return was ? { ...one, seen: was.seen, open: was.open } : one }), ...whole], null, 1) + '\n')
    }
    if (spec.kind !== 'build' && spec.kind !== 'check') return
    const job = (await k.ask('job', { number })).job, from = { ...job?.made_from }
    let other = false
    for (const id of Object.keys(from)) if (then.pages[id] !== undefined && from[id] !== hash(then.pages[id])) { from[id] = hash(then.pages[id]); other = true }
    if (other) await k.job(number, { made_from: from })
  }
  /** Writes down how a job ended. */
  async function ends(number, end, state, why = null, more = {}) {
    if (ctx.leaving && state === 'stopped') { state = 'cut_off'; why = String(why).replace('It was stopped', 'The app was ended while it was going on') }
    if (typeof end.answer === 'string' && end.answer) await k.wrote(number, { answer: end.answer }).catch(() => {})
    const apart = costsApart(end.claimed, end.cost)
    if (apart) why = [why, apart].filter(Boolean).join(' ')
    await k.job(number, { state, why, ended: now(), cost: end.never ? null : end.cost, ...(typeof end.claimed === 'number' ? { cost_said: end.claimed } : {}), ...(end.model ? { model: end.model } : {}), ...(end.started ? { started: end.started } : {}), ...more })
    const one = live.get(number), saved = mem.get('jobs', number)?.saved
    if (saved) harbour.outcome(path.join(saved.spool, saved.job), { job: saved.job, dispatch_id: one?.spec.record?.dispatch_id ?? null, at: now(), canon_job: number, state, in_use: false, why, tests: null, stop: one?.spec.record?.stop ?? null, stop_at: one?.spec.record?.stop_at ?? null })
    one?.spec.book?.(usedBy({ cost: end.never ? 0 : end.cost, worker: 1, dollars: one.spec.dollars }))
    if (one && !one.slotless) free()
    live.delete(number); mark()
    mem.set('mine', number, null)
    mem.set('given', number, null)
    cancelled.delete(number)
    if (saved) mem.set('jobs', number, { over: true, since: now(), folder: null, pids: null }); else mem.set('jobs', number, null)
    ctx.tell(['jobs', 'job', 'status', 'costs']); ctx.idle()
  }
  /** Tells a job at Harbour what became of it in the end. */
  function became(number, more) { const saved = mem.get('jobs', number)?.saved; if (!saved) return; const at = path.join(saved.spool, saved.job); const { used, ...rest } = more; harbour.outcome(at, { ...readJson(path.join(at, 'outcome.json'), {}), ...rest, ...(used === undefined ? {} : { in_use: used }), ...(rest.stop_at ? { stop: 'confirmed' } : {}) }) }
  /** Why something went wrong, in the words for a person. */
  function whyOf(end, spec) {
    if (end.over === 'time') { const time = say.span(spec.minutes); return `The ${time} for it ${/^1 \w+$/.test(time) ? 'was' : 'were'} used up.` }
    if (end.over === 'money') return `The ${money(spec.dollars)} for it were used up.`
    return [end.why && stop_(end.why), end.next].filter(Boolean).join(' ') || 'It didn\'t say why.'
  }
  const tidy = folder => { if (folder) remove(folder) }

  // ---- building

  /** What still stands in the way of putting a build in use: { lines, happened } or null. */
  async function lacks(number, spec, folder) {
    // Every line that went out has to be there still, with something beside it.
    const back = readJson(path.join(folder, 'lines.json'), []), lines = (spec.lines ?? []).filter(line => { const one = Array.isArray(back) && back.find(one => one?.number === line.number && one.page === line.page && one.line === line.line); return !one || (!words(one.seen) && !words(one.open)) })
    await k.keep(number, folder)
    const l = await looks.look(), whole = await k.whole([number, ...(spec.builds ?? []).filter(n => n !== number)], spec.proposal != null ? { proposal: spec.proposal } : undefined)
    try { const happened = await made.starts(whole, l.sub(spec.part)); return lines.length || happened ? { lines, happened } : null } finally { remove(whole) }
  }
  const empty = folder => !filesIn(path.join(folder, 'made')).some(name => !/^(NOTES\.md|decided\.jsonl|ideas\.jsonl)$/.test(name))
  /** Gives { number, state, fine, why, cost, used }. `fine` is true if it can be put in use. */
  async function build(spec) {
    let end = await hand(spec), lack = null, state, why = null, turns = 0
    if (!end) return { left: true }
    const { number } = spec, folder = end.folder
    if (folder && !empty(folder) && end.ok) {
      lack = await lacks(number, spec, folder)
      while (lack && turns < 2 && !end.sent && end.left.minutes > 0.05 && end.left.dollars > 0.01 && !live.get(number)?.stopped) {
        turns++
        const now_ = lack, more = await end.again(({ dollars, minutes }) => say.unfinished({ ...now_, dollars, minutes }))
        if (!more) return { left: true }
        end = { ...more, again: end.again, answer: [end.answer, more.answer].filter(Boolean).join('\n\n') }
        lack = await lacks(number, spec, folder)
        if (!end.ok) break
      }
    }
    const stopped = live.get(number)?.stopped || end.over === 'stop', has = folder && !end.unsent && !empty(folder)
    if (has) await k.keep(number, folder).catch(() => {})
    let tests = null
    if (stopped) { state = 'stopped'; why = has ? 'It was stopped. What it had made so far is kept, and the next build goes on from there.' : 'It was stopped.' }
    else if (end.unsent) { state = 'failed'; why = whyOf(end, spec) }
    else if (!has) { state = 'failed'; why = end.ok ? 'Nothing was left in the folder for what was built, except notes.' : whyOf(end, spec) }
    else if (end.ok) {
      state = lack ? 'failed' : 'done'
      if (lack) why = `${[lack.happened && `What was made doesn't start: ${lack.happened}`, lack.lines.length && `${many(lack.lines.length, 'line')} ${lack.lines.length === 1 ? 'has' : 'have'} nothing beside ${lack.lines.length === 1 ? 'it' : 'them'} that says what was seen.`].filter(Boolean).join(' ')} It is kept and wasn't put in use. It can be all the same: \`canon use ${spec.call ?? spec.part} ${number}\`.`
      else { tests = await made.tests([number, ...(spec.builds ?? [])], { proposal: spec.proposal }).catch(() => null); if (live.get(number)?.stopped) { tests = null; state = 'stopped'; why = 'It was stopped. What it made is kept.' } }
    } else { state = end.over ? 'cut_off' : 'failed'; why = `${whyOf(end, spec)} What it had made so far is kept, and the next build goes on from there.` }
    const notes = has ? readText(path.join(folder, 'made', 'NOTES.md')) : null, decided = has ? rowsOf(readText(path.join(folder, 'made', 'decided.jsonl'))) : []
    if (state === 'stopped' || state === 'cut_off' || state === 'failed') mem.set('trials', `${spec.part}`, has ? { number } : null); else if (state === 'done') mem.set('trials', `${spec.part}`, null)
    // What the builder couldn't try goes to whoever decides whether it is used.
    const open = has ? [readJson(path.join(folder, 'lines.json'), [])].flat().filter(line => isObject(line) && words(line.open) && !words(line.seen)) : []
    const cannot = open.length ? `${spec.call ?? spec.part}: the builder couldn't try ${many(open.length, 'line')}: ${open.slice(0, 5).map(line => `"${short(line.line, 100)}" (${short(line.open, 160).replace(/\.$/, '')})`).join('; ')}${open.length > 5 ? `, and ${open.length - 5} more` : ''}.` : null
    if (cannot) mem.set('byHand', `open ${number}`, { at: now(), says: cannot })
    await ends(number, end, state, [why, cannot].filter(Boolean).join(' ') || null, tests ? { tests } : {})
    if (tests) became(number, { tests: tests.passed })
    tidy(folder)
    return { number, state, fine: state === 'done', why, cost: end.cost, used: usedBy({ cost: end.never ? 0 : end.cost, worker: 1, dollars: spec.dollars }), cannot, notes, decided, tests, passes: end.passes }
  }

  // ---- trying

  /** Gives { number, state, answers: [{ line, page, text, answer, saw }], left: [numbers], cost, used }. */
  async function check(spec) {
    const { number } = spec, given = spec.lines ?? [], done = new Map()
    let programs = []
    if (spec.eyes !== 'missed' && !spec.saved) {
      const with_ = given.map(line => ({ line, own: looks.programOf(spec.part, line) })).filter(one => one.own)
      if (with_.length) {
        const folder = await k.whole(spec.builds ?? [], spec.proposal != null ? { proposal: spec.proposal } : undefined), rows = []
        try { for (const { line, own } of with_) { if (!await k.agreed(made.programKey(own.at))) continue; const is = await made.program(own.at, folder); if (is.answer === true) rows.push({ line: line.number, answer: true, saw: is.saw, by: 'program', again: own.name }); else if (is.answer === false) programs.push({ number: line.number, saw: is.saw }) } } finally { remove(folder) }
        if (rows.length) { await k.tried(number, rows); for (const row of rows) done.set(row.line, row) }
      }
    }
    const rest = given.filter(line => !done.has(line.number)), result = list => ({ answers: list.map(row => { const line = given.find(line => line.number === Number(row.line)); return line && { line: line.number, page: line.page, text: line.text, answer: row.answer, saw: row.saw ?? '' } }).filter(Boolean) })
    if (!rest.length && given.length) {
      live.set(number, { spec, slotless: true })
      await ends(number, { answer: 'Small programs tried all of it, and it is so.', cost: 0 }, 'done', null, { worker: null })
      return { number, state: 'done', ...result([...done.values()]), left: [], cost: 0, used: 0 }
    }
    const message = spec.message
    const given_ = { ...spec, before: async folder => {
      await spec.before?.(folder)
      // One that was begun before the tests were through gets only what is left for a checker.
      if (spec.held) { const at = path.join(folder, 'lines.json'), rows = readJson(at); if (Array.isArray(rows)) fs.writeFileSync(at, JSON.stringify(rows.filter(row => rest.some(line => line.number === row.number)), null, 1) + '\n') }
      ctx.tests.hears(folder, spec.part) }, message: more => message({ ...more, lines: rest, programs }) }
    let end = await hand(given_)
    if (!end) return { left_: true }
    const { folder } = end, rows = new Map()
    if (folder) for (const row of rowsOf(readText(path.join(folder, 'tries', 'answers.jsonl')))) if ([true, false, null].includes(row.answer) && rest.some(line => line.number === Number(row.line))) rows.set(Number(row.line), { ...row, line: Number(row.line) })
    const stopped = live.get(number)?.stopped || end.over === 'stop'
    for (const row of rows.values()) if (words(row.picture)) picture.shrink(path.join(folder, 'tries', path.basename(row.picture)))
    if (rows.size) {
      // A line that was changed meanwhile has another one under its number by now. What was seen is about the words that were tried.
      const under = spec.then ? readJson(looks.file('builds', String(number), 'lines.json'), []) : []
      await k.tried(number, [...rows.values()].map(row => { const line = rest.find(one => one.number === row.line), there = under.find(one => one.number === row.line); return line && there && there.line !== line.text ? { ...row, number: 0, page: line.page, text: line.text } : row }), path.join(folder, 'tries'))
    }
    const left = rest.filter(line => !rows.has(line.number)).map(line => line.number), all = rest.length, each = end.cost && rows.size ? end.cost / rows.size : null
    let state = 'done', why = null
    if (stopped) { state = 'stopped'; why = rows.size ? `It was stopped after ${rows.size} of ${all} lines. Their answers count.` : 'It was stopped.' }
    else if (end.over && rows.size && left.length) { state = 'cut_off'; why = `The ${end.over} was enough for ${rows.size} of ${all} lines. Try the other ${left.length}${each ? `, about ${money(Math.max(0.05, cents(each * left.length)))}` : ''}.` }
    else if (end.over && left.length) { state = 'failed'; why = `${whyOf(end, spec)} No line was answered.` }
    else if (!rows.size && spec.eyes !== 'wish' && all) { state = 'failed'; why = end.ok ? 'It has answered no line.' : whyOf(end, spec) }
    // Whoever comes with a wish gets no lines: they have answered nothing if they left neither a result nor a word.
    else if (spec.eyes === 'wish' && !rows.size && !words(end.answer) && !(folder && resultOf(folder, end.answer))) { state = 'failed'; why = end.ok ? 'It has given nothing back.' : whyOf(end, spec) }
    else if (!end.ok && !end.over) { state = 'failed'; why = `${whyOf(end, spec)}${rows.size ? ` ${many(rows.size, 'line')} of ${all} had an answer before that, and these count.` : ''}` }
    else if (left.length) why = `${many(left.length, 'line')} of ${all} came back without an answer, and ${left.length === 1 ? 'counts' : 'count'} as not tried.`
    const found = spec.eyes === 'wish' && folder ? resultOf(folder, end.answer) ?? { said: end.answer } : null
    await ends(number, end, state, why)
    tidy(folder)
    return { number, state, why, short: Boolean(end.short || ['time', 'money'].includes(end.over)), ...(end.never ? { never: true } : {}), ...result([...done.values(), ...rows.values()]), left, cost: end.cost, used: usedBy({ cost: end.never ? 0 : end.cost, worker: 1, dollars: given_.dollars }), found }
  }

  // ---- everything that only reads

  /** Gives { number, state, result, answer, folder }. `partly(folder)` says whether something can be used although it was cut off. */
  async function plain(spec) {
    const end = await hand(spec)
    if (!end) return { left: true }
    const { number } = spec, result = end.folder ? resultOf(end.folder, end.answer) : null, stopped = live.get(number)?.stopped || end.over === 'stop'
    const partly = end.folder && spec.partly?.(end.folder), good = spec.form === false ? end.ok && words(end.answer) : result
    const state = stopped ? 'stopped' : end.ok && good ? 'done' : end.over && (result || partly) ? 'cut_off' : 'failed'
    const why = stopped ? 'It was stopped.' : state === 'done' ? null : end.ok ? 'What it gave back can\'t be read: it isn\'t in the form that was asked for.' : whyOf(end, spec)
    const out = { number, state, why, result, answer: end.answer, cost: end.cost, used: usedBy({ cost: end.never ? 0 : end.cost, worker: 1, dollars: spec.dollars }), folder: end.folder }
    out.over = async (more = {}) => { await ends(number, end, more.state ?? state, more.why ?? why); tidy(end.folder) }
    if (!spec.open) await out.over()
    return out
  }

  /** What one sees of a job that is going on: the files that it has written so far. */
  function files(number) {
    const one = live.get(Number(number)) ?? null, folder = one?.folder
    if (!folder || !isFolder(folder)) return null
    return ['made', 'tries'].flatMap(top => filesIn(path.join(folder, top), (name, info) => info.isDirectory() && /(^|\/)node_modules$/.test(name)).map(name => { const info = fs.statSync(path.join(folder, top, name), { throwIfNoEntry: false }); return info && { name: top === 'made' ? name : `${top}/${name}`, size: info.size, when: info.mtime.toISOString() } })).filter(Boolean)
  }

  /** Waits until those for Harbour lie in the spool, so that `relay` finds them as soon as the command is back. */
  async function sent(numbers) {
    const waits = (number, i) => {
      const one = live.get(number), saved = mem.get('jobs', number)?.saved
      if (saved) return !mem.get('jobs', number).over && !isFile(path.join(saved.spool, saved.job, 'manifest.json'))
      if (one) return one.spec.worker?.kind === 'harbour' && Boolean(one.holds) && !one.stopped
      // Not yet in anybody's hands.
      return i < 40 && Boolean(mem.get('mine', number)) && readJson(looks.file('builds', String(number), 'job.json'))?.worker === 'harbour'
    }
    for (let i = 0; i < 200 && numbers.some(number => waits(Number(number), i)); i++) await sleep(50)
  }

  async function stop(numbers) {
    const l = await looks.look(), going = l.jobs.filter(job => !OVER.includes(job.state) && ours(job.number)), mine = numbers ? numbers.map(n => { const job = l.jobs.find(job => job.number === Number(n)); if (!job) throw new Refusal('not_found', `There is no job ${n}.`, 'Look at the list of them.'); return job }) : going
    const stopped = [], asked = []
    for (const job of mine) {
      const one = live.get(job.number), saved = mem.get('jobs', job.number)?.saved
      if (saved) { harbour.askStop(path.join(saved.spool, saved.job)); const state = harbour.stateOf(path.join(saved.spool, saved.job), job.harbour); await k.job(job.number, { harbour: state }); (state.stop === 'confirmed' ? stopped : asked).push(job.number); one?.stop(); continue }
      if (ctx.tests.has(job.number)) { await ctx.tests.stop(job.number); stopped.push(job.number); continue }
      if (!one && job.state === 'waiting' && ours(job.number)) { cancelled.add(job.number); await k.job(job.number, { state: 'stopped', why: 'It was stopped before it began.', ended: now(), cost: null }); stopped.push(job.number); ctx.tell(['jobs', 'job', 'status']); continue }
      if (!one && numbers && !OVER.includes(job.state) && !ours(job.number)) throw new Refusal('bad_input', `Job ${job.number} goes on at another computer, so it can't be stopped from here.`, 'Stop it where it was started.')
      if (!one) { if (numbers) throw new Refusal('bad_input', `Job ${job.number} isn't going on. ${{ done: 'It is done', failed: 'It failed', stopped: 'It was stopped', cut_off: 'It was cut off' }[job.state] ?? 'It is over'}${job.why ? `: ${job.why}` : '.'}`, 'Look at what is with `canon status`.'); continue }
      if (!one.spec.worker || one.slotless) continue
      await one.stop(); stopped.push(job.number)
    }
    return { stopped, asked }
  }
  /** Whether this job was started here. One that came with git is somebody else's. */
  const ours = number => Boolean(mem.get('mine', number) || mem.get('jobs', number) || live.has(number))
  /** A small program whose line reads otherwise by now is thrown away. */
  async function throwAway() {
    const folder = looks.file('again'); if (!isFolder(folder)) return
    const project = await k.ask('project'), here = new Set(project.pages.flatMap(page => page.lines.map(line => `${page.id}\n${line.text}`)))
    if (!here.size) return
    for (const one of looks.known('proposals.json', [])) if (['waits', 'beside', 'making'].includes(one.state)) for (const line of one.lines) if (line.out == null && line.text) here.add(`${line.page}\n${line.text}`)
    const rows = Object.values(looks.known('answers.json', {})).flat()
    for (const name of fs.readdirSync(folder)) { const own = rows.filter(row => row?.again === name); if (own.length && !own.some(row => here.has(`${row.page}\n${row.line}`))) remove(path.join(folder, name)) }
  }
  /** Looks once whether Harbour has confirmed a Stop meanwhile, also long after the job. */
  async function confirm() {
    for (const [number, one] of Object.entries(mem.all.jobs)) if (one.saved) {
      const at = path.join(one.saved.spool, one.saved.job), job = readJson(looks.file('builds', number, 'job.json'))
      if (!job) { mem.set('jobs', number, null); continue }
      // A receipt can come after the work was taken in: then the cost is written down afterwards. The relay asks for a
      // day from when it first could, which may be long after the app has decided, so it is looked for longer.
      const told = typeof job.cost === 'number'
      if (one.over && !told) {
        const cost = harbour.laterCost(at, job.harbour?.dispatch_id)
        if (cost !== null) { const apart = costsApart(job.cost_said, cost); await k.job(Number(number), { cost, ...(apart ? { why: [job.why, apart].filter(Boolean).join(' ') } : {}) }); ctx.tell(['jobs', 'job', 'costs', 'status']) }
      }
      const waiting = !told && job.harbour?.dispatch_id && Date.now() - (Date.parse(one.since ?? job.ended) || 0) < 7 * 86400000
      if (job.harbour?.stop !== 'asked') { if (one.over && job.harbour?.stop === 'confirmed' && !waiting) mem.set('jobs', number, null); continue }
      const state = harbour.stateOf(at, job.harbour)
      if (state.stop === 'confirmed') { await k.job(Number(number), { harbour: state }); if (one.over) became(number, { stop: 'confirmed', stop_at: state.stop_at }); ctx.tell(['jobs', 'job', 'status']) }
    }
  }

  /** After a start: what was going on here is over, whatever is left of it is ended, and it says that it was cut off. */
  async function sweep() {
    // Only what was started here. What goes on at another computer is left as it is, also in the files.
    const l = await looks.look(), going = l.jobs.filter(job => !OVER.includes(job.state) && ours(job.number)), back = []
    for (const job of going) {
      const one = mem.get('jobs', job.number)
      if (one?.saved && isFolder(one.folder ?? '')) { back.push({ job, one }); continue }
      if (one?.pids) await endAll(one.pids)
      let answered = 0, has = false
      if (one?.folder && isFolder(one.folder)) {
        if (job.kind === 'check') { const rows = rowsOf(readText(path.join(one.folder, 'tries', 'answers.jsonl'))); answered = rows.length; if (rows.length) await k.tried(job.number, rows, path.join(one.folder, 'tries')).catch(() => {}) }
        if (job.kind === 'build' && !empty(one.folder)) { has = true; await k.keep(job.number, one.folder).catch(() => { has = false }) }
        remove(one.folder)
      }
      if (job.kind === 'build') mem.set('trials', `${job.part}`, has ? { number: job.number } : null)
      await k.job(job.number, { state: 'cut_off', ended: now(), why: one?.saved ? 'The folder in which it was to be taken in is gone. Nothing was sent in its place.' : `The app was ended while it was going on.${answered ? ` ${many(answered, 'line')} had an answer by then, and these count.` : has ? ' What it had made so far is kept.' : ''}` })
      mem.set('jobs', job.number, null); mem.set('mine', job.number, null)
    }
    for (const [number, one] of Object.entries(mem.all.jobs)) if (!going.some(job => String(job.number) === number) && !one.saved) mem.set('jobs', number, null)
    return back
  }
  /** Whatever goes wrong in the app itself, a job never stays as if it were going on. */
  const safe = f => async spec => { try { return await f(spec) } catch (error) {
    if (process.env.CANON_DEBUG) console.error(error)
    const one = live.get(spec.number), why = `Something went wrong in the app itself: ${stop_(error.message)}`
    await one?.handle?.stop?.()?.catch?.(() => {})
    await ends(spec.number, { answer: '', cost: null }, 'failed', why).catch(() => {}); tidy(one?.folder)
    return { number: spec.number, state: 'failed', fine: false, why, cost: null, used: one ? spec.dollars : 0, answers: [], left: (spec.lines ?? []).map(line => line.number), result: null, decided: [], over: async () => {} }
  } }
  return { clock, hand, ends, build: safe(build), check: safe(check), plain: safe(plain), files, sent, stop, confirm, sweep, became, ours, throwAway, alongside, live, going: () => live.size, leave() { for (const one of live.values()) if (one.handle?.leave) one.handle.leave() }, async endAll() { await Promise.all([...live.values()].map(one => one.handle?.leave ? one.handle.leave() : one.stop?.())) } }
}
