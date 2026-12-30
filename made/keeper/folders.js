// The folders that go out to workers, and what was built (canon/app/work/workers.md). What would go out is worked out
// by one plan, which `goes` only shows and `folder` carries out, so that the two can't differ.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { Refusal, LITTER, byBytes, inside } from './util.js'
import { filesIn, isFolder, isFile, readJson } from './store.js'
import { target, fileAt } from './pages.js'
import { isPack, packId } from './describe.js'
import { onShelf, withAll } from './packs.js'

/** A builder's notes and decisions, and tests, by their names. */
export const NOTES = /(^|\/)(NOTES\.md|decided\.jsonl|ideas\.jsonl|lines\.json)$/i
export const TESTS = /(^|\/)(tests?|__tests__|specs?)\/|(^|\/)[^/]*[._-](test|tests|spec)\.[a-z]+$|(^|\/)tests?([._-][^/]*)?\.(m?js|cjs|ts|py|sh|rb|rs)$/i
const SKIP = (name, one) => LITTER.test(name) || name === '.git' || (one?.isDirectory?.() && /(^|\/)node_modules$/.test(name))

export function folders({ place, reader }) {
  const at = (...way) => path.join(place, ...way)
  const kept = number => at('.canon', 'builds', String(number), 'made')
  /** The other parts whose folders lie inside the one of this part, below it. */
  const nested = (d, part) => { const own = d.folderOf(part); return !d.cut ? [] : d.parts.filter(one => one.name !== '*' && one.name !== part).map(one => path.posix.relative(own, d.folderOf(one.name))).filter(way => way && !way.startsWith('..')) }
  const without = names => (name, one) => SKIP(name, one) || names.includes(name)

  /** Where the files of a part are, with this build in its place or as they are in the project: { from, folder, files } or null. */
  function madeOf(d, s, part, builds) {
    const number = builds.find(n => s.jobOf.get(n)?.kind === 'build' && (!d.cut || s.jobOf.get(n).part === part))
    if (number !== undefined) {
      if (!isFolder(kept(number))) throw new Refusal('not_found', `What build ${number} made isn't here any more.`, 'Have it built again.')
      return { from: number, folder: kept(number), files: filesIn(kept(number), SKIP) }
    }
    // Software of one's own is read where it lies.
    const own = s.part(part)?.own
    if (own?.at) return own.all.length ? { from: 'here', folder: at(own.at), files: own.all } : null
    const folder = at(d.folderOf(part)), files = isFolder(folder) ? filesIn(folder, without(nested(d, part))) : []
    return files.length ? { from: 'here', folder, files } : null
  }

  /** Everything that goes out: { files: [{ to, from | data }], folders, pages, packs, lines, missing }. */
  function plan(d, s, own, { kind, part = null, from = null, builds = [], eyes = 'lines', lines = null, about = null, mends = [], known = null, given = null }) {
    const files = [], shown = [], missing = [], put = (to, more) => files.push({ to, ...more })
    const shelf = onShelf(d, own), pages = [...d.pages.keys()].sort(byBytes)
    if (!(kind === 'check' && eyes === 'wish')) {
      for (const id of pages) put(`canon/${id}`, { data: d.pages.get(id).text, page: id })
      for (const id of d.raw.others) put(`canon/${id}`, { from: at(d.raw.folder, id), other: true })
      // What the tests are tried with stays here: nobody who builds is to know how one gets to the places.
      const { pages: _, workers, tests, tickets, verify, ...config } = d.raw.config
      if (d.raw.files.has('canon/canon.json')) put('canon/canon.json', { data: JSON.stringify(config, null, 2) + '\n', other: true })
    }
    const mine = part !== null && part !== '*' ? d.part(part) : null
    const named = mine ? d.packsOf(mine) : { want: [], only: false, without: [] }
    let taken = [...shelf.keys()]
    if (kind === 'build') {
      if (d.first && d.packsOf(mine ?? d.parts[0]).only) taken = withAll(named.want, shelf)
      taken = taken.filter(id => !named.without.includes(id) || named.want.includes(id)).sort(byBytes)
      for (const id of taken) {
        const one = shelf.get(id)
        put(`shelf/${id}.md`, { data: one.text, pack: id })
        // A pack that the project has itself comes with the project's own files.
        const its = one.kind === 'project' ? d.raw.others.filter(name => name.startsWith(`packs/${id}/`)) : []
        for (const name of its) put(`shelf/${id}/${name.slice(id.length + 7)}`, { from: at(d.raw.folder, name), other: true })
        if (!its.length && one.code && isFolder(one.code)) for (const name of filesIn(one.code, SKIP)) put(`shelf/${id}/${name}`, { from: path.join(one.code, name), other: true })
      }
      put('shelf/packs.md', { data: listing(own, shelf, taken), other: true })
      const goal = { at: 'made/', from: null, files: [], left: [], notes: [], tests: [] }
      if (from != null) {
        const made = isFolder(kept(from)) ? { from, folder: kept(from), files: filesIn(kept(from), SKIP) } : s.jobOf.get(from)?.in_use ? { ...madeOf(d, s, part, []), from } : null
        if (!made?.files) throw new Refusal('not_found', `What build ${from} made isn't here any more, so it can't be changed.`, 'Have the part made anew.')
        goal.from = made.from
        for (const name of made.files) { put(`made/${name}`, { from: path.join(made.folder, name) }); goal.files.push(name) }
      }
      shown.push(goal)
      const want = new Set([...mine?.uses ?? []])
      for (const name of want) {
        const made = madeOf(d, s, name, builds)
        if (!made) { missing.push({ part: name }); continue }
        const left = made.files.filter(file => NOTES.test(file) || TESTS.test(file)), rest = made.files.filter(file => !left.includes(file))
        for (const file of rest) put(`parts/${name}/${file}`, { from: path.join(made.folder, file) })
        shown.push({ at: `parts/${name}/`, from: made.from, files: rest, left, notes: [], tests: [] })
      }
      const old = from != null ? readJson(at('.canon', 'builds', String(from), 'lines.json'), []) : []
      const seen = line => old.find(one => one.page === line.page && one.line === line.text) ?? old.find(one => one.line === line.text)
      const rows = [...(mine ?? d.parts[0]).lines.map(line => { const was = about && !about.some(one => one.page === line.page && one.line === line.text) ? seen(line) : null; return { number: line.number, page: line.page, line: line.text, seen: was?.seen ?? null, open: was?.open ?? null } }), ...mends.map(line => ({ number: line.number, page: line.page, line: line.text, seen: null, open: null, ...(line.pack ? { saw: line.saw } : {}) }))]
      put('lines.json', { data: JSON.stringify(rows, null, 1) + '\n', other: true })
      lines = rows.length
    } else if (kind === 'check' || kind === 'light') {
      const parts = d.parts.filter(one => one.name !== '*')
      for (const one of parts) {
        const made = madeOf(d, s, one.name, builds)
        const sub = path.posix.relative(d.settings.made, d.folderOf(one.name))
        const goal = `made/${sub ? sub + '/' : ''}`
        if (!made) { if (one.name === part || mine?.uses.includes(one.name) || part === '*') missing.push({ part: one.name }); continue }
        const left = made.files.filter(file => NOTES.test(file)), rest = made.files.filter(file => !left.includes(file))
        for (const file of rest) put(goal + file, { from: path.join(made.folder, file) })
        shown.push({ at: goal, from: made.from, files: rest, left, notes: [], tests: rest.filter(file => TESTS.test(file)) })
      }
    } else if (kind === 'sentences') {
      put('lines.json', { data: JSON.stringify(given ?? [], null, 1) + '\n', other: true })
    } else if (known) {
      for (const [name, value] of Object.entries(known.files)) put(name, { data: value, other: true })
      for (const [name, file] of Object.entries(known.pictures)) put(name, { from: file, other: true })
    }
    for (const folder of shown) { folder.notes = folder.files.filter(file => NOTES.test(file)); if (!folder.tests.length) folder.tests = folder.files.filter(file => TESTS.test(file)) }
    put('.canon-worker', { data: 'This folder belongs to an AI that is at work. From here, Canon starts no other.\n', other: true })
    // What the pages lead to that isn't there.
    for (const page of d.pages.values()) {
      for (const link of page.is.links) {
        const to = target(page.id, link.to)
        if (to && !d.pages.has(to) && !(isPack(to) && shelf.has(packId(to))) && !missing.some(one => one.page === page.id && one.to === to)) missing.push({ page: page.id, to })
        const file = to ? null : fileAt(page.id, link.to)
        if (file && link.image && !d.raw.others.includes(file) && !missing.some(one => one.page === page.id && one.to === file)) missing.push({ page: page.id, to: file })
      }
      for (const { how, names } of page.is.packs) if (how !== 'without') for (const one of names) if (!shelf.has(packId(one.link ?? one.name)) && !(one.link && d.pages.has(target(page.id, one.link) ?? '')) && !missing.some(old => old.page === page.id && old.to === (target(page.id, one.link) ?? one.name))) missing.push({ page: page.id, to: target(page.id, one.link) ?? `packs/${packId(one.name)}.md` })
    }
    return { files, folders: shown, pages: files.filter(one => one.page).map(one => one.page), packs: files.filter(one => one.pack).map(one => one.pack), lines: lines ?? 0, missing, also: files.filter(one => one.other).map(one => one.to).sort(byBytes) }
  }
  function listing(own, shelf, taken) {
    const row = id => `- [${shelf.get(id).title}](${id}.md): ${shelf.get(id).about}`
    const page = reader?.shelfPage?.()
    if (!page || taken.length < own.size) return `# Packs\n\nEverything that is on the shelf. Take what the pages name, and what fits where they name nothing.\n\n${taken.map(row).join('\n')}\n`
    const text = page.replace(/\]\((?:\.\/)?packs\//g, '](').replace(/\s*$/, '\n')
    const rest = taken.filter(id => !text.includes(`](${id}.md`))
    return rest.length ? `${text}\n## Also on this shelf\n\n${rest.map(row).join('\n')}\n` : text
  }

  /** Makes a new folder outside the project with what the plan says. */
  function carry(files, name, empty = []) {
    const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `canon-${name}-`)))
    try {
      for (const { to, from, data } of files) {
        const goal = path.join(folder, to)
        if (!inside(folder, goal)) continue
        fs.mkdirSync(path.dirname(goal), { recursive: true })
        if (from !== undefined) { if (isFile(from)) fs.copyFileSync(from, goal) } else fs.writeFileSync(goal, data)
      }
      for (const one of empty) fs.mkdirSync(path.join(folder, one), { recursive: true })
      return folder
    } catch (error) { fs.rmSync(folder, { recursive: true, force: true }); throw error }
  }
  /** Everything that was built, with these builds in their place. */
  function whole(d, s, builds) {
    const files = []
    for (const part of d.parts.filter(one => one.name !== '*')) {
      const made = madeOf(d, s, part.name, builds), sub = path.posix.relative(d.settings.made, d.folderOf(part.name))
      for (const file of made?.files ?? []) files.push({ to: path.posix.join(sub, file), from: path.join(made.folder, file) })
    }
    // What lies in the folder and belongs to no part goes along as it is.
    if (d.cut && isFolder(at(d.settings.made))) for (const file of filesIn(at(d.settings.made), without(d.parts.filter(one => one.name !== '*').map(one => path.posix.relative(d.settings.made, d.folderOf(one.name)))))) files.push({ to: file, from: at(d.settings.made, file) })
    return carry(files, 'whole')
  }
  return { plan, carry, whole, madeOf, nested, kept, SKIP }
}
/** What the first two lines of a builder's notes say, and which packs it used. */
export function notesOf(text) {
  const rows = String(text ?? '').split(/\r?\n/).slice(0, 20)
  const get = name => { const row = rows.find(row => new RegExp(`^\\W*${name}:`, 'i').test(row)); return row ? row.replace(new RegExp(`^\\W*${name}:\\W*?[ \\t]*`, 'i'), '').replace(/\*\*$/, '').trim() : null }
  return { start: get('Start'), packs: (get('Packs') ?? '').split(/[,;]|\band\b/).map(one => packId(one.replace(/[`*.]/g, ''))).filter(one => one && !['none', 'no', 'no-packs', '-'].includes(one)) }
}
