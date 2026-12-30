// What was built: opening it, earlier builds, versions of pages, and one's own answers.
import fs from 'node:fs'
import path from 'node:path'
import { Wrong, misread, whole } from './args.js'
import { STATE, called, partsOf, row, theLine, thePart } from './stands.js'
import { doing } from './work.js'
import { ownerOnly } from './wants.js'
import { flat, listed, many, stop, typed, when } from './terminal.js'

export async function open(ctx) {
  const { t, s, args } = ctx, part = args[0] === undefined ? null : (await thePart(ctx, args[0])).name
  await s.app(); if (s.said) t.tell(s.said)
  const out = await doing(ctx, 'open', part === null ? {} : { part }).catch(async error => { throw await theirs(ctx, part, error) })
  if (t.json) { t.value(out); return 0 }
  const name = part === null ? 'It' : called(ctx, part)
  if (out.address) t.say(`${name} is open here:\n\n  ${out.address}\n`)
  else t.say(`${name} was started. It has no address of its own.`)
  if (out.printed) t.say(String(out.printed).trimEnd())
  t.say(`To end it: ${ctx.type('close', ...(args[0] === undefined ? [] : [typed(args[0])]))}`); return 0
}
/** Work starts only what lies in the folder for what was built, and calls anything else unbuilt. */
async function theirs(ctx, name, error) {
  if (error.code !== 'not_found') return error
  const parts = await partsOf(ctx), part = name === null ? parts.length === 1 && parts[0] : parts.find(one => one.name === name), own = part?.own
  if (!own?.at || !/isn't built yet\.$/.test(error.message)) return error
  const page = own.files.includes('index.html') ? path.join(String(ctx.s.place), own.at, 'index.html') : null
  return new Wrong('failed', `${called(ctx, part.name)} is software of your own, in ${own.at === '.' ? 'the folder of the project' : `${own.at}/`}. It is there, but Canon can only start what lies in made/.`, page ? `Open this page in a browser: ${page}` : 'Start it as you always do.')
}
export async function close(ctx) {
  const { t, s, args } = ctx, part = args[0] === undefined ? null : (await thePart(ctx, args[0])).name
  if (!await s.find()) throw new Wrong('not_found', 'The app isn\'t running for this project, so nothing of it is open.', `\`${ctx.type('open')}\` starts what was made.`)
  const out = await s.do('close', part === null ? {} : { part }); if (t.json) t.value(out ?? {}); else t.say(`${part === null ? 'It' : called(ctx, part)} was ended.`); return 0
}

export async function use(ctx) {
  const { t, s, args, options } = ctx, round = options.round !== undefined
  if (options.before && !round) throw misread('--before goes with --round. Without a number, a part gets the build before the one in use anyway.', 'use')
  if (round && args.length) throw misread('--round takes all builds of a round, so no part goes with it.', 'use')
  if (!round && !args.length) throw misread('Say which part, or a round with --round NUMBER.', 'use')
  const input = round ? { round: options.round, ...(options.before ? { before: true } : {}) } : { part: (await thePart(ctx, args[0])).name, ...(args[1] !== undefined ? { number: whole(args[1], 'NUMBER', 'use') } : {}) }
  const out = await doing(ctx, 'use', { ...input, ...(options.pages ? { pages: true } : {}) })
  if (t.json) { t.value(out); return 0 }
  const used = out.used ?? []
  if (used.length) for (const one of used) t.say(`${called(ctx, one.part)}: build ${one.number} is in use now.`); else t.say('Nothing else was put in use.')
  for (const one of out.out ?? []) t.say(`${called(ctx, one.part ?? one)}: ${one.number != null ? `build ${one.number}` : 'what was there'} was taken out, because there was nothing before it.`)
  if (options.pages) t.say(out.pages?.length ? `These pages are as they were when it was made: ${listed(out.pages)}.` : 'The pages were as they were then already.')
  for (const one of [out.why ?? []].flat()) t.say(stop(one)); return 0
}

export async function back(ctx) {
  const { t, s, args, project } = ctx, [name, ...rest] = args, id = name.replace(/^canon\//, ''), page = project.pages.find(one => one.id === id || one.id === `${id}.md` || one.title.toLowerCase() === name.toLowerCase())?.id ?? (id.endsWith('.md') ? id : `${id}.md`), list = await s.ask('versions', { page })
  if (!list.length) throw new Wrong('not_found', `No version of ${page} was saved, and there is no page of that name.`, `\`${ctx.type('pages')}\` shows the names of all pages.`)
  if (!rest.length) {
    if (t.json) { t.value(list); return 0 }
    const BY = { app: 'saved by the app', git: 'from git', elsewhere: 'changed outside the app' }
    for (const one of list) t.say(`  ${when(one.when)}  ${BY[one.by] ?? one.by}, ${many(one.text.split('\n').length, 'row')}`)
    t.say(`\nTo put one back: ${ctx.type('back', typed(page), 'DAY')}, or with its time as well.`); return 0
  }
  const wanted = rest.join(' ').trim(), iso = /^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:?\d\d)$/.test(wanted), local = wanted.replace('T', ' ')
  if (!iso && !/^\d{4}-\d\d-\d\d( \d\d:\d\d(:\d\d)?)?$/.test(local)) throw misread(`WHEN is a day such as 2026-03-24, or a day and a time such as "2026-03-24 15:30", and not "${wanted}".`, 'back')
  const one = iso ? list.find(one => Date.parse(one.when) === Date.parse(wanted)) : list.find(one => when(one.when).startsWith(local))
  if (!one) throw new Wrong('not_found', `There is no version of ${page} from ${wanted}. Nothing was changed.`, `These are there: ${listed(list.slice(0, 8).map(one => when(one.when)))}${list.length > 8 ? ' and earlier ones' : ''}.`)
  const out = await s.do('back', { page, when: one.when })
  if (t.json) t.value(out); else t.say(out.changed === false ? `${page} reads like that already, so nothing was changed.` : `${page} is as it was at ${when(one.when)}. The version before is kept as well: ${ctx.type('back', typed(page))}`)
  return 0
}

export async function answer(ctx) {
  const { t, s, args, options } = ctx, [name, number, given, saw, ...rest] = args, is = given.toLowerCase()
  if (!['yes', 'no', 'mend'].includes(is)) throw misread(`The answer is yes, no or mend, and not "${given}".`, 'answer')
  if (rest.length && is !== 'mend') throw misread(`That is more than \`canon answer\` takes: ${rest.map(one => `"${one}"`).join(' ')}. Words that belong together go into quotes.`, 'answer')
  const owner = is === 'mend' ? ownerOnly(ctx) : options.owner ?? null, { part, line } = await theLine(ctx, name, number), input = { part: part.name, line: line.number, text: line.text }
  if (is === 'mend') input.mend = true; else input.is = is === 'yes'
  if (saw) input.saw = saw
  if (owner) input.said = owner; else if (!t.person) input.by = 'ai'
  if (is === 'mend' && part.name === '*') {
    const others = (await partsOf(ctx)).filter(one => one.name !== '*')
    if (rest.length) { input.in = []; for (const one of rest) input.in.push((await thePart(ctx, one)).name) } else if (!line.in?.length && others.length) throw new Wrong('bad_input', 'This is a line of the whole, so it has to be said which parts are to be mended for it. Nothing was changed.', `Name them after what was seen: ${ctx.type('answer', typed(name), number, 'mend', '"WHAT WAS SEEN"', ...others.slice(0, 2).map(one => typed(one.name)))}. The parts are ${listed(others.map(one => one.name))}.`)
  } else if (rest.length) throw misread('Which parts are to be mended is only said for a line of the whole.', 'answer')
  const out = await s.do('answer', input)
  if (t.json) { t.value(out); return 0 }
  t.say(`${{ yes: 'It is written down as true', no: 'It is written down as not true', mend: 'It is written down as not true, and that the software is wrong' }[is]}, ${input.by === 'ai' ? 'as given by an AI. It counts like a checker\'s answer' : 'as the owner\'s own answer'}:`); t.say(row(ctx, part.name, line.number, line.text), 4)
  if (is === 'mend') t.say(`It is mended with the next piece of work: ${ctx.type('round')}`)
  else await stands(ctx, part.name, out, is === 'yes')
  return 0
}
/** An answer is kept, and doesn't always decide how the line stands. Then that is said (canon/app/keeper/lines.md). */
async function stands(ctx, part, at, yes) {
  const { t, s, options } = ctx, { parts } = await s.ask('status'), line = parts.find(one => one.name === part)?.lines.find(one => one.number === at.number && one.page === at.page && one.text === at.text)
  if (!line || (!line.accepted && !line.conflicting && !line.stale && line.answer === yes)) return
  const wanted = yes ? 'true' : 'not true'
  const why = line.accepted ? 'the owner has accepted it, and that holds' : line.conflicting ? 'another answer says something else, and was given without knowing of this one, so two answers disagree' : `the answer that counts is still that of ${line.by === 'person' || line.answer === yes ? 'the owner' : 'somebody else'}: ${STATE(line)}`
  t.say(`The line doesn't stand as ${wanted} all the same: ${why}.`)
  if (!t.person && !options.owner) t.say(`Only the owner's answer settles it. Ask them, and pass on what they said: ${ctx.again('--owner', '"THEIR WORDS"')}`)
}
export async function accept(ctx) {
  const { t, s, args, options } = ctx, owner = ownerOnly(ctx), [name, number, why] = args, { part, line } = await theLine(ctx, name, number), out = await s.do('answer', { part: part.name, line: line.number, text: line.text, accept: why, ...(owner ? { said: owner } : {}) })
  if (t.json) { t.value(out); return 0 }
  t.say(`This line is accepted as it is. Until now it was: ${STATE(line)}.`); t.say(row(ctx, part.name, line.number, line.text), 4); t.say(`  Because: ${stop(flat(why))}${options.owner ? ` The owner said: ${stop(flat(options.owner))}` : ''}`); return 0
}
export async function same(ctx) {
  const { t, s, args, options } = ctx, [name, number] = args, { part, line } = await theLine(ctx, name, number), out = await s.do('same', { part: part.name, line: line.number, text: line.text, ...(options.fits ? { fits: true } : {}) })
  if (t.json) { t.value(out); return 0 }
  t.say(options.fits ? 'This line says now what the software does already:' : 'This line means the same as before:'); t.say(row(ctx, part.name, line.number, line.text), 4)
  if (out.was) t.say(`    Before: "${flat(out.was)}"`)
  if (options.fits) t.say(out.besides ? 'The page has other changes as well, so its part has to be built all the same.' : `Nothing has to be built for it. It only has to be tried: ${ctx.type('check', typed(called(ctx, part.name)))}`)
  return 0
}

export async function adopt(ctx) {
  const { t, s, args } = ctx
  let { parts: could } = await s.do('adopt'), rows = null, names = []
  const all = await partsOf(ctx), cut = all.length > 1 && all.some(one => one.name === '*'), choose = !cut && all.find(one => one.own?.choose)?.own.choose
  if (choose) {
    // The Keeper suggests parts from the folders in made/. Folders elsewhere that are called like the pages under the first
    // one are parts in the same way. Otherwise it is one of them that is meant.
    const under = ctx.project.pages.filter(page => page.parent === ctx.project.first), same = text => text.toLowerCase().replace(/\.md$/, '').replace(/[^\p{L}\p{N}]+/gu, '')
    const found = choose.map(folder => ({ name: folder, folder, page: under.find(page => [page.id.split('/').at(-1), page.title ?? ''].some(one => same(one) === same(folder)))?.id })).filter(one => one.page)
    if (could.length < 2 && found.length > 1) could = rows = found
    else {
      const folders = listed(choose.map(one => `${one}/`)), meant = `There is software in more than one folder: ${folders}.`
      const by = `Write its name as \`own\` into canon/canon.json, and then ${ctx.type('adopt')} again.`
      if (!t.person) throw new Wrong('bad_input', `${meant} It isn't known which is meant, so nothing was changed.`, by, { folders: choose })
      const answer = (await t.ask(`${meant} Which of them is meant? Type its name:`))?.replace(/(.)\/+$/, '$1')
      if (!answer) throw new Wrong('bad_input', 'Nothing was changed.', by)
      await s.do('adopt', { own: answer }); ctx.parts = null
      ;({ parts: could } = await s.do('adopt'))
    }
  }
  if (args.length) { for (const name of args) { const one = could.find(one => one.name === name) ?? could.find(one => one.name.toLowerCase() === name.toLowerCase()); if (!one) throw new Wrong('not_found', `There is no part called ${name}.`, `These could be there: ${listed(could.map(one => typed(one.name)))}.`); names.push(one.name) } }
  else if (cut || could.length < 2) names = cut ? [] : could.map(one => one.name)
  else {
    // Which parts there are isn't written down yet. That is a decision, so somebody has to agree to it.
    const table = could.map(one => `  ${typed(one.name)}: the page ${one.page}, and the folder ${one.folder || '.'}`).join('\n')
    if (!t.person) throw new Wrong('bad_input', `It isn't known yet which parts there are, so nothing was changed. From the pages and the folders, they could be:\n${table}`, `If that is right, name them: ${ctx.type('adopt', ...could.map(one => typed(one.name)))}`, { parts: could })
    t.tell(`It isn't known yet which parts there are. From the pages and the folders, they could be:\n${table}`)
    if (!await t.yes('Is that right?')) throw new Wrong('bad_input', 'Nothing was changed.', `Name only those that are right, such as: ${ctx.type('adopt', typed(could[0].name))}`)
    names = could.map(one => one.name)
  }
  // What the Keeper didn't suggest itself it can't find by name, so it gets the whole row.
  const out = await s.do('adopt', { parts: cut && !args.length ? [] : rows ? names.map(name => rows.find(one => one.name === name)) : names }).catch(error => {
    // While there is one line, the Keeper looks for software only in the folder for what was built.
    if (error.code !== 'not_found' || all.reduce((sum, one) => sum + one.lines.length, 0) > 1) throw error
    throw new Wrong('not_found', 'The description has only one line so far. With so little, only what lies in made/ can be taken as built from it, and nothing lies there.', `Write a second thing that is to be true, as a line of its own in canon/${ctx.project.first}. Then ${ctx.type('adopt')} finds software wherever it lies.`)
  })
  if (t.json) { t.value(out); return 0 }
  ctx.parts = null; const parts = await partsOf(ctx)
  for (const name of out.parts) { const one = parts.find(one => one.name === name) ?? parts[0], n = one.true + one.not_true + one.cannot_tell + one.accepted; t.say(`${called(ctx, one.name)} counts as built from the pages as they are now.${n ? ` ${many(n, 'earlier answer')} still ${n === 1 ? 'counts' : 'count'}.` : ' No answer is known for it, so all its lines have to be tried.'}`) }
  if (out.empty?.length) t.say(`There is nothing in the folder of ${listed(out.empty)}, so ${out.empty.length === 1 ? 'it isn\'t' : 'they aren\'t'} built yet.`)
  t.say(`To have it tried: ${ctx.type('check')}`); return 0
}
