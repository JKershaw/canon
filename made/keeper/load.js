// Everything that is known about a project, read from where it lies: a folder on the disk, or one commit of a repository.
// What comes out has one form, so that whatever is worked out from it is the same for both.
import fs from 'node:fs'
import path from 'node:path'
import { hash, isObject, listOf, byBytes, LITTER, Refusal, inside, flat } from './util.js'
import { read, parseJson, filesIn, isFolder, readText, isFile } from './store.js'
import { treeOf, blobs } from './git.js'

export const KNOWN = ['answers', 'matters', 'stocks', 'decide', 'decided', 'rounds', 'proposals', 'tickets', 'said', 'ideas']
const EMPTY = { answers: {}, decided: {}, stocks: { can: null, care: null, stocks: [] } }
export const nothing = name => structuredClone(EMPTY[name] ?? [])

/** Where a path leads, whatever links are on the way, also one that leads to what isn't there yet. */
function real(at, hops = 0) {
  try { return fs.realpathSync(at) } catch {}
  const up = path.dirname(at)
  if (up === at) return at
  const here = path.join(real(up, hops), path.basename(at))
  try { if (hops < 20) return real(path.resolve(path.dirname(here), fs.readlinkSync(here)), hops + 1) } catch {}
  return here
}

/** The folders that canon.json names, looked at with care, because it can come from somebody else. */
export function settingsOf(config, { place } = {}) {
  const wrong = message => new Refusal('bad_input', message, 'Mend it in canon/canon.json.')
  const folder = (value, usual, what) => {
    if (value === undefined || value === null) return usual
    if (typeof value !== 'string' || !value.trim()) throw wrong(`\`${what}\` in canon.json isn't the name of a folder.`)
    const name = path.posix.normalize(value.replace(/\\/g, '/')).replace(/\/+$/, '')
    const low = name.toLowerCase()
    if (name === '.' || name === '' || path.isAbsolute(value) || /^[a-z]:/i.test(name) || name === '..' || name.startsWith('../')) throw wrong(`\`${what}\` in canon.json names "${value}", which isn't a folder inside this one.`)
    if (['canon', '.canon', '.git'].some(one => low === one || low.startsWith(one + '/'))) throw wrong(`\`${what}\` in canon.json names "${value}", which lies in a folder that is there for something else.`)
    // A link that leads out of the project is no folder inside it.
    if (place) {
      let at = path.join(place, name)
      while (at !== place && !fs.existsSync(at)) at = path.dirname(at)
      try { if (!inside(fs.realpathSync(place), fs.realpathSync(at))) throw wrong(`\`${what}\` in canon.json names "${value}", which leads out of this folder.`) } catch (error) { if (error instanceof Refusal) throw error }
    }
    return name
  }
  const made = folder(config.made, 'made', 'made'), data = folder(config.data, 'data', 'data')
  // By where they really are: a link can name one folder a second time.
  const low = [made, data].map(name => (place ? path.relative(real(place), real(path.join(place, name))).replace(/\\/g, '/') : name).toLowerCase())
  for (const [i, what] of ['made', 'data'].entries()) if (['canon', '.canon', '.git'].some(one => low[i] === one || low[i].startsWith(one + '/'))) throw wrong(`\`${what}\` in canon.json leads into a folder that is there for something else.`)
  if (low.includes('')) throw wrong('`made` or `data` in canon.json leads back to the folder of the project itself.')
  if (low[0] === low[1] || low[1].startsWith(low[0] + '/')) throw wrong(`\`data\` in canon.json names "${data}", which is the folder for what was built or lies in it. The next build would replace it.`)
  if (low[0].startsWith(low[1] + '/')) throw wrong(`\`made\` in canon.json names "${made}", which lies in the folder for what the software saves.`)
  let parts = null
  if (Array.isArray(config.parts) && config.parts.length) {
    parts = config.parts.filter(one => isObject(one) && typeof one.name === 'string' && one.name.trim() && typeof one.page === 'string').map(one => {
      const own = path.posix.normalize(String(one.folder ?? one.name).replace(/\\/g, '/')).replace(/\/+$/, '')
      if (path.isAbsolute(own) || own === '..' || own.startsWith('../')) throw wrong(`The folder of the part "${one.name}" lies outside the one for what was built.`)
      return { name: one.name, page: path.posix.normalize(one.page.replace(/^canon\//, '')), folder: own, needs: Array.isArray(one.needs) ? one.needs.filter(need => typeof need === 'string') : [] }
    })
    const seen = new Set()
    for (const one of parts) { if (one.name === '*') throw wrong('A part can\'t be called "*", because that is the whole.'); if (seen.has(one.name)) throw wrong(`Two parts in canon.json are called "${one.name}".`); seen.add(one.name) }
    if (!parts.length) parts = null
  }
  return { made, data, parts }
}

/** The folder with the pages, below the project's folder. */
export function pagesFolder(config) {
  if (typeof config.pages !== 'string' || !config.pages.trim()) return 'canon'
  const sub = path.posix.normalize(config.pages.replace(/\\/g, '/')).replace(/\/+$/, '')
  if (sub === '.' || sub === '') return 'canon'
  if (path.posix.isAbsolute(sub) || sub === '..' || sub.startsWith('../')) throw new Refusal('bad_input', `\`pages\` in canon.json names "${config.pages}", which isn't a folder inside canon/.`, 'Mend it in canon/canon.json.')
  return `canon/${sub}`
}
const hiddenName = name => name.split('/').some(step => step.startsWith('.') || step === 'node_modules')

function put(raw, files) {
  const get = name => files.get(name) ?? null
  raw.config = parseJson(get('canon/canon.json'), {}, 'canon/canon.json')
  if (!isObject(raw.config)) throw new Refusal('failed', 'canon/canon.json isn\'t an object.', 'Mend that file.')
  raw.known = {}
  for (const name of KNOWN) {
    const value = parseJson(get(`.canon/${name}.json`), nothing(name), `.canon/${name}.json`)
    const fits = Array.isArray(nothing(name)) ? Array.isArray(value) : isObject(value)
    if (!fits) throw new Refusal('failed', `.canon/${name}.json has another form than it should.`, 'Take back an earlier one of it. Until then nothing writes into it.')
    raw.known[name] = Array.isArray(value) ? value.filter(isObject) : value
  }
  for (const name of ['answers', 'decided']) for (const [part, list] of Object.entries(raw.known[name])) raw.known[name][part] = listOf(list)
  raw.known.stocks.stocks = listOf(raw.known.stocks.stocks)
  raw.known.light = parseJson(get('.canon/light/light.json'), { rounds: [] }, '.canon/light/light.json')
  raw.known.light.rounds = listOf(raw.known.light.rounds)
  // What the tests from the pages said last, by the folder of its part.
  raw.verified = new Map()
  for (const [name, data] of files) {
    const at = SAID.exec(name)
    if (!at || !data) continue
    try { const value = JSON.parse(data.toString('utf8')); if (isObject(value)) raw.verified.set(at[1], value) } catch { raw.damaged.push(name) }
  }
  raw.jobs = []
  raw.notes = new Map()
  for (const [name, data] of files) {
    const at = /^\.canon\/builds\/(\d+)\/(job\.json|notes\.md)$/.exec(name)
    if (!at) continue
    if (at[2] === 'notes.md') { raw.notes.set(Number(at[1]), data.toString('utf8')); continue }
    let job = null
    try { job = JSON.parse(data.toString('utf8')) } catch { raw.damaged.push(name); continue }
    if (isObject(job)) raw.jobs.push({ ...job, number: Number(at[1]) })
  }
  raw.jobs.sort((a, b) => a.number - b.number)
  return raw
}
const fresh = more => ({ damaged: [], old: new Map(), ...more })
function pagesOf(raw, names, get, folder) {
  raw.pages = new Map(); raw.others = []
  for (const name of [...names].sort(byBytes)) {
    // What is known about a part that exists twice is not part of the description: no builder is given it, and no page is changed by it.
    if (name.startsWith('canon/docking/')) continue
    if (!name.startsWith(folder + '/')) { if (name.startsWith('canon/') && name !== 'canon/canon.json' && !hiddenName(name)) raw.beside = true; continue }
    const id = name.slice(folder.length + 1)
    if (hiddenName(id) || name === 'canon/canon.json') continue
    if (id.endsWith('.md')) { const data = get(name); if (data) raw.pages.set(id, { id, text: data.toString('utf8'), hash: hash(data) }) }
    else raw.others.push(id)
  }
}

/** What of a project's files says how it stands. */
const SAID = /^\.canon\/verify\/([^/]+)\/said\.json$/
const counts = name => /^canon\//.test(name) || SAID.test(name) || /^\.canon\/([\w-]+\.json|light\/light\.json|builds\/\d+\/(job\.json|notes\.md))$/.test(name)

// ---- a folder

/** Reads a folder. What hasn't changed since the last time isn't read again. */
export function diskReader(place) {
  const cache = new Map()
  let last = null
  const list = () => {
    const names = filesIn(path.join(place, 'canon'), name => name === '.canon' || /(^|\/)(\.git|node_modules)$/.test(name) || LITTER.test(name)).map(name => `canon/${name}`)
    for (const one of [...KNOWN.map(name => `${name}.json`), 'light/light.json']) names.push(`.canon/${one}`)
    try { for (const part of fs.readdirSync(path.join(place, '.canon', 'verify'))) names.push(`.canon/verify/${part}/said.json`) } catch {}
    let builds = []
    try { builds = fs.readdirSync(path.join(place, '.canon', 'builds')) } catch {}
    for (const number of builds) if (/^\d+$/.test(number)) names.push(`.canon/builds/${number}/job.json`, `.canon/builds/${number}/notes.md`)
    return names
  }
  const get = name => {
    const file = path.join(place, name)
    let info
    try { info = fs.statSync(file) } catch { cache.delete(name); return null }
    if (!info.isFile()) return null
    const stamp = `${info.ino} ${info.size} ${info.mtimeMs} ${info.ctimeMs}`, old = cache.get(name)
    if (old?.stamp === stamp) return old
    const data = read(file)
    if (data === null) return null
    const one = { stamp, data }
    cache.set(name, one)
    return one
  }
  const here = name => fs.existsSync(path.join(place, name))
  return {
    place,
    /** Everything as it is now. The same object comes back as long as nothing is different. */
    now() {
      const files = new Map(), stamps = []
      for (const name of list()) {
        const one = /\.(md|json)$/.test(name) ? get(name) : (() => { try { const info = fs.statSync(path.join(place, name)); return { stamp: `${info.size} ${info.mtimeMs}`, data: null } } catch { return null } })()
        if (!one) continue
        files.set(name, one.data); stamps.push(`${name} ${one.stamp}`)
      }
      const about = `${here('canon')} ${here('.canon')} ${here('.canon/answers.json')} ${here('.git')}`
      let made = ''
      try { const config = JSON.parse(files.get('canon/canon.json')?.toString('utf8') ?? '{}'); made = [config.made ?? 'made', ...(config.parts ?? []).map(one => path.join(config.made ?? 'made', one.folder ?? one.name))].map(one => filled(path.join(place, one))).join() } catch { made = String(filled(path.join(place, 'made'))) }
      const print = hash(stamps.join('\n') + about + made)
      if (last?.print === print) return last
      const raw = put(fresh({ kind: 'folder', place, print, hasCanon: isFolder(path.join(place, 'canon')), hasKnown: isFolder(path.join(place, '.canon')) && [...files.keys()].some(name => name.startsWith('.canon/')) }), files)
      pagesOf(raw, files.keys(), name => files.get(name), pagesFolder(raw.config))
      raw.folder = pagesFolder(raw.config)
      raw.is = way => { const at = path.join(place, way); return filled(at) }
      raw.files = files; raw.stamps = stamps
      return (last = raw)
    },
    data: name => read(path.join(place, name)),
  }
}
/** Whether there is anything in a folder. */
export const filled = folder => { try { return fs.readdirSync(folder).some(name => !LITTER.test(name) && name !== '.gitignore') } catch { return false } }

// ---- a commit

/** Reads one commit. `prefix` is the project's folder in the repository. */
export async function commitReader(git, rev, prefix = '') {
  const tree = await treeOf(git, rev, prefix)
  return fromTree({ names: tree.names, read: names => tree.read(names), rev })
}
/** From any list of files and a way to read many of them at once. */
export async function fromTree({ names, read: get, rev, from = 'commit' }) {
  // A package keeps what is known about Canon's own pages in canon/.canon.
  const wanted = names.filter(name => counts(name) && /\.(md|json)$/.test(name))
  const files = await get(wanted)
  const raw = put(fresh({ kind: from, place: null, print: rev, rev, hasCanon: names.some(name => name.startsWith('canon/')), hasKnown: names.some(name => name.startsWith('.canon/')) }), files)
  pagesOf(raw, names.filter(name => name.startsWith('canon/')), name => files.get(name), pagesFolder(raw.config))
  raw.folder = pagesFolder(raw.config)
  raw.is = way => names.some(name => name.startsWith(way === '.' ? '' : way + '/') && !LITTER.test(name) && !name.endsWith('/.gitignore'))
  raw.names = names
  raw.files = files
  return raw
}

// ---- the words that a page had

/**
 * Finds the text that pages had, by the hashes that builds noted: in the build's own folder, in words/, or in git's
 * history. All pages that are wanted are asked for together, so that git is started twice for them and not for each.
 * What git didn't have is looked for again when `state` says that git has something new, and not before.
 */
export function oldWords({ place, git, prefix = () => '', state }) {
  const found = new Map(), missed = new Map()
  const keyOf = one => `${one.page}\n${one.print}`
  const fits = (data, print) => data && hash(data) === print ? data.toString('utf8') : null
  const own = one => place ? fits(read(path.join(place, '.canon', 'builds', String(one.number), 'pages', one.page)), one.print) : null
  const worded = one => place ? fits(read(path.join(place, '.canon', 'words', one.print)), one.print) : null

  /** From canon/, or the folder in it that holds the pages, now or then: in every branch and ref. */
  async function search(wants, folder) {
    const stamp = state()
    // Without a repository there is nothing that git could have.
    const todo = wants.filter(one => stamp === null || missed.get(keyOf(one)) !== stamp)
    if (stamp === null) { for (const one of todo) missed.set(keyOf(one), stamp); return }
    if (!todo.length) return
    try {
      const top = await prefix(), folders = [...new Set([folder, 'canon'])]
      const paths = new Map(todo.flatMap(one => folders.map(its => [`${top}${its}/${one.page}`, new Set()])))
      const said = await git.run(['log', '--all', '--full-history', '--format=', '--raw', '--no-abbrev', '--no-renames', '-z', '-m', '--', `:(top,literal)${top}canon`])
      const cells = said.split('\0')
      for (let i = 0; i + 1 < cells.length; i++) {
        const at = /:\d+ \d+ ([0-9a-f]+) ([0-9a-f]+) /.exec(cells[i])
        if (!at) continue
        const ids = paths.get(cells[++i])
        if (ids) for (const id of [at[1], at[2]]) if (!/^0+$/.test(id)) ids.add(id)
      }
      const texts = await blobs(git, [...new Set([...paths.values()].flatMap(ids => [...ids]))].map(id => [id, id]))
      const prints = new Map([...texts].map(([id, data]) => [id, hash(data)]))
      for (const one of todo) {
        // Only what this page itself once said.
        const id = folders.flatMap(its => [...paths.get(`${top}${its}/${one.page}`)]).find(id => prints.get(id) === one.print)
        if (id) found.set(keyOf(one), texts.get(id).toString('utf8')); else missed.set(keyOf(one), stamp)
      }
    } catch {} // A git that couldn't answer hasn't said that it doesn't have it.
  }

  let going = Promise.resolve()
  async function all(wants, folder, data) {
    const rest = []
    for (const one of wants) {
      if (found.has(keyOf(one))) continue
      // words/ has every page that a build in use was made from: in the folder, or in what was read.
      const text = own(one) ?? worded(one)
      if (text !== null) found.set(keyOf(one), text); else rest.push(one)
    }
    if (!place && data && rest.length) {
      const names = [...new Set(rest.map(one => `.canon/words/${one.print}`))]
      const read_ = data.many ? await data.many(names) : new Map(await Promise.all(names.map(async name => [name, await data(name)])))
      for (const one of rest) { const text = fits(read_.get(`.canon/words/${one.print}`), one.print); if (text !== null) found.set(keyOf(one), text) }
    }
    if (git) await search(rest.filter(one => !found.has(keyOf(one))), folder)
    return wants.map(one => found.get(keyOf(one)) ?? null)
  }
  return {
    /** The texts of `wants`, each { number, page, print }, in their order, with null for what can't be found. */
    get(wants, folder, data) { const out = going.then(() => all(wants, folder, data)); going = out.catch(() => {}); return out },
    /** Whether it is worth looking again for some of these, which weren't found. */
    again(lost) {
      const stamp = git ? state() : null
      return lost.some(one => own(one) !== null || worded(one) !== null || git && missed.get(keyOf(one)) !== stamp)
    },
  }
}
export { readText, isFile, flat }
