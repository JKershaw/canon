// What only Work uses (canon/app/keeper/calls.md).
import { printsOf } from './own.js'
import fs from 'node:fs'
import path from 'node:path'
import { Refusal, hash, hashOf, now, isObject, flat, words, listed, alike, bareWords, inside, money, LITTER } from './util.js'
import { isFolder, isFile, readText, readJson, writeWhole, filesIn, madeFiles, locked } from './store.js'
import { lineWith } from './pages.js'
import { isPack } from './describe.js'
import { onShelf } from './packs.js'
import { stateOf, inARow, RUNNING } from './state.js'
import { notesOf } from './folders.js'
import { limitsOf } from './price.js'
import { partIn } from './asks.js'
import { perhaps } from './core.js'
import { leftBy } from './verified.js'
import { bare } from './change.js'

const bad = (message, next) => new Refusal('bad_input', message, next)
const LETTERS = 'abcdefghijklmnopqrstuvwxyz'
const rowsOf = text => String(text ?? '').split(/\r?\n/).filter(row => row.trim()).flatMap(row => { try { const one = JSON.parse(row); return isObject(one) ? [one] : [] } catch { return [] } })
const over = state => !RUNNING.includes(state)

export function calls(core, change, use, asks, tests) {
  const { root, me, place, looking } = core, { write, built } = change
  const jobAt = (number, ...way) => path.join(asks.jobsRoot, 'builds', String(number), ...way)

  // ---- work that begins and ends

  /** Everything that is read from the pages as a job sees them: as they are, or with the lines of a proposal. */
  function seenBy(v, proposal) {
    if (proposal == null) return { d: v.d, s: v.s }
    const d = change.asProposed(v, Number(proposal))
    return { d, s: d === v.d ? v.s : stateOf({ ...d, raw: v.raw }, { packs: v.own }) }
  }

  async function begin(input = {}) {
    const { kind, part = null, pages, lines, eyes, from, message, answer, proposal, about } = input
    if (!['read', 'build', 'check', 'sort', 'sentences', 'verify', 'say', 'take', 'light', 'explain', 'contradictions'].includes(kind)) throw bad(`There is no work of the kind ${kind}.`, 'Look at the list of kinds.')
    if (looking) {
      if (kind !== 'explain') core.writable('built or checked')
      return beginAway(input)
    }
    return change.write(async w => {
      const { d, s } = seenBy(w, proposal), own = part === null ? null : partIn(d, part), left = []
      // Something that was there before its description counts as built from the pages as they are, once somebody checks it.
      let adopted = null
      // Software of one's own is taken again when somebody has changed it since it was last tried.
      if (kind === 'check' && own && proposal == null) for (const one of own.name === '*' ? [] : [own.name]) {
        const now_ = s.builds.get(one)?.now, mine_ = s.part(one)?.own
        if (mine_?.at && (!now_ || now_.files !== hashOf(printsOf(core.at(mine_.at), mine_.all)))) adopted = use.adoptOne(w, d, s, one)
      }
      const all = own ? s.lines.get(own.name) : [], numbers = Array.isArray(lines) ? lines.map(one => isObject(one) ? one.number ?? one.line : one) : null
      let mine = numbers ? numbers.map(n => { const one = all.find(line => line.number === Number(n)); if (!one) throw new Refusal('not_found', `${own ? own.name === '*' ? 'The whole' : own.name : 'This'} has no line ${n}.`, 'Look at the lines as they are now.'); return one }) : kind === 'build' ? all : []
      // Without a list, whoever turns lines gets those that nobody has turned in these words.
      if (kind === 'sentences' && !numbers && own) { const todo = (await tests.verifying(own.name))?.todo ?? []; mine = all.filter(line => todo.some(one => one.page === line.page && one.line === line.text)) }
      if (kind === 'check' && own && eyes !== 'wish') {
        const taken = new Map()
        for (const job of w.raw.jobs) if (job.kind === 'check' && RUNNING.includes(job.state) && job.part === own.name && (job.eyes ?? 'lines') === (eyes ?? 'lines') && (job.proposal ?? null) === (proposal ?? null) && isFile(jobAt(job.number, 'lines.json'))) for (const one of job.trying ?? []) taken.set(one, job.number)
        for (const line of mine) { const by = taken.get(`${line.page}\n${line.text}`); if (by) left.push({ line: line.number, job: by }) }
        mine = mine.filter(line => !left.some(one => one.line === line.number))
        if (!mine.length && left.length) { const jobs = [...new Set(left.map(one => one.job))]; throw new Refusal('nothing', `Every line that was asked for is being tried already, by ${jobs.length === 1 ? `job ${jobs[0]}` : `the jobs ${listed(jobs.map(String))}`}.`, 'Wait for it.', { jobs, left }) }
      }
      const number = change.next(w, 'job'), folder = jobAt(number), mends = kind === 'build' && own && own.name !== '*' ? w.s.mendsOf(own.name).whole : []
      // The answers of the lines that the builder wasn't given go on counting. A caller that only hands over the whole part hasn't said which
      // lines it was given, so those are the ones that are new, changed or to mend since the build that it goes on from.
      let told = input.changed ?? about
      const state = from != null && own && own.name !== '*' ? s.part(own.name) : null
      if (!told && state && Number(from) === state.build?.number && !state.since.unknown && !state.since.own?.length && (!numbers || all.every(line => numbers.some(n => Number(n) === line.number)))) told = [...state.since.rows.filter(row => row.is !== null).map(row => ({ page: row.page, line: row.is })), ...state.mends.own.map(line => ({ page: line.page, line: line.text }))]
      const given = told, changed = from == null ? undefined : [
        ...(Array.isArray(given) ? given : numbers ?? []).map(one => { if (isObject(one)) return { page: one.page, line: one.line ?? one.text }; const line = all.find(line => line.number === Number(one)); return line ? { page: line.page, line: line.text } : null }).filter(Boolean),
        ...mends.map(line => ({ page: line.page, line: line.text })),
      ].filter((one, i, list) => list.findIndex(other => other.page === one.page && other.line === one.line) === i)
      const count = changed ? changed.length : mine.length + mends.length
      const job = {
        number, kind, part: own?.name ?? null, pages: Array.isArray(pages) ? pages : own ? own.pages : [...d.pages.keys()], ...(kind === 'check' ? { eyes: eyes ?? 'lines' } : {}), lines: count,
        again: (changed ? changed.map(one => all.find(line => line.page === one.page && line.text === one.line)).filter(Boolean) : mine).filter(line => line.list.length).length,
        worker: input.worker ?? null, model: input.model ?? null, ...(input.effort != null ? { effort: input.effort } : {}), started: input.started ?? (input.state === 'waiting' ? null : now()), ended: null, state: input.state ?? 'running', why: input.why ?? null, cost: null, dollars: input.dollars ?? null, minutes: input.minutes ?? null,
        ...(kind === 'build' ? { in_use: false } : {}), ...(from != null ? { from, changed } : {}), ...(input.round != null ? { round: input.round } : {}), ...(proposal != null ? { proposal: Number(proposal) } : {}), ...(input.missed ? { missed: input.missed } : {}),
      }
      if (kind === 'build' || kind === 'check') job.made_from = own ? use.madeFrom(d, s, own.name, { own: w.own }) : {}
      if (kind === 'light') job.made_from = Object.fromEntries(job.pages.filter(id => d.pages.has(id)).map(id => [id, d.pages.get(id).hash]))
      if (kind === 'check' && own && own.name !== '*') job.build = adopted ?? s.builds.get(own.name)?.now?.number ?? null
      if (kind === 'check' && eyes !== 'wish') job.trying = mine.map(line => `${line.page}\n${line.text}`)
      change.putJob(w, job)
      // What the tests saw of a line that isn't true by them alone, without the text of any test.
      const heard = line => kind === 'check' && eyes !== 'wish' && own ? leftBy(w.raw).heard(own.name, job.build ?? null, line.page, line.text) : null
      w.changes.json(path.join(folder, 'lines.json'), [...mine, ...mends].map(line => ({ number: line.number, page: line.page, line: line.text, seen: heard(line), open: null, ...(line.pack ? { saw: line.saw } : {}) })))
      const shelf = onShelf(d, w.own)
      for (const id of job.made_from ? Object.keys(job.made_from).filter(id => id.endsWith('.md')) : job.pages) { const text = d.pages.get(id)?.text ?? (isPack(id) ? shelf.get(id.slice(6, -3))?.text : null); if (text != null) w.changes.write(path.join(folder, 'pages', id), text) }
      for (const [file, text] of [['message.md', message], ['answer.md', answer]]) if (typeof text === 'string') w.changes.write(path.join(folder, file), text)
      return { number, folder, ...(left.length ? { left } : {}) }
    })
  }
  /** Explaining a project that is only for looking leaves its record with the person, and not in the project. */
  const away = f => { fs.mkdirSync(asks.jobsRoot, { recursive: true, mode: 0o700 }); return locked(path.join(asks.jobsRoot, 'lock'), f) }
  async function beginAway(input) {
    const { d, raw } = await core.current()
    const done = await away(() => {
      const number = Math.max(0, ...raw.jobs.map(job => job.number), ...asks.ownJobs().map(job => job.number)) + 1
      const { message, answer, lines, about, missed, ...rest } = input
      writeWhole(jobAt(number, 'job.json'), JSON.stringify({ number, part: null, pages: [...d.pages.keys()], lines: 0, again: 0, started: input.state === 'waiting' ? null : now(), ended: null, state: 'running', why: null, cost: null, ...rest }, null, 2) + '\n', 0o600, 0o700)
      if (typeof message === 'string') writeWhole(jobAt(number, 'message.md'), message, 0o600)
      return { number, folder: jobAt(number) }
    })
    await core.poke(['jobs', 'job', 'status'])
    return done
  }
  async function wrote(number, { message, answer } = {}) {
    for (const text of [message, answer]) if (text !== undefined && text !== null && typeof text !== 'string') throw bad('What was said is a text.', 'Give it as one.')
    return job(number, { message, answer })
  }
  async function job(number, changes = {}) {
    const { message, answer, ...rest } = changes
    if (looking) return away(() => {
      const old = readJson(jobAt(number, 'job.json'), null)
      if (!old) throw new Refusal('not_found', `There is no job ${number}.`, 'Look at the list of them.')
      const next = { ...old, ...rest, number: old.number }
      writeWhole(jobAt(number, 'job.json'), JSON.stringify(next, null, 2) + '\n', 0o600)
      for (const [file, text] of [['message.md', message], ['answer.md', answer]]) if (typeof text === 'string') writeWhole(jobAt(number, file), text, 0o600)
      return next
    }).then(async next => { await core.poke(['jobs', 'job', 'status', 'explained']); return next })
    return write(async w => {
      const one = change.job(w, number)
      for (const [key, value] of Object.entries(rest)) if (value !== undefined && key !== 'number') one[key] = value
      if (one.state && over(one.state)) delete one.trying
      for (const [file, text] of [['message.md', message], ['answer.md', answer]]) if (typeof text === 'string') w.changes.write(jobAt(number, file), text)
      return one
    }, { history: false })
  }

  /** Takes over what a builder left: what was made, its notes, what it had to decide, and ideas. */
  async function keep(number, folder) {
    core.writable()
    const made = path.join(String(folder), 'made')
    if (!isFolder(made)) throw new Refusal('not_found', `There is no made/ in ${folder}.`, 'Look whether the builder has left anything.')
    return write(async w => {
      const one = change.job(w, number), { d } = one.proposal != null ? seenBy(w, one.proposal) : w
      const names = filesIn(made, (name, info) => LITTER.test(name) || name === '.git' || name === '.canon-worker' || (info.isDirectory() && /(^|\/)node_modules$/.test(name)))
      const aside = ['decided.jsonl', 'ideas.jsonl'], spare = path.join(w.changes.spare(), 'made')
      fs.mkdirSync(spare, { recursive: true })
      use.copy(made, spare, names.filter(name => !aside.includes(name)))
      one.files = hashOf(madeFiles(spare))
      w.changes.swap(spare, jobAt(number, 'made'))
      const notes = readText(path.join(made, 'NOTES.md'))
      if (notes !== null) w.changes.write(jobAt(number, 'notes.md'), core.cleaned(notes))
      const lines = readText(path.join(String(folder), 'lines.json'))
      if (lines !== null) { try { JSON.parse(lines); w.changes.write(jobAt(number, 'lines.json'), lines) } catch {} }
      // The packs that it used, and which of them it chose by itself.
      if (one.part != null && d.part(one.part)) {
        const shelf = onShelf(d, w.own), named = d.packsOf(d.part(one.part)).want, used = notesOf(notes).packs.filter(id => shelf.has(id)), all = [...new Set([...named.filter(id => shelf.has(id)), ...used])]
        one.packs = all.map(name => ({ name, chosen: !named.includes(name) }))
        one.made_from = { ...one.made_from, ...Object.fromEntries(all.filter(id => !one.made_from?.[`packs/${id}.md`]).map(id => [`packs/${id}.md`, shelf.get(id).hash])) }
        for (const id of all) w.changes.write(jobAt(number, 'pages', 'packs', `${id}.md`), shelf.get(id).text)
      }
      const decided = rowsOf(readText(path.join(made, 'decided.jsonl'))).filter(row => words(row.decided) || words(row.asked)).map(row => {
        const page = d.pages.get(String(row.page ?? '').replace(/^canon\//, '')) ?? d.pages.get(d.part(one.part)?.page) ?? null
        return { page: page?.id ?? null, line: words(row.line) && page ? lineWith(page.is.lines, flat(row.line))?.text ?? null : null, asked: words(row.asked) ?? '', decided: words(row.decided) ?? '', why: words(row.why), ...(['easily', 'hardly', 'never'].includes(row.undone) ? { undone: row.undone } : {}) }
      })
      w.changes.json(jobAt(number, 'decided.json'), decided)
      for (const row of rowsOf(readText(path.join(made, 'ideas.jsonl')))) change.idea(w, { text: row.text, page: d.pages.has(row.page) ? row.page : null, from: Number(number) })
      use.prune(w)
      return { number: Number(number), files: names.filter(name => !aside.includes(name)), decided: decided.length }
    })
  }

  /** What a checker found. */
  async function tried(number, answers, folder) {
    core.writable('checked')
    const from = folder ? isFolder(path.join(folder, 'tries')) ? path.join(folder, 'tries') : folder : null
    if (answers === undefined || answers === null) answers = from ? rowsOf(readText(path.join(from, 'answers.jsonl'))) : []
    if (!Array.isArray(answers)) throw bad('What a checker found is a list.', 'Give each answer as { line, answer, saw }.')
    const about = await core.revision()
    return write(async w => {
      const one = change.job(w, number), given = readJson(jobAt(number, 'lines.json'), []), pictures = {}, entries = new Map(), known = w.s.lines.get(one.part) ?? []
      const parts = w.d.parts.map(part => part.name).filter(name => name !== '*'), added = [], key = one.part ?? w.d.parts[0]?.name
      // An answer that comes again for the same line takes the place of the one before.
      const rows = new Map()
      for (const row of answers) { if (!isObject(row) || ![true, false, null].includes(row.answer)) continue; const n = Number(row.number ?? row.line), at = given.find(line => line.number === n && (row.page == null || row.page === line.page)) ?? (words(row.text) ? { number: n, page: row.page, line: flat(row.text) } : null); if (at) rows.set(`${at.page}\n${at.line}`, { row, at }) }
      for (const { row, at } of rows.values()) {
        const now_ = known.find(line => line.page === at.page && line.text === at.line) ?? known.find(line => line.text === at.line) ?? null, shown = now_?.shown?.entry ?? null
        const missed = one.eyes === 'missed'
        if (missed && row.answer !== false) { if (shown) entries.set(shown, { ...shown, twice: true }); continue }
        const name = change.picture(w, 'seen', `${number}-${at.number}`, row.picture, from)
        if (name) pictures[at.number] = name
        const others = Array.isArray(row.with) ? row.with.filter(name => parts.includes(name) && name !== one.part) : undefined
        // Who looks for what was missed, or tries a line again on which two disagree, was shown every answer that stood.
        const stood = (missed || now_?.conflicting) && now_ ? now_.list.filter(other => other.how.counts && !other.past && other.entry.check !== Number(number) && (!missed || other.entry === shown || !(Date.parse(other.entry.when) > Date.parse(one.started)))).map(other => other.entry.check) : []
        const knew = Array.isArray(row.knew) ? row.knew : stood.filter(n => n != null)
        if (now_?.conflicting && now_.list.some(other => other.how.counts && !other.past && other.entry.by === 'tests')) one.knew_tests = [...new Set([...one.knew_tests ?? [], `${at.page}\n${at.line}`])]
        const entry = { page: at.page, line: at.line, answer: row.answer, saw: words(row.saw) ?? '', ...(name ? { picture: name } : {}), by: row.by ?? one.worker ?? null, when: row.when ?? now(), build: one.part === '*' || one.part == null ? null : one.kind === 'build' ? Number(number) : one.build ?? null, check: one.kind === 'build' ? null : Number(number), ...(knew.length ? { knew: [...new Set(knew)] } : {}), ...(others && (others.length || !row.with.length) ? { with: others } : {}), revision: about.revision, dirty: about.dirty }
        const program = keepProgram(w, row, now_, from, `${number}-${at.number}`)
        if (program) entry.again = program
        else if (row.by === 'program' && typeof row.again === 'string') entry.again = path.basename(row.again)
        added.push(entry)
      }
      if (entries.size) w.save('answers', { ...w.known.answers, [key]: (w.known.answers[key] ?? []).map(old => { const hit = [...entries].find(([shown]) => shown.when === old.when && shown.line === old.line && shown.page === old.page && shown.check === old.check); return hit ? { ...old, twice: true } : old }) })
      // What was tried of a proposal says something about the project only once it is in use.
      if (one.proposal != null && one.part === '*') one.held = [...one.held ?? [], ...added.map(entry => ({ part: '*', ...entry }))]
      else change.addAnswers(w, key, added)
      if (from) for (const row of rowsOf(readText(path.join(from, 'ideas.jsonl')))) change.idea(w, { text: row.text, page: w.d.pages.has(row.page) ? row.page : null, from: Number(number) })
      if (one.proposal == null) unsorted(w, one, added, pictures, known)
      change.tidySeen(w)
      return { pictures, answered: added.length }
    })
  }
  /** A small program is kept for a line that is true, and firm or one that matters most, if it once said "not true" to something broken. */
  function keepProgram(w, row, line, from, name) {
    if (row.by === 'program' || typeof row.again !== 'string' || !from || row.answer !== true || !line || !(line.firm || line.matters) || !words(row.broke)) return null
    try {
      const file = path.join(from, row.again), info = fs.lstatSync(file)
      if (!info.isFile() || !inside(fs.realpathSync(from), fs.realpathSync(file)) || info.size > 1e6 || !/\.(m?js|cjs)$/.test(file)) return null
      const goal = `${name}${path.extname(file)}`, data = fs.readFileSync(file)
      w.changes.write(path.join(root, 'again', goal), data)
      // This one was left behind by a checker on this computer, so nobody has to be asked about it.
      w.after.push(() => perhaps(() => me.agree(`again ${hash(data)}`, place)))
      return goal
    } catch { return null }
  }
  /** Until somebody sorts, the list holds what the app knows by itself, without recommendations. */
  function unsorted(w, job, added, pictures, known) {
    for (const entry of added) {
      if (entry.answer === true) continue
      const line = known.find(line => line.page === entry.page && line.text === entry.line)
      if (line?.held && (line.accepted || line.answer === true)) continue
      const old = w.known.decide.find(one => ['open', 'later'].includes(one.state) && one.by === 'app' && one.about?.some(place => place.page === entry.page && place.line === entry.line))
      const item = { kind: entry.answer === false ? 'not_true' : 'cannot_tell', sort: entry.answer === false ? line?.matters ? 'in_the_way' : 'wrong' : 'question', about: [{ page: entry.page, line: entry.line }], text: entry.answer === false ? `This isn't so: ${bareWords(entry.line)}` : `Nobody but you can tell whether this is so: ${bareWords(entry.line)}`, seen: entry.saw || null, picture: entry.picture ?? null, answers: (entry.answer === false ? [['The software has to change.', 'build'], ['It is all right as it is.', 'accept'], ['It is so. Whoever tried it was wrong.', 'right']] : [['Yes, it is so.', 'right'], ['No. The software has to change.', 'build'], ['It is all right as it is.', 'accept']]).map(([text, does], i) => ({ letter: LETTERS[i], text, does })), recommended: null, reason: null, continues: null, by_itself: null, state: 'open', answer: null, job: job.number, by: 'app' }
      w.save('decide', old ? w.known.decide.map(one => one === old ? { ...old, ...item, state: old.state } : one) : [...w.known.decide, { number: change.next(w, 'decide'), ...item }])
    }
  }

  /** What the sorter, the reader or somebody who listened gave. */
  async function sorted(first, second) {
    const given = isObject(first) ? first : { ...second, job: first }, number = given.job ?? null
    return write(async w => {
      const numbers = [], items = Array.isArray(given.decide) ? given.decide : [], { d } = w
      const named = place => { const page = d.pages.get(String(place?.page ?? '').replace(/^canon\//, '')); return page ? { page: page.id, line: typeof place.line === 'number' ? page.lines.find(line => line.number === place.line)?.text ?? null : words(place.line ?? place.text) ? lineWith(page.is.lines, flat(place.line ?? place.text))?.text ?? flat(place.line ?? place.text) : null } : null }
      // A question that names a line in other words than the page is about that page, so that it isn't lost.
      const asked = place => {
        const at = named(place)
        if (!at?.line || d.pages.get(at.page).lines.some(line => line.text === at.line)) return at
        const said = bare_(at.line)
        const found = [d.pages.get(at.page), ...d.pages.values()].flatMap(page => page.lines.map(line => ({ page: page.id, line: line.text }))).find(one => bare_(one.line) === said)
        return found ?? { page: at.page, line: null }
      }
      const bare_ = text => bareWords(flat(text)).replace(/^([-*+>]|\d+[.)])\s+/, '').replace(/[.!?:;\s]+$/, '').toLowerCase()
      const touched = new Set([...items.flatMap(one => one.about ?? []), ...given.other ?? [], ...given.mend ?? []].map(named).filter(one => one?.line).map(one => `${one.page}\n${one.line}`))
      // A sort goes through everything, so it takes the place of what the app put there by itself and of what an earlier one said about the same.
      if (!given.beside && (Array.isArray(given.decide) || given.mend)) {
        const all = given.mend !== undefined || w.raw.jobs.find(job => job.number === Number(number))?.kind === 'sort'
        const same = one => (one.about ?? []).some(place => touched.has(`${place.page}\n${place.line}`)), about = ['not_true', 'cannot_tell']
        w.save('decide', w.known.decide.map(one => one.state === 'open' && ((all && one.by === 'app') || (same(one) && (one.by === 'app' || one.by === 'sort') && (all || (about.includes(one.kind) && items.some(item => about.includes(item.kind ?? 'not_true')))))) ? { ...one, state: 'dropped', why: 'Somebody has gone through it since.' } : one))
      }
      for (const one of items) {
        const id = change.next(w, 'decide'), job = number == null ? null : Number(number)
        numbers.push(id)
        const { about, answers, number: _, ...rest } = one
        const full = { number: id, kind: 'not_true', sort: null, ...rest, about: (about ?? []).map(asked).filter(Boolean), text: String(one.text ?? ''), seen: one.seen ?? null, picture: one.picture ? change.picture(w, 'seen', `d${id}`, one.picture) ?? bare(one.picture) : null, answers: (answers ?? []).map((answer, i) => ({ letter: answer.letter ?? LETTERS[i], text: answer.text, does: answer.does ?? 'nothing', ...(answer.changes ? { changes: answer.changes } : {}) })), recommended: one.recommended ?? null, reason: one.reason ?? null, continues: one.continues ?? null, by_itself: one.by_itself ?? null, state: 'open', answer: null, job, by: 'sort' }
        // Nothing that would change a page or build is ever taken without the owner.
        const chosen = full.answers.find(answer => answer.letter === full.recommended)
        if (!chosen || chosen.changes?.length || ['change', 'build', 'use'].includes(chosen.does)) full.by_itself = null
        if (full.kind === 'decided' && !full.answers.length) full.answers = [{ letter: 'a', text: 'Keep it.', does: 'keep' }, { letter: 'b', text: 'It makes no difference.', does: 'any' }]
        // What somebody said, or a ticket, stays on this computer: git gets the number, the state and what it is about.
        if (full.kind === 'said' || one.said != null || one.tickets != null) {
          const { number, state, about, answer, job, kind, sort, by, said, tickets, proposal, ...ask } = full
          w.save('decide', [...w.known.decide, { number, kind, sort, about, state, answer, job, by, ...(said != null ? { said } : {}), ...(tickets != null ? { tickets } : {}), ...(proposal != null ? { proposal } : {}) }])
          const home = tickets != null ? w.known.tickets.find(ticket => [tickets].flat().includes(ticket.id)) : null
          if (home) w.save('tickets', w.known.tickets.map(ticket => ticket === home ? { ...ticket, ask: [...[ticket.ask ?? []].flat(), { number, ...ask }] } : ticket)); else w.save('said', [...w.known.said, { ask: { number, ...ask } }])
        } else w.save('decide', [...w.known.decide, full])
      }
      // The answers that somebody has gone through now, and what became of each.
      const names = new Map(), mark = (rows, more) => { for (const row of rows ?? []) { const place = named({ page: row.page, line: row.text ?? row.line }); if (place?.line && row.part) names.set(`${row.part}\n${place.page}\n${place.line}`, { ...names.get(`${row.part}\n${place.page}\n${place.line}`), ...more(row) }) } }
      mark(given.other, () => ({ other: true }))
      mark(given.mend, row => ({ mend: true, ...([row.in ?? row.build ?? []].flat().length ? { in: [row.in ?? row.build].flat() } : {}) }))
      const sort = number == null ? undefined : Number(number)
      if (names.size || given.mend || given.other) {
        const all = structuredClone(w.known.answers)
        for (const part of d.parts) {
          const list = all[part.name]
          if (!list) continue
          for (const line of w.s.lines.get(part.name)) {
            const last = line.list.findLast(one => (one.entry.check != null || one.entry.by === 'tests' && one.entry.answer === false) && !one.how.owner), what = names.get(`${part.name}\n${line.page}\n${line.text}`)
            if (!last || (last.entry.sorted != null && !what) || (last.entry.answer === true && !what)) continue
            const entry = list.find(one => (one.check ?? null) === (last.entry.check ?? null) && one.line === last.entry.line && one.page === last.entry.page && one.when === last.entry.when)
            if (!entry) continue
            if (sort !== undefined) entry.sorted = sort
            // A line that was tried and is true isn't built for.
            if (what?.mend && entry.answer === false) { entry.mend = true; if (what.in) entry.in = what.in; else if (part.name === '*' && !entry.in) entry.in = d.parts.filter(one => one.name !== '*').length === 1 ? [d.parts[0].name] : entry.with ?? [] }
            if (what?.other) entry.other = true
          }
        }
        w.save('answers', all)
      }
      tests.sortedTests(w, given.tests, sort)
      for (const row of given.decided ?? []) {
        const place = named(row), part = place ? d.pages.get(place.page).part ?? d.parts[0].name : d.parts[0].name
        w.save('decided', { ...w.known.decided, [part]: [...w.known.decided[part] ?? [], { number: change.next(w, 'decide'), page: place?.page ?? null, line: place?.line ?? null, asked: words(row.asked) ?? '', decided: words(row.decided) ?? '', why: words(row.why), ...(row.undone ? { undone: row.undone } : {}), by: 'canon' }] })
      }
      if (Array.isArray(given.matters)) {
        const own = w.known.matters.filter(one => one.by === 'person'), most = Math.max(1, Math.floor(w.s.allLines.length / 10))
        const fresh = given.matters.map(row => ({ place: named({ page: row.page, line: row.text ?? row.line }), row })).filter(({ place }) => place?.line && w.s.allLines.some(line => line.page === place.page && line.text === place.line) && !own.some(one => one.page === place.page && one.line === place.line))
        const behind = list => (Array.isArray(list) ? list : []).map(one => typeof one === 'string' ? d.part(one) ? { part: one } : null : one?.part && one.line == null ? { part: one.part } : (place => place?.line ? place : null)(named({ page: one?.page, line: one?.text ?? one?.line }))).filter(Boolean)
        if (fresh.length) w.save('matters', [...own, ...fresh.slice(0, most).map(({ place, row }) => ({ ...place, why: words(row.why) ?? 'Much depends on it.', behind: behind(row.behind), by: 'canon' }))])
      }
      const stocks = { ...w.known.stocks }
      if (isObject(given.care) && ['little', 'usual', 'great'].includes(given.care.proposed)) stocks.care = { proposed: given.care.proposed, why: words(given.care.why), job: sort ?? null }
      const can = words(isObject(given.can) ? given.can.text : given.can)
      // With the lines of the pages that the sentence rests on.
      if (can) stocks.can = { text: can, when: now(), job: sort ?? null, lines: (Array.isArray(given.can.lines) ? given.can.lines : []).map(named).filter(one => one?.line && d.pages.get(one.page).lines.some(line => line.text === one.line)) }
      w.save('stocks', stocks)
      for (const row of given.ideas ?? []) change.idea(w, { text: typeof row === 'string' ? row : row?.text, page: d.pages.has(row?.page) ? row.page : null, from: sort ?? 'person' })
      change.tidySeen(w)
      return { numbers }
    })
  }

  async function lit(first, folder) {
    if (!isObject(first)) throw bad('A round of the light is an object.', 'Give it as in light.json.')
    core.writable()
    return write(async w => {
      const { number: _, job, ...round } = first, light = w.known.light, number = change.next(w, 'light'), from = folder ? isFolder(path.join(folder, 'tries')) ? path.join(folder, 'tries') : folder : null
      const picture = (given, name) => given ? change.picture(w, 'light', `${number}-${name}`, given, from) : undefined
      const hashed = id => { const old = job == null ? null : readText(jobAt(job, 'pages', id)); return old !== null ? hash(old) : w.d.pages.get(id)?.hash }
      const pages = isObject(round.pages) ? round.pages : Object.fromEntries((round.pages ?? []).filter(id => w.d.pages.has(id)).map(id => [id, hashed(id)]))
      const before = light.rounds.flatMap(one => one.things ?? []), used = new Set()
      const things = (round.things ?? []).map((thing, i) => {
        const was = before.findLast(old => old.page === thing.page && old.kind === thing.kind && (old.id === thing.id || flat(old.name).toLowerCase() === flat(thing.name).toLowerCase() || alike(`${old.name} ${old.ask}`, `${thing.name} ${thing.ask}`) > 0.6) && !used.has(old.id))
        let id = was?.id ?? thing.id ?? `${number}-${i + 1}`
        while (used.has(id)) id = `${number}-${i + 1}${id === `${number}-${i + 1}` ? 'b' : ''}`
        used.add(id)
        const clean = (one, name) => { if (!isObject(one)) return one ?? null; const { picture: given, ...rest } = one, own = picture(given, name); return { ...rest, ...(own ? { picture: own } : {}) } }
        return { ...thing, id, now: clean(thing.now, `${i + 1}-now`), lines: (thing.lines ?? []).map(line => typeof line === 'number' ? w.d.pages.get(thing.page)?.lines.find(one => one.number === line)?.text : flat(line)).filter(Boolean), sheets: (thing.sheets ?? []).map((sheet, n) => clean(sheet, `${i + 1}-${n + 1}`)) }
      })
      light.rounds = [...light.rounds, { number, when: round.when ?? now(), how: round.how ?? 'asked', by: round.by ?? 0, cost: round.cost ?? null, ...round, pages, things }]
      w.save('light', light)
      return { number }
    })
  }

  async function said(list) {
    core.writable()
    if (!Array.isArray(list)) throw bad('What was said is a list.', 'Give it as in said.json.')
    return write(async w => {
      const hidden = w.known.said.filter(one => one.text === undefined), numbers = []
      const place = one => { if (one.line == null || typeof one.line === 'string') return { page: one.page, line: one.text !== undefined && typeof one.line !== 'string' ? one.text : one.line ?? null }; return { page: one.page, line: one.text ?? w.d.pages.get(one.page)?.lines.find(line => line.number === one.line)?.text ?? null } }
      const next = list.map(one => {
        const number = Number.isInteger(one.number) && !numbers.includes(one.number) ? one.number : change.next(w, 'idea')
        numbers.push(number)
        const picture = one.picture ? change.picture(w, 'seen', `s${number}`, one.picture) : null
        return { ...one, number, when: one.when ?? now(), picture, state: one.state ?? 'waiting', about: Array.isArray(one.about) ? one.about.filter(isObject).map(place) : isObject(one.about) ? place(one.about) : one.about ?? null }
      })
      w.save('said', [...next, ...hidden])
      change.tidySeen(w)
      return { numbers }
    })
  }
  async function round(given) {
    core.writable()
    return write(async w => {
      const number = given.round ?? change.next(w, 'round'), old = w.known.rounds.find(one => one.round === number), all = { ...(old ?? { round: number, parts: [], dollars: null, spent: 0, builders: 1, started: now(), ended: null, state: 'running', why: null }), ...given, round: number }
      const next = Object.fromEntries(['round', 'parts', 'dollars', 'spent', 'builders', 'started', 'ended', 'state', 'why'].map(key => [key, all[key]]))
      w.save('rounds', old ? w.known.rounds.map(one => one === old ? next : one) : [...w.known.rounds, next])
      return { round: number }
    }, { history: false })
  }
  async function places(changes) {
    if (!isObject(changes) || !Object.keys(changes).length) { const { app, parts } = me.place(place); return { ...me.place(place), app: app ?? null, parts: parts ?? {} } }
    return me.notePlace(place, changes)
  }

  // ---- folders that go out

  function planned(v, input) { const { d, s } = seenBy(v, input.proposal); return { d, s, plan: built.plan(d, s, v.own, input) } }
  async function goes(input = {}) {
    const v = await core.current(), own = input.part == null ? null : partIn(v.d, input.part).name
    if (own === '*' && input.kind === 'build') throw bad('The whole has no build of its own.', 'Name a part.')
    const { plan } = planned(v, { ...input, part: own ?? (v.d.cut ? null : v.d.parts[0]?.name), mends: input.kind === 'build' && own ? v.s.mendsOf(own).whole : [], about: input.from != null ? aboutOf(v, own, input) : null, lines: Array.isArray(input.lines) ? input.lines.length : input.lines ?? (input.kind === 'check' && own ? v.d.part(own).lines.length : null) })
    const { files, ...rest } = plan
    return { pages: rest.pages, packs: rest.packs, folders: rest.folders, lines: rest.lines, missing: rest.missing, also: rest.also }
  }
  const aboutOf = (v, part, input) => {
    const all = v.d.part(part).lines, given = input.changed ?? input.about
    if (Array.isArray(given)) return given.map(one => isObject(one) ? { page: one.page, line: one.line ?? one.text } : (line => line && { page: line.page, line: line.text })(all.find(line => line.number === Number(one)))).filter(Boolean)
    const s = v.s.part(part)
    return [...s.since?.rows.filter(row => row.is).map(row => ({ page: row.page, line: row.is })) ?? [], ...s.mends?.own.map(line => ({ page: line.page, line: line.text })) ?? []]
  }
  async function folder(number, { builds = [], proposal } = {}) {
    const v = await core.current(), job = asks.jobsOf(v).find(job => job.number === Number(number))
    if (!job) throw new Refusal('not_found', `There is no job ${number}.`, 'Look at the list of them.')
    const trial = proposal ?? job.proposal, about = job.changed ?? null
    const known = ['build', 'check', 'light', 'sentences', 'verify'].includes(job.kind) ? null : knownFor(v)
    const given = job.kind === 'sentences' ? readJson(jobAt(job.number, 'lines.json'), []) : null
    const { d, s, plan } = planned(v, { kind: job.kind, part: job.part, from: job.from ?? null, builds, eyes: job.eyes, proposal: trial, about, given, mends: job.kind === 'build' ? v.s.mendsOf(job.part).whole.filter(line => !about || about.some(one => one.page === line.page && one.line === line.text)) : [], known })
    // Whoever turns lines is given the words that the packs have now.
    if (!looking && job.kind === 'sentences') await tests.givenOut(job.number, job.part)
    // A check says with what it was tried, and a build with what it was made, also where these stand in for what is in use.
    if (!looking && ['build', 'check'].includes(job.kind) && job.part != null) await write(async w => {
      const one = change.job(w, number), own = builds.find(n => s.jobOf.get(n)?.kind === 'build' && s.jobOf.get(n).part === job.part)
      one.made_from = { ...one.made_from, ...use.madeFrom(d, s, job.part, { own: v.own, builds }) }
      if (job.kind === 'check' && own !== undefined && job.part !== '*') one.build = own
      const missing = plan.folders.filter(one => one.at.startsWith('parts/')).map(one => one.at.slice(6, -1))
      if (job.kind === 'build') for (const key of Object.keys(one.made_from)) if (key.startsWith('parts/') && !missing.includes(key.slice(6))) delete one.made_from[key]
    }, { history: false, quietly: true })
    const goal = built.carry(plan.files, 'work', job.kind === 'build' ? ['made', 'canon'] : ['canon', 'tries'])
    return goal
  }
  /** What somebody gets who reads, sorts, explains or takes in: the answers, what was decided and said, the notes and the pictures. */
  function knownFor({ d, raw }) {
    const json = value => JSON.stringify(value, null, 2) + '\n', files = { 'answers.json': json(raw.known.answers), 'decided.json': json(raw.known.decided), 'said.json': json(raw.known.said.filter(one => one.text !== undefined)) }, pictures = {}
    for (const part of d.parts) { const now_ = raw.jobs.findLast(job => job.kind === 'build' && job.in_use && (!d.cut || job.part === part.name)), notes = now_ && raw.notes.get(now_.number); if (notes) files[`notes/${part.name.replace(/[\\/]/g, '-')}.md`] = notes }
    if (!looking) for (const name of new Set([...Object.values(raw.known.answers).flat(), ...raw.known.said].map(one => one.picture).filter(Boolean).map(bare))) { const file = path.join(root, 'seen', path.basename(name)); if (isFile(file)) pictures[`seen/${path.basename(name)}`] = file }
    return { files, pictures }
  }
  async function whole(builds = [], { proposal } = {}) { const v = await core.current(), { d, s } = seenBy(v, proposal); return built.whole(d, s, builds) }

  async function price(input = {}) {
    const v = await core.current(), price = core.priceIn(v)
    if (input.proposal != null && input.lines == null) { const one = v.raw.known.proposals.find(one => one.number === Number(input.proposal)); if (!one) throw new Refusal('not_found', `There is no proposal ${input.proposal}.`, 'Look which ones there are.'); if (input.part == null) { const cost = asks.costOf(v, one); return { usual: cost.usual, usual_minutes: null, last: null, dollars: cost.dollars, minutes: limitsOf(v.raw.config).minutes } } }
    const part = input.part == null ? null : partIn(v.d, input.part)
    return price({ ...input, part: part?.name ?? null, lines: input.lines ?? (part && ['build', 'check'].includes(input.kind ?? 'build') ? part.lines.length : null) })
  }

  async function proposal(number, changes = {}) {
    return write(async w => {
      const one = w.known.proposals.find(one => one.number === Number(number))
      if (!one) throw new Refusal('not_found', `There is no proposal ${number}.`, 'Look which ones there are.')
      if (changes.state !== undefined && !['waits', 'beside', 'making', 'made', 'left'].includes(changes.state)) throw bad(`A proposal is never ${changes.state}.`, 'It is one of waits, beside, making, made and left.')
      w.save('proposals', w.known.proposals.map(old => old === one ? { ...old, ...Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)) } : old))
      return { number: one.number }
    })
  }
  async function tickets(list) {
    core.writable()
    if (!Array.isArray(list) || list.some(one => !isObject(one) || one.id === undefined || one.id === null)) throw bad('Tickets are a list, and each has an `id`.', 'Give it as in tickets.json.')
    return write(async w => {
      const all = [...w.known.tickets], text = line => ({ ...line, ...(typeof line.line === 'number' && line.text === undefined ? { text: w.d.pages.get(line.page)?.lines.find(one => one.number === line.line)?.text } : {}) })
      for (const one of list) {
        const i = all.findIndex(old => old.id === one.id), next = { ...one, ...(Array.isArray(one.lines) ? { lines: one.lines.map(text).map(({ line, ...rest }) => rest) } : {}) }
        if (i >= 0) all[i] = { ...all[i], ...Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined)) }
        else all.push({ title: '', text: '', from: null, taken: now(), lines: [], question: null, told: null, by: 'file', ...next })
      }
      w.save('tickets', all)
      return { tickets: all.length }
    })
  }

  /** How a part would be built now, and why (canon/app/keeper/due.md, "Changed or made anew"). */
  async function since(name) {
    const { v, s, d } = await core.told(), part = s.part(partIn(d, name).name)
    if (part.name === '*') throw bad('The whole has no build of its own.', 'Name a part.')
    const from = part.build, out = { way: 'new', why: 'it was never built', can: false, from: null, rows: [], others: [], parts: [], packs: [], also: [], left: [] }
    if (!from) { if (part.own) out.why = 'what is there is somebody\'s own, and a build is made beside it'; return out }
    const { since: was, mends } = part, seen = line => ({ saw: line.saw ?? '', by: line.by === 'person' ? 'the owner' : line.by ?? null })
    out.from = from.number; out.others = was.others; out.parts = was.parts; out.packs = was.packs; out.also = was.also
    out.rows = was.rows.map(row => { const line = mends.own.find(line => line.text === row.is && line.page === row.page); return line ? { ...row, wrong: true, ...seen(line) } : row })
    for (const line of mends.own) if (!out.rows.some(row => row.is === line.text && row.page === line.page)) out.rows.push({ page: line.page, number: line.number, was: null, is: line.text, wrong: true, ...seen(line) })
    for (const line of mends.whole) out.rows.push({ page: line.page, number: line.number, was: null, is: line.text, wrong: true, ...(line.pack ? { pack: true } : { whole: true, of: '*', key: `*:${line.number}` }), ...seen(line) })
    const own = out.rows.filter(row => !row.whole && !row.pack).length, all = part.lines.length, kept = isFolder(jobAt(from.number, 'made')) || isFolder(core.at(d.folderOf(part.name)))
    out.can = kept && !was.own?.length && !was.unknown && (out.rows.length > 0 || was.packs.length > 0)
    const n = `${own} of its ${all} lines ${own === 1 ? 'is' : 'are'}`, more = `${own} ${own === 1 ? 'line is' : 'lines are'} new, changed, gone or to mend, and that is more than a third of the ${all} that it has now`
    if (was.unknown) { out.why = 'it wasn\'t written down from which pages it was made'; out.adopt = true }
    else if (was.own?.length) out.why = `the old words of ${listed(was.own)} aren't there any more`
    else if (!kept) out.why = 'what was made isn\'t here any more'
    else if (was.packs.length) out.why = `${was.packs.length === 1 ? 'the pack' : 'the packs'} ${listed(was.packs.map(one => one.name))} ${was.packs.some(one => one.how === 'gone') ? 'isn\'t wanted any more' : was.packs.some(one => one.how === 'new') ? 'came to its pages' : was.packs.length === 1 ? 'has changed' : 'have changed'}`
    else if (!out.rows.length) out.why = 'nothing on its pages has changed since it was built'
    else if (own > all / 3) out.why = more
    else { out.way = 'change'; out.why = own ? `only ${n} new, changed, gone or to mend` : mends.whole.every(line => line.pack) ? 'only what a pack asks for is to mend' : 'only lines of the whole are to mend' }
    // What a pack said before and says now is told to the builder like lines of a page.
    for (const pack of was.packs) for (const line of pack.rows) out.rows.push({ page: `packs/${pack.name}.md`, number: null, was: line.was, is: line.is })
    // Changed again and again, a part can drift away from what its pages say.
    const row = inARow(s, from)
    if (row >= 5) { const usual = core.priceIn(v)({ kind: 'build', part: part.name, lines: all, anew: true }).usual; out.often = { times: row, usual }; out.also = [...out.also, `${part.name} was changed ${row} times in a row. Making it anew would show whether the pages still say everything${usual === null ? ', and what that costs isn\'t known yet' : `, and usually costs ${money(usual)}`}.`] }
    return out
  }

  /** A picture of the project, also of one that is only for looking. */
  async function file(name) {
    const at = /^(light|seen)\/([^/\\]+)$/.exec(String(name))
    if (!at || at[2].startsWith('.') || at[2] === 'light.json') return null
    if (!looking) { const one = path.join(root, at[1], at[2]); return isFile(one) ? fs.readFileSync(one) : null }
    const raw = await core.repo.source()
    return await raw.data(`.canon/${at[1]}/${at[2]}`) ?? null
  }
  /** The folder for what the software saves, made if it isn't there. Nothing else is ever written into it. */
  async function data(name) {
    core.writable('started')
    const { d } = await core.current(), own = d.cut && name != null && name !== '*' ? partIn(d, name).name : null, folder = core.at(d.settings.data)
    if (!fs.existsSync(folder)) { fs.mkdirSync(folder, { recursive: true }); writeWhole(path.join(folder, '.gitignore'), '# What the software saves can be private, so git doesn\'t get it.\n*\n') }
    const goal = own === null ? folder : path.join(folder, own.replace(/[\\/]/g, '-'))
    fs.mkdirSync(goal, { recursive: true })
    return goal
  }

  return {
    verified: tests.verified, turned: tests.turned, trying: tests.trying, verifying: tests.verifying,
    begin, wrote, job, keep, tried, sorted, lit, said, round, places, goes, folder, whole, price, proposal, tickets, since, file, data,
    use: (numbers, { agreed = [] } = {}) => write(async w => {
      if (!Array.isArray(numbers)) throw bad('Which builds is a list of numbers.', 'Give one.')
      return use.put(w, numbers.map(number => { const job = w.raw.jobs.find(job => job.number === Number(number)); if (job?.kind !== 'build') throw new Refusal('not_found', `There is no build ${number}.`, 'Look at the list of what was built.'); return { part: w.d.cut ? job.part : w.d.parts[0].name, number: job.number } }), agreed)
    }),
    agreed: async what => me.agreed(String(what), place), agree: async what => { await me.agree(String(what), place) },
  }
}
