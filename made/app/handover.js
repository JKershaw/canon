// What `canon order` pushes (canon/app/command/order.md, "It hands over"): each part by itself, onto the ordered
// branch, never forced. A call for this is missing in Asking and doing (`send` makes a branch of its own for all of it).
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { beside, readJson } from './reach.js'

/** Runs git. `stop` ends it early, and nothing is ever asked on a terminal. */
export function git(cwd, args, { stop = () => false, seconds = 600 } = {}) {
  return new Promise((done, no) => {
    const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ALLOW_PROTOCOL: 'https:file', LC_ALL: 'C' }
    const child = execFile('git', args, { cwd, env, encoding: 'utf8', maxBuffer: 1 << 26, timeout: seconds * 1000 }, (error, out, err) => { clearInterval(watch); if (error) no(new Error(err.trim() || error.message)); else done(out) })
    const watch = setInterval(() => { if (stop()) child.kill() }, 200); child.stdin.end()
  })
}

/** Why nothing may be pushed to this branch, or null. */
export async function problemOf(repo, branch, seconds) {
  let head; try { head = await git(repo, ['ls-remote', '--symref', 'origin', 'HEAD'], { seconds }) } catch (error) { return `The repository can't be asked which branch is its default: ${error.message.slice(0, 200)}` }
  const usual = /^ref: refs\/heads\/(\S+)\tHEAD/m.exec(head)?.[1]
  return protectedProblem(branch, usual)
}

/** The same, from the name alone. `usual` is the default branch of the repository, where that is known. */
export function protectedProblem(branch, usual) {
  // Some computers take `Main` and `main` for the same.
  const same = name => name && name.toLowerCase() === branch.toLowerCase()
  return same(usual) || same('main') || same('master') ? `Nothing is pushed to ${branch}, because ${same(usual) ? 'it is the default branch of the repository' : 'it is a main branch'}. Order another branch.` : null
}

/** What this run set for itself isn't what others need to see how the project stands. */
const OWN = new Set(['model', 'model_sent', 'model_asked', 'effort', 'worker', 'workers'])
const without = value => Array.isArray(value) ? value.map(without) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([key]) => !OWN.has(key)).map(([key, one]) => [key, without(one)])) : value

/** Everything that names this computer, the client or the model, and the places where it is replaced in the records. */
function private_(box) {
  const real = at => { try { return fs.realpathSync(at) } catch { return at } }
  const { model } = box.state.order.workspace
  const places = [box.here, os.homedir()].flatMap(at => [at, real(at)])
  return [...new Set([...places, process.env.HARBOUR_LOCAL_BASE, process.env.HARBOUR_LOCAL_SOCKET, model && /[-\d]/.test(model) ? model : null].filter(one => one && one.length > 4))].sort((a, b) => b.length - a.length)
}

/** The bytes of a file as they are pushed, or why they can't be. */
function cleaned(box, secretsIn, name, file) {
  const data = fs.readFileSync(file), hidden = private_(box)
  let text = data.toString('latin1')
  if (name.startsWith('.canon/')) {
    text = data.toString('utf8')
    if (name.endsWith('.json')) try { text = JSON.stringify(without(JSON.parse(text)), null, 2) + '\n' } catch {}
    for (const one of hidden) text = text.split(one).join('…')
  }
  const named = hidden.find(one => text.includes(one))
  if (named) return { why: `${name} names a path of this computer, the client or the model` }
  const [secret] = secretsIn(name, text)
  if (secret) return { why: `something in it looks like a key or a password (${secret})` }
  return { data: name.startsWith('.canon/') ? Buffer.from(text) : data }
}

/** The files that are this part's: what was built in its folder, its pages, and what is known. */
async function filesOf(box, part, parts) {
  const repo = path.join(box.here, 'repo'), config = readJson(path.join(repo, 'canon', 'canon.json'), {}), made = (typeof config.made === 'string' ? config.made : 'made').replace(/^\.\/|\/+$/g, '')
  const changed = (await git(repo, ['status', '--porcelain', '-z', '--untracked-files=all', '--no-renames'])).split('\0').filter(Boolean).map(row => row.slice(3))
  const list = Array.isArray(config.parts) ? config.parts : [], pages = typeof config.pages === 'string' ? `canon/${config.pages}` : 'canon'
  const ownerOf = name => list.map(one => ({ name: one.name, folder: `${made}/${one.folder ?? one.name}/`, page: one.page ? `${pages}/${one.page.replace(/\.md$/, '')}` : null }))
    .filter(one => name.startsWith(one.folder) || (one.page && (name === `${one.page}.md` || name.startsWith(`${one.page}/`))))
    .sort((a, b) => (b.page ?? '').length - (a.page ?? '').length)[0]?.name ?? null
  // What belongs to no part goes with whichever comes first.
  const others = new Set(parts.map(one => one.name).filter(name => name !== part.name))
  return changed.filter(name => ['canon/', `${made}/`, '.canon/'].some(top => name.startsWith(top))).filter(name => { const owner = ownerOf(name); return name.startsWith('.canon/') || !owner || !others.has(owner) })
}

