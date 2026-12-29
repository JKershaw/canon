// How a command gets at Asking and doing: from the app if it is running for this project, and otherwise from the Keeper,
// or by starting the app if there is work to be done (canon/app/command.md, "For every command").
import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Wrong } from './args.js'
import { NAME, VERSION } from './pack.js'

const here = path.dirname(fileURLToPath(import.meta.url))
export const beside = (...way) => path.join(here, '..', ...way)
export const homeOf = () => path.resolve(process.env.CANON_HOME || path.join(os.homedir(), '.canon-app'))
export const shelf = () => path.resolve(process.env.CANON_SHELF ?? beside('canon'))
export const relayAt = beside('work', 'relay.js')
export const isAddress = place => /^(https?:\/\/|git@)/.test(place)
export const readJson = (file, otherwise = null) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return otherwise } }
export const isFolder = at => fs.statSync(at, { throwIfNoEntry: false })?.isDirectory() ?? false
const sleep = ms => new Promise(done => setTimeout(done, ms))
export function version() { const one = readJson(beside('package.json')); return one?.name === NAME && one.version ? one.version : VERSION }

/** What keeps the app up to date in place of its own command, such as a store, or nothing. */
export const updates = () => (process.env.CANON_UPDATES ?? '').trim()
export const again = () => updates() ? `Install Canon again. ${updates()} looks after that.` : 'Install Canon again. `canon --version` prints the command.'

async function part(name) {
  try { return await import(beside(name, `${name}.js`)) } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error
    throw new Wrong('failed', `A part of Canon is missing: ${name}.`, again())
  }
}
const alive = pid => { try { process.kill(pid, 0); return true } catch (error) { return error.code === 'EPERM' } }
/** Every project whose app is running, as its file in `running/` says. */
export function running() {
  let names = []; try { names = fs.readdirSync(path.join(homeOf(), 'running')) } catch {}
  return names.filter(name => name.endsWith('.json')).map(name => readJson(path.join(homeOf(), 'running', name))).filter(one => one?.address && alive(one.pid))
}
export const find = async (place, branch = null) => (await part('work')).find({ place, branch, home: homeOf() })

// What only Work has. All else is the Keeper's.
// What nobody can do in a project that is only for looking, so no app has to be started to hear that.
const HANDS = ['offer', 'start', 'say', 'take', 'make', 'open']
const WORK = { ask: ['offer'], do: ['start', 'say', 'take', 'make', 'stop', 'refuse', 'open', 'close', 'share', 'visit', 'choose'] }

/** `place` is a folder or an address. `apart` keeps everything that the Keeper remembers out of this person's folder. */
export function reach({ place, branch = null, apart = false }) {
  const given = isAddress(place) ? place : path.resolve(place.replace(/^~(?=$|[\\/])/, os.homedir()))
  let there = null, looked = false, k = null, temp = null, at = given
  const self = {
    branch, home: homeOf(), get place() { return k?.place ?? at }, get running() { return there }, get looking() { return k?.looking ?? isAddress(at) },
    async keeper() {
      if (k) return k
      let home = homeOf()
      if (apart) {
        // Looking writes nothing, not even that somebody has looked. So the Keeper gets a copy of what it knows about this person.
        temp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-look-')); const from = home; home = temp
        for (const name of ['projects.json', 'places.json', 'settings.json', 'agreed.json', 'packs']) if (fs.existsSync(path.join(from, name))) fs.cpSync(path.join(from, name), path.join(home, name), { recursive: true })
        if (isFolder(path.join(from, 'repositories'))) fs.symlinkSync(path.join(from, 'repositories'), path.join(home, 'repositories'), 'junction')
      }
      const { keeper } = await part('keeper')
      k = await keeper({ place: isAddress(given) || isFolder(given) ? given : place, branch: branch ?? undefined, home, shelf: shelf() }); at = k.place
      return k
    },
    /** The app if it is running already. */
    async find() {
      if (looked) return there
      // An address can be written in several ways, and the Keeper knows which one it goes by.
      if (isAddress(given) || !isFolder(given)) await self.keeper()
      looked = true; there = await find(at, branch)
      return there
    },
    /** The app, which is started if it isn't running. Gives what it said when it began. */
    async app() {
      if (await self.find()) return there
      await self.keeper()
      there = await start(at, branch, self)
      return there
    },
    async ask(name, input = {}) { if (HANDS.includes(name)) await hands(); const s = WORK.ask.includes(name) ? await self.app() : await self.find() ?? await self.keeper(); return s.ask(name, input) },
    async do(name, input = {}) { if (HANDS.includes(name)) await hands(); const s = WORK.do.includes(name) ? await self.app() : await self.find() ?? await self.keeper(), out = await s.do(name, input); if (apart && name === 'first' && s === k && k.looking) keepFirst(temp, k.place, branch); return out },
    said: null,
    /** Forgets what was found, so that it is looked for again. */
    again() { there = null; looked = false; k = null },
    async busy() {
      if (!there) return false
      const [base, word] = there.address.split('#')
      try { return (await (await fetch(`${base}here`, { headers: { 'X-Canon': word }, signal: AbortSignal.timeout(10000) })).json()).busy === true } catch { return null }
    },
    async end() { there?.end(); await k?.end().catch(() => {}); if (temp) fs.rmSync(temp, { recursive: true, force: true }) },
  }
  const hands = async () => { await self.keeper(); if (self.looking) throw new Wrong('looking', 'This project is only for looking, so nothing can be built, tried or started in it.', 'Make a copy of your own, and work on that: canon copy --in ' + JSON.stringify(at).slice(1, -1)) }
  return self
}

