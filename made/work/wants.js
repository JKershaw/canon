// What comes back from those who only read, and what becomes of it: remarks, tickets, proposals, and what the sorter and
// the reader gave (canon/app/work/say.md, tickets.md, proposals.md, decide.md).
import fs from 'node:fs'
import path from 'node:path'
import { writeLines, wouldBe, linesOf } from './lines.js'
import { hiderOf } from './private.js'
import { run } from './proc.js'
import { harbour } from './relay.js'
import { Refusal, bad, capital, flat, hash, isObject, listed, many, now, readJson, readText, remove, row as inRow, short, words, writeWhole, json } from './util.js'

const TIMES = { minutes: 2 }
export function wants(ctx) {
  const { k, place, looks, mem } = ctx, one = inRow(), telling = inRow()
  const pageId = page => String(page ?? '').replace(/^canon\//, '')
  /** The words of a line as a page has them, also where somebody gives it with the sign of a list or as a row of a table. */
  const strip = text => { const own = flat(text), row = own.startsWith('|') ? linesOf(own) : []; return row.length === 1 ? row[0].text : own.replace(/^([-*+]|\d+[.)])\s+/, '') }
  const lineOf = (l, page, text) => { const lines = l.pages.get(pageId(page))?.lines ?? [], own = strip(text); return typeof text === 'number' ? lines.find(line => line.number === text) : lines.find(line => line.text === own) ?? lines.find(line => line.text.startsWith(own) && own.length > 20) ?? null }
  const partOf = (l, page) => l.pages.get(pageId(page))?.part ?? null
  /** A change as a reader gives it, in the form of `propose`, or null if it has no place. */
  function change(l, row, more = {}) {
    if (!isObject(row) || !words(row.page)) return null
    const page = pageId(row.page), there = l.pages.get(page), text = row.text === null ? null : words(row.text) ? strip(row.text) : undefined, out = { page, ...more, ...(words(row.chosen) ? { chosen: row.chosen } : {}) }
    if (text === undefined) return null
    if (words(row.was)) { const line = lineOf(l, page, row.was); return line && line.text !== text ? { ...out, line: line.number, text } : null }
    if (text === null) return null
    const after = words(row.after) ? lineOf(l, page, row.after)?.number ?? (there?.text.split(/\r?\n/).some(one => one.trim() === row.after.trim()) ? row.after.trim() : null) : there ? there.lines.length && row.after === undefined ? there.lines.at(-1).number : 0 : undefined
    if (!there) return { ...out, text, ...(words(row.title) ? { title: row.title } : {}), ...(words(row.under) && l.pages.has(pageId(row.under)) ? { under: pageId(row.under) } : {}), ...(words(row.after) ? { after: strip(row.after) } : {}) }
    return there.lines.some(line => line.text === text) ? null : { ...out, text, after: after ?? there.lines.at(-1)?.number ?? 0 }
  }
  /** What a reader or a sorter wrote that has no place on the pages is kept as an idea, and not dropped. */
  async function noPlace(who, rows) {
    if (rows.length) await k.sorted(null, { beside: true, ideas: rows.map(row => ({ text: `${who} wanted this on ${pageId(row.page)}, and it has no place there: ${words(row.text) ? `"${flat(row.text)}"` : 'a line gone'}${words(row.was) ? `, in place of "${flat(row.was)}"` : ''}`, page: pageId(row.page) })) })
  }
  /** Whether what was given says nothing new: the line is on the page in these words already. */
  const there_ = (l, row) => words(row.text) && Boolean(lineOf(l, row.page, row.text))
  /** Makes a proposal. A line that is refused is left out and named, and doesn't stop the others. */
  async function propose(input, lost = []) {
    let lines = input.lines.filter(Boolean)
    for (let i = 0; i <= input.lines.length && lines.length; i++) {
      try { return { ...await k.do('propose', { ...input, lines }), lost } } catch (error) {
        if (error.code !== 'bad_input' || !(error.number >= 1) || typeof error.number !== 'number') throw error
        lost.push({ line: lines[error.number - 1], why: error.message }); lines = lines.filter((_, n) => n !== error.number - 1)
      }
    }
    return { number: null, lost }
  }
  const touches = (l, list) => (Array.isArray(list) ? list : []).map(row => ({ row, line: words(row?.line) ? lineOf(l, row.page, row.line) : null })).filter(({ row, line }) => isObject(row) && l.pages.has(pageId(row.page)) && (line || !words(row.line))).map(({ row, line }) => ({ page: pageId(row.page), ...(line ? { line: line.number } : {}), why: words(row.why) ?? 'It says something about the same.' }))
  /** A question to the owner, with what the pages demand of it. */
  function question(l, row, more = {}) {
    if (!isObject(row) || !words(row.text)) return null
    const letters = 'abcdefgh', answers = (Array.isArray(row.answers) ? row.answers : []).filter(one => isObject(one) && words(one.text)).map((one, i) => ({ letter: letters[i], text: one.text, does: ['right', 'keep', 'change', 'build', 'use', 'any', 'accept', 'nothing'].includes(one.does) ? one.does : 'nothing', ...(Array.isArray(one.changes) && one.changes.length ? { changes: one.changes.filter(isObject).map(({ page, old, new: is }) => ({ page: pageId(page), old: old ?? null, new: is ?? null })) } : {}) }))
    const best = answers.find(one => one.letter === String(row.recommended ?? '').toLowerCase()) ?? null
    // What changes a page, costs money or can't be undone is never taken by itself.
    const alone = best && !best.changes && !['build', 'change', 'use'].includes(best.does) && /^\d{4}-\d\d-\d\d/.test(row.by_itself ?? '') ? row.by_itself.slice(0, 10) : null
    return { kind: ['not_true', 'cannot_tell', 'decided', 'contradiction', 'light', 'said', 'round'].includes(row.kind) ? row.kind : 'not_true', sort: ['wrong', 'in_the_way', 'question', 'better', 'wish'].includes(row.sort) ? row.sort : 'question', about: (Array.isArray(row.about) ? row.about : []).filter(isObject).map(at => ({ page: pageId(at.page), line: at.line ?? null })), text: row.text, seen: words(row.seen), picture: words(row.picture) ? path.basename(row.picture) : null, answers, recommended: best?.letter ?? null, reason: words(row.reason), continues: words(row.continues) ?? 'Everything stays as it is until then.', by_itself: alone, ...more }
  }

  // ---- what the sorter gave

  async function sorted(number, result, { proposal = null, builds = [], mended = null } = {}) {
    const l = await looks.look(), decide = (Array.isArray(result.decide) ? result.decide : []).map(row => question(l, row, proposal != null ? { proposal } : {})).filter(Boolean)
    const at = row => { if (!isObject(row)) return null; const line = lineOf(l, row.page, row.line ?? row.text); return line ? { page: pageId(row.page), line: line.text, text: line.text, number: line.number, part: partOf(l, row.page) ?? (l.cut ? '*' : l.free[0]?.name) } : null }
    const mend = (Array.isArray(result.mend) ? result.mend : []).map(row => { const one = at(row); return one && { ...one, in: [row.in ?? []].flat().filter(name => l.free.some(part => part.name === name)) } }).filter(Boolean).map(one => one.part === '*' && !one.in.length ? { ...one, in: l.free.length === 1 ? [l.free[0].name] : [] } : one)
    // Matters of taste and wishes stand last; otherwise the order is the sorter's.
    decide.sort((a, b) => ['better', 'wish'].includes(a.sort) - ['better', 'wish'].includes(b.sort))
    await k.sorted(number, { decide, mend: mended ? mend.filter(row => !mended.has(`${row.part}\n${row.page}\n${row.line}`)) : mend, other: (Array.isArray(result.other) ? result.other : []).map(at).filter(Boolean), decided: (Array.isArray(result.decided) ? result.decided : []).filter(isObject).map(row => ({ ...row, page: pageId(row.page) })), matters: Array.isArray(result.matters) ? result.matters.filter(isObject).map(row => ({ ...row, page: pageId(row.page) })) : undefined, can: words(isObject(result.can) ? result.can.text : result.can) ?? undefined, ideas: Array.isArray(result.ideas) ? result.ideas : [], ...(isObject(result.care) ? { care: result.care } : {}) })
    let made = null
    const wanted = isObject(result.propose) && Array.isArray(result.propose.lines) ? result.propose.lines : []
    await noPlace('The sorter', wanted.filter(row => isObject(row) && words(row.page) && !change(l, row) && !there_(l, row)))
    if (isObject(result.propose) && Array.isArray(result.propose.lines)) made = await propose({ lines: wanted.map(row => change(l, row)), name: words(result.propose.name) ?? undefined, about: words(result.propose.about) ?? undefined, from: { kind: 'sort', when: now(), name: 'What came of the last check' }, ...(proposal != null ? { number: proposal } : {}) }).catch(error => ({ number: null, lost: [{ why: error.message }] }))
    if (made?.lost.length) await k.sorted(null, { beside: true, ideas: made.lost.filter(one => one.line?.text).map(one => ({ text: `The sorter wanted this line on ${one.line.page}, and it has no place there: ${one.line.text}`, page: one.line.page })) })
    return { mend, decide, proposal: made?.number ?? null, builds }
  }
  /** What somebody who read all the pages gave. `ask` holds what stops a round. */
  async function read(number, result) {
    const l = await looks.look(), decide = (Array.isArray(result.decide) ? result.decide : []).map(row => question(l, row)).filter(Boolean)
    const before = new Set((await k.ask('decide')).list.map(one => one.number))
    await k.sorted(number, { decide, matters: Array.isArray(result.matters) ? result.matters.filter(isObject).map(row => ({ ...row, page: pageId(row.page) })) : undefined, ...(isObject(result.care) ? { care: result.care } : {}) })
    const known = looks.known('decide.json', []), ask = known.filter(one => one.job === number && one.state === 'open' && !before.has(one.number)).map(one => one.number)
    const found = (Array.isArray(result.found) ? result.found : []).filter(isObject), rows = found.filter(one => isObject(one.change)).map(one => ({ row: one, is: change(l, one.change) }))
    // What is cut into parts already isn't cut again: parts that are named all the same are left aside.
    const parts = !l.cut && Array.isArray(result.parts) ? result.parts.filter(one => isObject(one) && words(one.name) && words(one.page)) : [], cut = parts.length > 1
    let made = null
    // Only what is carried into the proposal is counted.
    const carried = rows.filter(one => one.is), gaps = n => `${many(n, 'gap')} in the pages would be closed, so that a builder doesn't have to guess.`
    if (carried.length) made = await propose({ lines: carried.map(one => one.is), name: cut ? `Cut it into ${parts.length} parts` : 'What somebody found who read the pages', about: cut ? `It is too large for one builder. These would be its parts: ${listed(parts.map(one => one.name))}.` : gaps(carried.length), from: { kind: 'read', when: now(), name: 'Reading the pages' } }).catch(() => null)
    if (!cut && made?.number && made.lost.length) await k.proposal(made.number, { about: gaps(carried.length - made.lost.length) })
    await noPlace('Somebody who read the pages', [...rows.filter(one => !one.is && !there_(l, one.row.change)).map(one => one.row.change), ...(made?.lost ?? []).map(one => one.line).filter(Boolean)])
    if (cut && made?.number) mem.set('rounds', `cut ${made.number}`, { parts: parts.map(one => ({ name: one.name, page: pageId(one.page), folder: words(one.folder) ?? one.name, ...(Array.isArray(one.needs) && one.needs.length ? { needs: one.needs } : {}) })), meet: words(result.meet) ? pageId(result.meet) : null })
    const advice = [words(result.advice), ...found.filter(one => words(one.text)).map(one => `- ${flat(one.text)}${isObject(one.change) && words(one.change.text) ? ` It should read: "${flat(one.change.text)}"` : ''}`)].filter(Boolean).join('\n')
    return { ask, proposal: made?.number ?? null, cut: cut && Boolean(made?.number), advice: advice || null }
  }
  async function contradictions(number, results) {
    const l = await looks.look(), [proposal] = await k.ask('proposed', { number }), found = results.flatMap(result => Array.isArray(result?.found) ? result.found : []).filter(one => isObject(one) && words(one.text))
    if (!proposal) return 0
    // What they found stands beside the lines that it is about, and what is about none of them beside the first.
    const raw = looks.known('proposals.json', []).find(one => one.number === number), about = new Map()
    for (const one of found) {
      const places = [...Array.isArray(one.about) ? one.about : [], ...(one.page ? [{ page: one.page, line: one.line }] : [])].filter(isObject).map(at => ({ page: pageId(at.page), line: strip(at.line) }))
      const hits = raw.lines.filter(line => line.out == null && places.some(at => at.page === line.page && (at.line === line.text || at.line === line.was))), goals = hits.length ? hits : raw.lines.filter(line => line.out == null).slice(0, 1)
      for (const line of goals) about.set(line, [...about.get(line) ?? [], { page: pageId(one.page ?? places[0]?.page), line: words(one.line) ? strip(one.line) : places[0]?.line ?? null, text: one.text, is: words(one.is) }])
    }
    await k.proposal(number, { lines: raw.lines.map(line => about.has(line) ? { ...line, found: about.get(line) } : line) })
    return found.length
  }

  // ---- what somebody said

  const saidNow = () => looks.known('said.json', []).filter(one => one.text !== undefined)
  /** Changes what was said, one change after the other, because the whole list is written each time. */
  const changeSaid = f => one(async () => { const list = saidNow(), next = f(list) ?? list, done = await k.said(next); ctx.tell(['said']); return done.numbers ?? next.map(one => one.number) })
  async function keep(list) { const before = new Set(saidNow().map(one => one.number)); await changeSaid(all => [...all, ...list]); return saidNow().filter(one => !before.has(one.number)).map(one => one.number) }

  /** What came of remarks. Each thing gets a record of its own. Gives { proposals, decide, left }. */
  async function heard(job, numbers, result) {
    const l = await looks.look(), things = (Array.isArray(result?.things) ? result.things : []).filter(isObject), used = new Set(), proposals = [], out = { proposals, answers: [], left: [], used: 0 }
    for (const thing of things) {
      const from = numbers.includes(Number(thing.from)) ? Number(thing.from) : numbers[0], whole = saidNow().find(one => one.number === from)
      if (!whole) continue
      let number = from
      // The first thing keeps the record, and each of the others gets one of its own with its words.
      if (used.has(from)) { [number] = await keep([{ text: words(thing.words) ?? whole.text, picture: whole.picture ?? null, when: whole.when, state: 'waiting' }]) } else if (things.filter(other => Number(other.from) === Number(thing.from)).length > 1 && words(thing.words)) await changeSaid(all => all.map(one => one.number === number ? { ...one, text: thing.words } : one))
      used.add(from)
      const about = (Array.isArray(thing.about) ? thing.about : []).filter(isObject).map(at => { const line = lineOf(l, at.page, at.line); return l.pages.has(pageId(at.page)) ? { page: pageId(at.page), line: line?.text ?? null } : null }).filter(Boolean)
      const more = { about: about.length ? about : null }, hide = await hiderOf(looks), private_ = text => { const own = flat(text); return !own || own === flat(whole.text) || (flat(whole.text).length > 12 && own.includes(flat(whole.text))) || hide(own) !== own ? 'Somebody who uses it says that this isn\'t so.' : own }
      let state = 'waiting'
      if (thing.is === 'wrong' && about.some(at => at.line)) {
        for (const at of about.filter(at => at.line)) { const line = lineOf(l, at.page, at.line); await k.do('answer', { part: partOf(l, at.page) ?? l.free[0].name, line: line.number, text: line.text, is: false, mend: true, saw: private_(thing.saw) }) }
        state = 'to_build'
      } else if (thing.is === 'new' && Array.isArray(thing.lines)) {
        const open = thing.proposal != null && (await k.ask('proposed')).find(one => one.number === Number(thing.proposal) && ['waits', 'beside'].includes(one.state))
        const done = await propose({ lines: thing.lines.map(row => change(l, row, { for: number })), touches: touches(l, thing.touches), ...(open ? { number: open.number } : { name: words(thing.name) ?? undefined, about: words(thing.different) ?? undefined, from: { kind: 'said', when: whole.when, name: '' } }) }).catch(error => ({ number: null, lost: [{ why: error.message }] }))
        if (done.number) { if (!proposals.includes(done.number)) proposals.push(done.number); more.proposal = done.number; state = 'to_build'; more.answer = open ? `This changes what is proposed already as ${open.name}.` : undefined; more.about = thing.lines.filter(isObject).map(row => ({ page: pageId(row.page), line: words(row.text) ? strip(row.text) : null })) } else more.answer = 'Somebody read it, and the lines that they wrote for it have no place on the pages. Say it once more, in other words.'
      } else if (thing.is === 'against') {
        const ask = question(l, { ...isObject(thing.ask) ? thing.ask : {}, about: thing.ask?.about ?? thing.about }, { kind: 'said', said: number })
        if (ask) { const { numbers: [decide] } = await k.sorted(job, { decide: [ask], beside: true }); more.thing = decide; state = 'to_decide' }
      } else if (thing.is === 'question') { more.answer = words(thing.answer) ?? 'No page answers this.'; state = 'settled'; out.answers.push(more.answer) }
      else if (thing.is === 'idea') { await k.do('idea', { text: words(thing.idea) ?? whole.text, ...(about[0] ? { page: about[0].page } : {}) }); state = 'settled'; more.answer = 'It is kept among what could be better.' }
      else more.answer = 'Somebody read it, and couldn\'t say what it is about. Say it once more, in other words.'
      await changeSaid(all => all.map(one => one.number === number ? { ...one, state, ...Object.fromEntries(Object.entries(more).filter(([, value]) => value !== undefined)) } : one))
    }
    out.used = used.size
    for (const rest of Array.isArray(result?.rest) ? result.rest : []) if (words(rest?.words)) out.left.push(...await keep([{ text: rest.words, state: 'waiting' }]))
    out.left.push(...numbers.filter(number => !used.has(number) && saidNow().find(one => one.number === number)?.state === 'waiting' && !(Array.isArray(result?.rest) ? result.rest : []).some(rest => Number(rest?.from) === number)))
    // What was cut in two keeps no record without words of its own.
    for (const rest of Array.isArray(result?.rest) ? result.rest : []) if (numbers.includes(Number(rest?.from)) && !used.has(Number(rest.from))) { await changeSaid(all => all.map(one => one.number === Number(rest.from) ? { ...one, state: 'settled', answer: 'The rest of it stands by itself.' } : one)) }
    return out
  }
  /** What somebody said is settled when every line that came of it has been tried since and is true. */
  async function settle() {
    const open = saidNow().filter(one => one.state === 'to_build')
    if (!open.length) return
    const l = await looks.look(), all = l.parts.flatMap(part => part.lines), proposals = looks.known('proposals.json', []), done = []
    for (const one of open) {
      const proposal = one.proposal != null ? proposals.find(other => other.number === one.proposal) : null
      if (proposal && ['waits', 'beside'].includes(proposal.state)) continue
      const own = proposal ? proposal.lines.filter(line => line.out == null && line.text !== null && [line.for ?? []].flat().includes(one.number)) : [one.about ?? []].flat().map(at => ({ page: at.page, text: at.line ?? at.text })).filter(at => at.text)
      if (own.length && own.every(at => { const line = all.find(line => line.text === at.text && line.page === at.page) ?? all.find(line => line.text === at.text); return line?.answer === true && !line.stale && Date.parse(line.when) > Date.parse(one.when) })) done.push(one)
    }
    if (!done.length) return
    await changeSaid(list => list.map(one => done.some(other => other.number === one.number) ? { ...one, state: 'settled', settled: now() } : one))
    for (const one of done) ctx.message(happened(one))
  }
  const day = iso => { const then = new Date(iso), days = (Date.now() - then) / 86400000; return days < 1 && then.getDate() === new Date().getDate() ? 'Today' : days < 6.5 ? `On ${then.toLocaleDateString('en-GB', { weekday: 'long' })}` : `On ${then.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` }
  const happened = one => `${day(one.when)} you said: "${short(one.text, 120).replace(/[.!?]$/, '')}". That is right now.`
  const settledSince = () => saidNow().filter(one => one.settled && (!mem.all.looked || one.settled > mem.all.looked)).map(happened)

  // ---- tickets

  const tool = () => { const one = looks.config().tickets; return isObject(one) && words(one.command) ? { command: one.command, name: words(one.name) ?? 'the list', close: one.close !== false } : null }
  function pileOf(given) {
    if (typeof given === 'string') try { given = JSON.parse(given) } catch { throw bad('This pile isn\'t JSON.', 'Give a list of `{ "id": "…", "title": "…", "text": "…", "from": "…" }`.') }
    if (!Array.isArray(given) || given.some(one => !isObject(one) || one.id === undefined || one.id === null || !words(one.title))) throw bad('A pile is a list of tickets, and each has at least an `id` and a `title`.', 'Look at the form on the page about tickets.')
    return given.map(one => ({ id: one.id, title: one.title, text: typeof one.text === 'string' ? one.text : '', from: words(one.from) }))
  }
  /** The project's own list, which is only asked for when somebody wants it. */
  async function listNow(agreed) {
    const own = tool()
    if (!own) throw new Refusal('not_found', 'This project names no list of tickets.', 'Give a file with them, or write `tickets` into canon/canon.json.')
    await ctx.made.trust(own.command, agreed, `Asking ${own.name} for its tickets`)
    const end = await run(`${own.command} list`, { cwd: place, ms: TIMES.minutes * 60000 }).done
    if (end.code !== 0) throw new Refusal('failed', `${own.name} didn't give its list: ${short(end.err || end.out || `it ended with ${end.code}`, 400)}`, 'Look whether you are signed in there, and try it again.')
    return pileOf(end.out)
  }
  /** Those that aren't in it already. One that is still on its way changes nothing by being taken again. */
  function fresh(pile) { const known = new Map(looks.known('tickets.json', []).map(one => [String(one.id), one])); const seen = new Set(); return pile.filter(one => { const id = String(one.id), old = known.get(id); if (seen.has(id)) return false; seen.add(id); return !old || (!old.lines?.length && (old.waits || (old.question && (old.title !== one.title || old.text !== one.text)))) }) }

  /** What came of a pile. Gives { proposal, done: [ids], left: [ids] }. */
  async function taken(job, pile, rows, result) {
    const l = await looks.look(), byId = new Map(pile.map(one => [String(one.id), one])), done = new Map(), lines = [], records = []
    for (const row of rows) { const ticket = byId.get(String(row.id)); if (ticket) done.set(String(row.id), { row, ticket }) }
    const asked = new Set([...done.values()].filter(({ row }) => words(row.question)).flatMap(({ row, ticket }) => [ticket.id, ...[row.with ?? []].flat()].map(String)))
    for (const [id, { row, ticket }] of done) {
      const record = { id: ticket.id, lines: [], question: words(row.question) ?? (asked.has(id) ? words([...done.values()].find(({ row }) => [row.with ?? []].flat().map(String).includes(id) && words(row.question))?.row.question) : null), waits: undefined }
      // Neither of two that contradict each other is in the proposal until it is answered.
      if (!record.question) {
        for (const given of Array.isArray(row.lines) ? row.lines : []) { const is = change(l, given); if (!is) { const there = isObject(given) && words(given.text) ? lineOf(l, given.page, given.text) : null; if (there) record.lines.push({ page: pageId(given.page), text: there.text }); continue } const same = lines.find(one => one.page === is.page && one.text === is.text && one.line === is.line); if (same) same.for.push(ticket.id); else lines.push({ ...is, for: [ticket.id] }) }
        const mark = async (list, again) => { for (const at of Array.isArray(list) ? list : []) { const line = isObject(at) ? lineOf(l, at.page, at.line) : null; if (!line) continue; record.lines.push({ page: pageId(at.page), text: line.text, ...(again ? { again: true, ...(words(at.saw) ? { says: at.saw } : {}) } : {}) }) } }
        await mark(row.already, false); await mark(row.again, true)
        for (const at of Array.isArray(row.wrong) ? row.wrong : []) { const line = isObject(at) ? lineOf(l, at.page, at.line) : null; if (!line) continue; record.lines.push({ page: pageId(at.page), text: line.text }); const known = l.parts.flatMap(part => part.lines).find(one => one.page === pageId(at.page) && one.number === line.number); if (known?.answer !== true) await k.do('answer', { part: partOf(l, at.page) ?? l.free[0].name, line: line.number, text: line.text, is: false, mend: true, saw: words(at.saw) ?? 'A ticket says that it isn\'t so.' }); else record.lines.at(-1).again = true }
        if (!record.lines.length && !lines.some(one => one.for.includes(ticket.id))) record.question = 'It isn\'t clear what of this software it is about. What would you see, if it were done?'
      }
      records.push(record)
    }
    const made = lines.length ? await propose({ lines, touches: touches(l, result?.touches), name: words(result?.name) ?? `What ${many(done.size, 'ticket')} ask${done.size === 1 ? 's' : ''} for`, about: words(result?.about) ?? undefined, from: { kind: 'tickets', when: now(), name: listed([...done.values()].slice(0, 6).map(({ ticket }) => String(ticket.id))) } }) : { number: null, lost: [] }
    for (const { line } of made.lost) for (const id of line?.for ?? []) { const record = records.find(one => one.id === id); if (record && !record.lines.length && !lines.some(one => one !== line && one.for.includes(id) && !made.lost.some(other => other.line === one))) record.question ??= 'A line was written for it that has no place on the pages. How should it be?' }
    await k.tickets(records.map(({ waits, ...one }) => ({ ...one, waits: null })))
    // Those that contradict each other are one question on the owner's list.
    for (const [id, { row }] of done) {
      const ids = [...new Set([id, ...[row.with ?? []].flat().map(String)])].filter(one => done.has(one))
      if (!words(row.question) || ids.length < 2) continue
      ids.sort((a, b) => pile.findIndex(one => String(one.id) === a) - pile.findIndex(one => String(one.id) === b))
      const becomes = new Map(ids.map(one => [one, (Array.isArray(done.get(one).row.lines) ? done.get(one).row.lines : []).filter(given => isObject(given) && words(given.page) && (words(given.text) || given.text === null)).map(given => ({ page: pageId(given.page), old: words(given.was) ? strip(given.was) : null, new: given.text === null ? null : strip(given.text) }))]))
      const best = ids.includes(String(row.rather)) ? ids.indexOf(String(row.rather)) : 0, letters = 'abcdefgh', given = ids.slice(0, 7), pages = [...becomes.values()].flat()
      const ask = question(l, { text: `${listed(ids)} contradict each other. ${row.question}`, about: pages.length ? pages.filter((one, i) => pages.findIndex(other => other.page === one.page) === i).map(one => ({ page: one.page, line: null })) : [], answers: [...given.map(one => ({ text: `As ${one} says${words(done.get(one).ticket.title) ? `: ${short(done.get(one).ticket.title, 100)}` : ''}`, does: becomes.get(one).length ? 'change' : 'nothing', changes: becomes.get(one) })), { text: 'Neither of them', does: 'nothing' }], recommended: letters[Math.min(best, given.length - 1)], reason: words(row.because) ?? 'It came first, and nothing on the pages speaks for the other.', continues: 'Neither of them is made. The other tickets don\'t wait for it.' }, { kind: 'contradiction', tickets: ids, proposal: made.number ?? 0 })
      const { numbers: [number] } = await k.sorted(job, { decide: [ask], beside: true })
      mem.set('rounds', `tickets ${number}`, { ids: given, lines: Object.fromEntries(given.map(one => [one, becomes.get(one).filter(line => line.new !== null).map(line => ({ page: line.page, text: line.new }))])) })
    }
    // What a ticket says isn't so is tried again with what it says.
    const again = records.flatMap(one => one.lines.filter(line => line.again).map(line => ({ id: one.id, ...line })))
    if (again.length) mem.set('rounds', `again ${made.number ?? 'alone'}`, { lines: again })
    return { proposal: made.number, done: [...done.keys()], left: pile.filter(one => !done.has(String(one.id))).map(one => one.id), again }
  }

  /** The owner has said which of several tickets holds. That one has its lines now, and the others go back with the answer. */
  async function chosen(number, answer) {
    const known = mem.get('rounds', `tickets ${number}`), i = 'abcdefgh'.indexOf(String(answer ?? '').toLowerCase())
    if (!known) return
    // Somebody's own words are more than one of the answers, and stand with the tickets as they were said.
    const own = String(answer ?? '').length > 1 ? String(answer) : null, mine = own ? undefined : known.ids[i], rows = known.ids.map(id => id === mine ? { id: looks.known('tickets.json', []).find(one => String(one.id) === id)?.id ?? id, question: null, lines: known.lines[id] ?? [] } : { id: looks.known('tickets.json', []).find(one => String(one.id) === id)?.id ?? id, question: mine ? `The answer was ${mine}, which contradicts this one. What would you still like?` : own ? `The answer was: "${own}" Take it once more in these words, if something is to come of it.` : 'The answer was neither of them. What would you like instead?' })
    await k.tickets(rows); mem.set('rounds', `tickets ${number}`, null)
  }

  /** Tells the list what became of its tickets. Each is told the same thing only once, and what couldn't be passed on waits. */
  const tell = () => telling(async () => {
    const known = looks.known('tickets.json', []), rows = await k.ask('tickets')
    const news = rows.filter(row => row.state !== row.told).map(row => ({ row, by: known.find(one => one.id === row.id)?.by }))
    // It is told after a yes and when something is done, and not when somebody has only written a proposal.
    if (!news.some(({ row }) => ['making', 'done'].includes(row.state) || ['making', 'done'].includes(row.told) || row.untold)) return
    const own = tool(), listed_ = news.filter(({ by }) => by === 'list'), harbours = new Map()
    for (const one of news) if (isObject(one.by) && one.by.harbour) harbours.set(one.by.harbour, [...harbours.get(one.by.harbour) ?? [], one.row])
    const note = async (list, failed) => { await k.tickets(list.map(row => ({ id: row.id, ...(failed ? { untold: failed } : { told: row.state, untold: null }) }))) }
    if (own && listed_.length && await k.agreed(own.command)) {
      const list = listed_.map(one => one.row), end = await run(`${own.command} tell`, { cwd: place, input: list.map(row => JSON.stringify(row)).join('\n') + '\n', ms: TIMES.minutes * 60000 }).done
      await note(list, end.code === 0 ? null : `${own.name} couldn't be told: ${short(end.err || end.out || `it ended with ${end.code}`, 300)}. It is tried again the next time.`)
    }
    for (const [file, list] of harbours) for (const row of list) { const failed = await harbour.tellTicket(file, row, looks.config().tickets?.close !== false).then(says => says ?? null, error => `Harbour couldn't be told: ${short(error.message, 300)} It is tried again the next time.`); if (failed?.kept) { await k.tickets([{ id: row.id, told: row.state, untold: failed.kept }]); mem.set('byHand', String(row.id), { at: now(), says: failed.kept }); ctx.message(failed.kept) } else await note([row], failed) }
  }).catch(error => { if (process.env.CANON_DEBUG) console.error(error) })
  /** What somebody has to do by hand, for the sentences about what has happened. */
  const byHandSince = () => Object.values(mem.all.byHand ?? {}).filter(one => one?.says && (!mem.all.looked || one.at > mem.all.looked)).map(one => one.says)
  /** What would be told after a yes, of which tickets, and whether that closes one. Every ticket that would hear something is named. */
  async function willTell(ids) {
    const known = looks.known('tickets.json', []), by = row => known.find(one => one.id === row.id)?.by, own = tool()
    const reached = (await k.ask('tickets')).filter(row => by(row) === 'list' ? own : isObject(by(row)) && by(row).harbour)
    const mine = reached.filter(row => ids.some(id => String(id) === String(row.id))), others = reached.filter(row => !mine.includes(row) && row.state !== row.told)
    // Nothing is passed on unless something is being made, is done, or waits to be passed on again.
    if (!mine.length && !others.some(row => ['making', 'done'].includes(row.state) || ['making', 'done'].includes(row.told) || row.untold)) return null
    const name = [...mine, ...others].some(row => by(row) === 'list') ? own.name : 'Harbour', close = looks.config().tickets?.close !== false, ids_ = list => listed(list.map(row => String(row.id)))
    const says = { proposed: 'proposed', making: 'being made', done: 'done', back: 'back to you, with the question or what was seen' }
    const rest = Object.keys(says).map(state => [state, others.filter(row => row.state === state)]).filter(one => one[1].length).map(([state, list]) => `${ids_(list)} that ${list.length === 1 ? 'it is' : 'they are'} ${says[state]}`)
    return [mine.length ? `${capital(name)} is told about ${ids_(mine)} when ${mine.length === 1 ? 'it is' : 'they are'} being made, and when ${mine.length === 1 ? 'it is' : 'they are'} done.` : null, rest.length ? `${mine.length ? 'It is also' : `${capital(name)} is`} told ${listed(rest)}.` : null, close ? 'Done closes a ticket there.' : 'It only tells, and closes nothing.'].filter(Boolean).join(' ')
  }

  // ---- a yes, and taking it back

  const rawOf = number => { const one = looks.known('proposals.json', []).find(one => one.number === number); if (!one) throw new Refusal('not_found', `There is no proposal ${number}.`, 'Look which ones there are.'); return one }
  /** Writes these texts as one change. If one of the pages is another one by then, all are put back. */
  async function write(l, texts, same = []) {
    const done = []
    try {
      for (const [page, text] of texts) { const was = l.pages.get(page)?.text ?? null; if (was === text) continue; const own = same.filter(one => one.page === page).map(({ was, is }) => ({ was, is })); await k.do('save', { page, text, ...(was !== null ? { was: hash(was) } : {}), ...(own.length ? { same: own } : {}) }); done.push([page, was]) }
    } catch (error) { for (const [page, was] of done.reverse()) if (was !== null) await k.do('save', { page, text: was }).catch(() => {}); else await k.do('remove', { page }).catch(() => {}); throw error }
    return done.map(([page]) => page)
  }
  /** Writes the lines of a proposal into the pages. Gives what takes all of that back. */
  async function agree(number) {
    const l = await looks.look(), raw = rawOf(number), lines = raw.lines.filter(line => line.out == null), { texts, lost } = wouldBe(new Map([...l.pages].map(([id, page]) => [id, page.text])), lines)
    if (lost.length) throw new Refusal('changed', `The pages have changed since, and ${lost.length === 1 ? 'this line has' : 'these lines have'} to be looked at again: ${lost.slice(0, 5).map(line => `"${short(line.text ?? line.was, 100)}" on ${line.page}`).join('; ')}. Nothing was written.`, 'Change the line or take it out of the proposal, and agree again.', { text: l.pages.get(lost[0].page)?.text ?? null })
    const at = path.join(place, 'canon', 'canon.json'), config = readText(at)
    const pages = await write(l, texts, lines.filter(line => line.same && line.was && line.text && line.was !== line.text).map(line => ({ page: line.page, was: line.was, is: line.text })))
    const undo = async () => {
      // Those that are new go first, and then the others read as they did.
      for (const page of pages) if (!l.pages.has(page)) await k.do('remove', { page }).catch(() => {})
      for (const page of pages) if (l.pages.has(page)) await k.do('save', { page, text: l.pages.get(page).text }).catch(() => {})
      if (config === null) remove(at); else if (readText(at) !== config) writeWhole(at, config, 0o644)
    }
    const cut = mem.get('rounds', `cut ${number}`)
    if (cut) {
      // No call of the Keeper writes this down for parts that aren't built yet.
      const config = readJson(at, {})
      if (!config.parts) writeWhole(at, json({ ...config, ...(config.first ? {} : { first: l.first }), parts: cut.parts, ...(cut.meet && !config.meet ? { meet: cut.meet } : {}) }), 0o644)
    }
    // A new page that nothing leads to mustn't leave it unclear which page is about the whole.
    else if (l.first && pages.some(page => !l.pages.has(page)) && (await looks.look()).first !== l.first) await k.do('first', { page: l.first })
    return undo
  }
  /** Takes the lines of a proposal out of the pages again. Those that were changed since are named and stay. */
  async function back(number) {
    const l = await looks.look(), lines = rawOf(number).lines.filter(line => line.out == null), texts = new Map(), left = []
    for (const page of new Set(lines.map(line => line.page))) {
      const text = l.pages.get(page)?.text; if (text === undefined) { left.push(...lines.filter(line => line.page === page && line.text)); continue }
      let now_ = text; const own = lines.filter(line => line.page === page && line.was !== line.text), there = linesOf(text).map(line => line.text), changes = []
      for (const line of own) { if (line.text !== null && !there.includes(flat(line.text))) { left.push(line); continue } if (line.text === null) changes.push({ was: null, text: line.was, after: before(number, page, line.was) }); else changes.push({ was: line.text, text: line.was ?? null }) }
      const done = writeLines(now_, changes); left.push(...done.lost)
      texts.set(page, done.text)
    }
    const pages = await write(l, texts, lines.filter(line => line.same && line.was && line.text).map(line => ({ page: line.page, was: line.text, is: line.was })))
    return { pages, left: left.map(line => ({ page: line.page, text: line.text ?? line.was })) }
  }
  /** The line that stood before one that was taken out, from the last version of the page that still had it. */
  function before(number, page, text) {
    const folder = looks.file('history'); let names = []; try { names = fs.readdirSync(folder).sort().reverse() } catch {}
    for (const name of names) { const old = readText(path.join(folder, name, page)); if (old === null) continue; const lines = linesOf(old).map(line => line.text), i = lines.indexOf(flat(text)); if (i >= 0) return lines[i - 1] ?? null }
    return null
  }
  return { lineOf, partOf, change, propose, question, sorted, read, contradictions, chosen, keep, changeSaid, saidNow, heard, settle, settledSince, byHandSince, listNow, pileOf, fresh, taken, tell, willTell, rawOf, agree, back, tool, harbour }
}
