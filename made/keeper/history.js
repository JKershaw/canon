// What a page said before, and what has changed: from git, and from what the app has saved in .canon/history/.
import fs from 'node:fs'
import path from 'node:path'
import { hash, now, byBytes } from './util.js'
import { read, readText, readJson, isFolder, filesIn, writeWhole } from './store.js'
import { blobs } from './git.js'
import { parsed } from './describe.js'
import { beside } from './pages.js'

/** The lines that came, went or are different, as { was, is }. */
export const differences = (was, is) => {
  const a = was == null ? [] : parsed(was).lines.map(line => line.text), b = is == null ? [] : parsed(is).lines.map(line => line.text)
  return beside(a, b).filter(row => !['unchanged', 'moved'].includes(row.change)).map(row => ({ was: row.was === null ? null : a[row.was], is: row.is === null ? null : b[row.is] }))
}

/** What the app has saved: each time is a folder named after it, with the pages that were different then. */
export function saved(place, beside = null) {
  const root = path.join(place, '.canon', 'history'), about = path.join(root, 'by.json')
  const stamps = () => { try { return fs.readdirSync(root).filter(name => /^\d{4}-\d\d-\d\dT/.test(name)).sort() } catch { return [] } }
  const whenOf = stamp => stamp.replace(/^(\d{4}-\d\d-\d\dT\d\d)-(\d\d)-(\d\d)/, '$1:$2:$3').replace(/Z.*$/, 'Z')
  const notes = () => { try { return readJson(about, {}) } catch { return {} } }
  // What was found while somebody only looked waits with the person, until something is written here anyway.
  const found = () => { try { const list = beside ? readJson(beside, []) : []; return Array.isArray(list) ? list : [] } catch { return [] } }
  const stampOf = (when, taken) => { let stamp = when.replace(/:/g, '-'); while (taken(stamp)) stamp = stamp.replace(/(?:\.(\d+))?Z$/, (all, ms) => `.${String(Number(ms ?? 0) + 1).padStart(3, '0')}Z`); return stamp }
  const self = {
    all() {
      const by = notes(), here = stamps().map(stamp => ({ stamp, when: whenOf(stamp), by: by[stamp]?.by ?? 'app', gone: by[stamp]?.gone ?? [], first: by[stamp]?.first ?? false, pages: filesIn(path.join(root, stamp)).filter(name => name.endsWith('.md')) }))
      const more = found().filter(one => !here.some(other => other.stamp === one.stamp)).map(one => ({ stamp: one.stamp, when: whenOf(one.stamp), by: 'elsewhere', gone: one.gone, first: one.first, pages: Object.keys(one.pages).sort(byBytes) }))
      return more.length ? [...here, ...more].sort((a, b) => a.stamp < b.stamp ? -1 : 1) : here
    },
    text: (stamp, page) => readText(path.join(root, stamp, page)) ?? found().find(one => one.stamp === stamp)?.pages[page] ?? null,
    /** What each page said when it was last written down: Map of id to hash. */
    latest() { const out = new Map(); for (const one of self.all()) { for (const page of one.pages) out.set(page, hash(self.text(one.stamp, page))); for (const page of one.gone) out.delete(page) } return out },
    /** Writes down how these pages are now. `pages` is a Map of id to text, null for one that is gone. */
    keep(pages, by, when = now(), first = false) {
      if (!pages.size) return
      let stamp = when.replace(/:/g, '-')
      while (isFolder(path.join(root, stamp))) stamp = stamp.replace(/(?:\.(\d+))?Z$/, (all, ms) => `.${String(Number(ms ?? 0) + 1).padStart(3, '0')}Z`)
      const draft = path.join(place, '.canon', 'tmp', `history-${process.pid}-${stamp}`)
      for (const [id, text] of pages) if (text !== null) writeWhole(path.join(draft, id), text)
      const gone = [...pages].filter(one => one[1] === null).map(one => one[0])
      fs.mkdirSync(draft, { recursive: true }); fs.mkdirSync(root, { recursive: true })
      writeWhole(about, JSON.stringify({ ...notes(), [stamp]: { by, ...(gone.length ? { gone } : {}), ...(first ? { first } : {}) } }, null, 1) + '\n')
      fs.renameSync(draft, path.join(root, stamp))
    },
    /** The pages that are different from what was last written down, null for one that is gone. */
    changed(pages) {
      const known = self.latest(), fresh = new Map()
      for (const page of pages.values()) if (known.get(page.id) !== page.hash) fresh.set(page.id, page.text)
      for (const id of known.keys()) if (!pages.has(id)) fresh.set(id, null)
      return fresh
    },
    /** Compares the pages with what was last written down, and writes down what somebody has changed elsewhere. Gives how many. */
    notice(pages) {
      const first = !self.all().length, fresh = self.changed(pages)
      if (fresh.size) self.keep(fresh, 'elsewhere', now(), first)
      return fresh.size
    },
    /** The same without writing into the project: it is kept with the person. */
    note(pages, when = now()) {
      if (!beside || !pages.size) return
      const list = found(), had = new Set([...stamps(), ...list.map(one => one.stamp)])
      list.push({ stamp: stampOf(when, stamp => had.has(stamp)), first: !had.size, gone: [...pages].filter(one => one[1] === null).map(one => one[0]), pages: Object.fromEntries([...pages].filter(one => one[1] !== null)) })
      writeWhole(beside, JSON.stringify(list), 0o600, 0o700)
    },
    /** Puts what waited into the history of the project. Only while something is written there, with its lock. */
    settle() {
      const list = found()
      for (const one of list) if (!isFolder(path.join(root, one.stamp))) self.keep(new Map([...Object.entries(one.pages), ...one.gone.map(id => [id, null])]), 'elsewhere', whenOf(one.stamp), one.first)
      if (list.length) fs.rmSync(beside, { force: true })
    },
  }
  return self
}

