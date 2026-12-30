// Putting builds in use and taking them back, and saying that something was built from the pages (canon/app/keeper/files.md).
import fs from 'node:fs'
import path from 'node:path'
import { Refusal, isObject, listed, now, byBytes, hashOf, LITTER, words } from './util.js'
import { filesIn, isFolder, madeFiles, readText, readJson, stat } from './store.js'
import { packId, isPack } from './describe.js'
import { onShelf } from './packs.js'
import { notesOf } from './folders.js'
import { partIn } from './asks.js'
import { describe } from './describe.js'
import { stateOf } from './state.js'
import { softwareOf, printsOf } from './own.js'

const time = iso => { const n = Date.parse(iso); return isNaN(n) ? 0 : n }

export function using(core, change) {
  const { root, at } = core, { built } = change
  const folderOf = number => path.join(root, 'builds', String(number)), madeAt = number => path.join(folderOf(number), 'made')

  /** What a part was made from, as it is now: the hash of every page, and of what every neighbour that is there is made of. */
  function madeFrom(d, s, part, { own, builds = [], packs = [] } = {}) {
    const mine = d.part(part), out = {}, shelf = onShelf(d, own ?? new Map())
    for (const id of [...mine.pages, d.first, d.meet]) if (id && d.pages.has(id)) out[id] = d.pages.get(id).hash
    for (const id of new Set([...d.packsOf(mine).want, ...packs])) if (shelf.has(id)) out[`packs/${id}.md`] = shelf.get(id).hash
    for (const name of mine.uses) {
      const number = builds.find(n => s.jobOf.get(n)?.kind === 'build' && s.jobOf.get(n).part === name), files = (number !== undefined ? s.jobOf.get(number).files : null) ?? s.builds.get(name)?.now?.files
      if (files) out[`parts/${name}`] = files
    }
    return out
  }

  /** The files in the folder of a part that the app didn't put there, or that are different since. */
  function foreign(d, s, part) {
    const folder = at(d.folderOf(part)), inner = built.nested(d, part)
    if (!isFolder(folder)) return []
    const names = filesIn(folder, (name, one) => LITTER.test(name) || name === '.git' || inner.includes(name) || (one.isDirectory() && /(^|\/)node_modules$/.test(name)), { links: true })
    if (!names.length) return []
    const now_ = s.builds.get(part)?.now
    if (now_?.files && change.printOf(d, part) === now_.files && !names.some(name => fs.lstatSync(path.join(folder, name)).isSymbolicLink())) {
      // The same as was built. What .gitignore leaves out isn't in that hash, so it is looked at by itself.
      const known = new Set(madeFiles(folder, name => inner.includes(name)).map(one => one.name)), from = isFolder(madeAt(now_.number)) ? madeAt(now_.number) : null
      return names.filter(name => !known.has(name) && path.posix.basename(name) !== 'NOTES.md' && !same(path.join(folder, name), from && path.join(from, name)))
    }
    const from = now_ && isFolder(madeAt(now_.number)) ? madeAt(now_.number) : null, notes = now_ && readText(path.join(folderOf(now_.number), 'notes.md'))
    return names.filter(name => !(from && same(path.join(folder, name), path.join(from, name))) && !(name === 'NOTES.md' && notes !== null && readText(path.join(folder, name)) === notes))
  }
  const same = (a, b) => { try { const [x, y] = [a, b].map(file => fs.lstatSync(file)); if (x.isSymbolicLink() || y.isSymbolicLink()) return x.isSymbolicLink() && y.isSymbolicLink() && fs.readlinkSync(a) === fs.readlinkSync(b); return x.size === y.size && fs.readFileSync(a).equals(fs.readFileSync(b)) } catch { return false } }
  const copy = (from, to, names) => { for (const name of names) { const goal = path.join(to, name); fs.mkdirSync(path.dirname(goal), { recursive: true }); const file = path.join(from, name); if (fs.lstatSync(file).isSymbolicLink()) fs.symlinkSync(fs.readlinkSync(file), goal); else fs.copyFileSync(file, goal) } }

  /**
   * Before the app puts something of its own beside software of one's own: where that lies is written down, and if it
   * lies where the build would go, the build gets a folder of its own, because the app never writes into the other one.
   * Gives the description as it is then.
   */
  function beside(w, d, part, own) {
    if (!own?.at) return d
    const config = { ...w.raw.config, ...Object.fromEntries(w.configs) }
    const goal = d.folderOf(part)
    const taken = own.at === goal || own.at.startsWith(goal + '/') || own.all.some(name => path.posix.join(own.at, name).startsWith(goal + '/'))
    const set = (key, value) => { w.config(key, value); config[key] = value }
    if (config.own === undefined) set('own', d.cut && own.at !== '.' ? path.posix.dirname(own.at) : own.at)
    if (!taken) return d
    let made = 'built'
    for (let n = 2; fs.existsSync(at(made)); n++) made = `built-${n}`
    set('made', made)
    const next = describe({ ...w.raw, config }, { chosen: d.first, place: core.place })
    // What the app has built of other parts moves along, as a copy.
    for (const other of d.parts) if (other.name !== '*' && other.name !== part && w.s.builds.get(other.name)?.now && !w.s.builds.get(other.name).now.own) {
      const from = at(d.folderOf(other.name))
      if (isFolder(from)) for (const name of filesIn(from)) w.changes.write(at(next.folderOf(other.name), name), fs.readFileSync(path.join(from, name)), stat(path.join(from, name)).mode)
    }
    return next
  }

  /** Puts these in the place of what is in use: [{ part, number }], with `number` null for a part that is taken out. */
  async function put(w, list, agreed = []) {
    let { d } = w
    const { s } = w, used = [], out = [], when = now(), others = []
    if (!list.length) throw new Refusal('nothing', 'There is nothing to put in use.', 'Look at the list of what was built.')
    for (const { part, number } of list) {
      const job = number === null ? null : change.job(w, number)
      if (job && !isFolder(madeAt(number))) throw new Refusal('not_found', `What build ${number}${d.cut ? ` of ${part}` : ''} made isn't here any more. Only the last ones are kept.`, 'Its pages can still be put back alone, with `pages`, or have it built again.', { number })
      // One's own is only marked: nothing of it is written.
      if (job?.own) { list.find(one => one.part === part).strange = []; continue }
      if (job) d = beside(w, d, part, s.part(part)?.own)
      const strange = number === null && s.builds.get(part)?.now?.own ? [] : foreign(d, s, part)
      // Exactly what would be put there is no loss.
      const lost = strange.filter(name => !(job && same(path.join(at(d.folderOf(part)), name), path.join(madeAt(number), name))))
      others.push(...lost.map(name => path.posix.join(d.folderOf(part), name)))
      list.find(one => one.part === part).strange = strange
    }
    if (others.length && !agreed.includes('replace')) throw new Refusal('replace', `${others.length === 1 ? 'This file isn\'t' : 'These files aren\'t'} from the app, or ${others.length === 1 ? 'has' : 'have'} changed since, and would be replaced: ${listed(others.slice(0, 8))}${others.length > 8 ? ` and ${others.length - 8} more` : ''}. ${others.length === 1 ? 'It' : 'They'} would be kept beside the build that is in use now.`, 'If that is all right, ask again and agree to `replace`.', { files: others })
    for (const { part, number, strange } of list) {
      const now_ = s.builds.get(part)?.now, goal = at(d.folderOf(part)), inner = built.nested(d, part)
      if (now_?.number === number && !strange.length) { used.push({ part, number }); continue }
      const mine = number !== null && change.job(w, number).own, leave = mine || number === null && now_?.own
      const there = !leave && isFolder(goal) ? filesIn(goal, (name, one) => LITTER.test(name) || inner.includes(name) || name === '.git' || (one.isDirectory() && /(^|\/)node_modules$/.test(name)), { links: true }) : []
      // What somebody has put there is kept with the build that it was put beside, or as something of its own.
      if (strange.length) {
        let keep = now_ ? change.job(w, now_.number) : null
        if (!keep) { const n = change.next(w, 'job'); keep = change.putJob(w, { number: n, kind: 'build', part, pages: [], lines: 0, again: 0, worker: null, started: when, ended: when, state: 'done', why: 'What lay there before the app put something in its place.', cost: null, in_use: false, was_in_use: when, files: change.printOf(d, part), packs: [] }) }
        const aside = path.join(w.changes.spare(), 'made')
        copy(goal, aside, there)
        w.changes.swap(aside, madeAt(keep.number))
        keep.extra = true
      }
      if (number === null) {
        if (there.length) { if (inner.length) for (const name of there) w.changes.remove(path.join(goal, name)); else w.changes.remove(goal) }
        out.push(part)
      } else {
        const from = madeAt(number), names = filesIn(from)
        if (mine) {}
        else if (inner.length) { for (const name of there) if (!names.includes(name)) w.changes.remove(path.join(goal, name)); for (const name of names) w.changes.write(path.join(goal, name), fs.readFileSync(path.join(from, name)), stat(path.join(from, name)).mode) }
        else { const fresh = path.join(w.changes.spare(), 'made'); fs.mkdirSync(fresh, { recursive: true }); copy(from, fresh, names); w.changes.swap(fresh, goal) }
        const job = change.job(w, number)
        if (!job.in_use) { job.in_use = true; job.used = [...job.used ?? [], [when, null]] }
        used.push({ part, number })
        takeDecided(w, part, number)
        if (job.held?.length) { for (const { part: of, ...one } of job.held) change.addAnswers(w, of, [one]); delete job.held }
      }
      if (now_ && now_.number !== number) {
        const old = change.job(w, now_.number)
        old.in_use = false; old.was_in_use = when
        old.used = old.used?.length ? old.used.map(([a, b], i, all) => i === all.length - 1 && b === null ? [a, when] : [a, b]) : [[old.ended ?? old.started ?? when, when]]
      }
      // More than one is marked only if something else wrote there.
      for (const other of s.builds.get(part)?.all ?? []) if (other.in_use && other.number !== number && other.number !== now_?.number) { const one = change.job(w, other.number); one.in_use = false; one.was_in_use ??= when }
    }
    // Answers to the whole that were given on a trial count from now on.
    for (const job of w.raw.jobs) if (job.kind === 'check' && job.held?.length && used.some(one => one.number !== null && change.job(w, one.number).proposal != null && change.job(w, one.number).proposal === job.proposal)) { const one = change.job(w, job.number); for (const { part: of, ...entry } of one.held) change.addAnswers(w, of, [entry]); delete one.held }
    askPacks(w, used)
    prune(w, used)
    return { used, out }
  }

  /** Packs that builders chose by themselves, and that weren't there before, are one question about all of them. */
  function askPacks(w, used) {
    const { d, s } = w, shelf = onShelf(d, w.own), rows = []
    for (const { part, number } of used) {
      const job = number === null ? null : change.job(w, number), before = s.builds.get(part)?.now
      if (!job || before?.number === number || job.used?.length > 1) continue
      const had = new Set((before?.packs ?? []).map(one => one.name)), names = (job.packs ?? []).filter(one => one.chosen && !had.has(one.name) && shelf.has(one.name)).map(one => one.name)
      if (names.length) rows.push({ part, packs: names })
    }
    if (!rows.length) return
    const same = row => rows.some(one => one.part === row.part), older = w.known.decide.filter(one => one.kind === 'packs' && ['open', 'later'].includes(one.state))
    const all = [...older.flatMap(one => one.packs ?? []).filter(row => !same(row)), ...rows], names = [...new Set(all.flatMap(row => row.packs))].map(name => shelf.get(name)?.title ?? name)
    // What it would write, as somebody sees it before they answer.
    const onPages = (words, links) => all.map(row => { const page = d.part(row.part)?.page ?? d.first; return { page, old: null, new: `${words} ${listed(row.packs.map(name => links ? `[${shelf.get(name)?.title ?? name}](${path.posix.relative(path.posix.dirname(page), `packs/${name}.md`)})` : shelf.get(name)?.title ?? name))}.` } })
    w.save('decide', [...w.known.decide.map(one => older.includes(one) ? { ...one, state: 'dropped' } : one), {
      number: change.next(w, 'decide'), kind: 'packs', sort: 'question', about: all.map(row => ({ page: d.part(row.part)?.page ?? d.first, line: null })), text: `It was made with ${listed(names)}. Keep it like that?`, seen: null, picture: null, packs: all,
      answers: [{ letter: 'a', text: `Yes. ${names.length === 1 ? 'Its name goes' : 'Their names go'} on the page, and every builder uses ${names.length === 1 ? 'it' : 'them'} from now on.`, does: 'keep', changes: onPages('Made with', true) }, { letter: 'b', text: `No. It is to be made without ${names.length === 1 ? 'it' : 'them'}.`, does: 'change', changes: onPages('Made without', false) }, { letter: 'c', text: 'It makes no difference. Whoever builds it next may choose again.', does: 'any' }],
      recommended: 'a', reason: 'What is there now was made that way.', continues: 'What was built stays in use as it is.', by_itself: null, state: 'open', answer: null, job: used.at(-1).number, by: 'canon',
    }])
  }

  /** What the builder of this one had to decide takes the place of what the last one decided, unless the owner has said something about it. */
  function takeDecided(w, part, number) {
    const fresh = readJson(path.join(folderOf(number), 'decided.json'), null)
    if (!Array.isArray(fresh)) return
    const all = w.known.decided[part] ?? [], job = change.job(w, number)
    if (all.some(one => one.build === number)) return
    const stay = all.filter(one => one.by !== 'builder' || one.answer !== undefined || job.from != null)
    const known = one => stay.some(old => old.page === one.page && (old.line ?? null) === (one.line ?? null) && old.asked === one.asked)
    w.save('decided', { ...w.known.decided, [part]: [...stay, ...fresh.filter(one => !known(one)).map(one => ({ number: change.next(w, 'decide'), ...one, by: 'builder', build: number }))] })
  }

  /** Which builds keep what they made. */
  function prune(w, used = []) {
    const { d, s } = w, jobs = new Map([...w.raw.jobs.map(job => [job.number, job]), ...(w.jobs ?? new Map())])
    const safe = new Set()
    for (const stock of w.known.stocks.stocks) for (const part of d.parts) if (part.name !== '*') { const one = s.builds.get(part.name).then(stock.when); if (one) safe.add(one.number) }
    for (const name of new Set([...jobs.values()].filter(job => job.kind === 'build').map(job => job.part))) {
      const mine = [...jobs.values()].filter(job => job.kind === 'build' && job.part === name && isFolder(madeAt(job.number)))
      const before = mine.filter(job => !job.in_use && job.was_in_use && !job.extra).sort((a, b) => time(b.was_in_use) - time(a.was_in_use))
      for (const job of before.slice(0, 5)) safe.add(job.number)
      const newest = mine.filter(job => job.state === 'done').at(-1)
      for (const job of mine) {
        if (job.in_use || job.extra || safe.has(job.number) || ['waiting', 'running'].includes(job.state)) continue
        // One that wasn't taken stays until the part is built again.
        const trial = job.proposal != null && w.known.proposals.some(one => one.number === job.proposal && one.state === 'beside')
        if (!job.was_in_use && (trial || !newest || newest.number <= job.number || (job.round != null && job.round === newest.round))) continue
        w.changes.remove(madeAt(job.number))
      }
    }
  }

  /** The pages that a build was made from: { texts: Map, lost: [ids] }. */
  async function pagesOf(w, job) {
    const texts = new Map(), lost = [], wants = wantsOf(w, job), had = await core.words.get(wants, w.raw.folder, w.raw.data)
    wants.forEach(({ page }, i) => { if (had[i] === null) lost.push(page); else texts.set(page, had[i]) })
    return { texts, lost }
  }
  const wantsOf = (w, job) => Object.entries(isObject(job.made_from) ? job.made_from : {}).filter(([id]) => id.endsWith('.md') && !(isPack(id) && !w.d.pages.has(id))).map(([page, print]) => ({ number: job.number, page, print }))

  async function use(input) {
    const agreed = Array.isArray(input.agreed) ? input.agreed : []
    return change.write(async w => {
      const { d, s, raw } = w, list = []
      let when = null, why = null
      const kept = job => isFolder(madeAt(job.number)), at_ = iso => { for (const part of d.parts) if (part.name !== '*') { const one = s.builds.get(part.name).then(iso); if (one) list.push({ part: part.name, number: one.number }); else if (s.builds.get(part.name).now) list.push({ part: part.name, number: null }) } }
      if (input.stock != null) {
        const stock = raw.known.stocks.stocks.find(one => one.number === Number(input.stock) || one.name === input.stock)
        if (!stock) throw new Refusal('not_found', `Nobody took stock ${input.stock}.`, 'Look which ones there are.')
        when = stock.when; at_(when)
      } else if (input.day != null) {
        const day = /^\d{4}-\d\d-\d\d$/.test(input.day) ? new Date(`${input.day}T23:59:59.999`) : new Date(input.day)
        if (isNaN(day)) throw new Refusal('bad_input', `"${input.day}" isn't a day.`, 'Write it as 2026-12-24.')
        when = day.toISOString(); at_(when)
        if (!list.some(one => one.number !== null)) throw new Refusal('not_found', `Nothing was in use at the end of that day, as far as is known.`, 'Choose a later one.')
      } else if (input.round != null) {
        const mine = raw.jobs.filter(job => job.kind === 'build' && job.round === Number(input.round) && job.part != null)
        if (!mine.length) throw new Refusal('not_found', `Round ${input.round} has built nothing.`, 'Look at the list of rounds.')
        for (const part of new Set(mine.map(job => job.part))) {
          if (!d.part(part)) continue
          const own = mine.filter(job => job.part === part)
          if (input.before) {
            const first = own.flatMap(job => (job.used ?? []).map(one => one[0])).sort((a, b) => time(a) - time(b))[0]
            if (!first) continue
            const old = s.builds.get(part).then(new Date(time(first) - 1).toISOString())
            list.push({ part, number: old && !own.includes(old) ? old.number : null })
          } else { const one = own.findLast(job => job.in_use) ?? own.findLast(job => job.was_in_use && kept(job)) ?? own.findLast(job => job.state === 'done' && kept(job)) ?? own.findLast(kept); if (one) list.push({ part, number: one.number }) }
        }
        if (!list.length) throw new Refusal('not_found', input.before ? `Nothing of round ${input.round} was ever in use.` : `What round ${input.round} made isn't here any more.`, 'Look at the list of what was built.')
      } else {
        const named = input.number != null ? raw.jobs.find(job => job.number === Number(input.number)) : null
        if (input.number != null && named?.kind !== 'build') throw new Refusal('not_found', `There is no build ${input.number}.`, 'Look at the list of what was built.')
        const part = partIn(d, input.part ?? named?.part)
        if (part.name === '*') throw new Refusal('bad_input', 'The whole has no build of its own.', 'Name a part.')
        if (named && d.cut && named.part !== part.name) throw new Refusal('bad_input', `Build ${named.number} is one of ${named.part}, and not of ${part.name}.`, 'Look at the list of what was built.')
        const one = named ?? s.builds.get(part.name).all.filter(job => !job.in_use && job.was_in_use && kept(job)).sort((a, b) => time(a.was_in_use) - time(b.was_in_use)).at(-1)
        if (!one) throw new Refusal('not_found', `Nothing else of ${part.name} is kept that was in use before.`, 'Have it built again.')
        list.push({ part: part.name, number: one.number })
      }
      const pages = input.pages || input.stock != null
      // Where only the pages of that day are left, they alone can be put back.
      const missing = list.filter(one => one.number !== null && !kept(s.jobOf.get(one.number)) && !s.jobOf.get(one.number).in_use)
      let result = { used: [], out: [] }
      if (missing.length && !pages) throw new Refusal('not_found', `What ${missing.length === 1 ? `build ${missing[0].number}` : `builds ${listed(missing.map(one => String(one.number)))}`} made isn't here any more: only the last five of each part are kept, and git doesn't get them.`, 'The pages of that day alone can be put back, with `pages`. Then have it built again.', { pages: true })
      if (missing.length) why = `Only the pages were put back, because what ${missing.length === 1 ? `build ${missing[0].number}` : `builds ${listed(missing.map(one => String(one.number)))}`} made isn't kept any more. Have ${missing.length === 1 ? 'it' : 'them'} built again from these pages.`
      const go = missing.length ? [] : list.filter(one => !(one.number === null && !s.builds.get(one.part).now))
      if (go.length) result = await put(w, go, agreed)
      if (pages) {
        const texts = input.stock != null ? await stockPages(w, raw.known.stocks.stocks.find(one => one.when === when)) : new Map(), lost = []
        // All that is wanted at once, so that git is asked for it once and not for each build.
        if (!texts.size) await core.words.get(list.filter(one => one.number !== null).flatMap(one => wantsOf(w, s.jobOf.get(one.number))), w.raw.folder, w.raw.data)
        if (!texts.size) for (const { part, number } of list) if (number !== null) {
          const job = s.jobOf.get(number), old = await pagesOf(w, job)
          for (const [id, text] of old.texts) texts.set(id, text)
          lost.push(...old.lost)
          // What the part didn't have then goes, and stays in the history.
          if (isObject(job.made_from)) for (const id of d.part(part).pages) if (!(id in job.made_from)) texts.set(id, null)
        }
        for (const [id, text] of texts) if ((d.pages.get(id)?.text ?? null) !== text) w.page(id, text)
        result.pages = [...w.pages.keys()].sort(byBytes)
        if (lost.length) why = [why, `The old words of ${listed(lost)} aren't there any more, so ${lost.length === 1 ? 'that page stays' : 'those pages stay'} as ${lost.length === 1 ? 'it is' : 'they are'}.`].filter(Boolean).join(' ')
      }
      return { ...result, ...(why ? { why } : {}) }
    })
  }
  /** All pages as they were when somebody took stock: from git if they were in it, and otherwise from what the app has saved. */
  async function stockPages(w, stock) {
    const texts = new Map(), then = readJson(path.join(root, 'stocks', `${stock.number}.json`), null)
    if (then?.snapshot?.revision && then.snapshot.dirty === false) {
      const in_ = await core.inGit(), { commitReader } = await import('./load.js')
      const raw = in_ && await commitReader(core.git, then.snapshot.revision, in_.prefix).catch(() => null)
      if (raw) for (const page of raw.pages.values()) texts.set(page.id, page.text)
    }
    if (!texts.size) for (const one of core.past.all()) if (time(one.when) <= time(stock.when) + 999) { for (const id of one.pages) texts.set(id, core.past.text(one.stamp, id)); for (const id of one.gone) texts.delete(id) }
    if (texts.size) for (const id of w.d.pages.keys()) if (!texts.has(id)) texts.set(id, null)
    return texts
  }

  // ---- what was there before

  function suggestion(d) {
    const { settings } = d
    if (d.cut) return d.parts.filter(part => part.name !== '*').map(({ name, page, folder }) => ({ name, page, folder }))
    if (!d.first) return []
    const folder = at(settings.made), named = new Map()
    let subs = []
    try { subs = fs.readdirSync(folder, { withFileTypes: true }).filter(one => one.isDirectory() && !one.name.startsWith('.') && one.name !== 'node_modules').map(one => one.name) } catch {}
    const under = d.pages.get(d.first).children
    for (const sub of subs) { const id = under.find(id => path.posix.basename(id, '.md') === sub || packId(d.pages.get(id).title) === packId(sub)); if (id) named.set(id, sub) }
    return named.size > 1 ? [...named].map(([page, folder]) => ({ name: folder, page, folder })) : [{ name: d.name, page: d.first, folder: '' }]
  }
  async function adopt({ parts, copy: copied = false, own } = {}) {
    // Which of several folders was meant.
    if (own !== undefined && own !== null) return change.write(async w => {
      const config = { ...w.raw.config, own }
      if (!Object.keys(softwareOf(core.place, describe({ ...w.raw, config }, { chosen: w.d.first, place: core.place }))).length) throw new Refusal('not_found', `There is no software in ${own}.`, 'Name the folder that it lies in, as it is seen from the project, or `.`.')
      w.config('own', own)
      return { own }
    })
    if (copied && (parts === undefined || parts === null)) parts = suggestion((await core.current()).d)
    if (parts === undefined || parts === null) { core.writable(); const { d } = await core.current(); return { parts: suggestion(d) } }
    if (!Array.isArray(parts)) throw new Refusal('bad_input', '`parts` is a list.', 'Ask without it for a suggestion.')
    return change.write(async w => {
      if (!w.d.first) throw new Refusal('bad_input', 'There is no description here yet.', 'Write one down first.')
      const could = suggestion(w.d), rows = parts.map(one => typeof one === 'string' ? could.find(part => part.name === one) ?? (() => { throw new Refusal('not_found', `There is no part called ${one}.`, `These could be there: ${listed(could.map(part => part.name))}.`) })() : one)
      for (const one of rows) if (!isObject(one) || !words(one.name) || !w.d.pages.has(one.page)) throw new Refusal('bad_input', `${one?.name ?? 'A part'} names no page that is there.`, 'Each is { name, page, folder }.')
      let { d, s } = w
      const whole = !w.d.cut && (!rows.length || (rows.length === 1 && rows[0].page === d.first && !rows[0].folder))
      if (!w.d.cut && !whole) {
        const list = rows.map(({ name, page, folder }) => ({ name, page, folder: folder ?? name }))
        w.config('parts', list)
        const raw = { ...w.raw, config: { ...w.raw.config, parts: list } }
        d = describe(raw, { chosen: d.first, place: core.place }); raw.software = softwareOf(core.place, d); s = stateOf(d, { packs: w.own })
      }
      const names = whole ? [d.parts[0].name] : rows.length ? rows.map(one => one.name) : d.parts.filter(part => part.name !== '*').map(part => part.name), empty = [], done = []
      for (const name of names) { const n = adoptOne(w, d, s, name, { copied, said: true }); if (n === null) empty.push(name); else done.push({ part: name, number: n }) }
      if (!done.length) throw new Refusal('not_found', `There is nothing in ${listed(names.map(name => d.folderOf(name) + '/'))}, so nothing can have been built from the pages.`, 'Put it there first, or have it built.')
      return { parts: names.filter(name => !empty.includes(name)), used: done, ...(empty.length ? { empty } : {}) }
    })
  }
  /** Writes down that what lies in the folder of a part was built from the pages as they are. Gives the number, or null if nothing is there. */
  function adoptOne(w, d, s, name, { copied = false, said = false } = {}) {
    // Software of one's own is taken from where it lies.
    const mine_ = s.part(name)?.own, found = mine_?.at ? mine_ : null
    const folder = at(found ? found.at : d.folderOf(name)), inner = found ? [] : built.nested(d, name)
    const names = found ? found.all : isFolder(folder) ? filesIn(folder, (file, one) => LITTER.test(file) || file === '.git' || inner.includes(file) || (one.isDirectory() && /(^|\/)node_modules$/.test(file))) : []
    if (!names.length) return null
    // It stays somebody's own, and is never written to, unless a copy is what counts from now on, or the owner has said
    // of what lies in the folder for what was built that it was built there.
    const kept = found && !copied && !(said && found.at === d.folderOf(name))
    const number = change.next(w, 'job'), when = now(), notes = readText(path.join(folder, 'NOTES.md')), old = s.builds.get(name)?.now
    const packs = notesOf(notes).packs.filter(id => onShelf(d, w.own).has(id)), want = d.packsOf(d.part(name)).want
    const spare = path.join(w.changes.spare(), 'made')
    copy(folder, spare, names)
    const prints = found ? hashOf(printsOf(spare, names)) : change.printOf(d, name)
    w.changes.swap(spare, madeAt(number))
    if (found && copied) {
      const next = beside(w, d, name, found), goal = next.folderOf(name)
      const there = at(goal), other = goal !== found.at && isFolder(there) ? filesIn(there).filter(file => !names.includes(file) || !same(path.join(there, file), path.join(folder, file))) : []
      if (other.length) throw new Refusal('replace', `These files lie in ${goal}/ already: ${listed(other.slice(0, 8))}.`, 'Move them away first.', { files: other })
      for (const file of names) w.changes.write(at(goal, file), fs.readFileSync(path.join(folder, file)), stat(path.join(folder, file)).mode)
    }
    if (notes !== null) w.changes.write(path.join(folderOf(number), 'notes.md'), core.cleaned(notes))
    const mine = d.part(name)
    for (const id of new Set([...mine.pages, d.first, d.meet])) if (id && d.pages.has(id)) w.changes.write(path.join(folderOf(number), 'pages', id), d.pages.get(id).text)
    change.putJob(w, { number, kind: 'build', part: name, pages: mine.pages, lines: mine.lines.length, again: 0, worker: null, started: when, ended: when, state: 'done', why: kept ? 'It is software that was there already, as it was when somebody checked it.' : 'It was there already, and somebody said that it was built from the pages as they were then.', cost: null, in_use: true, used: [[when, null]], opened: when, made_from: madeFrom(d, s, name, { own: w.own, packs }), files: prints, ...(kept ? { own: found.at } : {}), packs: [...new Set([...want.filter(id => onShelf(d, w.own).has(id)), ...packs])].map(id => ({ name: id, chosen: !want.includes(id) })) })
    if (old) { const one = change.job(w, old.number); one.in_use = false; one.was_in_use = when; one.used = one.used?.length ? one.used.map(([a, b]) => [a, b ?? when]) : [[one.ended ?? when, when]] }
    return number
  }
  return { put, use, adopt, adoptOne, suggestion, madeFrom, foreign, prune, pagesOf, folderOf, madeAt, copy }
}
