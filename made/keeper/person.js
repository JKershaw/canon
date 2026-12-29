// What belongs to a person and not to a project (canon/app/keeper/files.md): only they can read it.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { execFile } from 'node:child_process'
import { Refusal, isObject, now } from './util.js'
import { writeWhole, readJson, locked } from './store.js'

export const homeOf = given => path.resolve(given || process.env.CANON_HOME || path.join(os.homedir(), '.canon-app'))

export function person(home) {
  const at = name => path.join(home, name), last = {}
  const get = (name, otherwise) => { const value = readJson(at(name), otherwise); return Array.isArray(otherwise) === Array.isArray(value) && value !== null && typeof value === 'object' ? value : otherwise }
  /** Changes one of the files while nobody else does. `f` gets what is there now and gives what is to be there. */
  async function change(name, otherwise, f) {
    fs.mkdirSync(home, { recursive: true, mode: 0o700 })
    return locked(at('lock'), async () => {
      const was = get(name, structuredClone(otherwise)), is = await f(structuredClone(was))
      if (JSON.stringify(was) !== JSON.stringify(is)) writeWhole(at(name), JSON.stringify(is, null, 2) + '\n', 0o600, 0o700)
      return is
    })
  }
  const self = {
    home, change,
    projects: () => get('projects.json', []).filter(isObject),
    project: (place, branch = null) => self.projects().find(one => one.place === place && (one.branch ?? null) === (branch ?? null)) ?? null,
    /** Changes what is known of one project, which comes onto the list by that. */
    /** `add`: it comes onto the list by this. Only opening does that, so whatever else is noted leaves off what was taken off. */
    noteProject: (place, branch, changes, { add = false } = {}) => change('projects.json', [], list => { const old = list.find(one => isObject(one) && one.place === place && (one.branch ?? null) === (branch ?? null)), more = typeof changes === 'function' ? changes(old ?? {}) : changes; return more === null || (!old && !add) ? list : old ? list.map(one => one === old ? { ...one, ...more } : one) : [...list, { place, ...(branch ? { branch } : {}), ...more }] }),
    forget: place => change('projects.json', [], list => list.filter(one => one.place !== place)),
    settings() { const one = get('settings.json', {}); last.settings = structuredClone(one); return one },
    /** Only what somebody has changed since they looked is written, so that two of them keep both changes. */
    setSettings: input => { const base = last.settings; return change('settings.json', {}, now_ => {
      if ('messages' in input) now_.messages = Boolean(input.messages)
      if ('workers' in input) {
        const was = base ? base.workers ?? {} : {}, next = input.workers ?? {}, own = { ...(isObject(now_.workers) ? now_.workers : {}) }
        for (const role of new Set([...Object.keys(was), ...Object.keys(next), ...(base ? [] : Object.keys(own))])) {
          if (JSON.stringify(was[role]) === JSON.stringify(next[role]) && base) continue
          if (next[role] === undefined || next[role] === null) delete own[role]
          else if (base && isObject(was[role]) && isObject(next[role]) && isObject(own[role])) { const one = { ...own[role] }; for (const key of new Set([...Object.keys(was[role]), ...Object.keys(next[role])])) if (JSON.stringify(was[role][key]) !== JSON.stringify(next[role][key])) { if (next[role][key] === undefined) delete one[key]; else one[key] = next[role][key] } own[role] = one }
          else own[role] = next[role]
        }
        if (Object.keys(own).length) now_.workers = own; else delete now_.workers
      }
      return now_
    }).then(is => { last.settings = structuredClone(is); return is }) },
    agreed: (what, place) => get('agreed.json', []).some(one => one?.what === what && one.place === place),
    agree: (what, place) => change('agreed.json', [], list => list.some(one => one?.what === what && one.place === place) ? list : [...list, { what, place, when: now() }]),
    places: () => get('places.json', {}),
    place: place => { const one = self.places()[place]; return isObject(one) ? one : {} },
    notePlace: (place, changes) => change('places.json', {}, all => { const next = { ...(isObject(all[place]) ? all[place] : {}) }; for (const [key, value] of Object.entries(changes)) { if (value === undefined) continue; if (value === null) delete next[key]; else if (key === 'parts' && isObject(value)) next.parts = { ...next.parts, ...value }; else next[key] = value } return { ...all, [place]: next } }).then(all => all[place]),
    running() { let names = []; try { names = fs.readdirSync(at('running')) } catch {} return names.filter(name => name.endsWith('.json')).map(name => { try { return JSON.parse(fs.readFileSync(path.join(at('running'), name), 'utf8')) } catch { return null } }).filter(isObject).filter(one => { try { process.kill(one.pid, 0); return true } catch (error) { return error.code === 'EPERM' } }) },
  }
  return self
}
let claude = null
/** The version of Claude Code on this computer, or null. It is only asked for its version. */
export function foundClaude() {
  if (claude && Date.now() - claude.when < 60000) return claude.found
  claude = { when: Date.now(), found: new Promise(done => execFile('claude', ['--version'], { timeout: 10000, cwd: os.homedir(), env: process.env }, (error, out) => done(error ? null : /\d+\.\d+[\w.-]*/.exec(out)?.[0] ?? (out.trim() || null)))) }
  return claude.found
}
export { Refusal }
