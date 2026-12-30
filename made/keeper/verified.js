// What the tests from the pages found, and what is kept for them (canon/app/work/verifying.md, keeper/calls.md). Verify
// makes and tries the tests and Work runs it. Here its files are read, and nothing is started.
import fs from 'node:fs'
import path from 'node:path'
import { Refusal, isObject, hash, hashOf, now, words, flat, byBytes, many, inside, LITTER } from './util.js'
import { isFolder, isFile, readJson, writeWhole, filesIn, madeFiles } from './store.js'
import { lineWith, rowWords } from './pages.js'
import { isPack, packId, verifyFolder } from './describe.js'
import { onShelf, packCode } from './packs.js'

const NOT_YET = /^not tried yet/
const list = value => Array.isArray(value) ? value : []
const bad = (message, next) => new Refusal('bad_input', message, next)
/** The same text with every string cleared of this computer's folders and addresses. The words of lines and tests stay. */
const cleared = (value, clean, key) => typeof value === 'string' ? ['line', 'page', 'text'].includes(key) ? value : clean(value)
  : Array.isArray(value) ? value.map(one => cleared(one, clean, key))
  : isObject(value) ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, cleared(one, clean, key)])) : value
const print = value => hash(JSON.stringify(value) ?? '')
const alive = pid => { try { process.kill(pid, 0); return true } catch (error) { return error.code === 'EPERM' } }

