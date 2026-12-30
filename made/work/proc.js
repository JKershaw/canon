// Programs that Work starts: each in a group of its own, with a limit on its time, and with everything that it has
// started ended with it. Only processes that were seen to come from it are ever ended, by their number and the moment
// at which they began, because a number is used again.
import { spawn, execFile } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import { sleep } from './util.js'

const windows = process.platform === 'win32'
/** All processes: number -> { ppid, pgid, began }. Empty where there is no `ps`. */
const table = () => new Promise(done => {
  if (windows) return done(new Map())
  execFile('ps', ['-axo', 'pid=,ppid=,pgid=,lstart='], { maxBuffer: 1 << 26, env: { ...process.env, LC_ALL: 'C' } }, (error, out) => {
    const all = new Map()
    for (const row of String(out ?? '').split('\n')) { const hit = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(row); if (hit) all.set(Number(hit[1]), { ppid: Number(hit[2]), pgid: Number(hit[3]), began: hit[4] }) }
    done(all)
  })
})
const signal = (pid, name) => { try { process.kill(pid, name); return true } catch { return false } }

/** Ends these: asked first, and forced after five seconds. `list` is [{ pid, began }]. */
export async function endAll(list, { wait = 5000 } = {}) {
  const alive = async () => { const all = await table(); return list.filter(one => one.pid !== process.pid && all.get(one.pid)?.began === one.began) }
  let left = await alive()
  if (!left.length) return 0
  const count = left.length
  for (const one of left) signal(one.pid, 'SIGTERM')
  for (const end = Date.now() + wait; Date.now() < end;) { await sleep(100); left = await alive(); if (!left.length) return count }
  for (const one of left) signal(one.pid, 'SIGKILL')
  return count
}

/**
 * Those that carry this mark in their environment. Every process that a command starts inherits it, also one that has
 * left the group and lost its parent, so it is certainly one of ours. Gives [{ pid, began }].
 */
async function marked(mark) {
  if (windows) return []
  const all = await table()
  const has = await new Promise(done => {
    if (process.platform === 'linux') return done([...all.keys()].filter(pid => { try { return fs.readFileSync(`/proc/${pid}/environ`, 'utf8').split('\0').includes(`${mark}=1`) } catch { return false } }))
    execFile('ps', ['-axEww', '-o', 'pid=,command='], { maxBuffer: 1 << 26 }, (error, out) => done(String(out ?? '').split('\n').filter(row => row.includes(` ${mark}=1`)).map(row => Number(/^\s*(\d+)/.exec(row)?.[1]))))
  })
  return has.filter(pid => pid !== process.pid && all.has(pid)).map(pid => ({ pid, began: all.get(pid).began }))
}

/**
 * Starts a command: a text runs in a shell, a list as it is. Gives { pid, seen(), done, stop(), out() }.
 * `done` gives { code, signal, out, err, why } once it and everything that it started is over, with `why` as `time`,
 * `stop`, `enough` or null. `enough(out)` says that what was printed is all, for programs that never end.
 */
export function run(command, { cwd, env = {}, input = null, ms = null, enough = null, heard = () => {}, noted = () => {}, keep = 1 << 24 } = {}) {
  const [file, args] = Array.isArray(command) ? [command[0], command.slice(1)] : windows ? [command, []] : ['/bin/sh', ['-c', command]]
  const mark = `CANON_RUN_${crypto.randomBytes(8).toString('hex')}`
  const child = spawn(file, args, { cwd, env: { ...process.env, ...env, [mark]: '1' }, stdio: ['pipe', 'pipe', 'pipe'], detached: !windows, shell: windows && !Array.isArray(command) })
  const known = new Map(); let out = '', err = '', why = null, over = false, waits = null, looking = null, ended = null, failed = null
  const look = () => looking ??= (async () => {
    const all = await table(), before = known.size
    if (child.pid && all.has(child.pid) && !known.has(child.pid) && ended === null) known.set(child.pid, all.get(child.pid).began)
    for (let more = true; more;) { more = false; for (const [pid, one] of all) if (!known.has(pid) && pid !== process.pid && (one.pgid === child.pid || (known.has(one.ppid) && all.get(one.ppid)?.began === known.get(one.ppid)))) { known.set(pid, one.began); more = true } }
    if (known.size !== before) noted(self.seen())
  })().finally(() => { looking = null })
  const self = {
    pid: child.pid ?? null, seen: () => [...known].map(([pid, began]) => ({ pid, began })), out: () => out, err: () => err, over: () => over,
    async stop(reason = 'stop') { why ??= reason; await look(); await endAll([...self.seen(), ...await marked(mark)]); if (windows) child.kill(); return self.done },
  }
  if (child.pid) look()
  const watch = setInterval(look, 700); watch.unref()
  const timer = ms === null ? null : setTimeout(() => self.stop('time'), Math.min(ms, 2 ** 31 - 1))
  const listen = () => { heard(); if (!enough) return; clearTimeout(waits); waits = enough(out) ? setTimeout(() => self.stop('enough'), 10000) : null }
  child.stdout.setEncoding('utf8').on('data', data => { out = (out + data).slice(-keep); listen() }); child.stderr.setEncoding('utf8').on('data', data => { err = (err + data).slice(-65536); heard() })
  child.stdin.on('error', () => {}); child.stdin.end(input ?? '')
  child.on('error', error => { failed = error })
  self.done = new Promise(done => {
    const finish = async (code, name) => {
      if (ended !== null) return
      ended = [code, name]; clearTimeout(timer); clearTimeout(waits); clearInterval(watch)
      // Whatever it started goes with it, also when it has ended well.
      while (looking) await looking
      await look(); await endAll([...self.seen(), ...await marked(mark)])
      // What was printed last may still be on its way.
      await Promise.race([Promise.all([child.stdout, child.stderr].map(one => one.closed || one.destroyed ? null : new Promise(ok => one.once('close', ok)))), sleep(500)])
      over = true; done({ code, signal: name, out, err, why, failed })
    }
    child.once('exit', finish); child.once('error', () => { if (!child.pid) finish(127, null) })
  })
  return self
}
