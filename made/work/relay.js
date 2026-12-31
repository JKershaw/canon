// The owner's relay: carries jobs between the spool and Harbour, and talks to its tickets (canon/app/work/harbour.md,
// tickets.md). It reaches Harbour only through the owner's own client on this computer, which adds the credential itself.
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { LONG, TURN, begunAt } from './kinds/harbour.js'
import { Refusal, copyTree, filesIn, hash, isFile, isFolder, isObject, json, many, money, now, plainError, readJson, readText, remove, short, sleep, words, workerFolder, writeWhole, inside } from './util.js'

/** The addresses at the owner's client, as the pages have them. */
const API = '/api/proxy/', AT = { send: ['POST', 'dispatch'], receipt: id => ['GET', `receipts/${encodeURIComponent(id)}`], job: id => ['GET', `dispatch/${encodeURIComponent(id)}`], stop: ['POST', 'dispatch'] }

/** Every request that starts or stops a job says that it means to. Harbour's client refuses it otherwise. */
const INTENT = { 'X-Harbour-Intent': 'write' }
export class Lost extends Error {}
/** Asks Harbour. Gives { status, body }, and throws Lost if nobody knows whether it arrived. */
function call([method, way], body) {
  const base = process.env.HARBOUR_LOCAL_BASE, socketPath = process.env.HARBOUR_LOCAL_SOCKET
  if (!base) throw new Refusal('not_found', 'There is no Harbour client on this computer that can be asked: HARBOUR_LOCAL_BASE isn\'t set. Nothing was sent.', 'This is the missing step: start your own Harbour client, which is signed in, and run this again from there.')
  const to = new URL(base.replace(/\/$/, '') + API + way), data = body === undefined ? null : JSON.stringify(body)
  return new Promise((done, no) => {
    const request = (to.protocol === 'https:' ? https : http).request({ method, hostname: to.hostname, port: to.port || undefined, path: to.pathname + to.search, ...(socketPath ? { socketPath } : {}), headers: { Accept: 'application/json', Host: to.host, ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...(method === 'POST' && way === AT.send[1] ? INTENT : {}) }, timeout: 60000 }, response => {
      let text = ''; response.setEncoding('utf8').on('data', part => { text += part }).on('error', error => no(new Lost(error.message))).on('end', () => { let value = null; try { value = JSON.parse(text) } catch {} if (!response.complete) no(new Lost('The answer broke off.')); else done({ status: response.statusCode, body: value, text }) })
    })
    request.on('timeout', () => request.destroy(new Error('Harbour didn\'t answer for a minute.'))); request.on('error', error => no(new Lost(error.message))); request.end(data ?? undefined)
  })
}
const said = one => short(words(one.body?.error?.message ?? one.body?.error ?? one.body?.message) ?? one.text ?? '', 300)
/** Whether the client that is asked is a socket that lies in this folder. */
const pretended = root => { const socket = process.env.HARBOUR_LOCAL_SOCKET; if (!socket) return false; try { return inside(fs.realpathSync(root), fs.realpathSync(socket)) } catch { return false } }
const fine = one => one.status >= 200 && one.status < 300
const stateOf = one => String(one?.status ?? 'unknown').toLowerCase()
const ended = state => ['done', 'failed', 'aborted', 'cancelled', 'closed', 'expired'].includes(state)
/** Harbour may answer 200 and say in the answer that it didn't do it. */
const took = one => fine(one) && !(isObject(one.body) && (one.body.success === false || one.body.ok === false || words(one.body.error)))

// ---- tickets

