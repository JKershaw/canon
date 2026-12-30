// What was built: started and ended, tried by its own tests and by small programs, and shown at an address of its own.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { run, endAll } from './proc.js'
import { Refusal, answers, copyTree, filesIn, freePort, hash, inside, isFile, isFolder, isFree, listed, now, random, readText, remove, short, sleep, temp } from './util.js'

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', ico: 'image/x-icon', woff2: 'font/woff2', woff: 'font/woff', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8', wasm: 'application/wasm', mp3: 'audio/mpeg', mp4: 'video/mp4', webmanifest: 'application/manifest+json', pdf: 'application/pdf' }
export const typeOf = name => TYPES[path.extname(name).slice(1).toLowerCase()] ?? 'application/octet-stream'
/** The first lines of a builder's notes: how to start it, and what comes before that. */
export function startOf(notes) {
  const get = name => { const row = String(notes ?? '').split(/\r?\n/).slice(0, 30).find(row => new RegExp(`^\\W*${name}:`, 'i').test(row)); return row ? row.replace(new RegExp(`^\\W*${name}:\\W*?[ \\t]*`, 'i'), '').replace(/\*\*\s*$/, '').trim().replace(/^`([^`]+)`.*$/, '$1') || null : null }
  const row = get('Start'), prepare = get('Prepare'), start = row && forPeople(row) ? null : row
  return { start, page: start && /^[^\s]+\.html?$/i.test(start) ? start : null, prepare: prepare && forPeople(prepare) ? null : prepare, ...(row && !start ? { words: row } : {}) }
}
const WORD = /(\s+)|(&&|\|\||[;&|\n])|((?:\\.|'[^']*'|"(?:\\.|[^"\\])*"|\$\((?:[^()]|\([^()]*\))*\)|\$\{[^}]*\}|`[^`]*`|[^\s;&|'"\\`$]|\$(?![({]))+|[\s\S])/g
/**
 * The app chooses the port and the folder for the data. A command that sets `PORT` or `DATA_DIR` itself, in front of
 * the command, loses these words wherever the app names them (canon/app/work/verifying.md).
 */
export function withoutPlaces(command) {
  const segments = [{ words: [], then: '' }]
  for (const [all, , operator] of String(command).matchAll(WORD)) if (operator) { segments.at(-1).then = operator; segments.push({ words: [], then: '' }) } else segments.at(-1).words.push(all)
  const kept = []
  for (const segment of segments) {
    let front = true, lost = false; const words = []
    for (const word of segment.words) {
      if (front && /^(PORT|DATA_DIR)=/.test(word)) { lost = true; continue }
      if (front && !/^\s+$/.test(word)) front = /^\w+=/.test(word) || word === 'env' || word === 'export'
      words.push(word)
    }
    const text = words.join('')
    // What was only there to set them goes as a whole, with what joined it to the rest.
    if (lost && /^\s*(export|env)?\s*$/.test(text)) { if (!segment.then && kept.length) kept.at(-1).then = ''; continue }
    kept.push({ text: lost ? text.replace(/^\s+/, segment === segments[0] ? '' : ' ').replace(/ {2,}(?=\S)/, ' ') : text, then: segment.then })
  }
  return kept.map(one => one.text + one.then).join('').trim()
}
/** Words that tell a person what to do are no command, and are never run. */
export function forPeople(text) {
  const row = String(text).trim(), [first = ''] = row.replace(/^(\w+=\S*\s+)+/, '').split(/\s+/)
  const verb = /^(open|visit|double-?click|click|view|load|go|browse|launch|start|run|see|use|press|drag|type|just|simply|please|first|then)$/i
  return /\b(in|with|using)\s+(a|an|your|the|any)\s+(\w+\s+)?browser\b/i.test(row) || (verb.test(first) && (/^[A-Z]/.test(first) || /\s(it|the|a|an|your|this|that)\b/i.test(row)))
}
/** Serves a folder of plain files, and nothing else. */
export function plainServer(folder, first = 'index.html') {
  const real = fs.realpathSync(folder)
  return http.createServer((request, response) => {
    let name; try { name = decodeURIComponent(new URL(request.url, 'http://x').pathname) } catch { name = '/' }
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.host ?? '')) { response.writeHead(403).end(); return }
    let at = path.join(real, name === '/' ? first : name); if (isFolder(at)) at = path.join(at, 'index.html')
    if (!isFile(at) || !inside(real, fs.realpathSync(at))) { response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('There is nothing here.'); return }
    response.writeHead(200, { 'Content-Type': typeOf(at), 'Cache-Control': 'no-cache' }); if (request.method === 'HEAD') response.end(); else fs.createReadStream(at).pipe(response)
  })
}
const listen = (server, port) => new Promise((done, no) => { server.once('error', no); server.listen(port, '127.0.0.1', done) })

export function mades(ctx) {
  const { k, place, mem, looks } = ctx, open = new Map(), key = (part, number) => `${part ?? ''}#${number ?? ''}`

  /** Asks before a command runs here for the first time. */
  async function trust(command, agreed, what) {
    if (await k.agreed(command)) return
    if (!agreed?.includes('trust')) throw new Refusal('trust', `${what} runs this command on this computer: ${command}`, 'Read it. If it may run, ask again and agree to `trust`.', { command })
    await k.agree(command)
  }

  /** Looks whether what was made starts: gives null if it does, or what happened. */
  async function starts(folder, sub) {
    const at = path.join(folder, sub), notes = readText(path.join(at, 'NOTES.md')), { start, page, prepare, words } = startOf(notes)
    if (words) return `The \`Start:\` line of made/NOTES.md is words for a person, and no command: "${short(words, 200)}". For a web page that needs no server, write \`Start: index.html\`.`
    if (!start) return notes === null ? 'There is no made/NOTES.md, so nobody knows how to start it.' : 'made/NOTES.md has no line `Start: COMMAND`.'
    if (page) return isFile(path.join(at, page)) ? null : `There is no ${page} in made/.`
    const data = temp('data'), port = await freePort(), env = { PORT: String(port), DATA_DIR: data, CANON_WORKER: '1' }
    try {
      if (prepare) { const end = await run(withoutPlaces(prepare), { cwd: at, env, ms: 300000 }).done; if (end.code !== 0 || end.why) return `\`${prepare}\` ${end.why === 'time' ? 'wasn\'t finished after five minutes' : `ended with ${end.code}: ${short(end.err || end.out, 600)}`}` }
      const one = run(withoutPlaces(start), { cwd: at, env }); let over = null; one.done.then(end => { over = end })
      for (let i = 0; i < 80 && !over; i++) { await sleep(100); if (i % 5 === 4 && await answers(port)) break }
      // Something that goes on running has started, and so has a command that did its work and ended well.
      if (over) return over.code === 0 ? null : `\`${start}\` ended with ${over.code ?? over.signal}: ${short(over.err || over.out || 'it printed nothing', 800)}`
      await one.stop(); return null
    } finally { remove(data) }
  }
  /** The project's own tests, with these builds in their place: { passed, not_ok } or null if there are none. */
  async function tests(builds, { proposal } = {}) {
    const command = looks.config().tests
    if (typeof command !== 'string' || !command.trim() || !await k.agreed(command)) return null
    const folder = await k.whole(builds, proposal != null ? { proposal } : undefined), data = temp('data')
    try { const end = await run(command, { cwd: place, env: { MADE: folder, DATA_DIR: data }, ms: 30 * 60000 }).done; return { passed: end.code === 0 && !end.why, not_ok: `${end.out}\n${end.err}`.split(/\r?\n/).filter(row => /^\s*not ok/.test(row)).map(row => row.trim()).slice(0, 200), ...(end.why === 'time' ? { why: 'The tests weren\'t finished after half an hour.' } : {}) } } finally { remove(folder); remove(data) }
  }
  /** Runs a small program: { answer, saw }. */
  async function program(file, folder) {
    const at = temp('again'), data = temp('data')
    try {
      const own = path.join(at, path.basename(file)); fs.copyFileSync(file, own)
      const end = await run([process.execPath, own], { cwd: at, env: { MADE: folder, DATA_DIR: data }, ms: 120000 }).done, last = `${end.out}`.trim().split(/\r?\n/).at(-1)?.trim()
      return end.why === 'time' ? { answer: null, saw: 'It wasn\'t finished after two minutes.' } : end.code === 0 ? { answer: true, saw: last || 'A small program tried it, and it is so.' } : end.code === 1 ? { answer: false, saw: last || 'A small program says that it isn\'t so.' } : { answer: null, saw: `The small program ended with ${end.code ?? end.signal}.` }
    } finally { remove(at); remove(data) }
  }
  const programKey = file => `again ${hash(fs.readFileSync(file))}`

  /** The port of a part, always the same one. */
  async function portOf(name) {
    const { parts = {}, app } = await k.places({}) ?? {}
    if (parts?.[name]) return parts[name]
    let port; do port = 20000 + Math.floor(Math.random() * 29000); while (port === app || Object.values(parts ?? {}).includes(port) || !await isFree(port))
    await k.places({ parts: { [name]: port } })
    return port
  }
  const noteOpen = (id, one) => mem.set('opened', id, one)
  async function close(id) { const one = open.get(id); if (!one) return false; open.delete(id); noteOpen(id, null); one.server?.closeAllConnections?.(); await new Promise(done => one.server ? one.server.close(done) : done()); await one.run?.stop(); for (const folder of one.temps ?? []) remove(folder); ctx.tell(['status', 'jobs']); return true }

  /** Starts something that lies in `at`, on this port, with this folder for what it saves. */
  async function begin({ id, at, notes, start, port, data, temps = [], own = true }) {
    const about = start ? { start, page: null, prepare: null } : startOf(notes)
    if (!about.start) throw new Refusal('failed', 'Nobody wrote down how to start this.', 'Look at its notes, or have it built again.')
    if (about.page) {
      const server = plainServer(at, about.page)
      try { await listen(server, port) } catch { throw taken(port) }
      open.set(id, { server, port, temps }); noteOpen(id, { port, began: now() })
      return { port, address: `http://localhost:${port}/`, printed: '' }
    }
    const env = { PORT: String(port), DATA_DIR: data }
    if (about.prepare && own && !isFile(path.join(at, 'node_modules', '.canon-ready'))) {
      const end = await run(withoutPlaces(about.prepare), { cwd: at, env, ms: 600000 }).done
      if (end.code !== 0) throw new Refusal('failed', `\`${about.prepare}\` has to run before the first start, and ended with ${end.code}: ${short(end.err || end.out, 500)}`, 'Look whether this computer is online, and try it again.')
      if (isFolder(path.join(at, 'node_modules'))) fs.writeFileSync(path.join(at, 'node_modules', '.canon-ready'), '')
    }
    const one = run(withoutPlaces(about.start), { cwd: at, env, noted: pids => noteOpen(id, { port, pids, began: now() }) }); let over = null
    one.done.then(end => { over = end; if (open.get(id)?.run === one) { open.delete(id); noteOpen(id, null); for (const folder of temps) remove(folder); ctx.tell(['status']) } })
    open.set(id, { run: one, port, temps })
    for (let i = 0; i < 100 && !over; i++) { await sleep(100); if (await answers(port)) return { port, address: `http://localhost:${port}/`, printed: one.out().slice(-20000) } }
    const printed = `${one.out()}${over && over.code !== 0 ? one.err() : ''}`.slice(-20000)
    return { port: null, address: null, printed }
  }
  const taken = port => new Refusal('busy', `Something else on this computer is using ${port}, the port of this part. It always has the same one, because the browser keeps what a page has saved under its address.`, `End the other program, and open it again. \`lsof -i :${port}\` shows which one it is.`)

  async function opens({ part: given, number, agreed = [] } = {}) {
    const l = await looks.look()
    if (l.looking) throw new Refusal('looking', 'This project is only for looking, so nothing of it is started.', 'Make a copy of your own.')
    if (given != null && !l.part(given)) throw new Refusal('not_found', `There is no part called ${given}.`, `These are there: ${listed(l.free.map(part => part.name))}.`)
    const whole = given === '*' || (given == null && l.cut), name = whole ? '*' : given ?? l.free[0]?.name, job = number == null ? l.inUse(name) : l.jobs.find(job => job.number === Number(number) && job.kind === 'build')
    if (number != null && !job) throw new Refusal('not_found', `There is no build ${number}.`, 'Look at the list of what was built.')
    const earlier = number != null && !job.in_use, start = whole ? l.config.start ?? null : null
    if (whole && !start) { if (l.free.length !== 1) throw new Refusal('not_found', 'Nobody has said how to start the whole.', `Write \`start\` into canon/canon.json, or open one of its parts: ${listed(l.free.map(part => part.name))}.`) }
    const part = whole ? null : name, home = path.join(place, l.at(part)), notesNow = earlier ? (await k.ask('job', { number: job.number })).notes : readText(path.join(home, 'NOTES.md')) ?? (job ? (await k.ask('job', { number: job.number })).notes : null)
    if (!earlier && !isFolder(home)) throw new Refusal('not_found', `${l.call(name)} isn't built yet.`, 'Have it built first.')
    if (start && forPeople(start)) throw new Refusal('failed', `\`start\` in canon/canon.json is words for a person, and no command: "${short(start, 200)}"`, 'Write a command there.')
    const about = start ? { start, page: /^[^\s]+\.html?$/i.test(start) ? start : null } : startOf(notesNow), id = key(name, earlier ? job.number : null)
    if (about.start && !about.page) { await trust(about.start, agreed, start ? 'Starting this, which came with the project,' : 'Opening it'); if (about.prepare) await trust(about.prepare, agreed, 'Before the first start, this part') }
    const opened = async () => { if (job && !job.opened) await k.job(job.number, { opened: now() }) }
    const there = open.get(id)
    if (there && !there.run?.over()) { await opened(); return { port: there.port, address: `http://localhost:${there.port}/`, printed: there.run?.out().slice(-20000) ?? '' } }
    let result
    if (earlier) {
      const folder = await k.whole([job.number]), data = temp('data'), from = dataAt(l, name); if (isFolder(from)) copyTree(from, data)
      result = await begin({ id, at: path.join(folder, l.sub(name)), notes: notesNow, port: await freePort(), data, temps: [folder, data] })
    } else {
      const port = await portOf(name)
      if (!about.start) throw new Refusal('failed', 'Nobody wrote down how to start this.', 'Look at its notes, or have it built again.')
      if (!await isFree(port)) throw taken(port)
      result = await begin({ id, at: home, notes: notesNow, start, port, data: about.page ? null : await dataOf(l, name) })
    }
    await opened(); ctx.tell(['status', 'jobs'])
    return result
  }
  const dataAt = (l, name) => path.join(place, l.config.data ?? 'data', name === '*' || !l.cut ? '' : name.replace(/[\\/]/g, '-'))
  async function dataOf(l, name) { if (k.data) return k.data(name); const at = dataAt(l, name); fs.mkdirSync(at, { recursive: true }); return at }

  /** Opens what was built for a proposal at an address of its own, with a copy of what was saved. */
  async function trial(number, builds, part, agreed) {
    const l = await looks.look(), id = `trial ${number}`
    await close(id)
    const folder = await k.whole(builds, { proposal: number }), start = l.cut && l.config.start ? l.config.start : null, sub = start ? '' : l.sub(part), at = path.join(folder, sub), notes = readText(path.join(at, 'NOTES.md')), about = start ? { start, page: null } : startOf(notes)
    if (about.start && !about.page) await trust(about.start, agreed, 'Trying it first')
    const data = temp('data'), from = dataAt(l, start ? '*' : part); if (isFolder(from)) copyTree(from, data)
    return begin({ id, at, notes, start, port: await freePort(), data, temps: [folder, data] })
  }
  /** Files where the part lies that the app didn't put there, or that have changed since. */
  function foreign(l, name) {
    const home = path.join(place, l.at(name)), job = l.inUse(name), kept = job && looks.file('builds', String(job.number), 'made')
    if (!isFolder(home) || (job && !isFolder(kept))) return []
    const others = l.cut ? l.free.filter(one => one.name !== name).map(one => path.posix.relative(l.sub(name), l.sub(one.name))).filter(way => way && !way.startsWith('..')) : []
    return filesIn(home, (file, one) => others.includes(file) || file === '.git' || (one.isDirectory() && /(^|\/)node_modules$/.test(file)))
      .filter(file => { if (!job) return true; const was = path.join(kept, file); return !isFile(was) || !fs.readFileSync(was).equals(fs.readFileSync(path.join(home, file))) }).map(file => path.posix.join(l.at(name).split(path.sep).join('/'), file))
  }
  return {
    starts, tests, program, programKey, opens, trial, foreign, trust, open, count: () => open.size,
    async close({ part, number } = {}) {
      const l = await looks.look(), name = part ?? (l.cut ? '*' : l.free[0]?.name), all = [...open.keys()].filter(id => part == null && number == null ? true : id === key(name, number ?? null) || (number != null && id === key(name, null) && l.inUse(name)?.number === Number(number)))
      if (!all.length) throw new Refusal('not_found', part == null ? 'Nothing is open.' : `${l.call(name)} isn't open.`, 'Look what is with `canon status`.')
      for (const id of all) await close(id)
      return { closed: all.length }
    },
    closeTrial: number => close(`trial ${number}`),
    async end() { for (const id of [...open.keys()]) await close(id) },
    /** What an app that was ended by force has left behind here is ended now. */
    async sweep() { for (const [id, one] of Object.entries(mem.all.opened)) { if (one.pids) await endAll(one.pids); noteOpen(id, null) } },
  }
}
