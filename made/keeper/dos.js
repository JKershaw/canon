// Everything that can be done with the Keeper (canon/app/service.md, "Doing").
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import { Refusal, hash, now, isObject, flat, words, listed, money, capital, inside, scrubbed } from './util.js'
import { isFolder, readText, writeWhole, filesIn } from './store.js'
import { relink, unlink, namePack, target, lineWith, beside, write as writeLines, rowWords } from './pages.js'
import { describe, parsed, packId, isPack } from './describe.js'
import { onShelf, withAll, findPack } from './packs.js'
import { propose, unpropose, between, OPEN } from './proposals.js'
import { gitIn, hasGit, hidden } from './git.js'
import { diskReader, commitReader } from './load.js'
import { placeOf, perhaps } from './core.js'
import { repository, CANON } from './remote.js'
import { pageIn, partIn } from './asks.js'
import { bring, send } from './sending.js'

const bad = (message, next) => new Refusal('bad_input', message, next)
const slug = name => name.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'project'
/** The id of a page as somebody wrote it, or a refusal: below canon/, with nothing hidden in its way. */
export function pageName(given) {
  if (typeof given !== 'string' || !given.trim()) throw bad('It wasn\'t said which page.', 'Name one, such as shop.md.')
  const id = path.posix.normalize(given.trim().replace(/\\/g, '/').replace(/^canon\//, ''))
  if (path.posix.isAbsolute(id) || /^[a-z]:/i.test(id) || id.startsWith('../') || !id.endsWith('.md') || id.length > 400 || /[\0-\x1f]/.test(id) || id.split('/').some(step => !step || step.startsWith('.') || step === 'node_modules' || step === '.md')) throw bad(`"${given}" can't be the name of a page.`, 'It ends with .md and lies in canon/, such as shop/opening.md.')
  return id
}

export function dos(core, change, use, asks) {
  const { at, root, me, place, branch, looking } = core, { write } = change
  const wrote = (w, texts, options = {}) => {
    const { same = [], fits = false } = options, all = [...same, ...change.agreedSame(w, texts)]
    const besides = fits ? [...texts].flatMap(([id, text]) => text === null ? [] : change.fits(w, id, text)) : []
    for (const [id, text] of texts) w.page(id, text)
    change.same(w, all)
    return { besides: besides.length > 0 }
  }
  const lineOf = (page, given) => typeof given === 'number' ? page.lines.find(line => line.number === given)?.text : typeof given === 'string' ? given : null

  // ---- pages

  async function save({ page, text, was, fits, same }) {
    const id = pageName(page)
    if (typeof text !== 'string') throw bad('It wasn\'t said what the page is to say.', 'Give its `text`.')
    if (same !== undefined && (!Array.isArray(same) || same.some(one => !isObject(one) || typeof one.was !== 'string' || typeof one.is !== 'string'))) throw bad('`same` is a list of { was, is }.', 'Leave it out if there is nothing.')
    return write(async w => {
      const old = w.d.pages.get(id) ?? null
      if (old?.text !== text) {
        if (was != null && was !== (old?.hash ?? null)) throw new Refusal('changed', old ? 'Somebody else has changed this page in the meantime.' : 'This page isn\'t there any more.', 'Look at both, and save it again on top of how it is now.', { text: old?.text ?? null })
        const twin = !old && [...w.d.pages.keys()].find(one => one.toLowerCase() === id.toLowerCase())
        if (twin) throw bad(`There is ${twin} already, and on many computers that is the same file.`, 'Choose another name.')
      }
      const have = old?.is.lines ?? [], next = parsed(text).lines
      const pairs = (same ?? []).map(one => ({ page: id, was: lineWith(have, flat(one.was))?.text, is: lineWith(next, flat(one.is))?.text }))
      if (pairs.some(one => !one.was || !one.is)) throw bad('A line that is to mean the same isn\'t on the page.', 'Give its words as they stand on the page, before and now.')
      const { besides } = wrote(w, new Map([[id, text]]), { same: pairs, fits: fits === true })
      if (readText(path.join(root, 'drafts', id)) !== null) w.changes.remove(path.join(root, 'drafts', id))
      return { page: id, hash: hash(text), changed: old?.text !== text, ...(besides ? { besides } : {}) }
    })
  }
  async function draft({ page, text }) {
    const id = pageName(page)
    if (text !== null && typeof text !== 'string') throw bad('It wasn\'t said what to keep.', 'Give the `text`, or `null` to throw it away.')
    return core.write(async w => { const file = path.join(root, 'drafts', id); if (text === null) { if (readText(file) !== null) w.changes.remove(file) } else w.changes.write(file, text); return { page: id } }, { history: false })
  }

  /** What renaming these pages does to every text: { texts: Map of new id to text, changed, pairs, files }. */
  function moved(w, names) {
    const { d } = w, texts = new Map(), changed = [], pairs = []
    for (const page of d.pages.values()) {
      let text = page.text, id = page.id
      const to = names.get(id) ?? id
      // Its own links first, seen from its new place, and then those to the others.
      const steps = [...names].filter(([from]) => from !== page.id)
      for (const [from, goal] of steps) text = relink(id, text, from, goal)
      if (to !== id) text = relink(id, text, id, to)
      if (text !== page.text) { changed.push(to); const a = page.is.lines, b = parsed(text).lines; a.forEach((line, i) => { if (b[i] && b[i].text !== line.text) pairs.push({ page: to, was: line.text, is: b[i].text, any: true }) }) }
      if (text !== page.text || to !== id) texts.set(to, text)
    }
    return { texts, changed, pairs }
  }
  async function move({ page, to, try: only }) {
    core.writable()
    const work = async w => {
      const { d } = w, one = pageIn(d, page)
      if (typeof to !== 'string') throw bad('It wasn\'t said where to.', 'Give `to`: a new name, or the page that it is to belong to.')
      const goal = to.trim().replace(/^canon\//, ''), into = d.pages.get(goal)
      const id = into && into.id !== one.id ? `${into.id.slice(0, -3)}/${path.posix.basename(one.id)}` : goal === '' ? path.posix.basename(one.id) : pageName(goal.endsWith('.md') ? goal : goal.replace(/\/+$/, '') + (goal.endsWith('/') ? `/${path.posix.basename(one.id)}` : '.md'))
      if (id === one.id) throw bad(`${one.id} is there already.`, 'Give another name.')
      const folder = one.id.slice(0, -3) + '/'
      if (id.startsWith(folder)) throw bad('A page can\'t be moved into itself.', 'Choose another place.')
      const names = new Map([[one.id, id]])
      for (const other of d.pages.keys()) if (other.startsWith(folder)) names.set(other, `${id.slice(0, -3)}/${other.slice(folder.length)}`)
      const taken = [...names.values()].find(name => !names.has(name) && [...d.pages.keys()].some(other => !names.has(other) && other.toLowerCase() === name.toLowerCase()))
      if (taken) throw bad(`There is a page ${taken} already.`, 'Choose another name.')
      // Pictures and other files that belong to these pages move along.
      const all = new Map([...names, ...w.raw.others.filter(file => file.startsWith(folder)).map(file => [file, `${id.slice(0, -3)}/${file.slice(folder.length)}`])])
      const { texts, changed, pairs } = moved(w, all)
      return { d, one, id, names, texts, changed, pairs }
    }
    if (only) { const v = await core.current(), { changed, id } = await work(v); return { changed, page: id } }
    return write(async w => {
      const { d, one, id, names, texts, changed, pairs } = await work(w), named = one.id.slice(0, -3) + '/'
      for (const from of names.keys()) if (!texts.has(from)) w.page(from, null)
      for (const [name, text] of texts) w.page(name, text)
      for (const file of w.raw.others) if (file.startsWith(named)) w.changes.move(at(w.raw.folder, file), at(w.raw.folder, `${id.slice(0, -3)}/${file.slice(named.length)}`))
      // Everything that is known of its lines goes with it.
      const rename = value => Array.isArray(value) ? value.map(rename) : isObject(value) ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === 'page' && names.has(item) ? names.get(item) : key === 'pages' && isObject(item) ? Object.fromEntries(Object.entries(item).map(([page, print]) => [names.get(page) ?? page, texts.has(names.get(page) ?? page) && d.pages.get(page)?.hash === print ? hash(texts.get(names.get(page) ?? page)) : print])) : rename(item)])) : value
      for (const name of Object.keys(w.known)) w.save(name, rename(w.known[name]))
      change.same(w, pairs)
      const { config } = w.raw
      for (const key of ['first', 'meet']) { const own = typeof config[key] === 'string' ? config[key].replace(/^canon\//, '') : null; if (names.has(own)) w.config(key, names.get(own)) }
      if (!config.first && names.has(d.first)) w.config('first', names.get(d.first))
      if (Array.isArray(config.parts) && config.parts.some(part => names.has(String(part.page).replace(/^canon\//, '')))) w.config('parts', config.parts.map(part => ({ ...part, page: names.get(String(part.page).replace(/^canon\//, '')) ?? part.page })))
      return { changed, page: id }
    })
  }
  async function remove({ page, try: only }) {
    core.writable()
    const work = d => {
      const one = pageIn(d, page)
      if (one.id === d.first) throw bad(`${one.title} is the page about the whole, so it can't be thrown away.`, 'Say first which other page is about the whole.')
      const part = d.cut && d.parts.find(part => part.name !== '*' && part.page === one.id)
      if (part) throw bad(`${one.title} is the page of the part ${part.name} in canon.json, so it can't be thrown away.`, 'Take the part out of canon/canon.json first.')
      const texts = new Map(), pairs = []
      for (const other of d.pages.values()) if (other.id !== one.id) { const text = unlink(other.id, other.text, new Set([one.id])); if (text !== other.text) { texts.set(other.id, text); const b = parsed(text).lines; other.is.lines.forEach((line, i) => { if (b[i] && b[i].text !== line.text) pairs.push({ page: other.id, was: line.text, is: b[i].text }) }) } }
      return { one, texts, pairs }
    }
    if (only) { const { texts } = work((await core.current()).d); return { changed: [...texts.keys()] } }
    return write(async w => {
      const { one, texts, pairs } = work(w.d)
      w.page(one.id, null)
      for (const [id, text] of texts) w.page(id, text)
      change.same(w, pairs)
      if (w.raw.config.meet && w.d.meet === one.id) w.config('meet', undefined)
      if (isPack(one.id) && w.raw.config.packs?.[one.id.slice(6, -3)]) { const { [one.id.slice(6, -3)]: _, ...rest } = w.raw.config.packs; w.config('packs', Object.keys(rest).length ? rest : undefined) }
      return { changed: [...texts.keys()] }
    })
  }
  async function back({ page, when }) {
    core.writable()
    const list = await asks.table.versions({ page }), t = Date.parse(when), one = list.find(one => one.when === when) ?? list.find(one => Date.parse(one.when) === t) ?? (Number.isNaN(t) ? null : list.find(one => Date.parse(one.when) <= t))
    if (!one) throw new Refusal('not_found', `There is no version of ${page} from ${when ?? 'a time that wasn\'t said'}.`, 'Look at the list of its versions.')
    return write(async w => { const id = w.d.pages.get(page)?.id ?? pageName(page.endsWith('.md') ? page : pageIn(w.d, page).id), old = w.d.pages.get(id)?.text ?? null; wrote(w, new Map([[id, one.text]])); return { page: id, when: one.when, changed: old !== one.text } })
  }

  async function fresh({ sentence, pages } = {}) {
    if (!pages && !words(sentence)) throw bad('It wasn\'t said what you would like to make.', 'Write it in a sentence.')
    core.writable()
    const { v, c } = await core.told()
    if (v.raw.pages.size) throw bad(`There is a description here already${v.d.name ? `: ${v.d.name}` : ''}.`, 'Change that one, or choose another folder.')
    if (c.kind === 'elsewhere') throw bad('This folder holds everything of yours, so it isn\'t a good place for a project.', 'Make a new folder, and begin there.')
    return write(async w => {
      if (pages) {
        if (c.kind !== 'loose') throw new Refusal('not_found', 'There are no pages here that lie loose.', 'Write a sentence instead.')
        const ids = []
        for (const { file } of c.loose) { const id = pageName(file); w.page(id, readText(at(file))); ids.push(id) }
        const next = describe({ ...w.raw, pages: new Map([...w.pages].map(([id, text]) => [id, { id, text, hash: hash(text) }])) })
        return { pages: ids, page: next.first, says: `${ids.length === 1 ? 'It is' : 'They are'} copied into canon/, and from now on ${ids.length === 1 ? 'the page' : 'the pages'} there ${ids.length === 1 ? 'is the one that counts' : 'are the ones that count'}. The old ${ids.length === 1 ? 'one was' : 'ones were'} left where ${ids.length === 1 ? 'it is' : 'they are'}.${next.first ? '' : ' It isn\'t clear which page is about the whole.'}` }
      }
      const name = capital(path.basename(place).replace(/[-_]+/g, ' ').trim()) || 'Project', id = `${slug(path.basename(place))}.md`
      const said = sentence.trim().replace(/\r\n/g, '\n')
      w.page(id, `# ${name}\n\n${/[.!?…"')\]]$/.test(said) ? said : said + '.'}\n`)
      return { page: id }
    })
  }
  async function first({ page }) {
    const { d } = await core.current(), one = pageIn(d, page)
    if (looking) { await me.noteProject(place, branch, { first: one.id }); await core.poke(); return { first: one.id } }
    return write(async w => { w.config('first', pageIn(w.d, page).id); return { first: one.id } })
  }
  async function same({ part, line, fits, text }) {
    return write(async w => {
      const own = partIn(w.d, part), one = change.lineAt(w, own, line, text)
      const parts = own.name === '*' ? w.s.parts.filter(part => part.since) : [w.s.part(own.name)]
      const row = parts.flatMap(part => [...part.since.rows, ...part.since.others]).find(row => row.page === one.page && row.is === one.text)
      if (!row) throw bad(`Line ${line} reads as it did when it was built, as far as is known.`, 'Only a line that was changed can mean the same as before.')
      if (row.was === null) throw bad(`Line ${line} is new, so there is nothing that it could mean the same as.`, 'If the software does it already, have it checked.')
      if (fits) { const rest = (() => { let rest = false; for (const part of parts) { const all = [...part.since.rows, ...part.since.others].filter(other => other.page === one.page), build = part.build; if (!build || !isObject(build.made_from) || !(one.page in build.made_from)) continue; const other = all.some(other => other !== row && !(other.is === row.is && other.was === row.was)) || part.since.lost.includes(one.page); if (other && all.length) rest = true; const job = change.job(w, build.number); if (!other) job.also_fits = { ...job.also_fits, [one.page]: w.d.pages.get(one.page).hash }; job.same = [...job.same ?? [], { page: one.page, was: row.was, is: one.text }] } return rest })(); return { fits: true, needs: rest ? 'build' : 'check', besides: rest } }
      change.same(w, [{ page: one.page, was: row.was, is: one.text }])
      return { same: true, was: row.was }
    })
  }

  // ---- packs

  /** Gets a pack from another project, with those that it leads to: Map of name to { text, code, page, address }. */
  async function fetched(name, from) {
    const where = placeOf(String(from).split('#')[0]), hinted = String(from).split('#')[1]
    const raw = where.looking ? await repository({ home: core.home, address: where.place, shelf: core.shelf }).source() : diskReader(where.place).now()
    const id = packId(name), ids = [...raw.pages.keys()]
    const page = [hinted, `packs/${id}.md`, String(name).replace(/^canon\//, ''), `${name}.md`].find(one => one && raw.pages.has(one)) ?? ids.find(one => packId(one) === id) ?? ids.find(one => parsed(raw.pages.get(one).text).title?.toLowerCase() === String(name).trim().toLowerCase())
    if (!page) throw new Refusal('not_found', `There is no pack or page called ${name} in ${where.place}.`, `These are there: ${listed(ids.filter(isPack).map(one => one.slice(6, -3)).slice(0, 30)) || 'no packs, only pages'}.`)
    const out = new Map()
    const take = async (page, as) => {
      if (out.has(as)) return
      const text = raw.pages.get(page).text, folder = page.slice(0, -3) + '/', files = new Map()
      const one = { text, files, address: where.place + (page === `packs/${as}.md` ? '' : `#${page}`) }
      out.set(as, one)
      for (const file of raw.others) if (file.startsWith(folder)) { const data = where.looking ? await raw.data(`${raw.folder}/${file}`) : fs.readFileSync(path.join(where.place, raw.folder, file)); if (data) files.set(file.slice(folder.length), data) }
      const is = parsed(text)
      for (const to of [...is.links.map(link => target(page, link.to)).filter(to => to && isPack(to)), ...is.packs.filter(row => row.how !== 'without').flatMap(row => row.names.map(one => one.link ? target(page, one.link) : `packs/${packId(one.name)}.md`))]) if (to && isPack(to) && raw.pages.has(to)) await take(to, packId(to))
    }
    await take(page, id)
    return out
  }
  /** Puts these packs on the pages of their parts, and copies them here, or says there that they aren't wanted: [{ id, goals }]. */
  function putPacks(w, rows, keep) {
    const { d, own } = w, shelf = onShelf(d, own), texts = new Map(), read = id => texts.get(id) ?? d.pages.get(id).text, config = { ...w.raw.config.packs }
    for (const { id, goals } of rows) {
      const one = shelf.get(id), link = `packs/${id}.md`
      if (keep) for (const id of withAll([one.id], shelf)) {
        const pack = shelf.get(id)
        if (pack.kind === 'project' || texts.has(`packs/${id}.md`)) continue
        texts.set(`packs/${id}.md`, pack.text)
        if (pack.code && isFolder(pack.code)) for (const file of filesIn(pack.code)) w.changes.write(at(w.raw.folder, 'packs', id, file), fs.readFileSync(path.join(pack.code, file)))
        w.changes.write(path.join(root, 'packs', `${id}.md`), pack.text)
        if (path.isAbsolute(pack.from ?? '')) delete config[id]; else config[id] = pack.from ?? CANON
      }
      for (const part of goals) {
        const page = part.page, there = d.pages.has(link) || texts.has(link), way = path.posix.relative(path.posix.dirname(page), link)
        texts.set(page, namePack(read(page), page, { id: one.id, title: one.title, link: there ? way : null }, keep ? 'with' : 'without', packId))
        // Naming one that the builder used already changes nothing about what was built.
        const build = w.s.builds.get(part.name)?.now
        if (keep && build && (build.packs ?? []).some(row => row.name === one.id)) {
          const job = change.job(w, build.number)
          job.packs = job.packs.map(row => row.name === one.id ? { ...row, chosen: false } : row)
          if (job.made_from && !(link in job.made_from)) job.made_from = { ...job.made_from, [link]: one.hash }
        }
      }
    }
    if (JSON.stringify(config) !== JSON.stringify(w.raw.config.packs ?? {})) w.config('packs', config)
    // What was asked about these packs is answered by this.
    const done = (part, name) => rows.some(row => row.id === name && row.goals.some(goal => goal.name === part))
    for (const ask of w.known.decide.filter(one => one.kind === 'packs' && ['open', 'later'].includes(one.state))) {
      const left = (ask.packs ?? []).map(row => ({ ...row, packs: row.packs.filter(name => !done(row.part, name)) })).filter(row => row.packs.length)
      if (JSON.stringify(left) === JSON.stringify(ask.packs)) continue
      w.save('decide', w.known.decide.map(one => one !== ask ? one : left.length ? { ...ask, packs: left, text: `It was made with ${listed([...new Set(left.flatMap(row => row.packs))].map(name => shelf.get(name)?.title ?? name))}. Keep it like that?` } : { ...ask, state: 'settled', answer: keep ? 'a' : 'b' }))
    }
    const pages = [...texts].filter(([id, text]) => d.pages.get(id)?.text !== text).map(one => one[0])
    wrote(w, texts)
    return pages
  }
  async function pack({ name, parts, keep, from, update }) {
    if (!words(name)) throw bad('It wasn\'t said which pack.', 'Name one.')
    const id = packId(name)
    let got = null
    if (from != null) {
      got = await fetched(name, from)
      const folder = path.join(core.home, 'packs')
      for (const [name, one] of got) {
        writeWhole(path.join(folder, `${name}.md`), one.text, 0o600, 0o700)
        for (const [file, data] of one.files) { const goal = path.join(folder, name, file); if (inside(path.join(folder, name), goal)) writeWhole(goal, data, 0o600, 0o700) }
      }
      await me.change('packs/from.json', {}, old => ({ ...old, ...Object.fromEntries([...got].map(([name, one]) => [name, one.address])) }))
      if (keep === undefined && !update) { await core.poke(['packs']); return { name: id, from: got.get(id).address, with: [...got.keys()].filter(one => one !== id), text: got.get(id).text } }
    }
    if (update) {
      const { d, own } = await core.current(), one = findPack(name, onShelf(d, own))
      if (!one) throw new Refusal('not_found', `There is no pack called ${name}.`, 'Look at the shelf.')
      if (!one.from) throw bad(one.kind === 'canon' ? `${one.title} comes with the app, and is as new as the app.` : `It isn't known where ${one.title} came from.`, 'Get it from a place with `from`.')
      const newest = await asks.original(one)
      if (!newest || newest.gone) throw new Refusal('not_found', newest?.gone ?? `${one.title} can't be found where it came from.`, 'Try it again when that place can be reached.')
      if (one.kind !== 'project') { writeWhole(path.join(core.home, 'packs', `${one.id}.md`), newest.text, 0o600); await core.poke(['packs']); return { name: one.id, changed: newest.text !== one.text } }
      return write(async w => {
        const page = `packs/${one.id}.md`, here = w.d.pages.get(page), then = readText(path.join(root, 'packs', `${one.id}.md`)) ?? here.text
        let text = newest.text, kept = []
        if (here.text !== then && newest.text !== then) {
          // Somebody has changed it here. What is new there comes in line by line, and what was changed here stays.
          const a = parsed(then).lines.map(line => line.text), b = parsed(newest.text).lines.map(line => line.text), mine = new Set(here.is.lines.map(line => line.text)), rows = []
          let after = null
          for (const row of beside(a, b)) {
            const was = row.was === null ? null : a[row.was], is = row.is === null ? null : b[row.is]
            if (row.change === 'added') { if (!mine.has(is)) rows.push({ was: null, text: is, after }); after = is; continue }
            if (['edited', 'removed'].includes(row.change)) { if (mine.has(was)) rows.push({ was, text: is }); else kept.push({ was, is }) }
            if (is !== null) after = mine.has(was) ? was : after
          }
          const done = writeLines(here.text, rows)
          text = done.text; kept.push(...done.lost.map(line => ({ was: line.was, is: line.text })))
        } else if (here.text !== then) text = here.text
        w.page(page, text)
        w.changes.write(path.join(root, 'packs', `${one.id}.md`), newest.text)
        return { name: one.id, changed: text !== here.text, ...(kept.length ? { kept } : {}) }
      })
    }
    if (typeof keep !== 'boolean') throw bad('It wasn\'t said what to do with it.', '`keep` puts it on a page or says that it isn\'t wanted, `from` gets it, and `update` takes over what is new.')
    return write(async w => {
      const { d, own } = w, shelf = onShelf(d, own), one = findPack(name, shelf)
      if (!one) throw new Refusal('not_found', `There is no pack called ${name}.`, `These are there: ${listed([...shelf.keys()].sort())}.`)
      const goals = (parts === undefined || parts === null ? d.cut ? null : [d.parts[0].name] : [parts].flat())?.map(name => partIn(d, name))
      if (!goals?.length) throw bad('It wasn\'t said for which part.', `Name one: ${listed(d.parts.map(part => part.name))}.`)
      const pages = putPacks(w, [{ id: one.id, goals }], keep)
      return { name: one.id, pages }
    })
  }

  // ---- answers and decisions

  const basisNow = async () => ({ ...(await core.revision()) })
  async function answer(input) {
    const { part, line, text, accept, is, saw, mend } = input
    core.writable()
    if (accept === undefined && is === undefined && mend !== true) throw bad('It wasn\'t said what the answer is.', '`accept` with a reason, `is` with true or false, or `mend`.')
    if (accept !== undefined && !words(accept)) throw bad('A line is only accepted with a reason.', 'Say in a few words why it is all right.')
    if (accept === undefined && is !== undefined && ![true, false].includes(is)) throw bad('`is` is true or false.', 'Leave it out to say nothing.')
    if (accept !== undefined && (is !== undefined || mend)) throw bad('Accepting a line and answering it don\'t go together.', 'Do one of the two.')
    if (mend === true && is === true) throw bad('What is right doesn\'t have to be mended.', 'Say one of the two.')
    return write(async w => {
      const own = partIn(w.d, part), one = change.lineAt(w, own, line, text)
      await answerLine(w, own.name, one, { accept, is, saw, mend, by: input.by, said: input.said, in: input.in ?? input.parts })
      return { part: own.name, line: one.number, number: one.number, page: one.page, text: one.text }
    })
  }
  async function answerLine(w, part, line, { accept, is, saw, mend, by, said, in: goals }) {
    const { d, s } = w, shown = line.shown?.entry ?? null, build = part === '*' ? null : s.builds.get(part)?.now?.number ?? null
    const no = is === false || mend === true, entry = { page: line.page, line: line.text }
    entry.answer = accept !== undefined ? line.answer ?? null : no ? false : is
    entry.saw = words(saw) ?? (accept !== undefined || (no && shown?.answer === false) ? shown?.saw : undefined)
    if ((accept !== undefined || (no && shown?.answer === false && !words(saw))) && shown?.picture) entry.picture = shown.picture
    entry.by = by === 'ai' ? 'ai' : 'person'
    if (words(said)) entry.said = said.trim()
    Object.assign(entry, { when: now(), build }, await basisNow())
    // Whoever answers here has seen what is shown there.
    const knew = [line.shown?.entry.check, line.against?.entry.check].filter(one => one != null)
    if (knew.length) entry.knew = [...new Set(knew)]
    if (accept !== undefined) entry.accepted = accept.trim()
    if (mend === true) {
      entry.mend = true
      if (part === '*') {
        const names = goals ? [goals].flat() : shown?.in
        if (!names?.length) throw bad('This is a line of the whole, so it has to be said in which parts it is to be mended.', `Name them with \`in\`: ${listed(d.parts.filter(one => one.name !== '*').map(one => one.name))}.`)
        entry.in = names.map(name => partIn(d, name).name)
      }
    }
    change.addAnswers(w, part, [entry])
  }
  async function matter({ part, line, matters, why, care, text, by }) {
    if (care !== undefined) {
      if (care !== null && !['little', 'usual', 'great'].includes(care)) throw bad(`"${care}" isn't one of the three.`, 'Choose `little`, `usual` or `great`.')
      return write(async w => { w.config('care', care ?? undefined); return { care: care ?? 'usual' } })
    }
    if (typeof matters !== 'boolean') throw bad('It wasn\'t said whether the line matters most.', '`matters` is true or false.')
    return write(async w => {
      const own = partIn(w.d, part), one = change.lineAt(w, own, line, text), old = w.known.matters.find(other => other.page === one.page && other.line === one.text)
      // What an AI says in a terminal is kept as that, and doesn't change what the owner has said.
      const ai = by === 'ai'
      if (ai && w.known.matters.some(other => other.page === one.page && other.line === one.text && other.by === 'person')) throw new Refusal('nothing', 'The owner has said this themselves, and only they change it.', 'Ask them.')
      w.save('matters', [...w.known.matters.filter(other => !(other.page === one.page && other.line === one.text && (other.by === 'person' || other.by === 'ai'))), { page: one.page, line: one.text, why: words(why) ?? old?.why ?? (matters ? 'The owner says so.' : null), behind: old?.behind ?? [], by: ai ? 'ai' : 'person', ...(matters ? {} : { not: true }) }])
      return { part: own.name, line: one.number, matters }
    })
  }

  /** Writes what an answer brings onto the pages: [{ page, old, new }]. Gives { texts, already }. */
  function applied(w, changes) {
    const texts = new Map(), get = id => texts.has(id) ? texts.get(id) : w.d.pages.get(id)?.text ?? null
    let already = 0
    // A row of a table may come as it stands in the file.
    const strip = one => rowWords(flat(String(one).replace(/^\s*([-*+]|\d+[.)])\s+/, '')))
    for (const one of changes) {
      if (!isObject(one)) throw bad('One of the changes isn\'t { page, old, new }.', 'Look at the answer again.')
      const id = pageName(one.page), text = get(id), old = one.old ?? null, next = one.new ?? null
      const gone = () => new Refusal('changed', `${id} reads differently now, so these words have no place on it any more.`, 'Look at the page as it is now, and change the words.', { text })
      if (old === null) {
        if (next === null) continue
        if (text === null) { texts.set(id, /\n$/.test(next) ? next : next + '\n'); continue }
        if (text === next || lineWith(parsed(text).lines, strip(next)) || text.includes(next.trim())) { already++; continue }
        texts.set(id, writeLines(text, [{ was: null, text: strip(next), after: parsed(text).lines.at(-1)?.text ?? null }]).text)
        continue
      }
      if (text === null) { if (next === null) { already++; continue } throw gone() }
      if (text === old) { texts.set(id, next); continue }
      if (next !== null && (text === next)) { already++; continue }
      const lines = parsed(text).lines, was = lineWith(lines, strip(old))
      // A line that comes after another one is given as that one with the new one below it.
      const below = next === null || /\n/.test(old.trim()) ? [] : next.trim().split(/\r?\n/).map(strip).filter(Boolean)
      if (below.length > 1) {
        const first = was ?? lineWith(lines, below[0]), fresh = below.slice(1).filter(row => !lineWith(lines, row))
        if (!first) throw gone()
        if (!fresh.length && first.text === below[0]) { already++; continue }
        let after = below[0]
        const done = writeLines(text, [...(first.text !== below[0] ? [{ was: first.text, text: below[0] }] : []), ...fresh.map(row => { const one = { was: null, text: row, after }; after = row; return one })])
        if (done.lost.length) throw gone()
        texts.set(id, done.text); continue
      }
      if (was) { const done = writeLines(text, [{ was: was.text, text: next === null || !next.trim() ? null : was.more && was.words === strip(old) ? strip(next) + was.text.slice(was.words.length) : strip(next) }]); if (done.lost.length) throw gone(); texts.set(id, done.text); continue }
      const i = text.indexOf(old)
      if (i >= 0 && old.trim()) { texts.set(id, text.slice(0, i) + (next ?? '') + text.slice(i + old.length)); continue }
      if (next !== null && (lineWith(lines, strip(next)) || text.includes(next))) { already++; continue }
      if (next === null && old.trim()) { already++; continue }
      throw gone()
    }
    for (const [id, text] of [...texts]) if (text === (w.d.pages.get(id)?.text ?? null)) { texts.delete(id); already++ }
    return { texts, already: changes.length > 0 && !texts.size && already > 0 }
  }

  async function decide({ number, answer: given, changes, agreed }) {
    if (!words(given) && given !== null) throw bad('It wasn\'t said what the answer is.', 'Give a letter, `later`, `drop`, or your own words.')
    return write(async w => {
      const id = Number(number), said = String(given ?? '').trim(), low = said.toLowerCase()
      for (const [part, list] of Object.entries(w.known.decided)) {
        const one = list.find(one => one.number === id)
        if (!one) continue
        const value = ['a', 'keep'].includes(low) ? 'keep' : ['b', 'any'].includes(low) ? 'any' : ['later', 'drop'].includes(low) ? undefined : said
        w.save('decided', { ...w.known.decided, [part]: list.map(old => old === one ? value === undefined ? old : { ...old, answer: value } : old) })
        if (Array.isArray(changes) && changes.length) { const { texts, already } = applied(w, changes); wrote(w, texts); return { number: id, answer: value, pages: [...texts.keys()], already, needs: texts.size ? 'build' : null } }
        return { number: id, answer: value ?? null, pages: [], needs: null }
      }
      const one = w.known.decide.find(one => one.number === id)
      if (!one) throw new Refusal('not_found', `There is nothing to decide with the number ${number}.`, 'Look at the list as it is now.')
      if (['settled', 'dropped'].includes(one.state)) throw bad(`${number} is ${one.state === 'settled' ? 'decided' : 'thrown away'} already.`, 'Look at the list as it is now.')
      const hidden = [...w.known.said, ...w.known.tickets].flatMap(other => [other.ask ?? []].flat()).find(ask => ask.number === id), full = { ...one, ...hidden }
      const keepNew = more => { w.save('decide', w.known.decide.map(old => old === one ? { ...old, ...more } : old)) }
      if (low === 'later') { keepNew({ state: 'later' }); return { number: id, state: 'later' } }
      if (low === 'drop' || low === 'dropped') { keepNew({ state: 'dropped' }); settle(w, one, 'settled'); return { number: id, state: 'dropped' } }
      const chosen = (full.answers ?? []).find(answer => answer.letter?.toLowerCase() === low), rows = Array.isArray(changes) ? changes : chosen?.changes ?? []
      if (one.kind === 'packs' && chosen && ['keep', 'change'].includes(chosen.does)) {
        const names = [...new Set((one.packs ?? []).flatMap(row => row.packs))], shelf = onShelf(w.d, w.own)
        const pages = putPacks(w, names.filter(name => shelf.has(name)).map(name => ({ id: name, goals: one.packs.filter(row => row.packs.includes(name)).map(row => w.d.part(row.part)).filter(Boolean) })), chosen.does === 'keep')
        w.save('decide', w.known.decide.map(old => old.number === id ? { ...old, state: 'settled', answer: chosen.letter, when: now() } : old))
        return { number: id, answer: chosen.letter, does: chosen.does, pages, needs: chosen.does === 'keep' ? null : 'build' }
      }
      const does = chosen?.does ?? (low === 'any' ? 'any' : rows.length ? 'change' : null)
      const lines = (full.about ?? []).filter(place => place.line).map(place => w.s.allLines.find(line => line.page === place.page && line.text === place.line) ?? w.s.allLines.find(line => line.text === place.line)).filter(Boolean)
      const out = { number: id, answer: chosen?.letter ?? said, does, pages: [], needs: null }
      if (rows.length && !['nothing', 'any'].includes(does)) {
        if (one.proposal != null) {
          const list = rows.map(change => ({ page: change.page, ...(change.old != null ? { was: change.old } : {}), text: change.new ?? null })), open = w.known.proposals.find(other => other.number === one.proposal && OPEN.includes(other.state))
          const done = propose(w.d, w.known.proposals, { lines: list, ...(open ? { number: one.proposal } : { from: { kind: 'sort', when: now(), name: full.text ?? 'An answer' }, name: chosen?.text }) })
          w.save('proposals', done.list); out.proposal = done.number
        } else {
          const { texts, already } = applied(w, rows), { besides } = wrote(w, texts, { fits: does === 'keep' })
          Object.assign(out, { pages: [...texts.keys()], already, needs: texts.size || already ? does === 'keep' && !besides ? 'check' : 'build' : null, ...(besides ? { besides } : {}) })
        }
      }
      if (does === 'right') for (const line of lines) await answerLine(w, line.part, line, { is: true, saw: line.answer === false || line.answer === null ? `The owner says that it is right: ${chosen.text}` : undefined })
      if (does === 'accept') for (const line of lines) await answerLine(w, line.part, line, { accept: chosen.text })
      if (does === 'build') { for (const line of lines) if (line.answer !== true || line.accepted) await answerLine(w, line.part, line, { mend: true, in: line.part === '*' ? line.in ?? full.in ?? w.d.parts.filter(part => part.name !== '*').map(part => part.name) : undefined }); out.needs = 'build' }
      if (does === 'use') out.use = full.round ?? one.round
      const big = Array.isArray(rows) && rows.some(change => String(change.old ?? '').length + String(change.new ?? '').length > 4000)
      keepNew({ state: 'settled', answer: chosen?.letter ?? said, when: now() })
      settle(w, one, does === 'nothing' || does === 'any' || does === 'right' ? 'settled' : 'to_build')
      // Whole pages that were written are in the history, and needn't be kept twice.
      if (big) for (const list of [w.known.said, w.known.tickets]) for (const entry of list) for (const ask of [entry.ask ?? []].flat()) if (ask.number === id) ask.answers = ask.answers?.map(({ changes, ...rest }) => rest)
      return out
    }).then(async out => { if (out.use != null) out.used = await use.use({ round: out.use, agreed }).catch(error => { if (error.code === 'replace') { return write(async w => { w.save('decide', w.known.decide.map(old => old.number === out.number ? { ...old, state: 'open', answer: null } : old)) }).then(() => { throw error }) } throw error }); return out })
  }
  /** What somebody said that led to this is settled as well, or has to be built. */
  function settle(w, one, state) { if (w.known.said.some(entry => entry.thing === one.number && entry.state === 'to_decide')) w.save('said', w.known.said.map(entry => entry.thing === one.number && entry.state === 'to_decide' ? { ...entry, state } : entry)) }

  async function stock(input = {}) {
    core.writable()
    const { v, tell } = await core.told(), usual = tell.stock()
    for (const key of ['name', 'can', 'wrong', 'unknown', 'why']) if (input[key] !== undefined && typeof input[key] !== 'string') throw bad(`\`${key}\` is a text.`, 'Leave it out to take what the app says.')
    const snapshot = await asks.snapshotOf(v)
    return write(async w => {
      const number = change.next(w, 'stock'), when = now()
      w.save('stocks', { ...w.known.stocks, stocks: [...w.known.stocks.stocks, { number, name: words(input.name) ?? String(number), when, revision: snapshot.snapshot.revision, can: input.can ?? usual.can, wrong: input.wrong ?? usual.wrong, unknown: input.unknown ?? usual.unknown, why: input.why ?? usual.why, cost: usual.cost, open: usual.open.map(({ page, text, sort }) => ({ page, line: text, sort })) }] })
      w.changes.json(path.join(root, 'stocks', `${number}.json`), scrubbed(snapshot, ['saw', 'why', 'basis', 'text_of_decision'], core.cleaned))
      return { number }
    })
  }
  async function idea({ text, page, number, state, from }) {
    return write(async w => {
      if (number != null) {
        if (!['kept', 'taken', 'dropped'].includes(state)) throw bad('An idea is `kept`, `taken` or `dropped`.', 'Say which.')
        if (!w.known.ideas.some(one => one.number === Number(number))) throw new Refusal('not_found', `There is no idea ${number}.`, 'Look at the list.')
        w.save('ideas', w.known.ideas.map(one => one.number === Number(number) ? { ...one, state } : one))
        return { number: Number(number) }
      }
      if (!words(text)) throw bad('It wasn\'t said what the idea is.', 'Write it down.')
      const id = page == null ? null : pageIn(w.d, page).id, made = change.idea(w, { text, page: id, from: from ?? 'person' })
      return { number: made ?? w.known.ideas.find(one => one.text === text.trim() && one.state === 'kept').number }
    })
  }

  async function proposes(input = {}) {
    core.writable()
    let { lines, from } = input
    if (input.pages !== undefined) {
      if (typeof input.pages !== 'string' || !input.pages.trim()) throw bad('`pages` is a branch or a folder.', 'Name one.')
      const { d } = await core.current(), where = path.resolve(place, input.pages.replace(/^~(?=$|[\\/])/, os.homedir())), texts = new Map()
      let raw = null
      if (isFolder(where)) {
        raw = diskReader(where).now()
        // The folder can also hold the pages themselves.
        if (!raw.pages.size) for (const name of filesIn(where, name => name.split('/').some(step => step.startsWith('.') || step === 'node_modules'))) if (name.endsWith('.md')) texts.set(name, readText(path.join(where, name)))
      } else {
        const in_ = await core.inGit(), rev = in_ && (await core.git.may(['rev-parse', '--verify', '--quiet', '--end-of-options', `${input.pages.trim()}^{commit}`]))?.trim() || in_ && (await core.git.may(['rev-parse', '--verify', '--quiet', '--end-of-options', `origin/${input.pages.trim()}^{commit}`]))?.trim()
        if (!rev) throw new Refusal('not_found', `There is no branch and no folder called ${input.pages}.`, 'Look whether the name is right.')
        raw = await commitReader(core.git, rev, in_.prefix)
      }
      if (raw) for (const page of raw.pages.values()) texts.set(page.id, page.text)
      if (!texts.size) throw new Refusal('not_found', `There are no pages in ${input.pages}.`, 'Look whether the name is right.')
      lines = between(d, texts)
      if (!lines.length) throw new Refusal('nothing', `The pages in ${input.pages} say the same as those here.`, 'There is nothing to propose.')
      from ??= { kind: 'pages', when: now(), name: input.pages }
      input = { name: `The pages in ${path.basename(input.pages)}`, ...input }
    }
    return write(async w => {
      // Other pages from the same place take the place of what was proposed from there and still waits.
      const old = input.number == null && input.pages !== undefined ? w.known.proposals.findLast(one => one.state === 'waits' && one.from?.kind === 'pages' && one.from.name === from.name) : null
      if (old) {
        const done = propose(w.d, [], { ...input, lines, from })
        w.save('proposals', w.known.proposals.map(one => one === old ? { ...done.list[0], number: old.number } : one))
        return { number: old.number }
      }
      const done = propose(w.d, w.known.proposals, { ...input, lines, from })
      if (input.number == null) { const n = change.next(w, 'proposal'); if (n !== done.number) { done.list.at(-1).number = n; done.number = n } }
      w.save('proposals', done.list)
      return { number: done.number }
    })
  }

  // ---- this person

  const seen = async () => { const { v } = await core.told(), is = await core.seenNow(v); await me.noteProject(place, branch, { seen: is }); await core.poke(['project', 'standing', 'status', 'projects']); return { seen: is.when } }
  const looked = async () => { const when = now(); await me.noteProject(place, branch, { looked: when }); await core.poke(['decide', 'standing', 'status', 'projects']); return { looked: when } }
  async function budget({ dollars, agreed, terminal } = {}) {
    if (dollars !== null && !(typeof dollars === 'number' && Number.isFinite(dollars) && dollars >= 0)) throw bad('A budget is an amount in dollars.', 'Give a number, or `null` to end it.')
    const { raw } = await core.current(), { left } = core.budget(raw)
    if (dollars === null) { await me.notePlace(place, { budget: null }); await core.poke(['status', 'projects', 'review']); return { dollars: null, left: null } }
    if ((left === null || dollars > left) && !(Array.isArray(agreed) && agreed.includes('cost'))) throw new Refusal('cost', left === null ? `From then on up to ${money(dollars)} may be spent on this project without asking again.` : `That is more than the ${money(left)} that is left. From then on up to ${money(dollars)} may be spent without asking again.`, 'If that is all right, ask again and agree to `cost`.', { usual: null, dollars, minutes: null })
    await me.notePlace(place, { budget: { dollars, since: now(), terminal: terminal ?? Boolean(process.stdin.isTTY) } })
    await core.poke(['status', 'projects', 'review'])
    return { dollars, left: dollars }
  }
  async function settings(input = {}) {
    if (input.workers !== undefined && input.workers !== null && !isObject(input.workers)) throw bad('`workers` is an object.', 'Leave it out to change nothing.')
    if (input.messages !== undefined && typeof input.messages !== 'boolean') throw bad('`messages` is true or false.', 'Leave it out to change nothing.')
    await me.setSettings(input); await core.poke(['settings'])
    return asks.table.settings()
  }
  async function forget({ place: given } = {}) {
    if (typeof given !== 'string') throw bad('It wasn\'t said which one.', 'Name its folder or its address.')
    const one = me.projects().find(one => one.place === given) ?? me.projects().find(one => { try { return one.place === placeOf(given).place } catch { return false } }) ?? me.projects().find(one => one.name === given)
    if (!one) throw new Refusal('not_found', `${hidden(given)} isn't on the list.`, 'Look at the list.')
    await me.forget(one.place); await me.notePlace(one.place, { forgotten: now() }); if (one.place === place) core.takenOff(); await core.poke(['projects'])
    return { place: one.place }
  }
  async function folder({ at: given, name }) {
    if (!words(name) || /[\\/\0]/.test(name) || ['.', '..'].includes(name.trim())) throw bad('A folder needs a name without a slash.', 'Give another one.')
    const where = path.resolve(String(given ?? os.homedir()).replace(/^~(?=$|[\\/])/, os.homedir()))
    if (!isFolder(where)) throw new Refusal('not_found', `There is no folder ${where}.`, 'Choose another one.')
    const goal = path.join(where, name.trim())
    try { fs.mkdirSync(goal) } catch (error) { throw error.code === 'EEXIST' ? bad(`There is something called ${name.trim()} there already.`, 'Choose another name, or open that one.') : new Refusal('failed', `The folder couldn't be made: ${error.message}`, 'Choose another place.') }
    await core.poke(['folders'])
    return { place: fs.realpathSync(goal) }
  }
  /** Pressed twice, or called twice at once, it is one copy. */
  const copying = new Map()
  function copy(input = {}) {
    const key = words(input.name) ?? ''
    if (!copying.has(key)) copying.set(key, copyNow(input).finally(() => copying.delete(key)))
    return copying.get(key)
  }
  async function copyNow({ name } = {}) {
    if (!looking) throw bad('This project is yours already, so it needs no copy.', 'Work on it where it is.')
    const raw = await core.repo.source(), own = words(name) ?? slug(place.split(/[/:]/).at(-1).replace(/\.git$/, ''))
    if (/[\\/\0]/.test(own) || ['.', '..'].includes(own)) throw bad('A folder needs a name without a slash.', 'Give another one.')
    let goal = path.join(os.homedir(), own)
    if (fs.existsSync(goal)) { if (name) throw bad(`There is something called ${own} in the home folder already.`, 'Choose another name.'); let n = 2; while (fs.existsSync(`${goal}-${n}`)) n++; goal = `${goal}-${n}` }
    const draft = `${goal}.${process.pid}-${crypto.randomUUID().slice(0, 8)}.tmp`
    let says
    try {
      if (raw.kind === 'commit' && raw.rev !== 'shelf' && await hasGit() && fs.existsSync(path.join(core.repo.folder, 'HEAD'))) {
        const by = gitIn(os.tmpdir(), { bare: true })
        await by.run(['clone', '--quiet', '--no-hardlinks', '--template=', '--no-recurse-submodules', '--branch', raw.branch, core.repo.folder, draft], { minutes: 20 })
        await gitIn(draft).run(['remote', 'set-url', 'origin', place])
        says = 'The copy has the whole history, and knows where it came from.'
      } else {
        fs.mkdirSync(draft)
        for (const file of raw.names) { const goal = path.join(draft, file); if (!inside(draft, goal) || /(^|\/)\.git(\/|$)/i.test(file)) continue; const data = await raw.data(file); if (data) { fs.mkdirSync(path.dirname(goal), { recursive: true }); fs.writeFileSync(goal, data) } }
        says = 'The copy holds everything as it is now, without the history.'
      }
      fs.renameSync(draft, goal)
    } catch (error) { fs.rmSync(draft, { recursive: true, force: true }); if (['ENOTEMPTY', 'EEXIST'].includes(error.code)) throw bad(`There is something called ${path.basename(goal)} in the home folder already.`, 'Choose another name.'); throw error }
    goal = fs.realpathSync(goal)
    await perhaps(async () => { await me.notePlace(goal, { forgotten: null }); await me.noteProject(goal, null, { name: path.basename(goal), opened: now() }, { add: true }) })
    await core.poke(['projects'])
    return { place: goal, says }
  }
  async function fetch_() {
    if (!looking) throw bad('This project lies in a folder of yours, so there is nothing to fetch for looking.', 'Use `bring` to get the newest from git.')
    const before = await core.repo.source().then(raw => raw.rev, () => null)
    await core.repo.fetch()
    const about = core.repo.about()
    await core.poke()
    if (about.failed) throw new Refusal('failed', `The newest couldn't be fetched: ${about.said}`, about.next ?? 'Look whether this computer is online, and try it again.')
    const raw = await core.repo.source()
    return { when: raw.when ?? null, changed: raw.rev !== before }
  }

  const table = {
    save, draft, move, remove, back, pack, new: fresh, first, same, answer, matter, decide, stock, idea, propose: proposes, seen, looked, budget, settings, forget, folder, copy, fetch: fetch_,
    bring: async () => { core.writable('brought'); return bring(core) }, send: async input => { core.writable('sent'); return send(core, input) },
    unpropose: async input => write(async w => { if (input?.number == null) throw bad('It wasn\'t said which proposal.', 'Give its number.'); w.save('proposals', unpropose(w.d, w.known.proposals, { ...input, number: Number(input.number), ...(input.line != null ? { line: Number(input.line) } : {}) })); const one = w.known.proposals.find(one => one.number === Number(input.number)); return { number: one.number, state: one.state } }),
    use: input => use.use(input ?? {}), adopt: input => use.adopt(input),
  }
  return { table, answerLine, wrote, applied }
}
