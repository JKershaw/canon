// Which worker does what (canon/app/work/workers.md, "Which one").
import fs from 'node:fs'
import path from 'node:path'
import { Refusal, isObject, isFile, words, workerFolder } from './util.js'
import * as claude from './kinds/claude.js'
import * as command from './kinds/command.js'
import * as harbour from './kinds/harbour.js'

export const KINDS = { claude, command, harbour }
const kindOf = one => ['claude', 'command', 'harbour'].includes(one.kind) ? one.kind : words(one.command) ? 'command' : 'claude'
const complete = (one, from) => { const kind = kindOf(one); return { kind, command: kind === 'command' ? words(one.command) : null, name: words(one.name) ?? { claude: 'Claude Code', harbour: 'Harbour', command: 'a command of your own' }[kind], model: words(one.model), effort: one.effort ?? null, from } }

/** Who builds, or who does all the rest. What somebody says for this once goes first, then what they chose, then the project. */
export function chosen(role, { settings = {}, config = {}, input = {}, looking = false }) {
  const mine = settings.workers?.[role], its = looking ? null : config.workers?.[role]
  const base = isObject(mine) && Object.keys(mine).length ? complete(mine, 'person') : isObject(its) && Object.keys(its).length ? complete(its, 'project') : complete({}, 'usual')
  const given = input.worker, once = isObject(given) ? complete(given, 'once') : words(given) ? ['claude', 'harbour'].includes(given.trim()) ? complete({ kind: given.trim() }, 'once') : complete({ command: given.trim() }, 'once') : null
  const one = once ? { ...once, ...(once.kind === base.kind && once.kind !== 'command' ? { model: base.model, effort: base.effort } : {}) } : { ...base }
  if (words(input.model)) one.model = input.model.trim()
  if (input.effort != null) one.effort = input.effort
  if (one.kind === 'command' && !one.command) throw new Refusal('bad_input', 'This worker has no command.', 'Name one in the settings.')
  return one
}
/** Those who are asked for the light: two to six. */
export function othersOf(base, { settings = {}, config = {}, input = {}, looking = false }) {
  const list = input.worker ? null : settings.workers?.others ?? (looking ? null : config.workers?.others)
  if (Array.isArray(list) && list.filter(isObject).length >= 2) return list.filter(isObject).slice(0, 6).map(one => complete(one, settings.workers?.others ? 'person' : 'project'))
  if (base.kind === 'claude') return [['haiku', 'low'], ['haiku', 'high'], ['sonnet', 'low'], ['sonnet', 'high']].map(([model, effort]) => ({ ...base, model, effort }))
  return Array.from({ length: 4 }, () => ({ ...base }))
}

/** From a worker's folder nobody starts another one, except a file that lies in that same folder. */
export function mayStart(place, worker, input) {
  // Whoever asks from a worker's folder says so, because the app itself may run somewhere else.
  const root = input.from_worker ?? workerFolder(place)
  if (!root) return worker
  const no = new Refusal('worker', 'This is a worker\'s folder, so no other AI is started from here. Nothing is wrong.', 'Whoever wants work done starts Canon in the project\'s own folder.')
  if (!words(input.worker) || worker?.from !== 'once' || worker.kind !== 'command') throw no
  if (/[;&|`$<>\n\\()*?{}]/.test(worker.command)) throw no
  const parts = [...worker.command.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(hit => hit[1] ?? hit[2] ?? hit[3]), at = /^(node|python3?|sh|bash)$/.test(parts[0] ?? '') || parts[0] === process.execPath ? 1 : 0
  for (const base of [root, process.cwd(), place]) {
    const file = path.resolve(base, parts[at] ?? '')
    try { const real = fs.realpathSync(file), way = path.relative(fs.realpathSync(root), real); if (isFile(real) && !way.startsWith('..') && !path.isAbsolute(way)) { parts[at] = real; return { ...worker, command: parts.map(one => `'${one}'`).join(' ') } } } catch {}
  }
  throw no
}
