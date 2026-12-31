// The same work, done by jobs in the owner's Harbour workspace (canon/app/work/harbour.md). This side only puts a job
// into the spool and looks for what comes back. The owner's relay does the rest.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { Refusal, copyTree, filesIn, hash, inside, isFile, isFolder, isObject, json, now, readJson, remove, sleep, writeWhole } from '../util.js'

export const away = true
/** A message longer than this doesn't go into the request to Harbour. */
export const LONG = 200000
/** How long a job waits for its turn at most. Its own minutes begin only when Harbour has begun with it. */
export const TURN = 120 * 60000
/** When Harbour has begun with the job of this link or receipt, or null as long as it hasn't. */
export const begunAt = value => Number.isFinite(Date.parse(value ?? '')) ? value : null
/** The words without the place of the spool: what the project keeps names a job's folder by its ID alone. */
export function unplaced(text, spool, id) {
  if (typeof text !== 'string') return text
  const places = [spool]; try { places.push(fs.realpathSync(spool)) } catch {}
  // The longest first, because one of them can hold the other.
  for (const place of [...new Set(places)].sort((a, b) => b.length - a.length)) { if (place.length < 2) continue; if (id) text = text.split(path.join(place, `.${id}.tmp`)).join(id).split(path.join(place, id)).join(id); text = text.split(place).join('the spool') }
  return text
}
/** What the relay learnt about the cost after it had brought the answer back, or for one that left none. */
export function laterCost(folder, dispatch_id) { const one = readJson(path.join(folder, 'result', 'cost.json')); return one && one.dispatch_id === dispatch_id && typeof one.cost === 'number' && one.cost >= 0 ? one.cost : null }
export function spoolOf(place) {
  const given = process.env.CANON_HARBOUR_SPOOL
  if (!given) throw new Refusal('not_found', 'It isn\'t said where jobs for Harbour go.', 'Make a folder outside the project, name it in the environment as CANON_HARBOUR_SPOOL, and start the app again with it. Then run `canon relay` there, which carries the jobs to Harbour.')
  const spool = path.resolve(given)
  if (place && inside(place, spool)) throw new Refusal('bad_input', 'The folder for Harbour\'s jobs lies inside the project.', 'Name one outside of it as CANON_HARBOUR_SPOOL.')
  return spool
}
const linesFit = (was, is) => Array.isArray(was) && Array.isArray(is) && was.length === is.length && was.every(old => is.some(one => isObject(one) && one.number === old.number && one.page === old.page && one.line === old.line))

