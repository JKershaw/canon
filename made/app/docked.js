// A part that exists twice: `canon dock` asks both, `canon docked` says what is known about them
// (canon/app/command.md, "Having it made", canon/app/keeper/docked.md).
import { Wrong, misread } from './args.js'
import { ownerOnly } from './wants.js'
import { doing } from './work.js'
import { capital, flat, listed, many, money, short, stop, typed, when } from './terminal.js'

/** The kinds of a difference, in the order in which they are shown, with what each says. */
const KINDS = [
  ['today', 'Today\'s is at fault', 'today\'s is at fault'],
  ['new', 'The new one is at fault', 'the new one is at fault'],
  ['open', 'Nobody has settled it', 'nobody has settled it'],
  ['purpose', 'They differ on purpose', 'they differ on purpose'],
  ['either', 'It doesn\'t matter', 'it doesn\'t matter'],
]

/** Every part that exists twice, as `docked` says. */
async function list(ctx) { return ctx.s.ask('docked') }
/**
 * The docked part that was named, or the first. Refuses with the names that there are. `many` is how many parts are docked.
 */
export async function dockedPart(ctx, name) {
  const all = await list(ctx)
  if (!all.length) throw new Wrong('not_found', 'No part of this project exists twice, so there is nothing to ask or to show.', 'A part is docked by describing the software that is in use, and building it from the words: `canon guide process/docking`.')
  if (name === undefined) return { part: all[0], many: all.length, all }
  const part = all.find(one => one.part === name) ?? all.find(one => one.part.toLowerCase() === name.toLowerCase())
  if (!part) throw new Wrong('not_found', `There is no docked part called ${name}.`, `These are docked: ${listed(all.map(one => typed(one.part)))}.`)
  return { part, many: all.length, all }
}

/** What a thing that was asked is, in words, with its name beside it. */
const thing = (seen, id) => { const one = seen?.asked?.find(one => one.id === id); return one ? `${stop(flat(one.text))} [${id}]` : `[${id}]` }
const label = (names, which) => which === 'today' ? `Today's${names?.today ? ` (${names.today})` : ''}` : `The new one${names?.new ? ` (${names.new})` : ''}`

// ---- ask both

export async function dock(ctx) {
  const { t, s, args } = ctx
  const { part, many: parts, all } = await dockedPart(ctx, args[0])
  await s.app(); if (s.said) t.tell(s.said)
  if (args[0] === undefined && parts > 1) t.tell(`${many(parts, 'part is', 'parts are')} docked. Without a name it asks the first, ${part.part}. The others: ${listed(all.slice(1).map(one => typed(one.part)))}.`)
  t.tell(`Asking both of ${part.name ?? part.part}, the software in use and the one made from its description. It costs nothing.`)
  // Work gives `[]` for what changed also the first time, so whether anything was asked before is looked at beforehand.
  const first = !Array.isArray((await s.ask('docked', { part: part.part }).catch(() => null))?.seen?.asked)
  const out = await doing(ctx, 'dock', { part: part.part }, { go: 'Ask both?' })
  const unexplained = out.unexplained ?? [], changed = first ? null : out.changed ?? []
  if (t.json) { t.value({ part: part.part, ...out, changed }); return unexplained.length ? 1 : 0 }
  const known = await ctx.s.ask('docked', { part: part.part }).catch(() => null), seen = known?.seen ?? null
  const about = seen?.about
  if (about?.today || about?.new) t.say(`Today's is ${[about.today?.name, about.today?.version].filter(Boolean).join(' ')}, and the new one is ${[about.new?.name, about.new?.version].filter(Boolean).join(' ')}.`)
  const different = out.asked - out.same
  t.say(`${many(out.asked, 'thing was', 'things were')} asked of both. ${out.asked === 0 ? '' : out.same === out.asked ? 'The answers were all the same.' : `The answers were the same for ${out.same}${different ? ` and different for ${different}` : ''}.`}`.trim())
  if (changed === null) t.say('This is the first time that both were asked, so there is nothing to compare with yet.')
  else if (!changed.length) t.say('Nothing has changed since the last time.')
  else { t.say(`Since the last time, ${many(changed.length, 'thing has', 'things have')} changed:`); for (const id of changed) t.say(`  ${thing(seen, id)}`, 4) }
  if (unexplained.length) { t.say(`\nNobody has explained ${many(unexplained.length, 'thing')} that came out different:`); for (const id of unexplained) t.say(`  ${thing(seen, id)}`, 4); t.say(`\nWhat each answered: ${ctx.type('docked', typed(part.part), '--proof')}`) }
  else t.say(`\nEverything that came out different is explained. How they differ: ${ctx.type('docked', typed(part.part))}`)
  return unexplained.length ? 1 : 0
}

// ---- what is known

