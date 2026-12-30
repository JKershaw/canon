// How it stands, in full, and two versions side by side: on one screen, as JSON, or as one page of its own.
import fs from 'node:fs'
import path from 'node:path'
import { Wrong } from './args.js'
import { readJson } from './reach.js'
import { agree } from './work.js'
import { KINDS } from './stands.js'
import { capital, flat, many, money, short, stop, when } from './terminal.js'

export const TOTALS = [['works', 'work'], ['fails', 'fail'], ['conflicting', 'have two answers that disagree'], ['unclear', 'nobody could tell'], ['untried', 'weren\'t tried'], ['stale', 'are out of date']]
const revision = ({ revision, dirty }) => revision ? `${revision.slice(0, 12)}${dirty ? ', with not committed changes' : ''}` : 'not in git'

export async function review(ctx) {
  const { t, s } = ctx, value = await s.ask('review')
  if (ctx.options.page) await page(ctx, value, 'review')
  if (t.json) { t.value(value); return 0 }
  if (ctx.options.page) return 0
  const { snapshot, project, sentences, totals, gaps, decisions, working, spend, unknown } = value, lines = new Map(TOTALS.flatMap(([key, word]) => value[key].map(line => [line.ref, { ...line, word }])))
  // One screen: what there is to say is put together in full, and drawn together further until it fits.
  const head = `${project.name}. Revision: ${revision(snapshot)}. Snapshot ${snapshot.id.slice(0, 12)}, taken ${when(snapshot.taken)} by Canon ${snapshot.app}.`
  const counts = `Of ${many(totals.lines, 'line')}, ${TOTALS.map(([key, word]) => `${totals[key]} ${word}`).join(', ')}. ${totals.carried} of the answers ${totals.carried === 1 ? 'was' : 'were'} carried over.`
  const state = ref => STATE[TOTALS.find(([key]) => value[key].some(one => one.ref === ref))?.[0]] ?? ''
  const laid = level => {
    const rows = [], say = (text, hang) => rows.push([text, hang]), gap = text => level < 2 ? `\n${text}` : text, cut = (text, most) => level < 2 ? text : short(text, Math.max(20, most))
    const wide = Math.min(t.width(), 80), some = (list, most, name) => { for (const one of list.slice(0, level < 3 ? list.length : most)) name(one); if (level >= 3 && list.length > most) say(`  and ${list.length - most} more. \`canon review --json\` has all of them.`) }
    say(head); say(level < 2 ? '' : null)
    for (const one of sentences) if (one.kind !== 'help') say(cut(one.text, level < 3 ? 2 * wide - 4 : wide - 4))
    say(gap(counts))
    say(gap(gaps.length ? 'The gaps that matter most:' : 'There are no gaps.'))
    for (const ref of gaps) { const word = state(ref), text = lines.get(ref)?.text; say(`  ${ref}  ${level ? short(text, Math.max(20, wide - ref.length - word.length - 7)) : short(text, 110)} ${word}`, 4) }
    say(gap(decisions.length ? level < 3 ? 'Yours to decide:' : 'Yours to decide, in full with `canon decide`:' : 'Nothing waits for the owner.'))
    for (const one of decisions) {
      const answers = one.options ?? [], recommended = one.recommended ? `Recommended: ${one.recommended}.` : 'Nothing is recommended.'
      if (level >= 2) { const after = ` ${answers.length ? `${answers.map(one => one.letter).join(', ')}. ` : ''}${recommended}`; say(`  ${one.number}. ${short(one.question, Math.max(20, wide - after.length - 8))}${after}`, 5); continue }
      say(`  ${one.number}. ${level ? short(one.question, wide - 8) : flat(one.question)}`, 5)
      if (level) { say(`     ${short([...answers.map(one => `${one.letter}: ${stop(flat(one.text))}`), recommended].join(' '), 2 * (wide - 6))}`, 5); continue }
      if (!answers.length) say('     No answers are given, so it is answered in the owner\'s own words.', 5)
      for (const { letter, text } of answers) say(`     ${letter}: ${stop(flat(text))}`, 8)
      say(`     ${recommended}${one.reason ? ` The sorter's reason: ${stop(flat(one.reason))}` : ''}`, 5)
      say(`     ${one.continues ? `Without an answer: ${stop(flat(one.continues))}` : 'What goes on without an answer isn\'t recorded.'}${one.by_itself ? ` Canon takes what it recommends on ${String(one.by_itself).slice(0, 10)}.` : ''}`, 5)
      say(one.about?.length ? `     It is about: ${one.about.join(', ')}` : '     It names no line.', 5)
    }
    if (level && level < 3 && decisions.length) say('  `canon decide` shows them in full.')
    say(gap(working.length ? 'Under way:' : 'No work is going on.'))
    some(working, 3, one => say(`  Job ${one.number}, ${KINDS[one.kind] ?? one.kind}${one.part ? ` of ${one.part === '*' ? project.name : one.part}` : ''}, since ${when(one.started)}${one.dispatch ? `, dispatch ${one.dispatch}` : ''}`, 4))
    say(gap(`Spent: ${spent(spend)}`))
    say(unknown.length ? 'Not known:' : 'Nothing is named as unknown.')
    some(unknown, 2, one => say(`  ${cut(stop(flat(one)), wide - 4)}`, 4))
    return rows.filter(([text]) => text !== null)
  }
  // Without a terminal, a screen is taken to be 80 wide and 40 high.
  const screen = (process.stdout.isTTY && process.stdout.rows) || 40, high = rows => rows.reduce((sum, [text, hang]) => sum + t.wrap(text, hang, 80).split('\n').length, 0)
  let level = 0; while (level < 3 && high(laid(level)) > screen - 1) level++
  for (const [text, hang] of laid(level)) t.say(text, hang)
  return 0
}
const spent = ({ reported, left, limit }) => `${reported === null ? 'no worker has told a cost' : reported === 0 ? 'nothing, as far as the workers reported it' : `${money(reported)}, as the workers reported it`}. ${limit === 'none' || limit === null ? 'No budget is set.' : `${money(left)} of ${money(limit)} may still be spent.`}`
const STATE = { works: '(works)', fails: '(isn\'t true)', conflicting: '(two answers disagree)', unclear: '(nobody could tell)', untried: '(not tried)', stale: '(out of date)' }

/** What was typed for one side: a FILE with a snapshot is handed on as the object in it. */
export function side(given) {
  if (given === undefined || ['committed', 'now'].includes(given) || /^stock:/.test(given)) return given
  const at = path.resolve(given); if (!fs.statSync(at, { throwIfNoEntry: false })?.isFile()) return given
  let value = readJson(at); if (!value) { const hit = /<script type="application\/json" id="canon-review">([\s\S]*?)<\/script>/.exec(fs.readFileSync(at, 'utf8')); try { value = JSON.parse(hit[1]) } catch {} }
  if (!value?.snapshot?.id) throw new Wrong('bad_input', `${given} doesn't hold a snapshot.`, 'Name a file that `canon review --json` wrote.')
  return value
}
export async function compare(ctx) {
  const { t, s, args } = ctx, [from, to] = args.map(side), value = await s.ask('compare', { ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}) })
  if (ctx.options.page) await page(ctx, value, 'compare', await records(ctx, value, [from, to]))
  if (t.json) { t.value(value); return 0 }
  if (ctx.options.page) return 0
  const { counts } = value
  for (const [name, one] of [['From', value.from], ['To', value.to]]) t.say(`${name}: ${says(one)}`, 4)
  t.say(`\nLines: ${['added', 'removed', 'edited', 'moved', 'unchanged'].map(key => `${counts[key]} ${key}`).join(', ')}.`)
  const words = new Map(value.pages.flatMap(page => page.lines.map(line => [line.ref, line.is ?? line.was]))), text = one => one.text ?? words.get(one.ref) ?? ''
  for (const page of value.pages) { const lines = page.lines.filter(line => line.change !== 'unchanged'); if (!lines.length && page.change === 'unchanged') continue; t.say(`  ${page.page}, ${page.change}`); for (const line of lines) { t.say(`    ${capital(line.change)}${line.ref ? ` ${line.ref}` : ''}: ${line.change === 'edited' ? '' : `"${short(line.is ?? line.was, 200)}"`}`, 6); if (line.change === 'edited') t.say(`      Before: "${short(line.was, 200)}"\n      Now: "${short(line.is, 200)}"`, 8) } }
  const list = (title, none, rows, f) => { t.say(rows.length ? `\n${title}:` : `\n${none}`); for (const one of rows) { t.say(`  ${one.ref}  ${short(text(one), 140)}`, 4); const more = f(one); if (more) t.say(`    ${stop(flat(more))}`) } }
  list('What behaves differently', 'No line has another state than before.', value.behaviour, one => one.says ?? `It was ${one.was}, and is ${one.is}`)
  list('Where something else is known', 'About every line, the same is known on both sides.', value.evidence, one => one.says ?? `${one.added} more, ${one.removed} fewer`)
  list('Where two answers disagree', 'Nowhere do two answers disagree.', value.disagreements, one => one.says)
  t.say(value.unknowns.length ? '\nNot known:' : '\nNothing is named as unknown.'); for (const one of value.unknowns) t.say(`  ${stop(flat(one))}`, 4)
  return 0
}
const BUILT = { true: 'Built from these pages.', partly: 'Partly built from these pages.', false: 'Not built from these pages.' }
const says = one => [{ committed: 'as it was last committed', now: 'as it is now', revision: 'an earlier revision', stock: 'when somebody took stock', snapshot: 'a snapshot from a file' }[one.kind] ?? one.kind, `, revision ${revision(one)}`, one.snapshot ? `, snapshot ${one.snapshot.slice(0, 12)}` : ', no snapshot', '. ', one.built === null ? '' : `${BUILT[one.built]} `, one.label ? stop(flat(one.label)) : ''].join('')

