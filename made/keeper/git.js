// The `git` of this computer, used so that nothing in a repository can start a program, and so that it never asks anybody.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { Refusal } from './util.js'

const clean = () => {
  const env = { ...process.env, LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '', SSH_ASKPASS: '', SSH_ASKPASS_REQUIRE: 'never', GCM_INTERACTIVE: 'never', GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_PAGER: 'cat' }
  for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_EXTERNAL_DIFF', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT', 'GIT_EDITOR', 'GIT_PROXY_COMMAND', 'GIT_NAMESPACE', 'GIT_CEILING_DIRECTORIES']) delete env[name]
  env.GIT_SSH_COMMAND = `${process.env.GIT_SSH_COMMAND || sshOf || 'ssh'} -o BatchMode=yes -o ConnectTimeout=15`
  return env
}
/** What the person themselves has set, and not a project. */
let sshOf = null, asked = null
const helpersOf = []
const personal = () => (asked ??= (async () => {
  for (const scope of ['--system', '--global']) {
    const get = (...args) => start(['config', scope, ...args], {}).catch(() => '')
    sshOf = (await get('--get', 'core.sshCommand')).trim() || sshOf
    helpersOf.push(...(await get('--get-all', 'credential.helper')).split('\n').filter(Boolean))
  }
})())
const helpers = async () => { await personal(); return [...new Set(helpersOf)] }
const SAFE = ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', '-c', 'core.quotepath=off', '-c', 'core.pager=cat', '-c', 'core.editor=false', '-c', 'diff.external=', '-c', 'log.showSignature=false', '-c', 'protocol.ext.allow=never', '-c', 'protocol.file.allow=user', '-c', 'submodule.recurse=false', '-c', 'gc.auto=0', '-c', 'maintenance.auto=false', '-c', 'credential.interactive=false']

