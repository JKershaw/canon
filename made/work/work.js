// Work: everything in Asking and doing for one project (canon/app/service.md, canon/app/work.md).
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as claude from './kinds/claude.js'
import * as harbour from './kinds/harbour.js'
import { jobsBack } from './fetched.js'
import { docking } from './dock.js'
import { unknownIn, unknownSays } from './money.js'
import { looks as looksOf } from './look.js'
import { mades } from './made.js'
import { memory } from './memory.js'
import { works as worksOf } from './jobs.js'
import { offers as offersOf } from './offers.js'
import { plans as plansOf } from './plans.js'
import { hiderOf } from './private.js'
import { rounds as roundsOf } from './rounds.js'
import { serving } from './server.js'
import { sharing } from './share.js'
import { verifying as verifyingOf } from './verifying.js'
import { wants as wantsOf } from './wants.js'
import { Refusal, bad, copyTree, filesIn, freePort, hash, isFile, isFolder, isFree, isObject, now, plainError, random, readJson, readText, sleep, temp, words, workerFolder, short, listed } from './util.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const UPDATED = 'Canon was updated, and the version before is still at work here.'
const AFTER = 'Wait until that is finished: the new one takes its place then. `canon stop` ends the work.'
/** A status that says first that the version before is still at work. */
const toldOfUpdate = got => got.sentences?.some(row => row.text.startsWith(UPDATED)) ? got : { ...got, sentences: [{ kind: 'updated', text: `${UPDATED} The new one takes its place when that is finished.`, lines: [] }, ...got.sentences ?? []] }
/** The five kinds of open things, as they are called. */
const KINDS_OF = { wrong: 'Wrong', in_the_way: 'In the way', question: 'A question', better: 'Could be better', wish: 'A wish' }
export const homeOf = given => path.resolve(given || process.env.CANON_HOME || path.join(os.homedir(), '.canon-app'))
/** The version of the package, and with it what its files are, so that an update is noticed in any case. */
export function versionOf() {
  const up = readJson(path.join(HERE, '..', 'package.json'), {})?.version ?? '0', all = ['work', 'keeper', 'window', 'picture', 'workbench'].map(name => name === 'work' ? HERE : path.join(HERE, '..', name)).filter(isFolder).flatMap(folder => filesIn(folder, name => /(^|\/)(node_modules|examples|fonts)$/.test(name)).map(name => `${name} ${hash(fs.readFileSync(path.join(folder, name)))}`))
  return `${up}-${hash(all.join('\n')).slice(0, 12)}`
}
const minutes = (name, otherwise) => { const n = Number(process.env[name]); return process.env[name] !== undefined && Number.isFinite(n) && n >= 0 ? n * 60000 : otherwise }

