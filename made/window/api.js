// Asking and doing, over the network, or from project.json if this is a copy to show.
import { once as unrepeated, isOwn, tidy, tidyRefusal, tidyProjects, there } from './own.js'

const base = new URL('.', location.href.split('#')[0])
let word = null, version = 'new'
export let copy = null            // { day, ask } in a copy to show
export let problem = null         // what to say instead of everything else, as { text, next }

const answers = new Map(), listeners = new Set()
let lostSince = null, quiet = null
/** Since when the app hasn't answered, once that is longer than five seconds, or null. */
export const away = () => quiet
export const onNews = f => { listeners.add(f); return () => listeners.delete(f) }
const tell = names => { for (const f of [...listeners]) f(names) }

export class Refused extends Error { constructor(e) { super(e?.message ?? 'That didn’t work.'); Object.assign(this, e); this.code ??= 'failed' } }
const sleep = ms => new Promise(done => setTimeout(done, ms))

function lost() {
  if (lostSince) return
  lostSince = Date.now()
  setTimeout(() => { if (lostSince && !quiet) { quiet = lostSince; tell(['away']) } }, 5000)
}
function found() { if (!lostSince) return; const was = quiet; lostSince = quiet = null; if (was) { answers.clear(); tell(['away', 'all']) } }

/** One request. Gives the answer, throws what the app refused, or gives undefined if it wasn't the app that answered. */
async function once(way, input) {
  let response, value
  try {
    response = await fetch(new URL(way, base), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Canon': word, 'X-Canon-Version': version }, body: JSON.stringify(input ?? {}), cache: 'no-store' })
    if (!/json/.test(response.headers.get('content-type') ?? '')) throw 0
    value = await response.json()
  } catch { lost(); return undefined }
  if (!response.ok) {
    if (!value?.error?.message) { lost(); return undefined }
    found()
    if (response.status === 403) { problem = { text: value.error.message, next: value.error.next }; tell(['problem']) }
    throw new Refused(value.error)
  }
  version = response.headers.get('x-canon-version') ?? version
  found()
  return value
}

/** Asks, and goes on trying until the app answers. */
export async function ask(name, input) {
  if (copy) return fromCopy(name, input)
  if (name === 'projects') return tidyProjects(await asked(name, input))
  if (!TIDIED.includes(name)) return asked(name, input)
  const own = isOwn((await get('project')).place)
  try {
    let value = await asked(name, input)
    if (name === 'status' || name === 'standing') value = there(name, value, name === 'standing' ? (await get('status', input).catch(() => null))?.parts : null)
    return own ? tidy(name, value) : unrepeated(name, value)
  } catch (error) { throw own && error instanceof Refused ? new Refused(tidyRefusal({ ...error, message: error.message })) : error }
}
const TIDIED = ['standing', 'status', 'review', 'compare', 'offer']
async function asked(name, input) {
  for (let wait = 300; ; wait = Math.min(2000, wait * 1.5)) {
    const value = await once('ask/' + name, input)
    if (value !== undefined) return value
    await sleep(wait)
  }
}
/** The same, remembered until news says that it has changed. */
export function get(name, input) {
  const key = name + ' ' + JSON.stringify(input ?? {})
  if (!answers.has(key)) { const p = ask(name, input); answers.set(key, p); p.catch(() => { if (answers.get(key) === p) answers.delete(key) }) }
  return answers.get(key)
}
/** The same, with something else in its place if the app doesn't have it. */
export const maybe = (name, input, or = null) => get(name, input).catch(() => or)

export async function act(name, input) {
  if (copy) throw new Refused({ code: 'looking', message: 'This is a copy to look at.', next: 'Nothing can be changed in it.' })
  const value = await once('do/' + name, input)
  if (value === undefined) throw new Refused({ code: 'failed', message: 'Canon isn’t answering, so nobody knows whether that was done.', next: 'Look again when it is back. What you typed is still here.' })
  forget(null)
  return value
}
/** A commit changes no file that the app tells about. So whoever shows how it stands asks for a snapshot, and if that is
 * another one than the one they have, everything is asked anew. */
export async function retake() {
  if (copy || !answers.has('review {}')) return
  const old = await answers.get('review {}').catch(() => null), fresh = await ask('review').catch(() => null)
  if (old?.snapshot && fresh?.snapshot && old.snapshot.id !== fresh.snapshot.id) { answers.clear(); tell(['all']) }
}
/** Something was done here, so what was known before may not hold. */
export function forget(names) {
  if (!names) answers.clear()
  else for (const key of [...answers.keys()]) { const name = key.split(' ')[0]; if (names.includes(name) || ['standing', 'review', 'bench', 'projects'].includes(name) || names.includes('all')) answers.delete(key) }
}

async function hear() {
  for (;;) {
    try {
      const response = await fetch(new URL('news', base), { headers: { 'X-Canon': word, 'X-Canon-Version': version }, cache: 'no-store' })
      if (!response.ok || !/event-stream|text\/plain/.test(response.headers.get('content-type') ?? '')) throw 0
      if (lostSince) { found(); answers.clear(); tell(['all']) }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let rest = ''
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        rest += value
        const rows = rest.split('\n'); rest = rows.pop()
        for (const row of rows) if (row.startsWith('data: ')) { try { const names = JSON.parse(row.slice(6)); if (Array.isArray(names)) { forget(names); tell(names) } } catch {} }
      }
    } catch {}
    lost()
    await sleep(800)
  }
}

