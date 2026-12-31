// `canon order FILE`: a whole order, from the clone to the push, with the work done in Harbour
// (canon/app/command/order.md). Work and its relay run inside this command. What is pushed is in handover.js.
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { git, handover, problemOf, protectedProblem } from './handover.js'
import { beside, readJson, shelf } from './reach.js'
import { listed, many, money, short } from './terminal.js'
import { dueParts } from './work.js'

const LIVE = ['running', 'waiting']
const isObject = one => Boolean(one) && typeof one === 'object' && !Array.isArray(one)
const text = one => typeof one === 'string' && one.trim() !== ''
const sleep = ms => new Promise(done => setTimeout(done, ms))
const load = (...way) => import(pathToFileURL(beside(...way)))
const write = (file, value) => { fs.writeFileSync(`${file}.draft`, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 }); fs.renameSync(`${file}.draft`, file) }
/** Ends the order early, with what `end` says. */
class Over extends Error { constructor(state, sentence, waits = []) { super(sentence); Object.assign(this, { state, waits }) } }

/** Reads the order. Everything that is wrong with it is named at once. */
export function readOrder(file) {
  let order; try { order = JSON.parse(fs.readFileSync(file, 'utf8')) } catch (error) { throw new Over('could not begin', 'The order can\'t be read.', [`${path.basename(file)} has to hold one JSON object: ${short(error.message, 200)}`]) }
  const wrong = [], fields = (value, known, at) => { if (!isObject(value)) { wrong.push(`\`${at}\` has to be an object.`); return false } for (const key of Object.keys(value)) if (!known.includes(key)) wrong.push(`\`${at ? `${at}.` : ''}${key}\` isn't known.`); return true }
  const need = (value, fits, name, is) => { if (value === undefined) wrong.push(`\`${name}\` is missing.`); else if (!fits(value)) wrong.push(`\`${name}\` has to be ${is}.`) }
  if (!fields(order, ['order', 'repo', 'branch', 'what', 'most', 'yes', 'trust', 'workspace'], '')) throw new Over('could not begin', 'The order isn\'t an object.', wrong)
  need(order.order, one => typeof one === 'string' && /^[\w.-]{1,100}$/.test(one), 'order', 'a name of letters, digits, points and dashes')
  need(order.repo, one => text(one) && !/[\0\r\n]/.test(one) && (/^https:\/\/[^\s/@]+(\/\S*)?$/.test(one) || (path.isAbsolute(one) && fs.statSync(one, { throwIfNoEntry: false })?.isDirectory())), 'repo', 'an `https://` address without a name or password in it, or the full path of a folder on this computer')
  need(order.branch, one => text(one) && !one.startsWith('-') && !/[\0-\x20~^:?*[\\\x7f]|\.\.|@\{|\/\/|^\/|\/$|\.$|\.lock(\/|$)|(^|\/)\./.test(one) && !['HEAD', '@'].includes(one), 'branch', 'the name of a git branch')
  if (order.what === undefined) wrong.push('`what` is missing.')
  else if (fields(order.what, ['parts', 'tickets', 'words'], 'what')) {
    const { parts, tickets, words } = order.what, strings = fits => one => Array.isArray(one) && one.length > 0 && one.every(two => text(two) && fits(two))
    if (parts === undefined && tickets === undefined && words === undefined) wrong.push('`what` needs `parts`, `tickets` or `words`.')
    if (parts !== undefined) need(parts, strings(() => true), 'what.parts', 'a list of the names of parts, or `["*"]`')
    if (tickets !== undefined) need(tickets, strings(one => /^[A-Za-z][A-Za-z0-9]{0,20}-\d{1,10}$/.test(one)), 'what.tickets', 'a list of tickets, such as `["ENG-42"]`')
    if (words !== undefined) need(words, text, 'what.words', 'a text')
  }
  const amount = one => typeof one === 'number' && Number.isFinite(one) && one > 0
  if (order.most === undefined) wrong.push('`most` is missing.')
  else if (fields(order.most, ['dollars', 'minutes'], 'most')) { need(order.most.dollars, amount, 'most.dollars', 'a number above nothing'); need(order.most.minutes, amount, 'most.minutes', 'a number above nothing') }
  for (const key of ['yes', 'trust']) if (order[key] !== undefined) need(order[key], one => typeof one === 'boolean', key, '`true` or `false`')
  if (order.workspace === undefined) wrong.push('`workspace` is missing.')
  else if (fields(order.workspace, ['name', 'target', 'harness', 'room', 'model', 'effort'], 'workspace')) {
    need(order.workspace.name, text, 'workspace.name', 'a name')
    for (const key of ['target', 'harness', 'room', 'model', 'effort']) if (order.workspace[key] != null) need(order.workspace[key], text, `workspace.${key}`, 'a text, or `null`')
  }
  if (wrong.length) throw new Over('could not begin', `The order is wrong in ${many(wrong.length, 'place')}, so nothing was done.`, wrong)
  return order
}

const sorted = value => Array.isArray(value) ? value.map(sorted) : isObject(value) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])])) : value

/** The folder is empty or holds this same order, and only one command works in it at a time. */
async function folderFor(order, given) {
  const here = fs.realpathSync(process.cwd()), saved = readJson(path.join(here, 'state.json'))
  if (saved && JSON.stringify(sorted(saved.order)) !== JSON.stringify(sorted(order))) throw new Over('could not begin', 'This folder holds another order.', ['Start it in an empty folder, or in the one that this order was started in.'])
  const own = new Set(given.map(file => { try { return fs.realpathSync(file) } catch { return null } }))
  const others = saved ? [] : fs.readdirSync(here).filter(name => name !== '.DS_Store' && name !== 'order.lock' && !own.has(path.join(here, name)))
  if (others.length) throw new Over('could not begin', 'The folder that this was started in isn\'t empty.', [`Start it in an empty folder. Here is already: ${listed(others.slice(0, 5))}.`])
  // A socket is closed by itself when its process is gone, however it went.
  const busy = await new Promise(done => { const one = net.connect('order.lock'); one.on('connect', () => { one.destroy(); done(true) }).on('error', () => done(false)) })
  if (busy) throw new Over('could not begin', 'This order is being done here already.', ['Wait for the command that does it.'])
  fs.rmSync('order.lock', { force: true })
  const lock = net.createServer(one => one.destroy()); await new Promise((done, no) => lock.on('error', no).listen('order.lock', done)); lock.unref()
  const state = saved ?? { order, answers: {}, pushed: [], handed: {} }
  write(path.join(here, 'state.json'), state)
  return { here, state, keep: () => write(path.join(here, 'state.json'), state) }
}