/**
 * Commits one part and pushes it. The commit stands on what was fetched at the start, or on the part before, and is
 * merged into what the branch holds by now, so that git sees every conflict. Gives {} or { why }.
 */
export async function handover(box, part, parts, { quick = false } = {}) {
  const { here, state } = box, repo = path.join(here, 'repo'), hand = path.join(here, 'hand'), { branch, order } = state.order
  const seconds = quick ? 8 : 600, no = why => ({ why: `${part.name} wasn't pushed: ${why}. What was built is in ${hand.replace(here, 'the folder of the order')}.` })
  try {
    const { secretsIn } = await import(pathToFileURL(beside('keeper', 'sending.js')))
    const files = await filesOf(box, part, parts), ready = []
    for (const name of files) {
      const from = path.join(repo, name), there = fs.lstatSync(from, { throwIfNoEntry: false })
      if (!there) { ready.push({ name }); continue }
      if (!there.isFile()) return no(`${name} is a link or isn't a file`)
      const got = cleaned(box, secretsIn, name, from)
      if (got.why) return no(got.why)
      ready.push({ name, data: got.data, mode: there.mode })
    }
    if (!fs.existsSync(path.join(hand, '.git'))) { await git(repo, ['worktree', 'prune']); await git(repo, ['worktree', 'add', '--quiet', '--detach', hand, state.base]) }
    await git(hand, ['merge', '--abort']).catch(() => {})
    await git(hand, ['checkout', '--quiet', '--force', '--detach', state.chain ?? state.base])
    await git(hand, ['clean', '-qfd'])
    for (const { name, data, mode } of ready) {
      const to = path.join(hand, name)
      // A link that the repository holds would lead the writing somewhere else.
      for (let at = to; at !== hand; at = path.dirname(at)) if (fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink()) return no(`${name} goes through a link`)
      if (!data) { fs.rmSync(to, { force: true }); continue }
      fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, data); fs.chmodSync(to, mode & 0o777)
    }
    if (!ready.length) return {}
    await git(hand, ['add', '-A', '--', ...ready.map(one => `:(literal)${one.name}`)])
    const who = await git(hand, ['config', 'user.email']).then(() => [], () => ['-c', 'user.name=Canon', '-c', 'user.email=canon@localhost'])
    if (!(await git(hand, ['status', '--porcelain', '--untracked-files=no'])).trim()) return {}
    await git(hand, [...who, 'commit', '--quiet', '--no-verify', '-m', `Canon: ${part.name} (order ${order})`])
    const commit = (await git(hand, ['rev-parse', 'HEAD'])).trim()
    for (let i = 0; ; i++) {
      const problem = await problemOf(repo, branch, seconds)
      if (problem) return no(problem)
      await git(repo, ['fetch', '--quiet', '--prune', 'origin'], { seconds })
      const tip = await git(repo, ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}`]).then(out => out.trim(), () => null)
      await git(hand, ['checkout', '--quiet', '--force', '--detach', commit])
      if (tip) {
        try { await git(hand, [...who, 'merge', '--quiet', '--no-edit', '--no-verify', tip]) }
        catch { await git(hand, ['merge', '--abort']).catch(() => {}); return no(`the branch ${branch} has moved, and merging it goes with a conflict`) }
      }
      try { await git(hand, ['push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`], { seconds }); break }
      catch (error) { if (i >= 3 || quick) return no(`the push was refused: ${error.message.slice(0, 200)}`) }
    }
    state.chain = commit; state.handed[part.name] = part.built
    state.pushed.push({ branch, commit, part: part.name })
    return {}
  } catch (error) { return no(error.message.slice(0, 300)) }
}