const SEP = '\x1e', PART = '\x1f'
/** The commits that touched these folders, the newest first: [{ id, parent, when, who, mail, what, files: [{ how, name, was, is }] }]. */
export async function commitsOf(git, { rev = 'HEAD', folders = [], prefix = '', most = 200, since = null } = {}) {
  const said = await git.may(['log', rev, `--max-count=${most}`, ...(since ? [`--since=${since}`] : []), `--format=${SEP}%H${PART}%P${PART}%aI${PART}%an${PART}%ae${PART}%B${PART}`, '--raw', '--no-abbrev', '--no-renames', '-z', '--diff-merges=first-parent', '--', ...folders.map(one => `:(top,literal)${prefix}${one}`)])
  if (said === null) return []
  return said.split(SEP).slice(1).map(one => {
    const [id, parent, when, who, mail, what, rest = ''] = one.split(PART)
    const cells = rest.split('\0').map(cell => cell.replace(/^\n+/, '')).filter(Boolean), files = []
    for (let i = 0; i + 1 < cells.length; i += 2) { const at = /^:(\d+) (\d+) ([0-9a-f]+) ([0-9a-f]+) (\w)/.exec(cells[i]); if (!at) { i--; continue }
      // Links and other repositories aren't files.
      const [was, is] = [[at[1], at[3]], [at[2], at[4]]].map(([mode, id]) => mode.startsWith('100') ? id : null)
      if (was === null && is === null) continue
      files.push({ how: at[5], name: cells[i + 1].startsWith(prefix) ? cells[i + 1].slice(prefix.length) : cells[i + 1], was, is }) }
    return { id, parent: parent.split(' ')[0] || null, when: new Date(when).toISOString(), who, mail, what: what.trim(), files }
  })
}
/** Commits as `changes` answers them. */
export async function changesOf(git, commits, { folder = 'canon', made = 'made' }) {
  const wanted = new Set()
  const pagesOf = one => one.files.filter(file => file.name.startsWith(folder + '/') && file.name.endsWith('.md')).sort((a, b) => byBytes(a.name, b.name))
  for (const one of commits) for (const file of pagesOf(one)) for (const id of [file.was, file.is]) if (id) wanted.add(id)
  const texts = await blobs(git, [...wanted].map(id => [id, id]))
  const say = id => id === null ? null : texts.get(id)?.toString('utf8') ?? null
  return commits.map(one => ({ id: one.id, when: one.when, what: one.what, who: one.who, made: one.files.some(file => file.name.startsWith(made + '/')), pages: pagesOf(one).map(file => ({ page: file.name.slice(folder.length + 1), lines: differences(say(file.was), say(file.is)) })) }))
}
/** Every version of one page that git has, the newest first. */
export async function versionsOf(git, page, options) {
  const commits = await commitsOf(git, { ...options, folders: [page], most: 500 })
  const texts = await blobs(git, [...new Set(commits.flatMap(one => one.files.map(file => file.is)).filter(Boolean))].map(id => [id, id]))
  return commits.flatMap(one => one.files.filter(file => file.is && texts.has(file.is)).map(file => ({ when: one.when, by: 'git', text: texts.get(file.is).toString('utf8'), id: one.id })))
}