export async function order(ctx) {
  const out = line => process.stdout.write(`${JSON.stringify(line)}\n`), tell = line => process.stderr.write(`${line}\n`)
  // Nothing but the lines of this command goes to standard output.
  console.log = console.info = console.debug = console.error
  const patience = Number(process.env.CANON_ORDER_WAIT_MINUTES ?? 10) * 60000
  let stopping = null, box = null, order = null, s = null, relaying = null, relayOver = false
  let ended = false
  // Whatever hangs, the end is said within 50 seconds.
  const signal = name => { if (stopping) return; stopping = { name, at: Date.now() }; setTimeout(() => { if (!ended) { wait('It didn\'t end in time. Look at Harbour for jobs that may still go on.'); ending('stopped', `It was asked to end with ${name}.`); process.exit(2) } }, 48000).unref() }
  for (const name of ['SIGTERM', 'SIGINT']) process.on(name, signal)
  process.on('SIGHUP', () => {})
  const told = new Set(), waits = [], wait = one => { if (!waits.includes(one)) waits.push(one) }
  const view = { step: 'looking', names: [], every: [], left: new Set(), usual: null, cost: 0, unknown: 0, parts: [], jobs: [] }
  let usedBy = null
  let shown = '', shownAt = 0
  // Since when only questions have been left, and the proposals that this run has begun to make.
  let idle = null
  const begun = new Set()

  // ---- what it says

  function stateOfPart(name) {
    if (view.left.has(name)) return 'left out'
    const own = view.jobs.filter(job => job.part === name), live = own.find(job => LIVE.includes(job.state) && ['build', 'check'].includes(job.kind))
    if (live?.kind === 'build') return own.some(job => job.kind === 'check' && job.state === 'done') ? 'mending' : 'building'
    if (live) return 'trying'
    const part = view.parts.find(one => one.name === name), over = box?.state.handed[name] || (box?.state.over && part)
    return !over ? 'waiting' : allRight(part) ? 'right' : 'not right'
  }
  const allRight = part => Boolean(part?.built) && part.lines.every(line => line.accepted || (line.answer === true && !line.stale))
  function now(force = false) {
    const parts = view.names.map(name => ({ name, state: stateOfPart(name) })), of = parts.length, done = parts.filter(one => ['right', 'not right', 'left out'].includes(one.state)).length
    // While something goes on, something is left, however long it has taken already.
    const left = view.usual == null ? null : box.state.over ? 0 : Math.max(1, Math.round(view.usual - elapsed()))
    const sentence = `${view.step[0].toUpperCase()}${view.step.slice(1)}${of ? `, ${done} of ${many(of, 'part')}` : ''}${left === null ? '' : `, about ${many(left, 'minute')} left`}.`
    const line = { step: view.step, sentence, done, of, minutes_left: left, cost: view.cost, most: order.most.dollars, parts }
    const key = JSON.stringify({ ...line, sentence: null, minutes_left: null })
    if (!force && key === shown && Date.now() - shownAt < 55000) return
    shown = key; shownAt = Date.now(); out({ now: line })
  }
  const step = name => { view.step = name; now() }

  // ---- how long

  /** Minutes since the first job. */
  const elapsed = () => box?.state.first ? (Date.now() - box.state.first) / 60000 : 0
  const total = list => list.length ? list.reduce((sum, one) => sum + one, 0) : null
  /** What the work of an offer usually takes, or null if there is no such time. */
  const minutesOfOffer = offer => offer?.usual_minutes ?? total((offer?.jobs ?? []).map(job => job.usual_minutes).filter(one => one != null))
  /** `ahead` is what the work that hasn't begun yet usually takes. */
  const expect = ahead => { if (ahead != null) view.usual = elapsed() + ahead }
  /** What building, trying and mending these parts usually takes. Where the parts aren't known yet, one is counted. */
  async function roundMinutes(names) {
    const parts = names.length ? names : view.every.slice(0, 1)
    return parts.length ? minutesOfOffer(await s.ask('offer', { kind: 'round', parts }).catch(() => null)) : null
  }
  /** Where no offer could say it: what the jobs of these kinds took in this project. */
  async function fromCosts() {
    const { kinds = [] } = await s.ask('costs').catch(() => ({}))
    return total(kinds.filter(one => ['build', 'check', 'sort'].includes(one.kind) && one.jobs > 0 && one.minutes > 0).map(one => one.minutes / one.jobs))
  }

  // ---- lines that aren't true

  const wrongNow = line => !line.accepted && line.answer === false && !line.stale
  /** The lines of the ordered parts, and of the whole, that aren't true. */
  const wrongLines = () => view.parts.filter(part => part.name === '*' || (view.names.includes(part.name) && !view.left.has(part.name))).flatMap(part => part.lines.filter(wrongNow).map(line => ({ ...line, part: part.name })))
  const isAbout = (one, line) => (one.about ?? []).some(at => at.page === line.page && at.text === line.text)
  const buildAnswer = one => one.answers?.find(row => row.does === 'build')
  /**
   * Whether it only asks if the software has to do what a line says. With `yes` that is agreed to. A question that offers
   * other words for a page, and isn't the app's own, is about what the page should say, and is asked.
   */
  const agreedAlready = one => order.yes === true && one.kind === 'not_true' && Boolean(buildAnswer(one)) && (one.about ?? []).some(at => at.text)
    && (one.by === 'app' || Boolean(one.anew) || (!one.answers.some(row => row.changes?.length) && view.parts.some(part => part.lines.some(line => wrongNow(line) && isAbout(one, line)))))
  /** Everything of the list: the five that are shown, and those that wait beyond them. */
  const items = async input => { const { list = [], waits = [] } = await s.ask('decide', input); return [...list, ...waits] }
  /** Every question that has come since the order began, with those that hold one of its rounds. */
  async function openItems() {
    const shown = (await items()).filter(one => ['open', undefined].includes(one.state) && one.number > box.state.old.decide)
    const holding = (await stoppedRounds()).flatMap(one => one.questions).filter(one => one.state !== 'later' && !shown.some(two => two.number === one.number))
    return [...shown, ...holding]
  }

  // ---- rounds that have stopped

  const ownRounds = async () => (await s.ask('rounds')).filter(one => one.round > box.state.old.round).sort((a, b) => a.round - b.round)
  /**
   * The rounds of this order that stopped with `asking`, each with the questions that hold it. One that has none to answer
   * stopped for a proposal. Nothing says which, so it is the one of a reader that waits when this is first seen.
   */
  async function stoppedRounds() {
    const rounds = (await ownRounds()).filter(one => one.state === 'asking')
    if (!rounds.length) return []
    // A round can wait for a question that the list doesn't show, because its line isn't failing. Among the old ones it
    // stands as settled, but nobody has settled it at any time.
    const open = (await items({ old: true })).flatMap(one => ['open', 'later', undefined].includes(one.state) ? [one] : one.state === 'settled' && !one.when ? [{ ...one, state: 'open' }] : [])
    const jobs = await s.ask('jobs'), all = await proposals()
    const uncut = !view.parts.some(part => part.name === '*')
    return rounds.flatMap(round => {
      const questions = open.filter(one => one.round === round.round || jobs.some(job => job.number === one.job && job.round === round.round))
      if (questions.length) return [{ round, questions, proposal: null }]
      const bound = box.state.stoppedFor?.[round.round]
      let proposal = all.find(one => one.number === bound)
      // What is cut into parts already isn't cut again, so only a thing without parts stops like this.
      if (bound === undefined && uncut) proposal = all.find(one => one.state === 'waits' && one.from?.kind === 'read')
      if (!proposal || ['made', 'making'].includes(proposal.state)) return []
      if (bound === undefined) { (box.state.stoppedFor ??= {})[round.round] = proposal.number; box.keep() }
      return [{ round, questions, proposal: proposal.state === 'waits' ? proposal : null }]
    })
  }
  /**
   * A proposal that a round stopped for: with `yes` it is agreed to, and otherwise it is asked about, and stands in `still`
   * while no answer is there. Gives true once something was begun.
   */
  async function agreeTo(still) {
    for (const { round, proposal } of await stoppedRounds()) {
      if (!proposal) continue
      const id = `proposal-${proposal.number}`, got = answerTo(id)
      const question = `Shall this be made? ${proposal.name}. ${proposal.about ?? ''}`.trim()
      if (got !== null) { box.state.answers[id] = got; box.keep() }
      if (order.yes !== true && got === null) { ask(id, `${question} ${price(proposal.usual)}`, ['yes', 'no'], 'yes', round.parts); still.push({ text: question }); continue }
      if (order.yes !== true && got !== 'yes') { wait(got === 'no' ? `It wasn't agreed to: ${proposal.name}. ${round.why}` : `Said to "${question}": ${got}`); continue }
      if (begun.has(proposal.number)) continue
      begun.add(proposal.number)
      if (left() <= 0.005 || minutesLeft() <= 0) { wait(`${proposal.name} wasn't made, because the money or the time that was ordered is used up.`); continue }
      if (tooMuch(proposal.usual)) await anyway('Making what is proposed', proposal.usual, null, round.parts)
      if (!await start('make', () => ({ number: proposal.number, ...bounds() }))) continue
      // The parts that it made are what was ordered now.
      await look()
      const parts = view.parts.map(part => part.name).filter(name => name !== '*')
      for (const name of parts) box.state.before[name] ??= null
      view.every = parts
      view.names = [...new Set([...view.names, ...parts])].filter(name => parts.includes(name))
      box.state.names = [...view.names]; box.keep()
      return true
    }
    return false
  }

  // ---- answers

  let input = '', inputOver = false
  const came = new Map(), take = value => { const one = value?.answer ?? value; if (isObject(one) && text(one.id) && text(one.text)) came.set(one.id, one.text) }
  function listen() {
    process.stdin.setEncoding('utf8').on('data', part => { input += part; const rows = input.split('\n'); input = rows.pop(); for (const row of rows) try { take(JSON.parse(row)) } catch { if (row.trim()) tell('A line on standard input isn\'t an answer, so it is left out.') } })
      .on('end', () => { try { take(JSON.parse(input)) } catch {} inputOver = true }).on('error', () => { inputOver = true })
  }
  const answerTo = id => { const file = ctx.options.answers && readJson(path.resolve(ctx.options.answers)); if (Array.isArray(file)) file.forEach(take); return came.get(id) ?? box.state.answers[id] ?? null }
  function ask(id, question, options, recommended, parts) { if (told.has(id)) return; told.add(id); out({ ask: { id, text: question, options, recommended, waits: parts } }) }
  /** Asks and waits. Gives the answer, or null if none can come. */
  async function asked(id, question, options, recommended, parts) {
    const since = Date.now(); step('asking')
    for (;;) {
      const got = answerTo(id)
      if (got !== null) { box.state.answers[id] = got; box.keep(); return got }
      ask(id, question, options, recommended, parts)
      // What is in use meanwhile doesn't wait for the answer.
      if (box.state.old) { await look(); await hand(); view.step = 'asking' }
      if (stopping) throw new Over('stopped', 'It was asked to end.', [question])
      if (inputOver || Date.now() - since >= patience) return null
      now(); await sleep(200)
    }
  }

  // ---- what is known

  async function look() {
    if (!s || !box.state.old) return
    const status = await s.ask('status'), jobs = (await s.ask('jobs')).filter(job => job.number > box.state.old.job)
    const ended = view.jobs.filter(job => job.ended).length
    view.parts = status.parts; view.jobs = jobs
    await count_(jobs)
    // What a round of this order builds was ordered, also where a proposal named it.
    for (const name of (await ownRounds()).flatMap(one => one.parts ?? [])) if (name !== '*' && !view.names.includes(name) && view.parts.some(part => part.name === name)) view.names.push(name)
    if (jobs.length && !box.state.first) { box.state.first = Date.now(); box.keep() }
    if (view.usual == null && jobs.filter(job => job.ended).length !== ended) expect(await fromCosts())
  }
  /**
   * What all jobs cost together, counted as a round counts it for its record: one that ran and didn't tell its cost counts
   * with all that it was allowed, by Work's own rule. One that never reached Harbour cost nothing.
   */
  async function count_(jobs) {
    const ran = job => job.ended && job.harbour?.dispatch_id, of = job => ran(job) ? usedBy(job) : job.cost ?? 0, sum = list => list.reduce((all, job) => all + of(job), 0)
    const rounds = (await s.ask('rounds')).filter(one => one.round > box.state.old.round), mine = new Set(rounds.map(one => one.round))
    const all = sum(jobs.filter(job => !mine.has(job.round))) + rounds.reduce((all, one) => all + Math.max(one.spent ?? 0, sum(jobs.filter(job => job.round === one.round))), 0)
    view.cost = Math.round(all * 100) / 100
    view.unknown = jobs.filter(job => ran(job) && job.worker != null && typeof job.cost !== 'number').length
  }
  const left = () => Math.round((order.most.dollars - view.cost) * 1e6) / 1e6
  const minutesLeft = () => order.most.minutes - (box.state.first ? (Date.now() - box.state.first) / 60000 : 0)
  /** A job that Harbour's client won't take at all: nobody would ever answer it. */
  function refused() {
    let names = []; try { names = fs.readdirSync(path.join(box.here, 'spool')) } catch {}
    for (const name of names) {
      const at = file => path.join(box.here, 'spool', name, file), failure = readJson(at('failure.json'))
      if (failure?.step === 'send' && !failure.final && !fs.existsSync(at('dispatch.json')) && !fs.existsSync(at('stop.requested')) && /missing step|refused/.test(failure.message)) return failure.message
    }
    return null
  }
  const running = async () => s.busy() || view.jobs.some(job => LIVE.includes(job.state))

  /** Hands over every part that is in use and hasn't been yet. */
  async function hand() {
    const due = view.parts.filter(part => part.name !== '*' && part.built && part.built !== box.state.before[part.name] && box.state.handed[part.name] !== part.built)
    if (!due.length) return
    const was = view.step; step('handing over')
    for (const part of due) {
      if (stopping && Date.now() - stopping.at > 40000) { wait(`${part.name} wasn't pushed, because there was no time left.`); continue }
      const got = await handover(box, part, view.parts, { quick: Boolean(stopping) })
      if (got.why) { wait(got.why); tell(got.why); box.state.handed[part.name] = part.built }
      box.keep()
      if (!view.names.includes(part.name)) view.names.push(part.name)
    }
    view.step = was; now()
  }

  // ---- stopping

  /** Has the jobs stopped at Harbour, and says which didn't confirm it within the time. */
  async function halt(until) {
    if (!s) return
    await Promise.race([s.do('stop', {}).catch(error => tell(error.message)), sleep(Math.max(1000, until - Date.now()))])
    const spool = path.join(box.here, 'spool')
    const open = () => fs.readdirSync(spool).filter(name => fs.existsSync(path.join(spool, name, 'stop.requested')) && !fs.existsSync(path.join(spool, name, 'stop.confirmed')))
    while (open().length && Date.now() < until) await sleep(200)
    for (const name of open()) wait(`Harbour didn't confirm Stop for the job ${readJson(path.join(spool, name, 'dispatch.json'))?.dispatch_id ?? name}.`)
    await Promise.race([(async () => { while (s.busy()) await sleep(200) })(), sleep(Math.max(500, Math.min(5000, until - Date.now())))])
    await look()
  }
  const check = () => { if (stopping) throw new Over('stopped', `It was asked to end with ${stopping.name}.`) }

  /** Stays with the work that is going on, and with what is asked meanwhile, until nothing goes on any more. */
  async function follow(last = false) {
    for (;;) {
      await look()
      check()
      if (view.cost > order.most.dollars + 0.005) throw new Over('partly', `It cost ${money(view.cost)}, which is all that was agreed to, so it was stopped.`)
      if (minutesLeft() <= 0) throw new Over('partly', 'The time for it is up, so it was stopped.')
      const no = refused(); if (no) throw new Over(view.jobs.some(job => job.state === 'done') ? 'partly' : 'could not begin', 'Harbour doesn\'t take the job.', [no])
      for (const one of await openItems()) {
        const id = `decide-${one.number}`, got = answerTo(id), options = (one.answers ?? []).map(row => row.text)
        if (got === null && agreedAlready(one)) continue
        if (got === null) { ask(id, one.text, options, one.answers?.find(row => row.letter === one.recommended)?.text ?? null, [...new Set((one.about ?? []).map(at => at.part).filter(Boolean))]); continue }
        const letter = one.answers?.find(row => row.text === got)?.letter
        box.state.answers[id] = got; box.keep(); came.delete(id); box.state.tried = null
        await s.do('decide', { number: one.number, answer: letter ?? got }).catch(error => { wait(`${one.text} ${error.message}`) })
      }
      const busy = await running()
      const kinds = view.jobs.filter(job => LIVE.includes(job.state)).map(job => job.kind)
      if (kinds.length) view.step = kinds.includes('build') ? (view.jobs.some(job => job.kind === 'check' && job.state === 'done') ? 'mending' : 'building') : kinds.some(kind => ['check', 'sort', 'sentences', 'verify'].includes(kind)) ? 'trying' : 'reading'
      await hand(); now()
      if (!busy) {
        const still = (await openItems()).filter(one => !agreedAlready(one))
        if (await goOn()) { idle = null; continue }
        if (await agreeTo(still)) { idle = null; continue }
        // Once everything that was ordered has been begun, what is wrong is mended, before anybody is waited for.
        if (last && await mend()) { idle = null; continue }
        if (!still.length) { idle = null; return }
        idle ??= Date.now(); view.step = 'asking'; now()
        if (inputOver || Date.now() - idle >= patience) { for (const one of still) wait(one.text); return }
      } else idle = null
      await sleep(300)
    }
  }

  /** A round that broke off or that waited for an answer goes on, once, at the piece where it was. */
  async function goOn() {
    // One whose questions are answered goes on, also if another round was begun after it.
    const rounds = await ownRounds(), last = rounds.findLast(one => one.state === 'waiting') ?? rounds.at(-1)
    if (!last || !['cut_off', 'waiting', 'stopped'].includes(last.state) || box.state.tried === `${process.pid} ${last.round}`) return false
    box.state.tried = `${process.pid} ${last.round}`; box.keep()
    try { const offer = await s.ask('offer', { kind: 'round', round: last.round }); await s.do('start', { offer: offer.offer, agreed: agreed() }); return true }
    catch (error) { tell(error.message); return s.busy() }
  }
  const agreed = () => ['cost', ...(box.state.trusted ? ['trust'] : []), ...(box.state.replace ? ['replace'] : [])]
  const bounds = () => ({ dollars: Math.max(0.01, left()), minutes: Math.max(1, Math.floor(minutesLeft())) })

  // ---- the steps

  async function looking() {
    step('looking')
    const { here, state } = box, repo = path.join(here, 'repo'), missing = [], stop = () => Boolean(stopping)
    let cloned = true
    const fresh = !state.base
    if (!state.base) {
      fs.rmSync(repo, { recursive: true, force: true })
      try { await git(here, ['clone', '--quiet', '--no-recurse-submodules', '--', order.repo, repo], { stop }) }
      catch (error) { check(); cloned = false; missing.push(`The repository ${order.repo} can't be fetched: ${short(error.message, 300)}`) }
    } else await git(repo, ['fetch', '--quiet', 'origin'], { stop }).catch(error => missing.push(`The repository can't be fetched: ${short(error.message, 300)}`))
    // Without a clone nothing can be asked of the repository, but what is known without it is still said.
    const problem = cloned ? await problemOf(repo, order.branch) : protectedProblem(order.branch)
    if (problem) missing.push(problem)
    if (cloned && !state.base) {
      const there = await git(repo, ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${order.branch}`]).catch(() => null)
      await git(repo, ['checkout', '--quiet', '-B', order.branch, ...(there ? [`refs/remotes/origin/${order.branch}`] : [])]).catch(error => missing.push(`The branch ${order.branch} can't be checked out: ${short(error.message, 200)}`))
    }
    if (cloned && !problem) {
      // What the branch holds by now, so that one that has moved isn't taken for one that may not be pushed to.
      const tip = await git(repo, ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${order.branch}`]).then(out => out.trim(), () => 'HEAD')
      await git(repo, ['push', '--dry-run', '--quiet', 'origin', `${tip}:refs/heads/${order.branch}`], { stop }).catch(error => missing.push(`It can't be pushed to the branch ${order.branch}: ${short(error.message, 300)}`))
      if (path.isAbsolute(order.repo)) try { const objects = fs.existsSync(path.join(order.repo, 'objects')) ? 'objects' : '.git/objects'; fs.accessSync(path.join(order.repo, objects), fs.constants.W_OK) } catch { missing.push(`It can't be pushed to ${order.repo}, because nothing may be written there.`) }
    }
    check()
    const harbour = await answers().catch(error => `Harbour's client doesn't answer as it should: ${error.message}`); if (harbour) missing.push(harbour)
    // Without the project there is nothing more to look at.
    if (cloned) try { await project(repo, missing) } catch (error) { missing.push(`The project can't be read: ${short(error.message, 300)}`) }
    check()
    if (missing.length) { if (fresh) { delete state.old; delete state.base; delete state.names; box.keep() } throw new Over('could not begin', `It can't begin: ${many(missing.length, 'thing')} ${missing.length === 1 ? 'is' : 'are'} missing.`, missing) }
    box.keep(); await look()
  }

  /** What of the project can be looked at: its description, the ordered parts and its commands. */
  async function project(repo, missing) {
    const { state } = box
    for (const command of commandsIn(repo)) if (!found(command)) missing.push(`The project's command can't run here: ${command.line} (there is no ${command.program}).`)
    // Work and the Keeper, inside this command. Who does the jobs is this run's own, and lies beside the clone.
    const { keeper } = await load('keeper', 'keeper.js'), { service } = await load('work', 'work.js')
    const k = await keeper({ place: repo, home: process.env.CANON_HOME, shelf: shelf() })
    // With `trust`, also a command that only a build of this order brings along has been agreed to. Asking and doing has no
    // way to say that beforehand, so the answer is given where Work asks the Keeper.
    const agreedTo = k.agreed
    k.agreed = async what => { if (order.trust !== true && !state.trusted) return agreedTo(what); await k.agree(what); return true }
    s = await service({ keeper: k, place: repo, home: process.env.CANON_HOME, shelf: shelf() })
    await s.do('settings', { messages: false, workers: { build: { kind: 'harbour' }, check: { kind: 'harbour' } } })
    const about = await s.ask('project')
    if (about.kind !== 'described') { missing.push('There is no description in the repository, or it isn\'t clear which page is about the whole.'); return }
    const status = await s.ask('status')
    if (!state.old) {
      const max = (list, key) => Math.max(0, ...list.map(one => one[key]))
      state.old = { job: max(await s.ask('jobs'), 'number'), round: max(await s.ask('rounds'), 'round'), proposal: max(await s.ask('proposed'), 'number'), decide: max(await items({ old: true }), 'number') }
      state.before = Object.fromEntries(status.parts.map(part => [part.name, part.built ?? null]))
      state.base = (await git(repo, ['rev-parse', 'HEAD'])).trim()
    }
    const all = status.parts.filter(part => part.name !== '*').map(part => part.name), wanted = order.what.parts ?? []
    // Only at the first start: the order may itself have cut the thing into parts since.
    if (!state.names) for (const name of wanted) if (name !== '*' && !all.includes(name)) missing.push(`There is no part ${name}. There ${all.length === 1 ? 'is' : 'are'} ${listed(all)}.`)
    state.names ??= wanted.includes('*') ? dueParts(status.parts).map(part => part.name) : wanted.filter(name => all.includes(name))
    view.names = [...state.names]; view.every = all
  }

  /** Whether Harbour's client answers, as the relay sees it when it looks how a job stands. Nothing is sent. */
  async function answers() {
    if (!process.env.HARBOUR_LOCAL_BASE) return 'There is no Harbour client that can be asked: HARBOUR_LOCAL_BASE isn\'t set.'
    const { relay } = await load('work', 'relay.js'), spool = path.join(box.here, 'tmp', 'probe'), job = path.join(spool, 'probe')
    fs.mkdirSync(job, { recursive: true }); fs.rmSync(path.join(job, 'failure.json'), { force: true })
    write(path.join(job, 'manifest.json'), { job: 'probe', kind: 'check', dollars: 0, minutes: 1, files: [] })
    write(path.join(job, 'dispatch.json'), { dispatch_id: 'canon-order-probe', at: new Date().toISOString() })
    await relay(['--spool', spool, '--pending', '--json'], { print: () => {} })
    const failure = readJson(path.join(job, 'failure.json'))
    return failure ? `Harbour's client doesn't answer as it should: ${failure.message}` : null
  }

  /** The commands that came with the project. */
  function commandsIn(repo) {
    const config = readJson(path.join(repo, 'canon', 'canon.json'), {}), made = path.resolve(repo, typeof config.made === 'string' ? config.made : 'made'), lines = []
    for (const [line, at] of [[config.start, made], [config.tests, repo]]) if (text(line)) lines.push({ line, at })
    for (const at of [made, ...(config.parts ?? []).map(part => path.resolve(made, part.folder ?? part.name ?? ''))]) {
      let notes = ''; try { notes = fs.readFileSync(path.join(at, 'NOTES.md'), 'utf8') } catch {}
      for (const hit of notes.matchAll(/^(Start|Prepare):[ \t]*(.+)$/gm)) lines.push({ line: hit[2].trim(), at })
    }
    return lines.map(one => ({ ...one, program: one.line.replace(/^([A-Za-z_]\w*=\S*\s+)*/, '').split(/\s+/)[0].replace(/^["']|["']$/g, '') }))
  }
  const found = ({ program, at }) => /\.html?$/.test(program) || (program.includes('/') ? fs.existsSync(path.resolve(at, program)) : ['cd', 'exec'].includes(program) || (process.env.PATH ?? '').split(path.delimiter).some(folder => fs.existsSync(path.join(folder, program))))

  async function budget() {
    if (box.state.budget) return
    await s.do('budget', { dollars: order.most.dollars, agreed: ['cost'] }); box.state.budget = true; box.keep()
  }
  const tooMuch = (usual, minutes) => (usual != null && usual > left() + 0.005) || (minutes != null && minutes > minutesLeft())
  const price = (usual, minutes) => `${usual == null ? 'Nobody has done this yet, so only the most is known.' : `It usually costs about ${money(usual)}${minutes == null ? '' : ` and takes about ${many(Math.max(1, Math.round(minutes)), 'minute')}`}.`} At most ${money(order.most.dollars)} and ${many(order.most.minutes, 'minute')} are agreed to.`
  async function anyway(what, usual, minutes, parts) {
    const got = await asked('money', `${what} usually costs ${money(usual)} and takes ${Math.round(minutes ?? 0)} minutes, which is more than was ordered. ${price(null).split('. ').at(-1)} Try it within that, or end here?`, ['end here', 'try it within the limit'], 'end here', parts)
    if (got !== 'try it within the limit') throw new Over(got === null ? (box.state.first ? 'partly' : 'could not begin') : 'stopped', 'It is more than was ordered, so nothing more was begun.', [`${what} usually costs ${money(usual)}, and ${money(order.most.dollars)} were ordered.${got === null || got === 'end here' ? '' : ` Said to that: ${got}`}`])
  }

  /** `tickets` and `words` become one proposal. */
  async function reading() {
    const { what } = order, has = kind => view.jobs.some(job => job.kind === kind)
    const tickets = what.tickets && !has('take'), words = text(what.words) && !has('say')
    if (tickets || words) {
      step('reading')
      // What reading takes, where an offer can say it, and what comes after it.
      const read = words ? minutesOfOffer(await s.ask('offer', { kind: 'say', text: what.words }).catch(() => null)) : null
      const rest = await roundMinutes(view.names); expect(rest == null ? read : rest + (read ?? 0))
      const file = path.join(box.here, 'tickets.json')
      if (tickets) {
        write(file, { name: order.workspace.name, ids: what.tickets })
        if (!box.state.budget) { const about = await s.do('take', { harbour: file }).then(() => null, error => error); if (about?.code === 'cost' && tooMuch(about.usual)) await anyway('Reading the tickets', about.usual, about.minutes, view.names) }
      }
      await budget(); check()
      if (tickets) {
        const got = await s.do('take', { harbour: file, ...bounds(), agreed: agreed() }).catch(error => { throw new Over('could not begin', 'The tickets can\'t be read.', [error.message]) })
        if (!got.jobs.length) wait(got.says ?? 'No ticket was taken.')
        await follow()
      }
      if (words) {
        const offer = await s.ask('offer', { kind: 'say', text: what.words, ...bounds() })
        await s.do('start', { offer: offer.offer, agreed: agreed() })
        await follow()
      }
    } else await follow()
    for (const job of view.jobs) if (['take', 'say'].includes(job.kind) && ['failed', 'cut_off'].includes(job.state)) wait(`Reading didn't succeed: ${job.why}`)
    if (what.tickets) { const known = (await s.ask('tickets')).map(one => String(one.id).toUpperCase()), lost = what.tickets.filter(id => !known.includes(id.toUpperCase())); if (lost.length) wait(`${listed(lost)} couldn't be taken: there ${lost.length === 1 ? 'is' : 'are'} no open ticket${lost.length === 1 ? '' : 's'} of that name.`) }
    await one()
  }
  const proposals = async () => (await s.ask('proposed')).filter(one => one.number > box.state.old.proposal)
  /** A proposal of what was ordered that hasn't been made. What a reader or a sorter proposes isn't ordered. */
  const asked_ = one => one.state === 'waits' && ['said', 'tickets'].includes(one.from?.kind)
  /** If the tickets and the words made a proposal each, the lines of the second one go into the first. */
  async function one() {
    const [first, ...others] = (await proposals()).filter(asked_)
    for (const other of others) {
      const added = {}, lines = other.lines.map(line => {
        const about = { page: line.page, ...(line.for?.length ? { for: line.for } : {}) }
        if (line.was !== null) return { ...about, line: line.line, text: line.text }
        const n = added[line.page] = (added[line.page] ?? -1) + 1
        return { ...about, after: Math.max(0, line.line - 1 - n), text: line.text }
      })
      try { await s.do('propose', { number: first.number, lines }); await s.do('unpropose', { number: other.number, why: `Its lines are in proposal ${first.number}.` }) }
      catch (error) { tell(`Proposal ${other.number} stays one of its own: ${error.message}`) }
    }
  }

  /** The price, what is left out for it, and the one question. */
  async function agreeing() {
    const { state } = box
    const open = (await proposals()).filter(asked_)
    // What the proposal changes is built by making it, and everything else by a round of its own.
    const building = (await s.ask('rounds')).some(one => one.round > state.old.round)
    let offer = null, names = state.names.filter(name => !view.left.has(name))
    for (const proposal of open) for (const name of proposal.parts ?? []) if (!view.names.includes(name)) view.names.push(name)
    let usual = open.length ? open.reduce((sum, one) => one.usual == null ? sum : sum + one.usual, 0) || null : null, minutes = null
    if (!building && !open.length && names.length) {
      const matters = name => view.parts.find(part => part.name === name)?.lines.filter(line => line.matters).length ?? 0
      const order_ = [...names].sort((a, b) => matters(b) - matters(a))
      for (;;) {
        offer = await s.ask('offer', { kind: 'round', parts: order_, dollars: left() }).catch(error => ({ error }))
        if (!offer.error && !tooMuch(offer.usual, offer.usual_minutes)) break
        if (offer.error && offer.error.code !== 'budget') throw new Over('could not begin', 'It can\'t be built.', [offer.error.message])
        if (order_.length === 1) {
          if (offer.error) throw new Over('could not begin', 'The money isn\'t enough to begin.', [offer.error.message])
          await anyway(`Building ${order_[0]}`, offer.usual, offer.usual_minutes, order_); break
        }
        const last = order_.pop(); view.left.add(last); wait(`${last} was left out, because it matters least and everything together is more than was ordered.`)
      }
      // Work lets those wait for whom the money isn't enough to begin with: they are left out, and named.
      for (const name of order_.filter(name => !offer.error && !offer.jobs.some(job => job.kind === 'build' && job.part === name && job.dollars !== 0))) { order_.splice(order_.indexOf(name), 1); view.left.add(name); wait(`${name} was left out, because the money that was ordered isn't enough for every part, and it matters least.`) }
      names = order_; usual = offer.usual; minutes = offer.usual_minutes
      // Which parts would be changed or made anew is said before anything costs.
      for (const line of offer.says ?? []) tell(line)
    } else if (open.length && tooMuch(usual)) await anyway('Making what is proposed', usual, minutes, view.names)
    // How long it takes is also said of what is proposed, whose price the proposal knows.
    expect(minutes ?? (building ? null : await roundMinutes([...new Set(open.flatMap(one => one.parts ?? []))].filter(name => view.every.includes(name)).concat(open.length ? [] : names))))
    tell(price(usual, minutes)); now(true)
    // A page that needs no server is no command.
    const commands = [...new Set([...commandsIn(path.join(box.here, 'repo')).map(one => one.line).filter(line => !/^\S+\.html?$/.test(line)), ...String(offer?.command ?? '').split('\n').filter(Boolean)])]
    state.trusted ||= order.trust === true
    // Without `trust` it is asked also where there is no command yet, because what is built brings its own.
    if (!state.agreed && !building && (open.length || names.length) && (order.yes !== true || !state.trusted)) {
      const lines = open.flatMap(one => one.lines.map(line => line.text === null ? `gone: ${line.was}` : line.was === null ? `new: ${line.text}` : `"${line.was}" would be "${line.text}"`))
      const question = [order.yes !== true ? `Shall it be ${open.length ? 'made' : 'built'}? ${lines.length ? `The pages would change like this: ${lines.map(line => line.replace(/\.$/, '')).join('; ')}.` : `That is ${listed(names)}.`} ${price(usual, minutes)}` : null, !state.trusted ? `May every command that the project has run on this computer: its \`Start:\` and \`Prepare:\` lines, its own tests and its packs, also those that a build of this order brings or changes?${commands.length ? ` Now these are: ${commands.join(' and ')}.` : ''}` : null].filter(Boolean).join(' ')
      const got = await asked('go', question, ['yes', 'no'], 'yes', view.names)
      if (got === null) throw new Over('partly', 'Nothing was built, because nobody has agreed to it yet.', [question])
      if (got !== 'yes') throw new Over('stopped', 'Nothing was built, because it wasn\'t agreed to.', got === 'no' ? [] : [`Said to "${question}": ${got}`])
      state.trusted = true
    }
    state.agreed = true; box.keep()
    return { open, names, building }
  }

  /** Does `name`, and asks first about files that would be replaced. Gives null where it can't be done, and says why. */
  async function start(name, input) {
    for (;;) {
      try { return await s.do(name, { ...input(), agreed: agreed() }) }
      catch (error) {
        if (error.code !== 'replace') { wait(error.message); return null }
        const got = await asked('replace', `${error.message} May they be replaced?`, ['yes', 'no'], 'no', view.names)
        if (got !== 'yes') { wait(error.message); return null }
        box.state.replace = true; box.keep()
      }
    }
  }

  async function round({ open, names, building }) {
    await budget(); check()
    if (building) await goOn()
    await follow(!open.length && !names.length)
    for (const proposal of open) { if (await start('make', () => ({ number: proposal.number, ...bounds() }))) await follow(proposal === open.at(-1) && !names.length) }
    // The parts that were ordered and that no round has built yet.
    // A round that has stopped builds its parts when it goes on, so nobody else does, which would pay for them twice.
    const held = new Set((await stoppedRounds()).flatMap(one => one.round.parts))
    const due = names.filter(name => !held.has(name) && view.parts.some(part => part.name === name && part.built === box.state.before[name]) && !view.jobs.some(job => job.kind === 'build' && job.part === name))
    if (due.length && left() > 0.005) {
      const offer = await s.ask('offer', { kind: 'round', parts: due, ...bounds() }).catch(error => { wait(error.message); return null })
      if (offer && await start('start', () => ({ offer: offer.offer }))) await follow(true)
    }
    // Where the last step began nothing, it hasn't been looked at yet what is wrong.
    if (await mend()) await follow()
    for (const job of view.jobs) if (['failed', 'cut_off'].includes(job.state) && job.kind === 'build' && !view.parts.find(part => part.name === job.part && part.built !== box.state.before[part.name])) wait(`${job.part} wasn't built: ${job.why}`)
    // Why a round broke off is only said where no part has said it already.
    for (const one of await s.ask('rounds')) if (one.round > box.state.old.round && ['cut_off', 'failed'].includes(one.state) && one.why && !waits.some(said => said.endsWith(one.why.replace(/^[^:]*: /, '')))) wait(one.why)
  }

  /**
   * With `yes`, a line that isn't true is mended within `most`, also where the round would have asked about it. That is
   * one more round at most, and not for a line that was mended already and is still wrong.
   */
  async function mend() {
    if (order.yes !== true || box.state.mend) return false
    await look(); check()
    if (left() <= 0.005 || minutesLeft() <= 0) return false
    // A round that waits for an answer has something of its own kept aside, and building now would pay for that again.
    const latest = (await s.ask('rounds')).filter(one => one.round > box.state.old.round).sort((a, b) => a.round - b.round).at(-1)
    if (latest?.state === 'asking') return false
    // A part that couldn't be built just now isn't ordered from a builder once more.
    const unbuilt = new Set(view.jobs.filter(job => job.kind === 'build' && ['failed', 'cut_off'].includes(job.state)).map(job => job.part))
    const items = await openItems(), due = wrongLines().filter(line => !unbuilt.has(line.part) && !items.some(one => one.anew && isAbout(one, line)))
    if (!due.length) return false
    box.state.mend = true; box.keep()
    const parts = new Set(), answered = new Set()
    for (const line of due) {
      const item = items.find(one => agreedAlready(one) && isAbout(one, line))
      try {
        if (item && !answered.has(item.number)) { answered.add(item.number); await s.do('decide', { number: item.number, answer: buildAnswer(item).letter }) }
        else if (!item && line.part !== '*') await s.do('answer', { part: line.part, line: line.number, text: line.text, mend: true, ...(line.saw ? { saw: line.saw } : {}) })
        else if (!item) continue
      } catch (error) { tell(error.message); continue }
      for (const name of line.part === '*' ? view.names : [line.part]) if (!view.left.has(name)) parts.add(name)
    }
    if (!parts.size) return false
    // Where it can't be done any more, the lines stand in `waits` at the end, and that is all there is to say.
    const offer = await s.ask('offer', { kind: 'round', parts: [...parts], ...bounds() }).catch(error => { tell(error.message); return null })
    if (!offer) return false
    expect(minutesOfOffer(offer))
    return Boolean(await start('start', () => ({ offer: offer.offer })))
  }

  // ---- the end

  /** Puts into `waits` why something that was ordered isn't built. */
  async function explain() {
    if (!s || !box.state.old) return
    const stopped = await stoppedRounds(), held = new Set(stopped.flatMap(one => one.round.parts))
    for (const one of stopped) for (const question of one.questions) wait(question.text)
    for (const one of (await proposals()).filter(asked_)) wait(`What was asked for isn't made: ${one.name}.`)
    const unbuilt = view.names.filter(name => {
      const part = view.parts.find(one => one.name === name)
      return !view.left.has(name) && (!part?.built || dueParts([part]).length > 0 || (held.has(name) && part.built === box.state.before[name]))
    })
    if (!unbuilt.length) return
    const why = (await ownRounds()).reverse().find(one => one.state !== 'done' && one.why && unbuilt.some(name => one.parts.includes(name)))?.why
    // Where a line about the part says it already, once is enough.
    const silent = unbuilt.filter(name => why || !waits.some(said => said.startsWith(`${name} `)))
    if (silent.length) wait(`${listed(silent)} ${silent.length === 1 ? 'isn\'t' : 'aren\'t'} built.${why ? ` ${why}` : ''}`)
  }

  function count() {
    const lines = view.parts.filter(part => view.names.includes(part.name) && !view.left.has(part.name)).flatMap(part => part.lines)
    const yes = lines.filter(line => line.accepted || (line.answer === true && !line.stale)).length, no = lines.filter(line => !line.accepted && line.answer === false && !line.stale).length
    return { true: yes, not_true: no, not_tried: lines.length - yes - no }
  }
  /** With `yes`, each line that is still wrong is left for the owner, once. */
  const stillWrong = () => { if (order?.yes === true) for (const line of wrongLines()) wait(`This still isn't so: "${short(line.text, 200)}"`) }
  function ending(state, sentence) {
    ended = true
    const minutes = box?.state.first ? Math.round((Date.now() - box.state.first) / 6000) / 10 : 0
    stillWrong()
    if (view.unknown) sentence = `${sentence} The cost of ${view.unknown === 1 ? 'one job isn\'t known, so it counts' : `${view.unknown} jobs isn\'t known, so they count`} with all that was allowed for ${view.unknown === 1 ? 'it' : 'them'}.`
    const end = { state, sentence, cost: view.cost, minutes, pushed: box?.state.pushed ?? [], lines: count(), waits }
    if (state === 'right') box.state.end = end
    out({ end })
    return { right: 0, partly: 1 }[state] ?? 2
  }

  let code
  try {
    const file = path.resolve(ctx.args[0])
    order = readOrder(file)
    box = await folderFor(order, [file, ...(ctx.options.answers ? [path.resolve(ctx.options.answers)] : [])])
    listen()
    for (const name of ['app', 'spool', 'tmp']) fs.mkdirSync(path.join(box.here, name), { recursive: true, mode: 0o700 })
    Object.assign(process.env, { CANON_HOME: path.join(box.here, 'app'), CANON_HARBOUR_SPOOL: path.join(box.here, 'spool'), TMPDIR: path.join(box.here, 'tmp') })
    const workspace = path.join(box.here, 'workspace.json')
    // Where the order names neither a target nor a room, every job goes to a computer of the owner's, into a folder of its own.
    const chosen = Object.fromEntries(Object.entries(order.workspace).filter(([, value]) => value != null))
    write(workspace, chosen.target || chosen.room ? chosen : { ...chosen, target: 'cli', room: 'clean' })
    ;({ usedBy } = await load('work', 'money.js'))
    // The owner's relay, one pass after the other for as long as this command runs.
    const { relay } = await load('work', 'relay.js'), said = new Set()
    relaying = (async () => {
      while (!relayOver) {
        await relay(['--spool', path.join(box.here, 'spool'), '--workspace', workspace], { print: row => { if (!said.has(row) && !/^There (are no jobs|is no folder)/.test(row)) { said.add(row); tell(row) } } }).catch(error => tell(error.message))
        await sleep(700)
      }
    })()
    box.state.over = false
    // One that ended right is done: it is said again, and nothing is begun.
    if (box.state.end) { out({ end: box.state.end }); return await close(0) }
    await looking()
    await reading()
    await round(await agreeing())
    await look(); await hand(); await explain()
    box.state.over = true
    stillWrong()
    const parts = view.parts.filter(part => view.names.includes(part.name)), right = !waits.length && !view.left.size && parts.every(allRight)
    now(true)
    const counted = count()
    code = ending(right ? 'right' : box.state.first || box.state.pushed.length ? 'partly' : 'could not begin', right ? (box.state.pushed.length ? `Everything that was ordered is right, and pushed to ${order.branch}.` : 'There was nothing to build, and what was ordered is right.') : `Not everything is right: ${many(counted.not_true, 'line')} ${counted.not_true === 1 ? 'isn\'t' : 'aren\'t'} true, ${counted.not_tried} ${counted.not_tried === 1 ? 'wasn\'t' : 'weren\'t'} tried, and ${many(waits.length, 'thing')} ${waits.length === 1 ? 'waits' : 'wait'}.`)
  } catch (error) {
    let { state, message } = error
    if (!(error instanceof Over)) {
      if (process.env.CANON_DEBUG) console.error(error)
      state = stopping ? 'stopped' : box?.state.first ? 'partly' : 'could not begin'; message = `Something went wrong: ${error.message}`
    }
    for (const one of error.waits ?? []) wait(one)
    if (!error.waits?.length) wait(message)
    try {
      // Harbour is told first, then what is finished is handed over, and all within 50 seconds.
      if (s) { await halt((stopping?.at ?? Date.now()) + 35000); await hand(); await explain() }
    } catch (two) { wait(`While it was ending: ${two.message}`) }
    if (stopping && state !== 'stopped') state = 'stopped'
    if (box) box.state.over = true
    if (order && box) now(true)
    code = ending(state, message)
  }
  return await close(code)

  async function close(code) {
    relayOver = true
    await Promise.race([Promise.allSettled([relaying, s?.end()]), sleep(3000)])
    try { box?.keep() } catch {}
    // Nothing is left to say, so nothing that still waits somewhere may hold up whoever waits for this command.
    setTimeout(() => process.exit(code), 1000).unref()
    return code
  }
}