/** A password or a token can also stand behind the `?` or the `#` of an address. */
export const IN_QUERY = /([?&#;][\w.%+-]*(?:token|passw|pwd|secret|key|auth|sig|credential)[\w.%+-]*=)[^&#;\s'"]+/gi
/** A password in an address is never shown. */
// A password may hold `/` or `@`, so with one everything up to the last `@` goes. The last kind is an address with nothing before its `//`.
export const hidden = text => String(text)
  .replace(/([a-z][a-z0-9+.-]*:\/{1,2})(?:[^\s/@:'"]*:[^\s'"]*@|[^\s/'"]*@)/gi, '$1')
  .replace(/(^|[\s'"(])[^\s/@:'"]+:[^\s'"]*@(?=[\w.-]+(?:[:/'"\s]|$))/g, '$1')
  .replace(IN_QUERY, '$1…')

function start(args, { cwd, input, raw, env, minutes = 2 } = {}) {
  return new Promise((done, fail) => {
    const child = spawn('git', args, { cwd, env: { ...clean(), ...env }, stdio: ['pipe', 'pipe', 'pipe'] })
    const out = [], err = []
    const timer = setTimeout(() => child.kill('SIGKILL'), minutes * 60000)
    timer.unref?.()
    child.on('error', error => { clearTimeout(timer); fail(Object.assign(new Refusal('not_found', error.code === 'ENOENT' ? 'There is no `git` on this computer.' : `git couldn't be started: ${error.message}`, 'Install git from https://git-scm.com. A folder works without it.'), { nogit: true })) })
    child.stdout.on('data', data => out.push(data)); child.stderr.on('data', data => err.push(data))
    child.stdin.on('error', () => {})
    child.stdin.end(input ?? '')
    child.on('close', code => {
      clearTimeout(timer)
      if (code === 0) return done(raw ? Buffer.concat(out) : Buffer.concat(out).toString('utf8'))
      const said = hidden(Buffer.concat(err).toString('utf8')).trim().split('\n').filter(Boolean)
      fail(new Refusal('failed', `git said: ${said.find(row => /^(fatal|error):/.test(row)) ?? said.at(-1) ?? `it ended with ${code ?? 'no answer in time'}`}`, 'Look at it with `git status` in that folder.', { said: said.join('\n') }))
    })
  })
}
let known
/** Whether there is a git that can do what is needed here. */
export const hasGit = () => (known ??= start(['--version'], {}).then(said => { const [, a, b] = /(\d+)\.(\d+)/.exec(said) ?? []; return Number(a) > 2 || (Number(a) === 2 && Number(b) >= 25) }, () => false))

/** The settings of a repository that name a program, each with nothing in its place. */
const RISKY = /^(filter\..*\.(clean|smudge|process|required)|diff\..*\.(command|textconv)|merge\..*\.driver|credential(\..*)?\.helper|gpg(\..*)?\.program|core\.(sshcommand|gitproxy|askpass|editor|alternaterefscommand)|remote\..*\.(uploadpack|receivepack|proxy|vcs)|http(\..*)?\.proxy|uploadpack\.packobjectshook|interactive\.difffilter|url\..*\.(insteadof|pushinsteadof)|include\.path|includeif\..*\.path|protocol(\..*)?\.allow|trailer\..*\.(cmd|command)|sequence\.editor|alias\..*)$/i

/** git in one folder. `run` refuses with what git said, `may` gives null instead. */
export function gitIn(cwd, { bare = false } = {}) {
  let own = null
  const guarded = () => (own ??= (async () => {
    const out = []
    try {
      const names = (await start([...SAFE, 'config', '--local', '--includes', '--list', '-z', '--name-only'], { cwd })).split('\0')
      for (const name of new Set(names)) if (RISKY.test(name)) {
        if (/^filter\..*\.required$/i.test(name)) out.push('-c', `${name}=false`)
        else if (/^remote\..*\.uploadpack$/i.test(name)) out.push('-c', `${name}=git-upload-pack`)
        else if (/^remote\..*\.receivepack$/i.test(name)) out.push('-c', `${name}=git-receive-pack`)
        else if (/^core\.sshcommand$/i.test(name)) continue // GIT_SSH_COMMAND goes before it.
        else if (/^(include|includeif|url|alias|protocol)/i.test(name)) continue
        else out.push('-c', `${name}=`)
        // An empty helper takes away all others too, so those of the person are named again.
        if (/^credential\..*helper$/i.test(name)) for (const one of await helpers()) out.push('-c', `credential.helper=${one}`)
      }
    } catch {}
    return out
  })())
  const run = async (args, options = {}) => (await personal(), start([...SAFE, ...(bare ? [] : await guarded()), ...args], { cwd, ...options }))
  return { cwd, run, may: (args, options) => run(args, options).catch(error => { if (error.nogit) return null; return null }) }
}

/** The files of one commit below `prefix`: { names, read(names) }. Nothing is put on the disk. */
export async function treeOf(git, rev, prefix = '') {
  const listed = (await git.run(['ls-tree', '-r', '-z', '--full-tree', rev, ...(prefix ? ['--', prefix] : [])])).split('\0').filter(Boolean)
  const files = new Map()
  for (const row of listed) {
    const [, mode, type, id, name] = /^(\d+) (\w+) ([0-9a-f]+)\t([\s\S]+)$/.exec(row) ?? []
    // Links and other repositories aren't followed.
    if (type === 'blob' && mode !== '120000' && name.startsWith(prefix)) files.set(name.slice(prefix.length), id)
  }
  return { names: [...files.keys()], id: name => files.get(name) ?? null, read: names => blobs(git, names.map(name => [name, files.get(name)]).filter(one => one[1])) }
}
/** The contents of many objects at once: Map of name to Buffer. */
export async function blobs(git, wanted) {
  const out = new Map()
  if (!wanted.length) return out
  const data = await git.run(['cat-file', '--batch'], { input: wanted.map(one => one[1]).join('\n') + '\n', raw: true })
  let at = 0
  for (const [name] of wanted) {
    const end = data.indexOf(10, at), [, type, size] = data.subarray(at, end).toString().split(' ')
    if (type !== 'blob') { at = end + 1; continue }
    out.set(name, data.subarray(end + 1, end + 1 + Number(size)))
    at = end + 1 + Number(size) + 1
  }
  return out
}

/** An address as it is kept: with no password, and only of the two kinds that are taken. Null if it isn't one. */
export function addressOf(given) {
  const said = String(given).trim()
  if (/^[A-Za-z0-9][\w.-]*\/[A-Za-z0-9_.][\w.-]*$/.test(said) && !said.includes('..')) return `https://github.com/${said.replace(/\.git$/, '')}`
  if (/^git@[\w.-]+:[^\s]+$/.test(said)) return said.replace(/\.git\/?$/, '').replace(/\/+$/, '')
  if (/^https:\/\//i.test(said)) {
    try { const url = new URL(said); url.username = ''; url.password = ''; url.hash = ''; url.search = ''; return url.href.replace(/\/+$/, '').replace(/\.git$/, '') } catch { return null }
  }
  return null
}
/**
 * What git has, as a text that is another one as soon as a branch, a ref or a HEAD is, or history was fetched. No git is
 * started for it. Null if there is no repository.
 */
export function stampOf(cwd, { bare = false } = {}) {
  const stat = file => { try { return fs.statSync(file) } catch { return null } }
  const text = file => { try { return fs.readFileSync(file, 'utf8').trim() } catch { return null } }
  const names = (folder, recursive = false) => { try { return fs.readdirSync(folder, { recursive }).sort() } catch { return [] } }
  let dir = bare ? cwd : null
  for (let at = path.resolve(cwd); !dir; at = path.dirname(at)) {
    const one = path.join(at, '.git'), is = stat(one)
    if (is?.isDirectory()) dir = one
    else if (is) { const to = /^gitdir: (.+)$/.exec(text(one) ?? '')?.[1]; dir = to ? path.resolve(at, to) : one }
    else if (at === path.dirname(at)) return null
  }
  if (!stat(path.join(dir, 'HEAD'))) return null
  const common = path.resolve(dir, text(path.join(dir, 'commondir')) ?? '.')
  const files = [path.join(dir, 'HEAD'), ...['HEAD', 'packed-refs', 'shallow', 'objects/pack'].map(name => path.join(common, name))]
  for (const folder of ['refs', 'reftable']) for (const name of names(path.join(common, folder), true)) files.push(path.join(common, folder, name))
  for (const name of names(path.join(common, 'worktrees'))) files.push(path.join(common, 'worktrees', name, 'HEAD'))
  return files.map(file => { const is = stat(file); return is ? `${file} ${is.ino} ${is.size} ${is.mtimeMs}` : '' }).filter(Boolean).join('\n')
}
export const temporary = () => path.join(os.tmpdir())