/** Says what is wrong with what came back, or null. */
export function faultIn(folder) {
  const at = name => path.join(folder, name), answer = readJson(at('result/answer.json')), link = readJson(at('dispatch.json'))
  if (!isObject(answer)) return 'its answer can\'t be read'
  for (const key of ['job', 'dispatch_id', 'manifest_sha256', 'files', 'result', 'cost', 'is_error']) if (!(key in answer)) return `its answer has no \`${key}\``
  if (answer.job !== path.basename(folder)) return 'it names another job'
  if (!link?.dispatch_id || answer.dispatch_id !== link.dispatch_id) return 'it comes from another Harbour job than the one that is linked'
  if (answer.manifest_sha256 !== hash(fs.readFileSync(at('manifest.json')))) return 'the hash of the manifest is another one'
  if (!Array.isArray(answer.files) || (answer.cost !== null && typeof answer.cost !== 'number')) return 'its answer isn\'t in the right form'
  const there = filesIn(at('result')).filter(name => name !== 'answer.json' && name !== 'cost.json'), named = new Map()
  for (const one of answer.files) {
    if (!isObject(one) || typeof one.path !== 'string' || !/^(made\/|tries\/|lines\.json$)/.test(one.path) || one.path.split('/').some(step => !step || step === '..' || step === '.')) return `it names a file that has no place here: ${one?.path}`
    named.set(one.path, one.sha256)
  }
  for (const name of there) { if (!named.has(name)) return `the file ${name} isn't named in it`; if (hash(fs.readFileSync(at(`result/${name}`))) !== named.get(name)) return `the file ${name} has another hash` }
  for (const name of named.keys()) if (!there.includes(name)) return `the file ${name} is missing`
  if (there.includes('lines.json') && isFile(at('input/lines.json')) && !linesFit(readJson(at('input/lines.json')), readJson(at('result/lines.json')))) return 'the lines in it have other pages or words than those that went out'
  return null
}
/** What stands in the folder of a job about its link and about Stop, in the form of the job's record. */
export function stateOf(folder, old = {}) {
  const read = name => readJson(path.join(folder, name)), there = isFolder(folder), refused = [...new Set([...old.refused ?? [], ...read('link.refused')?.refused ?? []])], link = read('dispatch.json')?.dispatch_id ?? null
  const asked = read('stop.requested'), confirmed = read('stop.confirmed')
  return { job: path.basename(folder), dispatch_id: old.dispatch_id && !refused.includes(old.dispatch_id) ? old.dispatch_id : link && !refused.includes(link) ? link : null, refused, stop: confirmed ? 'confirmed' : asked || old.stop === 'asked' ? 'asked' : old.stop ?? null, stop_at: confirmed ? confirmed.at ?? old.stop_at ?? now() : asked?.at ?? old.stop_at ?? null, ...(there ? {} : { gone: true }) }
}
export function refuse(folder, record) {
  const id = stateOf(folder, record).dispatch_id
  if (!id) throw new Refusal('not_found', 'This job isn\'t linked to one at Harbour, so there is nothing to refuse.', 'Look at `canon link`.')
  if (isFile(path.join(folder, 'brought.json')) || isFile(path.join(folder, 'outcome.json'))) throw new Refusal('bad_input', 'Something of it has been taken in already, so the link stays.', 'Only Stop ends the job now.')
  const refused = [...new Set([...readJson(path.join(folder, 'link.refused'))?.refused ?? [], id])]
  writeWhole(path.join(folder, 'link.refused'), json({ refused, at: now() }))
  return { refused: id }
}
export function askStop(folder) { if (isFolder(folder) && !isFile(path.join(folder, 'stop.requested'))) writeWhole(path.join(folder, 'stop.requested'), json({ at: now() })) }
export const outcome = (folder, what) => { if (isFolder(folder)) writeWhole(path.join(folder, 'outcome.json'), json(what)) }

