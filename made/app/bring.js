// Keeps what only the app has written from standing in the way of `canon bring` (canon/app/command.md). Keeper refuses
// as long as git has anything that isn't kept, also the files that the app writes by itself. Those of them that nothing
// coming would change are hidden from git while it brings, and lie there afterwards as they did.
import fs from 'node:fs'
import path from 'node:path'
import { beside, readJson } from './reach.js'

// What Keeper writes into `.canon/.gitignore` when there is none. Somebody's own words there are not the app's.
const IGNORE = '# Written by Canon, so that git gets what others need to see how the project stands, and nothing that is private.\n/*\n!/.gitignore\n!/answers.json\n!/matters.json\n!/stocks.json\n!/stocks/\n!/again/\n!/decide.json\n!/decided.json\n!/rounds.json\n!/light/\n!/builds/\n/builds/*/*\n!/builds/*/job.json\n!/builds/*/notes.md\n'
const read = file => { try { return fs.readFileSync(file) } catch { return null } }
const split = text => text.split('\0').filter(Boolean)

/** Whether a file, by its way from the project's folder, is as the app left it. */
async function written(ctx, place) {
  const config = readJson(path.join(place, 'canon', 'canon.json'), {}), made = path.posix.normalize(String(config.made ?? 'made')).replace(/\/$/, '')
  const builds = (await ctx.s.ask('jobs')).filter(job => job.kind === 'build' && job.in_use).map(job => {
    const part = Array.isArray(config.parts) ? config.parts.find(one => one.name === job.part) : null
    return { folder: part ? path.posix.join(made, String(part.folder ?? part.name)) : made, kept: path.join(place, '.canon', 'builds', String(job.number), 'made') }
  })
  return name => {
    const now = read(path.join(place, name))
    if (name === '.canon/.gitignore') return now === null || now.toString('utf8') === IGNORE
    if (name.startsWith('.canon/')) return true
    // What was built, as long as nobody has changed it since.
    return builds.some(({ folder, kept }) => {
      if (!name.startsWith(`${folder}/`)) return false
      const was = read(path.join(kept, name.slice(folder.length + 1)))
      return now === null ? was === null : was !== null && was.equals(now)
    })
  }
}

/** The newest, and the files that it would change, by their ways from the top of the repository. */
async function coming(git) {
  const branch = (await git.may(['symbolic-ref', '--quiet', '--short', 'HEAD']))?.trim()
  const remotes = (await git.run(['remote'])).split('\n').filter(Boolean)
  const own = (await git.may(['config', `branch.${branch}.remote`]))?.trim(), remote = remotes.includes(own) ? own : remotes.includes('origin') ? 'origin' : remotes[0]
  const merge = (await git.may(['config', `branch.${branch}.merge`]))?.trim().replace(/^refs\/heads\//, '') || branch
  const newest = `refs/remotes/${remote}/${merge}`
  return { newest, files: new Set(split(await git.run(['diff', '--name-only', '--no-renames', '-z', 'HEAD', newest]))) }
}

/** Asking and doing's `bring`, with the app's own files out of its way. */
export async function bring(ctx) {
  const { s } = ctx
  try { return await s.do('bring') } catch (error) {
    if (error.code !== 'changed' || !error.files?.length || error.commits?.length) throw error
    const { gitIn } = await import(beside('keeper', 'git.js'))
    await s.keeper()
    const place = s.place, here = gitIn(place), top = (await here.run(['rev-parse', '--show-toplevel'])).replace(/\n$/, ''), prefix = (await here.run(['rev-parse', '--show-prefix'])).replace(/\n$/, '')
    const git = gitIn(top), appOnly = await written(ctx, place), { newest, files: next } = await coming(git)
    const mine = error.files.filter(name => name.startsWith(prefix) && appOnly(name.slice(prefix.length)))
    if (!mine.length) throw error
    const known = new Set(split(await git.run(['ls-files', '-z'])))
    const ignore = `${prefix}.canon/.gitignore`, ignored = path.join(top, ignore)
    // The app wrote `.gitignore` because there was none, so one that comes with the newest takes its place. It is put
    // there beforehand, so that what it leaves out stays left out while the two are held against each other.
    const way = mine.filter(name => next.has(name) && name === ignore), hide = mine.filter(name => !next.has(name))
    if (!way.length && !hide.length) throw error
    // What `.canon/.gitignore` lets through, no other list of git can hide again. So for that long it says: nothing.
    const quiet = !next.has(ignore) && hide.some(name => name === ignore || (name.startsWith(`${prefix}.canon/`) && !known.has(name)))
    const tracked = [...new Set([...hide.filter(name => known.has(name)), ...(quiet && known.has(ignore) ? [ignore] : [])])]
    const loose = hide.filter(name => !known.has(name) && !name.startsWith(`${prefix}.canon/`))
    const exclude = path.resolve(top, (await git.run(['rev-parse', '--git-path', 'info/exclude'])).replace(/\n$/, ''))
    const excluded = read(exclude), was = read(ignored), saved = way.map(name => [name, read(path.join(top, name))])
    // Whoever presses Ctrl+C now would leave files hidden, so it waits until they are back.
    const wait = () => {}, SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP']; for (const name of SIGNALS) process.on(name, wait)
    let done = false
    try {
      if (loose.length) {
        fs.mkdirSync(path.dirname(exclude), { recursive: true })
        fs.writeFileSync(exclude, `${excluded ?? ''}\n${loose.map(name => `/${name.replace(/[\\*?[\] ]/g, '\\$&')}`).join('\n')}\n`)
      }
      if (tracked.length) await git.run(['update-index', '--skip-worktree', '--', ...tracked])
      if (quiet) fs.writeFileSync(ignored, '*\n')
      for (const name of way) fs.writeFileSync(path.join(top, name), await git.run(['show', `${newest}:${name}`], { raw: true }))
      const out = await s.do('bring'); done = true
      return out
    } finally {
      if (quiet) { if (was === null) fs.rmSync(ignored, { force: true }); else fs.writeFileSync(ignored, was) }
      if (tracked.length) await git.may(['update-index', '--no-skip-worktree', '--', ...tracked])
      if (loose.length) { if (excluded === null) fs.rmSync(exclude, { force: true }); else fs.writeFileSync(exclude, excluded) }
      if (!done) for (const [name, data] of saved) if (data !== null) fs.writeFileSync(path.join(top, name), data)
      for (const name of SIGNALS) process.removeListener(name, wait)
    }
  }
}