const NAMED = { bench: 'page', job: 'number', versions: 'page', docked: 'part' }
function fromCopy(name, input = {}) {
  const all = copy.ask, not = () => Promise.reject(new Refused({ code: 'not_found', message: 'That isn’t in this copy.', next: 'Look at it in Canon itself.' }))
  if (name === 'projects') return Promise.resolve([])
  // `docked` without a part is the list: one line for each part, worked out from what the copy has of each.
  if (name === 'docked' && !input?.part) return Promise.resolve(Array.isArray(all.docked) ? all.docked : Object.values(all.docked ?? {}).map(d => ({ part: d.part, page: d.page, name: d.name, sentence: d.sentence ?? null, differences: d.docked?.differences?.length ?? 0, waiting: d.waiting?.length ?? 0, unexplained: d.unexplained?.length ?? 0, when: d.seen?.when ?? null })))
  if (NAMED[name]) { const one = all[name]?.[input?.[NAMED[name]]]; return one ? Promise.resolve(one) : not() }
  if (['standing', 'status'].includes(name) && all[name]) {
    // The page says `{ project, pages }`. `canon share` as it is writes the answer itself with `pages` in it, and for `standing` `sentences`.
    const v = all[name], one = input?.page ? v.pages?.[input.page] : v.project ?? (name === 'standing' ? v.sentences : v)
    return one ? Promise.resolve(one) : not()
  }
  if (name === 'find') {
    const words = String(input.words ?? '').toLowerCase().split(/\s+/).filter(Boolean)
    return Promise.resolve(all.project.pages.flatMap(p => p.lines.filter(l => words.every(w => l.text.toLowerCase().includes(w))).map(l => ({ page: p.id, line: l.number, text: l.text }))))
  }
  if (name === 'packs' && all.packs) return Promise.resolve(input?.name ? all.packs.filter(p => p.name === input.name) : all.packs)
  if (name === 'costs' && all.costs && input?.part) { const jobs = all.costs.jobs.filter(j => j.part === input.part); return Promise.resolve({ ...all.costs, jobs }) }
  if (name === 'proposed' && all.proposed && input?.number) return Promise.resolve(all.proposed.filter(p => p.number === input.number))
  return all[name] === undefined ? not() : Promise.resolve(all[name])
}

/** The address of a picture that an answer names, as `seen/FILE` or `light/FILE`. */
export const pictureAt = name => { if (!name) return null; const way = name.includes('/') ? name : 'seen/' + name; return new URL(way.split('/').map(encodeURIComponent).join('/') + (copy ? '' : '?word=' + encodeURIComponent(word)), base).href }

/** How an address of this computer is reached from here: as it is, or, where a browser runs the app itself, with its number in place of this one's. */
export function reach(address) {
  if (!address) return address
  let to; try { to = new URL(address) } catch { return address }
  if (!/^(localhost|127\.0\.0\.1)$/.test(to.hostname) || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return address
  const host = location.host, there = /--\d+--/.test(host) ? host.replace(/--\d+--/, `--${to.port}--`) : /^\d+--/.test(host) ? host.replace(/^\d+--/, `${to.port}--`) : null
  return there ? `${location.protocol}//${there}${to.pathname}${to.search}${to.hash}` : address
}

/** Finds out what this window is for, and what stood behind the # in its address. Gives the way that was asked for. */
export async function begin() {
  let hash = ''
  try { hash = decodeURI(location.hash.slice(1)) } catch { hash = location.hash.slice(1) }
  // The word stands alone, or before a way. A page can stand there as well, as app/window.md:7.
  let way = hash
  const front = hash.split('/')[0]
  if (hash && front && !/\.md\b/.test(front) && (front === hash || front.length >= 16)) { word = front; way = hash.slice(front.length) }
  const key = 'canon word ' + base.pathname
  try { if (word) sessionStorage.setItem(key, word); else word = sessionStorage.getItem(key) } catch {}
  if (way && !way.startsWith('/')) way = '/words/' + way
  else if (/^\/[^?]*\.md(:\d+)?$/.test(way) && !/^\/(words|picture)\//.test(way)) way = '/words' + way
  // Beside project.json it is a copy to show.
  try {
    const response = word ? null : await fetch(new URL('project.json', base), { cache: 'no-cache' })
    if (response?.ok) { const value = await response.json(); if (value?.ask?.project) copy = value }
  } catch {}
  history.replaceState(null, '', base.pathname + location.search + (way ? '#' + encodeURI(way) : ''))
  if (!copy && !word) problem = { alone: true }
  else if (!copy) hear()
  return way
}
