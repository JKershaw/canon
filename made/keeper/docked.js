// A part that exists twice: what is known about it, what both answered, and what the owner said
// (canon/app/keeper/docked.md). The three files lie in canon/docking/PART/.
import { Refusal, isObject, now, many, capital, listed } from './util.js'
import { commitsOf } from './history.js'
import { gitIn } from './git.js'
import { stat } from './store.js'

const bad = (message, next) => new Refusal('bad_input', message, next)
const KINDS = ['today', 'new', 'purpose', 'open', 'either']
const plainName = name => typeof name === 'string' && name !== '' && name !== '*' && name !== '.' && name !== '..' && !/[\\/\0]/.test(name)
export const dockedAt = (part, file) => `canon/docking/${part}/${file}`
const isText = value => typeof value === 'string'

/** Whether there is a `docked.json` for this part: without one, the folder counts as nothing. */
export const hasDocked = (raw, part) => plainName(part) && raw.files?.get(dockedAt(part, 'docked.json')) != null

/** What is wrong with a `docked.json`, as a few things in words. Only what isn't in brackets on the page has to be there. */
function troubles(docked) {
  const out = []
  const lacks = (value, ...keys) => keys.filter(key => value[key] === undefined)
  const top = lacks(docked, 'part', 'page', 'names', 'about', 'differences', 'rounds', 'questions')
  if (top.length) out.push(`has no ${listed(top.map(key => `\`${key}\``))}`)
  if (docked.names !== undefined && !(isObject(docked.names) && isText(docked.names.today) && isText(docked.names.new))) out.push('has `names` without what the two are called')
  if (docked.ask !== undefined && !(isObject(docked.ask) && isText(docked.ask.command))) out.push('has an `ask` without a `command`')
  if (docked.about !== undefined) {
    if (!isObject(docked.about)) out.push('has an `about` that isn\'t an object')
    else { const gone = lacks(docked.about, 'short', 'two', 'state', 'made_of', 'special', 'not_here'); if (gone.length) out.push(`has an \`about\` without ${listed(gone.map(key => `\`${key}\``))}`) }
  }
  for (const [key, need] of [['differences', ['id', 'title', 'today', 'new', 'kind', 'why']], ['questions', ['id', 'question', 'background', 'options', 'recommended', 'because']], ['rounds', ['number', 'when', 'words', 'built', 'found', 'changed', 'dollars']]]) {
    const list = docked[key]
    if (list === undefined) continue
    if (!Array.isArray(list)) { out.push(`has \`${key}\` that isn't a list`); continue }
    const bads = list.map((one, i) => !isObject(one) ? `item ${i + 1} of \`${key}\` isn't an object` : (() => { const gone = lacks(one, ...need); return gone.length ? `${key === 'rounds' ? `round ${one.number ?? i + 1}` : `"${one.id ?? `item ${i + 1}`}"`} in \`${key}\` has no ${listed(gone.map(k => `\`${k}\``))}` : null })()).filter(Boolean)
    out.push(...bads.slice(0, 3), ...(bads.length > 3 ? [`${many(bads.length - 3, 'more thing')} in \`${key}\` are missing too`] : []))
    if (key === 'differences') for (const one of list) if (isObject(one) && one.kind !== undefined && !KINDS.includes(one.kind)) out.push(`says "${one.id}" is of a kind that isn't known: ${String(one.kind).slice(0, 30)}`)
    if (key === 'questions') for (const one of list) if (isObject(one) && one.options !== undefined && !Array.isArray(one.options)) out.push(`has options for "${one.id}" that aren't a list`)
  }
  if (docked.later !== undefined && !Array.isArray(docked.later)) out.push('has `later` that isn\'t a list')
  return out
}

/** What the owner said last about each question or difference: a Map of id to the entry that counts. */
const lastOf = list => { const out = new Map(); for (const one of list) if (isObject(one) && one.question !== undefined) out.set(one.question, one); return out }
export const answered = one => Boolean(one) && (one.answer !== null && one.answer !== undefined || isText(one.words) && one.words.trim() !== '')

/**
 * All that is known about one docked part, read from the files: `null` if it isn't docked. The rest is worked out here,
 * except `stale`, which needs git.
 */
