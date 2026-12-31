// A copy to show: the window and everything that can be known, as plain files (canon/app/window/copy.md).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { hiderOf } from './private.js'
import { Refusal, bad, copyTree, filesIn, hash, inside, isFile, isFolder, isObject, json, listed, now, readJson, words, writeWhole } from './util.js'

const MARK = '.canon-copy.json'
export function sharing({ ask, place, looks, window: folders = [] }) {
  const home = os.homedir(), real = (() => { try { return fs.realpathSync(home) } catch { return home } })()
  const realPlace = (() => { try { return fs.realpathSync(place) } catch { return place } })()
  const quote = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const spool = process.env.CANON_HARBOUR_SPOOL ? path.resolve(process.env.CANON_HARBOUR_SPOOL) : null, temps = [...new Set([os.tmpdir(), (() => { try { return fs.realpathSync(os.tmpdir()) } catch { return os.tmpdir() } })()])]
  const worker = new RegExp(`(?:${temps.map(quote).join('|')}|(?:/private)?/var/folders/[^\\s"'\`)]+?/T|(?:/private)?/tmp)/canon-[\\w-]+`, 'g')
  const clean = text => { let out = text.replace(worker, '…'); if (spool) out = out.replaceAll(new RegExp(`${quote(spool)}(?:/[\\w-]+)*`, 'g'), '…'); for (const one of new Set([place, realPlace])) out = out.replaceAll(one, '…'); for (const one of [real, home]) if (one.length > 1) out = out.replaceAll(one, '~'); return out }
  // A single word is mostly one that the app reads, such as `done`. It is left alone unless somebody can have written under that name.
  const WRITTEN = new Set(['name', 'title', 'about', 'why', 'text', 'saw', 'notes', 'what', 'answer', 'chosen', 'says'])
  const walk = (value, hide, key) => typeof value === 'string' ? clean(/\s/.test(value) || WRITTEN.has(key) ? hide(value) : value) : Array.isArray(value) ? value.map(one => walk(one, hide, key)) : isObject(value) ? Object.fromEntries(Object.entries(value).map(([name, one]) => [name, walk(one, hide, name)])) : value
  const first = text => typeof text === 'string' ? text.split(/\r?\n/)[0] : text
  const plainJob = job => { const { harbour, said, message, tests, trying, ...rest } = job; return { ...rest, worker: job.worker == null ? null : ['claude', 'harbour'].includes(job.worker) ? job.worker : 'command', ...(tests ? { tests } : {}) } }

  /** `share` with a folder that ends in `.html`: the window's `docked.js` and `docked.css`, one docked part and the words of its page, in one file. */
  async function oneFile({ to, folder, agreed, part, main }) {
    const [js, css] = ['docked.js', 'docked.css'].map(name => main && isFile(path.join(main, name)) ? fs.readFileSync(path.join(main, name), 'utf8') : null)
    if (js === null || css === null) throw new Refusal('not_found', 'The window isn\'t here, and a file with a docked part consists of its `docked.js` and `docked.css`.', 'Install Canon again.')
    if (words(part) === null && part !== undefined && part !== null) throw bad('A part is named by its name.', 'Give the name of one.')
    if (to === place || inside(place, to) && (inside(path.join(place, 'canon'), to) || inside(path.join(place, '.canon'), to))) throw bad('A file can\'t go there, because the project itself lies there.', 'Choose a file of its own, such as docs/bookings.html.')
    if (isFolder(to)) throw bad(`${folder} is a folder, and this needs a file.`, 'Choose another name.')
    const list = await ask('docked')
    if (!Array.isArray(list) || !list.length) throw new Refusal('not_found', 'Nothing here exists twice.', 'A part that does has its files in canon/docking/PART/.')
    const name = words(part) ?? list[0].part, got = await ask('docked', { part: name })
    const project = await ask('project'), page = project.pages.find(one => one.id === got.page)
    const versions = await (async () => { try { return await ask('versions', { page: got.page }) } catch { return [] } })()
    const text = typeof versions?.[0]?.text === 'string' ? versions[0].text : page ? (page.lines ?? []).map(one => one.text).join('\n') : ''
    const value = walk({ ...got, ...(text ? { text } : {}) }, await hiderOf(looks))
    const safe = text => text.replace(/<\/(script|style)/gi, '<\\/$1'), json_ = JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
    const title = `${value.name ?? name}: today’s and the new one`, esc = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const page_ = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
${safe(css)}
html { background: #fff; color: #14222e; font: 16px/1.5 system-ui, sans-serif }
@media (prefers-color-scheme: dark) { html { background: #0e151c; color: #e8edf0 } }
body { margin: 0 auto; padding: 0 16px 48px; max-width: 75rem }
</style>
</head>
<body>
<h1>${esc(title)}</h1>
<div id="dk"></div>
<script type="application/json" id="dk-data">${json_}</script>
<script type="module">
${safe(js)}
docked(document.getElementById('dk'), JSON.parse(document.getElementById('dk-data').textContent), { can: false })
</script>
</body>
</html>
`
    if (isFile(to) && !agreed.includes('replace')) throw new Refusal('replace', `${folder} is there already.`, 'Agree to `replace`, or choose another name.', { files: [path.basename(to)] })
    writeWhole(to, page_, 0o644)
    return { folder: to, files: 1, part: name, day: now(), says: 'The words of the description are in it word for word. Read them before you give it to anybody.' }
  }

  return async function share({ folder, agreed = [], compare = 'committed', part } = {}) {
    if (!words(folder)) throw bad('It isn\'t said where the copy goes.', 'Name a folder.')
    const to = path.resolve(place, folder.replace(/^~(?=$|\/)/, home)), [main, ...others] = folders
    if (/\.html$/i.test(to)) return oneFile({ to, folder, agreed, part, main })
    if (!main || !isFile(path.join(main, 'index.html'))) throw new Refusal('not_found', 'The window isn\'t here, and a copy to show consists of it.', 'Install Canon again.')
    if (to === place || inside(path.join(place, 'canon'), to) || inside(path.join(place, '.canon'), to) || inside(to, place)) throw bad('A copy can\'t go there, because the project itself lies there.', 'Choose a folder of its own, such as docs/demo.')
    const safe = async (name, input) => { try { return await ask(name, input) } catch { return undefined } }, project = await ask('project')
    if (!project.pages.length) throw new Refusal('not_found', 'There is no description here yet, so there is nothing to show.', 'Write one first.')
    const pages = project.pages.map(page => page.id), jobs = (await safe('jobs')) ?? [], each = async (list, f) => { const out = {}; for (const one of list) { const value = await f(one); if (value !== undefined) out[one] = value } return out }
    const keep = new Set(), picture = line => { const wanted = line.picture && !line.accepted && (line.answer === false || line.answer === null); if (wanted) keep.add(path.basename(line.picture)); return wanted ? line : line.picture ? { ...line, picture: null } : line }
    const status = async input => { const one = await safe('status', input); if (!one) return undefined; const { left, ...rest } = one; return { ...rest, parts: (one.parts ?? []).map(part => ({ ...part, lines: part.lines.map(picture) })), working: [], next: null, left: null, stays: false } }
    const { place: _, ...shown } = project, all = { project: { ...shown, pages: project.pages.map(({ draft, ...page }) => page) } }
    // Both are `{ project, pages }`: the answer for the project itself, and one for each page under its id.
    all.standing = { project: (await safe('standing')) ?? [], pages: await each(pages, page => safe('standing', { page })) }
    const whole = await status(); all.status = { ...(whole ? { project: whole } : {}), pages: await each(pages, page => status({ page })) }
    // `docked` is one answer for each docked part, under its name, and the one without a part is made from them.
    const parts = (await safe('docked')) ?? []; all.docked = Array.isArray(parts) && parts.length ? await each(parts.map(one => one.part), async name => { const one = await safe('docked', { part: name }); return one && { ...one, sentence: parts.find(row => row.part === name)?.sentence ?? null } }) : undefined
    for (const name of ['matters', 'packs', 'explained', 'rounds']) all[name] = await safe(name)
    const stocks = await safe('stocks'); all.stocks = stocks && { ...stocks }
    all.review = await safe('review'); all.compare = await safe('compare', { from: compare, to: 'now' })
    all.changes = (await safe('changes'))?.map(({ who, by, author, ...one }) => ({ ...one, what: first(one.what) }))
    all.bench = await each(pages, page => safe('bench', { page })); all.versions = await each(pages, async page => (await safe('versions', { page }))?.map(({ who, author, ...one }) => ({ ...one, ...(one.what ? { what: first(one.what) } : {}) })))
    all.jobs = jobs.map(plainJob); all.job = await each(jobs.map(job => job.number), async number => { const one = await safe('job', { number }); return one && { job: plainJob(one.job), message: null, answer: one.answer ?? null, notes: one.notes ?? null, files: one.files ?? [] } })
    const costs = await safe('costs'); all.costs = costs && { ...costs, jobs: costs.jobs.map(plainJob) }
    const decide = await safe('decide'), own = one => one.kind === 'said' || one.said != null || one.tickets?.length
    all.decide = decide && { ...decide, happened: [], list: decide.list.filter(one => !own(one)), waits: Array.isArray(decide.waits) ? decide.waits.filter(one => !own(one)) : decide.waits }
    for (const one of [...all.decide?.list ?? [], ...Array.isArray(all.decide?.waits) ? all.decide.waits : []]) if (one.picture) keep.add(path.basename(one.picture))
    all.proposed = (await safe('proposed', { unquoted: true }))?.map(one => ({ ...one, beside: null, from: one.from && { kind: one.from.kind, when: one.from.when, name: null } }))
    // Of a ticket, nobody sees more than its ID and what became of it.
    all.tickets = (await safe('tickets'))?.map(({ id, state, lines }) => ({ id, state, lines })); all.ideas = (await safe('ideas'))?.filter(one => one.from !== 'person')
    const value = walk({ day: now(), ask: Object.fromEntries(Object.entries(all).filter(([, one]) => one !== undefined && one !== null)) }, await hiderOf(looks))

    // Everything is put together first, and only then does it take the place of the last copy.
    const files = new Map(), add = (from, way) => { for (const name of filesIn(from)) files.set(path.posix.join(way, name), () => fs.readFileSync(path.join(from, name))) }
    add(main, ''); for (const one of others) if (isFolder(one)) add(one, path.basename(one))
    files.delete('project.json')
    const light = looks.file('light'); if (isFolder(light)) for (const name of filesIn(light)) if (!/\.json$/.test(name)) files.set(`light/${name}`, () => fs.readFileSync(path.join(light, name)))
    for (const name of keep) { const from = looks.file('seen', name); if (isFile(from)) files.set(`seen/${name}`, () => fs.readFileSync(from)) }
    files.set('project.json', () => Buffer.from(JSON.stringify(value)))
    const last = readJson(path.join(to, MARK), {}), known = isObject(last.files) ? last.files : {}, at = name => path.join(to, ...name.split('/')), print = file => hash(fs.readFileSync(file))
    const way = [...files.keys()].filter(name => { for (let up = path.dirname(at(name)); inside(to, up) && up !== to; up = path.dirname(up)) if (isFile(up)) return true; return isFolder(at(name)) || (isFile(at(name)) && known[name] !== print(at(name))) })
    if (isFile(to)) throw bad(`${folder} is a file, and a copy needs a folder.`, 'Choose another name.')
    if (way.some(name => isFolder(at(name)))) throw bad(`A folder is in the way: ${way.find(name => isFolder(at(name)))}.`, 'Choose another folder.')
    if (way.length && !agreed.includes('replace')) throw new Refusal('replace', `Something else is in the way there, that Canon didn't write or that was changed since: ${listed(way.slice(0, 6))}${way.length > 6 ? ` and ${way.length - 6} more` : ''}.`, 'Agree to `replace`, or choose another folder.', { files: way })
    const next = {}; fs.mkdirSync(to, { recursive: true })
    for (const [name, read] of files) { const data = read(); writeWhole(at(name), data, 0o644); next[name] = hash(data) }
    for (const [name, was] of Object.entries(known)) if (!next[name] && inside(to, at(name)) && isFile(at(name)) && print(at(name)) === was) { fs.rmSync(at(name)); for (let up = path.dirname(at(name)); up !== to && inside(to, up); up = path.dirname(up)) { try { fs.rmdirSync(up) } catch { break } } }
    writeWhole(path.join(to, MARK), json({ day: value.day, files: next }), 0o644)
    return { folder: to, files: files.size + 1, day: value.day, says: 'The lines, the pages and the notes are in it word for word. Read them before you give it to anybody.' }
  }
}
export { copyTree }