export async function docked(ctx) {
  const { t, s, args, options } = ctx
  const { part, many: parts, all } = await dockedPart(ctx, args[0])
  if (args[0] === undefined && parts > 1 && !t.json && options.answer === undefined) return overall(ctx, all)
  if (args[0] === undefined && parts > 1 && options.answer !== undefined) throw misread(`${many(parts, 'part is', 'parts are')} docked, so say which one is meant: ${listed(all.map(one => typed(one.part)))}.`, 'docked')
  const known = await s.ask('docked', { part: part.part })
  if (options.answer !== undefined) return answered(ctx, known)
  if (t.json) { t.value(known); return 0 }
  text(ctx, known, options)
  return 0
}

/** More than one part is docked, and none was named. */
function overall(ctx, all) {
  const { t } = ctx
  t.say(`${many(all.length, 'part is', 'parts are')} docked:`)
  for (const one of all) {
    t.say(`\n${one.name ?? one.part}, ${one.page ?? ''}`.replace(/, $/, ''))
    if (one.sentence) t.say(`  ${one.sentence}`, 2)
    t.say(`  ${many(one.differences ?? 0, 'difference')}, ${many(one.waiting ?? 0, 'question')} waiting for the owner, ${one.unexplained ? `${many(one.unexplained, 'thing')} that nobody has explained` : 'nothing that nobody has explained'}${one.when ? `. Both were asked ${when(one.when)}` : '. Nobody has asked both yet'}.`, 2)
    t.say(`  ${ctx.type('docked', typed(one.part))}`)
  }
  return 0
}

function text(ctx, known, options) {
  const { t } = ctx, { docked: it, seen, decided, counts, waiting = [], unexplained = [], gone = [], stale, wrong = [], going } = known
  const names = it?.names ?? null, answers = latest(decided)
  t.head(`${known.name ?? known.part}${known.page ? `, ${known.page}` : ''}`)
  for (const one of wrong) t.say(`Something isn't right: ${stop(flat(one))}`, 2)
  if (!it) { t.say(`What is known about the two can't be shown. ${seen ? `Both were asked ${when(seen.when)}, and ${many(seen.asked?.length ?? 0, 'thing was', 'things were')} asked.` : `Nobody has asked both yet: ${ctx.type('dock', typed(known.part))}`}`); if (options.proof) proof(ctx, known); return }
  const { about = {} } = it
  if (about.short) t.say(stop(flat(about.short)))
  if (about.two) t.say(stop(flat(about.two)))
  if (names) t.say(`\n${label(names, 'today')} is the software that is in use. ${label(names, 'new')} was made from the description and isn't in use.`)
  if (about.state) t.say(`Where it stands: ${stop(flat(about.state))}`, 2)
  if (going) t.say(`\nBoth are being asked right now: ${going.done}${going.of ? ` of ${going.of}` : ''} done.`)
  if (stale) t.say('\nThe description has changed since both were asked, so what was seen may not be so any more.')
  const total = KINDS.reduce((sum, [kind]) => sum + (counts?.[kind] ?? 0), 0)
  t.say(`\n${many(total, 'difference')}${total ? ':' : '.'}`)
  for (const [kind, , says] of KINDS) if (counts?.[kind]) t.say(`  ${counts[kind]}: ${says}`)
  t.say(waiting.length ? `${many(waiting.length, 'question waits', 'questions wait')} for the owner. The work goes on without an answer.` : 'No question waits for the owner.')
  if (unexplained.length) { t.say('\nNobody has explained these yet. Either something has changed, or something was overlooked:'); for (const id of unexplained) one(ctx, seen, id) }
  for (const [kind, title] of KINDS) {
    const rows = (it.differences ?? []).filter(one => one.kind === kind)
    if (!rows.length) continue
    t.head(`${title} (${rows.length})`)
    for (const row of rows) difference(ctx, it, seen, row, answers, gone)
  }
  if (it.questions?.length) {
    t.head('For the owner')
    t.say('An answer is kept in the project, and whoever leads the next round goes by it. Nothing starts from it.')
    for (const q of [...it.questions.filter(q => waiting.includes(q.id)), ...it.questions.filter(q => !waiting.includes(q.id))]) question(ctx, q, answers)
    t.say(`\nTo answer: ${ctx.type('docked', typed(known.part), '--answer', 'QUESTION', 'CHOICE')}, or with your own words: --words "…"`)
  }
  if (it.later?.length) { t.head('Thought of for later'); for (const idea of it.later) t.say(`- ${stop(flat(idea))}`, 2) }
  if (about.made_of?.length) { t.head('What it is made of'); for (const p of about.made_of) t.say(`- ${p.name}: ${stop(flat(p.text))}`, 2) }
  if (about.special?.length) { t.head('Its special cases'); for (const p of about.special) t.say(`- ${p.title}: ${stop(flat(p.text))}`, 2) }
  if (about.not_here) t.say(`\nNot part of it: ${stop(flat(about.not_here))}`, 2)
  if (options.proof) proof(ctx, known)
  if (options.history) history(ctx, it)
  if (!options.proof || !options.history) t.say(`\n${[!options.proof && `everything that was asked: ${ctx.type('docked', typed(known.part), '--proof')}`, !options.history && `the generations: ${ctx.type('docked', typed(known.part), '--history')}`].filter(Boolean).join('\n')}`)
}

