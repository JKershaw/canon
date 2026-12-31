// Software that was there already (canon/app/keeper/own.md): what somebody brought along, and where it lies.
// It is only ever read here.
import fs from 'node:fs'
import path from 'node:path'
import { Refusal, hash, inside, isObject, LITTER, byBytes } from './util.js'
import { ignores, isFolder } from './store.js'

/** A readme, a licence or another page of text is no software. */
const TEXT = /(^|\/)((readme|licen[cs]e|copying|notice|changelog|contributing|code_of_conduct|security|authors|claude|agents)([._-][^/]*)?|[^/]*\.(md|markdown|mdx|txt|rst|adoc|org))$/i
const RUNS = /\.(html?|m?js|cjs|jsx|tsx?|py|rb|rs|go|java|kt|swift|c|cc|cpp|cs|php|pl|sh|ps1|lua|ex|exs|clj|scala|dart|vue|svelte)$/i
const MOST = 20000
const TESTS = /^(tests?|specs?|__tests__)$/i

/** The commands in canon.json that can name a file. `start` isn't one: it starts the software itself, so what it names is the software. */
function commands(config) {
  const of = one => typeof one === 'string' ? one : isObject(one) ? one.command : null
  const workers = isObject(config.workers) ? config.workers : {}
  return [config.tests, of(config.tickets), ...Object.values(workers).flatMap(one => Array.isArray(one) ? one : [one]).map(of)].filter(one => typeof one === 'string')
}
/** Whether a command names a file, as a function of its path in the project. A folder of tests, or one written as a path, stands for its files. */
function namedBy(place, list, meant) {
  const files = new Set(), folders = [], patterns = []
  let real = place
  try { real = fs.realpathSync(place) } catch {}
  for (const command of list) {
    const words = [...command.matchAll(/"([^"]*)"|'([^']*)'|([^\s;&|()<>="']+)/g)].map(hit => hit[1] ?? hit[2] ?? hit[3])
    for (let i = 0; i < words.length; i++) {
      // The first word is a program of the computer unless it is a path.
      let word = words[i].replace(/\\/g, '/')
      if (!word || word.startsWith('-') || word.startsWith('$') || (i === 0 && !word.includes('/'))) continue
      const module = words[i - 1] === '-m' && /^\w+(\.\w+)+$/.test(word)
      if (module) word = `${word.replace(/\./g, '/')}.py`
      if (path.isAbsolute(word)) word = path.relative(inside(place, word) ? place : real, word).split(path.sep).join('/')
      const slash = word.includes('/')
      word = path.posix.normalize(word).replace(/\/+$/, '')
      if (word === '.' || word === '..' || word.startsWith('../')) continue
      if (/[*?]/.test(word)) patterns.push(new RegExp(`^${word.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?|\*|\?/g, one => one.startsWith('**') ? '.*' : one === '*' ? '[^/]*' : '[^/]')}$`))
      else if (!isFolder(path.join(place, word))) files.add(word.toLowerCase())
      // Never the folder in which the software is meant to lie, or one around it.
      else if ((slash || TESTS.test(word)) && !meant.some(one => one === word || one.startsWith(`${word}/`))) folders.push(`${word.toLowerCase()}/`)
    }
  }
  return name => files.has(name.toLowerCase()) || folders.some(one => name.toLowerCase().startsWith(one)) || patterns.some(one => one.test(name))
}
/** Every file below `from` that could be software or go with it: no dot files, nothing that git leaves out, none of the app's. */
function walk(place, from, away, ignored, named) {
  const out = []
  const go = sub => {
    if (out.length >= MOST) return
    let names
    try { names = fs.readdirSync(path.join(place, sub), { withFileTypes: true }) } catch { return }
    for (const one of names.sort((a, b) => byBytes(a.name, b.name))) {
      const name = sub ? `${sub}/${one.name}` : one.name
      if (one.name.startsWith('.') || one.name === 'node_modules' || LITTER.test(name) || away.includes(name.toLowerCase())) continue
      if (one.isDirectory()) { if (!ignored(`${name}/-`)) go(name) } else if (one.isFile() && !ignored(name) && !named(name) && out.length < MOST) out.push(name)
    }
  }
  go(from === '.' ? '' : from)
  return out
}