/** Starts the app for one project in the background, where it goes on when this command has ended. */
async function start(place, branch, self) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-start-')), log = path.join(folder, 'said.txt'), out = fs.openSync(log, 'a', 0o600)
  const child = spawn(process.execPath, [beside('work', 'app.js'), place, ...(branch ? [branch] : [])], { detached: true, stdio: ['ignore', out, out], cwd: os.homedir(), windowsHide: true, env: { ...process.env, CANON_HOME: homeOf() } })
  fs.closeSync(out); let code = null
  child.on('exit', n => { code = n ?? 1 }).on('error', () => { code = 1 }); child.unref()
  const said = () => { try { return fs.readFileSync(log, 'utf8').trim() } catch { return '' } }
  try {
    for (let i = 0; i < 900; i++) {
      await sleep(100)
      const one = await find(place, branch).catch(() => null)
      if (one) { self.said = said().split('\n').filter(row => row && !/^(https?:\/\/|It is )/.test(row)).join('\n') || null; return one }
      if (code) break
    }
  } finally { try { fs.rmSync(folder, { recursive: true, force: true }) } catch {} }
  throw new Wrong('failed', said().split('\n').slice(0, 6).join('\n') || 'The app for this project couldn\'t be started.', 'Try it again. If it stays so, set CANON_DEBUG=1 and look at what it says.')
}

/**
 * Which page is about the whole, in a project that is only looked at, is remembered with the person. Where the Keeper
 * works on a copy of that, so that looking writes nothing, this one choice is carried back.
 */
function keepFirst(from, place, branch) {
  const same = one => one?.place === place && (one.branch ?? null) === branch
  const chosen = readJson(path.join(from, 'projects.json'), []).find(same)
  if (!chosen?.first) return
  const file = path.join(homeOf(), 'projects.json'), list = readJson(file, [])
  const next = list.some(same) ? list.map(one => same(one) ? { ...one, first: chosen.first } : one) : [...list, { place, ...(branch ? { branch } : {}), name: chosen.name, first: chosen.first }]
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
  const draft = `${file}.${process.pid}`; fs.writeFileSync(draft, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 }); fs.renameSync(draft, file)
}

// ---- the numbers that were printed here

const printedAt = place => path.join(homeOf(), 'printed', `${crypto.createHash('sha256').update(place).digest('hex').slice(0, 24)}.json`)
/** Remembers which words stood beside each number, so that a number that has changed is noticed the next time. */
export function printed(place, rows) {
  if (!rows.length) return
  const file = printedAt(place), all = readJson(file, {}); let other = false
  for (const { part, line, text } of rows) if (part != null && line != null && typeof text === 'string') { all[part] ??= {}; if (all[part][line] !== text) { all[part][line] = text; other = true } }
  if (!other) return
  try { fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 }); const draft = `${file}.${process.pid}`; fs.writeFileSync(draft, JSON.stringify(all), { mode: 0o600 }); fs.renameSync(draft, file) } catch {}
}
export const lastPrinted = (place, part, line) => readJson(printedAt(place), {})?.[part]?.[line]
