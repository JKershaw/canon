// What each worker gets, worked out before anybody agrees and in the same way when it begins: which lines, from which
// build, by which rules (canon/app/keeper/due.md, canon/app/work/making.md).
import fs from 'node:fs'
import path from 'node:path'
import * as say from './messages.js'
import { startOf } from './made.js'
import { asideOf, lastCost, leastOf } from './money.js'
import { spoolOf } from './kinds/harbour.js'
import { chosen, mayStart } from './workers.js'
import { Refusal, copyTree, flat, hash, isFile, isFolder, json, listed, many, readJson, readText } from './util.js'

export const MOST = 60
export const chunks = list => Array.from({ length: Math.ceil(list.length / MOST) }, (_, i) => list.slice(i * MOST, (i + 1) * MOST))
const has = (value, name) => value === true || (Array.isArray(value) ? value.includes(name) : value === name)

export function plans(ctx) {
  const { k, place, mem, looks } = ctx

  function who(l, role, input) {
    const one = mayStart(place, chosen(role, { settings: l.settings, config: l.config, input, looking: l.looking }), input)
    if (one.kind === 'claude' && !l.settings.found) throw new Refusal('not_found', 'Claude Code isn\'t on this computer, so nobody is there to do the work.', ctx.how)
    if (one.kind === 'harbour') spoolOf(place)
    return one
  }
  /** Names that somebody gave, as they are called here. */
  function named(l, given, { whole = true } = {}) {
    return [given].flat().map(name => { const part = l.part(name) ?? (l.cut && whole && (name === l.name || name === l.first) ? l.part('*') : null) ?? (!l.cut && (name === l.name || name === '*') ? l.free[0] : null); if (!part || (!whole && part.name === '*')) throw new Refusal('not_found', name === '*' ? 'The whole has no build of its own. Name a part.' : `There is no part called ${name}.`, `These are there: ${listed(l.free.map(part => part.name))}.`); return part.name })
  }

  // ---- building

  /** Every line of the part that isn't true, with what was seen there, also where its words have changed since. */
  function found(l, part, rows, tested = new Map()) {
    // What the tests saw is told in plain sentences, never in the words of a test or of a sentence.
    const seenBy = (line, saw) => line.by === 'tests' ? tested.get(`${line.page}\n${line.text ?? line.line}`) ?? 'A program tried it, and it isn\'t so.' : saw
    const out = part.lines.filter(line => line.answer === false && !line.accepted).map(line => ({ page: line.page, number: line.number, text: line.text, saw: seenBy(line, line.saw), by: line.by === 'tests' ? 'a checker' : looks.sawBy(part.name, line), matters: line.matters, firm: line.firm }))
    for (const row of rows) if (row.by === 'the owner') { const line = part.lines.find(line => line.text === row.is && line.page === row.page); if (line && looks.sawBy(part.name, line) === 'a checker') row.by = 'a checker' }
    for (const row of rows) if (row.was && row.is && row.was !== row.is && !out.some(one => one.text === row.is)) { const old = looks.answers(part.name).findLast(one => one.line === row.was && one.page === row.page); if (old?.answer === false && !old.accepted) out.push({ page: row.page, number: row.number, text: row.is, was: row.was, saw: old.by === 'tests' ? seenBy({ by: 'tests', page: row.page, text: row.is }) : old.saw, by: old.by === 'person' ? 'the owner' : old.by === 'tests' ? 'a checker' : old.by }) }
    for (const row of rows) if (row.whole && !out.some(one => one.whole && one.text === row.is)) out.push({ page: row.page, number: row.number, text: row.is, saw: seenBy(l.part('*')?.lines.find(line => line.text === row.is && line.page === row.page) ?? {}, row.saw), by: row.by, whole: true })
    // What matters most comes first, then what is firm.
    return out.sort((a, b) => Boolean(b.matters) - Boolean(a.matters) || Boolean(b.firm) - Boolean(a.firm))
  }
  /** One that was cut off goes on, unless the pages have changed since. */
  function goesOn(l, name, input) {
    const kept = mem.get('trials', `${name}`), job = kept && l.jobs.find(job => job.number === kept.number)
    if (!job || has(input.new, name) || !isFolder(looks.file('builds', String(job.number), 'made'))) return null
    return Object.entries(job.made_from ?? {}).every(([id, print]) => !id.endsWith('.md') || (id.startsWith('packs/') && !l.pages.has(id)) || (l.pages.has(id) && hash(l.pages.get(id).text) === print)) ? job : null
  }
  /** How a part would be built now: { part, anew, why, from, rows, found, given, all }. */
  async function toBuild(l, name, given_ = {}) {
    // Whoever chose to have it made anew, on the list, has that until it is built.
    const anew = mem.get('anew', name)?.after, input = anew != null && !l.jobs.some(job => job.kind === 'build' && job.part === name && job.state === 'done' && job.number > anew) ? { ...given_, new: given_.new === true ? true : [...[given_.new ?? []].flat(), name] } : given_
    const part = l.part(name), way = await looks.way(l, name), old = goesOn(l, name, input)
    const rows = way.rows.filter(row => !row.whole && row.was !== row.is && (row.is === null || !row.wrong || row.was)), noes = (await k.ask('verified', { part: name }).catch(() => []))?.find?.(one => one.part === name)?.noes ?? [], whole_ = l.cut ? (await k.ask('verified', { part: '*' }).catch(() => []))?.find?.(one => one.part === '*')?.noes ?? [] : [], seen = found(l, part, way.rows, new Map([...noes, ...whole_].filter(no => no.line).map(no => [`${no.page}\n${no.line}`, ctx.tests.plain(no)])))
    // What a pack asks for and the pages say is mended like any other, until a run no longer says "no" to it.
    const packs = await ctx.tests.packMends(name)
    seen.push(...packs.map(one => ({ page: one.page, number: null, text: one.text, saw: one.saw, by: 'a checker', pack: true })))
    const change = has(input.new, name) ? false : has(input.change, name) ? way.from !== null && (way.can || (!way.rows.length && seen.length > 0)) : way.way === 'change' || (packs.length > 0 && !way.rows.length && way.from !== null)
    const why = has(input.new, name) || (has(input.change, name) && change) ? 'you chose that' : way.why
    const given = change ? [...way.rows.filter(row => row.is !== null).map(row => ({ page: row.page, line: row.is })), ...seen.filter(one => !one.whole).map(one => ({ page: one.page, line: one.text }))].filter((one, i, all) => all.findIndex(other => other.page === one.page && other.line === one.line) === i) : null
    return { part: name, anew: !change, why, from: change ? way.from : null, rows, found: seen, given, all: part.lines.length, lines: change ? given.length : part.lines.length, goesOn: old && (old.from == null) === !change ? old.number : null, stood: old?.state ?? null, also: way.also ?? [], adopt: way.adopt }
  }
  /** What a builder is told, and what goes into the folder besides. */
  async function buildParts(l, one, { beside = [], advice = null } = {}) {
    const part = l.part(one.part), others = l.free.filter(other => other.name !== one.part).map(other => other.name)
    const notes = one.from != null ? (await k.ask('job', { number: one.from }).catch(() => null))?.notes ?? null : null
    const change = one.anew ? null : { name: l.name, rows: one.rows, found: one.found, how: startOf(notes).start ? `\`${startOf(notes).start}\`` : null }
    return {
      message: ({ dollars, minutes, beside: now_ = beside }) => say.build({ name: l.name, part: one.part, page: part.page ?? l.first, first: l.first, meet: l.meet, cut: l.cut, beside: now_, others, dollars, minutes, change, start: String(notes ?? '').split(/\r?\n/).slice(0, 2).filter(row => row.trim()), goesOn: one.goesOn, stood: one.stood, advice }),
      before: folder => {
        // A pack's lines stand under those of the pages.
        const asked = (one.found ?? []).filter(row => row.pack)
        const add = () => { if (!asked.length) return; const lines = readJson(path.join(folder, 'lines.json'), []), top = Math.max(0, ...lines.map(line => line.number)); fs.writeFileSync(path.join(folder, 'lines.json'), json([...lines, ...asked.filter(row => !lines.some(line => line.page === row.page && line.line === row.text)).map((row, i) => ({ number: top + i + 1, page: row.page, line: row.text, saw: row.saw, seen: null, open: null }))])) }
        if (one.goesOn == null) return add()
        const at = looks.file('builds', String(one.goesOn)); fs.rmSync(path.join(folder, 'made'), { recursive: true, force: true }); copyTree(path.join(at, 'made'), path.join(folder, 'made'))
        const old = readJson(path.join(at, 'lines.json'), []), lines = readJson(path.join(folder, 'lines.json'), [])
        if (Array.isArray(old)) fs.writeFileSync(path.join(folder, 'lines.json'), json(lines.map(line => { const was = old.find(one => one.page === line.page && one.line === line.line); return was ? { ...line, seen: line.seen ?? was.seen ?? null, open: line.open ?? was.open ?? null } : line })))
        add()
      },
    }
  }

  // ---- trying

  const taken = (l, part) => new Set(l.jobs.filter(job => job.kind === 'check' && ['waiting', 'running'].includes(job.state) && job.part === part && (job.eyes ?? 'lines') === 'lines').flatMap(job => job.trying ?? []))
  /** Which lines of a part are asked for. */
  function toCheck(l, name, input = {}) {
    const part = l.part(name), numbers = Array.isArray(input.lines) ? input.lines.map(Number) : null
    if (numbers) { const wrong = numbers.find(n => !part.lines.some(line => line.number === n)); if (wrong !== undefined) throw new Refusal('not_found', `${l.call(name)} has no line ${wrong}.`, 'Look at the lines as they are now.') }
    let list = numbers ? part.lines.filter(line => numbers.includes(line.number)) : input.again || input.everything ? part.lines : input.carried ? part.lines.filter(line => line.carried != null) : input.matters ? part.lines.filter(line => line.matters) : looks.due(part)
    const busy = taken(l, name), out = list.filter(line => !busy.has(`${line.page}\n${line.text}`))
    // What matters most comes first, then what is firm.
    return { asked: list.length, busy: list.length - out.length, lines: [...out].sort((a, b) => Boolean(b.matters) - Boolean(a.matters) || Boolean(b.firm) - Boolean(a.firm) || a.number - b.number) }
  }
  const careOf = l => ['little', 'usual', 'great'].includes(l.config.care) ? l.config.care : 'usual'
  /** Who looks: the lines always, and the others as far as the care asks for it or somebody chose them. */
  function eyesOf(l, input = {}) {
    const given = Array.isArray(input.eyes) ? input.eyes : typeof input.eyes === 'string' ? input.eyes.split(',') : Array.isArray(l.config.eyes) ? l.config.eyes : null, known = ['lines', 'missed', 'wish']
    if (given) { const wrong = given.find(one => !known.includes(one)); if (wrong) throw new Refusal('bad_input', `Nobody looks as "${wrong}".`, 'Choose among lines, missed and wish.'); return known.filter(one => given.includes(one) || (one === 'missed' && input.missed)) }
    return careOf(l) === 'little' ? ['lines', 'wish'] : ['lines', 'missed']
  }
  /** How each part is started, as whoever tries it finds it in `made/`. */
  async function hows(l, builds = []) {
    if (l.cut && typeof l.config.start === 'string') return [{ name: '', start: l.config.start, folder: 'made/' }]
    const out = []
    for (const part of l.free) {
      let notes = null
      const own = builds.find(n => l.jobs.find(job => job.number === n)?.part === part.name) ?? null
      if (own !== null) notes = (await k.ask('job', { number: own })).notes; else notes = readText(path.join(place, l.at(part.name), 'NOTES.md')) ?? (l.inUse(part.name) ? (await k.ask('job', { number: l.inUse(part.name).number })).notes : null)
      const { start, prepare } = startOf(notes)
      if (start) out.push({ name: l.cut ? part.name : '', start: prepare ? `${prepare}, and then ${start}` : start, folder: `made/${l.sub(part.name)}` })
    }
    return out
  }
  async function checkMessage(l, name, eyes, lines, builds = []) {
    const how = await hows(l, builds), called = l.cut && name !== '*' && name != null ? `${name}, a part of ${l.name}` : l.name, part = name == null ? null : l.part(name)
    if (eyes === 'wish') return more => say.wish({ name: l.name, about: opening(l), how, wishes: wishes(l), ...more })
    if (eyes === 'missed') { const known = part.lines.filter(line => line.answer === false || line.accepted || line.answer === null).map(line => ({ text: line.text, saw: line.saw || 'nobody could tell', accepted: line.accepted })); return more => say.missed({ name: called, how, lines, ...more, known: more.known ?? known }) }
    const conflicts = lines.filter(line => line.conflicting).map(line => ({ number: line.number, said: looks.answers(name).filter(one => one.line === line.text && one.page === line.page && one.answer !== undefined).slice(-2).map(one => `${one.answer === true ? 'It is so' : one.answer === false ? 'It isn\'t so' : 'Nobody can tell'}: ${flat(one.saw)}`) }))
    const tickets = lines.filter(line => line.ticket).map(line => ({ number: line.number, says: line.ticket }))
    return ({ lines: rest = lines, programs = [], ...more }) => say.check({ tickets: tickets.filter(one => rest.some(line => line.number === one.number)), name: called, how, lines: rest, parts: l.free.filter(one => one.name !== name).map(one => one.name), conflicts: conflicts.filter(one => rest.some(line => line.number === one.number)), programs, ...more })
  }
  const opening = l => { const page = l.pages.get(l.first); return page?.text.split(/\r?\n\s*\r?\n/).map(one => one.trim()).find(one => one && !/^[#|>`-]|^\*\s/.test(one)) ?? l.name }
  /** Three to five wishes, from the first page. Getting it, coming back to it and getting rid of it are always among them. */
  function wishes(l) {
    const lines = l.pages.get(l.first)?.lines ?? [], plain = text => flat(text).replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`]/g, ''), wanted = lines.slice(1).filter(line => line.text.length > 15 && line.text.length < 200 && !/firm/i.test(line.text)).slice(0, 2)
    return ['Get it to run, and find out what it is for.', ...wanted.map(line => `See for yourself: ${plain(line.text)}`), 'Close it, come back to it as if it were another day, and find what you left there.', 'Get rid of it again.']
  }

  /** Programs in `again/` that weren't left behind on this computer, and that nobody has agreed to yet. */
  async function strangers(l, checks) {
    const out = new Map()
    for (const { part, lines } of checks) for (const line of lines) { const one = looks.programOf(part, line); if (one) { const key = ctx.made.programKey(one.at); if (!await k.agreed(key)) out.set(key, one.name) } }
    return out
  }
  return { who, named, toBuild, buildParts, toCheck, careOf, eyesOf, hows, checkMessage, wishes, opening, strangers, taken, asideOf, lastCost, leastOf, isFile, many }
}
