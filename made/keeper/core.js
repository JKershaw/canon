// One project that is open: what is read of it, worked out once for as long as nothing has changed, and the one way in
// which something is written into it (canon/app/keeper.md, "What holds for all of it").
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { Refusal, hash, now, day, isObject, byBytes, capital, inside, setIn, hashOf, localNames, scrubbed } from './util.js'
import { isFolder, isFile, readText, readJson, locked, finish, unfinished, Changes, writeWhole, stat, filesIn, madeFiles } from './store.js'
import { gitIn, hasGit, addressOf, hidden, IN_QUERY, stampOf } from './git.js'
import { diskReader, oldWords, filled, nothing } from './load.js'
import { repository, CANON, NAME } from './remote.js'
import { shelfOf } from './packs.js'
import { describe } from './describe.js'
import { softwareOf, printsOf } from './own.js'
import { stateOf, wanted } from './state.js'
import { saved, commitsOf, changesOf } from './history.js'
import { person, homeOf } from './person.js'
import { price as priceOf, spentSince, cents } from './price.js'
import { telling } from './tell.js'

export const quiet = error => ['EROFS', 'EACCES', 'EPERM'].includes(error?.code)
/** Something that is good to remember and that nothing depends on: a disk that can't be written doesn't stop anybody from looking. */
export const perhaps = async f => { try { return await f() } catch (error) { if (!quiet(error)) throw error; return null } }
const print = text => hash(text).slice(0, 16)
const README = /^(readme|licen[cs]e|changelog|contributing|code_of_conduct|security|notice|copying|claude|agents)([._-].*)?\.md$/i

/** Whether a place that may not be there yet really lies in this folder, whatever links are on the way. */
function liesIn(folder, file) {
  let one = path.dirname(file)
  while (!fs.existsSync(one) && one !== path.dirname(one)) one = path.dirname(one)
  try { return inside(fs.existsSync(folder) ? fs.realpathSync(folder) : folder, fs.realpathSync(one)) || inside(one, folder) } catch { return false }
}