/** The last answer for each question or difference. An answer that was taken back counts as none. */
function latest(decided) {
  const map = new Map()
  for (const one of decided ?? []) map.set(one.question, one)
  return new Map([...map].filter(([, one]) => one.answer != null || one.words != null))
}
function said(q, answer) {
  if (!answer) return null
  const choice = q?.options?.find(one => one.id === answer.answer)
  const by = answer.by === 'ai' ? 'passed on by an AI' : 'the owner'
  return `${choice ? `${choice.text} [${choice.id}]` : ''}${answer.words ? `${choice ? ', and in their own words: ' : ''}"${flat(answer.words)}"` : ''} (${by}, ${when(answer.when)})`
}

/** A thing that was asked: what was done and what each did. */
function one(ctx, seen, id) {
  const { t } = ctx, row = seen?.asked?.find(one => one.id === id)
  if (!row) { t.say(`- [${id}]`); return }
  t.say(`- ${stop(flat(row.text))} [${id}]`, 2)
  t.say(`  Today's: ${stop(flat(row.today?.did ?? 'nothing'))}`, 4); t.say(`  The new one: ${stop(flat(row.new?.did ?? 'nothing'))}`, 4)
}

function difference(ctx, it, seen, row, answers, gone) {
  const { t } = ctx, names = it.names
  t.say(`\n- ${row.title} [${row.id}]${row.matters ? ' (matters most)' : ''}${gone.includes(row.id) ? ' (not seen any more)' : ''}`, 2)
  t.say(`  ${label(names, 'today')}: ${stop(flat(row.today))}`, 4)
  t.say(`  ${label(names, 'new')}: ${stop(flat(row.new))}`, 4)
  if (row.why) t.say(`  Why: ${stop(flat(row.why))}`, 4)
  if (row.asked?.length) { t.say('  How we know:', 4); for (const id of row.asked) t.say(`    ${thing(seen, id)}`, 6) }
  if (row.seen) t.say(`  How we know: ${stop(flat(row.seen))}`, 4)
  const q = it.questions?.find(q => q.id === row.question)
  if (row.question) t.say(`  A question is about it: ${q ? `${stop(flat(q.question))} ` : ''}[${row.question}]`, 4)
  const mine = answers.get(row.id) ?? (row.question ? answers.get(row.question) : null)
  if (mine) t.say(`  The owner answered: ${said(row.question ? q : null, mine)}`, 4)
}

function question(ctx, q, answers) {
  const { t } = ctx, mine = answers.get(q.id)
  t.say(`\n- ${stop(flat(q.question))} [${q.id}]`, 2)
  if (q.background) t.say(`  ${stop(flat(q.background))}`, 4)
  for (const o of q.options ?? []) t.say(`  ${o.id === q.recommended ? '* ' : '  '}[${o.id}] ${stop(flat(o.text))}${o.means ? ` Then: ${stop(flat(o.means))}` : ''}`, 6)
  if (q.recommended) t.say(`  Recommended: [${q.recommended}]${q.because ? `. ${stop(flat(q.because))}` : ''}`, 4)
  t.say(mine ? `  Answered: ${said(q, mine)}` : '  Not answered yet.', 4)
}

