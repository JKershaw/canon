// What Work has to know after it was ended in the middle: which processes and folders belong to which job, what was
// opened, and with what a round was begun. It lies with the person, in work/ beside places.json, because it holds
// paths and commands, which no git repository gets.
import path from 'node:path'
import { hash, isObject, readJson, writeWhole, json } from './util.js'

export function memory(home, place, branch) {
  const at = path.join(home, 'work', `${hash(`${place}\n${branch ?? ''}`).slice(0, 24)}.json`), read = readJson(at, {})
  const all = { place, branch: branch ?? null, jobs: {}, opened: {}, rounds: {}, trials: {}, mine: {}, anew: {}, byHand: {}, given: {}, again: {}, looked: null, ...(isObject(read) ? read : {}) }
  let last = JSON.stringify(all)
  const save = () => { const next = JSON.stringify(all); if (next !== last) { writeWhole(at, json(all)); last = next } }
  return {
    all, save,
    set(kind, key, value) { if (value === null) delete all[kind][key]; else all[kind][key] = { ...all[kind][key], ...value }; save() },
    get: (kind, key) => all[kind][key] ?? null,
  }
}
