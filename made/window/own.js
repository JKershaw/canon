// Software that was there before its description: from then on nothing says that it was not built
// (canon/app/window.md, "Starting"). `status` says with `own`, at each part, where such software lies. It says nothing
// while the description is only one sentence, so for a folder that was started so, this browser remembers it as well.
import { kept } from './dom.js'

/** Software that was there already and that nobody has tried yet: it is tried first, and not built. */
export const untried = p => !!p?.own && !p.true && !p.not_true && !p.cannot_tell && !p.accepted && !p.stale && !p.conflicting
/** Whether what is in use here was there already. */
export const thereAlready = (place, parts) => isOwn(place) || [...parts].some(p => p.own)

/** A step that tries only such software says that it is there already (canon/app/window.md, "The next step"). */
function tries(step, parts) {
  const names = step?.to?.offer?.kind === 'check' ? step.to.offer.parts : null
  if (!names?.length || !names.every(name => untried(parts?.find(p => p.name === name)))) return step
  return { ...step, text: step.text.replace(/^Nobody has tried (.+?) yet\. Have (it|them) checked\./, (all, what, it) => `${what} ${it === 'it' ? 'is' : 'are'} there already, and nobody has tried ${it} yet. Check ${it}.`) }
}
/** `status` or `standing` with that step, as it stands in `next` and among the sentences. */
export function there(name, value, parts) {
  if (!value) return value
  const said = list => list?.map(s => s.kind === 'help' ? tries(s, parts) : s)
  return name === 'standing' ? said(value) : { ...value, next: tries(value.next, value.parts), sentences: said(value.sentences) }
}

/** A short mark for a folder. It goes into a cookie, which all projects on this computer share, so no path does. */
const mark = place => { let n = 2166136261; for (const c of String(place)) n = Math.imul(n ^ c.codePointAt(0), 16777619); return (n >>> 0).toString(36) }
const marks = (name = 'canon_own') => { try { return new RegExp(`(?:^|; )${name}=([\\w.]*)`).exec(document.cookie)?.[1].split('.').filter(Boolean) ?? [] } catch { return [] } }
function share(what, name = 'canon_own') { try { const all = marks(name); if (!all.includes(mark(what))) document.cookie = `${name}=${[...all, mark(what)].slice(-100).join('.')}; Max-Age=31536000; Path=/; SameSite=Strict` } catch {} }

// Failed work of another project that somebody has said they saw. The app can be told that only about the project whose
// window this is, so for the others the window keeps it, where all windows of this browser find it.
const piece = (place, job) => `${place} ${job.number} ${job.started}`
export const sawWork = (place, job) => share(piece(place, job), 'canon_saw')
export const hasSeen = (place, job) => marks('canon_saw').includes(mark(piece(place, job)))

export function remember(place) { kept.set('own software ' + place, true); share(place) }
export function isOwn(place) {
  if (!place) return false
  if (!kept.get('own software ' + place)) return marks().includes(mark(place))
  share(place); return true
}

// What the app says of something that was never built, and what stands here in its place.
const WHOLE = /^Nothing is built yet, so nobody can know\b/
const NEXT = /^.*?\bbuilt yet\. Have (it|them) built\./
const reworded = text => typeof text !== 'string' ? text : text
  .replace(NEXT, (all, what) => `Have ${what === 'it' ? 'a second one' : 'second ones'} built beside your own, from these pages.`)
  .replace(/^(.+?) (?:is|are) made anew, because (?:it was|they were) never built\./, '$1 is made beside your own, which stays as it is.')
  .replace(/^it was never built$/, 'your own stays as it is, and this is made beside it')
  .replace(/^(?:It was never built|Nothing of it is built yet)\.$/, '')
  .replace(/^Nothing is built yet, so nothing can be tried\.$/, 'So far there is only your own, so there is nothing from these pages to try.')
  .replace(/^(.+?) isn[’']t built yet(, so it can[’']t be tried)?\.$/, (all, name, tried) => `So far there is only your own ${name}${tried ? ', so there is nothing from these pages to try' : ''}.`)
  .replace(/^Have it built first\.$/, 'Have the second one built first.')
  .replace(/\bisn[’']t built, so nothing can be known about how it behaves\./, 'has nothing made from the pages there, so nothing can be known about how that behaves.')
const sentences = list => Array.isArray(list) ? list.filter(s => !WHOLE.test(s.text)).map(s => ({ ...s, text: reworded(s.text) })) : list

/** That nothing is built yet is said in one place, which is the step: where the step says it, no other sentence does. */
export function once(name, value) {
  if (!value || !['standing', 'status', 'review'].includes(name)) return value
  const list = name === 'standing' ? value : value.sentences
  if (!Array.isArray(list)) return value
  const says = s => s && /\bbuilt yet\b/.test(s.text ?? '') && !WHOLE.test(s.text)
  if (!(says(value.next) || list.some(says))) return value
  const rest = list.filter(s => !WHOLE.test(s.text))
  return name === 'standing' ? rest : { ...value, sentences: rest }
}
/** An answer of the app as it is shown for software that was there before. */
export function tidy(name, value) {
  if (!value) return value
  if (name === 'standing') return sentences(value)
  if (name === 'status') return { ...value, sentences: sentences(value.sentences), next: value.next && { ...value.next, text: reworded(value.next.text) }, parts: value.parts?.map(p => ({ ...p, why: reworded(p.why) })) }
  if (name === 'review') return { ...value, sentences: sentences(value.sentences), unknown: value.unknown?.map(reworded) }
  if (name === 'compare') return { ...value, unknowns: value.unknowns?.map(reworded) }
  if (name === 'offer') return { ...value, says: value.says?.map(reworded), jobs: value.jobs?.map(j => ({ ...j, why: reworded(j.why) })) }
  return value
}
export const tidyRefusal = e => ({ ...e, message: reworded(e.message), next: reworded(e.next) })
/** The rows of the log, each by its own folder. */
export const tidyProjects = list => list.map(p => isOwn(p.place) && p.how === 'Nothing is built yet.' ? { ...p, how: 'Your own stays as it is.' } : p)