function proof(ctx, known) {
  const { t } = ctx, { seen, stale } = known
  t.head('How anybody knows')
  t.say('The project\'s own command starts both, asks both the same with invented data, and ends them. It touches nothing that people use, and costs nothing.')
  if (!seen) { t.say(`\nNobody has asked both yet: ${ctx.type('dock', typed(known.part))}`); return }
  const asked = seen.asked ?? [], same = asked.filter(one => one.same).length, last = seen.runs?.[0], before = seen.runs?.[1]
  t.say(`\nBoth were asked ${when(seen.when)}${seen.about ? `: today's ${[seen.about.today?.name, seen.about.today?.version].filter(Boolean).join(' ')}, the new one ${[seen.about.new?.name, seen.about.new?.version].filter(Boolean).join(' ')}` : ''}. ${many(asked.length, 'thing was', 'things were')} asked, ${same} came out the same and ${asked.length - same} didn't.`)
  const free = (known.unexplained ?? []).length
  t.say(free ? `${many(free, 'thing')} that came out different ${free === 1 ? 'is' : 'are'} not explained by any known difference.` : 'Everything that came out different belongs to a known difference.')
  if (!before) t.say('That was the only time so far.')
  else t.say(last?.changed?.length ? `Since ${when(before.when)} ${many(last.changed.length, 'thing has', 'things have')} changed: ${listed(last.changed.map(id => thing(seen, id)))}` : `It came out the same as ${when(before.when)}.`)
  if (stale) t.say('The description has changed since, so it may not come out the same now.')
  const groups = new Map(); for (const row of asked) groups.set(row.group ?? 'Other', [...groups.get(row.group ?? 'Other') ?? [], row])
  for (const [group, rows] of groups) {
    t.head(`${group} (${rows.length}, ${rows.filter(one => !one.same).length} different)`)
    for (const row of rows) {
      t.say(`${row.same ? 'Same     ' : 'Different'}  ${stop(flat(row.text))} [${row.id}]`, 12)
      t.say(`  Today's: ${stop(flat(row.today?.did ?? 'nothing'))}`, 14); t.say(`  The new one: ${stop(flat(row.new?.did ?? 'nothing'))}`, 14)
      for (const side of ['today', 'new']) for (const line of row[side]?.detail ?? []) t.say(`    ${side === 'today' ? 'today' : 'new'}: ${line}`, 6)
    }
  }
}

function history(ctx, it) {
  const { t } = ctx, rounds = [...it.rounds ?? []].sort((a, b) => b.number - a.number), dollars = rounds.map(one => one.dollars)
  t.head('The generations')
  if (!rounds.length) { t.say('None is written down yet.'); return }
  const known = dollars.filter(one => typeof one === 'number')
  t.say(`${many(rounds.length, 'generation')}, the newest first. Building and comparing cost ${known.length ? `${money(known.reduce((a, b) => a + b, 0))}${known.length < rounds.length ? ' as far as it is known' : ''}` : 'not known'} together.`)
  for (const r of rounds) {
    t.say(`\nGeneration ${r.number}, ${r.when ? when(r.when) : 'no day'}`)
    for (const [name, key] of [['The description', 'words'], ['What was built', 'built'], ['What we found', 'found'], ['What we put right in the description', 'changed']]) t.say(`  ${name}: ${r[key] ? stop(flat(r[key])) : 'nothing written down'}`, 4)
    t.say(`  What it cost: ${typeof r.dollars === 'number' ? money(r.dollars) : 'not known'}`, 4)
  }
}

// ---- an answer of the owner's

async function answered(ctx, known) {
  const { t, s, options } = ctx, [question, choice] = options.answer, it = known.docked
  const q = it?.questions?.find(one => one.id === question), row = it?.differences?.find(one => one.id === question)
  if (!q && !row) throw new Wrong('not_found', `There is no question or difference called ${question}. Nothing was changed.`, `${it?.questions?.length ? `Questions: ${listed(it.questions.map(one => one.id))}. ` : ''}${it?.differences?.length ? `Differences: ${listed(it.differences.map(one => one.id))}.` : ''}`.trim() || null)
  let option = null
  if (choice !== undefined) {
    option = q?.options?.find(one => one.id === choice) ?? q?.options?.find(one => one.id.toLowerCase() === choice.toLowerCase())
    if (!option) throw new Wrong('not_found', q ? `${choice} isn't a choice of the question ${question}. Nothing was changed.` : `${question} is a difference, and has no choices. Nothing was changed.`, q ? `The choices are: ${listed(q.options.map(one => one.id))}. Or use your own words: --words "…"` : 'Say what you think with --words "…".')
  }
  // Only the owner says this. Without a terminal, their own words stand in the record.
  const owner = ownerOnly(ctx), words = options.words !== undefined ? (owner && !t.person && flat(owner) !== flat(options.words) ? `${options.words}\nThe owner said: ${owner}` : options.words) : owner && !t.person ? owner : null
  const out = await s.do('settle', { part: known.part, question, answer: option?.id ?? null, words, ...(t.person ? {} : { by: 'ai' }) })
  if (t.json) { t.value({ part: known.part, question, answer: option?.id ?? null, words, ...(t.person ? {} : { by: 'ai' }), ...(out && typeof out === 'object' ? out : {}) }); return 0 }
  t.say(`Kept: ${q ? `${stop(flat(q.question))} [${q.id}]` : `${row.title} [${row.id}]`}`, 2)
  if (option) t.say(`  The answer is ${stop(flat(option.text))} [${option.id}]`, 4)
  if (words) t.say(`  In their own words: "${flat(words)}"`, 4)
  if (!t.person) t.say('  It was passed on by an AI, with what the owner said.')
  t.say('Nothing was started by it. Whoever leads the next round goes by it.')
  return 0
}