export function testsOf(core, change) {
  const { root, place, at, looking } = core
  const folderOf = part => path.join(root, 'verify', verifyFolder(part))

  /** A file of one part, never one that a link leads out of .canon/. */
  function fileOf(part, ...way) {
    const file = path.join(folderOf(part), ...way)
    let there = file
    while (!fs.existsSync(there) && there !== root) there = path.dirname(there)
    if (fs.existsSync(there) && !inside(fs.realpathSync(root), fs.realpathSync(there))) throw new Refusal('failed', `.canon/verify leads outside .canon/, so nothing is written there.`, 'Take the link away.')
    return file
  }
  const partOf = (d, name) => {
    const part = d.part(name) ?? (!d.cut && (name == null || name === '*') ? d.parts[0] : null)
    if (!part) throw new Refusal('not_found', `There is no part ${name}.`, 'Look which parts there are.')
    return part
  }
  /** `verify` of canon.json for one part, or null where it says that there are no such tests. */
  function settingsFor(d, name) {
    const all = d.raw.config.verify
    if (all === false) return null
    const own = isObject(all) ? all : {}, its = isObject(own.parts) && Object.hasOwn(own.parts, name) ? own.parts[name] : undefined
    if (its === false) return null
    const { packs, ...more } = isObject(its) ? its : {}
    return { packs: [...list(own.packs), ...list(packs)].filter(one => typeof one === 'string'), project: { ...(isObject(own.project) ? own.project : {}), ...more } }
  }

  // ---- the packs

  const canTry = folder => isFile(path.join(folder, 'pack.mjs'))
  /** Whether what was made for a part is a web page, or listens for one. */
  function serves(d, s, part) {
    const own = s.part(part.name)?.own, folder = own?.at ? at(own.at) : at(d.folderOf(part.name))
    if (!isFolder(folder)) return false
    const names = own?.at ? own.all : filesIn(folder, (name, one) => LITTER.test(name) || name === '.git' || name === '.canon' || (one.isDirectory() && /(^|\/)node_modules$/.test(name)))
    return names.some(name => {
      if (/\.html?$/i.test(name)) return true
      if (!/\.(m?js|cjs|jsx|tsx?|py|rb|go|rs|php)$|(^|\/)NOTES\.md$/i.test(name)) return false
      const file = path.join(folder, name)
      try { return fs.statSync(file).size < 1e6 && /\bPORT\b|^Start:.*\.html\b/m.test(fs.readFileSync(file, 'utf8')) } catch { return false }
    })
  }
  function packsFor(v, part, settings) {
    const { d, s, own } = v, shelf = onShelf(d, own), named = d.packsOf(part)
    const ids = [...new Set([...named.want, ...settings.packs.map(packId)])].filter(id => shelf.has(id) && !named.without.includes(id))
    const folders = ids.map(id => packCode(d, shelf.get(id))).filter(folder => folder && (canTry(folder) || isFile(path.join(folder, 'pack.md'))))
    if (!folders.some(canTry) && !named.without.includes('screens') && shelf.has('screens') && serves(d, s, part)) {
      const screens = packCode(d, shelf.get('screens'))
      if (screens && canTry(screens)) folders.push(screens)
    }
    return folders
  }
  const printOfPacks = (folders, of = madeFiles) => folders.length ? hash(folders.map(folder => isFolder(folder) ? hashOf(of(folder)) : '').sort().join('\n')) : null
  /**
   * The hash of the words that packs have. Which words these are only their code can say, and that isn't run here,
   * because it may have come from elsewhere. So it is over what brings them: `pack.md` and whatever is no page.
   */
  const wordsOfPacks = folders => printOfPacks(folders, folder => madeFiles(folder).filter(file => !/\.md$/i.test(file.name) || file.name === 'pack.md'))
  /** Whoever turns lines is given a folder and the words with it. Which words those are is noted here for `turned`. */
  async function givenOut(number, name) {
    await change.write(async w => {
      const part = w.d.part(name), settings = part && settingsFor(w.d, part.name)
      if (!settings) return
      const said = saidOf(part.name)
      w.changes.json(fileOf(part.name, 'said.json'), { ...said, own: { ...said.own, given: { ...said.own?.given, [number]: wordsOfPacks(packsFor(w, part, settings)) } } })
    }, { history: false, quietly: true })
  }

  // ---- what is kept

  const turnedOf = part => {
    const given = readJson(fileOf(part, 'turned.json'), {})
    return { lines: list(given.lines).filter(isObject), places: isObject(given.places) ? given.places : {}, ...(given.packs === undefined ? {} : { packs: given.packs }) }
  }
  const saidOf = part => readJson(fileOf(part, 'said.json'), {})
  const keyOf = one => print([one.page, one.line])
  /** What was turned on a page on which these words no longer are has gone with them to another one. */
  function followed(rows, lines) {
    const stands = (page, text) => lines.some(line => line.page === page && line.text === text)
    return rows.map(one => { if (stands(one.page, one.line)) return one; const there = lines.find(line => line.text === one.line && !rows.some(other => other.page === line.page && other.line === line.text)); return there ? { ...one, page: there.page } : one })
  }

  async function verifying(name) {
    if (looking) return null
    const v = await core.current(), part = partOf(v.d, name), settings = settingsFor(v.d, part.name)
    if (!settings) return null
    const turned = turnedOf(part.name), lines = v.s.lines.get(part.name), moved = followed(turned.lines, lines)
    // A line that couldn't be turned, or only in part, may be now: it goes out again when the words are other ones than
    // it was turned with. Each has its own, because not every one of them need come back from a worker.
    const packs = packsFor(v, part, settings), now_ = wordsOfPacks(packs), had = saidOf(part.name).own?.words
    const done = (one, i) => !words(one.why) || now_ === null || (had?.[keyOf(turned.lines[i])] ?? turned.packs) === now_
    const todo = lines.filter(line => !moved.some((one, i) => one.page === line.page && one.line === line.text && done(one, i))).map(line => ({ page: line.page, line: line.text }))
    const folder = fileOf(part.name, 'work')
    fs.mkdirSync(folder, { recursive: true })
    const pages = [...new Set([...part.pages, v.d.first, v.d.meet])].filter(id => id && v.d.pages.has(id)).map(id => at(v.d.raw.folder, id))
    return { folder, pages, packs, turned: { ...turned, lines: moved }, todo, places: { ...turned.places, ...(isObject(settings.project.places) ? settings.project.places : {}) }, project: settings.project }
  }

  /** What the worker turned. What somebody has changed since it was written stays as they left it. */
  async function turned(number, { lines = [], places } = {}) {
    core.writable('tested')
    if (!Array.isArray(lines)) throw bad('What was turned is a list of lines.', 'Give each as { line, sentences, why }.')
    return change.write(async w => {
      const job = change.job(w, number), part = partOf(w.d, job.part), given = list(readJson(path.join(root, 'builds', String(Number(number)), 'lines.json'), []))
      const kept = turnedOf(part.name), said = saidOf(part.name), mine = { lines: { ...said.own?.lines }, places: { ...said.own?.places }, words: { ...said.own?.words } }
      const given_ = said.own?.given, settings = settingsFor(w.d, part.name)
      const had = given_?.[number] !== undefined ? given_[number] : settings ? wordsOfPacks(packsFor(w, part, settings)) : null
      // What was turned before keeps the words that it had, also where nothing was written down about them yet.
      for (const one of kept.lines) if (words(one.why)) mine.words[keyOf(one)] ??= kept.packs ?? ''
      // A line that has gone to another page takes along what is known of it, so that what a person changed stays theirs.
      kept.lines = followed(kept.lines, w.s.lines.get(part.name)).map((one, i) => {
        const old = kept.lines[i]
        if (one === old) return one
        if (mine.lines[keyOf(old)] === print(old)) mine.lines[keyOf(one)] = print(one); else delete mine.lines[keyOf(one)]
        mine.words[keyOf(one)] = mine.words[keyOf(old)]
        return one
      })
      // An empty one stands for "not written down", which no packs have.
      kept.packs = had ?? ''
      let count = 0
      for (const row of lines.filter(isObject)) {
        const line = given.find(one => one.number === Number(row.line ?? row.number) && (row.page == null || row.page === one.page))
        if (!line) continue
        const one = { page: line.page, line: line.line, sentences: list(row.sentences).filter(words).map(core.cleaned), why: words(row.why) ? core.cleaned(words(row.why)) : null }
        const i = kept.lines.findIndex(old => old.page === one.page && old.line === one.line), key = keyOf(one)
        // Also where what a person wrote stays, it has been asked with these words.
        mine.words[key] = kept.packs
        if (i < 0) kept.lines.push(one)
        else if (mine.lines[key] === print(kept.lines[i])) kept.lines[i] = one
        else continue
        mine.lines[key] = print(one); count++
      }
      for (const [name, steps] of Object.entries(isObject(places) ? cleared(places, core.cleaned) : {})) {
        if (name === '__proto__' || (Object.hasOwn(kept.places, name) && mine.places[name] !== print(kept.places[name]))) continue
        kept.places[name] = steps; mine.places[name] = print(steps)
      }
      w.changes.json(fileOf(part.name, 'turned.json'), kept)
      w.changes.json(fileOf(part.name, 'places.json'), kept.places)
      w.changes.json(fileOf(part.name, 'said.json'), { ...said, own: { ...said.own, ...mine } })
      return { turned: count }
    }, { history: false })
  }

  // ---- while they are tried

  async function trying(name, state = {}) {
    core.writable('tested')
    const { d } = await core.current(), part = partOf(d, name), file = fileOf(part.name, 'work', 'trying.json')
    const one = isObject(state.left) ? { left: state.left, pid: process.pid } : words(state.needs) || (Array.isArray(state.needs) && state.needs.length) ? { needs: state.needs } : null
    fs.mkdirSync(path.dirname(file), { recursive: true })
    if (one) writeWhole(file, JSON.stringify(one) + '\n'); else fs.rmSync(file, { force: true })
    await core.poke(['verified', 'status'])
    return { part: part.name }
  }
  /** What is going on for a part on this computer. A run of a program that is gone is over. */
  function now_(part) {
    if (looking) return {}
    let one = {}
    try { one = readJson(fileOf(part, 'work', 'trying.json'), {}) } catch {}
    return one.left ? alive(one.pid) ? { left: one.left } : {} : one.needs ? { needs: one.needs } : {}
  }
  /** A mark of all of these, so that another program that writes one is noticed. */
  function printNow() {
    try { return fs.readdirSync(path.join(root, 'verify')).map(name => { try { const info = fs.statSync(path.join(root, 'verify', name, 'work', 'trying.json')); return `${name} ${info.mtimeMs}` } catch { return '' } }).join() } catch { return '' }
  }

  // ---- what was found

  async function verified(name, folder, said) {
    core.writable('tested')
    if (!isObject(said)) throw bad('What the tests said is an object.', 'Give it as `verified` answers it.')
    if (typeof folder !== 'string' || !isFolder(folder)) throw new Refusal('not_found', `There is no folder ${folder}.`, 'Name the one in which Verify wrote.')
    const out = isFolder(path.join(folder, '.verify')) ? path.join(folder, '.verify') : folder, base = path.basename(out) === '.verify' ? path.dirname(out) : out
    const file = one => readJson(path.join(out, one), null)
    const lines = list(file('lines.json')), answers = list(file('answers.json')), tests = file('list.json'), sentences = list(file('sentences.json'))
    const complete = !isFile(path.join(out, 'going.json')) && !answers.some(one => NOT_YET.test(one.saw ?? ''))
    const about = await core.revision()
    const done = await change.write(async w => {
      const part = partOf(w.d, name), key = part.name, known = w.s.lines.get(key)
      const config = readJson(path.join(base, 'verify.json'), null), settings = settingsFor(w.d, key)
      const packs = printOfPacks(Array.isArray(config?.packs) ? config.packs.map(one => path.resolve(base, one)) : settings ? packsFor(w, part, settings) : [])
      const old = saidOf(key)
      // What a sorter said of a test holds for as long as the pack is the same.
      const sorted = Object.fromEntries(Object.entries(isObject(old.own?.sorted) ? old.own.sorted : {}).filter(([, one]) => one.packs === packs))
      const build = key === '*' ? null : said.build ?? w.s.builds.get(key)?.now?.number ?? null, when = said.when ?? now()
      const real = one => { try { return fs.realpathSync(one) } catch { return path.resolve(one) } }
      const pages = real(at(w.d.raw.folder)), pageOf = name => { const rel = path.relative(pages, real(path.resolve(base, String(name)))).split(path.sep).join('/'); return w.d.pages.has(rel) ? rel : null }
      const byText = new Map(answers.map(one => [one.text, one])), byId = new Map(list(tests).map(one => [one.id, one]))
      const added = [], heard = {}
      for (const row of lines.filter(isObject)) {
        const page = pageOf(row.file)
        const line = page && lineWith(known.filter(line => line.page === page), rowWords(String(row.words ?? '')))
        if (!line) continue
        const its = new Set(sentences.filter(one => one.file === row.file && one.words === row.words).map(one => one.id))
        const mine = [...byId.values()].filter(one => list(one.sentences).some(id => its.has(id))).map(one => byText.get(one.text) ?? { text: one.text, answer: null })
        const failed = mine.filter(one => one.answer === 'no')
        const count = mine.length || ['yes', 'no', 'unknown'].reduce((sum, key) => sum + (Number(row[key]) || 0), 0)
        const held = failed.length && failed.every(one => ['ask', 'test'].includes(sorted[one.text]?.is))
        // Only a yes and a no are answers. A run that isn't complete gives only its noes.
        const answer = row.answer === 'no' && !held ? false : row.answer === 'yes' && complete && row.part !== true ? true : null
        const at_ = `${line.page}\n${line.text}`
        if (answer === null) {
          const doubt = mine.find(one => one.answer === "can't tell" && !NOT_YET.test(one.saw ?? ''))
          if (count && row.answer !== 'no') heard[at_] = core.cleaned(doubt ? `A program tried this and couldn't tell: ${flat(doubt.saw ?? '')}` : 'A program tried part of this and saw nothing wrong there. That alone doesn\'t show that the line is true.')
          continue
        }
        const first = failed[0], more = failed.length - 1
        const saw = answer ? count === 1 ? 'Its one test said yes.' : `All ${count} of its tests said yes.` : core.cleaned(first ? `${flat(first.did ?? '')} Seen: ${flat(first.saw ?? '')}${more > 0 ? ` (And ${many(more, 'more time')} like this.)` : ''}`.trim() : 'A program saw that this isn\'t so.')
        const names = [...failed, ...mine.filter(one => one.answer !== 'no')].slice(0, 5).map(one => core.cleaned(one.text))
        const entry = { page: line.page, line: line.text, answer, saw, by: 'tests', when, build, check: null, revision: about.revision, dirty: about.dirty, tests: { count, names } }
        const mend = !answer && failed.find(one => sorted[one.text]?.is === 'mend')
        if (mend) Object.assign(entry, { mend: true, sorted: sorted[mend.text].sorted ?? undefined, ...(key === '*' ? { in: w.d.parts.filter(one => one.name !== '*').map(one => one.name) } : {}) })
        // The same again, where the line shows just that, says nothing new.
        const shown = line.shown
        if (shown && shown.entry.by === 'tests' && !line.conflicting && !line.stale && shown.how.carried == null && ['answer', 'saw', 'build', 'revision'].every(one => shown.entry[one] === entry[one]) && print(shown.entry.tests) === print(entry.tests)) continue
        added.push(entry)
      }
      change.addAnswers(w, key, added)

      const noes = list(said.noes).filter(isObject).map(one => ({ ...one, ...(one.saw != null ? { saw: core.cleaned(String(one.saw)) } : {}), ...(one.did != null ? { did: core.cleaned(String(one.did)) } : {}), is: sorted[one.text]?.is ?? one.is ?? null }))
      // A mend stays until a run no longer says "no" to its test, or the test is gone.
      const mends = list(old.own?.mends).filter(one => { const answer = byText.get(one.text); if (answer && !NOT_YET.test(answer.saw ?? '')) return answer.answer === 'no'; return !Array.isArray(tests) || tests.some(test => test.text === one.text) })
        .map(one => ({ ...one, saw: core.cleaned(String(byText.get(one.text)?.saw ?? one.saw ?? '')) }))
      const { left: _, needs: __, own: ___, ...rest } = said
      const whole = { ...cleared(rest, core.cleaned), part: key, build: said.build ?? build, when, noes, untold: list(said.untold), runs: said.runs ?? list(file('runs.json')) }
      w.changes.json(fileOf(key, 'said.json'), { ...whole, own: { ...old.own, sorted, mends, heard, packs, build } })
      for (const one of ['faults.json', 'runs.json']) { const data = file(one); if (data !== null) w.changes.json(fileOf(key, one), cleared(data, core.cleaned)) }
      return { part: key, answered: added.length }
    })
    fs.rmSync(fileOf(done.part, 'work', 'trying.json'), { force: true })
    await core.poke(['verified', 'status'])
    return done
  }

  /** `tests` of `k.sorted`: what the sorter said of those that said no. It is written with everything else of the sort. */
  function sortedTests(w, rows, sort) {
    const all = structuredClone(w.known.answers), files = new Map()
    let touched = false
    for (const row of list(rows).filter(isObject)) {
      if (!['mend', 'ask', 'test'].includes(row.is) || !words(row.text)) continue
      const part = partOf(w.d, row.part), key = part.name
      const said = files.get(key) ?? saidOf(key), own = { ...said.own }
      own.sorted = { ...own.sorted, [row.text]: { is: row.is, packs: own.packs ?? null, sort } }
      own.sorted[row.text].sorted = sort
      const noe = list(said.noes).find(one => one.text === row.text)
      if (noe) noe.is = row.is
      const about = list(row.about).filter(isObject).map(one => {
        const page = String(one.page ?? '').replace(/^canon\//, ''), lines = w.d.pages.get(page)?.lines ?? []
        const line = typeof (one.line ?? one.text) === 'number' ? lines.find(line => line.number === (one.line ?? one.text))?.text : words(one.line ?? one.text)
        return line ? { page, line: lineWith(lines, flat(line))?.text ?? rowWords(flat(line)) } : null
      }).filter(Boolean)
      own.mends = list(own.mends).filter(one => one.text !== row.text)
      // What a pack asks for has no line of the project: its sentence is the line that is to be mended.
      const theirs = about.filter(one => isPack(one.page))
      if (row.is === 'mend' && theirs.length) own.mends.push({ text: row.text, about: theirs, saw: noe?.saw ?? '', sorted: sort })
      for (const at_ of about.filter(one => !isPack(one.page))) {
        const line = w.s.lines.get(key).find(line => line.page === at_.page && line.text === at_.line)
        const last = line?.list.findLast(one => one.entry.by === 'tests' && one.entry.answer === false)
        const entry = last && all[key]?.find(one => one.by === 'tests' && one.page === last.entry.page && one.line === last.entry.line && one.when === last.entry.when)
        if (!entry) continue
        touched = true
        if (sort !== undefined) entry.sorted = sort
        if (row.is === 'mend') { entry.mend = true; if (key === '*') entry.in = w.d.parts.filter(one => one.name !== '*').map(one => one.name) }
        // The test is what may be wrong, or nobody has said yet what the description wants: no line is untrue by it.
        else entry.doubted = true
      }
      files.set(key, { ...said, own })
    }
    if (touched) w.save('answers', all)
    for (const [key, said] of files) w.changes.json(fileOf(key, 'said.json'), said)
  }

  // ---- what is read from it

  /** What `verified` answers, one for each part that has some. */
  async function answer({ part: name } = {}) {
    const { d, s, raw } = await core.current()
    const wanted = name == null || name === '' ? d.parts : [partOf(d, name)]
    return wanted.flatMap(part => {
      if (!settingsFor(d, part.name)) return []
      const said = raw.verified?.get(verifyFolder(part.name)) ?? {}, going = now_(part.name), { own, ...rest } = said
      if (rest.when === undefined && !going.left && !going.needs) return []
      return [{ part: part.name, build: null, when: null, tests: 0, yes: 0, no: 0, unknown: 0, lines: s.lines.get(part.name)?.length ?? 0, with_test: 0, proven: 0, noes: [], untold: [], runs: [], ...rest, ...going }]
    })
  }

  return { verifying, givenOut, turned, trying, verified, sortedTests, answer, printNow }
}

/**
 * What the tests leave for others, from what is read of a project: the lines of packs that are still to be mended in a
 * part, and what a checker is to hear of a line that they tried and that isn't true by them alone.
 */
export function leftBy(raw) {
  const of = name => raw.verified?.get(verifyFolder(name))?.own ?? {}
  return {
    mends(part) {
      const rows = [part, ...(part === '*' ? [] : ['*'])].flatMap(name => list(of(name).mends)).flatMap(one => list(one.about).map(at => ({ page: at.page, text: at.line, saw: one.saw ?? '' })))
      return rows.filter((one, i) => rows.findIndex(other => other.page === one.page && other.text === one.text) === i)
    },
    heard(part, build, page, text) { const own = of(part); return (own.build ?? null) === (build ?? null) ? own.heard?.[`${page}\n${text}`] ?? null : null },
  }
}