/** `saved` is { spool, job } of one that was sent before. `linked` is told whenever the link or Stop is another one. */
export function start(task, { saved = null, save = async () => {}, linked = async () => {}, beat = 1000, turn = TURN } = {}) {
  let ended = false, stopped = false, folder = saved ? path.join(saved.spool, saved.job) : null
  const work = async () => {
    if (!saved) {
      const spool = spoolOf(task.place), id = crypto.randomUUID()
      folder = path.join(spool, id)
      // First the project knows of it, and only then is anything there to be sent.
      await save({ spool, job: id })
      const draft = path.join(spool, `.${id}.tmp`)
      copyTree(task.folder, path.join(draft, 'input'), name => name === '.canon-worker')
      writeWhole(path.join(draft, 'message.md'), task.message)
      if (Buffer.byteLength(task.message) > LONG) writeWhole(path.join(draft, 'input', 'message.md'), task.message)
      const files = filesIn(path.join(draft, 'input')).map(name => { const data = fs.readFileSync(path.join(draft, 'input', name)); return { path: name, size: data.length, sha256: hash(data) } })
      writeWhole(path.join(draft, 'manifest.json'), json({ job: id, kind: task.kind, dollars: task.dollars, minutes: Math.round(task.minutes * 100) / 100, ...(task.model ? { model: task.model } : {}), ...(task.effort ? { effort: task.effort } : {}), message: 'message.md', files }))
      // One that was stopped while it was being put together is never there without saying so.
      if (stopped) askStop(draft)
      fs.renameSync(draft, folder)
    }
    let last = null, told = null, queued = null
    for (;; await sleep(beat)) {
      if (ended) return null
      const state = stateOf(folder, last ?? task.harbour ?? {}); last = state
      // The link is read each time: when Harbour has begun is written into it later.
      const read = state.dispatch_id ? readJson(path.join(folder, 'dispatch.json')) : null, link = read?.dispatch_id === state.dispatch_id ? read : null, began = begunAt(link?.began)
      if (state.dispatch_id !== queued?.id) queued = state.dispatch_id ? { id: state.dispatch_id, since: Date.parse(link?.at ?? '') || Date.now() } : null
      if (state.gone) return { ok: false, answer: '', cost: null, over: null, why: 'Its folder in the spool is gone. Nothing was sent in its place.' }
      const now_ = JSON.stringify([state, began])
      if (now_ !== told) { told = now_; await linked(state, began) }
      // Also one that was asked to stop before the app was started again.
      if (stopped || state.stop) return { ok: false, answer: '', cost: null, over: 'stop', why: 'It was stopped.' }
      // Harbour would refuse the same request again, so it isn't sent again, and this is the end.
      const failure = state.dispatch_id ? null : readJson(path.join(folder, 'failure.json'))
      if (failure?.final) return { ok: false, answer: '', cost: 0, over: null, why: unplaced(String(failure.message), path.dirname(folder), path.basename(folder)), unsent: true }
      if (state.dispatch_id && isFile(path.join(folder, 'result', 'answer.json'))) {
        const fault = faultIn(folder)
        if (fault) return { ok: false, answer: '', cost: null, over: null, why: `What came back from Harbour wasn't taken, because ${fault}. What is in use stays.` }
        const answer = readJson(path.join(folder, 'result/answer.json'))
        if (!isFile(path.join(folder, 'brought.json'))) {
          const names = answer.files.map(one => one.path)
          for (const top of ['made', 'tries']) if (names.some(name => name.startsWith(`${top}/`))) remove(path.join(task.folder, top))
          for (const name of names) {
            const goal = path.join(task.folder, name), data = fs.readFileSync(path.join(folder, 'result', name)); fs.mkdirSync(path.dirname(goal), { recursive: true })
            // A worker can have written where it was, and that doesn't come into the project.
            const text = data.includes(0) ? null : data.toString('utf8'), clean = text === null ? null : unplaced(text, path.dirname(folder), path.basename(folder))
            if (clean !== text) fs.writeFileSync(goal, clean); else fs.copyFileSync(path.join(folder, 'result', name), goal)
          }
          writeWhole(path.join(folder, 'brought.json'), json({ job: path.basename(folder), dispatch_id: answer.dispatch_id, at: now(), files: names }))
        }
        const said = unplaced(String(answer.result ?? ''), path.dirname(folder), path.basename(folder)), cost = answer.cost ?? laterCost(folder, answer.dispatch_id)
        return { ok: !answer.is_error, answer: said, cost, claimed: answer.cost_said ?? null, over: cost !== null && cost >= task.dollars ? 'money' : null, why: answer.is_error ? said || 'It didn\'t say why.' : null, model: answer.model_sent ?? null, sent: true, started: began ?? link?.at ?? null }
      }
      if (began && Date.now() - Date.parse(began) > task.minutes * 60000) { askStop(folder); return { ok: false, answer: '', cost: null, over: 'time', why: 'The time for it was up. Harbour was asked to stop it.' } }
      if (!began && queued && Date.now() - queued.since > turn) { askStop(folder); return { ok: false, answer: '', cost: null, over: null, unsent: true, why: `It waited ${turn === TURN ? 'two hours' : 'as long as it may'} for its turn at Harbour, and nothing here says that Harbour has begun with it. Harbour was asked to stop it. If \`canon relay\` wasn't running, run it while the work goes on.` } }
    }
  }
  // An error of the file system names the folder, and it goes into the record of the job.
  const done = work().catch(error => { const spool = folder ? path.dirname(folder) : process.env.CANON_HARBOUR_SPOOL; if (spool && typeof error.message === 'string') error.message = unplaced(error.message, path.resolve(spool), folder ? path.basename(folder) : null); throw error })
  return { done, folder: () => folder, async stop() { stopped = true; if (folder) askStop(folder); return done }, leave() { ended = true } }
}
