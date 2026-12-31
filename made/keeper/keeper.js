// The Keeper: looks after the files of a project and knows how it stands (canon/app/keeper.md). It starts no AI, has no
// window, and asks nobody anything.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Refusal, isObject, hash, now } from './util.js'
import { isFolder, stat, readJson, writeWhole } from './store.js'
import { openCore, placeOf, perhaps } from './core.js'
import { changing } from './change.js'
import { using } from './use.js'
import { asks as asksOf } from './asks.js'
import { dos as dosOf } from './dos.js'
import { calls as callsOf } from './calls.js'
import { testsOf } from './verified.js'
import { dockedWith } from './docked.js'

const ALWAYS = ['standing', 'status', 'review', 'compare', 'projects']
/** Whose answers a changed file can change. */
const TELLS = [
  [/^canon\//, ['project', 'matters', 'find', 'versions', 'changes', 'packs', 'bench', 'proposed', 'tickets', 'decide', 'stocks', 'folders']],
  [/^\.canon\/answers\.json/, ['project', 'matters', 'decide', 'tickets', 'stocks', 'proposed']], [/^\.canon\/matters\.json/, ['matters', 'project']], [/^\.canon\/stocks\.json/, ['stocks', 'matters']],
  [/^\.canon\/decide\.json/, ['decide', 'project']], [/^\.canon\/decided\.json/, ['decide', 'project']], [/^\.canon\/rounds\.json/, ['rounds']], [/^\.canon\/light\//, ['bench', 'project']],
  [/^\.canon\/proposals\.json/, ['proposed', 'tickets']], [/^\.canon\/tickets\.json/, ['tickets', 'decide']], [/^\.canon\/said\.json/, ['said', 'decide']], [/^\.canon\/ideas\.json/, ['ideas']],
  [/^\.canon\/verify\//, ['verified', 'status', 'project', 'matters', 'decide']],
  [/^canon\/docking\//, ['docked', 'project', 'standing', 'status', 'projects']],
  [/^\.canon\/builds\//, ['jobs', 'job', 'costs', 'project', 'packs', 'proposed', 'decide', 'explained', 'changes']],
]

export async function keeper(options = {}) {
  const core = await openCore(isObject(options) ? options : { place: options })
  const change = changing(core), use = using(core, change), asks = asksOf(core), dos = dosOf(core, change, use, asks), tests = testsOf(core, change), calls = callsOf(core, change, use, asks, tests), docked = dockedWith(core, change)
  asks.table.docked = docked.table.docked; dos.table.settle = docked.table.settle
  asks.table.verified = tests.answer
  // What was cut off in the middle is cleared up before anything is read.
  if (!core.looking) await core.read()
  // The newest is fetched when it is opened. If it can't be had, whoever asks for something hears why.
  else await core.read().catch(() => {})
  // Nothing is new when a project is opened for the first time.
  if (!isObject(core.aboutMe()?.seen?.pages)) await perhaps(async () => { const v = await core.current().catch(() => null); if (v?.d.first) { const seen = await core.seenNow(v); await core.me.noteProject(core.place, core.branch, old => isObject(old.seen?.pages) ? null : { seen }) } })

  // A page that was changed while nothing was open is found now. Looking changes nothing in the project, so what is
  // found waits with the person until something is written there.
  const lastSeen = path.join(core.home, 'last-pages', `${hash(core.place).slice(0, 24)}.json`)
  async function findChanged() {
    if (core.looking) return
    await perhaps(async () => {
      const v = await core.current(), pages = v.d.pages
      if (core.past.all().length || isFolder(core.at('.canon'))) return core.past.note(core.past.changed(pages))
      const before = readJson(lastSeen, null)
      const differs = Boolean(before?.pages) && (Object.keys(before.pages).length !== pages.size || [...pages.values()].some(page => before.pages[page.id] !== page.text))
      // Two versions are known now, and both are kept.
      if (differs) { core.past.note(new Map(Object.entries(before.pages)), before.when); core.past.note(core.past.changed(pages)) }
      else if (pages.size) writeWhole(lastSeen, JSON.stringify({ when: now(), pages: Object.fromEntries([...pages.values()].map(page => [page.id, page.text])) }), 0o600, 0o700)
    })
  }
  await findChanged()
  if (!core.looking && core.aboutMe() && !core.aboutMe().known) await perhaps(async () => { const told = await core.told().catch(() => null); if (told) await core.remember({ ...told.tell.row(), place: core.place, looking: false }) })

  // ---- news

  const { listeners } = core
  let before = null, waits = new Set(), timer = null, told = 0, poll = null, fetching = null, watchers = [], looks = null
  const homePrint = name => { const one = stat(path.join(core.home, name)); return one ? `${one.ino} ${one.size} ${one.mtimeMs}` : '' }
  const small = folder => { try { return fs.readdirSync(core.at('.canon', folder), { recursive: true }).map(name => { const one = stat(core.at('.canon', folder, name)); return `${name} ${one?.size} ${one?.mtimeMs}` }).join() } catch { return '' } }
  async function printNow() {
    const raw = await core.read(), out = new Map()
    if (raw.stamps) for (const row of raw.stamps) { const i = row.search(/ \d/); out.set(row.slice(0, i), row.slice(i)) } else out.set('canon/', raw.rev)
    out.set('~projects', `${homePrint('projects.json')} ${homePrint('running')}`); out.set('~settings', homePrint('settings.json')); out.set('~places', homePrint('places.json')); out.set('~packs', homePrint('packs/from.json') + homePrint('packs'))
    out.set('~trying', core.looking ? '' : tests.printNow()); out.set('~drafts', core.looking ? '' : small('drafts')); out.set('~print', raw.print)
    return { raw, out }
  }
  function news(names) {
    if (core.ended) return
    for (const name of names) waits.add(name)
    if (!waits.size || !listeners.size || timer) return
    // At most four times a second.
    timer = setTimeout(() => { timer = null; told = Date.now(); const list = [...waits]; waits = new Set(); for (const f of [...listeners]) try { f(list) } catch (error) { console.error(error) } }, Math.max(20, 260 - (Date.now() - told)))
    timer.unref?.()
  }
  /** Looks what has changed, whoever did it, and tells. */
  function look() { return (looks ??= (async () => {
    try {
      const { raw, out } = await printNow(), names = new Set()
      if (before) for (const key of new Set([...before.keys(), ...out.keys()])) if (before.get(key) !== out.get(key)) {
        if (key === '~projects') names.add('projects')
        else if (key === '~settings') names.add('settings')
        else if (key === '~places') ['status', 'projects', 'review'].forEach(one => names.add(one))
        else if (key === '~packs') names.add('packs')
        else if (key === '~drafts') names.add('project')
        else if (key === '~trying') names.add('verified')
        else if (core.looking) { for (const [, list] of TELLS) list.forEach(one => names.add(one)); ALWAYS.forEach(one => names.add(one)) }
        else { ALWAYS.forEach(one => names.add(one)); for (const [test, list] of TELLS) if (test.test(key)) list.forEach(one => names.add(one)); if (key === '~print') names.add('project') }
      }
      before = out
      if (names.size && !core.looking && names.has('versions') && listeners.size) await findChanged()
      news(names)
    } catch (error) { if (before?.get('~print') !== `! ${error.message}`) { before = new Map([['~print', `! ${error.message}`]]); news(['project', 'status']) } } finally { looks = null }
  })()) }
  core.poke = async names => { if (core.ended) return; if (listeners.size) { while (looks) await looks; await look() } if (names) news(names) }
  // `core.poke` is read when it is called, so that everything uses this one.
  function watch() {
    if (poll) return
    poll = setInterval(look, 1000); poll.unref?.()
    if (!core.looking) for (const folder of ['canon', '.canon']) if (isFolder(core.at(folder))) try { let soon = null; const one = fs.watch(core.at(folder), { recursive: true }, () => { soon ??= setTimeout(() => { soon = null; look() }, 60); soon.unref?.() }); one.on('error', () => {}); one.unref?.(); watchers.push(one) } catch {}
    // The newest of what is only for looking is fetched every five minutes while somebody looks, until that fails.
    if (core.looking) { fetching = setInterval(() => { if (!core.repo.about().failed) core.repo.again().then(look, () => {}) }, 300000); fetching.unref?.() }
  }
  function rest() { clearInterval(poll); clearInterval(fetching); poll = fetching = null; for (const one of watchers) one.close(); watchers = [] }

  // ---- the three functions

  const find = (table, name, kind) => { if (typeof name === 'string' && Object.hasOwn(table, name)) return table[name]; throw new Refusal('not_found', `The Keeper has nothing called ${name} to ${kind}.`, 'Look at the list in Asking and doing.') }
  /** Whatever goes wrong comes out in the one form. */
  const guarded = async f => {
    if (core.ended) throw new Refusal('failed', 'This project was closed.', 'Open it again.')
    try { return await f() } catch (error) {
      if (error instanceof Refusal || error?.code === 'EROFS') throw error
      if (process.env.CANON_DEBUG) console.error(error)
      throw Object.assign(new Refusal('failed', `Something went wrong: ${error.message}`, 'Try it again. If it stays so, look whether the files of the project can be read.'), { cause: error })
    }
  }
  const inputOf = input => { if (input === undefined || input === null) return {}; if (!isObject(input)) throw new Refusal('bad_input', 'What goes with it is an object.', 'Leave it out if there is nothing.'); return input }
  /** What only looks at the list, or at what is the person's, doesn't open the project. */
  const BESIDE = ['projects', 'forget', 'settings']
  const open_ = name => BESIDE.includes(name) ? null : core.opening()
  const k = {
    ask: (name, input) => guarded(async () => { const f = find(asks.table, name, 'ask'); await open_(name); return f(inputOf(input)) }),
    do: (name, input) => guarded(async () => { const f = find(dos.table, name, 'do'); await open_(name); return f(inputOf(input)) }),
    news(f) {
      if (typeof f !== 'function') throw new Refusal('bad_input', 'Nobody was named to be told.', 'Give a function.')
      const own = names => f(names)
      listeners.add(own); watch()
      if (!before) look().then(findChanged).catch(() => {})
      return () => { listeners.delete(own); if (!listeners.size) rest() }
    },
    async end() {
      if (core.ended) return
      rest(); listeners.clear(); clearTimeout(timer)
      while (looks) await looks
      await findChanged().catch(() => {})
      // How it stands is kept for the list, for when it isn't open.
      await perhaps(() => core.current().then(() => asks.table.projects(), () => {})).catch(() => {})
      core.close()
    },
    place: core.place, looking: core.looking,
  }
  for (const [name, f] of Object.entries({ ...calls, ...docked.calls })) k[name] = (...all) => guarded(() => f(...all))
  return k
}

// ---- `node keeper.js FOLDER` says how a project stands.

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(self) } catch { return false } })()) {
  const [given] = process.argv.slice(2)
  if (!given || given.startsWith('-')) console.log('The Keeper looks after the files of a project, and knows how it stands. Other programs use it.\n\nTo see how a project stands: node keeper.js FOLDER')
  else try {
    placeOf(given)
    const k = await keeper({ place: given })
    for (const { text } of await k.ask('standing')) console.log(text)
    for (const part of (await k.ask('status')).parts) console.log(`\n${part.name === '*' ? 'The whole' : part.name}: ${part.why} ${part.true + part.accepted} of ${part.lines.length} lines are true.`)
    await k.end()
  } catch (error) { console.error([error.message, error.next].filter(Boolean).join('\n')); process.exitCode = 1 }
}
