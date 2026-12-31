// Everything that can be asked of the Keeper (canon/app/service.md, "Asking"). Nothing here changes the project.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { Refusal, now, isObject, capital, many, listed, short, flat, words, plain, bareWords, ended } from './util.js'
import { isFolder, isFile, readText, readJson, filesIn, stat, parseJson } from './store.js'
import { commitReader, diskReader } from './load.js'
import { gitIn, addressOf, blobs } from './git.js'
import { commitsOf, changesOf, versionsOf, differences } from './history.js'
import { RUNNING, inARow } from './state.js'
import { onShelf, leadsTo, findPack, packCode } from './packs.js'
import { review as reviewOf, compare as compareOf, builtFrom, idOf, LISTS } from './snapshot.js'
import { minutesOf, cents, together } from './price.js'
import { OPEN, wouldBe, numbered, partsOf, around, fromOf } from './proposals.js'
import { foundClaude } from './person.js'
import { packId, parsed, describe } from './describe.js'
import { CANON, repository } from './remote.js'
import { hasDocked } from './docked.js'

export const pageIn = (d, given) => {
  const id = typeof given === 'string' ? path.posix.normalize(given.replace(/^canon\//, '')) : null
  const page = id && (d.pages.get(id) ?? d.pages.get(id + '.md') ?? [...d.pages.values()].find(one => one.title.toLowerCase() === id.toLowerCase()))
  if (!page) throw new Refusal('not_found', `There is no page ${given ?? 'without a name'}.`, 'Look which pages there are.')
  return page
}
export const partIn = (d, given) => {
  const part = given === undefined || given === null ? (d.cut ? null : d.parts[0]) : d.part(given) ?? (given === '*' || given === d.name ? d.whole ?? d.parts[0] : null) ?? d.parts.find(one => one.name.toLowerCase() === String(given).toLowerCase())
  if (!part) throw new Refusal(given == null ? 'bad_input' : 'not_found', given == null ? 'It wasn\'t said which part.' : `There is no part called ${given}.`, `These are the parts: ${listed(d.parts.map(one => one.name === '*' ? `${d.name}, which is the whole` : one.name)) || 'none yet'}.`)
  return part
}

export function asks(core) {
  const { me, place, looking, at, root, repo, git } = core
  const jobsRoot = looking ? `${repo.folder}.canon` : root
  /** What a worker did for a project that is only for looking lies with the person. */
  const ownJobs = () => { if (!looking) return []; const out = []; try { for (const n of fs.readdirSync(path.join(jobsRoot, 'builds'))) { const job = readJson(path.join(jobsRoot, 'builds', n, 'job.json'), null); if (job) out.push(job) } } catch {} return out.sort((a, b) => a.number - b.number) }
  const jobsOf = v => looking ? [...v.raw.jobs, ...ownJobs()] : v.raw.jobs
  const kept = job => !looking && isFolder(path.join(root, 'builds', String(job.number), 'made'))

  const lineRow = line => {
    const out = { number: line.number, page: line.page, line: line.number, text: line.text, firm: line.firm }
    if (line.kind !== 'untried' && line.answer !== undefined) out.answer = line.answer
    for (const key of ['saw', 'picture', 'by', 'when', 'mend', 'accepted', 'carried', 'before', 'turned', 'stale', 'matters', 'words', 'unmade', 'in', 'conflicting']) if (line[key] !== undefined && line[key] !== null && line[key] !== false || (['before', 'turned'].includes(key) && line[key] !== undefined)) out[key] = line[key]
    if (line.conflicting && line.against) out.against = { answer: line.against.entry.answer ?? null, saw: line.against.entry.saw ?? null, by: line.against.entry.by ?? null, when: line.against.entry.when ?? null }
    if (line.asked) out.asked = { answer: line.asked.answer ?? null, accepted: line.asked.accepted ?? null, when: line.asked.when ?? null }
    return out
  }
  const nameOf = (d, part) => part === '*' ? d.name : part
  function why(part, d, s) {
    const since = part.since, n = since?.rows.length ?? 0, mends = (part.mends?.own.length ?? 0) + (part.mends?.whole.length ?? 0)
    if (part.name === '*' && s.parts.length > 1 && s.parts.every(one => one.name === '*' || !one.build && hasDocked(d.raw, one.name))) return 'What exists twice is not built here, and nothing about it is due.'
    if (part.name !== '*' && !part.build && hasDocked(d.raw, part.name)) return 'It exists twice, the one in use and one made from its pages, and nothing of it was built here. Nothing about it is due.'
    if (part.own?.choose) return 'There is software in more than one folder, and it isn\'t known which is meant.'
    if (part.own && !part.build && part.lines.every(line => !line.list.length)) return 'It is there already, and nobody has tried it yet.'
    if (part.state === 'never_built') return part.name === '*' ? 'Nothing of it is built yet.' : 'It was never built.'
    if (part.state === 'unknown') return 'It isn\'t known what was built.'
    if (part.state === 'changed') return `${capital(listed([n && !part.own && `${many(n, 'line')} changed on its pages since it was built`, !n && since.own?.length && `a page of it changed since it was built, and its old words aren't there any more`, since.packs.length && `the pack ${listed(since.packs.map(one => one.name))} ${since.packs.some(one => one.how === 'new') ? 'came to its pages' : since.packs.some(one => one.how === 'gone') ? 'isn\'t wanted any more' : 'has changed'}`, mends && `${many(mends, 'line')} ${mends === 1 ? 'is' : 'are'} to be mended`].filter(Boolean)))}.`
    if (part.state === 'not_true') return part.not_true ? `${capital(many(part.not_true, 'line'))} ${part.not_true === 1 ? 'isn\'t' : 'aren\'t'} true.` : ended(`The project's own tests found something: ${short(part.tests.not_ok[0], 120)}`)
    if (part.state === 'not_checked') { const stale = part.due.filter(line => line.kind === 'stale').length, against = part.due.filter(line => line.kind === 'conflicting').length; return `${capital(many(part.due.length, 'line'))} ${part.due.length === 1 ? 'has' : 'have'} to be tried${stale ? `, ${stale} of them because a part beside it was made anew` : ''}${against ? `, ${against} of them because two answers disagree` : ''}.` }
    if (part.state === 'to_look_at') return `Nobody could tell about ${many(part.cannot_tell, 'line')}.`
    if (part.state === 'perhaps_changed') return `${capital(listed([since.others.length && `${listed([...new Set(since.others.map(row => d.pages.get(row.page)?.title ?? row.page))])} changed since it was built`, since.parts.length && `${listed(since.parts)} ${since.parts.length === 1 ? 'is another one' : 'are other ones'} than when it was built or last checked`, since.unknown && 'it wasn\'t written down from which pages it was made'].filter(Boolean)))}. Whether it has to be built or tried again is yours to say.`
    // Never that all is right while a line isn't true or hasn't been tried.
    const open = part.lines.filter(line => !['true', 'accepted'].includes(line.kind)).length
    const fine = open ? `Nothing here is waiting to be done, but ${many(open, 'line')} ${open === 1 ? 'isn\'t' : 'aren\'t'} known to be true.` : 'Everything is as it should be.'
    return since?.shelf?.length ? `${fine} The pack ${listed(since.shelf)}, which its builder took from the shelf, has another version now.` : fine
  }

  /** What is of little use for as long as something that matters most isn't true: a sentence for each part, and the lines that it is about. */
  function idle(s) {
    const parts = new Map(), lines = new Map()
    for (const line of s.allLines) if (line.mark && line.kind === 'not_true') for (const one of line.mark.behind ?? []) for (const other of s.allLines) {
      if (other === line || !(one.page ? other.page === one.page && other.text === one.line : other.part === one.part) || lines.has(other)) continue
      lines.set(other, line); parts.set(other.part, (parts.get(other.part) ?? new Map()).set(line, (parts.get(other.part)?.get(line) ?? 0) + 1))
    }
    const say = (line, n) => `As long as this isn't so, what ${n === 1 ? 'this line says is' : `these ${n} lines say is`} of little use: "${short(bareWords(line.text), 100)}".`
    return { of: part => [...parts.get(part) ?? []].map(([line, n]) => say(line, n)).join(' '), at: line => lines.has(line) ? say(lines.get(line), 1) : null }
  }

  /** "Named before all others, wherever lines are listed": a line that matters most and isn't true, or that nobody has tried. */
  const urgent = line => line.matters && ['not_true', 'untried', 'stale', 'conflicting'].includes(line.kind) ? 0 : 1
  const first = lines => [...lines].sort((a, b) => urgent(a) - urgent(b))

  async function status({ page } = {}) {
    const { v, d, s, raw, tell, c } = await core.told()
    const at_ = page == null || page === '' ? null : pageIn(d, page).id
    const rests = idle(s)
    const parts = s.parts.map(part => {
      const own = raw.jobs.filter(job => job.part === part.name || (!d.cut && job.kind !== 'light' && job.part != null && job.part !== '*')), told = own.filter(job => typeof job.cost === 'number')
      const before = part.name === '*' ? null : s.builds.get(part.name).all.filter(job => !job.in_use && job.was_in_use && kept(job)).sort((a, b) => Date.parse(a.was_in_use) - Date.parse(b.was_in_use)).at(-1)
      const out = {
        name: part.name, page: part.page, state: part.state, why: [why(part, d, s), rests.of(part.name)].filter(Boolean).join(' '), lines: first(part.lines).map(line => { const waits = rests.at(line); return { ...lineRow(line), ...(waits ? { waits } : {}) } }), true: part.true, not_true: part.not_true, cannot_tell: part.cannot_tell, accepted: part.accepted, conflicting: part.conflicting, stale: part.stale, carried: part.carried,
        cost: told.length ? cents(told.reduce((sum, job) => sum + job.cost, 0)) : null, built: part.build?.ended ?? null, back: before ? before.ended ?? before.was_in_use : null, gone: part.gone ?? [], due: first(part.due).map(line => line.number), uses: part.uses,
      }
      if (part.name !== '*' && hasDocked(d.raw, part.name)) out.docked = true
      if (part.name !== '*') Object.assign(out, { again: inARow(s, part.build), replaced: part.replaced, number: part.build?.number ?? null })
      if (part.tests) out.tests = part.tests
      out.own = part.own?.at ? { at: part.own.at, files: part.own.files } : part.own ? { at: null, files: [], choose: part.own.choose } : null
      return out
    })
    const told = raw.jobs.filter(job => typeof job.cost === 'number'), working = jobsOf(v).filter(job => RUNNING.includes(job.state))
    const next = tell.next(at_)
    return {
      sentences: tell.sentences(at_), next, parts, working, decide: tell.waiting().length, cost: told.length ? cents(told.reduce((sum, job) => sum + job.cost, 0)) : null, left: c.left, stays: false, first: d.first, good: tell.goodEnough().is,
      ...(looking && repo.about().failed ? { failed: { when: repo.about().failed, said: repo.about().said, next: repo.about().next ?? null } } : {}),
    }
  }

  async function project() {
    const { v, d, s, raw, c } = await core.told(), light = core.lights(v)
    const fresh = new Set(c.fresh.lines.map(line => `${line.page}\n${line.number}`)), newPages = new Set(c.fresh.pages)
    const asked = new Map(), ask = (page, one) => asked.set(page, [...asked.get(page) ?? [], one])
    for (const list of Object.values(raw.known.decided)) for (const one of list) if (one.answer === undefined && d.pages.has(one.page)) ask(one.page, { text: one.asked || one.decided, decided: one.decided })
    for (const one of raw.known.decide) if (one.state === 'open' && one.text) for (const page of new Set((one.about ?? []).map(place => place.page))) if (d.pages.has(page) && ['light', 'said', 'contradiction'].includes(one.kind)) ask(page, { text: one.text })
    const order = [], go = id => { order.push(id); d.pages.get(id).children.forEach(go) }
    for (const page of d.pages.values()) if (!page.parent) go(page.id)
    const pages = order.map(id => {
      const page = d.pages.get(id), part = page.part === null ? null : s.part(page.part), known = part ? new Map(part.lines.filter(line => line.page === id).map(line => [line.number, line])) : new Map()
      const draft = looking ? null : readText(path.join(root, 'drafts', id)), lit = light.get(id)
      return {
        id, title: page.title, parent: page.parent, text: page.text, links: page.links, state: part?.state ?? null, part: page.part, ...(draft !== null && draft !== page.text ? { draft } : {}), ...(newPages.has(id) ? { new: true } : {}),
        ...(lit ? { light: { by: lit.by, loose: lit.loose, ...(lit.red !== undefined ? { red: lit.red } : {}) } } : {}),
        lines: page.lines.map(({ number, row, text, firm }) => {
          const line = known.get(number), out = { number, row, text, firm }
          if (line && line.kind !== 'untried') { out.answer = line.accepted || line.answer === true ? 'true' : line.answer === false ? 'not_true' : 'cannot_tell'; if (line.saw) out.saw = line.saw }
          if (fresh.has(`${id}\n${number}`)) out.new = true
          if (line?.matters) out.matters = line.matters
          if (line?.stale) out.stale = line.stale
          if (line?.conflicting) out.conflicting = true
          return out
        }),
        questions: asked.get(id) ?? [],
      }
    })
    const drafts = looking ? [] : filesIn(path.join(root, 'drafts')).filter(id => id.endsWith('.md') && !d.pages.has(id)).map(id => ({ id, text: readText(path.join(root, 'drafts', id)) }))
    const missing = [...d.pages.values()].flatMap(page => page.missing.map(to => ({ page: page.id, to })))
    return {
      name: d.name ?? c.about.name, first: d.first, pages, place, looking, as_of: looking ? raw.when ?? null : null, kind: c.kind, own: s.parts.some(part => part.own),
      ...(c.loose ? { loose: c.loose } : {}), ...(c.choose ? { choose: c.choose } : {}), ...(drafts.length ? { drafts } : {}), ...(missing.length ? { missing } : {}), ...(raw.damaged.length ? { damaged: raw.damaged } : {}),
      ...(looking ? { branch: raw.branch ?? null, branches: await repo.branches().catch(() => []), version: raw.kind === 'package' ? core.version : null, built: raw.hasKnown, ...(repo.about().failed ? { failed: { when: repo.about().failed, said: repo.about().said, next: repo.about().next ?? null } } : {}) } : {}),
    }
  }

  // ---- what was said before

  async function versions({ page }) {
    const { d, raw } = await core.current(), id = d.pages.get(page)?.id ?? (typeof page === 'string' && page.endsWith('.md') ? page.replace(/^canon\//, '') : pageIn(d, page).id)
    const out = []
    if (looking) { if (raw.kind === 'commit' && raw.rev !== 'shelf') out.push(...await versionsOf(gitIn(repo.folder, { bare: true }), `${raw.folder}/${id}`, { rev: raw.rev })); const hub = await repo.hub(); if (hub) out.push(...(await hubChanges(hub, raw)).filter(one => one.texts.has(id)).map(one => ({ when: one.when, by: 'git', text: one.texts.get(id), id: one.id }))) }
    else {
      const in_ = await core.inGit()
      if (in_?.head) out.push(...await versionsOf(git, `${raw.folder}/${id}`, { prefix: in_.prefix }))
      for (const one of core.past.all()) if (one.pages.includes(id)) out.push({ when: one.when, by: one.by, text: core.past.text(one.stamp, id) })
    }
    out.sort((a, b) => Date.parse(b.when) - Date.parse(a.when) || (a.by === 'git') - (b.by === 'git'))
    if (!out.length && !d.pages.has(id)) throw new Refusal('not_found', `There is no page ${page}, and there never was one that is known.`, 'Look which pages there are.')
    // The same words one after the other are one version, from when they were first seen.
    return out.filter((one, i) => out[i + 1]?.text !== one.text).map(({ when, by, text }) => ({ when, by, text }))
  }
  async function hubChanges(hub, raw, pages = 1) {
    const out = []
    for (let n = 1; n <= pages; n++) for (const row of await hub.commits(n)) {
      const one = await hub.commit(row.sha), texts = new Map(), files = (one.files ?? []).filter(file => file.filename.startsWith(raw.folder + '/') && file.filename.endsWith('.md'))
      const list = []
      for (const file of files) {
        const id = file.filename.slice(raw.folder.length + 1), is = file.status === 'removed' ? null : (await hub.file(row.sha, file.filename))?.toString('utf8') ?? null, was = file.status === 'added' || !one.parents[0] ? null : (await hub.file(one.parents[0].sha, file.previous_filename ?? file.filename))?.toString('utf8') ?? null
        if (is !== null) texts.set(id, is)
        list.push({ page: id, lines: differences(was, is) })
      }
      out.push({ id: row.sha, when: row.commit.author.date, what: row.commit.message, who: row.commit.author.name, made: (one.files ?? []).some(file => file.filename.startsWith('made/')), pages: list, texts })
    }
    return out
  }
  async function changes({ since, part, more } = {}) {
    const { d, raw } = await core.current(), folder = raw.folder, made = d.settings.made, mine = part == null ? null : partIn(d, part)
    let out = []
    const from = since == null ? null : /^\d{4}-\d\d(-\d\d)?/.test(since) ? Date.parse(since) : null
    if (since != null && from === null && !/^[0-9a-f]{4,64}$/i.test(since) || Number.isNaN(from)) throw new Refusal('bad_input', `"${since}" is neither a day nor a commit.`, 'Give a day, such as 2026-12-24.')
    if (looking) {
      const hub = await repo.hub()
      if (hub) out = (await hubChanges(hub, raw, Math.max(1, Number(more) || 1)).catch(error => { if (!raw.names?.length) throw error; return [] })).map(({ texts, ...one }) => one)
      else if (raw.kind === 'commit') { const by = gitIn(repo.folder, { bare: true }); out = await changesOf(by, await commitsOf(by, { rev: raw.rev, folders: [folder, made], most: 300 }), { folder, made }) }
    } else {
      const in_ = await core.inGit()
      if (in_?.head) {
        const names = await core.uncommitted(), pages = names.filter(name => name.startsWith(folder + '/') && name.endsWith('.md')).sort(), built = names.some(name => name.startsWith(made + '/'))
        if (pages.length || built) {
          const list = [], times = [0]
          const had = await blobs(git, pages.map(name => [name, `${in_.head}:${in_.prefix}${name}`]))
          for (const name of pages) { const was = had.get(name)?.toString('utf8') ?? null, is = readText(at(name)); times.push(stat(at(name))?.mtimeMs ?? 0); list.push({ page: name.slice(folder.length + 1), lines: differences(was, is) }) }
          out.push({ id: null, when: new Date(Math.max(...times) || Date.now()).toISOString(), what: 'Not in git yet', made: built, pages: list })
        }
        out.push(...await changesOf(git, await commitsOf(git, { prefix: in_.prefix, folders: [folder, made], most: 300 }), { folder, made }))
      } else {
        const last = new Map()
        for (const one of core.past.all()) {
          const list = [...one.pages.map(id => ({ page: id, was: last.get(id) ?? null, is: core.past.text(one.stamp, id) })), ...one.gone.map(id => ({ page: id, was: last.get(id) ?? null, is: null }))]
          for (const row of list) if (row.is === null) last.delete(row.page); else last.set(row.page, row.is)
          if (!one.first) out.unshift({ id: null, when: one.when, what: one.by === 'app' ? 'Changed in the app' : 'Changed with another program', made: false, pages: list.map(row => ({ page: row.page, lines: differences(row.was, row.is) })) })
        }
        for (const job of raw.jobs) for (const [began] of job.used ?? []) if (began) out.push({ id: null, when: began, what: `${job.own ? 'Yours' : `Build ${job.number}`}${job.part && d.cut ? ` of ${job.part}` : ''} was put in use`, made: !job.own, pages: [] })
        out.sort((a, b) => Date.parse(b.when) - Date.parse(a.when))
      }
    }
    if (from !== null) out = out.filter(one => Date.parse(one.when) >= from)
    else if (since != null) { const i = out.findIndex(one => one.id?.startsWith(since)); if (i < 0) throw new Refusal('not_found', `There is no change ${since}.`, 'Look at the list without it.'); out = out.slice(0, i) }
    if (mine) out = out.map(one => ({ ...one, pages: one.pages.filter(page => mine.pages.includes(page.page) || (!d.pages.has(page.page) && page.page.startsWith((mine.page ?? '').replace(/\.md$/, '/')))) })).filter(one => one.pages.length)
    return out
  }

  // ---- packs

  /** The newest of a pack where it came from: { pack } or { gone: what is wrong }. */
  async function original(one, own, code) {
    if (!one.from) return null
    const [address, page] = String(one.from).split('#'), id = page ?? `packs/${one.id}.md`
    if (address === CANON && core.shelf) { const text = readText(path.join(core.shelf, id)); if (text !== null) return { text, code: path.join(core.shelf, id.slice(0, -3)) }; return { gone: 'Canon doesn\'t have this pack any more. What is here stays.' } }
    try {
      if (path.isAbsolute(address)) { const text = readText(path.join(address, 'canon', id)); return text === null ? { gone: `There is no ${id} in ${address} any more. What is here stays.` } : { text, code: path.join(address, 'canon', id.slice(0, -3)) } }
      const known = addressOf(address)
      if (!known) return { gone: `${address} is no address that can be reached. What is here stays.` }
      const raw = await repository({ home: core.home, address: known, shelf: core.shelf }).source(), found = raw.pages.get(id)
      return found ? { text: found.text, raw } : { gone: `${known} doesn't have ${id} any more. What is here stays.` }
    } catch (error) { return { gone: `${error.message} What is here stays.` } }
  }
  async function packs({ name } = {}) {
    const { d, s, raw, own } = await core.current(), shelf = onShelf(d, own), one = name == null ? null : findPack(name, shelf)
    if (name != null && !one) throw new Refusal('not_found', `There is no pack called ${name}.`, `These are there: ${listed([...shelf.keys()].sort())}.`)
    const all = one ? [one] : [...shelf.values()].sort((a, b) => a.title < b.title ? -1 : 1)
    const usedOn = id => [...d.pages.values()].filter(page => !page.id.startsWith('packs/') && page.is.packs.some(row => row.how !== 'without' && row.names.some(name => packId(name.link ?? name.name) === id))).map(page => page.id)
    const chosenBy = id => s.parts.filter(part => part.build?.packs?.some(row => row?.name === id)).map(part => part.name)
    // The pages of the other folders on the list are read as they are now. What is only for looking is as it was last seen.
    const others_ = me.projects().filter(other => other.place !== place).map(other => {
      let pages = null
      if (isFolder(other.place)) try { pages = [...describe(diskReader(other.place).now(), { place: other.place }).pages.values()] } catch {}
      return { other, pages }
    })
    const elsewhere = id => others_.flatMap(({ other, pages }) => {
      const used_by = (pages ?? []).filter(page => !page.id.startsWith('packs/') && page.is.packs.some(row => row.how !== 'without' && row.names.some(name => packId(name.link ?? name.name) === id))).map(page => page.id)
      return used_by.length || (!pages && other.known?.packs?.includes(id)) ? [{ name: other.known?.name ?? other.name, place: other.place, used_by }] : []
    })
    return Promise.all(all.map(async one => {
      const used_by = usedOn(one.id), parts = chosenBy(one.id), code = packCode(d, one), out = { ...(code && isFile(path.join(code, 'pack.mjs')) || one.kind === 'project' && raw.others.includes(`packs/${one.id}/pack.mjs`) ? { tries: true } : {}), name: one.id, title: one.title, about: one.about, from: one.from ?? (one.kind === 'canon' ? CANON : null), used_by, chosen: !used_by.length && parts.length > 0, newer: false, made_with: leadsTo(one, shelf), text: one.text, kind: one.kind, parts }
      const others = elsewhere(one.id)
      if (others.length) out.elsewhere = others
      // How many parts would have to be built again if somebody changed it.
      out.would = s.parts.filter(part => part.build && (d.packsOf(d.part(part.name)).want.includes(one.id) || one.kind === 'project' && parts.includes(part.name))).length
      if (one.from && one.kind !== 'canon') {
        const now_ = await original(one), then = readText(one.kind === 'project' ? path.join(root, 'packs', `${one.id}.md`) : path.join(core.home, 'packs', `${one.id}.md`)) ?? one.text
        if (now_?.gone) out.unreachable = now_.gone
        else if (now_ && now_.text !== then && now_.text !== one.text) { out.newer = true; out.different = differences(one.text, now_.text) }
      }
      return out
    }))
  }

  async function bench({ page }) {
    const { d, raw } = await core.current(), one = pageIn(d, page), numbers = new Map(one.lines.map(line => [line.text, line.number]))
    const pic = name => name ? /^(data:|light\/|https?:)/.test(name) ? name : `light/${name}` : undefined
    const rounds = raw.known.light.rounds.filter(round => isObject(round.pages) && one.id in round.pages).map(({ pages, things, ...round }) => ({
      ...round, things: (things ?? []).filter(thing => thing.page === one.id).map(thing => ({
        ...thing, now: thing.now ? { ...thing.now, ...(thing.now.picture ? { picture: pic(thing.now.picture) } : {}) } : null, lines: (thing.lines ?? []).map(text => typeof text === 'number' ? text : numbers.get(flat(text))).filter(n => n !== undefined),
        sheets: (thing.sheets ?? []).map(sheet => ({ ...sheet, ...(sheet.picture ? { picture: pic(sheet.picture) } : {}) })),
      })),
    }))
    return { name: one.title, lines: one.lines.map(({ number, text }) => ({ number, text })), rounds }
  }

  // ---- snapshots

  async function snapshotOf(v, { committed = false } = {}) {
    const { raw, d, s } = v
    const { revision, dirty } = committed ? { revision: raw.kind === 'commit' ? raw.rev : null, dirty: raw.kind === 'commit' ? false : null } : await core.revision()
    const { budget, left } = core.budget(raw), tell = committed ? null : (await core.told(v)).tell
    const changed = committed || looking || !dirty ? [] : (await core.uncommitted()).filter(name => name.startsWith(raw.folder + '/') && name.endsWith('.md')).map(name => name.slice(raw.folder.length + 1)).sort()
    return reviewOf(d, s, { app: core.version, revision, dirty, changed, taken: now(), sentences: tell?.sentences() ?? [], decisions: tell?.decide().list ?? [], left, budget, name: core.place.split(/[\\/]/).at(-1) })
  }
  const labelOf = (kind, v, revision, about) => {
    const { raw } = v, short_ = revision?.slice(0, 12)
    const what = { committed: `The pages as they are in the last commit, ${short_}.`, now: looking ? `The project as it was fetched${short_ ? `, at ${short_}` : ''}.` : `The pages as they are in the folder now${short_ ? `, on top of ${short_}` : ''}.`, revision: `The commit ${short_}.` }[kind]
    const more = v.s.parts.some(part => part.own && !part.build) ? 'Nobody has tried what is there against these pages yet.' : !raw.hasKnown && kind !== 'now' ? 'This commit has no .canon/ in it, so it isn\'t known what was built or what is true.' : !raw.hasKnown ? 'There is no .canon/ here, so it isn\'t known what was built or what is true.' : about.built === false ? 'Not built yet, so nothing can be known about how it behaves.' : about.built === 'partly' ? 'Only some of its parts were built from these pages.' : 'Everything was built from these pages.'
    return `${what} ${more}`
  }
  async function side(given, name) {
    if (given === 'now' || (looking && given === 'committed')) {
      const v = await core.current(), review = await snapshotOf(v), built = builtFrom(v.d, v.s), about = { kind: given, revision: review.snapshot.revision, dirty: review.snapshot.dirty, snapshot: review.snapshot.id, built: built.built, parts: built.parts }
      return { kind: given, review, d: v.d, s: v.s, about: { ...about, label: labelOf(given, v, about.revision, about) } }
    }
    if (isObject(given) || (typeof given === 'string' && given.startsWith('stock:'))) {
      let review = given, stock = null
      if (typeof given === 'string') {
        const number = Number(given.slice(6)), { raw } = await core.current()
        stock = raw.known.stocks.stocks.find(one => one.number === number)
        review = looking ? raw.data ? parseJson(await raw.data(`.canon/stocks/${number}.json`), null, 'this snapshot') : null : readJson(path.join(root, 'stocks', `${number}.json`), null)
        if (!stock || !review) throw new Refusal('not_found', stock ? `The snapshot of stock ${number} isn't here any more.` : `Nobody took stock ${given.slice(6)}.`, `These are there: ${raw.known.stocks.stocks.map(one => `stock:${one.number}`).join(', ') || 'none'}.`)
      } else {
        if (!isObject(given.snapshot) || !isObject(given.totals) || LISTS.some(list => !Array.isArray(given[list]))) throw new Refusal('bad_input', `What was given for \`${name}\` isn't a snapshot, as \`review\` gives it.`, 'Give the whole object.')
        if (LISTS.some(list => given[list].some(line => !isObject(line) || typeof line.text !== 'string' || typeof line.page !== 'string' || typeof line.ref !== 'string'))) throw new Refusal('bad_input', `A line in the snapshot for \`${name}\` has no text, page or ref.`, 'Give the object as `review` gave it.')
      }
      const same = idOf(review) === review.snapshot.id
      return { kind: 'snapshot', review, about: { kind: stock ? 'stock' : 'snapshot', revision: review.snapshot.revision ?? null, dirty: review.snapshot.dirty ?? null, snapshot: review.snapshot.id ?? null, built: null, parts: null, label: `${stock ? `The project when somebody took stock of it as ${stock.name}, on ${stock.when.slice(0, 10)}.` : `A snapshot of ${review.project?.name ?? 'a project'}${review.snapshot.taken ? `, taken on ${String(review.snapshot.taken).slice(0, 10)}` : ''}.`} It doesn't record whether everything was built from these pages.${same ? '' : ' Its id doesn\'t fit what is in it, so somebody has changed it since.'}` } }
    }
    if (typeof given !== 'string' || !given.trim()) throw new Refusal('bad_input', `\`${name}\` isn't one of the things that can be compared.`, 'Give `committed`, `now`, a git revision, `stock:NUMBER` or a snapshot.')
    const kind = given === 'committed' ? 'committed' : 'revision', by = looking ? gitIn(repo.folder, { bare: true }) : git, in_ = looking ? { prefix: '' } : await core.inGit()
    if (!in_ || (looking && !fs.existsSync(path.join(repo.folder, 'HEAD')))) throw new Refusal('not_found', 'This project isn\'t kept in git, so there is no commit to compare with.', 'Compare with something that was taken stock of, as `stock:NUMBER`, or keep the project in git with `git init`.')
    const rev = (await by.may(['rev-parse', '--verify', '--quiet', '--end-of-options', `${kind === 'committed' ? 'HEAD' : given.trim()}^{commit}`]))?.trim()
    if (!rev) throw new Refusal('not_found', kind === 'committed' ? 'Nothing is committed here yet, so there is nothing to compare with.' : `git knows no revision ${given}.`, kind === 'committed' ? 'Commit the project once, and compare again.' : 'Look which ones there are with `git log`.')
    const raw = await commitReader(by, rev, in_.prefix)
    // With no changes the folder is at this commit, so it has the pages that are read there, also one that git leaves out.
    if (!looking && rev === in_.head && !(await core.uncommitted()).length) raw.pages = (await core.current()).raw.pages
    const v = await core.work(raw, { chosen: core.aboutMe()?.first ?? null }), review = await snapshotOf(v, { committed: true }), built = builtFrom(v.d, v.s)
    const about = { kind, revision: rev, dirty: false, snapshot: review.snapshot.id, built: built.built, parts: built.parts }
    return { kind, review, d: v.d, s: v.s, about: { ...about, label: labelOf(kind, v, rev, about) } }
  }

  // ---- work and wishes

  async function costs({ part } = {}) {
    const v = await core.current(), name = part == null ? null : partIn(v.d, part).name
    const list = jobsOf(v).filter(job => job.ended && (job.worker != null || typeof job.cost === 'number') && (name === null || job.part === name || (!v.d.cut && job.part !== '*'))).reverse()
    const jobs = list.map(job => ({ number: job.number, kind: job.kind, part: job.part ?? null, ended: job.ended, state: job.state, minutes: minutesOf(job) === null ? null : cents(minutesOf(job)), cost: typeof job.cost === 'number' ? job.cost : null, lines: typeof job.lines === 'number' ? job.lines : null, again: typeof job.again === 'number' ? job.again : null, ...(job.kind === 'check' ? { eyes: job.eyes ?? 'lines' } : {}), ...(job.model ? { model: job.model } : {}) }))
    const sum = own => ({ jobs: own.length, minutes: cents(own.reduce((all, one) => all + (one.minutes ?? 0), 0)), cost: cents(own.reduce((all, one) => all + (one.cost ?? 0), 0)), unknown: own.filter(one => one.cost === null).length, lines: own.reduce((all, one) => all + (one.lines ?? 0), 0), again: own.reduce((all, one) => all + (one.again ?? 0), 0) })
    const kinds = new Map()
    for (const one of jobs) { const key = `${one.kind} ${one.eyes ?? ''}`; kinds.set(key, [...kinds.get(key) ?? [], one]) }
    const lost = new Set(list.filter(job => job.state === 'failed' || (job.kind === 'build' && !job.in_use && !job.was_in_use)).map(job => job.number))
    return { jobs, kinds: [...kinds.values()].map(own => ({ kind: own[0].kind, ...(own[0].eyes ? { eyes: own[0].eyes } : {}), ...sum(own) })), total: sum(jobs), thrown: cents(jobs.filter(one => lost.has(one.number)).reduce((all, one) => all + (one.cost ?? 0), 0)) }
  }
  async function job({ number }) {
    const v = await core.current(), one = jobsOf(v).find(job => job.number === Number(number))
    if (!one) throw new Refusal('not_found', `There is no job ${number}.`, 'Look at the list of them.')
    const folder = path.join(jobsRoot, 'builds', String(one.number)), made = path.join(folder, 'made')
    return { job: one, message: readText(path.join(folder, 'message.md')), answer: readText(path.join(folder, 'answer.md')), notes: readText(path.join(folder, 'notes.md')) ?? v.raw.notes.get(one.number) ?? null, files: isFolder(made) ? filesIn(made).map(name => { const info = stat(path.join(made, name)); return { name, size: info.size, when: info.mtime.toISOString() } }) : [] }
  }
  function costOf(v, one) {
    const price = core.priceIn(v), mine = partsOf(v.d, v.s, one)
    return together(mine.flatMap(({ part, lines, anew, all }) => [...(part === '*' || v.s.part(part)?.own ? [] : [price({ kind: 'build', part, lines: anew ? all : lines, anew })]), price({ kind: 'check', part, lines: anew ? all : lines })]))
  }
  async function proposed({ number } = {}) {
    const v = await core.current(), { d, s, raw } = v, list = raw.known.proposals
    if (number != null && !list.some(one => one.number === Number(number))) throw new Refusal('not_found', `There is no proposal ${number}.`, `These are there: ${list.map(one => one.number).join(', ') || 'none'}.`)
    const rank = one => OPEN.includes(one.state) ? 0 : one.state === 'making' ? 1 : 2
    return list.filter(one => number == null || one.number === Number(number)).sort((a, b) => rank(a) - rank(b) || b.number - a.number).map(one => {
      const numbers = numbered(d, one), open = OPEN.includes(one.state), lost = open ? new Set(wouldBe(d, one).lost) : new Set(), near = around(d, s, list, one)
      const find = (page, text) => d.pages.get(page)?.lines.find(line => line.text === text)?.number ?? null
      const stands = (page, text) => ({ page, line: find(page, text), text })
      const lines = one.lines.map((line, i) => ({ line, i })).filter(({ line }) => line.out == null).map(({ line, i }) => {
        const known = open || line.text === null ? null : s.allLines.find(other => other.page === line.page && other.text === line.text) ?? s.allLines.find(other => other.text === line.text)
        return { page: line.page, line: numbers[i], text: line.text, was: line.was ?? null, ...(line.for != null ? { for: line.for } : {}), place: lost.has(line) ? 'lost' : null, ...(known && known.answer !== undefined ? { answer: known.answer } : {}), saw: known?.saw ?? null, same: line.same === true || (line.was != null && line.was === line.text), ...(line.chosen !== undefined ? { chosen: line.chosen } : {}), ...(line.found ? { found: line.found.map(found => ({ page: found.page, line: typeof found.line === 'string' ? find(found.page, found.line) : found.line ?? null, text: found.text ?? null, is: found.is ?? null })) } : {}), ...(line.title ? { title: line.title } : {}), ...(line.moved ? { moved: line.moved } : {}), after: line.after ?? null }
      })
      const cost = open || one.state === 'making' ? costOf(v, one) : { usual: null, dollars: null }
      return { number: one.number, name: one.name, about: one.about ?? null, when: one.when, state: one.state, from: fromOf(one), lines, touches: [...near.touches.map(({ page, line, why, sure }) => ({ ...stands(page, line), why, sure })), ...(one.touches ?? []).map(({ page, line, why }) => ({ ...stands(page, line), why, sure: false }))], clashes: near.clashes, dollars: cost.dollars, usual: cost.usual, beside: one.beside ?? null, round: one.round ?? null, ...(one.why ? { why: one.why } : {}), out: one.lines.filter(line => line.out != null).map(line => ({ page: line.page, text: line.text, was: line.was ?? null, why: line.out || null })) }
    })
  }

  // ---- this person and this computer

  /** Projects near here: two levels down from where this was started and from the home folder. */
  function near() {
    const out = [], had = new Set(), skip = name => name.startsWith('.') || name === 'node_modules' || name === '$RECYCLE.BIN'
    // These are the computer's own only in the home folder. Anywhere else somebody may have called a folder of theirs so.
    const home = os.homedir(), computers = (folder, name) => folder === home && ['Library', 'AppData'].includes(name)
    const look = (folder, depth) => {
      let names
      try { names = fs.readdirSync(folder, { withFileTypes: true }) } catch { return }
      if (hasPages(folder)) { const real = (() => { try { return fs.realpathSync(folder) } catch { return folder } })(); if (!had.has(real)) { had.add(real); out.push({ name: titleIn(real), at: real, changed: changedIn(real) }) } }
      if (depth > 0) for (const one of names) if (!skip(one.name) && !computers(folder, one.name) && (one.isDirectory() || (one.isSymbolicLink() && isFolder(path.join(folder, one.name))))) look(path.join(folder, one.name), depth - 1)
    }
    // The app is started in the home folder, whatever folder the person was in: the shell's PWD still says which.
    // Whoever calls the Keeper may run anywhere else, so the project that is open is a place to start from as well.
    for (const from of new Set([looking ? null : place, process.cwd(), process.env.PWD, os.homedir()])) if (from && path.isAbsolute(from) && isFolder(from)) look(from, 2)
    return out.sort((a, b) => (b.changed ?? '') < (a.changed ?? '') ? -1 : 1)
  }
  const hasPages = folder => { try { return fs.statSync(path.join(folder, 'canon')).isDirectory() && (isFile(path.join(folder, 'canon', 'canon.json')) || fs.readdirSync(path.join(folder, 'canon')).some(name => name.endsWith('.md'))) } catch { return false } }
  const changedIn = folder => { let most = 0; const walk = (at, depth) => { try { for (const one of fs.readdirSync(at, { withFileTypes: true })) { const file = path.join(at, one.name); if (one.isDirectory() && depth && !one.name.startsWith('.')) walk(file, depth - 1); else if (one.isFile() && one.name.endsWith('.md')) most = Math.max(most, fs.statSync(file).mtimeMs) } } catch {} }; walk(path.join(folder, 'canon'), 4); return most ? new Date(most).toISOString() : null }
  function titleIn(folder) {
    try {
      const pages = fs.readdirSync(path.join(folder, 'canon')).filter(name => name.endsWith('.md')), config = readJson(path.join(folder, 'canon', 'canon.json'), {})
      const first = pages.includes(config.first) ? config.first : pages.length === 1 ? pages[0] : pages.find(name => isFolder(path.join(folder, 'canon', name.slice(0, -3))))
      return (first && parsed(readText(path.join(folder, 'canon', first)) ?? '').title) || path.basename(folder)
    } catch { return path.basename(folder) }
  }
  function folders({ at: given } = {}) {
    const here = path.resolve(String(given ?? (looking ? os.homedir() : place)).replace(/^~(?=$|[\\/])/, os.homedir()))
    let names
    try { names = fs.readdirSync(here, { withFileTypes: true }) } catch (error) { throw new Refusal(error.code === 'ENOENT' ? 'not_found' : 'failed', error.code === 'ENOENT' ? `There is no folder ${here}.` : `${here} can't be looked into: ${error.message}`, 'Go one up, or choose another one.') }
    const leads = (folder, depth) => { try { return fs.readdirSync(folder, { withFileTypes: true }).some(one => (one.isDirectory() || (one.isSymbolicLink() && isFolder(path.join(folder, one.name)))) && !one.name.startsWith('.') && !['node_modules', 'canon'].includes(one.name) && (hasPages(path.join(folder, one.name)) || (depth > 1 && leads(path.join(folder, one.name), depth - 1)))) } catch { return false } }
    const list = names.filter(one => !one.name.startsWith('.') && (one.isDirectory() || (one.isSymbolicLink() && isFolder(path.join(here, one.name))))).map(({ name }) => { const at = path.join(here, name); return { name, has: hasPages(at), leads: leads(at, 2) } })
    list.sort((a, b) => b.has - a.has || a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' }))
    return { at: here, up: path.dirname(here) === here ? null : path.dirname(here), folders: list, near: near() }
  }
  async function projects() {
    const { v, tell, d, own, s } = await (async () => { const all = await core.told(); return { ...all, own: all.v.own } })()
    const mine = { ...tell.row(), place, looking }, open = me.running()
    await core.remember({ ...mine, packs: [...new Set([...d.pages.values()].flatMap(page => page.is.packs.filter(row => row.how !== 'without').flatMap(row => row.names.map(name => packId(name.link ?? name.name)))))] })
    // The same folder may be named through a link.
    const real = at => { try { return fs.realpathSync(at) } catch { return at } }
    const isOpen = one => open.some(other => [other.place, other.asked].some(at => typeof at === 'string' && (at === one.place || real(at) === real(one.place))) && (other.branch ?? null) === (one.branch ?? null))
    const out = me.projects().map(one => {
      const self = one.place === place && (one.branch ?? null) === (core.branch ?? null), away = !/^(https:|git@)/.test(one.place), row = self ? mine : one.known ?? { name: one.name, parts: [], when: null, how: 'It was never looked at since it came onto the list.', waits: [], more: 0, working: [], proposed: 0, came: [], looking: !away }
      const { packs, ...rest } = row
      const gone = away && !isFolder(one.place)
      return { name: one.name, place: one.place, ...rest, ...(one.branch ? { branch: one.branch } : {}), opened: one.opened ?? null, open: self || isOpen(one), ...(gone ? { gone: true, how: 'Its folder isn\'t there any more.', waits: [], more: 0, working: [], open: false } : {}) }
    })
    if (!out.some(one => one.place === CANON)) out.push({ name: 'Canon itself', place: CANON, parts: [], looking: true, when: null, how: 'It is fetched when you open it.', waits: [], more: 0, working: [], proposed: 0, came: [], opened: null, open: isOpen({ place: CANON }) })
    return out.sort((a, b) => Date.parse(b.opened ?? 0) - Date.parse(a.opened ?? 0) || 0)
  }

  const table = {
    project, status, versions, changes, packs, bench, costs, job, proposed, projects,
    standing: async ({ page } = {}) => { const { tell, d } = await core.told(); return tell.sentences(page == null || page === '' ? null : pageIn(d, page).id) },
    matters: async () => {
      const { d, s, raw, tell } = await core.told(), rank = line => line.kind === 'not_true' ? 0 : ['untried', 'conflicting', 'stale'].includes(line.kind) ? 1 : line.kind === 'cannot_tell' ? 2 : 3
      const own = raw.config.care, proposed_ = raw.known.stocks.care
      return { care: ['little', 'usual', 'great'].includes(own) ? own : isObject(proposed_) ? { proposed: proposed_.proposed, why: proposed_.why ?? null } : 'usual', lines: s.allLines.filter(line => line.matters).sort((a, b) => rank(a) - rank(b)).map(line => ({ part: line.part, page: line.page, line: line.number, text: line.text, why: line.matters, by: line.mark.by ?? 'canon', behind: (line.mark.behind ?? []).map(one => one.part ? { part: one.part } : tell.located(one)), ...(line.answer !== undefined ? { answer: line.answer } : {}), ...(line.accepted ? { accepted: line.accepted } : {}), state: line.kind })) }
    },
    stocks: async () => { const { raw, tell } = await core.told(); return { list: [...raw.known.stocks.stocks].reverse().map(one => ({ ...one, open: (one.open ?? []).map(place => ({ ...tell.located(place), sort: place.sort })) })), next: tell.stock() } },
    find: async ({ words: said } = {}) => {
      if (!words(said)) throw new Refusal('bad_input', 'It wasn\'t said what to find.', 'Give a word or two.')
      const { d } = await core.current(), all = said.toLowerCase().split(/\s+/).filter(Boolean), order = [], go = id => { order.push(id); d.pages.get(id).children.forEach(go) }
      for (const page of d.pages.values()) if (!page.parent) go(page.id)
      return order.flatMap(id => d.pages.get(id).lines.filter(line => { const low = line.text.toLowerCase(), bare = plain(line.text).toLowerCase(); return all.every(word => low.includes(word) || bare.includes(word)) }).map(line => ({ page: id, line: line.number, text: line.text })))
    },
    review: async () => snapshotOf(await core.current()),
    compare: async ({ from = 'committed', to = 'now' } = {}) => { const old = { agreed: 'committed', proposed: 'now' }, a = await side(old[from] ?? from, 'from'), b = await side(old[to] ?? to, 'to'); return compareOf(a, b) },
    explained: async () => { const v = await core.current(); for (const job of jobsOf(v).filter(job => job.kind === 'explain' && job.state === 'done').reverse()) { const text = readText(path.join(jobsRoot, 'builds', String(job.number), 'answer.md')); if (text?.trim()) return { when: job.ended, text: text.trim() } } return null },
    jobs: async () => jobsOf(await core.current()).slice(-100).reverse(),
    rounds: async () => (await core.current()).raw.known.rounds,
    decide: async ({ old } = {}) => (await core.told()).tell.decide({ old: Boolean(old) }),
    tickets: async () => (await core.told()).tell.tickets(),
    said: async () => { const { tell, raw } = await core.told(); return raw.known.said.filter(one => one.text !== undefined).map(({ ask, ...one }) => ({ ...one, about: Array.isArray(one.about) ? one.about.map(place => ({ ...tell.located(place) })) : one.about ?? null, picture: one.picture ? /^(data:|seen\/)/.test(one.picture) ? one.picture : `seen/${one.picture}` : null })) },
    ideas: async () => (await core.current()).raw.known.ideas,
    folders: async input => folders(input),
    settings: async () => { const one = me.settings(); return { workers: one.workers ?? {}, messages: one.messages ?? null, found: await foundClaude() } },
  }
  return { table, jobsRoot, ownJobs, jobsOf, original, snapshotOf, costOf, status, kept, lineRow }
}