/** `own` in canon.json, as a folder inside the project or `.`, or null. */
export function ownNamed(place, config) {
  const value = config.own
  if (value === undefined || value === null) return null
  const wrong = () => new Refusal('bad_input', `\`own\` in canon.json names "${value}", which isn't a folder inside this one where software of one's own can lie.`, 'Mend it in canon/canon.json.')
  if (typeof value !== 'string' || !value.trim() || path.isAbsolute(value) || /^[a-z]:/i.test(value)) throw wrong()
  const name = path.posix.normalize(value.replace(/\\/g, '/')).replace(/\/+$/, '') || '.'
  if (name === '..' || name.startsWith('../') || ['canon', '.canon', '.git'].includes(name.split('/')[0].toLowerCase())) throw wrong()
  try { if (!inside(fs.realpathSync(place), fs.realpathSync(path.join(place, name)))) throw wrong() } catch (error) { if (error instanceof Refusal) throw error }
  return name
}

/**
 * Where the software of each part lies: { PART: { at, files, all } }, or `choose` with the folders that could be meant.
 * `files` are what it is, and `all` what goes along when it is copied. A part without software isn't in it.
 */
export function softwareOf(place, d) {
  const out = {}
  // One sentence says too little to hold anything against it.
  if (!d.first || d.parts.reduce((sum, part) => sum + part.lines.length, 0) <= 1) return out
  const named = ownNamed(place, d.raw.config), ignored = ignores(place), away = ['canon', d.settings.data.toLowerCase()]
  // What the app has put somewhere is nobody's own.
  if (d.raw.jobs.some(job => job.kind === 'build' && job.worker != null && !job.own)) away.push(d.settings.made.toLowerCase())
  const byCommand = namedBy(place, commands(d.raw.config), [d.settings.made, ...(named && named !== '.' ? [named] : [])])
  const under = (at, names = walk(place, at, away, ignored, byCommand)) => {
    const all = at === '.' ? names : names.map(name => name.slice(at.length + 1)), files = all.filter(name => !TEXT.test(name))
    return files.length ? { at, files, all } : null
  }
  if (d.cut) {
    for (const part of d.parts) {
      if (part.name === '*') continue
      // What is in use of a docked part is looked at beside the new one, and never tried as if nobody had held it against the pages.
      if (d.raw.files?.get(`canon/docking/${part.name}/docked.json`) != null) continue
      const sub = path.posix.relative(d.settings.made, d.folderOf(part.name))
      for (const base of named ? [named] : [d.settings.made, '.']) {
        const at = path.posix.join(base, sub)
        const found = at !== '.' && isFolder(path.join(place, at)) ? under(at) : null
        if (found) { out[part.name] = found; break }
      }
    }
    return out
  }
  const part = d.parts[0].name
  let found = null
  if (named) found = under(named)
  else if (isFolder(path.join(place, d.settings.made)) && (found = under(d.settings.made))) {}
  else {
    const names = walk(place, '.', away, ignored, byCommand).filter(name => !name.startsWith(d.settings.made + '/')), software = names.filter(name => !TEXT.test(name))
    if (software.some(name => !name.includes('/'))) found = under('.', names)
    else {
      let tops = [...new Set(software.map(name => name.split('/')[0]))]
      // What only shows something, and tests, aren't meant while something else could be.
      for (const keep of [top => software.some(name => name.startsWith(top + '/') && RUNS.test(name)), top => !/^(tests?|specs?|__tests__|docs?|examples?)$/i.test(top)]) { const left = tops.filter(keep); if (left.length) tops = left }
      if (tops.length === 1) found = under(tops[0])
      else if (tops.length > 1) found = { at: null, files: [], all: [], choose: tops }
    }
  }
  if (found) out[part] = found
  return out
}

/** The files of a copy of it, each with its hash, as `made_from` and `files` count them. */
export const printsOf = (folder, names) => names.filter(name => path.posix.basename(name) !== 'NOTES.md').map(name => ({ name, hash: hash(fs.readFileSync(path.join(folder, name))) }))
