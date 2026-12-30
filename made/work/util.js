// Small things that all modules of Work use.
import crypto from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'

/** What the promise of `ask` and `do` is refused with (canon/app/service.md, "When it can't be done"). */
export class Refusal extends Error {
  constructor(code, message, next, more = {}) { super(message); Object.assign(this, { code, next: next ?? 'Look at what was asked for, and try it again.' }, more) }
}
export const bad = (message, next) => new Refusal('bad_input', message, next)
export const plainError = error => { const { code, next, stack, cause, ...more } = error ?? {}; const known = ['cost', 'trust', 'replace', 'changed', 'budget', 'looking', 'worker', 'nothing', 'not_found', 'bad_input', 'busy', 'failed'].includes(code); return { ...(known ? more : {}), code: known ? code : 'failed', message: known ? error.message : `Something went wrong: ${error?.message ?? error}`, next: known ? next : 'Try it again.' } }
export const now = () => new Date().toISOString()
export const sleep = ms => new Promise(done => { setTimeout(done, ms) })
export const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
export const words = value => typeof value === 'string' && value.trim() ? value.trim() : null
export const flat = text => String(text ?? '').replace(/\s*\n\s*/g, ' ').trim()
export const hash = data => crypto.createHash('sha256').update(data).digest('hex')
export const random = (n = 16) => crypto.randomBytes(n).toString('hex')
export const cents = n => Math.round(n * 100) / 100
export const down = n => Math.floor(n * 100 + 1e-6) / 100
export const listed = list => list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`
export const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`
export const money = n => n == null ? 'an amount that isn\'t known' : n > 0 && n < 0.01 ? 'less than a cent' : n < 1 && n > 0 ? many(Math.round(n * 100), 'cent') : Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`
export const capital = text => text ? text[0].toUpperCase() + text.slice(1) : text
export const short = (text, most = 160) => { const said = flat(text); return said.length <= most ? said : said.slice(0, most).replace(/\s+\S*$/, '') + '…' }
export const stop = text => /[.!?…]$/.test(text.trim()) ? text.trim() : text.trim() + '.'
export const inside = (folder, one) => { const way = path.relative(folder, one); return way === '' || !(way === '..' || way.startsWith('..' + path.sep) || path.isAbsolute(way)) }
export const isFile = at => { try { return fs.statSync(at).isFile() } catch { return false } }
export const isFolder = at => { try { return fs.statSync(at).isDirectory() } catch { return false } }
export const readText = at => { try { return fs.readFileSync(at, 'utf8') } catch { return null } }
export const readJson = (at, otherwise = null) => { const text = readText(at); if (text === null) return otherwise; try { return JSON.parse(text) } catch { return otherwise } }
export const rowsOf = text => String(text ?? '').split(/\r?\n/).flatMap(row => { try { const one = JSON.parse(row); return isObject(one) ? [one] : [] } catch { return [] } })
/** Writes a file so that it is there whole or not at all. */
export function writeWhole(at, data, mode = 0o600) {
  fs.mkdirSync(path.dirname(at), { recursive: true, mode: 0o700 })
  const draft = `${at}.${process.pid}.${random(4)}.tmp`
  try { const file = fs.openSync(draft, 'w', mode); try { fs.writeFileSync(file, data); fs.fsyncSync(file) } finally { fs.closeSync(file) } fs.renameSync(draft, at) } catch (error) { fs.rmSync(draft, { force: true }); throw error }
}
export const json = value => JSON.stringify(value, null, 2) + '\n'
export const LITTER = /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/
/** The paths of all files below a folder, with `/` between the names. Links aren't followed. */
export function filesIn(folder, skip = () => false, way = '') {
  let names
  try { names = fs.readdirSync(path.join(folder, way), { withFileTypes: true }) } catch { return [] }
  return names.sort((a, b) => a.name < b.name ? -1 : 1).flatMap(one => { const name = way ? `${way}/${one.name}` : one.name; return LITTER.test(name) || skip(name, one) ? [] : one.isDirectory() ? filesIn(folder, skip, name) : one.isFile() ? [name] : [] })
}
export function copyTree(from, to, skip) { for (const name of filesIn(from, skip)) { const goal = path.join(to, name); fs.mkdirSync(path.dirname(goal), { recursive: true }); fs.copyFileSync(path.join(from, name), goal) } fs.mkdirSync(to, { recursive: true }); for (const one of fs.readdirSync(from, { withFileTypes: true })) if (one.isDirectory() && !skip?.(one.name, one)) fs.mkdirSync(path.join(to, one.name), { recursive: true }) }
export const temp = name => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `canon-${name}-`)))
export const remove = at => { try { fs.rmSync(at, { recursive: true, force: true, maxRetries: 3 }) } catch {} }
/** One after the other: what is given waits until all before it is over. */
export function row() { let last = Promise.resolve(); return f => { const mine = last.then(f, f); last = mine.catch(() => {}); return mine } }

export const canListen = port => new Promise(done => { const one = net.createServer(); one.once('error', () => done(false)); one.listen(port, '127.0.0.1', () => one.close(() => done(true))) })
export const freePort = () => new Promise((done, no) => { const one = net.createServer(); one.once('error', no); one.listen(0, '127.0.0.1', () => { const { port } = one.address(); one.close(() => done(port)) }) })
const reached = (port, host) => new Promise(done => { const one = net.connect({ port, host }); one.setTimeout(1000); one.once('connect', () => { one.destroy(); done(true) }); for (const name of ['error', 'timeout']) one.once(name, () => { one.destroy(); done(false) }) })
/** Whether something answers there, whichever of the two addresses of this computer it chose. */
export const answers = async port => await reached(port, '127.0.0.1') || reached(port, '::1')
/** A port that nothing at all uses, on either address. */
export const isFree = async port => !(await answers(port)) && canListen(port)
/** The folder that says that this is a worker's place, or null (canon/app/work/workers.md, "A worker can't start workers"). */
export function workerFolder(place) {
  const up = at => { for (let one = path.resolve(at); ; one = path.dirname(one)) { if (isFile(path.join(one, '.canon-worker'))) return one; if (path.dirname(one) === one) return null } }
  return up(place) ?? (process.env.CANON_WORKER === '1' ? up(process.cwd()) ?? path.resolve(place) : up(process.cwd()))
}
