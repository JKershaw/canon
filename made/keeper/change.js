// What the changes have in common: numbers that are never used twice, jobs, words that mean the same, and pictures.
import fs from 'node:fs'
import path from 'node:path'
import { Refusal, flat, hash, hashOf, isObject, now, many, listed } from './util.js'
import { isFile, isFolder, readJson, readText, madeFiles, stat } from './store.js'
import { describe, parsed } from './describe.js'
import { OPEN, wouldBe } from './proposals.js'
import { folders as foldersOf } from './folders.js'
import { beside } from './pages.js'

const IMAGE = /\.(jpe?g|png|webp|gif|svg)$/i
export const bare = name => typeof name === 'string' ? name.replace(/^(seen|light)\//, '') : name

export function changing(core) {
  const { root, place, at } = core
  const built = foldersOf({ place, reader: core })

  /** The next number of its kind. Whatever was ever used isn't used again, also when somebody has deleted it. */
  function next(w, kind) {
    const file = path.join(root, 'last.json')
    w.last ??= readJson(file, {})
    const { known, raw } = w
    const used = {
      job: () => { let names = []; try { names = fs.readdirSync(path.join(root, 'builds')) } catch {} return [...names.map(Number), ...raw.jobs.map(job => job.number), ...Object.values(known.answers).flat().flatMap(one => [one.check, one.build])] },
      decide: () => [...known.decide, ...Object.values(known.decided).flat()].map(one => one.number),
      idea: () => [...known.ideas, ...known.said].map(one => one.number),
      proposal: () => known.proposals.map(one => one.number), round: () => [...known.rounds, ...raw.jobs].map(one => one.round), stock: () => known.stocks.stocks.map(one => one.number), light: () => known.light.rounds.map(one => one.number),
    }[kind]()
    const number = Math.max(0, w.last[kind] ?? 0, ...used.filter(n => Number.isInteger(n))) + 1
    w.last[kind] = number
    w.changes.json(file, w.last)
    return number
  }
  /** A job to change. It is written with everything else. */
  function job(w, number) {
    w.jobs ??= new Map()
    if (w.jobs.has(Number(number))) return w.jobs.get(Number(number))
    const one = w.raw.jobs.find(job => job.number === Number(number))
    if (!one) throw new Refusal('not_found', `There is no job ${number}.`, 'Look at the list of them.')
    return putJob(w, structuredClone(one))
  }
  function putJob(w, one) {
    w.jobs ??= new Map()
    w.jobs.set(one.number, one)
    return one
  }
  const saveJobs = w => { for (const one of w.jobs?.values() ?? []) w.changes.json(path.join(root, 'builds', String(one.number), 'job.json'), core.shared('job', one)) }
  /** Writes with jobs. */
  const write = (f, options) => core.write(async w => { const out = await f(w); keepWords(w); saveJobs(w); return out }, options)

  /** words/ has every page that a build in use was made from, once, under the SHA-256 of its bytes, and no other. */
  function keepWords(w) {
    const folder = path.join(root, 'words'), jobs = [...new Map([...w.raw.jobs, ...(w.jobs?.values() ?? [])].map(job => [job.number, job])).values()].filter(job => job.kind === 'build' && isObject(job.made_from))
    const madeAt = job => path.join(root, 'builds', String(job.number)), pages = job => Object.entries(job.made_from).filter(([id]) => id.endsWith('.md'))
    // A fresh checkout has no made/, so what is kept goes by what was in use as well.
    const kept = new Set(jobs.filter(job => job.in_use || isFolder(path.join(madeAt(job), 'made'))).map(job => job.number))
    for (const part of new Set(jobs.map(job => job.part))) for (const job of jobs.filter(job => job.part === part && !job.in_use && job.was_in_use).sort((a, b) => Date.parse(b.was_in_use) - Date.parse(a.was_in_use)).slice(0, 5)) kept.add(job.number)
    for (const stock of w.known.stocks.stocks) for (const of of w.s.builds.values()) { const one = of?.then(stock.when); if (one) kept.add(one.number) }
    const wanted = new Set()
    for (const job of jobs.filter(job => kept.has(job.number))) for (const [id, print] of pages(job)) {
      wanted.add(print)
      // Only one that was in use has its pages kept there, and one that waits for that doesn't yet.
      if (!job.in_use && !job.was_in_use || isFile(path.join(folder, print))) continue
      const text = [readText(path.join(madeAt(job), 'pages', id)), w.d.pages.get(id)?.text, id.startsWith('packs/') ? w.own.get(id.slice(6, -3))?.text : null].find(text => typeof text === 'string' && hash(text) === print)
      if (text !== undefined) w.changes.write(path.join(folder, print), text)
    }
    let there = []
    try { there = fs.readdirSync(folder) } catch {}
    for (const name of there) if (/^[0-9a-f]{64}$/.test(name) && !wanted.has(name)) w.changes.remove(path.join(folder, name))
  }

  /** The line that somebody means by its number, or that it is another one now. */
  function lineAt(w, part, number, text) {
    const line = w.s.lines.get(part.name).find(line => line.number === Number(number))
    if (text !== undefined && text !== null && (!line || line.text !== flat(text))) throw new Refusal('changed', line ? 'This line reads differently now.' : `There is no line ${number} any more.`, 'Look at it as it is now, and answer that.', { text: line?.text ?? null, is: line ? { page: line.page, line: line.number } : null })
    if (!line) throw new Refusal('not_found', `${part.name === '*' ? 'The whole' : part.name} has no line ${number}.`, `Its lines are 1 to ${part.lines.length}.`)
    return line
  }

  /** The old words of these lines mean the same as the new ones: everything that is known goes along. [{ page, was, is, to }] */
  function same(w, pairs) {
    const { known, d } = w
    pairs = pairs.map(({ page, was, is, to, any }) => ({ any, page, was: flat(was), is: flat(is), to: to ?? page })).filter(one => one.was && one.is && (one.was !== one.is || one.to !== one.page))
    if (!pairs.length) return
    const hit = (page, line) => typeof line === 'string' ? pairs.find(one => one.page === page && one.was === line) : null
    const move = one => { const to = hit(one.page, one.line); if (to) { one.page = to.to; one.line = to.is } return to }
    for (const [part, list] of Object.entries(known.answers)) if (list.some(one => hit(one.page, one.line))) {
      w.save('answers', { ...known.answers, [part]: list.map(one => { const to = hit(one.page, one.line); return to ? { ...one, page: to.to, line: to.is, ...(to.was === to.is ? {} : one.was != null ? one.was === to.is ? { was: undefined } : {} : { was: one.line }) } : one }) })
    }
    for (const one of known.matters) { move(one); for (const other of one.behind ?? []) move(other) }
    for (const list of Object.values(known.decided)) list.forEach(move)
    for (const one of known.decide) (one.about ?? []).forEach(move)
    for (const one of known.stocks.stocks) (one.open ?? []).forEach(move)
    for (const one of known.said) [one.about].flat().filter(isObject).forEach(move)
    for (const one of known.tickets) for (const line of one.lines ?? []) { const to = hit(line.page, line.text); if (to) { line.page = to.to; line.text = to.is } }
    for (const one of known.proposals) if (OPEN.includes(one.state)) for (const line of one.lines) { const to = line.was != null && hit(line.page, line.was); if (to) { if (line.text === line.was) line.text = to.is; line.page = to.to; line.was = to.is } else { const after = hit(line.page, line.after); if (after) line.after = after.is } }
    for (const name of ['matters', 'decided', 'decide', 'stocks', 'said', 'tickets', 'proposals']) w.save(name, known[name])
    for (const pair of pairs) if (pair.was !== pair.is) {
      const part = d.pages.get(pair.page)?.part ?? d.pages.get(pair.to)?.part
      for (const [name, of] of w.s.builds) if (of?.now && (name === part || !part || part === '*')) { const one = job(w, of.now.number); one.same = [...one.same ?? [], { page: pair.any ? null : pair.to, was: pair.was, is: pair.is }] }
    }
  }
  /** The page only says now what the software does already. Gives the parts for which that isn't enough, because something else on it has changed. */
  function fits(w, id, text) {
    const rest = []
    for (const [name, of] of w.s.builds) {
      const build = of?.now
      if (!isObject(build?.made_from) || !(id in build.made_from) && w.d.pages.get(id)?.part !== name) continue
      const since = w.s.part(name).since, other = [...since.rows, ...since.others].some(row => row.page === id) || since.lost.includes(id)
      if (!(id in build.made_from)) { if (w.d.pages.get(id)?.part === name) rest.push(name); continue }
      if (other && w.d.pages.get(id)?.part === name) rest.push(name)
      const one = job(w, build.number)
      // The hash holds for this text alone, and only if nothing else differs. The words are noted in any case, for
      // whatever else is on the page or is saved after it.
      if (!other) one.also_fits = { ...one.also_fits, [id]: hash(text) }
      const was = w.d.pages.get(id)?.is.lines.map(line => line.text) ?? [], is = describeOne(text)
      one.same = [...one.same ?? [], ...beside(was, is).filter(row => !['unchanged', 'moved'].includes(row.change)).map(row => ({ page: id, was: row.was === null ? null : was[row.was], is: row.is === null ? null : is[row.is] }))]
    }
    return rest
  }
  /** What lines said the same as somebody agreed to in a proposal, when the page is changed so. */
  function agreedSame(w, pages) {
    const pairs = []
    for (const one of w.known.proposals) if ([...OPEN, 'making', 'made'].includes(one.state)) for (const line of one.lines) if (line.out == null && line.same && line.was != null && line.text != null && line.was !== line.text && pages.has(line.page)) {
      const was = w.d.pages.get(line.page)?.is.lines.some(old => old.text === line.was), is = pages.get(line.page) !== null && describeOne(pages.get(line.page)).some(text => text === line.text), stays = pages.get(line.page) !== null && describeOne(pages.get(line.page)).includes(line.was)
      if (was && is && !stays) pairs.push({ page: line.page, was: line.was, is: line.text })
    }
    return pairs
  }

  /** What is known when somebody answers: the revision, and whether there was more. */
  const revision = () => core.revision()
  function addAnswers(w, part, entries) { if (entries.length) w.save('answers', { ...w.known.answers, [part]: [...w.known.answers[part] ?? [], ...entries.map(one => Object.fromEntries(Object.entries(one).filter(([, value]) => value !== undefined)))] }) }

  function idea(w, { text, page = null, from, when }) {
    const said = typeof text === 'string' ? text.trim() : ''
    if (!said || w.known.ideas.some(one => one.text === said && one.state === 'kept')) return null
    const number = next(w, 'idea')
    w.save('ideas', [...w.known.ideas, { number, when: when ?? now(), text: said, page: page ?? null, from, state: 'kept' }])
    return number
  }

  /** Takes a picture into `seen/` or `light/`: from a file or a `data:` address. Gives its name there, or null. */
  function picture(w, folder, name, given, from) {
    if (typeof given !== 'string' || !given) return null
    const inline = /^data:image\/([\w+]+);base64,(.*)$/s.exec(given)
    if (inline) { const data = Buffer.from(inline[2], 'base64'), file = `${name}.${{ jpeg: 'jpg', 'svg+xml': 'svg' }[inline[1]] ?? inline[1]}`; if (!data.length || !IMAGE.test(file)) return null; w.changes.write(path.join(root, folder, file), data); return file }
    if (/^data:/.test(given)) return null
    const full = path.isAbsolute(given) ? given : from ? path.join(from, given) : null
    if (full && IMAGE.test(full)) {
      // A worker can only hand over a file of its own folder, and no link.
      try {
        const info = fs.lstatSync(full)
        const real = fs.realpathSync(full), home = from ? fs.realpathSync(from) : null
        if (info.isFile() && (!home || real.startsWith(home + path.sep)) && info.size < 30e6) { const file = `${name}${path.extname(full).toLowerCase()}`; w.changes.write(path.join(root, folder, file), fs.readFileSync(full)); return file }
      } catch {}
    }
    // One that is there already.
    const own = path.basename(bare(given))
    return isFile(path.join(root, folder, own)) ? own : null
  }
  /** Pictures that nothing refers to any more go. */
  function tidySeen(w) {
    const folder = path.join(root, 'seen')
    if (!isFolder(folder)) return
    const used = new Set(), use = name => { if (typeof name === 'string') used.add(path.basename(bare(name))) }
    for (const one of Object.values(w.known.answers).flat()) use(one.picture)
    for (const one of w.known.decide) use(one.picture)
    for (const one of [...w.known.said, ...w.known.tickets]) { use(one.picture); [one.ask].flat().filter(Boolean).forEach(ask => use(ask.picture)) }
    for (const name of fs.readdirSync(folder)) if (!used.has(name) && Date.now() - (stat(path.join(folder, name))?.mtimeMs ?? Date.now()) > 3600000) w.changes.remove(path.join(folder, name))
  }
  /** The hash of what lies in the folder of a part. */
  const printOf = (d, part) => { const folder = at(d.folderOf(part)), inner = built.nested(d, part); return isFolder(folder) ? hashOf(madeFiles(folder, name => inner.includes(name))) : null }
  /** The pages as a proposal would have them, described like the others. */
  function asProposed(v, number) {
    const one = v.raw.known.proposals.find(one => one.number === number)
    if (!one) throw new Refusal('not_found', `There is no proposal ${number}.`, 'Look which ones there are.')
    if (['made', 'left'].includes(one.state)) return v.d
    const { texts, lost } = wouldBe(v.d, one)
    if (lost.length) throw new Refusal('changed', `The pages have changed meanwhile, and the place of ${many(lost.length, 'line')} of proposal ${number} isn't clear any more: ${listed(lost.map(line => `"${line.was ?? line.text}"`))}.`, 'Look at these lines again, or take them out.')
    return describe(v.raw, { chosen: v.d.first, texts, place: core.looking ? null : place })
  }
  return { next, job, putJob, saveJobs, write, lineAt, same, fits, agreedSame, revision, addAnswers, idea, picture, tidySeen, printOf, asProposed, built }
}
const describeOne = text => parsed(text).lines.map(line => line.text)
