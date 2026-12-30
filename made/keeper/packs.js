// The shelf: Canon's own packs, those in the project, and those taken from other places (canon/app/keeper/packs.md).
import fs from 'node:fs'
import path from 'node:path'
import { hash, words } from './util.js'
import { filesIn, readText, isFolder, readJson } from './store.js'
import { parsed, packId, isPack } from './describe.js'
import { target } from './pages.js'
import { addressOf, hidden } from './git.js'

const named = id => { const word = id.replace(/[-_]+/g, ' '); return word[0]?.toUpperCase() + word.slice(1) }
const pack = (id, text, more) => { const is = parsed(text); return { id, title: is.title ?? named(id), about: is.opening ?? '', text, hash: hash(text), is, ...more } }

/** Packs that lie in a folder on this computer: Map of name to pack. `at` is where the files lie that come with one. */
function inFolder(folder, more) {
  const out = new Map()
  if (!folder || !isFolder(folder)) return out
  for (const name of filesIn(folder, (name, one) => one.isDirectory() || !name.endsWith('.md') || name === 'packs.md')) { const id = name.slice(0, -3), text = readText(path.join(folder, name)); if (text !== null) out.set(id, pack(id, text, { ...more(id), code: path.join(folder, id) })) }
  return out
}

export function shelfOf({ shelf, home }) {
  let last = null, stamp = null
  const mark = folder => { try { return fs.readdirSync(folder).map(name => { const one = fs.statSync(path.join(folder, name)); return `${name} ${one.mtimeMs} ${one.size}` }).join() } catch { return '' } }
  return {
    folder: shelf && path.join(shelf, 'packs'), home: path.join(home, 'packs'),
    /** Canon's own and those taken from elsewhere, which this person has whatever the project is. */
    own() {
      const print = `${mark(shelf ? path.join(shelf, 'packs') : '')}|${mark(path.join(home, 'packs'))}`
      if (last && stamp === print) return last
      stamp = print
      let from = {}
      try { from = readJson(path.join(home, 'packs', 'from.json'), {}) } catch {}
      last = new Map([...inFolder(shelf && path.join(shelf, 'packs'), () => ({ kind: 'canon', from: null })), ...inFolder(path.join(home, 'packs'), id => ({ kind: 'taken', from: from[id] ?? null }))])
      return last
    },
  }
}

/** Where a pack came from, as `canon.json` says it, and without a password that somebody wrote into the address. */
function source(written) {
  const said = words(written)
  if (!said?.includes('@') && !said?.includes('?') && !/#.*=/.test(said ?? '')) return said
  const at = said.lastIndexOf('#'), page = at > said.lastIndexOf('@') && !said.slice(at).includes('=') ? said.slice(at) : '', address = page ? said.slice(0, at) : said
  return path.isAbsolute(address) ? said : `${(/^https:/i.test(address) && addressOf(hidden(address).replace(/[?#].*$/, ''))) || hidden(address)}${page}`
}
/** Everything on the shelf of one project. Of two with the same name, the project's own counts. */
export function onShelf(d, own) {
  const out = new Map(own)
  for (const page of d.pages.values()) if (isPack(page.id) && page.id.split('/').length === 2) { const id = page.id.slice(6, -3); out.set(id, pack(id, page.text, { kind: 'project', from: source(d.raw.config.packs?.[id]) ?? (path.isAbsolute(own.get(id)?.from ?? '') ? own.get(id).from : null), page: page.id, code: own.get(id)?.code ?? null })) }
  return out
}
/** Where the files lie that come with a pack: the project's own folder beside its page, or else that of the pack it copies. */
export function packCode(d, one) {
  const its = one.kind === 'project' && d.raw.place ? path.join(d.raw.place, d.raw.folder, 'packs', one.id) : null
  return its && isFolder(its) ? its : one.code && isFolder(one.code) ? one.code : null
}
/** The packs that one leads to, by their names. */
export const leadsTo = (one, shelf) => [...new Set([...one.is.links.map(link => target(`packs/${one.id}.md`, link.to)).filter(id => id && isPack(id)).map(id => id.slice(6, -3)), ...one.is.packs.filter(row => row.how !== 'without').flatMap(row => row.names.map(name => packId(name.link ?? name.name)))])].filter(id => id !== one.id && shelf.has(id))
/** These packs with all that they lead to. */
export function withAll(ids, shelf) { const out = new Set(), go = id => { if (out.has(id) || !shelf.has(id)) return; out.add(id); leadsTo(shelf.get(id), shelf).forEach(go) }; ids.forEach(go); return [...out] }
/** The name of a pack as somebody wrote it: by its file or by its title. */
export function findPack(name, shelf) { const id = packId(name); return shelf.get(id) ?? [...shelf.values()].find(one => one.title.toLowerCase() === String(name).trim().toLowerCase()) ?? null }
export { pack }