export function knownOf(raw, name) {
  if (!hasDocked(raw, name)) return null
  const wrong = []
  const load = file => {
    const data = raw.files.get(dockedAt(name, `${file}.json`))
    if (data == null) return null
    try { return JSON.parse(data.toString('utf8')) } catch (error) { wrong.push(`${file}.json can't be read: it isn't written as JSON (${String(error.message).replace(/\s+/g, ' ').slice(0, 120)}).`); return null }
  }
  let docked = load('docked'), seen = load('seen'), decided = load('decided')
  if (docked !== null && !isObject(docked)) { wrong.push('docked.json can\'t be used: it isn\'t an object.'); docked = null }
  else if (docked) { const bits = troubles(docked); if (bits.length) wrong.push(`docked.json isn't complete: it ${bits.join(', and ')}.`) }
  if (seen !== null && !(isObject(seen) && Array.isArray(seen.asked))) { wrong.push('seen.json can\'t be used: it has no list of what was asked.'); seen = null }
  if (decided !== null && !(isObject(decided) && Array.isArray(decided.list))) { wrong.push('decided.json can\'t be used: it has no `list`.'); decided = null }
  // A file that was written without this or that is read as well as it can be.
  const objects = value => (Array.isArray(value) ? value : []).filter(isObject)
  const differences = objects(docked?.differences), questions = objects(docked?.questions), asked = objects(seen?.asked), list = decided ? decided.list.filter(isObject) : null
  const counts = Object.fromEntries(KINDS.map(kind => [kind, differences.filter(one => one.kind === kind).length]))
  const last = lastOf(list ?? [])
  const waiting = questions.filter(one => one.id !== undefined && !answered(last.get(one.id))).map(one => one.id)
  const named = new Set(differences.flatMap(one => Array.isArray(one.asked) ? one.asked : []))
  const unexplained = asked.filter(one => one.same !== true && !named.has(one.id)).map(one => one.id)
  // What none of the things that show a difference found different the last time. Only where something could be asked.
  const different = new Set(asked.filter(one => one.same !== true).map(one => one.id))
  const gone = seen ? differences.filter(one => Array.isArray(one.asked) && one.asked.length && !one.asked.some(id => different.has(id))).map(one => one.id) : []
  return { part: name, docked, seen, decided: list, counts, waiting, unexplained, gone, stale: false, wrong, going: null }
}

/** The docked parts of a project, in the order of its parts: [{ name, known }]. */
export const dockedParts = (raw, d) => d.parts.filter(part => part.name !== '*').flatMap(part => { const known = knownOf(raw, part.name); return known ? [{ name: part.name, known }] : [] })

/** What stands in the first sentences for one part: that it exists twice, and in how many things they differ. */
export function twice({ name, known }) {
  const first = `${capital(name)} exists twice, the one in use and one made from these pages.`
  if (!known.docked) return `${first} What is known about the two can't be read now.`
  const n = Array.isArray(known.docked.differences) ? known.docked.differences.length : 0
  return `${first} ${n ? `They differ in ${many(n, 'thing')}.` : 'Nobody has found anything in which they differ.'}`
}
/** What nobody has explained, as a sentence of what is wrong. */
export const unexplainedSays = ({ name, known }) => known.unexplained.length ? `Between the two of ${name}, ${many(known.unexplained.length, 'thing')} came out different that nobody has explained.` : null
/** "2 questions about Bookings wait for you." */
export const waitingSays = ({ name, known }) => known.waiting.length ? `${many(known.waiting.length, 'question')} about ${name} ${known.waiting.length === 1 ? 'waits' : 'wait'} for you.` : null

/** Parts that exist twice and were never built here: nothing about them is due. */
export const neverBuilt = (raw, d, s) => dockedParts(raw, d).filter(one => !s.part(one.name)?.build)

// ---- the Keeper's side

