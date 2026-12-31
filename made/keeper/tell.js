// What somebody hears: the first sentences, the next step, what waits for the owner, what came true, and taking stock
// (canon/app/keeper/standing.md, canon/app/work/decide.md, canon/app/window.md). All of it is worked out without an AI.
import { many, listed, plain, short, about, day, Count, capital, money, words, bareWords, ended } from './util.js'
import { RUNNING, isOwner } from './state.js'
import { together, cents, minutesOf } from './price.js'
import { OPEN, fromOf } from './proposals.js'
import { neverBuilt, twice, unexplainedSays, waitingSays } from './docked.js'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const sinceWhen = iso => { const ago = Date.now() - Date.parse(iso); return ago < 6 * 86400000 ? DAYS[new Date(iso).getDay()] : day(iso, ago > 300 * 86400000) }
const place = line => ({ part: line.part, line: line.number, page: line.page })
const quoted = line => `"${short(bareWords(line.text), 100)}"`
/** The first sentence or two of a paragraph. */
const opening = text => { const said = plain(text ?? ''); const found = /^(.{40,220}?[.!?])(\s|$)/s.exec(said); return found ? found[1] : said.length > 240 ? short(said, 220) : said }
export const stands = iso => iso

/** `c` holds what was read and worked out: { d, s, raw, kind, looking, about, fresh, left, price, home, trying }. */
export function telling(c) {
  const { d, s, raw } = c
  const nameOf = part => part === '*' ? d.name ?? 'the whole' : part
  const some = (parts, all = parts) => all.length > 3 ? `${all.length} parts` : listed(all.map(nameOf))
  /** The same at the beginning of a sentence, which never begins with a count. */
  const begin = parts => parts.length > 3 ? `here ${parts.length} parts` : some(parts)
  const underPage = page => { if (!page) return null; const out = new Set(), go = id => { if (out.has(id)) return; out.add(id); d.pages.get(id)?.children.forEach(go) }; go(page); return out }
  const inView = page => { const own = page && page !== d.first ? underPage(page) : null; return line => !own || own.has(line.page) }

  // What isn't true, the worst first.
  const weight = line => (line.matters ? 0 : line.firm ? 1 : 2)
  const wrongLines = see => s.allLines.filter(line => line.kind === 'not_true' && see(line) && !s.setAside(line)).sort((a, b) => weight(a) - weight(b))
  const openLines = see => s.parts.flatMap(part => part.state === 'never_built' || part.state === 'unknown' ? [] : part.due.filter(see))
  // Parts that exist twice and were never built here: nothing about them is due, and what is known about them speaks for them.
  const dock = c.kind === 'described' ? neverBuilt(raw, d, s) : [], dockNames = new Set(dock.map(one => one.name))
  const onlyDock = dock.length > 0 && s.parts.every(part => part.name === '*' || dockNames.has(part.name))
  // Software of one's own that somebody has answered about is as good as built.
  const isBuilt = s.parts.some(part => part.build || part.own && part.lines.some(line => line.list.length))

  // ---- decide

  const lineAt = (page, text) => s.allLines.find(line => line.page === page && line.text === text) ?? s.allLines.find(line => line.text === text)
  /** Where an answer is as in a file, each line in it is named by its number too. */
  const located = one => { const text = one.line ?? null, page = d.pages.get(one.page), known = text === null ? null : lineAt(one.page, text), line = known ?? page?.lines.find(line => line.text === text); return { part: known?.part ?? page?.part ?? null, page: known?.page ?? one.page, line: line?.number ?? null, text } }
  function joined(one) {
    if (one.text !== undefined) return one
    const hidden = [...raw.known.said, ...raw.known.tickets].map(said => said.ask).flat().find(ask => ask?.number === one.number)
    return hidden ? { ...one, ...hidden } : null
  }
  /** Whether what it is about is still so. */
  function stillAsks(one) {
    if (!['not_true', 'cannot_tell'].includes(one.kind) || !one.about?.some(place => place.line)) return true
    const lines = one.about.filter(place => place.line).map(place => lineAt(place.page, place.line))
    const mends = one.answers?.some(answer => answer.does === 'build')
    return lines.some(line => line && ['not_true', 'cannot_tell', 'conflicting'].includes(line.kind) && !(line.mend && mends) && !s.setAside(line) && !(line.held && isOwner(line.shown.entry) && line.answer !== null))
  }
  function decide({ old = false } = {}) {
    const all = raw.known.decide.map(joined).filter(Boolean)
    const open = all.filter(one => ['open', 'later'].includes(one.state) && stillAsks(one))
    const rank = one => { const lines = (one.about ?? []).map(place => place.line && lineAt(place.page, place.line)).filter(Boolean); return (one.state === 'later' ? 10 : 0) + (one.must ? -1 : 0) + (lines.some(line => line.matters) || one.sort === 'in_the_way' ? 0 : lines.some(line => line.firm && line.kind === 'not_true') ? 1 : one.kind === 'round' ? 1 : ['decided', 'light', 'packs'].includes(one.kind) ? 4 : one.kind === 'cannot_tell' ? 3 : 2) }
    const sorted = open.map((one, i) => ({ one, i, rank: rank(one) })).sort((a, b) => a.rank - b.rank || a.i - b.i).map(({ one }) => show(one))
    const now = sorted.filter(one => one.state === 'open')
    const list = [...now.slice(0, 5), ...sorted.filter(one => one.state === 'later')]
    const done = old ? all.filter(one => !open.includes(one)).map(one => show(['open', 'later'].includes(one.state) ? { ...one, state: 'settled', answer: one.answer ?? 'It is so now.' } : one)) : []
    const chosen = Object.entries(raw.known.decided).flatMap(([part, list]) => list.map(one => ({ ...one, ...located(one), part: d.part(part) ? part : d.pages.get(one.page)?.part ?? part }))).filter(one => old || one.answer === undefined)
    const by_builders = chosen.filter(one => one.by !== 'canon'), by_canon = chosen.filter(one => one.by === 'canon')
    // The form in which both are read by whoever doesn't know them apart.
    const more = chosen.map(one => ({ number: one.number, kind: 'decided', state: one.answer === undefined ? 'open' : 'settled', text: `${one.asked ? `${one.asked} ` : ''}${one.decided}${one.why ? ` (${one.why})` : ''}`, about: [{ part: one.part, page: one.page, line: one.text, number: one.line, text: one.text }], answers: [{ letter: 'a', text: 'Keep it.', does: 'keep' }, { letter: 'b', text: 'It makes no difference.', does: 'any' }], recommended: null, answer: one.answer ?? null, by: one.by }))
    return { happened: happened(), list: [...list, ...done], waits: now.slice(5), by_builders, by_canon, more, unsorted: now.some(one => one.by === 'app') || undefined }
  }
  /** The day on which Canon takes the recommended answer by itself. Never one that would change a page or build. */
  const byItself = one => { const chosen = one.answers?.find(answer => answer.letter === one.recommended); return !chosen || chosen.changes?.length || ['change', 'build', 'use'].includes(chosen.does) ? null : one.by_itself ?? null }
  const show = one => ({ kind: null, sort: null, about: [], seen: null, picture: null, answers: [], recommended: null, reason: null, continues: null, answer: null, job: null, ...one, by_itself: byItself(one), about: (one.about ?? []).map(place => { const at = located(place); return { part: at.part, page: at.page, line: place.line ?? null, number: at.line, text: at.text } }), picture: one.picture ? (/^(data:|seen\/|light\/)/.test(one.picture) ? one.picture : `seen/${one.picture}`) : null })
  const waiting = () => { const all = decide(); return [...all.list.filter(one => one.state === 'open'), ...all.waits] }

  /** Three or four sentences about what has happened since somebody last looked. */
  function happened() {
    const from = c.about.looked ?? null, after = iso => iso && (!from || Date.parse(iso) > Date.parse(from)), out = []
    const good = [], bad = []
    for (const line of s.allLines) {
      if (!after(line.when) || line.part === undefined || line.shown?.how.owner) continue
      const was = line.list.slice(0, line.list.indexOf(line.shown)).findLast(one => one.entry.answer !== undefined)?.entry.answer
      if (line.kind === 'true' && was === false) good.push(line)
      if (line.kind === 'not_true' && line.turned !== undefined) bad.push(line)
    }
    const built = raw.jobs.filter(job => job.kind === 'build' && job.in_use && job.worker != null && after(job.used?.at(-1)?.[0] ?? job.ended))
    if (built.length) out.push(`${capital(begin([...new Set(built.map(job => job.part))]))} ${new Set(built.map(job => job.part)).size === 1 ? 'was' : 'were'} built and ${new Set(built.map(job => job.part)).size === 1 ? 'is' : 'are'} in use.`)
    if (good.length) out.push(`This is so now, and wasn't before: ${good.slice(0, 2).map(quoted).join(' and ')}${good.length > 2 ? `, and ${many(good.length - 2, 'more line')}` : ''}.`)
    if (bad.length) out.push(`This was true and isn't any more: ${bad.slice(0, 2).map(quoted).join(' and ')}${bad.length > 2 ? `, and ${many(bad.length - 2, 'more line')}` : ''}.`)
    const ended = raw.jobs.filter(job => job.worker != null && after(job.ended)), cost = ended.reduce((sum, job) => sum + (typeof job.cost === 'number' ? job.cost : 0), 0)
    if (ended.length) out.push(`The work since then cost ${ended.every(job => typeof job.cost !== 'number') ? 'an amount that isn\'t known' : `${money(cents(cost))}${ended.some(job => typeof job.cost !== 'number') ? ', and some of it isn\'t known' : ''}, as the workers report`}.`.replace('since then', from ? 'since then' : 'so far'))
    return out
  }

  // ---- software that was there already

  const mine = () => s.parts.filter(part => part.own)
  /** There is software beside the description, and nothing is known yet about the two. */
  const unheld = () => mine().length && s.allLines.every(line => !line.list.length) && !raw.jobs.some(job => job.kind === 'check' && job.state === 'done')
  function lookAtIt() {
    const parts = mine(), choose = parts.flatMap(part => part.own.choose ?? [])
    if (choose.length) return { text: `There is a description here, and software in more than one folder: ${listed(choose.map(one => `${one}/`))}. Which of them is meant? Write its name as \`own\` into canon/canon.json.`, button: null, to: null, usual: null }
    const files = parts.flatMap(part => part.own.files), one = files.find(name => /(^|\/)index\.html$/.test(name)) ?? files[0], more = files.length - 1
    if (!one) return null
    const { usual } = together(parts.map(part => c.price({ kind: 'check', part: part.name, lines: part.due.length || part.lines.length })))
    return { text: `There is a description here, and software beside it: ${one}${more ? ` and ${more === 1 ? 'one other file' : `${more} other files`}` : ''}. Nobody knows yet whether they agree. Have it looked at.`, button: 'Have it looked at', to: { offer: { kind: 'check', parts: parts.map(part => part.name) } }, usual }
  }
  /** The two ways to change the software, when it is somebody's own that isn't as the pages say. */
  function twoWays(parts) {
    const usual = anew => together(parts.map(part => c.price({ kind: 'build', part: part.name, anew, lines: anew ? part.lines.length : Math.max(1, (part.mends?.own.length ?? 0) + (part.mends?.whole.length ?? 0) + part.not_true) }))).usual
    const says = n => n == null ? 'what that costs isn\'t known yet' : `that usually costs ${about(n)}`
    const on = usual(false), second = usual(true)
    return { usual: on, text: `If it is the software, there are two ways: go on from yours, in a copy, and ${says(on)}, or make a second one from the pages alone, and ${says(second)}.` }
  }
  const ownParts = parts => parts.length && parts.every(part => part.own)
  /** Every line is true of what somebody brought along. */
  const allTrueOfYours = () => mine().length && s.allLines.length && s.allLines.every(line => ['true', 'accepted'].includes(line.kind))

  // ---- the next step

  const running = raw.jobs.filter(job => RUNNING.includes(job.state)), busy = new Set(running.filter(job => job.kind === 'build' || job.kind === 'check').map(job => job.part)), building = running.some(job => job.kind === 'build')
  /** What it usually costs to have these parts made or tried. */
  function costs(parts, kind) {
    const all = parts.flatMap(part => {
      const mine = s.part(part.name) ?? part, n = kind === 'check' ? mine.due.length : (mine.since?.rows.length ?? 0) + (mine.mends?.own.length ?? 0) + (mine.mends?.whole.length ?? 0), anew = wayOf(part.name).way === 'new'
      const tried = c.price({ kind: 'check', part: part.name, lines: kind === 'check' || !anew && n ? n : mine.lines.length })
      return kind === 'check' ? [tried] : [c.price({ kind: 'build', part: part.name, lines: anew ? mine.lines.length : n, anew }), tried]
    })
    return together(all)
  }
  const wayOf = name => {
    const part = s.part(name), rows = (part.since?.rows.length ?? 0) + (part.mends?.own.filter(line => !part.since.rows.some(row => row.is === line.text)).length ?? 0)
    if (!part.build) return { way: 'new', rows }
    return { way: !rows && !part.mends?.whole.length || rows > part.lines.length / 3 || part.since.packs.length || part.since.own?.length || part.since.unknown ? 'new' : 'change', rows }
  }
  const costSays = usual => usual ? ` That usually costs ${about(usual)}.` : usual === null ? ' Nobody has done this yet, so what it usually costs isn\'t known.' : ''
  const goTo = line => ({ go: `${line.page}:${line.number}` })

  function next(page) {
    const see = inView(page), partIn = part => !page || page === d.first || part.lines.some(see)
    const step = (text, button, to, usual = null) => ({ text, button, to, usual })
    if (c.kind === 'empty') return step('What would you like to make?', 'Write it down', { do: 'new' })
    if (c.kind === 'software') return step('There is software here, and no description of it yet. Write down what it is for.', 'Write it down', { do: 'new' })
    if (c.kind === 'elsewhere') return step('This folder isn\'t a project. Choose one, or start something new.', 'Look for a project', { show: 'folders' })
    if (c.kind === 'loose') return step(`${capital(listed(c.loose.slice(0, 3).map(one => one.title)))}${c.loose.length > 3 ? ` and ${many(c.loose.length - 3, 'more page')}` : ''} lie here. Are they your description?`, 'Use them', { do: 'new' })
    if (c.kind === 'unclear') return step('It isn\'t clear which page is about the whole. Say which one it is.', 'Choose it', { do: 'first' })
    const own = page && page !== d.first ? d.pages.get(page) : null
    if (own && own.part === null) return step(`No part is made from ${own.title}, so only its words can be looked at.`, 'Read it', { go: page })
    if (c.looking) return c.fresh.lines.length + c.fresh.pages.length ? step(`Since you last looked, ${what(c.fresh)}. Go from one to the next.`, 'Show what is new', { show: 'changes' }) : step('Nothing here is waiting for you. If you want to work on it, make a copy of your own.', 'Make my own copy', { do: 'copy' })
    const wrong = wrongLines(see), first = wrong.find(line => line.matters && !busy.has(line.part))
    if (first) {
      const parts = first.part === '*' ? s.parts.filter(part => (first.in ?? []).includes(part.name)) : [s.part(first.part)]
      if (ownParts(parts)) {
        const ways = twoWays(parts)
        if (first.mend) return step(`This matters most and isn't so: ${quoted(first)}. ${ways.text}`, 'Go on from yours', { offer: { kind: 'round', parts: parts.map(part => part.name), change: true } }, ways.usual)
        return step(`This matters most and isn't so: ${quoted(first)}. Say what is to become of it. ${ways.text}`, 'Look at it', waiting().some(one => one.about.some(place => place.page === first.page && place.text === first.text)) ? { show: 'decide' } : goTo(first))
      }
      if (first.mend && parts.length) { const { usual } = costs(parts); return step(`This matters most and isn't so: ${quoted(first)}. Have it mended.${costSays(usual)}`, 'Have it mended', { offer: { kind: 'round', parts: parts.map(part => part.name) } }, usual) }
      const asked = waiting().find(one => one.about.some(place => place.page === first.page && place.text === first.text))
      return step(`This matters most and isn't so: ${quoted(first)}. Say what is to become of it.`, 'Look at it', asked ? { show: 'decide' } : goTo(first))
    }
    if (unheld() && !busy.size) { const look = lookAtIt(); if (look) return step(look.text, look.button, look.to, look.usual) }
    // When it is good enough, this is what is said, also after it was taken stock of: not opened, new or once failed isn't waiting.
    const good = goodEnough(), proposals = raw.known.proposals.some(one => OPEN.includes(one.state) && one.lines.some(line => line.out == null))
    if (!page && good.is && !building && !proposals) return step(good.text, 'Take stock', { show: 'stocks' })
    // Work that failed here. What failed on another computer is theirs.
    const cut = raw.known.rounds.findLast(round => ['cut_off', 'waiting'].includes(round.state) && raw.jobs.some(job => job.round === round.round && c.here(job.number)))
    if (cut && raw.known.rounds.at(-1) === cut && !running.length && !page) return step(cut.state === 'waiting' ? 'The work waits for you, and can go on now.' : 'The work was cut off in the middle. What is finished is kept, and it can go on from there.', 'Go on with it', { offer: { kind: 'round', round: cut.round } })
    const failed = raw.jobs.findLast(job => ['failed', 'cut_off'].includes(job.state) && ['build', 'check', 'sort', 'read'].includes(job.kind) && c.here(job.number) && (!page || page === d.first || s.part(job.part)?.lines.some(see)))
    if (failed && !busy.has(failed.part) && !raw.jobs.some(job => job.number > failed.number && job.kind === failed.kind && job.part === failed.part) && !(c.about.looked && Date.parse(c.about.looked) > Date.parse(failed.ended ?? failed.started))) {
      const { usual } = c.price({ kind: failed.kind, part: failed.part, lines: failed.lines, anew: failed.from == null })
      return step(`${ended(`${{ build: 'Building', check: 'Trying', sort: 'Going through what came of', read: 'Reading' }[failed.kind]} ${failed.part ? nameOf(failed.part) : 'the pages'} ${failed.state === 'cut_off' ? 'was cut off' : 'failed'}${failed.why ? `: ${short(failed.why, 160)}` : ''}`)} Try again what is left of it.${costSays(usual)}`, 'Try again', { offer: { kind: failed.kind, failed: failed.number } }, usual)
    }
    const unopened = s.parts.filter(part => part.build && part.build.worker != null && !part.build.opened && part.state !== 'changed' && partIn(part) && !busy.has(part.name))
    if (unopened.length) return step(`${capital(begin(unopened.map(part => part.name)))} ${unopened.length === 1 ? 'is' : 'are'} built. Open ${unopened.length === 1 ? 'it' : 'the first one'}.`, 'Open it', { open: unopened[0].name })
    const asks = waiting().filter(one => !page || page === d.first || one.about.some(place => place.text ? see(place) : see({ page: place.page })))
    if (asks.length) return step(`${ended(asks.length === 1 ? `This is yours to decide: ${short(asks[0].text, 140)}` : `${capital(short(asks[0].text, 120))}: that and ${many(asks.length - 1, 'other thing')} are yours to decide`)} Look at ${asks.length === 1 ? 'it' : 'them'}.`, 'Look at it', { show: 'decide' })
    // What the owner is asked about a part that exists twice.
    const questions = dock.find(one => one.known.waiting.length)
    if (questions) return step(waitingSays(questions), 'Look at them', { show: 'docked', part: questions.name, view: 'you' })
    const could = raw.known.proposals.filter(one => OPEN.includes(one.state) && one.lines.some(line => line.out == null && see(line)))
    if (could.length) { const n = could.reduce((sum, one) => sum + one.lines.filter(line => line.out == null).length, 0); return step(`${n === 1 ? 'A changed line is' : 'Changed lines are'} proposed: ${ended(`${short(could[0].name, 100)}${could.length > 1 ? `, and ${many(could.length - 1, 'other proposal')}` : ''}`)} Read ${n === 1 ? 'it' : 'them'}.`, 'Read the lines', { show: 'proposed' }) }
    if (c.fresh.pages.length || c.fresh.lines.some(see)) return step(`Since you last looked, ${what(c.fresh)}. See what is different.`, 'Show what is new', { show: 'changes' })
    const work = s.parts.filter(part => part.name !== '*' && !busy.has(part.name) && (part.state === 'changed' || part.state === 'never_built') && !dockNames.has(part.name) && partIn(part))
    if (work.length && ownParts(work)) { const ways = twoWays(work); return step(`Something in ${some(work.map(part => part.name))} isn't as the pages say. ${ways.text}`, 'Go on from yours', { offer: { kind: 'round', parts: work.map(part => part.name), change: true } }, ways.usual) }
    if (work.length) {
      const { usual } = costs(work), never = work.filter(part => part.state === 'never_built'), one = work[0], n = one.since?.rows.length ?? 0, mend = (one.mends?.own.length ?? 0) + (one.mends?.whole.length ?? 0), to = { offer: { kind: 'round', parts: work.map(part => part.name) } }
      if (never.length === work.length) return step(`${work.length === s.parts.filter(part => part.name !== '*').length ? 'Nothing is built yet' : `${capital(begin(work.map(part => part.name)))} ${work.length === 1 ? 'isn\'t' : 'aren\'t'} built yet`}. Have ${work.length === 1 ? 'it' : 'them'} built.${costSays(usual)}`, 'Build', to, usual)
      if (work.length > 1) return step(`${capital(begin(work.map(part => part.name)))} have changed on the pages or need mending. Build them again.${costSays(usual)}`, 'Build them', to, usual)
      const why = n ? `You changed ${n === 1 ? 'one line' : many(n, 'line')} of ${nameOf(one.name)} since it was built` : one.since.packs.length ? `A pack that ${nameOf(one.name)} is made with has changed` : mend ? `${mend === 1 ? 'Something' : 'Some things'} in ${nameOf(one.name)} ${mend === 1 ? 'isn\'t' : 'aren\'t'} as the page says` : `A page of ${nameOf(one.name)} has changed since it was built`
      return step(`${why}. ${mend && !n ? 'Have it mended' : 'Build it again'}.${costSays(usual)}`, mend && !n ? 'Have it mended' : 'Build it again', to, usual)
    }
    const try_ = s.parts.filter(part => part.state === 'not_checked' && !busy.has(part.name) && partIn(part))
    if (try_.length) { const { usual } = costs(try_, 'check'); const all = try_.every(part => part.due.every(line => line.kind === 'untried' && !line.list.length)); return step(`${all ? 'Nobody has tried' : 'Something still has to be tried in'} ${some(try_.map(part => part.name))}${all ? ' yet' : ''}. Have ${try_.length === 1 ? 'it' : 'them'} checked.${costSays(usual)}`, 'Check', { offer: { kind: 'check', parts: try_.map(part => part.name) } }, usual) }
    if (wrong.length) return step(`This isn't so: ${quoted(wrong[0])}. Say what is to become of it.${s.part(wrong[0].part)?.own ? ` ${twoWays([s.part(wrong[0].part)]).text}` : ''}`, 'Look at it', goTo(wrong[0]))
    const more = unlooked()
    if (!busy.size && more.once.length) { const names = [...new Set(more.once.map(line => line.part))], { usual } = c.price({ kind: 'check', part: names.length === 1 ? names[0] : null, lines: more.once.length, eyes: 'missed' }); return step(`Nobody has looked a second time at what matters most, such as ${quoted(more.once[0])}. Have somebody look for what was missed.${costSays(usual)}`, 'Check', { offer: { kind: 'check', parts: names, missed: true } }, usual) }
    if (!busy.size && more.unused && !work.length) { const names = s.cut ? ['*'] : [s.parts[0].name], { usual } = c.price({ kind: 'check', part: names[0], eyes: 'wish' }); return step(`Nobody has used it from beginning to end yet, the way you would. Have somebody do that.${costSays(usual)}`, 'Check', { offer: { kind: 'check', parts: names, eyes: ['wish'] } }, usual) }
    const alone = s.parts.filter(part => part.state === 'perhaps_changed' && partIn(part))
    if (alone.length && !busy.size) return step(`Something around ${some(alone.map(part => part.name))} has changed. Look whether ${alone.length === 1 ? 'it has' : 'they have'} to be built or tried again.`, 'Look at it', { show: 'status' })
    const loose = c.loosest?.(underPage(page))
    if (loose) return step(`${d.pages.get(loose.page).title} can be read in more than one way. See where.`, 'Hold it to the light', { go: loose.page })
    if (dock.length && !busy.size) return step('See how the two differ.', `Open ${dock[0].name}`, { show: 'docked', part: dock[0].name })
    if (building || busy.size) return step(`${capital(begin([...busy].filter(Boolean)))} ${busy.size === 1 ? 'is' : 'are'} being worked on. There is nothing to do until then.`, 'See the work', { show: 'jobs' })
    return step(`${allTrueOfYours() ? 'Every line is true of yours, so nothing has to be built.' : 'Nothing waits.'} What would you like next?`, 'Say it', { do: 'say' })
  }
  const what = fresh => { const n = fresh.pages.length, m = fresh.lines.filter(line => !fresh.pages.includes(line.page)).length; return listed([n && many(n, 'page'), m && many(m, 'line')].filter(Boolean)) + (n + m === 1 ? ' is new' : ' are new') }

  // ---- good enough, and taking stock

  const sinceStock = () => { const t = Date.parse(s.last?.when ?? 0); return !s.last || raw.jobs.some(job => Date.parse(job.ended) > t && (job.kind === 'check' || job.kind === 'build')) || Object.values(raw.known.answers).flat().some(one => Date.parse(one.when) > t) || c.pagesSince?.(s.last) }
  /** What the care asks for besides the lines: a second look at what matters most, or with little care the whole used once. */
  function unlooked() {
    if (!isBuilt) return { once: [], unused: false }
    if (s.care !== 'little') return { once: s.allLines.filter(line => line.matters && line.kind === 'true' && !line.shown?.how.owner && !line.list.some(one => one.how.counts && (one.entry.twice || one.entry.knew?.length))), unused: false }
    // It was used since what is in use was made anew: the first of the builds that led to it, or that are the same files.
    const anew = Math.max(0, ...s.parts.filter(part => part.build).map(part => Math.min(part.build.number, ...s.builds.get(part.name).way.keys())))
    return { once: [], unused: !raw.jobs.some(job => job.kind === 'check' && job.eyes === 'wish' && job.state === 'done' && job.number > anew) }
  }
  function goodEnough() {
    const parts = s.parts, marked = s.allLines.filter(line => line.matters)
    const fine = isBuilt && marked.every(line => ['true', 'accepted'].includes(line.kind)) && parts.every(part => dockNames.has(part.name) || !['never_built', 'unknown', 'changed'].includes(part.state) && !part.due.length) && !unlooked().once.length && !unlooked().unused && !waiting().length && !raw.known.decide.some(one => one.sort === 'in_the_way' && one.state === 'open' && stillAsks(one))
    const open = s.allLines.filter(line => ['not_true', 'cannot_tell', 'conflicting'].includes(line.kind) || (line.kind === 'untried'))
    const small = s.allLines.filter(line => ['not_true', 'cannot_tell', 'conflicting'].includes(line.kind)), untried = open.length - small.length
    return { is: fine, open, text: `This is a good place to stop.${allTrueOfYours() ? ' Every line is true of yours, so nothing has to be built.' : ''}${small.length ? ` ${Count(small.length)} small ${small.length === 1 ? 'thing stays' : 'things stay'} open.` : ''}${untried > 0 ? ` Some lines weren't tried, and nothing depends on them.` : ''}${sinceStock() ? ' Take stock of what you have.' : ''}` }
  }
  /** What taking stock would say now. */
  function stock() {
    const since = s.last?.when ?? null, wrong = s.allLines.filter(line => line.kind === 'not_true').sort((a, b) => weight(a) - weight(b)), unknown = s.allLines.filter(line => ['cannot_tell', 'untried', 'stale', 'conflicting'].includes(line.kind))
    const jobs = raw.jobs.filter(job => job.ended && (!since || Date.parse(job.ended) > Date.parse(since)))
    const good = goodEnough()
    return {
      name: `${(raw.known.stocks.stocks.at(-1)?.number ?? 0) + 1}`, can: canText(), wrong: wrong.length ? wrong.slice(0, 5).map(line => `This isn't so: "${short(bareWords(line.text), 160)}".`).join(' ') + (wrong.length > 5 ? ` The same goes for ${many(wrong.length - 5, 'more line')}.` : '') : 'Nothing is known to be wrong.',
      unknown: unknown.length ? `Nobody knows whether ${many(unknown.length, 'line')} ${unknown.length === 1 ? 'is' : 'are'} true, such as ${quoted(unknown[0])}.` : 'Every line was tried.',
      why: good.is ? 'What matters most is true, and what the project\'s care asks for was tried.' : wrong.some(line => line.matters) ? 'It isn\'t all right yet: something that matters most isn\'t true.' : unlooked().once.length ? 'It isn\'t all right yet: nobody has looked a second time at what matters most.' : unlooked().unused ? 'It isn\'t all right yet: nobody has used the whole from beginning to end.' : 'Nothing of what is open was called a thing that matters most.',
      cost: jobs.some(job => typeof job.cost === 'number') ? cents(jobs.reduce((sum, job) => sum + (typeof job.cost === 'number' ? job.cost : 0), 0)) : jobs.length ? null : 0,
      open: [...wrong, ...unknown].map(line => ({ part: line.part, page: line.page, line: line.number, text: line.text, sort: line.kind === 'not_true' ? line.matters ? 'in_the_way' : 'wrong' : 'question', ...(line.answer !== undefined ? { answer: line.answer } : {}) })), good: good.is,
    }
  }
  const lower = text => /^[A-Z][a-z]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text

  // ---- the first sentences

  const canText = () => raw.known.stocks.can?.text ?? opening(d.first ? d.pages.get(d.first).is.opening ?? d.name : '')
  function sentences(page) {
    if (!['described'].includes(c.kind)) return [{ kind: 'help', text: next().text, lines: [], to: next().to }]
    const see = inView(page), own = page && page !== d.first ? d.pages.get(page) : null
    // With software beside the description and nothing known about the two, that is the first thing to say.
    if (!own && unheld() && !running.some(job => job.kind === 'check')) { const step = next(page); return [{ kind: 'help', text: step.text, lines: [], to: step.to, button: step.button, usual: step.usual }] }
    const wrong = wrongLines(see), marked = s.allLines.filter(line => line.matters && see(line)), out = []
    const tried = s.allLines.some(line => line.kind !== 'untried')
    let can = own ? opening(own.is.opening ?? own.title) : canText()
    if (can && !/[.!?]$/.test(can)) can += '.'
    if (c.looking && !own) can = `${c.whence} ${can}`
    const broken = marked.filter(line => line.kind === 'not_true')
    if (broken.length) can += ` Except that this isn't so: ${broken.slice(0, 2).map(quoted).join(', nor ')}.`
    else if (!tried && (raw.hasKnown || !c.looking) && !onlyDock) can += ' Nobody has tried it yet.'
    // What nobody knows yet is not that nobody has tried it, but how the two differ.
    if (!own && dock.length) can += ` ${dock.map(twice).join(' ')}`
    // The sentence that a sorter wrote rests on the lines that they named.
    const rests = own ? [] : (raw.known.stocks.can?.lines ?? []).map(one => s.allLines.find(line => line.page === one.page && line.text === one.line)).filter(Boolean)
    if (can) out.push({ kind: 'can', text: can, lines: (rests.length ? rests : marked).map(place), to: { go: own ? page : '' } })
    if (wrong.length) {
      const many_ = wrong.length - 2
      out.push({ kind: 'wrong', text: `This isn't so: ${quoted(wrong[0])}.${wrong[1] ? ` Nor is this: ${quoted(wrong[1])}.` : ''}${many_ > 0 ? ` And ${many(many_, 'more thing')} ${many_ === 1 ? 'isn\'t' : 'aren\'t'} right either.` : ''}`, lines: wrong.map(place), to: goTo(wrong[0]) })
    }
    const unexplained = dock.filter(one => one.known.unexplained.length)
    if (unexplained.length) { const says = unexplained.map(unexplainedSays).join(' '); const there = out.find(one => one.kind === 'wrong'); if (there) there.text += ` ${says}`; else out.push({ kind: 'wrong', text: says, lines: [], to: { show: 'docked', part: unexplained[0].name } }) }
    if (c.looking && !raw.hasKnown) out.push({ kind: 'unknown', text: 'It isn\'t known what was built here, or what of it is true.', lines: [], to: null })
    else {
      const kinds = kind => s.allLines.filter(line => line.kind === kind && see(line) && !s.setAside(line) && (kind !== 'untried' || s.part(line.part).due.includes(line))).sort((a, b) => Boolean(b.matters) - Boolean(a.matters))
      const untried = isBuilt || s.parts.some(part => part.own) ? kinds('untried') : [], stale = kinds('stale'), against = kinds('conflicting'), unclear = kinds('cannot_tell'), all = [...against, ...untried, ...stale, ...unclear].sort((a, b) => Boolean(b.matters) - Boolean(a.matters))
      const say = []
      const where = lines => { const names = [...new Set(lines.map(line => line.part))]; return names.length > 3 || names.length === s.parts.filter(part => part.lines.length).length && names.length > 1 ? '' : ` about ${listed(names.map(nameOf))}` }
      // One that matters most is called by its words, also among several.
      const some = (lines, more) => lines.length === 1 ? quoted(lines[0]) : lines[0].matters ? `${quoted(lines[0])}, which matters most, nor ${many(lines.length - 1, 'other line')}${more}` : `${many(lines.length, 'line')}${more}`
      if (against.length) say.push(`two answers disagree about ${against.length === 1 ? quoted(against[0]) : many(against.length, 'line')}`)
      if (untried.length) say.push(`nobody has tried ${some(untried, where(untried))} on what is in use`)
      if (stale.length) say.push(`nobody has tried ${some(stale, '')} since a part beside ${stale.length === 1 ? 'it' : 'them'} was made anew`)
      if (unclear.length) say.push(`nobody could tell about ${unclear.length === 1 ? quoted(unclear[0]) : many(unclear.length, 'line')}`)
      if (say.length) out.push({ kind: 'unknown', text: `${capital(say.length > 1 ? `${say.slice(0, -1).join(', ')}, and ${say.at(-1)}` : say[0])}.`, lines: all.map(place), to: goTo(all[0]) })
      else if (!isBuilt && !s.parts.some(part => part.own) && !tried && !onlyDock) out.push({ kind: 'unknown', text: 'Nothing is built yet, so nobody can know whether it does what the pages say.', lines: [], to: null })
    }
    const fresh = { pages: c.fresh.pages.filter(id => see({ page: id })), lines: c.fresh.lines.filter(see) }
    if (fresh.pages.length || fresh.lines.length) {
      const named = fresh.lines.filter(line => line.text && !fresh.pages.includes(line.page)), some_ = [...fresh.pages.slice(0, 2).map(id => `the page ${d.pages.get(id)?.title ?? id}`), ...named.slice(0, fresh.pages.length ? 0 : 1).map(quoted)], rest = fresh.pages.length + named.length - some_.length
      out.push({ kind: 'new', text: `Since ${sinceWhen(c.about.seen)} there is something new: ${listed([...some_, ...(rest > 0 ? [many(rest, 'other thing')] : [])])}.`, lines: fresh.lines.map(line => ({ part: line.part ?? null, line: line.number, page: line.page })), to: { show: 'changes' } })
    }
    const step = next(page)
    out.push({ kind: 'help', text: step.text, lines: [], to: step.to, button: step.button, usual: step.usual })
    // If a line that matters most isn't true, what is wrong comes first.
    if (broken.length) out.sort((a, b) => (a.kind !== 'wrong') - (b.kind !== 'wrong'))
    return out.slice(0, 5)
  }

  // ---- this project in the log

  const KIND = { said: 'what somebody said', tickets: 'tickets', sort: 'what a check found', read: 'somebody who read the pages', pages: 'other pages' }
  function cameFrom(one) {
    const from = fromOf(one)
    return from ? `It came from ${lower(short(from.name, 90) || (KIND[from.kind] ?? 'somebody'))}` : 'Somebody proposed it'
  }

  function row() {
    const wrong = wrongLines(() => true), waits = []
    if (c.kind === 'described' && !c.looking) {
      for (const line of wrong.filter(line => line.matters)) waits.push({ text: short(bareWords(line.text), 200), from: ended(`It isn't true, and it matters most: ${short(line.matters, 90)}`), usual: line.mend ? c.price({ kind: 'build', part: line.part, lines: 1, anew: false }).usual : null, to: goTo(line), matters: true })
      for (const one of waiting()) if (!one.about.some(place => waits.some(other => other.to?.go === `${place.page}:${place.number}`))) waits.push({ text: short(one.text, 200), from: { not_true: 'Somebody tried it, and it isn\'t so', cannot_tell: 'Nobody but you can tell', said: 'It comes from what somebody said', round: 'It came of the last work' }[one.kind] ?? 'It is yours to decide', usual: null, to: { show: 'decide' }, matters: false })
      for (const one of raw.known.proposals.filter(one => OPEN.includes(one.state))) waits.push({ text: short(one.about ?? one.name, 200), from: cameFrom(one), usual: null, to: { show: 'proposed' }, matters: false })
      for (const one of dock) if (one.known.waiting.length) waits.push({ text: waitingSays(one), from: 'What is known about the two asks you', usual: null, to: { show: 'docked', part: one.name, view: 'you' }, matters: false })
    }
    const proposed = raw.known.proposals.filter(one => [...OPEN, 'making'].includes(one.state)).reduce((sum, one) => sum + one.lines.filter(line => line.out == null).length, 0)
    const work = s.parts.filter(part => part.state === 'changed'), never = c.kind !== 'described' || s.parts.every(part => ['never_built'].includes(part.state))
    const n = wrong.length + waiting().filter(one => one.kind !== 'not_true').length
    const how = c.kind === 'described' && unheld() ? 'There is software, and nobody knows yet whether it agrees with the description.' : c.kind !== 'described' ? { empty: 'Nothing is written down yet.', loose: 'There are pages, and no description yet.', software: 'There is software, and no description yet.', unclear: 'It isn\'t clear which page is about the whole.' }[c.kind] ?? 'It has no description.'
      : c.looking && !raw.hasKnown ? 'It isn\'t known what was built.' : never ? (onlyDock ? [...dock.map(twice), ...dock.map(unexplainedSays)].filter(Boolean).join(' ') : 'Nothing is built yet.') : wrong.length || n ? `Works, with ${n === 1 ? 'one thing' : many(n, 'thing')} to look at.` : proposed ? `${Count(proposed)} ${proposed === 1 ? 'line is' : 'lines are'} proposed.` : work.length ? 'Something has changed on the pages since it was built.' : s.allLines.every(line => line.kind === 'untried') ? 'Nobody has tried it yet.' : openLines(() => true).length ? 'Works, as far as it was tried.' : 'Works.'
    const failed = raw.jobs.filter(job => ['failed', 'cut_off'].includes(job.state) && c.here(job.number) && !(c.about.looked && Date.parse(c.about.looked) > Date.parse(job.ended ?? job.started)) && !raw.jobs.some(other => other.number > job.number && other.kind === job.kind && other.part === job.part))
    const working = [...running, ...failed].map(job => ({ number: job.number, kind: job.kind, part: job.part ?? null, state: job.state, started: job.started ?? null, why: job.why ?? null, round: job.round ?? null, usual_minutes: c.price({ kind: job.kind, part: job.part, lines: job.lines, anew: job.from == null, eyes: job.eyes ?? 'lines' }).usual_minutes }))
    const week = Date.now() - 7 * 86400000, came = []
    for (const line of s.allLines) if (line.kind === 'true' && Date.parse(line.when) > week) {
      // Since when it has been true without a break: one that is only tried again didn't come true again.
      let i = line.list.indexOf(line.shown)
      while (i > 0 && line.list[i - 1].entry.answer === true && !line.list[i - 1].entry.accepted) i--
      const since = line.list[i]?.entry.when ?? line.when
      if (Date.parse(since) > week) came.push({ when: since, text: plain(bareWords(line.text)) })
    }
    came.sort((a, b) => Date.parse(b.when) - Date.parse(a.when))
    const times = [...raw.jobs.map(job => job.ended ?? job.started), c.about.changed].filter(Boolean).map(iso => Date.parse(iso)).filter(n => !isNaN(n))
    return { name: d.name ?? c.about.name, parts: d.parts.filter(part => part.name !== '*').map(part => part.name), looking: c.looking, when: times.length ? new Date(Math.max(...times)).toISOString() : null, how, waits: c.looking ? [] : waits.slice(0, 3), more: c.looking ? 0 : Math.max(0, waits.length - 3), working: c.looking ? [] : working, proposed: c.looking ? 0 : proposed, came: c.looking ? [] : came.slice(0, 12) }
  }

  /** What became of each ticket goes by its lines alone. */
  function tickets() {
    const states = { proposed: 'proposed', making: 'making' }
    return raw.known.tickets.filter(one => one.id !== undefined).map(ticket => {
      const own = (ticket.lines ?? []).filter(line => line.text)
      const mine = raw.known.proposals.flatMap(one => one.lines.filter(line => [line.for ?? []].flat().includes(ticket.id) || own.some(o => o.page === line.page && o.text === line.text)).map(line => ({ line, one })))
      const live = mine.filter(({ line, one }) => line.out == null && one.state !== 'left'), dropped = mine.filter(({ line, one }) => line.out != null || one.state === 'left')
      const lines = [...own.filter(o => !dropped.some(({ line }) => line.page === o.page && line.text === o.text) || live.some(({ line }) => line.page === o.page && line.text === o.text))]
      for (const { line } of live) if (line.text !== null && !lines.some(o => o.page === line.page && o.text === line.text)) lines.push({ page: line.page, text: line.text })
      let waits = false, making = false, wrong = false, untried = false
      const rows = lines.map(o => {
        const known = lineAt(o.page, o.text), could = live.find(({ line }) => line.page === o.page && line.text === o.text)
        const at = known ? { page: known.page, line: known.number, text: known.text } : { page: o.page, line: null, text: o.text }
        if (could && OPEN.includes(could.one.state)) waits = true
        else if (could?.one.state === 'making') making = true
        // One that says something isn't so is only done by a try after it was taken.
        else if (known && ['true', 'accepted'].includes(known.kind) && !(o.again && Date.parse(known.when) <= Date.parse(ticket.taken))) return { ...at, answer: true, saw: known.saw ?? null }
        else if (known && busy.has(known.part)) making = true
        else if (known?.mend) waits = true
        else if (known?.kind === 'not_true' || known?.kind === 'cannot_tell') { wrong = true }
        else untried = true
        return { ...at, ...(known && known.answer !== undefined ? { answer: known.answer } : {}), saw: known?.saw ?? null }
      })
      const state = ticket.question || (!rows.length && ticket.state !== 'done') ? 'back' : making ? states.making : waits ? states.proposed : wrong ? 'back' : untried ? 'making' : 'done'
      return { id: ticket.id, title: ticket.title ?? '', from: ticket.from ?? null, state, told: ticket.told ?? null, lines: rows, question: ticket.question ?? (state === 'back' && dropped.length && !rows.length ? words(dropped[0].line.out) ?? words(dropped[0].one.why) : null), ...(ticket.untold ? { untold: ticket.untold } : {}) }
    })
  }
  return { sentences, next, decide, waiting, stock, goodEnough, row, tickets, located, lineAt, wayOf, underPage, inView, costs, canText, happened, stillAsks }
}
export { minutesOf }
