// Puts the package together that people install: `node pack.js FOLDER [EXAMPLE]` (canon/app/command.md, "The package").
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const VERSION = '2.3.1'
export const NAME = '@jkershaw/canon'
export const NEWEST = `npm install -g ${NAME}`
export const PARTS = ['verify', 'keeper', 'work', 'window', 'picture', 'workbench']
const here = path.dirname(fileURLToPath(import.meta.url)), LITTER = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini', '.git', 'node_modules'])
const isFolder = at => fs.statSync(at, { throwIfNoEntry: false })?.isDirectory() ?? false, isFile = at => fs.statSync(at, { throwIfNoEntry: false })?.isFile() ?? false
const LICENCE = `MIT License

Copyright (c) 2026 The Canon authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`
class Stop extends Error {}

/** All files below a folder, without what the computer or npm put there. */
function files(folder, way = '') {
  return fs.readdirSync(path.join(folder, way), { withFileTypes: true }).flatMap(one => LITTER.has(one.name) ? [] : one.isDirectory() ? files(folder, path.posix.join(way, one.name)) : one.isFile() ? [path.posix.join(way, one.name)] : [])
}
/** The files below a folder that a git repository gets, or null where there is no git to say it. */
function inGit(folder, name) {
  try { return execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', name], { cwd: folder, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 }).split('\0').filter(one => one && isFile(path.join(folder, one))) } catch { return null }
}
/** What of `.canon/` a git repository gets, where git itself can't be asked (canon/app/keeper/files.md). */
const KNOWN = /^(answers|matters|stocks|decide|decided|rounds)\.json$|^(stocks|again|light)\/|^builds\/[^/]+\/(job\.json|notes\.md)$/

/**
 * Which of these files are the pages: every page, what a page leads to or names, also a whole folder, and the finished
 * code that comes with a pack. Whatever else lies there stays behind.
 */
function pagesAmong(folder, names) {
  const there = names.filter(name => !/^\.canon\//.test(name) && name !== 'canon.json' && !name.split('/').some(part => LITTER.has(part))), pages = there.filter(name => name.endsWith('.md'))
  const named = new Set(), folders = new Set(pages.filter(name => /^packs\/[^/]+\.md$/.test(name)).map(name => `${name.slice(0, -3)}/`))
  for (const page of pages) for (const [, link, code] of fs.readFileSync(path.join(folder, page), 'utf8').matchAll(/\]\(([^)\s]+)\)|`([\w.-]+(?:\/[\w.-]+)*\/?)`/g)) {
    let to = (link ?? code).split('#')[0].split('?')[0]; try { to = decodeURIComponent(to) } catch {}
    if (!to || /^[a-z][a-z0-9+.-]*:|^\//i.test(to)) continue
    const at = path.posix.join(path.posix.dirname(page), to).replace(/\/$/, '')
    named.add(at)
    // A folder that holds pages of its own is no more than the place where they lie.
    if (at !== '.' && !pages.some(name => name.startsWith(`${at}/`))) folders.add(`${at}/`)
  }
  return there.filter(name => name.endsWith('.md') || named.has(name) || [...folders].some(one => name.startsWith(one)))
}

/** The nearest project above this part, or null. */
function projectAbove() {
  for (let at = path.dirname(here); ; at = path.dirname(at)) { if (isFolder(path.join(at, 'canon'))) return at; if (at === path.dirname(at)) return null }
}
/** Where its pages lie, as its canon.json says, and what else that file holds (canon/app/keeper/files.md). */
function pagesOf(top) {
  const folder = path.join(top, 'canon'), file = path.join(folder, 'canon.json')
  let config = {}
  if (isFile(file)) { try { config = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { config = null } }
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Stop(`${file} can't be read. Nothing was put together.\nIt has to be one JSON object.`)
  const way = path.posix.normalize(String(config.pages ?? '.')).replace(/\/$/, '')
  if (way === '..' || way.startsWith('../') || path.isAbsolute(way)) throw new Stop(`${file} names pages outside canon/. Nothing was put together.\nName a folder inside it.`)
  const pages = way === '.' ? 'canon' : `canon/${way}`
  if (!isFolder(path.join(top, pages, 'packs'))) throw new Stop(`Canon's own pages are missing: there are no packs in ${path.join(top, pages)}. Nothing was put together.\nRun this from the place where Canon was built.`)
  for (const key of ['pages', 'made', 'workers', 'tests', 'start', 'data']) delete config[key]
  return { pages, config }
}

export function pack(folder, example) {
  const to = path.resolve(folder), beside = name => path.join(here, '..', name)
  const missing = PARTS.filter(name => !isFolder(beside(name)) || !files(beside(name)).length)
  if (missing.length) throw new Stop(`${missing.length === 1 ? 'This part is' : 'These parts are'} missing beside this one: ${missing.join(', ')}. Nothing was put together.\nHave ${missing.length === 1 ? 'it' : 'them'} built first.`)
  const top = projectAbove()
  if (!top) throw new Stop('Canon\'s own pages are missing: there is no project with a canon/ above this part. Nothing was put together.\nRun this from the place where Canon was built.')
  const own = pagesOf(top)
  const show = example === undefined ? null : path.resolve(example)
  if (show && !isFile(path.join(show, 'project.json'))) throw new Stop(`There is no copy to show in ${example}. Nothing was put together.\nWrite one with \`canon share ${example}\`.`)
  if (isFile(to)) throw new Stop(`${folder} is a file. Nothing was put together.\nName a folder.`)
  if (isFolder(to) && fs.readdirSync(to).length && (() => { try { return JSON.parse(fs.readFileSync(path.join(to, 'package.json'), 'utf8')).name !== NAME } catch { return true } })()) throw new Stop(`There is something else in ${folder} already, so nothing was put there.\nName an empty folder, or one that is new.`)
  const inside = (outer, inner) => { const way = path.relative(outer, inner); return !way || (!way.startsWith('..') && !path.isAbsolute(way)) }
  for (const one of [here, ...PARTS.map(beside), path.join(top, 'canon'), path.join(top, '.canon'), ...(show ? [show] : [])]) if (inside(one, to) || inside(to, one)) throw new Stop(`${folder} and ${one} lie in each other. Nothing was put together.\nName a folder of its own.`)

  // Everything is put together beside it first, so that nothing is there half.
  const draft = `${to}.${process.pid}.tmp`
  const copy = (from, way, names) => { for (const name of names) { const goal = path.join(draft, way, name); fs.mkdirSync(path.dirname(goal), { recursive: true }); fs.copyFileSync(path.join(from, name), goal) } }
  try {
    for (const name of PARTS) copy(beside(name), name, files(beside(name)))
    copy(here, 'app', files(here).filter(name => !/^(NOTES\.md|decided\.jsonl|ideas\.jsonl)$/.test(name)))
    // Only the pages, which in the package lie in canon/ itself.
    const from = path.join(top, own.pages)
    copy(from, 'canon', pagesAmong(from, inGit(top, own.pages)?.map(name => name.slice(own.pages.length + 1)) ?? files(from)))
    fs.mkdirSync(path.join(draft, 'canon'), { recursive: true }); fs.writeFileSync(path.join(draft, 'canon', 'canon.json'), JSON.stringify(own.config, null, 2) + '\n')
    const known = path.join(top, '.canon')
    if (isFolder(known)) copy(known, 'canon/.canon', (inGit(top, '.canon')?.map(name => name.slice('.canon/'.length)) ?? files(known)).filter(name => KNOWN.test(name)))
    if (show) copy(show, 'example', files(show))
    fs.writeFileSync(path.join(draft, 'LICENSE'), LICENCE)
    fs.writeFileSync(path.join(draft, 'package.json'), JSON.stringify({
      name: NAME, version: VERSION, description: 'Write down what you want, have an AI build it, and see which lines are true.', license: 'MIT', author: 'The Canon authors', type: 'module', engines: { node: '>=22' }, bin: { canon: 'app/canon.js' },
      repository: { type: 'git', url: 'git+https://github.com/JKershaw/canon.git' }, homepage: 'https://www.jkershaw.com/canon/',
      files: ['app/', 'canon/', ...(show ? ['example/'] : []), ...PARTS.map(name => `${name}/`)].sort(),
    }, null, 2) + '\n')
    fs.chmodSync(path.join(draft, 'app', 'canon.js'), 0o755)
    fs.rmSync(to, { recursive: true, force: true }); fs.renameSync(draft, to)
  } finally { fs.rmSync(draft, { recursive: true, force: true }) }
  return { folder: to, files: files(to).length, version: VERSION, example: Boolean(show) }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const given = process.argv.slice(2)
  if (!given.length || given.length > 2 || given.some(one => one.startsWith('-'))) { console.error(`node pack.js FOLDER [EXAMPLE] puts the package ${NAME} into FOLDER.\nEXAMPLE is a folder with a copy to show, as \`canon share\` writes it.`); process.exitCode = given.includes('--help') ? 0 : 2 } else try {
    const { folder, files, version, example } = pack(...given)
    console.log(`${NAME} ${version} is in ${folder}, with ${files} files${example ? ' and the example' : ''}.\nTo install it: npm install -g ${/\s/.test(folder) ? JSON.stringify(folder) : folder}`)
  } catch (error) { console.error(error instanceof Stop ? error.message : `It couldn't be put together: ${error.message}\nLook whether there is room, and whether the folder can be written into.`); process.exitCode = 1 }
}
