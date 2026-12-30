// The titles and words of tickets, and of what somebody said, stay on this computer (canon/app/work/tickets.md, say.md).
// Whoever only reads them can quote them in what is written afterwards, so whatever git gets or a copy shows goes through here.
const WORD = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu
/** So many words in a row are a quote, one fewer of a title, and so is a title, or a whole sentence of at least SENTENCE words. */
const RUN = 5, SENTENCE = 3
const wordsOf = text => [...String(text ?? '').matchAll(WORD)].map(hit => ({ word: hit[0].toLowerCase().replaceAll('’', '\''), from: hit.index, to: hit.index + hit[0].length }))

/** Gives a function that writes … where one of the `private` texts is quoted. What the pages say is no quote. */
export function hider({ private: own = [], pages = [] }) {
  const phrases = new Set(), lengths = new Set()
  const add = list => { if (list.length) { phrases.add(list.join(' ')); lengths.add(list.length) } }
  for (const { text, title = false } of own) {
    const all = wordsOf(text).map(one => one.word)
    if (title) add(all)
    for (const sentence of String(text ?? '').split(/[\n\r。！？]+|[.!?:;]+(?=\s|$)/)) { const list = wordsOf(sentence).map(one => one.word); if (list.length >= SENTENCE) add(list) }
    if (!title && all.length && all.length < SENTENCE) add(all)
    const run = title ? RUN - 1 : RUN
    for (let i = 0; i + run <= all.length; i++) add(all.slice(i, i + run))
  }
  // Once through the pages for each length, and not once for each phrase: a pile can hold hundreds of tickets.
  for (const page of pages) { const list = wordsOf(page).map(one => one.word); for (const length of lengths) for (let i = 0; i + length <= list.length; i++) phrases.delete(list.slice(i, i + length).join(' ')) }
  return text => {
    if (!phrases.size || typeof text !== 'string') return text
    const list = wordsOf(text), marked = list.map(() => false)
    for (const length of lengths) for (let i = 0; i + length <= list.length; i++) if (phrases.has(list.slice(i, i + length).map(one => one.word).join(' '))) marked.fill(true, i, i + length)
    let out = '', end = 0
    for (let i = 0; i < list.length; i++) {
      if (!marked[i]) continue
      let last = i; while (marked[last + 1]) last++
      out += `${text.slice(end, list[i].from)}…`; end = list[last].to; i = last
    }
    return out + text.slice(end)
  }
}

/** The one for a project as it is now. */
export async function hiderOf(looks) {
  const tickets = looks.known('tickets.json', []), said = looks.known('said.json', []), proposals = looks.known('proposals.json', []), l = await looks.look()
  // The name that a reader gave to what tickets or a remark ask for is made of their words.
  const names = proposals.filter(one => ['tickets', 'said'].includes(one.from?.kind)).map(one => ({ text: one.name, title: true }))
  const own = [...tickets.flatMap(one => [{ text: one.title, title: true }, { text: one.text }]), ...said.map(one => ({ text: one.text })), ...names].filter(one => typeof one.text === 'string')
  // The lines that somebody wrote for them are lines, and stay word for word.
  const lines = [...[...l.pages.values()].flatMap(page => [page.text, ...page.lines.map(line => line.text)]), ...proposals.flatMap(one => (one.lines ?? []).flatMap(line => [line.text, line.was])), ...tickets.map(one => String(one.id))]
  return hider({ private: own, pages: lines.filter(text => typeof text === 'string') })
}