export const harbour = {
  /** The pile that the file names: { pile } or { count } if it says which ones by nothing. */
  async tickets(file) {
    const about = readJson(file)
    if (!isObject(about)) throw new Refusal('bad_input', `${file} isn't the small file about a workspace.`, 'It is JSON, such as `{ "name": "…", "state": "Todo" }`.')
    const ask = async way => { const one = await call(['GET', way]).catch(error => { throw error instanceof Lost ? new Refusal('failed', `Harbour didn't answer: ${error.message}`, 'Look whether your Harbour client is running, and try it again.') : error }); if (!fine(one)) throw new Refusal('failed', `Harbour refused to give the tickets: ${one.status} ${said(one)}`, 'Look whether your client may read them.'); return one.body ?? {} }
    const all = []
    if (words(about.search)) all.push(...(await ask(`search?q=${encodeURIComponent(about.search)}`)).issues ?? [])
    else for (let after = null, i = 0; i < 400; i++) { const page = await ask(`issues?limit=250${after ? `&after=${encodeURIComponent(after)}` : ''}`); all.push(...page.issues ?? []); after = page.pageInfo?.hasNextPage ? page.pageInfo.endCursor ?? page.pageInfo.after ?? null : null; if (!after) break }
    const ids = Array.isArray(about.ids) ? about.ids.map(one => String(one).toUpperCase()) : null, state = words(about.state)?.toLowerCase(), closed = one => /^(completed|done|canceled|cancelled)$/i.test(one.state?.type ?? '') || /^(done|canceled|cancelled)$/i.test(one.state?.name ?? '')
    const open = all.filter(one => isObject(one) && (ids?.includes(String(one.identifier).toUpperCase()) || !closed(one)))
    if (!ids && !state && !words(about.search)) return { count: open.length }
    const wanted = open.filter(one => (!ids || ids.includes(String(one.identifier).toUpperCase())) && (!state || [one.state?.name, one.state?.type].some(name => name?.toLowerCase() === state)))
    return { pile: wanted.map(one => ({ id: one.identifier, title: one.title ?? '', text: one.description ?? '', from: words(one.url) ?? one.identifier })) }
  },
  /** Tells one ticket what became of it. Gives nothing if all went well, and { kept } if only closing it didn't. */
  async tellTicket(file, row, close = true) {
    const id = encodeURIComponent(row.id), lines = row.lines.filter(line => line.text), list = lines.map(line => `- ${line.text}${line.saw && row.state !== 'making' ? `\n  Seen: ${line.saw}` : ''}`).join('\n')
    const body = { proposed: `This is proposed now.\n\n${list}`, making: `This is being made now.\n\n${list}`, done: `This is done. Every line of it was tried and is true.\n\n${list}`, back: `This is back to you.${row.question ? ` ${row.question}` : ''}\n\n${list}` }[row.state].trim()
    const one = await call(['POST', `issues/${id}/comments`], { body })
    if (!took(one)) throw new Error(`it refused the comment with ${one.status} ${said(one)}.`)
    if (row.state !== 'done' || !close) return null
    const two = await call(['PATCH', `issues/${id}`], { stateId: 'done' }).catch(error => ({ status: 0, text: error.message }))
    return took(two) ? null : { kept: `Harbour didn't let ${row.id} be closed, so it has to be closed by hand. The comment is there.` }
  },
}

// ---- jobs

const ROLES = { build: 'builder', check: 'checker' }
const HELP = `canon relay carries jobs between the spool and your own Harbour workspace.

  --spool FOLDER      the spool, instead of CANON_HARBOUR_SPOOL
  --only JOB          only this job
  --workspace FILE    a small JSON file: { name, target, harness, room, model, effort }
  --wait MINUTES      goes on until nothing waits any more, or the minutes are up
  --pending           lists what isn't back yet
  --report            shows everything about each job
  --prefix NAME, --role NAME, --reports-to ID, --extra FILE, --return LIST, --file-mb NUMBER
  --no-send           only writes the request

It is for the owner alone. It needs HARBOUR_LOCAL_BASE, which the signed-in Harbour client on this computer names.`
function read(args) {
  const known = { spool: 1, only: 1, workspace: 1, wait: 1, prefix: 1, role: 1, 'reports-to': 1, extra: 1, return: 1, 'file-mb': 1, pending: 0, report: 0, 'no-send': 0, json: 0, help: 0 }, out = {}
  for (let i = 0; i < args.length; i++) {
    const hit = /^--([a-z-]+)(?:=(.*))?$/s.exec(args[i])
    if (!hit || !(hit[1] in known)) throw new Refusal('bad_input', `"${args[i]}" isn't understood.`, HELP)
    if (!known[hit[1]]) { out[hit[1]] = true; continue }
    const value = hit[2] ?? args[++i]
    if (value === undefined || value === '') throw new Refusal('bad_input', `--${hit[1]} needs something after it.`, HELP)
    out[hit[1]] = value
  }
  for (const name of ['wait', 'file-mb']) if (out[name] !== undefined && !(Number(out[name]) >= 0)) throw new Refusal('bad_input', `--${name} needs a number.`, HELP)
  for (const name of ['prefix', 'role']) if (out[name] !== undefined && !/^[\w.-]+$/.test(out[name])) throw new Refusal('bad_input', `--${name} takes letters, digits, points and dashes.`, HELP)
  return out
}
const QUIET = 2 * 60000
/** When something in this folder was last changed. A file that was taken away changes its folder. */
function changed(folder) {
  const info = fs.lstatSync(folder, { throwIfNoEntry: false }); if (!info) return 0
  if (!info.isDirectory()) return info.mtimeMs
  let names = []; try { names = fs.readdirSync(folder) } catch {}
  return names.reduce((last, name) => Math.max(last, changed(path.join(folder, name))), info.mtimeMs)
}
/** What isn't evidence: packages, temporary files, caches, and a browser's profile. */
function leavesOut(folder, most) {
  const out = [], profile = at => ['Local State', 'First Run', 'DevToolsActivePort', 'SingletonLock'].some(name => fs.existsSync(path.join(at, name))) || (fs.existsSync(path.join(at, 'Default', 'Preferences')) || (fs.existsSync(path.join(at, 'prefs.js')) && fs.existsSync(path.join(at, 'times.json'))))
  return { out, skip: (name, one) => {
    const at = path.join(folder, name), why = one.isSymbolicLink() ? 'a link' : one.isDirectory() ? /(^|\/)node_modules$/.test(name) ? 'packages' : /(^|\/)(tmp|temp)$/.test(name) ? 'temporary files' : /(^|\/)(\.cache|cache|caches|__pycache__|\.npm|\.pytest_cache)$/i.test(name) ? 'a cache' : profile(at) ? 'a browser\'s profile' : null : one.isFile() && fs.statSync(at).size > most ? `larger than ${most / 1e6} MB` : null
    if (why) out.push({ path: name, why }); return Boolean(why)
  } }
}

