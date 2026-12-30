// Projects that are only for looking: fetched with the `git` of this computer into a copy that has no files on the disk,
// or from GitHub where there is no such git (canon/app/packs/reading-from-github.md).
import fs from 'node:fs'
import path from 'node:path'
import { Refusal, hash, now, day } from './util.js'
import { gitIn, hasGit, addressOf, hidden, stampOf, blobs } from './git.js'
import { commitReader, fromTree, oldWords } from './load.js'
import { writeWhole, readText, isFolder, locked, filesIn, read, readJson } from './store.js'

export const CANON = 'https://github.com/JKershaw/canon'
/** What the package is called, and so how the app says who it is when it asks GitHub. */
export const NAME = '@jkershaw/canon'
const HOUR = 3600000

/** One repository. `source()` gives what `load` reads, or refuses with why it can't be had. */
export function repository({ home, address, branch = null, shelf = null }) {
  const name = hash(address).slice(0, 24), folder = path.join(home, 'repositories', name), note = `${folder}.json`
  const git = gitIn(folder, { bare: true })
  const about = () => { try { return JSON.parse(readText(note, '{}')) } catch { return {} } }
  const keep = changes => { try { writeWhole(note, JSON.stringify({ ...about(), address, ...changes }, null, 2) + '\n', 0o600, 0o700) } catch (error) { if (!['EROFS', 'EACCES', 'EPERM'].includes(error.code)) throw error } }
  const isGitHub = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)$/.exec(address)
  const old = oldWords({ git, state: () => stampOf(folder, { bare: true }) })
  let last = null, checked = false, hub = null, seen = null

  async function fetchGit() {
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 })
    if (!fs.existsSync(path.join(folder, 'HEAD'))) await git.run(['init', '--quiet', '--bare', '--template=', folder])
    const said = await git.run(['ls-remote', '--symref', address, 'HEAD'], { minutes: 1 })
    const usual = /^ref: refs\/heads\/(\S+)\tHEAD/m.exec(said)?.[1] ?? null
    // Only what git keeps is fetched: no files are put anywhere, and no other repository inside it is looked at.
    await git.run(['fetch', '--quiet', '--prune', '--no-tags', '--no-recurse-submodules', '--no-write-fetch-head', address, '+refs/heads/*:refs/heads/*'], { minutes: 20 })
    return { usual }
  }
  /** Gets the newest. `pressed` is true if somebody asked for it, and otherwise a failure less than an hour old still holds. */
  async function fetchNow(pressed = false) {
    const known = about()
    if (!pressed && known.failed && Date.now() - Date.parse(known.failed) < HOUR) return
    try {
      if (await hasGit()) { const { usual } = await locked(`${folder}.lock`, fetchGit); keep({ fetched: now(), failed: null, said: null, usual }) }
      else if (isGitHub) { await github().fetch(); keep({ fetched: now(), failed: null, said: null, usual: hub.usual }) }
      else throw new Refusal('failed', 'There is no `git` on this computer that can fetch this, and without it only projects on GitHub can be had.', 'Install git from https://git-scm.com, or open a folder. A folder always works.')
    } catch (error) { if (['EROFS', 'EACCES', 'EPERM'].includes(error.code)) { keep({}); throw error } keep({ failed: now(), said: hidden(error.message), next: error.next && !error.next.startsWith('Look at it with `git status`') ? error.next : `Look whether this computer is online and the address is right, and whether \`git ls-remote ${address}\` works in a terminal. If it asks you to sign in there, do that first. Then get it again.` }) }
    last = null
  }
  const github = () => (hub ??= fromGitHub({ owner: isGitHub[1], repo: isGitHub[2], folder, branch, about, keep }))
  const branches = async () => (await git.may(['for-each-ref', '--format=%(refname:short)', 'refs/heads']) ?? '').split('\n').filter(Boolean)
  const head = async () => { const { usual } = about(); for (const one of [branch, ...(branch ? [] : [usual, 'main', 'master'])]) if (one) { const rev = (await git.may(['rev-parse', '--verify', '--quiet', `refs/heads/${one}^{commit}`]))?.trim(); if (rev) return { rev, branch: one } } return null }

  async function shelfSource() {
    if (address !== CANON || !shelf) return null
    const top = fs.existsSync(path.join(shelf, '.canon')) ? shelf : path.dirname(shelf)
    const names = [...filesIn(shelf, name => /(^|\/)(\.git|node_modules)$/.test(name) || name === '.canon').map(name => `canon/${name}`), ...(isFolder(path.join(top, '.canon')) ? filesIn(path.join(top, '.canon')).map(name => `.canon/${name}`) : [])]
    const at = name => name.startsWith('canon/') ? path.join(shelf, name.slice(6)) : path.join(top, name)
    const config = name => !fs.existsSync(at(name)) ? path.join(shelf, '..', 'canon.json') : at(name)
    if (!names.includes('canon/canon.json') && read(config('canon/canon.json'))) names.push('canon/canon.json')
    const withoutPages = data => { if (!data) return data; const { pages, ...rest } = JSON.parse(data.toString('utf8')); return Buffer.from(JSON.stringify(rest)) }
    const raw = await fromTree({ names, read: async list => new Map(list.map(name => [name, name === 'canon/canon.json' ? withoutPages(read(config(name))) : read(at(name))]).filter(one => one[1])), rev: 'shelf', from: 'package' })
    // `pages` in canon.json says where they lie in the project, and here they are found already.
    raw.data = async name => read(at(name))
    return raw
  }
  async function source() {
    if (!checked) { checked = true; const known = about(); if (!(known.fetched && process.env.CANON_NO_FETCH)) await fetchNow() }
    const known = about()
    // Somebody else may have fetched meanwhile, such as a command that opened it beside the app.
    if (known.fetched !== seen) { seen = known.fetched; last = null }
    if (last) return last
    if (await hasGit() && fs.existsSync(path.join(folder, 'HEAD'))) {
      const at = await head()
      if (at) {
        last = await commitReader(git, at.rev, '')
        const files = last
        last.data = async one => { const data = await git.may(['cat-file', 'blob', `${at.rev}:${one}`], { raw: true }); return files.names.includes(one) ? data : null }
        last.data.many = async list => blobs(git, list.filter(one => files.names.includes(one)).map(one => [one, `${at.rev}:${one}`]))
        last.branch = at.branch; last.when = (await git.may(['log', '-1', '--format=%cI', at.rev]))?.trim() ?? null
      }
    } else if (isGitHub && !await hasGit()) last = await github().source().catch(error => { keep({ failed: now(), said: hidden(error.message), next: error.next }); return null })
    if (!last) last = await shelfSource()
    if (!last) {
      if (branch && !known.failed) throw new Refusal('not_found', `${address} has no branch ${branch}.`, `These are there: ${(await branches()).join(', ') || 'none'}.`)
      throw new Refusal('failed', `${address} couldn't be had. ${known.said ?? 'It has nothing in it.'}`, known.next)
    }
    last.looking = true
    return last
  }
  return { address, git, folder, source, fetch: () => { checked = true; return fetchNow(true) }, again: () => fetchNow(false), old, about, branches: async () => await hasGit() ? branches() : github().branches(), hub: async () => await hasGit() ? null : github(), forget() { last = null } }
}

