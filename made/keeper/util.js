// Small things that all modules of the Keeper use.
import crypto from 'node:crypto'
import path from 'node:path'

/** What the promise of `ask` and `do` is refused with: { code, message, next }, and whatever else belongs to it. */
export class Refusal extends Error {
  constructor(code, message, next, more = {}) { super(message); Object.assign(this, { code, next: next ?? 'Look at what was asked for, and try it again.' }, more) }
}
export const hash = data => crypto.createHash('sha256').update(data).digest('hex')
export const random = (n = 6) => crypto.randomBytes(n).toString('hex')
export const now = () => new Date().toISOString()
export const flat = text => String(text ?? '').replace(/\s*\n\s*/g, ' ').trim()
export const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve']
/** A number at the beginning of a sentence, as a word where there is a short one. */
export const Count = n => COUNT[n] ?? String(n)
export const listed = list => list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`
export const capital = text => text ? text[0].toUpperCase() + text.slice(1) : text
export const money = n => n == null ? 'an amount that isn\'t known' : n > 0 && n < 0.01 ? 'less than a cent' : Math.round(n * 100) < 100 ? `${Math.round(n * 100)} ${Math.round(n * 100) === 1 ? 'cent' : 'cents'}` : Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`
/** What something usually costs, said roughly, because it is only like that. */
export const about = n => n < 0.95 ? `about ${Math.max(5, Math.round(n * 20) * 5)} cents` : `about $${n < 10 ? String(Math.round(n * 2) / 2).replace(/\.5$/, '.50') : Math.round(n)}`
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** A day in words. It goes by UTC, so that it reads the same on every computer. */
export const day = (iso, year = false) => { const d = new Date(iso); return isNaN(d) ? 'a day that isn\'t known' : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year ? ' ' + d.getUTCFullYear() : ''}` }
export const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
export const listOf = value => Array.isArray(value) ? value.filter(isObject) : []
export const text = (value, otherwise = null) => typeof value === 'string' ? value : otherwise
export const words = value => typeof value === 'string' && value.trim() ? value.trim() : null
/** Whether `one` is `folder` or lies in it. */
export const inside = (folder, one) => { const way = path.relative(folder, one); return way === '' || !(way === '..' || way.startsWith('..' + path.sep) || path.isAbsolute(way)) }
/** The bytes of a text decide its place, and not what a language makes of its letters. */
export const byBytes = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))
export const byCode = (a, b) => { const x = [...a], y = [...b]; for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i].codePointAt(0) - y[i].codePointAt(0); return x.length - y.length }
/** JSON without spaces, with the names in every object in the order of their code points. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(one => canonical(one === undefined ? null : one)).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).filter(key => value[key] !== undefined).sort(byCode).map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
  return JSON.stringify(value)
}
/** One hash over a list of files, each { name, hash }. */
export const hashOf = files => hash([...files].sort((a, b) => byBytes(a.name, b.name)).map(file => `${file.name}\t${file.hash}\n`).join(''))
/** Names that programs of the computer put into any folder by themselves. */
export const LITTER = /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/
/** How much two texts say the same, from 0 to 1, by the words that they share. */
export function alike(a, b) {
  const set = text => new Set(String(text ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
  const x = set(a), y = set(b)
  if (!x.size || !y.size) return 0
  let both = 0
  for (const word of x) if (y.has(word)) both++
  return both / (x.size + y.size - both)
}
/** A line without its Markdown, for a sentence. */
export const plain = text => String(text ?? '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]*)`/g, '$1').replace(/\s*\n\s*/g, ' ').trim()
/** A line in a sentence: without its Markdown, not longer than a row or two, and without its full stop. */
export const short = (text, most = 110) => { const said = plain(text).replace(/[.:\s]+$/, ''); if (said.length <= most) return said; const cut = said.slice(0, most); return cut.slice(0, Math.max(cut.lastIndexOf(' '), most - 20)).replace(/[\s,;:.]+$/, '') + '…' }

