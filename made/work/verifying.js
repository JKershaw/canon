// Tests from the pages (canon/app/work/verifying.md): when Verify makes and tries them, on a copy of what was made, and
// what becomes of the answers. The Keeper says which pages and packs (`k.verifying`) and keeps what came of it.
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as say from './messages.js'
import { run } from './proc.js'
import { startOf, forPeople, withoutPlaces } from './made.js'
import { Refusal, cents, flat, hash, isFile, isFolder, isObject, listed, many, now, readJson, readText, remove, short, temp, words, writeWhole, json, row as inTurn } from './util.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const VERIFY = path.join(HERE, '..', 'verify', 'verify.mjs')
/** Nothing that is tried gets these: they lead to what is real. */
const CLEAN = { HARBOUR_LOCAL_BASE: undefined, HARBOUR_LOCAL_SOCKET: undefined, CANON_HARBOUR_SPOOL: undefined, CANON_HOME: undefined, PORT: undefined, DATA_DIR: undefined, CANON_WORKER: '1' }
const NO_PACK = 'There is no pack yet that can try this kind of thing, so there are no tests from the pages.'
export const id = (page, text) => `${page}\n${text}`
/** How Verify marks in `answers.json` a test that a run hasn't got to. */
const NOT_TRIED = /^not tried yet: /

/** Every file of a folder with what is in it, also behind a link, because that is code that would run. */
function contents(folder, way = '', seen = new Set()) {
  let at; try { at = fs.realpathSync(path.join(folder, way)) } catch { return [[way, 'gone']] }
  if (fs.statSync(at).isFile()) return /(^|\/)\.DS_Store$/.test(way) ? [] : [[way, crypto.createHash('sha256').update(fs.readFileSync(at)).digest('hex')]]
  if (seen.has(at)) return []
  seen.add(at)
  return fs.readdirSync(at).sort().flatMap(name => contents(folder, way ? `${way}/${name}` : name, seen))
}
/** A pack came with Canon if it holds nothing that the one that Canon brought doesn't hold, byte for byte. */
function broughtByCanon(folder) {
  const own = contents(folder), shelf = path.join(HERE, '..', 'canon', 'packs')
  let names = []; try { names = fs.readdirSync(shelf) } catch {}
  return names.some(name => { if (!isFile(path.join(shelf, name, 'pack.mjs'))) return false; const there = new Map(contents(path.join(shelf, name))); return own.every(([file, hash]) => there.get(file) === hash) })
}
export const packKey = folder => `pack ${crypto.createHash('sha256').update(JSON.stringify(contents(folder))).digest('hex')}`