/** What is known about each line on the newer side, as far as one of the snapshots at hand is that of a side. */
async function records(ctx, value, given) {
  const { s } = ctx, all = [...given.filter(one => one?.snapshot), ...await s.ask('review').then(one => [one], () => []), ...given.filter(one => /^stock:\d+$/.test(one)).map(one => readJson(path.join(String(s.place), '.canon', 'stocks', `${one.slice(6)}.json`))).filter(Boolean)]
  const out = {}, taken = {}
  for (const name of ['from', 'to']) { const one = value[name].snapshot && all.find(one => one.snapshot.id === value[name].snapshot); if (one) { taken[name] = one.snapshot.taken; for (const [key] of TOTALS) for (const line of one[key]) (out[name] ??= {})[line.ref] = { state: key, text: line.text, why: line.why, observations: line.observations } } }
  return { records: out, when: taken }
}

// ---- the page of its own

async function page(ctx, value, kind, more = {}) {
  const { t, s, options } = ctx, file = path.resolve(options.page), here = fs.statSync(file, { throwIfNoEntry: false })
  if (here?.isDirectory()) throw new Wrong('bad_input', `${options.page} is a folder.`, `Name a file in it, such as ${path.join(options.page, `${kind}.html`)}.`)
  if (!fs.existsSync(path.dirname(file))) throw new Wrong('not_found', `There is no folder ${path.dirname(options.page)} to write into.`, 'Make it first, or name another place.')
  if (here) {
    // A file can be reached under several names, so it is the file itself that is compared.
    const folder = path.join(String(s.place), 'canon'), real = fs.realpathSync(file), inside = path.relative(fs.existsSync(folder) ? fs.realpathSync(folder) : folder, real), pages = fs.existsSync(folder) ? fs.readdirSync(folder, { recursive: true }).filter(name => name.endsWith('.md')) : []
    const same = pages.some(name => { const one = fs.statSync(path.join(folder, name), { throwIfNoEntry: false }); return one && one.ino === here.ino && one.dev === here.dev })
    if (same || (!inside.startsWith('..') && !path.isAbsolute(inside) && /\.(md|json)$/i.test(real))) throw new Wrong('bad_input', `${options.page} is part of the description, so nothing is written over it.`, 'Name another file.')
    if (!fs.readFileSync(file, 'utf8').slice(0, 600).includes('<meta name="generator" content="Canon')) await agree(ctx, { needs: ['replace'], files: [options.page] })
  }
  const goal = here ? fs.realpathSync(file) : file, draft = `${goal}.${process.pid}.tmp`, template = fs.readFileSync(new URL('./page.html', import.meta.url), 'utf8'), json = one => JSON.stringify(one).replace(/</g, '\\u003c')
  const about = { kind, file: kind === 'review' ? value.project.name : ctx.project?.name ?? '', app: (await import('./reach.js')).version(), taken: new Date().toISOString(), ...more }
  const fill = { TITLE: escape(`${about.file}: ${kind === 'review' ? 'how it stands' : 'two versions'}`), ID: `canon-${kind}`, OBJECT: json(value), ABOUT: json(about) }
  try { fs.writeFileSync(draft, template.replace(/%%([A-Z]+)%%/g, (_, name) => fill[name])); fs.renameSync(draft, goal) } catch (error) { fs.rmSync(draft, { force: true }); throw new Wrong('failed', `${options.page} couldn't be written: ${error.message}`, 'Name another place.') }
  if (!t.json) t.say(`It is written to ${goal}. Open it in a browser. It holds everything, and doesn't change by itself.`)
}
const escape = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