export async function service({ keeper: k, place, home, shelf, window: folders, port, branch = null, example = null, version = null, leave: gone = null } = {}) {
  void shelf
  if (!k?.ask) throw bad('Work needs the Keeper of this project.', 'Give it as `keeper`.')
  const at = k.place ?? path.resolve(place), base = homeOf(home), mem = memory(base, at, branch), listeners = new Set(), running = new Set(), waits = new Set(), stays = !process.versions.webcontainer
  let outdated = false, timer = null, server = null, ended = false, word = null, lastUse = Date.now(), leaving = false, beat = null, address = null
  // Every job that is begun here is noted as begun here: one that comes with git is somebody else's.
  const under = k; k = Object.assign(Object.create(under), { ask: async (name, ...input) => { const got = await under.ask(name, ...input); return name === 'tickets' && Array.isArray(got) ? got.map(one => ({ ...one, lines: one.lines.map(({ page, line, text, answer = null, saw }) => ({ page, line, text, answer, saw })) })) : got }, begin: async (...input) => { const made_ = await under.begin(...input); mem.set('mine', made_.number, { here: true }); return made_ } })
  // Whoever tries a line can have been told what a ticket says, and git gets what they saw.
  const unquoted = async rows => { const hide = await hiderOf(ctx.looks); return rows.map(row => typeof row?.saw === 'string' ? { ...row, saw: hide(row.saw) } : row) }
  Object.assign(k, {
    tried: async (number, answers, ...rest) => under.tried(number, Array.isArray(answers) ? await unquoted(answers) : answers, ...rest),
    do: async (name, input, ...rest) => under.do(name, name === 'answer' && input ? (await unquoted([input]))[0] : input, ...rest)
  })
  const ctx = { k, place: at, mem, how: claude.HOW, stays, times: { beat: 1000, turn: minutes('CANON_TURN_MINUTES', 120 * 60000), retry: minutes('CANON_RETRY_MINUTES', 60000), patience: minutes('CANON_PATIENCE_MINUTES', 6 * 3600000), offer: minutes('CANON_OFFER_MINUTES', 3600000) }, get leaving() { return leaving } }

  // ---- news
  const flush = () => { timer = null; const list = [...waits]; waits.clear(); if (list.length) for (const f of [...listeners]) try { f(list) } catch (error) { console.error(error) } }
  let told = 0
  ctx.tell = names => { for (const name of names) waits.add(name); if (timer || !listeners.size) return; timer = setTimeout(() => { told = Date.now(); flush() }, Math.max(10, 250 - (Date.now() - told))); timer.unref?.() }
  const endNews = k.news(names => { ctx.tell(names); if (names.includes('project') && !k.looking && !leaving) ctx.works?.throwAway().catch(() => {}) })
  ctx.idle = () => { lastUse = Date.now() }
  ctx.background = promise => { running.add(promise); promise.catch(error => { if (process.env.CANON_DEBUG) console.error(error); ctx.message(`Something went wrong: ${error.message}`) }).finally(() => { running.delete(promise); ctx.idle() }) }
  ctx.keepAside = folder => { const to = temp('light'); copyTree(folder, to); return to }
  /** A message from the computer, if this person wants that and no window is open that says it. */
  ctx.message = text => { (async () => { const { messages } = await k.ask('settings'); if (!messages || server?.windows() || leaving) return; const said = String(text).slice(0, 400); if (process.platform === 'darwin') spawn('osascript', ['-e', 'on run argv', '-e', 'display notification (item 1 of argv) with title "Canon"', '-e', 'end run', said], { stdio: 'ignore' }).on('error', () => {}); else if (process.platform === 'linux') spawn('notify-send', ['Canon', said], { stdio: 'ignore' }).on('error', () => {}) })().catch(() => {}) }

  ctx.budgetSince = () => readJson(path.join(base, 'places.json'), {})?.[at]?.budget?.since ?? null
  ctx.looks = looksOf(ctx); ctx.docking = docking(ctx); ctx.made = mades(ctx); ctx.works = worksOf(ctx); ctx.wants = wantsOf(ctx); ctx.plans = plansOf(ctx); ctx.tests = verifyingOf(ctx); ctx.rounds = roundsOf(ctx)
  const { looks, made, works, wants, rounds } = ctx, offers = offersOf(ctx); ctx.offers = offers
  /** What follows from every answer: what was said is settled, tickets are told, rounds go on. */
  ctx.after = async () => { if (k.looking || leaving) return; await works.throwAway().catch(() => {}); await cameTrue().catch(() => {}); await wants.settle().catch(() => {}); await rounds.answered().catch(() => {}); await wants.tell(); ctx.tell(['status', 'decide', 'tickets', 'said', 'proposed']) }
  /** A proposal that is being made, and whose lines have all been tried and are true by now, is made. */
  async function cameTrue() {
    const waiting = looks.known('proposals.json', []).filter(one => one.state === 'making')
    if (!waiting.length || rounds.going() || rounds.queued() || rounds.starting()) return
    const l = await looks.look(), lines = l.parts.flatMap(part => part.lines)
    if (l.jobs.some(job => ['build', 'check'].includes(job.kind) && ['running', 'waiting'].includes(job.state))) return
    for (const one of waiting) {
      const own = one.lines.filter(line => line.out == null && line.text !== null && line.was !== line.text && !line.same)
      if (own.length && own.every(at => lines.some(line => line.page === at.page && line.text === at.text && line.answer === true && !line.stale && !line.unmade))) await k.proposal(one.number, { state: 'made' })
    }
  }
  ctx.trialReady = async (number, builds) => {
    const l = await looks.look(), part = l.jobs.find(job => job.number === builds[0])?.part ?? null
    // Whoever has it built to try it has agreed to starting it.
    const { address: where, printed } = await made.trial(number, builds, part, ['trust']); await k.proposal(number, { beside: where, ...(where ? {} : { why: `It has no address of its own. It printed: ${printed.slice(0, 400)}` }) }); ctx.tell(['proposed']); return where
  }

  // ---- another project
  const own = async input => { if (!isObject(input) || !words(input.place)) return true; const { place: other } = input; if (other === at) return true; try { return fs.realpathSync(path.resolve(other)) === fs.realpathSync(at) } catch { return false } }
  async function elsewhere(way, name, input) { const { place: other, ...rest } = input, there = await launch({ place: other, home: base }); try { return await there[way](name, rest) } finally { there.end() } }

  // ---- asking
  const asks = {
    offer: input => offers.offer(input),
    async status(input) {
      const got = await k.ask('status', input), l = rounds.going(), going = (await k.ask('jobs')), away = Array.isArray(going) ? going.map(there).filter(job => job.elsewhere) : []
      // What is being worked on elsewhere is said to be there.
      const where = text => away.length ? text.replace(/ is being worked on\./, ` is being worked on at another computer${away[0].why.replace(/^It goes on at another computer/, '')}`) : text
      const one = away.length ? { ...got, sentences: got.sentences?.map(row => ({ ...row, text: where(row.text) })), next: got.next && { ...got.next, text: where(got.next.text) } } : got
      // What somebody has to know or do, and what nobody else says.
      const more = k.looking ? [] : [...wants.byHandSince(), ...leftToRead()]
      let sentences = one.sentences?.map(row => ({ ...row, text: seenBy(got, row.text) }))
      if (typeof got.left === 'number' && !k.looking && !input.page) { const none = unknownSays(unknownIn((await k.ask('jobs')) ?? [], ctx.budgetSince())); if (none) more.push(none) }
      if (more.length && !input.page) sentences = [...sentences ?? [], ...more.map(text => ({ kind: 'to_know', text, lines: [] }))]
      const out = { ...one, ...(sentences ? { sentences } : {}) }
      return { ...(outdated && busy() ? toldOfUpdate(out) : out), stays, ...(l ? { round: l.S.round } : {}), ...(rounds.queued() ? { queued: rounds.queued() } : {}) } },
    async proposed(input) { const { unquoted: without, ...about } = input ?? {}, got = await k.ask('proposed', about); return Array.isArray(got) ? Promise.all(got.map(one => shown(one, without))) : got },
    async jobs(input) { const list = await k.ask('jobs', input); return Array.isArray(list) ? list.map(there) : list },
    async job(input) { const got = await k.ask('job', input), one = got.job ? { ...got, job: there(got.job) } : got, live = works.files(input.number); return live ? { ...one, files: live } : one },
    async decide(input) { const got = shaped(await k.ask('decide', input)), one = { ...got, ...(got.list ? { list: got.list.map(complete) } : {}), ...(Array.isArray(got.waits) ? { waits: got.waits.map(complete) } : {}) }, more = k.looking ? [] : [...wants.byHandSince(), ...leftToRead(), ...wants.settledSince(), ...await carriedOver()]; return more.length ? { ...one, happened: [...more, ...one.happened ?? []] } : one },
    async rounds() { return k.ask('rounds') },
  }
  /** Things that were said, and that there was no money or time to read. */
  function leftToRead() { const n = wants.saidNow().filter(one => one.state === 'waiting' && one.left).length; return n ? [`${n} ${n === 1 ? 'thing that you said is' : 'things that you said are'} still to be read. ${n === 1 ? 'It is' : 'They are'} kept under wishes, and can be taken up there.`] : [] }
  /** "The owner saw" only where the owner did see it. */
  function seenBy(status, text) {
    if (!text?.includes('The owner saw')) return text
    const checkers = (status.parts ?? []).some(part => (part.lines ?? []).some(line => line.saw && text.includes(String(line.saw).replace(/[.!?]$/, '').slice(0, 60)) && line.by === 'person' && looks.sawBy(part.name, line) === 'a checker'))
    return checkers ? text.replaceAll('The owner saw', 'Whoever tried it saw') : text
  }
  /** Every question says its kind, has a recommendation, and says what happens if nobody answers. */
  function complete(one) {
    if (!isObject(one) || !one.text || (one.state && !['open', 'later'].includes(one.state))) return one
    const answers = one.answers ?? []
    let { recommended, reason, continues } = one
    if (!recommended && answers.length) {
      const build = one.kind === 'not_true' && answers.find(row => row.does === 'build'), harmless = answers.find(row => !row.changes?.length && !['build', 'change', 'use'].includes(row.does))
      recommended = (build || harmless || answers[0]).letter
      reason = build ? 'The page says so, and the software was seen not to do it.' : harmless ? 'It changes no page and costs nothing, and nothing that was seen speaks against it.' : 'Nothing that is known speaks for another one.'
    }
    continues ??= 'Everything else goes on, and this stays as it is.'
    const taken = one.by_itself && answers.some(row => row.letter === one.recommended && !row.changes?.length && !['build', 'change', 'use'].includes(row.does))
    if (!/Canon (takes|doesn't take|never takes)/.test(continues)) continues = `${continues} ${taken ? `Without an answer by ${one.by_itself}, Canon takes what it recommends.` : 'Canon doesn\'t take what it recommends by itself.'}`
    const kind = KINDS_OF[one.sort]
    return { ...one, recommended, reason, continues, ...(kind && !one.text.startsWith(`${kind}: `) ? { text: `${kind}: ${one.text}` } : {}) }
  }
  /** A proposal as somebody reads it before the yes: what would be different, how much it is, and who asked. */
  async function shown(one, without = false) {
    const open = ['waits', 'beside'].includes(one.state)
    const tickets = one.from?.kind === 'tickets' ? looks.known('tickets.json', []) : [], said = one.from?.kind === 'said' ? wants.saidNow() : []
    const who = new Map(), asked = line => [line.for ?? []].flat().map(id => {
      const ticket = tickets.find(row => String(row.id) === String(id)), thing = said.find(row => row.number === id)
      const row = ticket ? { by: String(ticket.id), words: short([ticket.title, ticket.text].filter(Boolean).join(': '), 200) } : thing ? { by: 'you', words: short(thing.text, 200) } : null
      // For a copy to show it stays who asked, and not in which words.
      const is = row && without ? { by: ticket ? row.by : 'somebody', words: null } : row
      if (is) who.set(`${is.by}\n${is.words}`, is)
      return is
    }).filter(Boolean)
    const lines = one.lines.map(line => { const own = asked(line); return { ...line, ...(own.length ? { asked: own } : one.from?.kind === 'pages' && one.from.name ? { asked: [{ by: one.from.name, words: null }] } : {}) } })
    if ((!open || k.looking) && !without) return { ...one, lines }
    const { parts, dollars } = open && !k.looking ? await offers.outlook(one.number).catch(() => ({ parts: null, dollars: one.dollars })) : { parts: null, dollars: one.dollars }
    const fresh = lines.filter(line => line.was === null && line.text !== null), differ = lines.filter(line => line.was !== null && line.text !== null && line.was !== line.text), gone = lines.filter(line => line.text === null)
    const quote = list => list.slice(0, 3).map(line => `"${short(line.text ?? line.was, 100)}"`).join(', ')
    // Whoever read a ticket or a remark wrote the name and what it is about, and can have said it in the same words.
    const theirs = without && (['tickets', 'said'].includes(one.from?.kind) || who.size > 0), asking = [...who.values()].map(row => row.by).filter(by => by !== 'somebody')
    const name = !theirs ? one.name : asking.length ? `What ${listed(asking)} ${asking.length === 1 ? 'asks' : 'ask'} for` : 'Something that somebody said'
    const about = (theirs ? null : one.about) ?? [fresh.length ? `New would be: ${quote(fresh)}.` : null, differ.length ? `Different would be: ${quote(differ)}.` : null, gone.length ? `Gone would be: ${quote(gone)}.` : null].filter(Boolean).join(' ')
    const suggests = lines.length > 20 ? 'So many lines would change that it is worth having somebody look for contradictions first.' : null
    const size = `${lines.length} ${lines.length === 1 ? 'line' : 'lines'}${parts ? ` in ${parts.length} ${parts.length === 1 ? 'part' : 'parts'}` : ''}.`
    const by = [...who.values()].slice(0, 12).map(row => row.words === null ? row.by : `${row.by}: "${row.words}"`).join(without ? ', ' : '; ')
    return { ...one, name, lines, dollars: dollars ?? one.dollars, parts, suggests, about: [about, size, suggests, by ? `Asked for by ${by}.` : null].filter(Boolean).join(' ') }
  }
  /** What a question is about is { part, page, line, text }, with the line's number as `line` and its words as `text`. */
  function shaped(value) {
    if (Array.isArray(value)) return value.map(shaped)
    if (!isObject(value)) return value
    return Object.fromEntries(Object.entries(value).map(([name, one]) => [name, name === 'about' && Array.isArray(one) ? one.map(at => !isObject(at) || at.page === undefined ? at : { part: at.part ?? null, page: at.page, line: at.number ?? (typeof at.line === 'number' ? at.line : null), text: typeof at.line === 'string' ? at.line : at.text ?? null }) : shaped(one)]))
  }
  /** What somebody had accepted, and was seen again in a new build: the app says that the answer was carried over. */
  async function carriedOver() {
    const { parts = [] } = await k.ask('status'), since = Date.parse(mem.all.looked ?? 0) || 0, out = []
    for (const part of parts) for (const line of part.lines ?? []) {
      if (!line.accepted || line.carried == null) continue
      const rows = looks.answers(part.name).filter(row => row.line === line.text && row.page === line.page), seen = rows.findLast(row => row.check != null)
      if (seen && seen.answer !== true && seen.build !== line.carried && Date.parse(seen.when) > since) out.push(`"${short(line.text, 120)}" was tried again in build ${seen.build} and seen as before, so what you accepted is carried over.`)
    }
    return out
  }
  /** A job that goes on at another computer is shown as that, with when it began. */
  function there(job) { return job && ['running', 'waiting'].includes(job.state) && !works.ours(job.number) ? { ...job, elsewhere: true, why: `It goes on at another computer${job.started ? `, since ${new Date(job.started).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}.${job.harbour && job.state === 'waiting' && job.why ? ` ${job.why}` : ''}` } : job }
  const HANDED = { ask: ['offer', 'job'], do: ['start', 'say', 'stop', 'seen'] }
  const mustBeCurrent = () => { if (outdated && busy()) throw new Refusal('busy', UPDATED, AFTER) }
  const guard = async f => { if (ended) throw new Refusal('failed', 'This project was closed.', 'Open it again.'); lastUse = Date.now(); try { return await f() } catch (error) { if (process.env.CANON_DEBUG && !error.next) console.error(error); throw error.next ? error : Object.assign(new Refusal('failed', `Something went wrong: ${error.message}`, 'Try it again.'), { cause: error }) } }
  const inputOf = input => { if (input == null) return {}; if (!isObject(input)) throw bad('What goes with it is an object.', 'Leave it out if there is nothing.'); return input }
  const ask = (name, given) => guard(async () => { const input = inputOf(given); if (HANDED.ask.includes(name) && !await own(input)) return elsewhere('ask', name, input); if (name === 'offer') mustBeCurrent(); if (Object.hasOwn(asks, name)) { const { place: _, ...rest } = input; return asks[name](rest) } return k.ask(name, input) })

  // ---- doing
  const mustWrite = () => { if (k.looking) throw new Refusal('looking', 'This project is only for looking.', 'Make a copy of your own first.') }
  const dos = {
    start: input => offers.start(input),
    async say(input) {
      mustWrite()
      if (input.number != null) { const one = wants.saidNow().find(one => one.number === Number(input.number)); if (!one) throw new Refusal('not_found', `Nothing was said under the number ${input.number}.`, 'Look at what was kept.'); if (!['settled', 'waiting'].includes(input.state)) throw bad('What was said can only be called `settled`.', 'Give that as `state`.'); await wants.changeSaid(all => all.map(row => row.number === one.number ? { ...row, state: input.state, settled: null } : row)); return { number: one.number } }
      if (!words(input.text)) throw bad('Nothing was said yet.', 'Write down what is wrong, or what you would like.')
      if (!input.later) throw new Refusal('cost', 'To have it read now costs money.', 'Ask for an offer of the kind `say`, or keep it with `later: true`.', await offers.offer({ kind: 'say', text: input.text, picture: input.picture }).then(({ usual, dollars, minutes, offer }) => ({ usual, dollars, minutes, offer })))
      const [number] = await wants.keep([{ text: input.text, picture: input.picture ? offers.picture.small(input.picture) : null, state: 'waiting' }]); return { number }
    },
    take: input => offers.take(input), make: input => offers.make(input),
    async stop(input) {
      const list = input.number != null ? [Number(input.number)] : null, mine = await rounds.stop(list), out = await works.stop(list ? [...new Set([...list, ...mine])].filter((n, i) => i === 0 || works.live.has(n)) : null).catch(error => { if (mine.length) return { stopped: [], asked: [] }; throw error })
      // Stopping everything ends what goes on behind as well.
      if (input.number == null) await ctx.tests.haltAll()
      if (!input.app) return out
      word = random(24); await k.places({ word }); setTimeout(() => { end().then(() => gone?.()) }, 100); return out
    },
    async refuse(input) { mustWrite(); const l = await looks.look(), job = l.jobs.find(job => job.number === Number(input.number)), saved = mem.get('jobs', input.number)?.saved; if (!job?.harbour || !saved) throw new Refusal('not_found', `Job ${input.number} isn't one at Harbour that waits.`, 'Look at `canon link`.'); const { refused } = harbour.refuse(path.join(saved.spool, saved.job), job.harbour); await k.job(job.number, { harbour: harbour.stateOf(path.join(saved.spool, saved.job), { ...job.harbour, dispatch_id: null }), state: 'waiting', why: 'The owner refused the link. It waits for another one.' }); ctx.tell(['jobs', 'job']); return { number: job.number, refused } },
    verify: input => offers.verify(input),
    dock: input => ctx.docking.dock(input),
    open: input => made.opens(input), close: input => made.close(input),
    share: input => sharing({ ask, place: at, looks, window: folders ?? defaults() })(input),
    async visit(input) { if (!words(input.place)) throw bad('It isn\'t said which project.', 'Give its folder or address.'); const there = await launch({ place: input.place, branch: input.branch, home: base }); there.end(); return { address: there.address } },
    choose,
    async decide(input) {
      const item = looks.known('decide.json', []).find(one => one.number === Number(input.number)), out = await k.do('decide', item?.kind === 'round' ? { ...input, agreed: [...input.agreed ?? [], 'replace'] } : input)
      if (item?.kind === 'round' && out?.does === 'use') { const S = mem.get('rounds', String(item.round)); for (const number of Object.values(S?.place ?? {})) works.became(number, { used: true, why: null }); if (S?.proposal != null) await k.proposal(S.proposal, { state: 'made', round: item.round }) }
      // Who chose to have it made anew has that with the next build.
      if (item?.anew && out?.does === 'build') { const l = await looks.look(), last = Math.max(0, ...l.jobs.map(job => job.number)); for (const part of item.anew) mem.set('anew', part, { after: last }) }
      if (item?.tickets && (out?.answer !== undefined || out?.state === 'dropped')) await wants.chosen(Number(input.number), out.state === 'dropped' ? null : out.answer)
      await ctx.after(); return out
    },
    async looked(input) { const out = await k.do('looked', input); mem.all.looked = now(); mem.save(); return out },
  }
  const doing = (name, given) => guard(async () => {
    const input = inputOf(given); if (HANDED.do.includes(name) && !await own(input)) return elsewhere('do', name, input)
    if (['start', 'say', 'make', 'take', 'refuse'].includes(name)) mustBeCurrent()
    if (Object.hasOwn(dos, name)) {
      const { place: _, ...rest } = input, got = await dos[name](name === 'visit' ? input : rest)
      if (got?.jobs?.length) await works.sent(got.jobs)
      return got
    }
    if (name === 'propose') return propose(input)
    // What is open is started again from what is in use then.
    const out = await k.do(name, HANDED.do.includes(name) ? (({ place: _, ...rest }) => rest)(input) : input)
    if (['answer', 'unpropose', 'use', 'save', 'same'].includes(name)) ctx.background(ctx.after())
    return out
  })
  /** A second proposal from the same pages elsewhere takes the place of the first one, while that one waits. */
  async function propose(input) {
    const place_ = words(input.pages) ?? (input.from?.kind === 'pages' ? words(input.from.name) : null)
    const before = input.number == null && place_ ? looks.known('proposals.json', []).filter(one => one.state === 'waits' && one.from?.kind === 'pages' && one.from.name === place_) : []
    const out = await k.do('propose', input)
    for (const one of before) if (one.number !== out.number) await k.do('unpropose', { number: one.number, why: `Proposal ${out.number} is newer, comes from the same place, and takes its place.` }).catch(() => {})
    return out
  }
  const defaults = () => ['window', 'picture', 'workbench'].map(name => path.join(HERE, '..', name)).filter(isFolder)
  const news = f => { listeners.add(f); return () => listeners.delete(f) }

  // ---- beginning and ending
  if (!k.looking) { await made.sweep(); await works.confirm().catch(() => {}); const back = await works.sweep(), rest = await rounds.sweep(back); await works.throwAway().catch(() => {}); if (rest.length) ctx.background(jobsBack(ctx, rest)); for (const one of looks.known('proposals.json', [])) if (one.beside) await k.proposal(one.number, { beside: null }).catch(() => {}); ctx.background(ctx.after()) }
  /** What Canon may answer by itself when nobody has said anything until that day. */
  async function alone() { const today = new Date().toLocaleDateString('sv'); for (const one of looks.known('decide.json', [])) if (one.state === 'open' && one.by_itself && one.by_itself <= today && one.recommended) { const chosen = one.answers?.find(row => row.letter === one.recommended); if (chosen && !chosen.changes?.length && !['build', 'change', 'use'].includes(chosen.does)) await k.do('decide', { number: one.number, answer: one.recommended }).catch(() => {}) } }
  if (!k.looking) await alone().catch(() => {})
  const busy = () => works.going() > 0 || Boolean(rounds.going()) || running.size > 0 || rounds.queued() > 0 || rounds.starting()
  async function end() {
    if (ended) return; leaving = true; clearInterval(beat); clearTimeout(timer)
    const round = rounds.going(); rounds.leave(); await ctx.tests.endAll().catch(() => {}); await ctx.docking.end().catch(() => {}); await works.endAll().catch(() => {}); await Promise.race([Promise.allSettled([...running, round?.over]), sleep(8000)])
    // One whose jobs all go to the spool stays as it is, and goes on when the app is started again.
    if (round && !['done', 'failed', 'stopped', 'asking', 'cut_off'].includes(round.S.state) && !(rounds.away(round.S) && !round.S.stopped)) { round.S.state = 'cut_off'; mem.save(); if (![...round.numbers].some(n => mem.get('jobs', n)?.saved)) await k.round({ round: round.S.round, state: 'cut_off', why: 'The app was ended while it was going on. What is finished is kept, and it can go on from there.' }).catch(() => {}) }
    await made.end(); ended = true; endNews(); listeners.clear(); await server?.end()
  }
  const s = { ask, do: doing, news, end, busy }
  if (folders) {
    const places = await k.places({}) ?? {}; word = places.word ?? random(24); if (!places.word) await k.places({ word })
    const all = folders.filter(isFolder); server = serving({ folders: all, example, version: version ??= versionOf(), word: () => word, calls: { ask, do: doing, news, touch: () => { lastUse = Date.now() }, file: async name => k.file ? k.file(name) : (() => { const file = looks.file(...name.split('/')); return isFile(file) ? fs.readFileSync(file) : null })(), here: () => ({ place: at, branch, version, busy: busy(), pid: process.pid }), async leave() { if (busy() || ctx.tests.planting()) { outdated = true; ctx.tell(['status']); return { left: false } }; setTimeout(() => { end().then(() => gone?.()) }, 50); return { left: true } } } })
    // Each branch has an address of its own, which it remembers for itself.
    const wanted = Number(port ?? process.env.PORT ?? mem.all.port ?? (branch ? null : places.app)) || null; let got = null, moved = null
    if (wanted && await isFree(wanted)) got = await server.listen(wanted).catch(() => null)
    if (got === null) { if (wanted) moved = `Something else is using ${wanted}, the port that this project had. It has another one now.`; for (let i = 0; got === null && i < 20; i++) { const next = i < 10 ? 20000 + Math.floor(Math.random() * 29000) : await freePort(); if (await isFree(next)) got = await server.listen(next).catch(() => null) } }
    if (got === null) throw new Refusal('failed', 'No port is free on this computer.', 'End something else, and try it again.')
    mem.all.port = got; mem.save()
    if (!branch && places.app !== got) await k.places({ app: got })
    address = `http://localhost:${got}/#${word}`; s.address = address; Object.defineProperty(s, 'word', { get: () => word }); if (moved) s.moved = moved
  }
  // Now and then it looks whether anybody still needs it, and whether Harbour has confirmed a Stop.
  const rest = minutes('CANON_IDLE_MINUTES', 10 * 60000); let days = new Date().getDate()
  beat = setInterval(() => { if (!k.looking) works.confirm().catch(() => {}); if (new Date().getDate() !== days) { days = new Date().getDate(); if (!k.looking) alone().catch(() => {}) } if (busy() || ctx.tests.planting() || server?.windows() || made.count()) lastUse = Date.now(); else if (gone && Date.now() - lastUse >= rest) end().then(() => gone()) }, 1000); if (!gone) beat.unref()
  s.version = version
  return s
}

/** The computer's own window for choosing a folder. */
async function choose() {
  const tries = process.platform === 'darwin' ? [['osascript', ['-e', 'POSIX path of (choose folder with prompt "Choose a project")']]] : [['zenity', ['--file-selection', '--directory']], ['kdialog', ['--getexistingdirectory']]]
  for (const [program, args] of tries) {
    const end = await new Promise(done => { let out = '', err = ''; const child = spawn(program, args, { stdio: ['ignore', 'pipe', 'pipe'] }); child.stdout.on('data', part => { out += part }); child.stderr.on('data', part => { err += part }); child.on('error', () => done(null)).on('close', code => done({ code, out: out.trim(), err })) })
    if (!end) continue
    if (end.code === 0 && end.out) return { place: end.out.replace(/(.)\/$/, '$1') }
    if (/-128|cancel/i.test(end.err) || (end.code === 1 && !end.err.trim())) return { place: null }
  }
  throw new Refusal('not_found', 'This computer has no window for choosing a folder.', 'Type where the folder is.')
}

// ---- finding one that is running

const alive = pid => { try { process.kill(pid, 0); return true } catch (error) { return error.code === 'EPERM' } }
const samePlace = (a, b) => { if (a === b) return true; try { return fs.realpathSync(a) === fs.realpathSync(b) } catch { return false } }
export const runningAt = home => path.join(homeOf(home), 'running')
export function runningNow(home) { let names = []; try { names = fs.readdirSync(runningAt(home)) } catch {} return names.filter(name => name.endsWith('.json')).map(name => readJson(path.join(runningAt(home), name))).filter(one => isObject(one) && one.address && alive(one.pid)) }

/** Asking and doing over the network. */
function over({ address, word, version, branch }) {
  const base = address.split('#')[0], ends = new Set()
  const send = async (way, input) => {
    const from = ['do/start', 'do/say', 'do/make', 'do/take', 'ask/offer'].includes(way) ? workerFolder(input?.place ?? process.cwd()) : null
    if (from) input = { ...input, from_worker: from }
    let response, value; try { response = await fetch(base + way, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Canon': word }, body: JSON.stringify(input ?? {}) }); value = await response.json() } catch (error) { throw new Refusal('failed', `Canon isn't answering, so nobody knows whether that was done: ${error.message}`, 'Try it again.') }
    if (!response.ok) { const { code, message, next, ...more } = value?.error ?? {}; throw new Refusal(code ?? 'failed', message ?? `It answered ${response.status}.`, next, more) }
    return value
  }
  return { address, version, branch, send, ask: (name, input) => send(`ask/${name}`, input), do: (name, input) => send(`do/${name}`, input), end() { for (const one of ends) one.abort(); ends.clear() },
    news(f) {
      const stop = new AbortController(); ends.add(stop)
      ;(async () => { while (!stop.signal.aborted) { try { const response = await fetch(base + 'news', { headers: { 'X-Canon': word }, signal: stop.signal }); if (!response.ok) return; let rest = ''; for await (const part of response.body.pipeThrough(new TextDecoderStream())) { rest += part; const rows = rest.split('\n'); rest = rows.pop(); for (const row of rows) if (row.startsWith('data: ')) f(JSON.parse(row.slice(6))) } } catch {} if (!stop.signal.aborted) await sleep(500) } })()
      return () => { stop.abort(); ends.delete(stop) }
    } }
}
/** The same three functions for a service that is running already, or null. One of another version is ended, unless it has work going on. */
export async function find({ place, branch = null, home } = {}) {
  const at = /^(https?:|git@)/.test(String(place)) ? place : path.resolve(String(place ?? process.cwd())), one = runningNow(home).find(one => samePlace(one.place, at) || one.asked === at ? (one.branch ?? null) === (branch ?? null) : false)
  if (!one) return null
  const there = over(one); let here
  try { here = await (await fetch(`${one.address.split('#')[0]}here`, { headers: { 'X-Canon': one.word }, signal: AbortSignal.timeout(5000) })).json() } catch { return null }
  if (!here?.version) return null
  if (here.version !== versionOf()) {
    const { left } = await there.send('leave')
    if (left) { for (let i = 0; i < 100 && alive(one.pid) && runningNow(home).some(other => other.pid === one.pid); i++) await sleep(100); return null }
    const old = there.do, asked = there.ask, no = () => Promise.reject(new Refusal('busy', UPDATED, AFTER))
    there.do = (name, input) => name === 'stop' ? old(name, input) : no()
    there.ask = async (name, input) => name === 'offer' ? no() : name === 'status' ? toldOfUpdate(await asked(name, input)) : asked(name, input)
    there.old = true
  }
  return there
}
/** Finds the one for this project, or starts it in the background and waits for it. */
export async function launch({ place, branch = null, home } = {}) {
  const there = await find({ place, branch, home }); if (there) return there
  // The app starts in another folder than the command, so what is named from the command's folder is named in full.
  if (!/^(https?:|git@)/.test(place)) place = path.resolve(place)
  if (!/^(https?:|git@)/.test(place) && !isFolder(place)) throw new Refusal('not_found', `There is no folder ${place}.`, 'Look at the list of projects.')
  const log = path.join(temp('app'), 'app.log'), out = fs.openSync(log, 'a', 0o600), { PORT, CANON_WORKER, ...env } = process.env
  for (const name of ['CANON_SHELF', 'CANON_HARBOUR_SPOOL']) if (env[name]) env[name] = path.resolve(env[name])
  const child = spawn(process.execPath, [path.join(HERE, 'app.js'), place, ...(branch ? [branch] : [])], { detached: true, stdio: ['ignore', out, out], cwd: os.homedir(), env: { ...env, ...(CANON_WORKER ? { CANON_WORKER } : {}), CANON_HOME: homeOf(home) } }); fs.closeSync(out); let code = null; child.on('exit', n => { code = n ?? 1 }).on('error', () => { code = 1 }); child.unref()
  for (let i = 0; i < 600; i++) { await sleep(100); const one = await find({ place, branch, home }).catch(() => null); if (one) { fs.rmSync(path.dirname(log), { recursive: true, force: true }); return one } if (code) break }
  const said = readText(log)?.trim().split('\n').slice(0, 6).join(' '); fs.rmSync(path.dirname(log), { recursive: true, force: true })
  throw new Refusal('failed', said || 'The app for this project couldn\'t be started.', 'Start it there with `canon`, and look at what it says.')
}
export { plainError, spawnSync }