/** Reading from GitHub without git. What was fetched for a change is kept, because it never changes. */
export function fromGitHub({ owner, repo, folder, branch, about, keep }) {
  const api = `https://api.github.com/repos/${owner}/${repo}`
  const stored = key => path.join(folder, 'github', `${hash(key)}.json`)
  const self = { usual: about().usual ?? null }
  async function get(url, lasts = false) {
    if (lasts) { const known = readText(stored(url)); if (known !== null) return JSON.parse(known) }
    const until = about().until
    if (until && Date.parse(until) > Date.now()) throw enough(until)
    let answer
    try { answer = await fetch(url, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': NAME }, signal: AbortSignal.timeout(30000) }) } catch (error) { throw new Refusal('failed', `GitHub couldn't be reached: ${error.cause?.message ?? error.message}`, 'Look whether this computer is online, and get the newest again.') }
    if ((answer.status === 403 || answer.status === 429) && answer.headers.get('x-ratelimit-remaining') === '0') { const at = new Date(Number(answer.headers.get('x-ratelimit-reset')) * 1000).toISOString(); keep({ until: at }); throw enough(at) }
    if (answer.status === 404) throw new Refusal('not_found', `GitHub knows no project ${owner}/${repo}, or it is private.`, 'Look whether the name is right. A private one can be had with `git`, which is signed in as you are.')
    if (!answer.ok) throw new Refusal('failed', `GitHub answered with ${answer.status}.`, 'Try it again in a while.')
    const value = await answer.json()
    if (lasts) writeWhole(stored(url), JSON.stringify(value), 0o600, 0o700)
    return value
  }
  const enough = at => new Refusal('failed', `GitHub has had enough for this hour. It goes on at ${new Date(at).toISOString().slice(11, 16)} UTC.`, 'What is here already is shown until then. With `git` on this computer there is no such limit.')
  async function raw(rev, name) {
    const key = `raw ${rev} ${name}`, file = path.join(folder, 'github', hash(key))
    const known = read(file)
    if (known) return known
    const answer = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/${rev}/${name.split('/').map(encodeURIComponent).join('/')}`, { headers: { 'User-Agent': NAME }, signal: AbortSignal.timeout(30000) })
    if (answer.status === 404) return null
    if (!answer.ok) throw new Refusal('failed', `GitHub answered with ${answer.status} for ${name}.`, 'Try it again in a while.')
    const data = Buffer.from(await answer.arrayBuffer())
    writeWhole(file, data, 0o600, 0o700)
    return data
  }
  const many = async (rev, names) => {
    const out = new Map(), todo = [...names]
    await Promise.all(Array.from({ length: 12 }, async () => { for (let name; (name = todo.shift()) !== undefined;) { const data = await raw(rev, name); if (data) out.set(name, data) } }))
    return out
  }
  self.fetch = async () => {
    self.usual = (await get(api)).default_branch
    const list = await get(`${api}/commits?sha=${encodeURIComponent(branch ?? self.usual)}&per_page=10`)
    keep({ head: list[0]?.sha, commits: list, usual: self.usual })
  }
  self.source = async () => {
    const { head, commits = [] } = about()
    if (!head) return null
    const tree = await get(`${api}/git/trees/${head}?recursive=1`, true)
    const names = tree.tree.filter(one => one.type === 'blob' && one.mode !== '120000').map(one => one.path)
    const source = await fromTree({ names, read: list => many(head, list), rev: head })
    source.data = name => names.includes(name) ? raw(head, name) : null
    source.when = commits[0]?.commit?.committer?.date ?? null
    source.branch = branch ?? self.usual
    if (tree.truncated) source.damaged.push('GitHub had too many files for one list, so some may be missing.')
    return source
  }
  // The names of the branches are asked for once with every fetch.
  self.branches = async () => { const { head, names } = about(); if (names?.head === head) return names.list; const list = (await get(`${api}/branches?per_page=100`)).map(one => one.name); keep({ names: { head, list } }); return list }
  /** The last ten changes, and more when somebody asks for them. */
  self.commits = async (page = 1) => page === 1 ? about().commits ?? [] : get(`${api}/commits?sha=${about().head}&per_page=10&page=${page}`, true)
  self.commit = sha => get(`${api}/commits/${sha}`, true)
  self.file = raw
  return self
}
export { addressOf, day, readJson }