export function dockedWith(core, change) {
  const { looking, at } = core
  /** Which part is meant: the first, without a name. */
  const named = async (given, { raw, d } = {}) => {
    if (!raw) ({ raw, d } = await core.current())
    const list = dockedParts(raw, d)
    if (given === undefined || given === null) { if (!list.length) throw new Refusal('not_found', 'Nothing here exists twice.', 'A part that does has its files in canon/docking/PART/.'); return list[0] }
    if (typeof given !== 'string') throw bad('A part is named by its name.', 'Give the name of one.')
    const one = list.find(one => one.name === given)
    if (!one) { const part = d.part(given) ?? null; throw new Refusal('not_found', part ? `${given} isn't docked: there is no docked.json for it in canon/docking/${given}/.` : `There is no part called ${given}.`, list.length ? `These exist twice: ${listed(list.map(one => one.name))}.` : 'Nothing here exists twice.') }
    return one
  }

  // How far asking both has come, for as long as it goes: part -> { done, of }.
  const going = new Map()

  /** When the page was last committed or saved, as milliseconds, or null if nobody knows. */
  async function pageTime(raw, page) {
    const id = String(page).replace(/^canon\//, ''), folder = raw.folder ?? 'canon'
    let latest = null
    const more = ms => { if (typeof ms === 'number' && !Number.isNaN(ms) && (latest === null || ms > latest)) latest = ms }
    // Saved with the app, or found changed by it. What it found when it first looked is no change.
    for (const one of core.past?.all() ?? []) if (!one.first && one.pages.includes(id)) more(Date.parse(one.when))
    try {
      if (looking) { if (raw.kind === 'commit' || raw.rev) { const by = gitIn(core.repo.folder, { bare: true }); for (const one of await commitsOf(by, { rev: raw.rev, folders: [`${folder}/${id}`], most: 1 })) more(Date.parse(one.when)) } }
      else {
        const in_ = await core.inGit()
        if (in_?.head) {
          for (const one of await commitsOf(core.git, { prefix: in_.prefix, folders: [`${folder}/${id}`], most: 1 })) more(Date.parse(one.when))
          // What was changed since and isn't committed yet was saved when the file was.
          if ((await core.uncommitted()).includes(`${folder}/${id}`)) more(stat(at(folder, id))?.mtimeMs)
        }
      }
    } catch {}
    return latest
  }

  async function one(known, raw) {
    const out = { ...known, going: going.get(known.part) ?? null }
    if (known.seen && known.docked && isText(known.docked.page) && isText(known.seen.when)) {
      const then = Date.parse(known.seen.when), page = await pageTime(raw, known.docked.page)
      out.stale = page !== null && !Number.isNaN(then) && page > then
    }
    return out
  }

  async function docked({ part } = {}) {
    const { raw, d } = await core.current(), list = dockedParts(raw, d)
    if (part === undefined || part === null) {
      return Promise.all(list.map(async ({ name, known }) => {
        const one = [{ name, known }]
        return { part: name, page: known.docked?.page ?? null, name, sentence: [twice(one[0]), unexplainedSays(one[0])].filter(Boolean).join(' '), differences: Array.isArray(known.docked?.differences) ? known.docked.differences.length : 0, waiting: known.waiting.length, unexplained: known.unexplained.length, when: known.seen?.when ?? null }
      }))
    }
    const found = await named(part, { raw, d })
    const all = await one(found.known, raw)
    return { part: found.name, page: all.docked?.page ?? null, name: found.name, docked: all.docked, seen: all.seen, decided: all.decided, counts: all.counts, waiting: all.waiting, unexplained: all.unexplained, gone: all.gone, stale: all.stale, wrong: all.wrong, going: all.going }
  }

  /** What the owner said about a question or a difference. */
  async function settle({ part, question, answer, words, by: said } = {}) {
    core.writable('decided')
    if (typeof question !== 'string' || !question) throw bad('It wasn\'t said which question or difference.', 'Give its id.')
    if (answer !== undefined && answer !== null && typeof answer !== 'string') throw bad('An answer is the id of one of the choices.', 'Give it, or null.')
    if (words !== undefined && words !== null && typeof words !== 'string') throw bad('What the owner said is a text.', 'Give a text, or null.')
    const { raw, d } = await core.current(), found = await named(part, { raw, d }), docked = found.known.docked
    const asked = (Array.isArray(docked?.questions) ? docked.questions : []).find(one => isObject(one) && one.id === question)
    const about = (Array.isArray(docked?.differences) ? docked.differences : []).find(one => isObject(one) && one.id === question)
    if (!asked && !about) throw new Refusal('not_found', `${found.name} has no question or difference called ${question}.`, 'Look at what is known about it, and use an id from there.')
    if (answer !== undefined && answer !== null && asked && !(Array.isArray(asked.options) ? asked.options : []).some(one => isObject(one) && one.id === answer)) throw new Refusal('not_found', `${question} has no choice called ${answer}.`, `The choices are: ${listed((asked.options ?? []).map(one => one?.id).filter(Boolean))}.`)
    if (answer !== undefined && answer !== null && !asked) throw bad(`${question} is a difference, and a difference is answered in words.`, 'Say it in `words`.')
    const text = typeof words === 'string' && words.trim() ? words : null
    // An answer that an AI gave in a terminal says so, and then has the owner's words.
    const by = said === 'ai' ? 'ai' : 'person'
    const entry = { question, answer: answer ?? null, words: text, when: now(), by }
    await core.write(async w => {
      const file = at(dockedAt(found.name, 'decided.json'))
      // What is there now, as the lock holds it: the list only grows.
      const data = w.raw.files.get(dockedAt(found.name, 'decided.json'))
      let list = []
      if (data != null) { let value = null; try { value = JSON.parse(data.toString('utf8')) } catch {} if (!(isObject(value) && Array.isArray(value.list))) throw new Refusal('failed', 'decided.json can\'t be read, so nothing is added to it.', 'Mend that file, or take it away.'); list = value.list }
      w.changes.json(file, { list: [...list, entry] })
    }, { quietly: true })
    await core.poke(['docked', 'standing', 'status', 'projects', 'project'])
    return { question, answer: entry.answer, words: entry.words, when: entry.when, by }
  }

  /** What came of asking both: writes `seen.json`, and says how many were the same and what has changed. */
  async function asked(part, given) {
    core.writable('asked')
    if (!isObject(given)) throw bad('What came of asking both is an object with `about` and `asked`.', 'Give { about, asked }.')
    const list = given.asked
    if (!Array.isArray(list) || list.some(one => !isObject(one) || one.id === undefined || one.id === null)) throw bad('`asked` is a list of what both did, each with an `id`.', 'Give the list as it came.')
    if (new Set(list.map(one => one.id)).size !== list.length) throw bad('Two things that were asked have the same `id`.', 'Give each thing one id.')
    const { raw, d } = await core.current(), found = await named(part, { raw, d })
    const about = isObject(given.about) ? given.about : null
    let result = null
    await core.write(async w => {
      // After what the write itself notices of the pages: a page that was changed before this is not changed since.
      const when = now()
      const data = w.raw.files.get(dockedAt(found.name, 'seen.json'))
      let before = null
      if (data != null) { try { before = JSON.parse(data.toString('utf8')) } catch {} }
      if (before !== null && !(isObject(before) && Array.isArray(before.asked))) before = null
      const like = (one, side) => JSON.stringify(isObject(one?.[side]) ? one[side].like ?? null : null)
      const was = before ? new Map(before.asked.filter(isObject).map(one => [one.id, one])) : null
      let changed = null
      if (was) { changed = []; const now_ = new Map(list.map(one => [one.id, one])); for (const one of list) { const old = was.get(one.id); if (!old || like(old, 'today') !== like(one, 'today') || like(old, 'new') !== like(one, 'new')) changed.push(one.id) } for (const id of was.keys()) if (!now_.has(id)) changed.push(id) }
      const same = list.filter(one => one.same === true).length
      const earlier = before && Array.isArray(before.runs) ? before.runs : []
      const run = { when, asked: list.length, same, changed, about }
      const seen = { when, about, asked: list, runs: [run, ...earlier].slice(0, 20) }
      w.changes.json(at(dockedAt(found.name, 'seen.json')), seen)
      const named_ = new Set((Array.isArray(found.known.docked?.differences) ? found.known.docked.differences : []).flatMap(one => isObject(one) && Array.isArray(one.asked) ? one.asked : []))
      result = { asked: list.length, same, changed, unexplained: list.filter(one => one.same !== true && !named_.has(one.id)).map(one => one.id) }
    }, { quietly: true })
    going.delete(found.name)
    await core.poke(['docked', 'standing', 'status', 'projects', 'project'])
    return result
  }

  /** How far asking both has come: `{ done, of }`, or null when that is over. */
  async function asking(part, how) {
    const { raw, d } = await core.current(), found = await named(part, { raw, d })
    if (how === null || how === undefined) going.delete(found.name)
    else if (isObject(how)) going.set(found.name, { done: Number(how.done) || 0, of: how.of === null || how.of === undefined ? null : Number(how.of) })
    else throw bad('How far asking has come is `{ done, of }`, or null.', 'Give one of them.')
    await core.poke(['docked'])
    return null
  }

  return { table: { docked, settle }, calls: { asked, asking } }
}
