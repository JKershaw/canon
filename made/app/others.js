// Projects, packs, git, Harbour, this person's own choices, taking the app away, and the guide.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { COMMANDS, Wrong, misread, whole } from './args.js'
import { again, find, homeOf, isAddress, isFolder, readJson, relayAt, running, shelf } from './reach.js'
import { RUNNING, called, jobName, kindSays, linked, thePart } from './stands.js'
import { doing } from './work.js'
import { side } from './review.js'
import { dockedPart } from './docked.js'
import { bring as kept } from './bring.js'
import { flat, listed, many, short, stop, typed, when } from './terminal.js'
import { NAME } from './pack.js'

const CANON = 'https://github.com/JKershaw/canon'
/** A folder can be named through a link. */
const real = at => { try { return fs.realpathSync(at) } catch { return at } }
const samePlace = (a, b) => typeof a === 'string' && typeof b === 'string' && (a === b || (!isAddress(a) && !isAddress(b) && real(a) === real(b)))
/** Whether an app is running for this entry of the list. */
const isOpen = (one, open) => open.some(other => (other.branch ?? null) === (one.branch ?? null) && [other.place, other.asked].some(at => samePlace(at, one.place)))

/** The place on the list that is meant: a folder or address as it stands there, or else the one project of this name. */
function meant(ctx, given) {
  const known = readJson(path.join(homeOf(), 'projects.json'), []).filter(one => typeof one?.place === 'string')
  const at = known.find(one => one.place === given) ?? (isAddress(given) ? null : known.find(one => samePlace(one.place, path.resolve(given))))
  if (at) return at.place
  const named = [...new Set(known.filter(one => one.name === given).map(one => one.place))]
  if (named.length > 1) throw new Wrong('bad_input', `More than one project is called ${given}, so nothing was taken off: ${listed(named)}.`, `Name the one that is meant by its place: ${ctx.type('projects', '--forget', typed(named[0]))}`, { places: named })
  if (named.length) return named[0]
  if (['Canon itself', CANON].includes(given)) throw new Wrong('bad_input', 'Canon itself is on the list from the start, and stays there.', `\`${ctx.type('projects')}\` shows the list.`)
  return given
}
export async function projects(ctx) {
  const { t, s, options } = ctx
  if (options.forget !== undefined) {
    const out = await s.do('forget', { place: meant(ctx, options.forget) })
    if (t.json) t.value(out); else t.say(out.place === CANON ? 'What was noted about Canon itself here is gone. It is on the list from the start, so it stays there. Nothing of it was deleted.' : `${out.place} is off the list. Nothing of it was deleted.`)
    return 0
  }
  const open = running(), list = (await s.ask('projects')).map(one => ({ ...one, open: isOpen(one, open) }))
  if (t.json) { t.value(list); return 0 }
  if (!list.length) t.say('No project was opened yet.')
  list.forEach((one, i) => {
    t.say(`${i ? '\n' : ''}${one.name}${one.looking ? ', only for looking' : ''}${one.open ? ', open now' : ''}`); t.say(`  ${one.place}${one.branch ? `, ${one.branch}` : ''}`)
    if (one.how) t.say(`  ${stop(one.how)}${one.when ? ` That is as of ${when(one.when)}.` : ''}`)
    for (const job of one.working ?? []) t.say(`  ${jobName({ project: { name: one.name } }, job)}: ${job.state === 'running' ? 'is going on' : job.state === 'waiting' ? 'waits' : { failed: 'failed', cut_off: 'was cut off', stopped: 'was stopped' }[job.state] ?? job.state}.`)
    for (const wait of one.waits ?? []) t.say(`  Waits for you: ${short(wait.text, 240)}`, 4)
    if (one.more) t.say(`  and ${one.more} more.`)
    if (one.proposed) t.say(`  ${many(one.proposed, 'line')} ${one.proposed === 1 ? 'is' : 'are'} proposed or not made yet.`)
  })
  // Where this folder has no description of its own, the list isn't the end of it.
  const here = await s.ask('project').catch(() => null)
  if (here && ['empty', 'loose', 'software', 'elsewhere'].includes(here.kind)) { const { says, next } = kindSays({ ...ctx, project: here }); t.say(`\n${says}`); if (next) t.say(`\n  ${next}`) }
  return 0
}
export async function copy(ctx) {
  const { t, s, args } = ctx, out = await s.do('copy', args[0] === undefined ? {} : { name: args[0] })
  if (t.json) t.value(out); else t.say(`Your own copy is here:\n\n  ${out.place}\n${out.says ? `\n${out.says}` : ''}\nTo go on with it: canon status --in ${typed(out.place)}`)
  return 0
}

