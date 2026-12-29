// Files that appear complete or not at all, one writer at a time, and nothing left behind that keeps the next one out.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { Refusal, hash, random, byBytes, LITTER, inside } from './util.js'

export const read = file => { try { return fs.readFileSync(file) } catch (error) { if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) return null; throw error } }
export const readText = (file, otherwise = null) => read(file)?.toString('utf8') ?? otherwise
export const stat = file => { try { return fs.statSync(file) } catch { return null } }
export const isFolder = file => stat(file)?.isDirectory() ?? false
export const isFile = file => stat(file)?.isFile() ?? false
/** What is in a JSON file. Damaged data is reported and left alone, and never treated as empty. */
export function parseJson(data, otherwise, name) {
  if (data === null || data === undefined) return otherwise
  try { return JSON.parse(data.toString('utf8').replace(/^﻿/, '')) } catch (error) {
    throw new Refusal('failed', `${name} can't be read, because it isn't JSON any more: ${error.message}`, 'Mend that file, or take back an earlier one of it. Until then nothing writes into it.', { file: name })
  }
}
export const readJson = (file, otherwise) => parseJson(read(file), otherwise, file)

function sync(at) { try { const fd = fs.openSync(at, 'r'); try { fs.fsyncSync(fd) } finally { fs.closeSync(fd) } } catch {} }
/** Writes a file beside its place and flushes it, so that the rename that follows is all that is left to do. */
export function prepare(tmp, data, mode = 0o644) {
  fs.mkdirSync(path.dirname(tmp), { recursive: true })
  const fd = fs.openSync(tmp, 'w', mode)
  try { fs.writeFileSync(fd, data); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
}
/** A single file, complete or not at all. */
export function writeWhole(file, data, mode = 0o644, folderMode) {
  fs.mkdirSync(path.dirname(file), { recursive: true, ...(folderMode ? { mode: folderMode } : {}) })
  // A link stays a link, and what it leads to is changed.
  try { if (fs.lstatSync(file).isSymbolicLink()) file = fs.realpathSync(file) } catch {}
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${random(4)}.tmp`)
  try { prepare(tmp, data, stat(file)?.mode ?? mode); fs.renameSync(tmp, file) } catch (error) { try { fs.rmSync(tmp, { force: true }) } catch {} throw error }
  sync(path.dirname(file))
}

const sleep = ms => new Promise(done => setTimeout(done, ms))
const lives = pid => { try { process.kill(pid, 0); return true } catch (error) { return error.code === 'EPERM' } }
const booted = () => Date.now() - os.uptime() * 1000
const held = new Map()

/** Whether the one who wrote this lock is gone: ended, or from before the computer was started, or silent for too long. */
function abandoned(file) {
  let data, info
  try { info = fs.lstatSync(file) } catch { return false }
  // Far in the future is as silent as far in the past.
  const age = Math.abs(Date.now() - info.mtimeMs)
  // A lock is a file. A folder or a link in its place, as a crash or a copy may leave one, is held by nobody.
  if (!info.isFile()) return age > 2000 ? `not a lock ${info.ino} ${info.mtimeMs}` : false
  try { data = fs.readFileSync(file, 'utf8') } catch { return false }
  let owner = null
  try { owner = JSON.parse(data) } catch {}
  if (!owner?.pid) return age > 2000 ? data : false
  if (owner.host === os.hostname() && !lives(owner.pid)) return data
  if (info.mtimeMs < booted() - 5000) return data
  return age > 60000 ? data : false
}

/** Runs `f` while nobody else writes there. Those of one process wait in a row, those of others look again. */
export async function locked(file, f, { wait = 90000 } = {}) {
  const before = held.get(file) ?? Promise.resolve()
  let done
  const mine = new Promise(go => { done = go })
  held.set(file, before.then(() => mine))
  await before
  let beat = null, own = null
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    own = JSON.stringify({ pid: process.pid, host: os.hostname(), id: random() })
    const until = Date.now() + wait
    for (let pause = 5; ; pause = Math.min(100, pause * 1.5)) {
      const draft = `${file}.${process.pid}.${random(4)}`
      try {
        // Linked and not created, so that nobody ever sees a lock with nothing in it.
        fs.writeFileSync(draft, own)
        try { fs.linkSync(draft, file) } catch (error) { if (error.code === 'EEXIST') throw error; if (['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EXDEV'].includes(error.code)) fs.writeFileSync(file, own, { flag: 'wx' }); else throw error }
        break
      } catch (error) {
        if (error.code !== 'EEXIST') throw error
      } finally { try { fs.rmSync(draft, { force: true }) } catch {} }
      const old = abandoned(file)
      if (old !== false) {
        // Only one may take an abandoned lock away, and only if it is still that one.
        const breaking = `${file}.break`
        try {
          fs.mkdirSync(breaking)
          try { if (abandoned(file) === old) fs.rmSync(file, { recursive: true, force: true }) } finally { fs.rmSync(breaking, { recursive: true, force: true }) }
          continue
        } catch (error) { if (error.code !== 'EEXIST') throw error; const at = stat(breaking); if (at && Date.now() - at.mtimeMs > 5000) fs.rmSync(breaking, { recursive: true, force: true }) }
      }
      if (Date.now() > until) throw new Refusal('busy', 'Something else is writing here for a long time already.', 'Wait a moment, and try it again.')
      await sleep(pause)
    }
    beat = setInterval(() => { try { const at = new Date(); fs.utimesSync(file, at, at) } catch {} }, 5000)
    beat.unref?.()
    return await f()
  } finally {
    clearInterval(beat)
    try { if (own && fs.readFileSync(file, 'utf8') === own) fs.rmSync(file, { force: true }) } catch {}
    done()
  }
}

/**
 * Several changes that belong together. They are prepared beside their places, then written down as one list, and then
 * done. If that is cut off, whoever comes next does the rest of the list, so that all of them are there or none.
 */
export class Changes {
  constructor(root) { this.root = root; this.steps = []; this.id = random(); this.folder = path.join(root, 'tmp', this.id); this.n = 0 }
  spare() { return path.join(this.folder, String(++this.n)) }
  write(file, data, mode) {
    try { if (fs.lstatSync(file).isSymbolicLink()) file = fs.realpathSync(file) } catch {}
    this.steps = this.steps.filter(one => !(one.how === 'write' && one.to === file))
    const from = this.spare()
    prepare(from, data, mode ?? stat(file)?.mode ?? 0o644)
    this.steps.push({ how: 'write', from, to: file })
  }
  json(file, value) { this.write(file, JSON.stringify(value, null, 2) + '\n') }
  /** Puts a prepared folder in the place of another one. */
  swap(from, to) { this.steps.push({ how: 'swap', from, to, aside: this.spare() }) }
  remove(file) { this.steps.push({ how: 'remove', to: file, aside: this.spare() }) }
  move(from, to) { this.steps.push({ how: 'move', from, to }) }
  commit() {
    if (!this.steps.length) return this.drop()
    const list = path.join(this.root, 'tmp', 'unfinished.json')
    if (this.steps.length > 1 || this.steps[0].how !== 'write') {
      const way = file => path.relative(this.root, file)
      writeWhole(list, JSON.stringify({ steps: this.steps.map(one => ({ ...one, ...(one.from ? { from: way(one.from) } : {}), to: way(one.to), ...(one.aside ? { aside: way(one.aside) } : {}) })), folder: this.id }))
    }
    apply(this.steps, this.root)
    try { fs.rmSync(list, { force: true }) } catch {}
    this.drop()
  }
  drop() { try { fs.rmSync(this.folder, { recursive: true, force: true }) } catch {} }
}
const there = file => { try { fs.lstatSync(file); return true } catch { return false } }
const place = (from, to) => { try { fs.renameSync(from, to) } catch (error) {
  if (error.code !== 'EXDEV') throw error
  // On another disk it is copied beside its place first.
  const near = `${to}.${random(4)}.tmp`
  fs.cpSync(from, near, { recursive: true, verbatimSymlinks: true }); fs.renameSync(near, to); fs.rmSync(from, { recursive: true, force: true })
} }
function apply(steps, root) {
  const folders = new Set(), left = new Set()
  for (const { how, from, to, aside } of steps) {
    if (how === 'remove') { if (there(to)) { fs.mkdirSync(path.dirname(aside), { recursive: true }); if (there(aside)) fs.rmSync(aside, { recursive: true, force: true }); place(to, aside) } }
    else if (there(from)) {
      fs.mkdirSync(path.dirname(to), { recursive: true })
      if (how === 'swap' && there(to)) { fs.mkdirSync(path.dirname(aside), { recursive: true }); if (there(aside)) fs.rmSync(aside, { recursive: true, force: true }); place(to, aside) }
      place(from, to)
    }
    folders.add(path.dirname(to))
    if (how === 'move') left.add(path.dirname(from)); else if (how === 'remove') left.add(path.dirname(to))
  }
  for (const folder of folders) sync(folder)
  // A folder that nothing is in any more goes too, but not the one for all the pages.
  for (let folder of left) if (root && inside(path.dirname(root), folder)) while (path.dirname(folder) !== path.dirname(root) && folder !== path.dirname(root)) { try { fs.rmdirSync(folder) } catch { break } folder = path.dirname(folder) }
}
export const unfinished = root => there(path.join(root, 'tmp', 'unfinished.json'))
/** Does the rest of what was cut off in the middle. Only with the lock. */
export function finish(root) {
  const list = path.join(root, 'tmp', 'unfinished.json')
  if (there(list)) {
    const { steps, folder } = readJson(list, { steps: [] })
    const at = way => path.resolve(root, way)
    apply(steps.map(one => ({ ...one, ...(one.from ? { from: at(one.from) } : {}), to: at(one.to), ...(one.aside ? { aside: at(one.aside) } : {}) })), root)
    fs.rmSync(list, { force: true })
    if (folder) fs.rmSync(path.join(root, 'tmp', folder), { recursive: true, force: true })
  }
  // What an earlier writer had only prepared. Nobody else is writing now.
  try { for (const name of fs.readdirSync(path.join(root, 'tmp'))) fs.rmSync(path.join(root, 'tmp', name), { recursive: true, force: true }) } catch (error) { if (error.code !== 'ENOENT') throw error }
}

/** Every file below a folder, as its path with `/`: links and what is in `skip` are left out. */
export function filesIn(folder, skip = () => false, { links = false } = {}) {
  const out = []
  const walk = sub => {
    let names
    try { names = fs.readdirSync(path.join(folder, sub), { withFileTypes: true }) } catch (error) { if (['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(error.code)) return; throw error }
    for (const one of names) {
      const name = sub ? `${sub}/${one.name}` : one.name
      if (skip(name, one)) continue
      if (one.isDirectory()) walk(name); else if (one.isFile() || (links && one.isSymbolicLink())) out.push(name)
    }
  }
  walk('')
  return out.sort(byBytes)
}

/** What a .gitignore says, for the files below its folder: a function of a path, true if it is left out. */
export function ignores(folder, outer = []) {
  const rules = [...outer]
  const add = (base, text) => {
    for (let row of text.split(/\r?\n/)) {
      row = row.replace(/(?<!\\)\s+$/, '')
      if (!row || row.startsWith('#')) continue
      const not = row.startsWith('!')
      if (not) row = row.slice(1)
      const only = row.endsWith('/')
      if (only) row = row.slice(0, -1)
      const fixed = row.includes('/')
      row = row.replace(/^\//, '').replace(/^\\([#!])/, '$1')
      let source = ''
      for (let i = 0; i < row.length; i++) {
        const c = row[i]
        if (c === '*') { if (row[i + 1] === '*') { if (row[i + 2] === '/') { source += '(?:.*/)?'; i += 2 } else { source += '.*'; i++ } } else source += '[^/]*' }
        else if (c === '?') source += '[^/]'
        else if (c === '[') { const end = row.indexOf(']', i + 2); if (end < 0) source += '\\['; else { source += '[' + row.slice(i + 1, end).replace(/^!/, '^').replace(/\\/g, '\\\\') + ']'; i = end } }
        else if (c === '\\' && i + 1 < row.length) source += row[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        else source += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      }
      try { rules.push({ base, not, only, test: new RegExp(`^${fixed ? '' : '(?:.*/)?'}${source}$`) }) } catch {}
    }
  }
  const own = (sub) => { const text = readText(path.join(folder, sub, '.gitignore')); if (text) add(sub, text) }
  const seen = new Set()
  const one = (name, isDir) => {
    let out = false
    for (const rule of rules) {
      if (rule.only && !isDir) continue
      if (rule.base && !name.startsWith(rule.base + '/')) continue
      if (rule.test.test(rule.base ? name.slice(rule.base.length + 1) : name)) out = !rule.not
    }
    return out
  }
  return name => {
    const steps = name.split('/')
    for (let n = 0; n < steps.length; n++) {
      const sub = steps.slice(0, n).join('/')
      if (!seen.has(sub)) { seen.add(sub); own(sub) }
      if (one(steps.slice(0, n + 1).join('/'), n < steps.length - 1)) return true
    }
    return false
  }
}

/** The files of something that was built, each with its hash: without the notes, without litter and without what .gitignore leaves out. */
// What a builder leaves beside what it made: the notes, and what is read into the project and taken away.
const ASIDE = ['NOTES.md', 'decided.jsonl', 'ideas.jsonl', '.canon-worker']
export function madeFiles(folder, skip = () => false, all = false) {
  const ignored = ignores(folder)
  return filesIn(folder, (name, one) => LITTER.test(name) || name === '.git' || name === 'node_modules' && one.isDirectory() && ignored(name) || skip(name)).filter(name => all || (!ASIDE.includes(name) && !ignored(name))).map(name => ({ name, hash: hash(fs.readFileSync(path.join(folder, name))) }))
}
