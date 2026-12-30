// The terminal: what is printed, what is asked, and how words are put (canon/packs/plain-words.md).
import fs from 'node:fs'

export const many = (n, word, more = `${word}s`) => `${n} ${n === 1 ? word : more}`
export const listed = list => list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`
export function money(n) {
  if (n == null) return 'not known'
  if (n === 0) return 'nothing'
  if (n > 0 && n < 0.01) return 'less than a cent'
  // Rounded to whole cents first, so that 1.4 cents is "1 cent" and 99.6 are "$1".
  const cents = Math.round(n * 100)
  return cents < 100 ? many(cents, 'cent') : cents % 100 ? `$${(cents / 100).toFixed(2)}` : `$${cents / 100}`
}
/** What is left of a budget: "nothing is", "1 cent is" and "$1 is", and "5 cents are". */
export const left = n => `${money(n)} ${[0, 1, 100].includes(Math.round(n * 100)) ? 'is' : 'are'} left`
/** What something usually costs, said roughly, because it is only like that. */
export const about = n => n < 0.95 ? `About ${Math.max(5, Math.round(n * 20) * 5)} cents` : `About $${n < 10 ? String(Math.round(n * 2) / 2).replace(/\.5$/, '.50') : Math.round(n)}`
export const time = minutes => minutes == null ? 'not known' : minutes < 1 ? 'less than a minute' : minutes < 120 ? many(Math.round(minutes), 'minute') : `${Math.floor(minutes / 60)} hours${Math.round(minutes % 60) ? ` and ${many(Math.round(minutes % 60), 'minute')}` : ''}`
const pad = n => String(n).padStart(2, '0')
/** A time as this computer's clock had it, in the form in which it can be typed again. */
export const when = iso => { const t = new Date(iso ?? NaN); return isNaN(t) ? 'not recorded' : `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())} ${pad(t.getHours())}:${pad(t.getMinutes())}:${pad(t.getSeconds())}` }
export const flat = text => String(text ?? '').replace(/\s+/g, ' ').trim()
export const short = (text, most = 160) => { const one = flat(text); if (one.length <= most) return one; const cut = one.slice(0, most); return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), most - 24)).replace(/[\s,;:.]+$/, '')}…` }
export const stop = text => /[.!?…:]["')\]]*$/.test(text) ? text : `${text}.`
export const capital = text => text ? text[0].toUpperCase() + text.slice(1) : text
/** A word as it has to be typed. */
export const typed = word => /^[\w./:@%+,=-]+$/.test(word) ? word : `"${String(word).replace(/(["\\$`])/g, '\\$1')}"`
/** What came from somebody else can't change the terminal: control characters are left out. */
const clean = text => String(text).replace(/\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(\x07|\x1b\\)?|[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '')

/** Reads what the terminal still holds, without waiting for more. */
function emptied() {
  let fd = null
  try { fd = fs.openSync('/dev/tty', fs.constants.O_RDONLY | fs.constants.O_NONBLOCK | fs.constants.O_NOCTTY); const some = Buffer.alloc(4096); for (let i = 0; i < 64 && fs.readSync(fd, some) > 0; i++); } catch {} finally { if (fd !== null) fs.closeSync(fd) }
}
/** `json` keeps everything but the one value away from what is printed. */
export function terminal({ json = false } = {}) {
  const { stdin, stdout, stderr } = process, person = Boolean(stdin.isTTY && (stdout.isTTY || stderr.isTTY)), show = json || !stdout.isTTY ? stderr : stdout
  const width = () => stdout.isTTY ? Math.max(40, Math.min(stdout.columns || 80, 100)) : Infinity
  /** Breaks a line at its spaces, and begins each further row below its words. */
  function wrap(row, hang = null, otherwise = Infinity) {
    const wide = Math.min(width(), otherwise), lead = /^\s*/.exec(row)[0]
    if (row.includes('\n')) return row.split('\n').map(one => wrap(one, hang, otherwise)).join('\n')
    if (row.length <= wide) return row
    const under = ' '.repeat(hang ?? lead.length), out = []; let now = lead, bare = true
    for (const word of row.trim().split(/(?<=\S) /)) { if (!bare && now.length + word.length + 1 > wide) { out.push(now); now = under; bare = true } now += (bare ? '' : ' ') + word; bare = false }
    return [...out, now].join('\n')
  }
  const beside = (name, text, at = 30) => { const wide = width(); if (wide === Infinity) return `${name.padEnd(at)}  ${text}`; const left = Math.min(at, Math.floor(wide / 2)), rows = wrap(' '.repeat(left + 2) + text, left + 2); return name.length > left ? `${name}\n${rows}` : name.padEnd(left + 2) + rows.slice(left + 2) }
  const write = (stream, text) => { stream.write(text) }
  // Whoever reads this has stopped, as `head` does.
  for (const stream of [stdout, stderr]) stream.on('error', error => { if (error.code === 'EPIPE') process.exit(); throw error })
  const strong = text => stdout.isTTY && !process.env.NO_COLOR ? `\x1b[1m${text}\x1b[22m` : text

  const self = {
    json, person, wrap, beside, width,
    say(text = '', hang) { if (!json) write(stdout, clean(text).split('\n').map(row => wrap(row, hang)).join('\n') + '\n') },
    head(text) { if (!json) write(stdout, `\n${strong(clean(text))}\n`) },
    /** What somebody has to read while work goes on or before a question: it is shown even if what is printed goes elsewhere. */
    tell(text, hang) { if (json) { if (person) write(stderr, clean(text).split('\n').map(row => wrap(row, hang)).join('\n') + '\n') } else self.say(text, hang) },
    value(value) { write(stdout, `${JSON.stringify(value ?? null, null, stdout.isTTY ? 2 : 0)}\n`) },
    wrong(text) { write(stderr, `${clean(text)}\n`) },

    /**
     * Asks, and gives the line that was typed after the question stood there, or null if there was none. What was typed
     * before is thrown away.
     */
    async ask(question) {
      if (!person) return null
      const raw = on => { try { stdin.setRawMode(on) } catch {} }
      let last = 0, listening = false, line = '', end = null
      const done = new Promise(resolve => { end = resolve })
      const key = one => {
        if (one === '\r' || one === '\n') return end(line)
        if (one === '\x03' || (one === '\x04' && !line)) return end(null)
        if (one === '\x7f' || one === '\b') { if (line) { line = [...line].slice(0, -1).join(''); write(show, '\b \b') } return }
        if (one >= ' ') { line += one; write(show, one) }
      }
      const data = part => { last = Date.now(); if (listening) for (const one of part.toString('utf8').replace(/\x1b(\[[0-9;?]*[A-Za-z~]|O.|.)?/g, '')) key(one) }
      const over = () => end(null), broken = () => end(null)
      const quiet = async () => { const began = last = Date.now(); while (Date.now() - last < 80 && Date.now() - began < 2000) await new Promise(next => setTimeout(next, 20)) }
      stdin.on('data', data); stdin.on('end', over); stdin.on('error', over); stdin.resume(); process.on('SIGINT', broken); process.on('SIGTERM', broken)
      // Whatever waits is read and forgotten: whole lines, and then the beginning of one, which a terminal keeps for itself
      // as long as it does the editing. It doesn't always tell that this is there, so somebody has to look.
      await quiet(); raw(true); await quiet(); emptied(); await quiet(); emptied()
      write(show, `${wrap(clean(question))} `); listening = true
      const answer = await done
      raw(false); write(show, '\n')
      stdin.removeListener('data', data); stdin.removeListener('end', over); stdin.removeListener('error', over); process.removeListener('SIGINT', broken); process.removeListener('SIGTERM', broken); stdin.pause()
      return answer === null ? null : answer.trim()
    },
    async yes(question) { return /^(y|yes)$/i.test(await self.ask(`${question} [y/N]`) ?? '') },
  }
  return self
}