/** What in an address is a password, or can be one, as a token can stand in the place of a name: said in words, or null. */
function carries(said) {
  const before = 'something before the @ that can be a password'
  if (/^git@[^/]*:[^/]*@/.test(said)) return before
  // A password with a `/` in it can read as a port and a path, so anything with a `:` and a later `@` counts.
  if (/^https:\/\/[^/@\s]*:\d*\/[^\s]*@/i.test(said)) return before
  try { const url = new URL(said); if (url.protocol === 'https:' && (url.username || url.password)) return before } catch {}
  return said.search(IN_QUERY) >= 0 ? 'what looks like a password or a token behind its `?` or `#`' : null
}
/** Where something is: a folder on this computer goes before an address of the same form. */
export function placeOf(given) {
  if (given !== undefined && given !== null && typeof given !== 'string') throw new Refusal('bad_input', 'A project is named by its folder or its address.', 'Give a path, or an address such as https://github.com/NAME/PROJECT.')
  const said = (given ?? '').trim() || process.cwd()
  const at = path.resolve(said.replace(/^~(?=$|[\\/])/, os.homedir()))
  if (isFolder(at)) return { place: fs.realpathSync(at), looking: false }
  if (isFile(at)) throw new Refusal('bad_input', `${hidden(said)} is a file, and a project is a folder.`, 'Name the folder that it lies in.')
  const address = addressOf(said)
  // Whoever gives an address writes it into what they say next, so one with a secret in it isn't taken at all.
  const secret = address && carries(said)
  if (secret) {
    // Without the secret: what stands before the @, and all that follows a `?` or a `#`.
    const bare = address.startsWith('git@') ? null : addressOf(hidden(said).replace(/[?#].*$/, ''))
    throw new Refusal('bad_input', `That address has ${secret}, and Canon doesn't show or keep one. So it isn't taken.`, `${bare ? `Give it without: ${bare}` : 'Give it as git@HOST:PATH, with nothing more'}. The git on this computer signs in as you are.`)
  }
  if (address) return { place: address, looking: true }
  if (/^[a-z][a-z0-9+.-]*:/i.test(said) && !/^[a-z]:[\\/]/i.test(said)) throw new Refusal('bad_input', `${hidden(said)} isn't an address that is taken. Only those that begin with https:// or git@ are.`, 'Give one of these, or the path of a folder.')
  throw new Refusal('not_found', `There is no folder ${hidden(said)}.`, 'Look whether the path is right, or give the address of a repository, such as https://github.com/NAME/PROJECT.')
}
/** The number of Canon's version, as `canon --version` prints it. */
export function versionOf(shelf) {
  const here = path.dirname(fileURLToPath(import.meta.url))
  for (const folder of [path.join(here, '..'), shelf && path.join(shelf, '..'), shelf && path.join(shelf, '..', 'app'), path.join(here, '..', 'app')].filter(Boolean)) {
    try { const one = JSON.parse(fs.readFileSync(path.join(folder, 'package.json'), 'utf8')); if (one.name === NAME && one.version) return one.version } catch {}
    try { const found = /VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(folder, 'pack.js'), 'utf8')); if (found) return found[1] } catch {}
  }
  return null
}

export async function openCore({ place: given, branch = null, home: homeGiven, shelf: shelfGiven } = {}) {
  const { place, looking } = placeOf(given), home = homeOf(homeGiven), me = person(home)
  const shelf = shelfGiven ? path.resolve(shelfGiven) : null, shelves = shelfOf({ shelf, home })
  const at = (...way) => path.join(place, ...way)
  const root = at('.canon'), lock = path.join(root, 'lock')
  const reader = looking ? null : diskReader(place), git = looking ? null : gitIn(place)
  const repo = looking ? repository({ home, address: place, branch, shelf }) : null
  const past = looking ? null : saved(place, path.join(home, 'found-pages', `${hash(place).slice(0, 24)}.json`))
  let ended = false

  // ---- git

  /** Where the folder is in git: { prefix, head } or null. It changes without a word, so git is asked again when it has something new. */
  let gitLast = null
  async function inGit() {
    if (looking || !await hasGit()) return null
    const stamp = stampOf(place)
    if (stamp === null) return null
    if (gitLast?.stamp !== stamp) gitLast = { stamp, is: (async () => {
      const said = await git.may(['rev-parse', '--show-prefix'])
      if (said === null) return (gitLast = null)
      const head = (await git.may(['rev-parse', '--verify', '--quiet', 'HEAD^{commit}']))?.trim() || null
      return { prefix: said.replace(/\n$/, ''), head }
    })() }
    return gitLast.is
  }
  /** The files of the project that aren't as in the last commit, as paths in it. */
  async function uncommitted() {
    const said = await git.may(['status', '--porcelain', '-z', '--untracked-files=all', '--no-renames', '--', '.']), in_ = await inGit()
    return (said ?? '').split('\0').filter(Boolean).map(row => row.slice(3)).filter(name => name.startsWith(in_?.prefix ?? '')).map(name => name.slice((in_?.prefix ?? '').length))
  }
  async function revision() {
    if (looking) { const raw = await repo.source(); return { revision: raw.kind === 'commit' ? raw.rev : null, dirty: raw.kind === 'commit' ? false : null } }
    const in_ = await inGit()
    return in_?.head ? { revision: in_.head, dirty: (await uncommitted()).length > 0 } : { revision: null, dirty: null }
  }
  const words = looking ? repo.old : oldWords({ place, git, prefix: async () => (await inGit())?.prefix ?? '', state: () => stampOf(place) })
  let mail = null
  const ownMail = () => (mail ??= gitIn(looking ? os.tmpdir() : place).may(['config', 'user.email']).then(said => said?.trim().toLowerCase() || null))

  // ---- reading

  /** Reads everything, and never in the middle of what somebody is writing. */
  async function read() {
    if (looking) return repo.source()
    for (let i = 0; ; i++) {
      if (unfinished(root)) await locked(lock, () => finish(root))
      const raw = reader.now()
      if (!unfinished(root) || i > 20) return raw
    }
  }
  async function work(raw, { chosen, texts = null, own = shelves.own() } = {}) {
    raw.looking = looking
    const d = describe(raw, { chosen, texts, place: looking ? null : place })
    // Only what lies in the folder now can be looked for: a commit doesn't say what git leaves out.
    raw.software = !looking && raw.kind === 'folder' ? software(d) : null
    const old = new Map(), want = wanted(d, own)
    const was = await words.get(want, raw.folder, raw.data)
    want.forEach(({ number, page }, i) => old.set(`${number}\n${page}`, was[i]))
    raw.edited = !looking && raw.kind === 'folder' ? (part, build) => editedSince(d, part, build) : null
    return { raw, d, s: stateOf(d, { old, packs: own }), own, lost: want.filter((one, i) => was[i] === null) }
  }
  let last = null
  /** When the files of a part were last written, if they are other ones now than those of this build, and otherwise null. */
  function editedSince(d, part, build) {
    if (!build.files) return null
    try {
      const folder = at(build.own ?? d.folderOf(part)), mine = d.folderOf(part)
      const inner = build.own || !d.cut ? [] : d.parts.map(one => one.name === '*' || one.name === part ? '' : path.posix.relative(mine, d.folderOf(one.name))).filter(way => way && !way.startsWith('..'))
      const files = build.own ? printsOf(folder, d.raw.software?.[part]?.all ?? []) : madeFiles(folder, name => inner.includes(name))
      if (!files.length || hashOf(files) === build.files) return null
      // The folders too, because a file that was taken away leaves no time of its own.
      return Math.max(...files.flatMap(({ name }) => [name, path.posix.dirname(name)]).map(name => stat(path.join(folder, name))?.mtimeMs ?? 0))
    } catch { return null }
  }
  /** Where software of one's own lies, for the parts that the app hasn't built. */
  const software = d => d.parts.every(part => part.name === '*' || d.raw.jobs.some(job => job.kind === 'build' && job.in_use && !job.own && (!d.cut || job.part === part.name))) ? {} : softwareOf(place, d)
  const aboutMe = () => me.project(place, branch)
  /** How it is now. The same object comes back as long as nothing is different. */
  async function current() {
    const raw = await read(), own = shelves.own(), chosen = aboutMe()?.first ?? null
    // What lies beside the description can change without a word in it.
    if (last && last.raw === raw && last.own === own && last.chosen === chosen && (!raw.software || JSON.stringify(raw.software) === JSON.stringify(software(last.d))) && !(last.lost.length && words.again(last.lost))) return last
    const next = await work(raw, { chosen, own })
    next.chosen = chosen
    // While the old words were fetched, somebody may have changed something again.
    return (last = next)
  }

  // ---- what kind of folder it is

  function kindOf(raw, d) {
    if (raw.pages.size && d.first) return { kind: 'described' }
    if (raw.pages.size) return { kind: 'unclear', choose: (d.choose ?? []).map(id => ({ file: id, page: id, title: d.pages.get(id)?.title ?? id })) }
    if (looking) return { kind: 'empty' }
    const homeFolder = (() => { try { return fs.realpathSync(os.homedir()) } catch { return os.homedir() } })()
    if (place === homeFolder || homeFolder.startsWith(place.endsWith(path.sep) ? place : place + path.sep) || ['Desktop', 'Documents', 'Downloads'].some(one => place === path.join(homeFolder, one))) return { kind: 'elsewhere' }
    const skip = (name, one) => name.split('/').some(step => step.startsWith('.') || step === 'node_modules') || (one.isDirectory() && [d.settings.made, d.settings.data, 'canon'].includes(name)) || name.split('/').length > 4
    const files = filesIn(place, skip), loose = files.filter(name => name.endsWith('.md') && !README.test(path.posix.basename(name)))
    if (!raw.hasCanon && loose.length && loose.length <= 500) return { kind: 'loose', loose: loose.map(file => ({ file, title: /^#\s+(.+?)\s*#*$/m.exec(readText(at(file)) ?? '')?.[1] ?? path.posix.basename(file, '.md') })) }
    return files.some(name => !name.endsWith('.md')) || filled(at(d.settings.made)) ? { kind: 'software' } : { kind: 'empty' }
  }

  // ---- what is new to this person

  const marksOf = d => Object.fromEntries([...d.pages.values()].map(page => [page.id, [...new Set(page.is.lines.map(line => print(line.text)))]]))
  let freshLast = null
  async function fresh(v) {
    const about = aboutMe(), seen = about?.seen
    if (!isObject(seen?.pages)) return { pages: [], lines: [] }
    const head = looking ? v.raw.rev : (await inGit())?.head ?? null, key = `${v.raw.print} ${seen.when} ${head} ${hash(JSON.stringify(seen.pages))}`
    if (freshLast?.key === key) return freshLast.is
    let lines = [], pages = []
    for (const page of v.d.pages.values()) {
      const had = seen.pages[page.id], known = new Set(had ?? []), other = page.lines.filter(line => !known.has(print(line.text)))
      // One that only moved here from another page isn't new.
      const gone = other.filter(line => !Object.values(seen.pages).some(list => list.includes(print(line.text))))
      if (!had) pages.push(page.id)
      lines.push(...(had ? gone : other).map(line => ({ ...line, part: page.part, title: page.title })))
    }
    // What somebody has changed themselves isn't new to them. What isn't in a commit yet is theirs as well.
    if ((lines.length || pages.length) && head && seen.revision) {
      const by = looking ? gitIn(repo.folder, { bare: true }) : git, mine = await ownMail()
      if (await by.may(['merge-base', '--is-ancestor', seen.revision, head]) !== null) {
        const prefix = looking ? '' : (await inGit()).prefix
        const others = (await commitsOf(by, { rev: `${seen.revision}..${head}`, folders: [v.raw.folder], prefix, most: 500 })).filter(one => !mine || one.mail?.toLowerCase() !== mine)
        const theirs = new Set(), added = new Set()
        for (const one of await changesOf(by, others, { folder: v.raw.folder, made: v.d.settings.made })) for (const { page, lines } of one.pages) { added.add(page); for (const row of lines) if (row.is !== null) theirs.add(`${page}\n${row.is}`) }
        lines = lines.filter(line => theirs.has(`${line.page}\n${line.text}`)); pages = pages.filter(id => added.has(id))
      }
    }
    return (freshLast = { key, is: { pages, lines } }).is
  }
  const seenNow = async v => ({ when: now(), revision: looking ? v.raw.kind === 'commit' ? v.raw.rev : null : (await inGit())?.head ?? null, pages: marksOf(v.d) })

  // ---- money

  let canonJobs = null
  function canon() {
    if (canonJobs) return canonJobs
    canonJobs = []
    for (const top of shelf ? [path.join(shelf, '.canon'), path.join(shelf, '..', '.canon')] : []) {
      if (!isFolder(path.join(top, 'builds')) || path.resolve(top) === root) continue
      for (const number of fs.readdirSync(path.join(top, 'builds'))) try { canonJobs.push({ ...JSON.parse(fs.readFileSync(path.join(top, 'builds', number, 'job.json'), 'utf8')), number: Number(number) }) } catch {}
      break
    }
    return canonJobs.sort((a, b) => a.number - b.number)
  }
  function budget(raw) {
    const one = me.place(place).budget
    if (!isObject(one) || typeof one.dollars !== 'number') return { budget: null, left: null }
    return { budget: one.dollars, left: cents(Math.max(0, one.dollars - spentSince(raw.jobs, one.since))), since: one.since }
  }
  const priceIn = v => { const { left } = budget(v.raw); return input => priceOf({ jobs: v.raw.jobs, canon: canon(), config: v.raw.config, left, cut: v.d.cut }, input) }

  // ---- telling

  const version = versionOf(shelf)
  /** Everything that a sentence can need. */
  async function told(v) {
    v ??= await current()
    const { raw, d, s } = v, about = aboutMe() ?? {}, is = kindOf(raw, d), { left, budget: limit } = budget(raw)
    const failed = looking ? repo.about() : {}
    const whence = !looking ? null : raw.kind === 'package' ? `This is ${d.name ?? 'Canon'} as it came with the app${version ? `, with version ${version}` : ''}, and it is only for looking.`
      : `This is ${d.name ?? place}, from ${place}, as it was on ${day(raw.when, true)}${branch ? `, on the branch ${branch}` : ''}, and it is only for looking.`
    const c = {
      d, s, raw, looking, place, kind: is.kind, loose: is.loose, choose: is.choose, fresh: await fresh(v), left, budget: limit, price: priceIn(v), home,
      whence: whence && failed.failed ? `${whence} The newest couldn't be fetched: ${String(failed.said ?? '').replace(/[.\s]*$/, '.')}${failed.next ? ` ${failed.next}` : ''}` : whence,
      about: { name: d.name ?? about.name ?? (looking ? place.split(/[/:]/).at(-1) : path.basename(place)), seen: about.seen?.when ?? null, looked: about.looked ?? null, changed: looking ? raw.when ?? null : changedAt(raw) },
      // Whoever had work done on another computer sees to it there: what was said to the worker is only in that folder.
      here: number => !looking && (isFile(path.join(root, 'builds', String(number), 'message.md')) || isFolder(path.join(root, 'builds', String(number), 'pages'))),
      loosest: under => { let best = null; for (const [page, one] of lights(v)) if ((!under || under.has(page)) && !one.old && one.loose > 1 / 3 && (!best || one.loose > best.loose)) best = { page, ...one }; return best },
      pagesSince: stock => { const then = readJson(path.join(root, 'stocks', `${stock.number}.json`), null); if (!then) return false; const had = new Set(['works', 'fails', 'unclear', 'untried', 'stale', 'conflicting'].flatMap(list => (then[list] ?? []).map(line => `${line.page}\n${line.text}`))); return had.size !== s.allLines.length || s.allLines.some(line => !had.has(`${line.page}\n${line.text}`)) },
    }
    return { v, c, d, s, raw, tell: telling(c) }
  }
  const changedAt = raw => { let most = 0; for (const name of raw.files.keys()) if (name.startsWith('canon/')) most = Math.max(most, stat(at(name))?.mtimeMs ?? 0); return most ? new Date(most).toISOString() : null }
  /** How far the builders differ about each page, from the last round about it. */
  function lights({ raw, d }) {
    const out = new Map(), round = n => Math.round(n * 1000) / 1000
    for (const one of raw.known.light.rounds) for (const [page, print] of Object.entries(isObject(one.pages) ? one.pages : {})) {
      const things = (one.things ?? []).filter(thing => thing.page === page && Array.isArray(thing.sheets) && thing.sheets.length)
      const loose = [], red = []
      for (const thing of things) {
        const groups = new Map()
        for (const sheet of thing.sheets) groups.set(sheet.group, (groups.get(sheet.group) ?? 0) + 1)
        loose.push(1 - Math.max(...groups.values()) / thing.sheets.length)
        if (thing.now !== null && thing.now !== undefined) red.push(thing.sheets.filter(sheet => sheet.group !== 0).length / thing.sheets.length)
      }
      const mean = list => round(list.reduce((sum, n) => sum + n, 0) / list.length)
      out.set(page, { by: one.by, loose: loose.length ? mean(loose) : 0, ...(red.length ? { red: mean(red) } : {}), old: d.pages.get(page)?.hash !== print })
    }
    return out
  }

  // ---- writing

  const listeners = new Set()
  let poke = async () => {}
  function writable(what = 'changed') {
    if (looking) throw new Refusal('looking', `This project is only for looking, so nothing in it can be ${what}.`, 'Make a copy of your own, and work on that.')
  }
  const GITIGNORE = '# Written by Canon, so that git gets what others need to see how the project stands, and nothing that is private.\n/*\n!/.gitignore\n!/answers.json\n!/matters.json\n!/stocks.json\n!/stocks/\n!/again/\n!/decide.json\n!/decided.json\n!/rounds.json\n!/light/\n!/words/\n!/verify/\n/verify/*/work/\n!/builds/\n/builds/*/*\n!/builds/*/job.json\n!/builds/*/notes.md\n'
  const real = one => { try { return fs.realpathSync(one) } catch { return one } }
  const cleaned = localNames({ project: looking ? [] : [place, real(place)], others: [os.homedir(), real(os.homedir()), os.tmpdir(), real(os.tmpdir()), '/tmp', '/private/tmp', home, process.env.CANON_HARBOUR_SPOOL] })
  /** What was written by somebody, in the files that git gets. */
  const FREE = ['saw', 'why', 'said', 'reason', 'accepted', 'asked', 'decided', 'seen', 'continues', 'wrong', 'unknown', 'not_ok']
  const IN_GIT = { answers: FREE, matters: FREE, stocks: [...FREE, 'text'], decide: [...FREE, 'text'], decided: FREE, rounds: FREE, light: [...FREE, 'text'], job: FREE }
  const shared = (name, value) => IN_GIT[name] ? scrubbed(value, IN_GIT[name], cleaned) : value
  /** The only way in which anything is written into a project: with the lock, on what is there now, and all of it or nothing. */
  async function write(f, { quietly = false, history = true } = {}) {
    writable()
    try {
      const out = await locked(lock, async () => {
        // One that Canon wrote for an earlier version is brought up to date.
        const ignores = readText(path.join(root, '.gitignore'))
        const lacks = ignores?.startsWith('# Written by Canon') ? [['!/words/'], ['!/verify/', '/verify/*/work/']].filter(rows => !ignores.includes(rows[0])).flat() : []
        if (ignores === null || lacks.length) writeWhole(path.join(root, '.gitignore'), ignores === null ? GITIGNORE : `${ignores.replace(/\n*$/, '\n')}${lacks.join('\n')}\n`)
        finish(root)
        const v = await current(), changes = new Changes(root)
        if (history) { past.settle(); past.notice(v.d.pages) }
        const known = structuredClone(v.raw.known), was = structuredClone(v.raw.known)
        const w = {
          ...v, v, changes, known, pages: new Map(), at,
          save(name, value) { known[name] = value; w.touched.add(name) }, touched: new Set(),
          /** The text of a page, or null to take it away. */
          page(id, text) { w.pages.set(id, text) },
          config(key, value) { w.configs.push([key, value]) }, configs: [], after: [],
        }
        try {
          const out = await f(w)
          for (const [id, text] of w.pages) {
            const file = at(v.raw.folder, id), old = v.d.pages.get(id)?.text ?? null
            if (text === old) { w.pages.delete(id); continue }
            // A folder that is a link leads somewhere else, and nothing is ever written there.
            if (!liesIn(at('canon'), file)) throw new Refusal('bad_input', `${id} would lie outside canon/, because a link leads there.`, 'Choose another name, or take the link away.')
            if (text === null) changes.remove(file); else changes.write(file, text)
          }
          if (w.configs.length) {
            let text = readText(at('canon', 'canon.json')) ?? ''
            const before = text
            for (const [key, value] of w.configs) text = setIn(text, key, value)
            if (text !== before) changes.write(at('canon', 'canon.json'), text)
          }
          for (const name of w.touched) if (JSON.stringify(known[name]) !== JSON.stringify(was[name] ?? nothing(name))) changes.json(path.join(root, name === 'light' ? 'light/light.json' : `${name}.json`), shared(name, known[name]))
          changes.commit()
          if (w.pages.size) past.keep(new Map([...w.pages].sort((a, b) => byBytes(a[0], b[0]))), 'app')
          for (const next of w.after) await next()
          return { out, pages: w.pages, before: v }
        } catch (error) { changes.drop(); throw error }
      })
      if (out.pages.size) await own(out.pages, out.before)
      if (!quietly) await poke()
      return out.out
    } catch (error) {
      if (error?.code === 'ENOSPC') throw new Refusal('failed', 'The disk is full, so nothing was written. Everything is as it was before.', 'Make some room on the disk, and do it again.')
      if (quiet(error) && error.syscall) throw new Refusal('failed', `This folder can't be written into: ${error.message}. Everything is as it was before.`, 'Look at who may write there.')
      throw error
    }
  }
  /** What somebody has changed here isn't new to them. */
  const own = (pages, before) => perhaps(() => aboutMe()?.seen && me.noteProject(place, branch, old => {
    if (!isObject(old.seen?.pages)) return null
    const seen = structuredClone(old.seen), v = describe({ ...before.raw, pages: new Map([...pages].filter(one => one[1] !== null).map(([id, text]) => [id, { id, text, hash: hash(text) }])) }, { chosen: before.d.first })
    for (const [id, text] of pages) {
      if (text === null) { delete seen.pages[id]; continue }
      const had = new Set(before.d.pages.get(id)?.is.lines.map(line => print(line.text)) ?? []), all = v.pages.get(id).is.lines.map(line => print(line.text))
      seen.pages[id] = [...new Set([...seen.pages[id] ?? [], ...all.filter(one => !had.has(one))])]
    }
    return { seen }
  }))

  // ---- this project on the list

  /** What `projects` says of it now is kept, for when it isn't open. */
  async function remember(row) {
    await perhaps(async () => { const old = aboutMe(); if (JSON.stringify(old?.known ?? null) !== JSON.stringify(row)) await me.noteProject(place, branch, { name: row.name, known: row }) })
  }
  const comeOn = () => perhaps(() => me.noteProject(place, branch, old => ({ name: old.name ?? (looking ? place.split(/[/:]/).at(-1) : path.basename(place)), opened: now() }), { add: true }))
  // One that was taken off the list comes back when it is opened, and looking at the list isn't opening it. So it waits until something is asked or done with it.
  let waits = Boolean(me.place(place).forgotten)
  if (!waits) await comeOn()
  const opening = async () => { if (!waits) return; waits = false; await perhaps(() => me.notePlace(place, { forgotten: null })); await comeOn() }
  const takenOff = () => { waits = false }

  return {
    opening, takenOff, place, branch, looking, home, shelf, me, shelves, at, root, lock, git, repo, past, reader, version, listeners, current, read, work, told, fresh, seenNow, inGit, uncommitted, revision, ownMail, kindOf, budget, priceIn, lights, write, writable, remember, aboutMe,
    get ended() { return ended }, close() { ended = true }, cleaned, shared, get poke() { return poke }, set poke(f) { poke = f },
    shelfPage: () => shelf ? readText(path.join(shelf, 'packs.md')) : null, words, capital, CANON,
  }
}