/** Ends a sentence, with no second mark after one that somebody's own words brought along. */
export const ended = text => /[.!?…]["')\]]*$/.test(text) ? text : `${text}.`

/** Sets one name of a JSON object, or takes it away with undefined. All else in the text stays as somebody wrote it. */
export function setIn(source, key, value) {
  const text = source.trim() ? source : '{\n}\n', end = text.includes('\r\n') ? '\r\n' : '\n', step = /\n([ \t]+)"/.exec(text)?.[1] ?? '  '
  return changed(text, key, value, step, end, step)
}
/** The members of the object or the list with which a JSON text begins: { name, from, value, to, comma }. */
function membersOf(text) {
  let i = text.search(/[{[]/) + 1, depth = 0, now = null
  const list = text[i - 1] === '[', first = i, members = [], begin = at => { now = { from: at, name: list ? members.length : null, value: list ? at : null } }
  for (; i < text.length; i++) {
    const c = text[i]
    if (/\s|:/.test(c)) continue
    if (depth === 0) {
      if (c === ',') { members.push({ ...now, comma: i }); now = null; continue }
      if (c === '}' || c === ']') break
      if (!now) begin(i); else now.value ??= i
    }
    if (c === '"') {
      let to = i + 1
      while (text[to] !== '"') to += text[to] === '\\' ? 2 : 1
      if (depth === 0 && now.name === null) now.name = JSON.parse(text.slice(i, to + 1))
      i = to
    } else if (c === '{' || c === '[') depth++
    else if (c === '}' || c === ']') depth--
    now.to = i + 1
  }
  if (now) members.push(now)
  return { first, members, last: i }
}
function changed(text, key, value, step, end, indent) {
  const { first, members, last } = membersOf(text), at = members.findIndex(one => one.name === key), one = members[at]
  if (one) {
    if (value !== undefined) {
      // Only what is another one inside of it is written anew.
      const own = text.slice(one.value, one.to), old = JSON.parse(own), put = next => text.slice(0, one.value) + next + text.slice(one.to)
      if (canonical(old) === canonical(value)) return text
      const both = Array.isArray(old) && Array.isArray(value) ? old.length === value.length : isObject(old) && isObject(value) && Object.keys(old).length > 0
      if (both) return put([...new Set([...Object.keys(old), ...Object.keys(value)])].reduce((own, name) => changed(own, Array.isArray(old) ? Number(name) : name, value[name], step, end, indent + step), own))
      return put(JSON.stringify(value, null, step).replace(/\n/g, end + indent))
    }
    if (one.comma !== undefined) return text.slice(0, one.from) + text.slice(one.comma + 1).replace(/^\s*/, '')
    const before = members[at - 1]
    return before ? text.slice(0, before.to) + text.slice(one.to) : text.slice(0, first) + text.slice(one.to)
  }
  if (value === undefined) return text
  const said = `${JSON.stringify(key)}: ${JSON.stringify(value, null, step).replace(/\n/g, end + indent)}`, tail = members.at(-1), flat = tail && !text.slice(first, tail.to).includes('\n')
  if (tail) return `${text.slice(0, tail.to)},${flat ? ' ' : end + indent}${flat ? `${JSON.stringify(key)}: ${JSON.stringify(value)}` : said}${text.slice(tail.to)}`
  return `${text.slice(0, first)}${end}${indent}${said}${end}${indent.slice(step.length)}${text.slice(last)}`
}
/** The words of a line without what only says how firm it is. */
export const bareWords = text => text.replace(/([.!?])\s+(\*\*|_)?(This is firm|Firm)\.?(\*\*|_)?\s*$/i, '$1')

/**
 * A function that takes out of what somebody wrote the folders of this computer and the addresses that only it knows.
 * A file in the project or in a worker's folder is named from there, and any other by its own name.
 */
export function localNames({ project, others }) {
  const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const longest = list => [...new Set(list.filter(one => one && one.length > 1))].sort((a, b) => b.length - a.length)
  const tail = '[^\\s\'"`()<>,;]*'
  return text => {
    let out = text
    for (const one of longest(project)) out = out.replace(new RegExp(`${escaped(one)}(?![\\w-])(/)?`, 'g'), (_, slash) => slash ? '' : 'the project\'s folder')
    for (const one of longest(others)) out = out.replace(new RegExp(`(?<![\\w.~-])${escaped(one)}(?![\\w-])${tail}`, 'g'), found => {
      const end = /[.:!?]*$/.exec(found)[0], way = found.slice(one.length, found.length - end.length), inWork = /\/canon-(?:work|whole|look)-[^/]+\/(.+)$/.exec(way)
      return `${inWork ? inWork[1] : way.replace(/\/+$/, '') ? way.replace(/\/+$/, '').split('/').at(-1) : 'a folder of this computer'}${end}`
    })
    return out.replace(/(?:\b(?:https?|wss?):\/\/(?:localhost|127(?:\.\d+){3}|0\.0\.0\.0|\[::1?\]|10(?:\.\d+){3}|192\.168(?:\.\d+){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d+){2}|[\w-]+\.local)(?::\d+)?|\b(?:localhost|127\.0\.0\.1):\d+)(?![\w.-]*[\w-])/gi, 'this-computer')
  }
}
/** The same for every text under one of these names, however deep. Lines and pages are never changed. */
export const scrubbed = (value, keys, clean, under = false) => typeof value === 'string' ? under ? clean(value) : value
  : Array.isArray(value) ? value.map(one => scrubbed(one, keys, clean, under))
  : isObject(value) ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, scrubbed(one, keys, clean, keys.includes(key))])) : value