export function verifying(ctx) {
  const { k, place, mem, looks } = ctx, going = new Map(), locks = new Map(), last = new Map(), planting = new Map()
  const lock = part => locks.get(part) ?? locks.set(part, inTurn()).get(part)
  const full = at => path.isAbsolute(at) ? at : path.resolve(place, at)

  /** What the Keeper says about the tests of a part, or null if there are none here. */
  async function about(part) {
    const info = await Promise.resolve(k.verifying?.(part)).catch(() => null)
    if (!info?.folder) return null
    const packs = (info.packs ?? []).map(full).filter(folder => isFile(path.join(folder, 'pack.md')) && isFile(path.join(folder, 'pack.mjs')))
    return { ...info, folder: full(info.folder), pages: (info.pages ?? []).map(full), packs }
  }

  /** How what was made of this part is started: { start, page, prepare, sub, given }, or { why }. */
  function how(l, part, folder) {
    const whole = part === '*', given = whole ? words(l.config.start) : null
    if (whole && !given && l.free.length !== 1) return { why: 'Nobody has said how to start the whole.' }
    const sub = given ? '' : l.sub(whole ? l.free[0].name : part), notes = startOf(readText(path.join(folder, sub, 'NOTES.md')))
    const start = given ?? notes.start
    if (!start || (given && forPeople(given))) return { why: 'Nobody wrote down how to start it.' }
    return { start, page: /^[^\s]+\.html?$/i.test(start) ? start : null, prepare: given ? null : notes.prepare, sub, given: Boolean(given) }
  }

  /** What would run on this computer and nobody has agreed to: [{ key, shown }]. */
  async function strangers(info, way) {
    const list = []
    for (const folder of info.packs) if (!broughtByCanon(folder)) list.push({ key: packKey(folder), shown: `the code of the pack in ${folder} (pack.mjs and what lies beside it)` })
    if (way && !way.page) for (const command of [way.start, way.prepare]) if (command) list.push({ key: command, shown: command })
    const out = []
    for (const one of list) if (!await k.agreed(one.key)) out.push(one)
    return out
  }
  /** The same, of what is in use, so that it can be asked about before anything is paid for. */
  async function unagreed(l, parts, builds = []) {
    const out = new Map()
    for (const part of parts) {
      const info = await about(part); if (!info?.packs.length) continue
      const folder = l.part(part) && (part === '*' || l.inUse(part) || builds.length) ? await k.whole(builds).catch(() => null) : null
      try { const way = folder ? how(l, part, folder) : null; for (const one of await strangers(info, way?.why ? null : way)) out.set(one.key, one) } finally { if (folder) remove(folder) }
    }
    return [...out.values()]
  }

  const trying = async (part, what) => { await k.trying?.(part, what) }
  const needsSay = needs => needs.map(one => one.shown).join(' and ')

  /** Writes `verify.json` and what was turned, on top of what the app knows itself. */
  function prepareFolder(info, project) {
    const turned = (info.turned?.lines ?? []).map(one => ({ file: path.relative(info.folder, path.join(place, 'canon', one.page)), words: one.line, sentences: one.sentences ?? [], ...(one.why ? { why: one.why } : {}) }))
    fs.mkdirSync(info.folder, { recursive: true })
    writeWhole(path.join(info.folder, 'turned.json'), json(turned))
    writeWhole(path.join(info.folder, 'verify.json'), json({ pages: info.pages.map(file => path.relative(info.folder, file)), packs: info.packs.map(folder => path.relative(info.folder, folder)), project, turned: 'turned.json' }))
  }

  async function step(info, args, one) {
    const handle = run([process.execPath, VERIFY, ...args], { cwd: HERE, env: CLEAN, ms: 6 * 3600000, noted: pids => { if (one?.number) mem.set('jobs', one.number, { pids }) } })
    if (one) { one.handle = handle; if (one.stopped) handle.stop() }
    const end = await handle.done
    return { ...end, ok: !end.why && [0, 1, 2].includes(end.code) }
  }
  /** The words that the packs know. It starts nothing. */
  async function wordsOf(info) {
    prepareFolder(info, {})
    const end = await step(info, ['words', info.folder])
    if (!end.ok) throw new Refusal('failed', `Verify couldn't say which words the packs know: ${short(end.err || end.out, 400)}`, 'Try it again.')
    return end.out
  }
  /** Why it couldn't be done, in one sentence for a person. */
  function whyNot(end) {
    const rows = `${end.err}\n${end.out}`.split(/\r?\n/).map(row => row.trim()).filter(Boolean)
    const get = rows.map(row => /(?:^|\s)Get it: (.+)$/.exec(row)).filter(Boolean).at(-1)
    return get ? `To try the tests from the pages something is missing. Get it: ${get[1]}` : `The tests from the pages couldn't be tried: ${short(rows.slice(-6).join(' ') || 'nothing was written', 600)}`
  }

  // ---- what was made, laid out for Verify

  /**
   * Puts what `builds` make of a part where it is tried, and writes `verify.json` for it. It is the same place every time,
   * so that Verify sees that nothing has changed since it tried it. Gives { folder, at, way }, or { folder, why }.
   */
  async function lay(info, part, { builds = [], proposal } = {}) {
    const l = await looks.look(), made = await k.whole(builds, proposal != null ? { proposal } : undefined), folder = path.join(fs.realpathSync(os.tmpdir()), `canon-tried-${hash(info.folder).slice(0, 16)}`)
    try { fs.rmSync(folder, { recursive: true, force: true }); fs.renameSync(made, folder) } finally { remove(made) }
    const way = how(l, part, folder)
    if (way.why) return { folder, why: way.why }
    const not = await strangers(info, way)
    if (not.length) return { folder, why: `Nobody has agreed yet to run this on this computer: ${needsSay(not)}. \`canon verify\` asks about it.` }
    const at = path.join(folder, way.sub)
    const start = way.page ? `"${process.execPath}" "${path.join(HERE, 'serve.js')}" "${way.page}"` : withoutPlaces(way.start)
    prepareFolder(info, { ...info.project, ...(info.places && Object.keys(info.places).length ? { places: info.places } : {}), start, folder: at, env: { PORT: '{port}', DATA_DIR: '{data}' }, address: 'http://127.0.0.1:{port}/' })
    return { folder, at, way }
  }
  /** Runs the `Prepare:` command, if there is one. Gives why it didn't work, or null. */
  async function before({ way, at }, data, one) {
    if (!way.prepare || way.page) return null
    const handle = run(withoutPlaces(way.prepare), { cwd: at, env: { ...CLEAN, PORT: '0', DATA_DIR: data }, ms: 600000 }); if (one) { one.handle = handle; if (one.stopped) handle.stop() }
    const end = await handle.done
    return !one?.stopped && (end.code !== 0 || end.why) ? `\`${way.prepare}\` has to run before the tests, and didn't: ${short(end.err || end.out, 400)}` : null
  }
  // ---- what was tried on this very build isn't tried again

  /** What makes answers hold: what was made, how it is started and tried, and the packs. The pages aren't in it. */
  function printOf(info, { folder, way }) {
    const made = contents(folder).filter(([file]) => !/^(canon|\.canon|\.git)(\/|$)/.test(file))
    const { places: _, ...settings } = info.project ?? {}
    return hash(JSON.stringify([made, way.start, way.prepare, settings, info.packs.map(packKey)]))
  }
  // A name with a point in front, so that Verify doesn't take it for a file of the project.
  const triedFile = info => path.join(info.folder, '.tried.json')
  const triedAll = info => { const got = readJson(triedFile(info)); return Array.isArray(got) ? got : [] }
  const filesOf = out => hash(['list.json', 'sentences.json', 'answers.json', 'lines.json'].map(name => readText(path.join(out, name)) ?? '').join('\n'))
  /** Notes the answers of a run under the build that gave them. The last few builds are kept, for what is tried beside. */
  function keep(info, print, afresh) {
    const out = path.join(info.folder, '.verify'), all = triedAll(info), old = all.find(one => one.print === print)
    const rows = readJson(path.join(out, 'answers.json'), [])
    const answers = { ...(afresh ? {} : old?.answers), ...Object.fromEntries((Array.isArray(rows) ? rows : []).filter(row => !NOT_TRIED.test(row.saw ?? '')).map(row => [row.test, row])) }
    writeWhole(triedFile(info), json([{ print, files: filesOf(out), answers }, ...all.filter(one => one !== old)].slice(0, 4)))
  }
  /**
   * Brings `answers.json` and `lines.json` up to what the list is now, and tries only what has no answer yet. Verify has
   * no call for that, so the kept answers are handed to it as a run that was stopped, which it goes on with. Its first
   * row is Verify's own, so a run is begun with one test that is new, and stopped as soon as that row is there.
   */
  async function onlyNew(info, kept, one, more = []) {
    const out = path.join(info.folder, '.verify'), journal = path.join(out, 'going.jsonl')
    for (const args of [['sentences', info.folder], ['list', info.folder], ['suites', info.folder]]) { const end = await step(info, args, one); if (!end.ok || one?.stopped) return end }
    const tests = readJson(path.join(out, 'list.json'), []), fresh = tests.filter(test => !kept.answers[test.id])
    if (!fresh.length && kept.files === filesOf(out)) return { ok: true, taken: true }
    if (!tests.length) return step(info, ['run', info.folder, ...more], one)
    fs.rmSync(journal, { force: true })
    const first = run([process.execPath, VERIFY, 'run', info.folder, '--only', (fresh[0] ?? tests[0]).text, '--lanes', '1'], { cwd: HERE, env: CLEAN, ms: 600000 })
    if (one) { one.handle = first; if (one.stopped) first.stop() }
    let head = null
    while (!head) {
      const [row, ...rest] = (readText(journal) ?? '').split('\n')
      if (rest.length) { try { head = JSON.parse(row).run } catch {} }
      if (head || first.over()) break
      await new Promise(done => setTimeout(done, 2))
    }
    // At once and for good, before it starts anything: asked to stop, it would let the test begin meanwhile.
    if (head && !first.over()) { try { process.kill(first.pid, 'SIGKILL') } catch {} } else await first.stop()
    await first.done
    if (one?.stopped) return { ok: true }
    if (head) {
      // What got an answer all the same before it was stopped isn't tried once more.
      const done = (readText(journal)?.split('\n').slice(1, -1).map(row => JSON.parse(row))) ?? readJson(path.join(out, 'answers.json'), []).filter(row => !NOT_TRIED.test(row.saw ?? ''))
      const answers = { ...kept.answers, ...Object.fromEntries(done.map(row => [row.test, row])) }
      const rows = [{ run: { ...head, suite: 'whole', only: undefined, ids: tests.map(test => test.id) } }, ...tests.map(test => answers[test.id]).filter(Boolean)]
      writeWhole(journal, rows.map(row => JSON.stringify(row) + '\n').join(''))
      const end = await step(info, ['run', info.folder, '--on', ...more], one)
      if (end.ok || one?.stopped) return { ...end, taken: end.ok }
    }
    // Where Verify can't be gone on with like this, everything is tried, so that no answer is made up.
    fs.rmSync(journal, { force: true })
    return step(info, ['run', info.folder, ...more], one)
  }
  /** The names of what is there now, from `verify.mjs there`, or null where nothing is built or it can't be started. */
  async function there(info, part, { builds = [], proposal }) {
    // Whether it is built shows in whether there is a way to start it: `lay` says why where there is none.
    const data = temp('tests-data'); let laid = null
    try {
      laid = await lay(info, part, { builds, proposal })
      if (laid.why || await before(laid, data)) return null
      const end = await step(info, ['there', info.folder])
      if (!end.ok) return null
      const got = JSON.parse(end.out); return isObject(got) ? got : null
    } catch (error) { if (process.env.CANON_DEBUG) console.error(error); return null } finally { if (laid) remove(laid.folder); remove(data) }
  }

  /** A story that couldn't find something by its name goes out once more, with the names that there are. */
  function goAgain(info, part, out) {
    const read = name => { const got = readJson(path.join(out, name)); return Array.isArray(got) ? got : [] }
    const tests = new Map(read('list.json').map(one => [one.id, one])), sentences = new Map(read('sentences.json').map(one => [one.id, one]))
    const quoted = text => [...String(text).matchAll(/"([^"]+)"/g)].map(hit => hit[1]), known = mem.get('again', part) ?? {}, news = {}
    for (const answer of read('answers.json')) if (answer.answer === "can't tell") for (const n of tests.get(answer.test)?.sentences ?? []) {
      const one = sentences.get(n)
      if (!one || one.by === 'pack' || !/^(At "[^"]*", )?Story:/.test(one.text) || !quoted(one.text).some(name => String(answer.saw).includes(`"${name}"`))) continue
      const key = id(pageOf(info, one.file), one.words); if (!known[key]) news[key] = 'due'
    }
    if (Object.keys(news).length) mem.set('again', part, news)
  }
  const dueAgain = part => Object.entries(mem.get('again', part) ?? {}).filter(([, state]) => state === 'due').map(([key]) => key)

  // ---- what came of it

  const pageOf = (info, file) => path.relative(path.join(place, 'canon'), path.resolve(info.folder, String(file ?? ''))).split(path.sep).join('/')
  const plainDid = did => flat(Array.isArray(did) ? did.join(', then ') : did)
  /** Puts together what `verified` answers for a part. */
  async function sum(l, part, info, out, build, began, complete, amend = false) {
    const read = (name, otherwise) => readJson(path.join(out, name), otherwise) ?? otherwise
    const answers = read('answers.json', []), list = Array.isArray(answers) ? answers : answers.answers ?? []
    const sentences = read('sentences.json', []), tests = new Map(read('list.json', []).map(one => [one.id, one]))
    const byId = new Map(sentences.map(one => [one.id, one]))
    const sourceOf = test => { const own = (tests.get(test)?.sentences ?? []).map(n => byId.get(n)).filter(Boolean); return own.find(one => one.by !== 'pack') ?? own[0] ?? null }
    const before = (await k.ask('verified', { part }).catch(() => []))?.find?.(one => one.part === part) ?? null
    const said = new Map((before?.noes ?? []).map(one => [one.text, one.is ?? null]))
    // What has the same cause is one thing: the same sentence, and the same seen apart from names and values.
    const groups = new Map()
    for (const one of list.filter(one => one.answer === 'no')) {
      const sentence = sourceOf(one.test), cause = `${sentence?.id}\n${flat(one.saw).replace(/"[^"]*"|\d+/g, '…')}`
      const own = groups.get(cause) ?? groups.set(cause, []).get(cause)
      own.push({ ...one, sentence })
    }
    const noes = [...groups.values()].map(all => {
      const one = [...all].sort((a, b) => plainDid(a.did).length - plainDid(b.did).length)[0], from = !one.sentence || one.sentence.by === 'pack' ? path.basename(path.dirname(path.resolve(info.folder, one.sentence?.file ?? '.'))) : 'page'
      return { text: one.text, saw: one.saw, did: one.did, tests: all.length, sentence: one.sentence?.text ?? null, names: all.slice(0, 5).map(row => row.text), all: all.map(row => row.text), ...(from === 'page' ? { page: pageOf(info, one.sentence.file), line: one.sentence.words } : { page: null, line: null }), from, is: all.map(row => said.get(row.text)).find(Boolean) ?? null }
    })
    // A run that was stopped or went wrong says "yes" to no line.
    let lines = complete ? read('lines.json', []) : []
    if (!complete) {
      const wrong = new Map()
      for (const no of noes.filter(one => one.from === 'page')) wrong.set(id(no.page, no.line), { file: path.relative(info.folder, path.join(place, 'canon', no.page)), words: no.line, answer: 'no', yes: 0, no: (wrong.get(id(no.page, no.line))?.no ?? 0) + no.tests, unknown: 0 })
      lines = [...wrong.values()]
      writeWhole(path.join(out, 'lines.json'), json(lines))
    }
    const rows = lines.map(one => ({ page: pageOf(info, one.file), text: one.words, answer: one.answer, yes: one.yes ?? 0, no: one.no ?? 0, unknown: one.unknown ?? 0 }))
    const own = l.part(part)?.lines ?? [], mine = new Set(own.map(line => id(line.page, line.text)))
    const faults = read('faults.json', []), seconds = Math.round((Date.now() - began) / 1000)
    const count = answer => list.filter(one => one.answer === answer).length
    const withTest = rows.filter(one => mine.has(id(one.page, one.text)) && one.answer !== 'untried').length, proven = rows.filter(one => mine.has(id(one.page, one.text)) && one.answer === 'yes').length
    const record = { when: now(), build, with_test: withTest, lines: own.length, faults: { noticed: faults.filter(one => one.noticed?.length || one.gone?.length).length, planted: faults.length }, wrong: (before?.noes ?? []).filter(one => one.is === 'test').length, seconds }
    const data = { part, build, when: record.when, tests: list.length, yes: count('yes'), no: count('no'), unknown: count("can't tell"), lines: own.length, with_test: withTest, proven, left: null, noes: noes.map(({ sentence, names, all, ...one }) => one.from === 'page' ? one : { ...one, sentence }), untold: read('untold.json', []).map(one => ({ page: pageOf(info, one.file), line: one.words, why: one.why ?? null })), runs: [...before?.runs ?? [], record].slice(-20), needs: null }
    // After planting, the run before it is still the last one, with what is proven now.
    if (amend && before?.runs?.length) data.runs = [...before.runs.slice(0, -1), { ...before.runs.at(-1), with_test: withTest, faults: record.faults }]
    return { data, noes, rows }
  }

  /**
   * Tries the tests of one part on a copy of what `builds` make of it. `record` is false for what is tried beside what
   * is in use. Gives null if there are none here, { needs } if they can't be tried, or { number, noes, lines, complete }.
   * It gives that as soon as the tests are through: faults are planted behind it, and nobody waits for that.
   */
  async function tryPart(part, options = {}) {
    const info = await about(part); if (!info) return null
    if (!info.packs.length) { await trying(part, { needs: NO_PACK }); return { needs: NO_PACK } }
    // Planting works on the same files, and what it had found by then stays. It is planted again at the next end.
    await halt(part)
    return new Promise((give, fail) => { lock(part)(() => trial(info, part, options, give)).catch(fail) })
  }
  /** `give` hands on what came of the tests. What this returns ends only when the planting behind them has ended too. */
  async function trial(info, part, { builds = [], proposal, round, suite = 'whole', faults = false, everywhere = false, only = null, all = false, lanes = null, list = false, record = true, begun = () => {}, stopped = () => false }, give) {
    if (stopped()) return give(null)
    const data = temp('tests-data')
    let one = null, laid = null, then = null
    try {
      laid = await lay(info, part, { builds, proposal })
      // Before `Prepare:` runs, which may add to the folder.
      const print = laid.why ? null : printOf(info, laid)
      if (laid.why) { await trying(part, { needs: laid.why }); return give({ needs: laid.why }) }
      const l = await looks.look()
      const { number } = await k.begin({ kind: 'verify', part, worker: null, dollars: 0, minutes: 360, round, state: 'running', ...(proposal != null ? { proposal } : {}) })
      one = { number, part, stopped: false, handle: null }; going.set(number, one); begun(number); ctx.tell(['jobs', 'status'])
      const began = Date.now(), out = path.join(info.folder, '.verify')
      const finish = async (state, why) => { await k.job(number, { state, why, started: new Date(began).toISOString(), ended: now(), cost: 0 }); ctx.tell(['jobs', 'job', 'status', 'verified']) }
      const no = await before(laid, data, one)
      if (no) { await trying(part, { needs: no }); await finish('failed', no); return give({ number, needs: no }) }
      const more = [...(everywhere ? ['--everywhere'] : []), ...(only ? ['--only', String(only)] : []), ...(lanes ? ['--lanes', String(lanes)] : [])]
      const stamp = () => fs.statSync(path.join(out, 'answers.json'), { throwIfNoEntry: false })?.mtimeMs ?? 0, was = stamp()
      // At the end of a round or a check, what was just tried as a whole only has its faults still to be planted.
      const proof = suite === 'proof' && isFile(path.join(out, 'list.json')) && isFile(path.join(out, 'answers.json'))
      // What was tried on this very build is taken as it was, unless somebody asked for the tests to be run.
      const kept = all || only || everywhere || list || proof ? null : triedAll(info).find(entry => entry.print === print)
      const kind = kept || suite === 'proof' || (suite === 'quick' && !isFile(path.join(out, 'list.json'))) ? 'whole' : suite
      let timer = null, end = { ok: true }
      if (!one.stopped) {
        timer = setInterval(() => { const at = readJson(path.join(out, 'going.json')); if (at) trying(part, { left: { tried: at.tried, of: at.of, no: at.no, seconds: at.left ?? null } }).catch(() => {}) }, ctx.times.beat)
        try {
          if (list) { end = await step(info, ['sentences', info.folder], one); if (end.ok) end = await step(info, ['list', info.folder, ...(everywhere ? ['--everywhere'] : [])], one) }
          else if (kept) end = await onlyNew(info, kept, one, lanes ? ['--lanes', String(lanes)] : [])
          else if (!proof) end = await step(info, ['all', info.folder, '--suite', kind, ...more], one)
        } finally { clearInterval(timer) }
      }
      if (list) { const tests = readJson(path.join(out, 'list.json'), []); await finish(one.stopped ? 'stopped' : end.ok ? 'done' : 'failed', end.ok ? null : whyNot(end)); return give({ number, tests: end.ok ? tests.map(row => ({ part, text: row.text })) : [], ...(end.ok ? {} : { needs: whyNot(end) }) }) }
      const tried = end.taken || stamp() > was, build = builds.map(n => l.jobs.find(job => job.number === n)).find(job => job?.part === part)?.number ?? l.inUse(part)?.number ?? null
      // A pack that has changed gets every fault again.
      const plantNow = () => plant(info, part, { all: faults === 'all', lanes, build, began, record, print })
      if (proof && !one.stopped) { await trying(part, {}); await finish('done', null); if (faults) then = plantNow(); give({ number, noes: [], lines: [], complete: false, whole: true }); return }
      if (!one.stopped && !tried) { const needs = whyNot(end); await trying(part, { needs }); await finish('failed', needs); return give({ number, needs }) }
      if (!tried) { await trying(part, {}); await finish('stopped', 'It was stopped before any test was tried.'); return give({ number, noes: [], lines: [], complete: false }) }
      const complete = end.ok && !one.stopped && !only
      keep(info, print, all && !only)
      const got = await sum(l, part, info, out, build, began, complete)
      last.set(part, got.rows)
      goAgain(info, part, out)
      if (record) await k.verified(part, out, got.data); else await trying(part, {})
      await finish(one.stopped ? 'stopped' : end.ok ? 'done' : 'failed', one.stopped ? 'It was stopped. What was tried by then counts.' : end.ok ? null : whyNot(end))
      if (faults && end.ok && !one.stopped) then = plantNow()
      give({ number, noes: got.noes, lines: got.rows, complete, whole: kind === 'whole', halted: one.stopped })
    } catch (error) {
      const needs = `The tests from the pages couldn't be tried: ${short(error.message, 400)}`
      if (process.env.CANON_DEBUG) console.error(error)
      await trying(part, { needs }).catch(() => {})
      if (one) await k.job(one.number, { state: 'failed', why: needs, ended: now(), cost: 0 }).catch(() => {})
      give({ needs })
    } finally {
      if (one) { going.delete(one.number); mem.set('jobs', one.number, null); mem.set('mine', one.number, null) }
      try { await then?.() } finally { if (laid) remove(laid.folder); remove(data) }
    }
  }

  /**
   * Notes that faults are to be planted, at once, so that the app knows of it, and gives what plants them. It takes the
   * answers that there are, and afterwards the lines are recorded as Verify has brought them up to date.
   */
  function plant(info, part, { all, lanes, build, began, record, print }) {
    const one = { stopped: false, handle: null }; planting.set(part, one)
    return async () => {
      try {
        if (one.stopped) return
        const keys = JSON.stringify(info.packs.map(packKey))
        // Verify takes the answers as they are only when nothing changed in its folder while it tried, and the progress
        // that is shown is written there. So it goes over them once more, or it would try the whole suite again.
        const kept = triedAll(info).find(entry => entry.print === print)
        if (kept && !readJson(path.join(info.folder, '.verify', 'memory.json'), {})?.whole) { await onlyNew(info, { ...kept, files: null }, one); if (one.stopped) return }
        const end = await step(info, ['faults', info.folder, ...(all || mem.get('byHand', `faults ${part}`)?.keys !== keys ? [] : ['--new']), ...(lanes ? ['--lanes', String(lanes)] : [])], one)
        if (!end.ok || one.stopped) return
        mem.set('byHand', `faults ${part}`, { keys })
        const out = path.join(info.folder, '.verify'), l = await looks.look(), got = await sum(l, part, info, out, build, began, true, true)
        last.set(part, got.rows)
        if (record) { await k.verified(part, out, got.data); ctx.tell(['verified', 'status']); await ctx.after?.() }
      } catch (error) { if (process.env.CANON_DEBUG) console.error(error) } finally { if (planting.get(part) === one) planting.delete(part) }
    }
  }
  async function halt(part) { const one = planting.get(part); if (one) { one.stopped = true; await one.handle?.stop() } }
  const haltAll = () => Promise.all([...planting.keys()].map(halt))

  // ---- turning the lines

  /** The lines of a part that nobody has turned in these words, and those that go once more, or [] where nothing could be tried anyway. */
  async function todo(l, part) {
    const info = await about(part); if (!info?.packs.length) return []
    const want = new Set([...(info.todo ?? []).map(one => id(one.page, one.line)), ...dueAgain(part)])
    return (l.part(part)?.lines ?? []).filter(line => want.has(id(line.page, line.text)))
  }
  /** Has a worker turn these lines in the job `number`, which `k.begin` has given. Gives what `works.plain` gives. */
  async function turn(number, part, options) {
    // Whoever turns lines can fail in any way, and everything else goes on as it did before there were such tests.
    try { return await turned(number, part, options) } catch (error) {
      if (process.env.CANON_DEBUG) console.error(error)
      await k.job(number, { state: 'failed', why: `The lines couldn't be turned into tests: ${short(error.message, 400)}`, ended: now() }).catch(() => {})
      return { number, state: 'failed', used: 0 }
    }
  }
  /** `saved`, with its `folder` and `record`, is one that was sent to Harbour before: it is only waited for. */
  async function turned(number, part, { worker, dollars, minutes, round, then, asker, book, builds = [], proposal, saved, folder, record }) {
    const info = await about(part), l = await looks.look()
    const not = await strangers(info, null)
    if (not.length) { await k.job(number, { state: 'failed', why: `Nobody has agreed yet to run ${needsSay(not)}.`, ended: now(), cost: null }); return { number, state: 'failed', used: 0 } }
    await halt(part)
    // Both write into the folder of the tests, so they wait their turn there.
    const [known, names] = saved ? [] : await lock(part)(async () => [await wordsOf(info), await there(info, part, { builds, proposal })])
    const places = info.packs.flatMap(folder => (readText(path.join(folder, 'pack.md')) ?? '').split(/\n\s*\n/).filter((text, i, all) => /"places"|\bplaces?\b/.test(text) || (i && /"places"/.test(all[i - 1])))).join('\n\n')
    const end = await ctx.works.plain({ kind: 'sentences', number, worker, dollars, minutes, round, then, asker, book, saved, folder, record, before: folder => { writeWhole(path.join(folder, 'words.json'), known); if (names) writeWhole(path.join(folder, 'there.json'), json(names)) }, message: more => say.sentences({ name: l.name, places, ...more }) })
    if (end.left || !end.result || end.state === 'stopped') return end
    const lines = (Array.isArray(end.result.lines) ? end.result.lines : []).filter(row => isObject(row) && Array.isArray(row.sentences ?? []) && (row.sentences ?? []).every(text => typeof text === 'string'))
    const found = isObject(end.result.places) && places ? Object.fromEntries(Object.entries(end.result.places).filter(([, way]) => Array.isArray(way) && way.every(step => typeof step === 'string'))) : {}
    await k.turned(number, { lines, places: found })
    const due = new Set(dueAgain(part))
    for (const row of readJson(looks.file('builds', String(number), 'lines.json'), [])) if (due.has(id(row.page, row.line))) mem.set('again', part, { [id(row.page, row.line)]: 'done' })
    ctx.tell(['verified'])
    return end
  }

  // ---- what others hear

  /** What a builder or a checker may hear of a "no": what was done and what was seen, and never a test or a sentence. */
  const plain = no => `${plainDid(no.did) ? `Done: ${plainDid(no.did).replace(/\.$/, '')}. ` : ''}Seen: ${flat(no.saw)}`
  const known = () => looks.known ? k.ask('verified').then(list => Array.isArray(list) ? list : []).catch(() => []) : Promise.resolve([])
  /** What a pack asks for, the pages say, and a run still says "no" to: rows for whoever mends a part. */
  async function packMends(part) {
    const own = (await known()).find(one => one.part === part)
    return (own?.noes ?? []).filter(no => no.is === 'mend' && no.from !== 'page').map(no => packRow(part, no))
  }
  const packRow = (part, no) => ({ part, page: `packs/${no.from}/pack.md`, text: no.sentence ?? packSentence(no), saw: plain(no), pack: true })
  /** Where only the test is known, its words stand for the pack's sentence, without the place and the thing. */
  const packSentence = no => `What the pack "${no.from}" asks for: ${flat(no.saw)}`

  /** What a sorter goes through of what the tests said "no" to, and hasn't looked at. `list` is [{ part, noes }]. */
  function findings(l, list) {
    const items = list.flatMap(one => one.noes.filter(no => !no.is).map(no => ({ ...no, part: one.part })))
    if (!items.length) return { items, text: null }
    const text = items.map((no, i) => `${i + 1}. ${l.call(no.part)}, ${no.from === 'page' ? `${no.page}: "${flat(no.line)}"` : `asked for by the pack "${no.from}", which the pages may never have spoken of`}\n   The test: ${flat(no.text)}${no.tests > 1 ? ` (and ${no.tests - 1} more like it)` : ''}\n   ${plain(no)}`).join('\n')
    return { items, text: `### What the tests from the pages said "no" to\n\n${text}` }
  }
  /** Takes in what the sorter said of them. Gives { mend: rows for a builder, wrong: line keys whose test is wrong }. */
  async function sorted(l, items, result) {
    const tests = [], mend = [], wrong = [], ideas = [], asked = new Map()
    for (const row of Array.isArray(result?.tests) ? result.tests : []) {
      const no = items[Number(row?.n) - 1]; if (!no || !['mend', 'ask', 'test'].includes(row.is)) continue
      // A line of the project is on the pages already, so there is nothing to ask about it.
      if (row.is === 'ask' && (no.from === 'page' || !words(row.ask) || !words(row.keep) || !words(row.gone) || !l.pages.has(row.page))) continue
      for (const text of no.all ?? [no.text]) tests.push({ part: no.part, text, is: row.is, about: no.line ? [{ page: no.page, line: no.line }] : [] })
      if (row.is === 'mend') mend.push(no.from === 'page' ? { part: no.part, page: no.page, text: no.line, saw: plain(no) } : packRow(no.part, no))
      if (row.is === 'test') { ideas.push({ text: `For the pack "${no.from === 'page' ? 'that tried it' : no.from}": a test may be wrong. ${flat(no.text)} ${plain(no)}`, page: no.page ?? row.page ?? null }); if (no.line) wrong.push(`${no.part}\n${id(no.page, no.line)}`) }
      if (row.is === 'ask') (asked.get(no.part) ?? asked.set(no.part, []).get(no.part)).push(row)
    }
    const decide = [...asked.values()].map(rows => ({ kind: 'not_true', sort: 'question', about: [...new Set(rows.map(row => row.page))].map(page => ({ page, line: null })), text: rows.map(row => flat(row.ask)).join('\n'), seen: null, answers: [{ letter: 'a', text: rows.length > 1 ? 'Yes to all of them' : 'Yes', does: 'change', changes: rows.map(row => ({ page: row.page, old: null, new: flat(row.keep) })) }, { letter: 'b', text: rows.length > 1 ? 'No, leave all of them as they are' : 'No, leave it as it is', does: 'change', changes: rows.map(row => ({ page: row.page, old: null, new: flat(row.gone) })) }], recommended: 'a', reason: 'It is what people usually expect of this kind of thing.', continues: 'Everything else goes on. No line is untrue because of it.' }))
    await stands(mend.filter(row => row.pack))
    if (tests.length) await k.sorted(null, { tests, ...(decide.length ? { decide } : {}), ...(ideas.length ? { ideas } : {}) })
    return { mend, wrong }
  }

  /** Writes them into `mend` of `k.sorted`, under the pack's page, for as long as a run says "no" to them. */
  async function stands(rows) {
    if (rows.length) await k.sorted(null, { mend: rows.map(row => ({ part: row.part, page: row.page, line: row.text, number: null, in: [row.part] })) })
  }

  /** For a check: a line that the tests tried and that isn't true by them alone has in `seen` what they saw. */
  function hears(folder, part) {
    const at = path.join(folder, 'lines.json'), rows = readJson(at); if (!Array.isArray(rows)) return
    const tried = new Map((last.get(part) ?? []).filter(one => ['not proven', 'no', "can't tell"].includes(one.answer)).map(one => [id(one.page, one.text), one]))
    let changed = false
    for (const row of rows) { const one = tried.get(id(row.page, row.line)); if (!one || row.seen) continue; row.seen = `A program tried it in ${many(one.yes + one.no + one.unknown, 'way')}: ${one.yes} as it should be${one.no ? `, ${one.no} not` : ''}${one.unknown ? `, ${one.unknown} that nobody could tell` : ''}.${one.answer === 'not proven' ? ' That says only so much, so try it yourself.' : ''}`; changed = true }
    if (changed) fs.writeFileSync(at, JSON.stringify(rows, null, 1) + '\n')
  }

  return {
    about, unagreed, tryPart, todo, turn, dueAgain, halt, haltAll, planting: () => planting.size > 0, packMends, stands, findings, sorted, hears, plain, packKey,
    has: number => going.has(number), numbers: () => [...going.keys()],
    async stop(number) { const one = going.get(number); if (!one) return false; one.stopped = true; await one.handle?.stop(); return true },
    async endAll() { await haltAll(); for (const number of [...going.keys()]) await this.stop(number) },
  }
}
