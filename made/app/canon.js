#!/usr/bin/env node
// `canon`: the app in a terminal (canon/app/command.md). What is typed is read here, and each command lies in one of
// the modules beside this one.
import { spawn } from 'node:child_process'
import { COMMANDS, Wrong, help, misread, read } from './args.js'
import { NEWEST } from './pack.js'
import { isAddress, reach, updates, version } from './reach.js'
import { capital, listed, terminal, typed } from './terminal.js'

const MODULES = {
  stands: ['status', 'pages', 'find', 'matters', 'changes', 'stock', 'notes', 'costs'], review: ['review', 'compare'],
  wants: ['new', 'say', 'wishes', 'take', 'tickets', 'propose', 'proposed', 'make', 'decide'],
  tests: ['verify'],
  docked: ['dock', 'docked'],
  order: ['order'],
  work: ['explain', 'round', 'read', 'build', 'check', 'light', 'again', 'wait', 'stop', 'budget'],
  built: ['open', 'close', 'use', 'back', 'answer', 'accept', 'same', 'adopt'],
  others: ['projects', 'copy', 'pack', 'bring', 'send', 'share', 'link', 'relay', 'settings', 'remove', 'guide'],
}
const quick = argv => { const end = argv.indexOf('--'); return (end < 0 ? argv : argv.slice(0, end)).includes('--json') }
if (Number(process.versions.node.split('.')[0]) < 22) { console.error(`Canon needs Node 22 or later, and this is ${process.versions.node}.\nGet a newer one from https://nodejs.org.`); process.exit(1) }

const argv = process.argv.slice(2), t = terminal({ json: quick(argv) }); let ctx = null
try { process.exitCode = await main() ?? 0 } catch (error) { process.exitCode = failed(error) }
try { await ctx?.s.end() } catch {}
// Nothing is left to wait for, and a connection that is still open shouldn't hold the terminal.
process.stdin.pause(); process.stdin.unref?.()

/** Says what went wrong and what to do next. */
function failed(error) {
  if (process.env.CANON_DEBUG) console.error(error)
  const known = typeof error?.code === 'string' && (error instanceof Wrong || 'next' in error), { code, message, next } = known ? error : { code: 'failed', message: `Something went wrong: ${error?.message ?? error}`, next: 'Try it again. With CANON_DEBUG=1 it says more.' }
  const more = error instanceof Wrong ? error.more : known ? Object.fromEntries(Object.entries(error).filter(([key]) => !['code', 'next', 'message', 'stack', 'cause'].includes(key))) : {}
  if (t.json) t.value({ error: { code, message, next: next ?? null, ...more } })
  else { if (error.misread) t.wrong(`${help(error.command, t.beside)}\n\n${[message, next].filter(Boolean).join('\n')}`); else t.wrong([message, next].filter(Boolean).join('\n')) }
  return error?.misread ? 2 : 1
}

async function main() {
  const { command, args, options } = read(argv)
  if (options.version) {
    // Where something else keeps the app up to date, the environment names it, and the command isn't the way to it.
    const by = updates()
    if (t.json) t.value({ version: version(), ...(by ? { updates: by } : { newest: NEWEST }) }); else t.say(`${version()}\n${by ? `${capital(by)} looks after new versions.` : `To get the newest one: ${NEWEST}`}`)
    return 0
  }
  if (command === 'help' || (options.help && command !== 'relay')) { const text = help(command === 'help' ? args[0] : command, t.beside); if (t.json) t.value({ text }); else t.say(text); return 0 }
  const place = options.in ?? process.cwd()
  if (options.branch && !isAddress(place)) throw misread('--branch is for a repository that --in names by its address. In a folder, the branch is the one that git has there.', command)
  const spec = command ? COMMANDS[command] : { needs: null }
  ctx = { command, args, options, t, place, spec, s: reach({ place, branch: options.branch, apart: ['review', 'compare'].includes(command) }), project: null }
  /** What has to be typed for another command, in the same place. */
  ctx.type = (...words) => ['canon', ...words, ...(options.in ? ['--in', typed(options.in)] : []), ...(options.branch ? ['--branch', typed(options.branch)] : [])].join(' ')
  /** The same command once more, with something added. */
  ctx.again = (...words) => ['canon', ...argv.map(typed), ...words].join(' ')
  if (options.first) { const { first } = await ctx.s.do('first', { page: options.first }); t.tell(`${first} is the page about the whole now.`) }
  if (!command && !t.json) return begin()
  await ready(ctx)
  const [module] = Object.entries(MODULES).find(([, names]) => names.includes(command ?? 'status'))
  return (await import(`./${module}.js`))[command === 'new' ? 'fresh' : command ?? 'status'](ctx)
}

/** Whether there is what this command works on. */
async function ready(ctx) {
  const { needs } = ctx.spec
  if (!needs) return
  const project = ctx.project = await ctx.s.ask('project'), { choose = [], kind } = project
  if (kind === 'unclear') throw new Wrong('bad_input', `It isn't clear which page is about the whole: ${listed(choose.map(one => one.title && one.title !== one.page ? `${one.page} (${one.title})` : one.page))}.`, `Choose one: ${ctx.type(...(ctx.command ? [ctx.command] : []), '--first', typed(choose[0]?.page ?? 'PAGE'))}`, { choose })
  if (needs === 'text' && kind !== 'described' && ctx.command !== 'status') { const { kindSays } = await import('./stands.js'), { says, next } = kindSays(ctx); throw new Wrong('not_found', says, next ? `Begin with this: ${next}` : null) }
}

/** `canon` alone: the app for this folder, in a window. */
async function begin() {
  const { s } = ctx, port = process.env.PORT ? Number(process.env.PORT) : null
  let there = await s.find()
  // With a PORT the app listens there, also when it was running somewhere else and has nothing to do.
  if (there && port && Number(new URL(there.address).port) !== port && await s.busy() === false) {
    await there.send?.('leave').catch(() => {}); there.end()
    for (let i = 0; i < 100 && await s.busy() !== null; i++) await new Promise(done => setTimeout(done, 100))
    await s.end(); s.again(); there = null
  }
  there ??= await s.app()
  // Whatever PORT says, also 0 for any free one: it is there.
  const { address } = there, window = Boolean(process.stdout.isTTY || (process.env.PORT ?? '') !== '')
  if (s.said) t.say(s.said)
  if (port && !s.said && Number(new URL(address).port) !== port) t.say(`It doesn't listen on ${port}, the port in PORT, because it is at work and goes on where it was.`)
  t.say(window ? 'The window opens by itself. If it doesn\'t, put this address into a browser:' : 'There is no terminal here, so no window opens. Put this address into a browser:')
  t.say(`\n  ${address}\n`)
  t.say('If you are an AI, or want to stay in the terminal: `canon guide`')
  if (window && !await opened(address)) t.say('The window couldn\'t be opened from here, so the address has to go into a browser by hand.')
  return 0
}
/** The whole address goes to the computer's own way of opening it, because only that holds the secret word. */
function opened(address) { return new Promise(done => {
  const child = spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [address], { stdio: 'ignore', detached: true }), timer = setTimeout(() => done(true), 3000)
  child.on('error', () => { clearTimeout(timer); done(false) }).on('exit', code => { clearTimeout(timer); done(code === 0) }); child.unref()
}) }