export async function pack(ctx) {
  const { t, s, args, options } = ctx, [name] = args, ways = ['keep', 'without', 'update'].filter(one => options[one] !== undefined)
  if (ways.length > 1) throw misread(`${listed(ways.map(one => `--${one}`))} don't go together.`, 'pack')
  if (!name) {
    if (ways.length || options.from) throw misread('Say which pack as well.', 'pack')
    const list = await s.ask('packs'); if (t.json) { t.value(list); return 0 }
    if (!list.length) t.say('There are no packs here.')
    for (const one of list) t.say(`${one.name}: ${stop(flat(one.about ?? one.title))}${one.used_by?.length ? ` Used by ${listed(one.used_by.map(part => called(ctx, part)))}.` : ''}${one.chosen ? ' A builder chose it, and no page names it.' : ''}${one.newer ? ' It has changed where it came from.' : ''}`, 4)
    t.say(`\n\`${ctx.type('pack', 'NAME')}\` shows one.`); return 0
  }
  const out = {}
  if (options.from) Object.assign(out, await s.do('pack', { name, from: isAddress(options.from) || !isFolder(path.resolve(options.from)) ? options.from : path.resolve(options.from) }))
  if (options.update) Object.assign(out, await s.do('pack', { name, update: true }))
  const part = options.keep ?? options.without
  if (part !== undefined) Object.assign(out, await s.do('pack', { name, parts: [(await thePart(ctx, part)).name], keep: options.keep !== undefined }))
  const list = await s.ask('packs', { name })
  if (t.json) { t.value(Array.isArray(list) ? list : [list]); return 0 }
  if (options.from) t.say(`${name} came from ${out.from}${out.with?.length ? `, with ${listed(out.with)}, to which it leads` : ''}. It lies with your own packs now.\n`)
  if (options.update) t.say(`${out.changed ? 'It is as new as where it came from.' : 'Nothing had changed where it came from.'}${out.kept?.length ? ` These lines were changed here, and stay: ${out.kept.map(one => `"${short(one.was ?? one.is, 80)}"`).join(', ')}.` : ''}\n`)
  if (part !== undefined) t.say(`${options.keep !== undefined ? `It is on the page of ${part} now, and a copy is in canon/packs/.` : `The page of ${part} says now that it isn't wanted.`}${out.pages?.length ? ` These pages have changed: ${listed(out.pages)}.` : ' No page had to be changed.'}\n`)
  const [one] = Array.isArray(list) ? list : [list]; if (!one) return 0
  t.say(one.text.trimEnd()); t.say('')
  if (one.made_with?.length) t.say(`It leads to: ${listed(one.made_with.map(other => other.name ?? other))}.`)
  t.say(one.used_by?.length ? `Used by: ${listed(one.used_by.map(part => called(ctx, part)))}.` : one.chosen ? `A builder chose it for ${listed(one.parts.map(part => called(ctx, part)))}, and no page names it.` : 'Nothing here uses it.')
  // And the other projects on this person's list. Of one that is only for looking, only that it uses the pack is known.
  if (one.elsewhere?.length) { t.say('In other projects:'); for (const other of one.elsewhere) t.say(`  ${other.name} (${other.place}): ${other.used_by.length ? `used by ${listed(other.used_by)}` : 'used, as it was last seen'}.`, 4) }
  if (one.from) t.say(`It is from ${one.from}.`)
  if (one.newer) { t.say(`It has changed there since.${one.would ? ` After taking that over, ${many(one.would, 'part')} here would have to be built again.` : ''} \`${ctx.type('pack', typed(one.name), '--update')}\` takes this over:`); for (const line of one.different ?? []) t.say(line.was == null ? `  New: "${line.is}"` : line.is == null ? `  Gone: "${line.was}"` : `  Before: "${line.was}"\n  Now: "${line.is}"`, 4) }
  if (one.unreachable) t.say(typeof one.unreachable === 'string' ? one.unreachable : 'Where it came from couldn\'t be reached, so it isn\'t known whether there is a newer one.')
  return 0
}

export async function bring(ctx) {
  const { t } = ctx, out = await kept(ctx)
  if (t.json) { t.value(out); return 0 }
  if (out.says) t.say(out.says)
  else if (!out.pages.length) t.say('The newest is here. No page has changed.')
  else {
    t.say(`The newest is here. ${many(out.pages.length, 'page has', 'pages have')} changed, with ${many(out.lines.length, 'line')}:`)
    for (const page of out.pages) { t.say(`  ${page}`); for (const line of out.lines.filter(one => one.page === page)) { if (line.was != null) t.say(`    ${line.is == null ? 'Gone' : 'Before'}: "${flat(line.was)}"`, 6); if (line.is != null) t.say(`    ${line.was == null ? 'New' : 'Now'}${line.line != null ? `, line ${line.line}` : ''}: "${flat(line.is)}"`, 6) } }
  }
  if (!out.says || out.parts.length) t.say(out.parts.length ? `These parts have to be built now: ${listed(out.parts.map(part => called(ctx, part)))}. ${ctx.type('round')}` : 'No part has to be built for it.')
  return 0
}
export async function send(ctx) {
  const { t, s, args } = ctx, out = await s.do('send', { what: args[0] })
  if (t.json) { t.value(out); return 0 }
  t.say(`It is sent, to a branch of its own: ${out.branch}`); t.say(`In it ${/^1 /.test(out.holds[0] ?? '') && out.holds.length === 1 ? 'is' : 'are'} ${listed(out.holds)}.`)
  const hub = /github\.com[/:]([^/]+\/[^/]+?)(\.git)?\/?$/.exec(out.address ?? '')
  t.say(hub ? `It can be taken in here:\n\n  https://github.com/${hub[1]}/compare/${out.usual ? `${out.usual}...` : ''}${out.branch}?expand=1\n` : `It can be taken in where it is kept, at ${out.address}, by merging this branch${out.usual ? ` into ${out.usual}` : ''}.`)
  t.say('Others, and your own other computers, get it only after that.'); return 0
}
export async function share(ctx) {
  const { t, s, args, options } = ctx, folder = path.resolve(args[0]), file = /\.html$/i.test(folder)
  // Which docked part goes into the file is known before anything is written, and it is said if there is none.
  const part = file ? (await dockedPart(ctx, options.part)).part : null
  await s.app(); if (s.said) t.tell(s.said)
  const out = await doing(ctx, 'share', file ? { folder, part: part.part } : { folder, ...(options.compare !== undefined ? { compare: side(options.compare) } : {}) })
  if (t.json) { t.value(out); return 0 }
  if (file) { t.say(`${part.name ?? part.part}, today's and the new one, is in ${out.folder ?? folder}, as one file. It opens with a double click, also on a phone, without a server and without the internet.`); for (const one of [out.says ?? []].flat()) t.say(one); return 0 }
  t.say(`The copy to show is in ${out.folder}, with ${many(Array.isArray(out.files) ? out.files.length : out.files, 'file')}, as of ${String(out.day).slice(0, 10)}.`); for (const one of [out.says ?? []].flat()) t.say(one); return 0
}

// ---- Harbour

export async function link(ctx) {
  const { t, s, args, options } = ctx, number = args[0] === undefined ? null : whole(args[0], 'NUMBER', 'link')
  if (options.refuse) { if (number === null) throw misread('Say the number of the job whose link is refused.', 'link'); const { refused } = await s.do('refuse', { number }); if (!t.json) t.say(`The link of job ${number}${typeof refused === 'string' ? ` to dispatch ${refused}` : ''} is refused. The job waits for another one.`) }
  const all = await s.ask('jobs'), jobs = all.filter(job => number === null ? RUNNING.includes(job.state) && job.harbour : job.number === number)
  if (number !== null && !jobs.length) throw new Wrong('not_found', `There is no job ${number}.`, `\`${ctx.type('costs')}\` lists them.`)
  if (t.json) { t.value({ jobs }); return 0 }
  if (options.refuse) return 0
  if (!jobs.length) t.say('No job at Harbour is going on.')
  for (const job of jobs) t.say(`${jobName(ctx, job)}: ${linked(job) ?? 'isn\'t a job at Harbour'}.`)
  return 0
}
/** Work's own program, with what was typed, ending as it ends. */
export async function relay(ctx) {
  const { t, args } = ctx
  if (!fs.existsSync(relayAt)) throw new Wrong('failed', 'A part of Canon is missing: the relay in work.', again())
  const caught = t.json, child = spawn(process.execPath, [relayAt, ...args], { stdio: caught ? ['inherit', 'pipe', 'pipe'] : 'inherit', env: { ...process.env, CANON_HOME: homeOf() } }), out = [[], []]
  if (caught) { child.stdout.on('data', part => out[0].push(part)); child.stderr.on('data', part => out[1].push(part)) }
  // Ctrl+C reaches it by itself, and it says how it ends.
  const wait = () => {}; process.on('SIGINT', wait)
  const code = await new Promise((done, no) => { child.on('error', no).on('close', (code, signal) => done(code ?? (signal ? 1 : 0))) }); process.removeListener('SIGINT', wait)
  if (caught) {
    const [text, wrong] = out.map(parts => Buffer.concat(parts).toString('utf8').trim()); let value
    try { value = JSON.parse(text) } catch { value = code ? { error: { code: code === 2 ? 'bad_input' : 'failed', message: wrong || text || 'The relay ended with a mistake.', next: 'Look at `canon relay --help`.' } } : { said: text.split('\n').filter(Boolean) } }
    t.value(value)
  }
  return code
}

// ---- this person

const WHO = { worker: ['build', 'check'], builder: ['build'], checker: ['check'] }, NAMES = [...Object.keys(WHO), 'model', 'messages']
export async function settings(ctx) {
  const { t, s, args } = ctx, [name, given] = args, now = await s.ask('settings')
  if (!name) { if (t.json) t.value(now); else tellSettings(ctx, now); return 0 }
  if (!NAMES.includes(name)) throw misread(`There is no setting ${name}. There are ${listed(NAMES)}.`, 'settings')
  if (given === undefined) throw misread(`Say what ${name} is to be. ${VALUES[name]}`, 'settings')
  const value = given.trim(), workers = structuredClone(now.workers ?? {}), input = {}
  if (name === 'messages') { const is = { on: true, yes: true, true: true, off: false, no: false, false: false }[value.toLowerCase()]; if (is === undefined) throw misread(`messages is on or off, and not "${given}".`, 'settings'); input.messages = is }
  else {
    for (const role of WHO[name] ?? ['build', 'check']) {
      if (name === 'model') { const one = { kind: 'claude', ...workers[role] }; if (value === 'usual') delete one.model; else one.model = value; workers[role] = one }
      else if (value === 'usual') delete workers[role]
      else workers[role] = ['claude', 'harbour'].includes(value) ? { kind: value, ...(workers[role]?.kind === value && workers[role].model ? { model: workers[role].model } : {}) } : { kind: 'command', command: value }
    }
    input.workers = workers
  }
  const next = await s.do('settings', input); if (t.json) t.value(next); else tellSettings(ctx, next); return 0
}
const VALUES = { worker: 'It is claude, harbour, a command in quotes, or usual.', builder: 'It is claude, harbour, a command in quotes, or usual.', checker: 'It is claude, harbour, a command in quotes, or usual.', model: 'It is the name of a model, or usual.', messages: 'It is on or off.' }
function tellSettings(ctx, { workers, messages, found }) {
  const { t } = ctx, one = who => !who || !Object.keys(who).length ? 'nothing chosen, so what the project says, or Claude Code' : `${who.command ? `the command ${who.command}` : who.kind === 'harbour' ? 'Harbour' : 'Claude Code'}${who.model ? `, with the model ${who.model}` : ''}`
  t.say(`builder: ${one(workers?.build)}\nchecker: ${one(workers?.check)}\nmessages from the computer: ${messages ? 'on' : 'off'}\nClaude Code on this computer: ${found ?? 'not found'}`)
  t.say(`\nTo change one: ${ctx.type('settings', 'NAME', 'VALUE')}`); for (const name of ['builder', 'checker', 'model', 'messages']) t.say(`  ${name}: ${VALUES[name]}`); t.say('  worker: builder and checker at once.')
}

// ---- taking it away

const OWN = ['projects.json', 'settings.json', 'agreed.json', 'places.json', 'running', 'repositories', 'packs', 'work', 'printed', 'last-pages', 'found-pages', 'lock']
/** Also what a write or a lock that was broken off left beside one of them. */
const DRAFT = /^\.?(projects|settings|agreed|places)\.json\.\d+|^lock\.(\d+\.|break$)/
function size(at) { const one = fs.lstatSync(at, { throwIfNoEntry: false }); return !one ? 0 : one.isDirectory() ? fs.readdirSync(at).reduce((sum, name) => sum + size(path.join(at, name)), 0) : one.size }
const room = n => n < 1000 ? many(n, 'byte') : n < 1e6 ? `${Math.round(n / 1000)} KB` : `${(n / 1e6).toFixed(1)} MB`
export async function remove(ctx) {
  const { t, options } = ctx, home = homeOf(), last = `npm uninstall -g ${NAME}`, out = { ended: [], kept: home, bytes: 0, deleted: [], canon: [], next: last }
  const ours = () => fs.existsSync(home) ? fs.readdirSync(home).filter(name => OWN.includes(name) || DRAFT.test(name)) : []
  // What the projects have is asked before the list of them is gone.
  const places = [...new Set(readJson(path.join(home, 'projects.json'), []).map(one => one?.place).filter(place => typeof place === 'string' && !isAddress(place) && isFolder(path.join(place, '.canon'))))]
  for (const one of running()) { const there = await find(one.place, one.branch ?? null).catch(() => null); if (!there) continue; await there.do('stop', { app: true }); there.end(); out.ended.push(one.place); t.say(`The app has ended for ${one.place}.`) }
  for (let i = 0; i < 100 && running().length; i++) await new Promise(done => setTimeout(done, 100))
  const names = ours(); out.bytes = names.reduce((sum, name) => sum + size(path.join(home, name)), 0)
  let deleted = !names.length
  if (names.length) {
    t.tell(`What Canon has kept for itself is in ${home}, and takes ${room(out.bytes)}: the list of projects, your settings, budgets, what you agreed to, earlier versions of pages, and what it has fetched.`)
    if (!options.yes && !t.person) throw new Wrong('bad_input', `Nothing was deleted, because nobody has agreed to that yet.${out.ended.length ? ' The app has ended for every project.' : ''}`, `If it is all right: ${ctx.again('--yes')}`, { missing: ['yes'], ...out })
    if (options.yes || await t.yes('Delete it?')) { for (const name of names) { fs.rmSync(path.join(home, name), { recursive: true, force: true }); out.deleted.push(path.join(home, name)) } try { fs.rmdirSync(home) } catch {} deleted = true; t.say('It is deleted.'); if (fs.existsSync(home)) t.say(`${home} holds something that isn't Canon's, and that stays.`) } else t.say('It stays where it is.')
  } else t.say(`Canon has kept nothing for itself in ${home}.`)
  for (const place of places) {
    const at = path.join(place, '.canon'), one = { place, bytes: size(at), deleted: false }; out.canon.push(one)
    if (deleted && t.person && await t.yes(`Delete ${at} as well? It takes ${room(one.bytes)}, and holds every answer, earlier build and version of that project.`)) { fs.rmSync(at, { recursive: true, force: true }); one.deleted = true; t.say('It is deleted.') } else if (t.person && deleted) t.say('It stays where it is.')
  }
  const stay = out.canon.filter(one => !one.deleted); if (stay.length && !t.person) t.say(`What is known about each project stays with it, in ${listed(stay.map(one => path.join(one.place, '.canon')))}.`)
  t.say('All descriptions and everything that was built stay where they are.')
  if (t.json) t.value(out); else t.say(`\n${deleted ? 'This takes away the program itself:' : 'When you want to take away the program itself:'}\n\n  ${last}`)
  return deleted ? 0 : 1
}

// ---- the guide

export async function guide(ctx) {
  const { t, args } = ctx; let text
  if (args[0] === undefined) text = GUIDE()
  else {
    const root = path.join(shelf()), id = args[0].replace(/^canon\//, '').replace(/#.*$/, '').replace(/\.md$/, ''), at = path.join(root, `${id}.md`), way = path.relative(root, at)
    if (way.startsWith('..') || path.isAbsolute(way) || way.startsWith('.') || !fs.existsSync(at)) throw new Wrong('not_found', `Canon has no page ${args[0]}.`, 'Some of its pages are process, process/large, process/checking, process/faults, process/messages, mechanics and packs.')
    text = fs.readFileSync(at, 'utf8').trimEnd()
  }
  if (t.json) t.value({ text }); else t.say(text); return 0
}
function GUIDE() {
  const first = text => /^(.+?[.])(\s|$)/.exec(text)?.[1] ?? `${text}.`, groups = new Map()
  for (const one of Object.values(COMMANDS)) groups.set(one.group, [...groups.get(one.group) ?? [], `- canon ${one.use}: ${first(one.about)}`])
  return `# How to work with Canon

Canon keeps a description of a piece of software in plain words, as pages in the folder canon/. Every line there says one thing that is to be true. AIs build the software from these pages, and others try it line by line. So the words are what counts, and the software can always be built again from them.

## How it goes

1. Write the shortest description that says what is wanted. One sentence is fine: canon new "SENTENCE"
2. Have it built, and check the result: canon round
3. If something is wrong or missing, start with the description and not with what was built. Find the line that it belongs to and add the detail there. If there is no such line, add one. canon say "TEXT" does this from what somebody has noticed.
4. Have it built again, or mended if only a few lines aren't true. Only the parts whose pages have changed, or that came out wrong, need it.

Before something large is built, have somebody only read the pages: canon read. It costs little and finds most gaps.

## What to hold on to

- Faults go onto the pages, and not into the code. Never mend by hand what was built: the next build takes its place.
- A person decides about money, and about what nobody could tell. Pass on such an answer with the person's own words: --owner "THEIR WORDS". Never answer for them.
- So ask the person once for one amount, set it with canon budget DOLLARS --yes, and work within it. After that nothing asks about the cost until it is used up.
- Without a terminal, whatever wasn't agreed to beforehand is refused, and it says which of --yes, --trust and --replace is missing.
- If your own folder is one that a worker was given, you are the worker. Then start no work with canon.

## Where to begin

canon status says how it stands and what comes next, as a command. canon review says it in full. canon wait waits for what is going on. Each of them gives JSON with --json.

${[...groups].map(([name, rows]) => `## ${name}\n\n${rows.join('\n')}`).join('\n\n')}

canon COMMAND --help shows its options, --in FOLDER works on another folder, and canon guide PAGE prints a page of Canon, such as process, process/checking, process/faults or process/large.`
}
