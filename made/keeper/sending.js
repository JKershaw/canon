// Getting the newest from git, and sending what is here to a branch of its own (canon/app/command.md). Nothing is ever
// forced, nothing from the repository is run, and nothing is done that would lose what is only here.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Refusal, listed, many, words } from './util.js'
import { hidden } from './git.js'
import { differences } from './history.js'

async function repository(core) {
  const { git } = core, top = await git.may(['rev-parse', '--show-toplevel'])
  if (top === null) throw new Refusal('not_found', 'This project isn\'t kept in git.', 'Keep it in git first, with `git init`, and name where it is kept with `git remote add origin ADDRESS`.')
  const branch = (await git.may(['symbolic-ref', '--quiet', '--short', 'HEAD']))?.trim() || null, remotes = (await git.run(['remote'])).split('\n').filter(Boolean)
  const own = branch && (await git.may(['config', `branch.${branch}.remote`]))?.trim(), remote = remotes.includes(own) ? own : remotes.includes('origin') ? 'origin' : remotes.length === 1 ? remotes[0] : null
  if (!remote) throw new Refusal('not_found', 'git has no place where this project is kept, apart from this folder.', 'Name one with `git remote add origin ADDRESS`.')
  return { git, root: top.replace(/\n$/, ''), branch, remote, prefix: (await git.run(['rev-parse', '--show-prefix'])).replace(/\n$/, '') }
}
const one = async (git, rev) => (await git.may(['rev-parse', '--verify', '--quiet', rev]))?.trim() || null

export async function bring(core) {
  const { git, root, branch, remote } = await repository(core), before = await core.current()
  if (!branch) throw new Refusal('failed', 'No branch is checked out here, so it isn\'t clear what the newest is. Nothing was changed.', 'Check one out with `git switch NAME`.')
  await git.run(['fetch', '--quiet', '--no-recurse-submodules', remote], { minutes: 20 })
  const merge = (await git.may(['config', `branch.${branch}.merge`]))?.trim().replace(/^refs\/heads\//, '') || branch
  const from = await one(git, 'HEAD^{commit}'), to = await one(git, `refs/remotes/${remote}/${merge}^{commit}`)
  if (!from || !to) throw new Refusal('not_found', `There is no branch ${merge} to bring from at ${remote}. Nothing was changed.`, 'Look at where it is kept with `git remote -v` and `git branch -a`.')
  if (from === to || await git.may(['merge-base', '--is-ancestor', to, from]) !== null) return { pages: [], lines: [], parts: [], says: 'This is the newest already.' }
  const only = (await git.run(['log', '--format=%h %s', `${to}..${from}`])).split('\n').filter(Boolean)
  const coming = (await git.run(['diff', '--name-only', '--no-renames', '-z', from, to])).split('\0').filter(Boolean)
  const known = new Set((await git.run(['ls-tree', '-r', '--name-only', '--full-tree', '-z', from])).split('\0'))
  const dirty = (await git.run(['status', '--porcelain', '-z', '--untracked-files=all', '--no-renames'])).split('\0').filter(Boolean).map(row => row.slice(3))
  // What is only ignored here would be written over without a word.
  for (const name of coming) if (!known.has(name) && !dirty.includes(name) && fs.existsSync(path.join(root, name))) dirty.push(name)
  const lost = [], same = []
  for (const name of dirty) {
    const file = path.join(root, name), there = fs.lstatSync(file, { throwIfNoEntry: false })
    const now = there?.isFile() ? (await git.run(['hash-object', '--no-filters', '--', file])).trim() : there ? 'other' : null
    if (coming.includes(name) && now !== 'other' && now === await one(git, `${to}:${name}`)) same.push(name); else lost.push(name)
  }
  if (only.length || lost.length) throw new Refusal('changed', `Something here isn't kept yet, so nothing was changed. It is ${[lost.length && `${lost.length === 1 ? 'this file' : 'these files'}: ${listed(lost.slice(0, 20))}${lost.length > 20 ? ` and ${lost.length - 20} more` : ''}`, only.length && `${only.length === 1 ? 'this commit, which is' : 'these commits, which are'} only here: ${listed(only.slice(0, 10))}`].filter(Boolean).join('; and ')}.`, only.length ? 'Commit what you want to keep, and bring the two together with git.' : 'Send it, commit it, or throw it away with git. Then bring the newest again.', { files: lost, commits: only })
  // What is here already as it is coming makes way, and is put back if git refuses after all.
  const saved = same.map(name => { const file = path.join(root, name); return [name, fs.existsSync(file) ? fs.readFileSync(file) : null] })
  try {
    for (const name of same) { if (known.has(name)) await git.run(['checkout', '--quiet', from, '--', `:(top,literal)${name}`]); else { await git.may(['rm', '--cached', '--quiet', '--ignore-unmatch', '--', `:(top,literal)${name}`]); fs.rmSync(path.join(root, name), { force: true }) } }
    await git.run(['merge', '--ff-only', '--no-overwrite-ignore', '--no-autostash', '--quiet', to])
  } catch (error) {
    for (const [name, data] of saved) { const file = path.join(root, name); if (data === null) fs.rmSync(file, { force: true }); else { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data) } }
    throw error
  }
  core.words.forget()
  const after = await core.current(), pages = [], lines = []
  for (const id of new Set([...before.d.pages.keys(), ...after.d.pages.keys()])) {
    const was = before.d.pages.get(id)?.text ?? null, is = after.d.pages.get(id)?.text ?? null
    if (was === is) continue
    pages.push(id); for (const row of differences(was, is)) lines.push({ page: id, line: after.d.pages.get(id)?.lines.find(line => line.text === row.is)?.number ?? null, ...row })
  }
  await core.poke()
  return { pages: pages.sort(), lines, parts: after.s.parts.filter(part => part.state === 'changed').map(part => part.name) }
}