export async function relay(args, { print = text => console.log(text), wait: later = 30000, every = 5000 } = {}) {
  let given
  try { given = read(args) } catch (error) { print(`${error.message}\n\n${error.next}`); return 2 }
  if (given.help) { print(HELP); return 0 }
  const named = given.spool ?? process.env.CANON_HARBOUR_SPOOL
  if (!named) { print('It isn\'t said where the spool is.\nName it with --spool FOLDER, or in the environment as CANON_HARBOUR_SPOOL.'); return 2 }
  const spool = path.resolve(named), about = given.workspace ? readJson(path.resolve(given.workspace)) : {}
  if (!isFolder(spool)) { print(`There is no folder ${spool}, so there are no jobs in it.`); return given.only ? 2 : 0 }
  if (!isObject(about) || (given.workspace && !words(about.name))) { print(`${given.workspace} isn't a file about a workspace. It is JSON with at least a \`name\`.`); return 2 }
  const extra = given.extra ? readText(path.resolve(given.extra)) : null
  if (given.extra && extra === null) { print(`There is no file ${given.extra}.`); return 2 }
  const jobs = () => fs.readdirSync(spool).filter(name => /^[\w-]+$/.test(name) && isFile(path.join(spool, name, 'manifest.json')) && (!given.only || name === given.only || name.startsWith(given.only))).sort()
  if (given.only && !jobs().length) { print(`There is no job ${given.only} in the spool.`); return 2 }
  let wrong = 0
  const files = id => { const folder = path.join(spool, id), at = name => path.join(folder, name); return { id, folder, at, get: name => readJson(at(name)), put: (name, value) => writeWhole(at(name), json(value)), has: name => isFile(at(name)), manifest: readJson(at('manifest.json')) } }
  const fail = (one, step, message, final = false) => { wrong = 1; const same = one.get('failure.json'); if (same?.message !== message || Boolean(same.final) !== final) one.put('failure.json', { step, message, at: now(), ...(final ? { final } : {}) }); print(`${one.id.slice(0, 8)}: ${message}`) }
  const refused = one => one.get('link.refused')?.refused ?? []
  const linkOf = one => { const link = one.get('dispatch.json'); return link && !refused(one).includes(link.dispatch_id) ? link : null }
  const name = one => `Canon ${roleOf(one)} ${one.id.slice(0, 8)}`, roleOf = one => given.role ?? ROLES[one.manifest.kind] ?? 'reviewer'
  /** Never changes once it is written, except that it gets an end after the owner has refused a link. */
  function clientOf(one) { const old = one.get('clientid.json'), n = refused(one).length, base = old?.base ?? `${given.prefix ?? 'canon'}-${roleOf(one)}-${one.id}`; const id = n ? `${base}-r${n}` : base; if (old?.clientId !== id) one.put('clientid.json', { base, clientId: id, at: now() }); return id }

  /** Holds a job as long as this process really runs, so that two of them never do the same at once. */
  function hold(one) {
    const at = one.at('relay.lock'), mine = `${process.pid}`
    for (let i = 0; i < 3; i++) {
      try { const file = fs.openSync(at, 'wx', 0o600); fs.writeSync(file, json({ pid: process.pid, began: started })); fs.closeSync(file); return () => { if (String(readJson(at)?.pid) === mine) fs.rmSync(at, { force: true }) } } catch (error) {
        if (error.code !== 'EEXIST') throw error
        const other = readJson(at), alive = other && other.pid !== process.pid && running(other)
        // One that is being written at this moment has nothing in it yet.
        if (alive || (!other && Date.now() - (fs.statSync(at, { throwIfNoEntry: false })?.mtimeMs ?? 0) < 2000)) return null
        const aside = `${at}.${process.pid}`; try { fs.renameSync(at, aside); fs.rmSync(aside, { force: true }) } catch {}
      }
    }
    return null
  }

  async function link(one, item, clientId) {
    const id = item.id
    if (refused(one).includes(id)) { fail(one, 'link', `Harbour gives the job ${id} for it, which the owner refused.`); return null }
    one.put('receipt.json', item)
    const value = { job: one.id, dispatch_id: id, clientId, workspace: about.name ?? null, at: item.createdAt ?? now(), linked: now(), ...(begunAt(item.startedAt) ? { began: item.startedAt } : {}) }
    one.put('dispatch.json', value); fs.rmSync(one.at('failure.json'), { force: true })
    return value
  }
  /** Harbour's receipt for this clientId: { id, ... }, null if there is none, and undefined if Harbour can't say. */
  async function receipt(one, clientId, quiet = false) {
    const no = message => { if (!quiet) fail(one, 'receipt', message) }
    try {
      const got = await call(AT.receipt(clientId)); if (got.status === 404) return null
      if (!fine(got)) return void no(`Harbour can't say whether it has this job already (${got.status} ${said(got)}), so nothing was sent.`)
      const item = got.body, id = isObject(item) ? words(item.dispatchId) : null
      if (!id) return void no('Harbour\'s answer about this job can\'t be read, so nothing was sent.')
      if (words(item.clientId) && item.clientId !== clientId) return void no(`Harbour was asked for the receipt of ${clientId} and answered about ${item.clientId}. That answer isn't used, and nothing was sent.`)
      return { ...item, id }
    } catch (error) { if (!(error instanceof Lost)) throw error; no(`Harbour can't be asked whether it has this job already: ${error.message} Nothing was sent.`) }
  }
  /** The message as it stands in the request, or for a long one the sentence that says where it is. */
  function messageFor(one, work) {
    const message = readText(one.at(one.manifest.message ?? 'message.md')) ?? ''
    if (Buffer.byteLength(message) <= LONG) return ['The message from Canon follows, unchanged.\n\n-----', message]
    const at = path.join(work, 'message.md'); if (readText(at) !== message) writeWhole(at, message)
    return [`The message from Canon is too long to stand here. Before anything else, read the whole of ${at}, and do what it says.`]
  }
  async function send(one) {
    // A worker can't start workers, by this way either. What lies in its own folder can be a pretend Harbour.
    const root = given['no-send'] ? null : workerFolder(process.cwd()) ?? workerFolder(spool)
    if (root && !pretended(root)) { fail(one, 'send', 'This is a worker\'s folder, so no job is sent from here to start another AI. Nothing is wrong. Whoever wants work done runs `canon relay` outside of it. A pretend Harbour, for trying this, is reached through a socket in this folder, named as HARBOUR_LOCAL_SOCKET.'); return }
    const { manifest } = one, clientId = clientOf(one), work = one.at('work'), stop = one.has('stop.requested')
    if (!given['no-send']) {
      const there = await receipt(one, clientId)
      if (there === undefined) return
      if (there) { const got = await link(one, there, clientId); if (got) print(`${one.id.slice(0, 8)}: Harbour had it already, as ${got.dispatch_id}. It is linked now.`); return }
    }
    if (stop) return
    if (!isFolder(work)) { const draft = one.at(`work.${process.pid}.tmp`); remove(draft); copyTree(one.at('input'), draft); writeWhole(path.join(draft, '.canon-worker'), 'This folder belongs to an AI that is at work. From here, Canon starts no other.\n'); fs.renameSync(draft, work) }
    const prompt = [extra?.trim() || null, `You are a worker for the Canon app, sent by its owner through Harbour. This is Canon job ${one.id}.`,
      `Your folder is: ${work}\nIt holds a copy of the work. Work only inside that folder. Do not read or change anything outside it, do not start other AI agents or subagents, and do not publish, push or call any service. You have no credentials and need none.`,
      'If you start a program, note its process ID when you start it, and stop it only by that exact process ID: never by a name, a pattern, a port, or by looking through what is running. If you aren\'t sure that something is yours, leave it alone and say so.', `Limits: about ${Math.max(1, Math.round(manifest.minutes))} minutes, ${manifest.dollars} dollars.`,
      `When you have finished, write ${path.join(work, 'DONE.json')} as the very last step: { "result": "<your answer in a few sentences>", "is_error": false } (is_error true if you could not do the work).\nIf the file ${path.join(work, 'STOP')} appears, stop at once and write DONE.json with is_error true.`,
      ...messageFor(one, work)].filter(Boolean).join('\n\n')
    const model = about.model ?? manifest.model, effort = about.effort ?? manifest.effort, request = { kind: 'custom', jobName: name(one), prompt, clientId, subscription: 'terminal-only', appendProxyContext: false, ...Object.fromEntries(['target', 'harness', 'room'].filter(key => about[key] != null).map(key => [key, about[key]])), ...(model ? { model } : {}), ...(effort ? { effort } : {}), ...(given['reports-to'] ? { reportsTo: given['reports-to'] } : {}) }
    one.put('request.json', request)
    if (given['no-send']) { print(`${one.id.slice(0, 8)}: its request is written into ${one.at('request.json')}. Nothing was sent.`); return }
    if (one.has('stop.requested')) return
    let got; one.put('sending.json', { clientId, at: now() })
    try { got = await call(AT.send, request) } catch (error) { if (!(error instanceof Lost)) throw error; fail(one, 'send', `The connection broke before Harbour had answered, so nobody knows whether it took the job: ${error.message} The next pass asks Harbour for it before anything is sent again.`); return }
    const made = isObject(got.body?.item) ? got.body.item : got.body
    if (!took(got) || !words(made?.id)) {
      fs.rmSync(one.at('sending.json'), { force: true })
      const step = got.status === 403 && got.body?.error === 'DISPATCH_GRANT_REQUIRED' ? 'The missing step is a grant for your client to send work: give it that in Harbour, and run this again.' : got.status === 401 ? 'The missing step is that nobody is signed in: sign your Harbour client in, and run this again.' : 'Look at what it says, and run this again.'
      // Without the grant or the sign-in it can go through later. These can't, however often it is sent.
      const final = [400, 411, 413, 414, 415, 422, 431].includes(got.status), refusal = `Harbour refused the job with ${got.status}${said(got) ? `: ${said(got).replace(/\.$/, '')}` : ''}. Nothing is linked.`
      const todo = got.status === 413 ? 'It is too large for Harbour: ask for less at once, such as fewer lines or a smaller part.' : 'Change what Harbour objects to, such as in the file about the workspace, and then start the work again in Canon.'
      fail(one, 'send', final ? `${refusal} The same request would be refused again, so it isn't sent again, and the job ends. ${todo}` : `${refusal} ${step}`, final); return
    }
    if (words(made.clientId) && made.clientId !== clientId) { fail(one, 'send', `Harbour answered the sending of ${clientId} with a job for ${made.clientId}. That answer isn't used, and nothing is linked. The next pass asks for the receipt.`); return }
    const done = await link(one, made, clientId); fs.rmSync(one.at('sending.json'), { force: true })
    if (done) print(`${one.id.slice(0, 8)}: sent to Harbour as ${done.dispatch_id}.${done.began ? '' : ' It waits there for its turn.'}`)
  }

  async function item(one, id) {
    try {
      const got = await call(AT.job(id))
      if (got.status === 404) return { status: 'gone' }
      if (!fine(got)) { fail(one, 'look', `Harbour doesn't say how ${id} stands: ${got.status} ${said(got)}`); return null }
      const about = isObject(got.body?.item) ? got.body.item : got.body, client = one.get('dispatch.json')?.clientId
      if (!isObject(about) || !words(about.status)) { fail(one, 'look', `Harbour's answer about ${id} can't be read.`); return null }
      if (about.id !== id || (client && words(about.clientId) && about.clientId !== client)) { fail(one, 'look', `Harbour was asked how ${id} stands and answered about ${words(about.id) ?? 'no job'}${words(about.clientId) ? ` (${about.clientId})` : ''}. That answer isn't used.`); return null }
      return about
    } catch (error) { if (!(error instanceof Lost)) throw error; fail(one, 'look', `Harbour can't be asked how ${id} stands: ${error.message}`) }
    return null
  }
  /** The receipt of a linked job, which says what it used and what it asks. */
  async function receiptOf(one, link) {
    const client = link.clientId ?? one.get('clientid.json')?.clientId, got = client ? await receipt(one, client, true) : null
    return got && got.id === link.dispatch_id ? got : null
  }
  /** Writes into the link when Harbour has begun with the job, as its receipt says. Gives that time, or null. */
  function noted(one, link, got) {
    if (!link.began && begunAt(got?.startedAt)) { link.began = got.startedAt; one.put('dispatch.json', link); print(`${one.id.slice(0, 8)}: Harbour has begun with it.`) }
    return begunAt(link.began)
  }
  async function turn(one) {
    const link = linkOf(one)
    if (link && !link.began && waits(one) && !one.has('stop.requested')) noted(one, link, await receiptOf(one, link))
  }
  /**
   * What the job cost by its receipts, or null as long as that isn't known. A link that the owner refused can have left
   * a receipt of its own, and receipts that name the same use count once.
   */
  async function costOf(one, got) {
    if (!got) return null
    const uses = new Map(), base = one.get('clientid.json')?.base, add = item => { if (typeof item.use?.estimateUsd !== 'number') return false; uses.set(JSON.stringify([item.use.tokens ?? null, item.use.estimateUsd]), item.use.estimateUsd); return true }
    if (!add(got)) return null
    for (let i = 0; base && i < refused(one).length; i++) { const other = await receipt(one, i ? `${base}-r${i}` : base, true); if (other === undefined || (other && !add(other))) return null }
    return Math.round([...uses.values()].reduce((sum, n) => sum + n, 0) * 1e6) / 1e6
  }
  /** For one that is over and whose cost wasn't there yet, each pass asks again, for a day. */
  async function price(one) {
    const link = linkOf(one), answer = one.get('result/answer.json')
    if (!link || typeof answer?.cost === 'number' || one.has('result/cost.json')) return
    if (!answer && !one.has('late.json') && !one.has('stop.confirmed') && !one.has('outcome.json')) return
    const since = Date.parse(one.get('cost-wait.json')?.at ?? '')
    if (!since) one.put('cost-wait.json', { at: now() }); else if (Date.now() - since > 86400000) return
    const cost = await costOf(one, await receiptOf(one, link))
    if (cost === null) return
    fs.mkdirSync(one.at('result'), { recursive: true }); one.put('result/cost.json', { dispatch_id: link.dispatch_id, cost })
    print(`${one.id.slice(0, 8)}: its cost is known now, ${money(cost)}.`)
  }
  async function bring(one) {
    const link = linkOf(one), work = one.at('work')
    if (!link || one.has('result/answer.json') || one.has('late.json') || one.has('stop.requested')) return false
    const decided = one.get('outcome.json'), about_ = await item(one, link.dispatch_id), state = stateOf(about_)
    // Read after Harbour was asked: a worker writes it before its job ends.
    const over = about_ && ended(state), done = readJson(path.join(work, 'DONE.json'))
    if (!isObject(done) && !over) { if (state === 'gone' && !decided) fail(one, 'look', `Harbour doesn't know ${link.dispatch_id} any more, and it left no answer.`); return false }
    // A worker can write its answer and still be at work on the rest.
    if (!over && Date.now() - changed(work) < QUIET) { print(`${one.id.slice(0, 8)}: it says that it is done. It is brought back when nothing in its folder has changed for two minutes.`); return false }
    const got = await receiptOf(one, link), finished = about_?.finishedAt ?? got?.finishedAt ?? (isObject(done) ? fs.statSync(path.join(work, 'DONE.json')).mtime.toISOString() : now())
    const began = noted(one, link, got)
    if (decided) {
      const limit = began ? Date.parse(began) + one.manifest.minutes * 60000 : Date.parse(link.at) + TURN, early = Date.parse(finished) < limit
      one.put('late.json', { finished, decided: decided.at ?? null, used: false, says: `Nothing of it was used, because the app had decided about it already.${early ? ' The worker finished before the app\'s limit, so it was collected too late and has to be asked for again.' : ''}` })
      print(`${one.id.slice(0, 8)}: it came after the app had decided. Nothing of it was used.${early ? ' It was collected too late, so ask for it again.' : ''}`); return false
    }
    const wanted = given.return ? given.return.split(',').map(one => one.trim().replace(/\/$/, '')).filter(Boolean) : one.manifest.kind === 'build' ? ['made', 'lines.json', 'tries'] : ['lines.json', 'tries']
    const draft = one.at(`result.${process.pid}.tmp`), list = [], left = [], per = Number(given['file-mb'] ?? 5) * 1e6, most = one.manifest.most_mb ? one.manifest.most_mb * 1e6 : Infinity; let all = 0
    remove(draft); fs.mkdirSync(draft, { recursive: true })
    for (const top of wanted) {
      if (!['made', 'tries', 'lines.json'].includes(top)) { left.push({ path: top, why: 'it has no place in an answer' }); continue }
      const from = path.join(work, top); if (isFile(from) && !fs.lstatSync(from).isSymbolicLink()) {
        const size = fs.statSync(from).size, why = size > per ? `larger than ${per / 1e6} MB` : all + size > most ? 'all together would be more than the job allows' : null
        if (why) left.push({ path: top, why }); else { all += size; fs.copyFileSync(from, path.join(draft, top)); list.push(top) }
        continue }
      if (!isFolder(from) || fs.lstatSync(from).isSymbolicLink()) continue
      const { out, skip } = leavesOut(from, per)
      for (const name of filesIn(from, skip)) { const size = fs.statSync(path.join(from, name)).size; if (all + size > most) { left.push({ path: `${top}/${name}`, why: 'all together would be more than the job allows' }); continue } all += size; const goal = path.join(draft, top, name); fs.mkdirSync(path.dirname(goal), { recursive: true }); fs.copyFileSync(path.join(from, name), goal); list.push(`${top}/${name}`) }
      left.push(...out.map(one => ({ ...one, path: `${top}/${one.path}` })))
    }
    one.put('left-out.json', left)
    const claimed = [done?.total_cost_usd, done?.cost].find(n => typeof n === 'number' && n >= 0) ?? null
    const request = one.get('request.json') ?? {}, sent = words(about_?.model) ?? words(one.get('receipt.json')?.model) ?? request.model ?? null
    const answer = { job: one.id, dispatch_id: link.dispatch_id, manifest_sha256: hash(fs.readFileSync(one.at('manifest.json'))), files: list.map(name => ({ path: name, sha256: hash(fs.readFileSync(path.join(draft, name))) })), result: isObject(done) ? String(done.result ?? '') : `It ended at Harbour as ${state}, and left no answer.`, cost: await costOf(one, got), ...(claimed === null ? {} : { cost_said: claimed }), is_error: isObject(done) ? Boolean(done.is_error) : true, state, finished, clientId: link.clientId, ...(sent ? { model_sent: sent } : {}), ...(request.model && sent && request.model !== sent ? { model_asked: request.model } : {}), usage: got?.use ?? null }
    if (one.has('stop.requested')) { remove(draft); return false }
    remove(one.at('result')); fs.renameSync(draft, one.at('result')); one.put('result/answer.json', answer); fs.rmSync(one.at('failure.json'), { force: true })
    print(`${one.id.slice(0, 8)}: brought back ${many(list.length, 'file')}${left.length ? `, and left out ${left.length}, which are in left-out.json` : ''}.`)
    return true
  }
  async function stop(one) {
    if (!one.has('stop.requested') || one.has('stop.confirmed')) return
    let link = linkOf(one)
    if (!link) {
      // It was sent, or may have been: Harbour is asked for it before it is called over.
      if (one.has('sending.json') || one.has('request.json')) { if (away) return; const there = await receipt(one, clientOf(one)); if (there === undefined) return; if (there) link = await link_(one, there) ?? null }
      if (!link) { one.put('stop.confirmed', { at: now(), says: 'It was stopped before it was linked to a job at Harbour, so it is over.' }); print(`${one.id.slice(0, 8)}: stopped before it was sent.`); return }
    }
    if (away) return
    if (isFolder(one.at('work')) && !isFile(path.join(one.at('work'), 'STOP'))) writeWhole(path.join(one.at('work'), 'STOP'), 'Stop at once.\n')
    const about_ = await item(one, link.dispatch_id); if (!about_) return
    const state = stateOf(about_)
    if (ended(state) || state === 'gone') { const at = about_.finishedAt ?? null; one.put('stop.confirmed', { at: now(), ended: at, says: `The job had ended already at Harbour, as ${state}${at ? `, at ${at}` : ''}.` }) } else {
      const target = about.target ?? one.get('request.json')?.target
      let got; try { got = await call(AT.stop, { abort: true, abortTo: link.dispatch_id, ...(target != null ? { target } : {}) }) } catch (error) { if (!(error instanceof Lost)) throw error; fail(one, 'stop', `Harbour couldn't be told to stop ${link.dispatch_id}: ${error.message} It is told again at the next pass.`); return }
      if (got.status !== 200 && got.status !== 201 || !took(got)) { fail(one, 'stop', `Harbour didn't take the Stop for ${link.dispatch_id}: ${got.status} ${said(got)}`); return }
      one.put('stop.confirmed', { at: now(), says: `Harbour has cancelled ${link.dispatch_id}.` })
    }
    fs.rmSync(one.at('failure.json'), { force: true }); print(`${one.id.slice(0, 8)}: Harbour has confirmed Stop.`)
  }
  /** Without a client, or when nothing is to be sent, Harbour can't be asked. A job that never went out is over all the same. */
  const away = given['no-send'] || !process.env.HARBOUR_LOCAL_BASE
  const link_ = (one, there) => link(one, there, clientOf(one))
  const over_ = one => Boolean(one.get('failure.json')?.final)
  const waits = one => !one.has('stop.confirmed') && !over_(one) && (one.has('stop.requested') || (!one.has('outcome.json') && !one.has('result/answer.json') && !one.has('late.json')))
  async function pass() {
    let brought = 0
    const each = async f => { for (const id of jobs()) { const one = files(id), free = hold(one); if (!free) continue; try { if (await f(one)) brought++ } finally { free() } } }
    if (!given['no-send']) { await each(turn); await each(bring) }
    await each(stop)
    if (!given['no-send']) await each(price)
    await each(async one => { if (!linkOf(one) && !over_(one) && !one.has('outcome.json') && !one.has('stop.requested') && !one.has('stop.confirmed')) await send(one) })
    return brought
  }

  async function rows() {
    const out = []
    for (const id of jobs()) {
      const one = files(id), link = linkOf(one), about_ = link && process.env.HARBOUR_LOCAL_BASE && waits(one) ? await item(one, link.dispatch_id) : null, done = isFile(path.join(one.at('work'), 'DONE.json'))
      const asks = about_ && stateOf(about_) === 'blocked' ? short(words((await receiptOf(one, link))?.finalMessage) ?? words(about_.finalMessage) ?? 'It doesn\'t say what it asks.', 600) : null
      const began = link ? begunAt(link.began) ?? (about_ ? begunAt((await receiptOf(one, link))?.startedAt) : null) : null, over = done || (about_ ? ended(stateOf(about_)) : false)
      out.push({ one, link, asks, turn: waits(one) && !began && !over && !one.has('stop.requested'), state: about_ ? stateOf(about_) : link ? 'not known' : 'not sent yet', finished: over, left: began ? (Date.parse(began) + one.manifest.minutes * 60000 - Date.now()) / 60000 : null })
    }
    return out
  }
  if (given.pending) {
    const list = (await rows()).filter(({ one }) => waits(one)).sort((a, b) => b.finished - a.finished || (a.left ?? Infinity) - (b.left ?? Infinity)), out = list.map(({ one, link, state, left, finished, asks, turn }) => ({ ...(asks ? { waits_for_person: asks } : {}), ...(turn ? { waits_for_turn: true, minutes: one.manifest.minutes } : {}), job: one.id, kind: one.manifest.kind, dispatch_id: link?.dispatch_id ?? null, state, finished, minutes_left: left === null ? null : Math.round(left) }))
    if (given.json) print(JSON.stringify(out)); else print(out.length ? out.map(one => `${one.job}  ${one.kind}  ${one.dispatch_id ?? 'not linked yet'}  ${one.finished ? 'has finished' : one.state}${one.waits_for_turn ? `, waits for its turn: the time for it, ${many(Math.max(1, Math.round(one.minutes)), 'minute')}, begins when Harbour has begun with it` : ''}${one.minutes_left === null ? '' : one.minutes_left >= 0 ? `, ${one.minutes_left} minutes left` : `, ${-one.minutes_left} minutes over its limit`}${one.waits_for_person ? `\n  It waits for a person: ${one.waits_for_person}` : ''}`).join('\n') : 'Nothing is on its way.')
    return 0
  }
  if (given.report) {
    const all = await rows(), asking = new Map(all.filter(row => row.asks).map(row => [row.one.id, row.asks])), queued = new Set(all.filter(row => row.turn).map(row => row.one.id))
    const out = jobs().map(files).map(one => { const link = linkOf(one), answer = one.get('result/answer.json'), outcome = one.get('outcome.json'), late = one.get('late.json'), failure = one.get('failure.json'), stopped = one.get('stop.confirmed'), asked = one.get('stop.requested')
      return { waits_for_turn: queued.has(one.id), began: link?.began ?? null, job: one.id, kind: one.manifest.kind, workspace: link?.workspace ?? about.name ?? null, dispatch_id: link?.dispatch_id ?? null, clientId: one.get('clientid.json')?.clientId ?? null, manifest_sha256: hash(fs.readFileSync(one.at('manifest.json'))), refused: refused(one), brought: answer?.files.length ?? null, left_out: one.get('left-out.json') ?? [], outcome, stop: stopped ? { state: 'confirmed', ...stopped } : asked ? { state: 'asked', ...asked } : null, failure, late: stopped || asked ? null : late, cost: answer?.cost ?? one.get('result/cost.json')?.cost ?? null, needs: !stopped && failure ? failure.message : !(stopped || asked) && late ? late.says : asking.has(one.id) ? `It waits for a person: ${asking.get(one.id)}` : null } })
    if (given.json) print(JSON.stringify(out)); else print(out.length ? out.map(one => [`${one.job}, a ${one.kind}`, `  Workspace: ${one.workspace ?? 'not named'}`, `  Harbour job: ${one.dispatch_id ?? 'not linked yet'}`, one.waits_for_turn ? '  It waits for its turn, and the time for it begins when Harbour has begun with it.' : null, one.began ? `  Harbour began with it: ${one.began}` : null, `  clientId: ${one.clientId ?? 'none yet'}`, `  Manifest: ${one.manifest_sha256}`, one.refused.length ? `  Refused by the owner: ${one.refused.join(', ')}` : null, `  Came back: ${one.brought === null ? 'nothing yet' : many(one.brought, 'file')}${one.left_out.length ? `, and left out: ${one.left_out.map(two => `${two.path} (${two.why})`).join(', ')}` : ''}`, `  The app: ${one.outcome ? `${one.outcome.state}${one.outcome.in_use ? ', and put in use' : ''}${one.outcome.why ? `. ${one.outcome.why}` : ''}` : 'hasn\'t decided yet'}`, one.stop ? `  Stop: ${one.stop.state}, ${one.stop.at}${one.stop.says ? `. ${one.stop.says}` : ''}` : null, one.late ? `  Late: ${one.late.says}` : null, one.failure ? `  Went wrong: ${one.failure.message}` : null, `  Estimated cost: ${one.cost === null ? 'not known' : money(one.cost)}`, one.needs ? `  Needs you: ${one.needs}` : null].filter(Boolean).join('\n')).join('\n\n') : 'There are no jobs in the spool.')
    return 0
  }
  if (!process.env.HARBOUR_LOCAL_BASE && !given['no-send']) { for (const id of jobs()) { const one = files(id), free = hold(one); if (free) try { await stop(one) } finally { free() } } print('There is no Harbour client on this computer that can be asked: HARBOUR_LOCAL_BASE isn\'t set. Nothing was sent.\nThis is the missing step: start your own Harbour client, which is signed in, and run this again from there.'); return 1 }
  const until = given.wait === undefined ? 0 : Date.now() + Number(given.wait) * 60000; let after = 0
  for (;;) {
    wrong = 0
    if (await pass()) after = Date.now() + later
    // The app may send the next job right after something came back.
    if (given.wait === undefined || Date.now() >= until || (Date.now() >= after && !jobs().map(files).some(waits))) break
    await sleep(Math.min(every, Math.max(0, until - Date.now())))
  }
  if (!jobs().length) print('There are no jobs in the spool.')
  return wrong
}

const started = fs.statSync(fileURLToPath(import.meta.url)).mtimeMs && Math.round(Date.now() - process.uptime() * 1000)
/** Whether the process that holds a job still runs, and is the same one: a number is used again. */
function running({ pid, began }) {
  try { process.kill(pid, 0) } catch (error) { if (error.code !== 'EPERM') return false }
  try { const out = execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } }).trim(); return !out ? false : !began || Math.abs(Date.parse(out) - began) < 5000 } catch (error) { return error.code === 'ENOENT' }
}
import { execFileSync } from 'node:child_process'
if (process.argv[1] && (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })()) relay(process.argv.slice(2)).then(code => { process.exitCode = code }, error => { const is = plainError(error); console.error(`${is.message}\n${is.next}`); process.exitCode = 1 })