/** What looks like a key or a password. The value itself is never shown. */
const SECRETS = [
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY( BLOCK)?-----/], ['an AWS access key', /\b(AKIA|ASIA)[0-9A-Z]{16}\b/], ['a GitHub token', /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})/],
  ['an API key', /\bsk-(ant-|proj-)?(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{24,}/], ['a Slack token', /\bxox[abprs]-\d[A-Za-z0-9-]{10,}/], ['a Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/], ['a Stripe key', /\b[rs]k_live_[0-9A-Za-z]{20,}/], ['an npm token', /\bnpm_[A-Za-z0-9]{36}\b/],
  ['a password in an address', /\b[a-z][a-z0-9+.-]*:\/\/[^/\s:@'"`<>{}$]+:(?!(password|pass|secret|xxx+|\*+)@)[^/\s@'"`<>{}$*]{6,}@/i],
  ['a password or a key', /(password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)["']?\s*[:=]\s*(["'`])(?!.*(example|placeholder|changeme|your[_ -]|dummy|test|xxx|\*\*\*|\.\.\.|…|\$\{|<))(?=[^"'`\s]*[0-9!@#%^&*+=])[^"'`\s]{8,}\2/i],
]
const SETTINGS = /(^|\/)(\.env(\.[\w-]+)?|[^/]*\.(env|ini|properties|toml|ya?ml|cfg|conf))$/i, BARE = /^\s*(export\s+)?[\w.-]*(password|passwd|secret|api[_-]?key|token)[\w.-]*\s*[:=]\s*(?!["'$<{]|.*(example|changeme|your|xxx))[^\s#]{8,}\s*$/i
export function secretsIn(name, text) {
  const found = []
  text.split(/\r\n|\n|\r/).forEach((row, i) => { const hit = SECRETS.find(([, test]) => test.test(row)) ?? (SETTINGS.test(name) && !/\.(example|sample)$/i.test(name) && BARE.test(row) ? ['a password or a key'] : null); if (hit) found.push(`${name}, line ${i + 1}: ${hit[0]}`) })
  return found
}

export async function send(core, { what } = {}) {
  if (!words(what)) throw new Refusal('bad_input', 'It wasn\'t said what this is.', 'Say in a few words what has changed.')
  const { git, remote, prefix } = await repository(core), { d } = await core.current(), folders = ['canon', d.settings.made, '.canon']
  await git.run(['fetch', '--quiet', '--no-recurse-submodules', remote], { minutes: 20 })
  const usual = /^ref: refs\/heads\/(\S+)\tHEAD/m.exec(await git.may(['ls-remote', '--symref', remote, 'HEAD']) ?? '')?.[1] ?? null
  // It stands on what the other side has already, so that no commit that is only here goes along.
  const head = await one(git, 'HEAD^{commit}')
  let base = null
  if (head) {
    if ((await git.run(['for-each-ref', '--contains', head, `refs/remotes/${remote}`])).trim()) base = head
    else for (const name of [usual, 'main', 'master']) if (name && !base) base = (await git.may(['merge-base', head, `refs/remotes/${remote}/${name}`]))?.trim() || null
  }
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-send-'))
  try {
    const env = { GIT_INDEX_FILE: path.join(temp, 'index') }, run = (args, more = {}) => git.run(args, { env, ...more })
    await run(['read-tree', ...(base ? [base] : ['--empty'])])
    const spec = name => `:(top,literal)${prefix}${name}`, taken = []
    const inIndex = async name => (await run(['ls-files', '-z', '--', spec(name)])).length > 0
    for (const name of folders) {
      const has = await inIndex(name)
      if (!fs.existsSync(core.at(name)) && !has) continue
      const out = await git.may(['check-ignore', '-q', '--', name]) !== null
      if (out && !has) continue
      await run(['add', out ? '-u' : '-A', '--', spec(name)]); taken.push(name)
    }
    if (!taken.length) throw new Refusal('nothing', 'There is nothing here to send.', 'Write a page first.')
    // What .gitignore names stays as the other side has it.
    for (const name of (await run(['ls-files', '-c', '-i', '--exclude-standard', '-z', '--full-name', '--', ...taken.map(spec)])).split('\0').filter(Boolean)) {
      const old = base ? (await git.run(['ls-tree', base, '--', `:(top,literal)${name}`])).split(/\s+/) : []
      // It takes paths as they are seen from this folder.
      if (old[2]) await run(['update-index', '--add', '--cacheinfo', `${old[0]},${old[2]},${name}`]); else await run(['update-index', '--force-remove', '--', name.slice(prefix.length)])
    }
    const entries = (await run(['ls-files', '-s', '-z', '--full-name', '--', ...taken.map(spec)])).split('\0').filter(Boolean).map(row => ({ mode: row.slice(0, 6), id: row.split(' ')[1], name: row.slice(row.indexOf('\t') + 1) }))
    const nested = entries.find(one => one.mode === '160000')
    if (nested) throw new Refusal('failed', `${nested.name} is a git repository of its own, so its files can't go along. Nothing was sent.`, 'Take its .git folder away, or name it in .gitignore.')
    const found = secretsIn('The words of the commit', what)
    for (const { id, name } of entries) {
      if (/(^|\/)(id_(rsa|dsa|ecdsa|ed25519)|\.netrc)$/.test(name)) found.push(`${name}: a file that holds a key or a password`)
      found.push(...secretsIn(name, (await run(['cat-file', 'blob', id], { raw: true })).toString('latin1')))
    }
    if (found.length) throw new Refusal('failed', `Nothing was sent, because something in it looks like a key or a password: ${found.slice(0, 20).join('; ')}${found.length > 20 ? `; and ${found.length - 20} more` : ''}.`, 'Take it out of the file, or name the file in .gitignore. Then send it again.', { found })
    const tree = (await run(['write-tree'])).trim()
    if (base && tree === (await git.run(['rev-parse', `${base}^{tree}`])).trim()) throw new Refusal('nothing', `Everything here is at ${remote} already.`, 'There is nothing to send.')
    const commit = (await git.run(['commit-tree', tree, ...(base ? ['-p', base] : []), '-F', '-'], { input: what.trim() + '\n' })).trim()
    const pad = n => String(n).padStart(2, '0'), t = new Date(), words_ = what.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
    let branch = `canon/${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}-${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}${words_ ? '-' + words_ : ''}`
    if (branch === usual) branch += '-proposed'
    await git.run(['push', '--quiet', remote, `${commit}:refs/heads/${branch}`], { minutes: 20 })
    const n = folder => entries.filter(one => one.name.startsWith(`${prefix}${folder}/`)).length
    const holds = [[n('canon'), 'of the pages'], [n(d.settings.made), 'of what was built'], [n('.canon'), 'of what is known about it']].filter(one => one[0]).map(([count, of]) => `${many(count, 'file')} ${of}`)
    return { branch, holds, address: hidden((await git.run(['remote', 'get-url', remote])).trim()), commit, usual }
  } finally { fs.rmSync(temp, { recursive: true, force: true }) }
}
