// The description as a whole: which page belongs to which, which parts there are, and the number of every line.
import path from 'node:path'
import { parse, target } from './pages.js'
import { settingsOf } from './load.js'
import { byBytes, hash } from './util.js'

const cache = new Map()
/** A text that was read once isn't read again. */
export function parsed(text) {
  const key = hash(text)
  let one = cache.get(key)
  if (!one) { if (cache.size > 3000) cache.clear(); cache.set(key, one = parse(text)) }
  return one
}
export const isPack = id => id.startsWith('packs/')
export const packId = name => String(name).trim().toLowerCase().replace(/^.*\//, '').replace(/\.md$/, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
/** A title for a page that has none. */
const named = id => { const word = path.posix.basename(id, '.md').replace(/[-_]+/g, ' '); return word[0]?.toUpperCase() + word.slice(1) }

/** The page about the whole, if it is clear: { first } or { choose: [ids] }. */
export function firstOf(raw, chosen) {
  const ids = [...raw.pages.keys()], own = raw.config.first
  const tidy = id => typeof id === 'string' ? path.posix.normalize(id.replace(/^canon\//, '')) : null
  for (const one of [tidy(own), tidy(chosen)]) if (one && raw.pages.has(one)) return { first: one }
  const top = ids.filter(id => !id.includes('/'))
  if (!top.length) return ids.length === 1 ? { first: ids[0] } : { first: null, choose: ids }
  const withFolder = top.filter(id => ids.some(other => other.startsWith(id.slice(0, -3) + '/')))
  if (withFolder.length === 1) return { first: withFolder[0] }
  if (top.length === 1) return { first: top[0] }
  const led = new Set(ids.flatMap(id => parsed(raw.pages.get(id).text).links.map(link => target(id, link.to)).filter(to => to && to !== id)))
  const free = top.filter(id => !led.has(id))
  return free.length === 1 ? { first: free[0] } : { first: null, choose: free.length ? free : top }
}

/** The folder in .canon/verify/ for a part. A name from canon.json never leads out of there. */
export const verifyFolder = part => { const name = String(part).replace(/[\\/]/g, '-'); return name === '*' ? '_whole' : name === '.' || name === '..' ? '_' : name }

/** `texts` stands in for the pages, as when a proposal is tried: a Map of id to text. */
export function describe(raw, { chosen = null, texts = null, place = null } = {}) {
  const settings = settingsOf(raw.config, { place })
  const source = texts ? { ...raw, pages: new Map([...texts].map(([id, text]) => [id, { id, text, hash: hash(text) }])) } : raw
  const { first, choose } = firstOf(source, chosen)
  const pages = new Map()
  for (const one of source.pages.values()) {
    const is = parsed(one.text)
    pages.set(one.id, { id: one.id, title: is.title ?? named(one.id), text: one.text, hash: one.hash, is, parent: null, links: [], children: [], part: null, lines: [] })
  }
  // To which page each belongs.
  const goals = new Map([...pages.values()].map(page => [page.id, [...new Set(page.is.links.filter(link => !link.image).map(link => target(page.id, link.to)).filter(id => id && id !== page.id))]]))
  const placed = new Set()
  if (first) placed.add(first)
  for (const page of pages.values()) {
    if (page.id === first) continue
    for (let folder = path.posix.dirname(page.id); folder !== '.'; folder = path.posix.dirname(folder)) if (pages.has(folder + '.md')) { page.parent = folder + '.md'; placed.add(page.id); break }
  }
  const byFolder = parent => [...pages.values()].filter(page => page.parent === parent).map(page => page.id)
  const queue = first ? [first] : [], walked = new Set(queue)
  const go = () => {
    while (queue.length) {
      const id = queue.shift()
      const led = goals.get(id).filter(to => pages.has(to))
      for (const to of led) if (!placed.has(to)) { pages.get(to).parent = id; placed.add(to) }
      for (const to of [...led.filter(to => pages.get(to).parent === id), ...byFolder(id).sort(byBytes)]) if (!walked.has(to)) { walked.add(to); queue.push(to) }
    }
  }
  go()
  // What nothing leads to belongs to the page about the whole.
  for (const id of [...pages.keys()].sort(byBytes)) if (!walked.has(id)) {
    let top = id
    for (const seen = new Set(); pages.get(top).parent && !walked.has(pages.get(top).parent) && !seen.has(top);) { seen.add(top); top = pages.get(top).parent }
    if (!pages.get(top).parent) { pages.get(top).parent = first && top !== first ? first : null; placed.add(top) }
    walked.add(top); queue.push(top); go()
  }
  for (const page of pages.values()) {
    page.children = byFolder(page.id)
    const at = id => { const n = goals.get(page.id).indexOf(id); return n < 0 ? Infinity : n }
    page.children.sort((a, b) => at(a) - at(b) || byBytes(a, b))
    page.links = goals.get(page.id).filter(to => pages.get(to)?.parent !== page.id && page.parent !== to)
    page.missing = goals.get(page.id).filter(to => !pages.has(to))
  }

  // The parts, and which pages belong to each.
  const meet = typeof raw.config.meet === 'string' ? path.posix.normalize(raw.config.meet.replace(/^canon\//, '')) : null
  const name = first ? pages.get(first).title : null
  const whole = settings.parts ? [first, meet].filter(id => id && pages.has(id)) : []
  const parts = settings.parts ? settings.parts.map(part => ({ ...part, pages: [] })) : first ? [{ name: partName(raw, name), page: first, folder: '', needs: [], pages: [] }] : []
  const owners = new Map(parts.map(part => [part.page, part]))
  for (const part of parts) {
    const take = id => {
      const page = pages.get(id)
      if (!page || page.part !== null) return
      if (!whole.includes(id) && !isPack(id)) { page.part = part.name; part.pages.push(id) }
      for (const child of page.children) if (!owners.has(child)) take(child)
    }
    take(part.page)
  }
  if (settings.parts) { parts.push({ name: '*', page: first, folder: '', needs: [], pages: whole }); for (const id of whole) pages.get(id).part = '*' }
  const number = (ids, part) => {
    let n = 0
    const lines = []
    for (const id of ids) {
      const page = pages.get(id)
      page.lines = page.is.lines.map(line => ({ number: ++n, page: id, row: line.row, text: line.text, firm: line.firm }))
      lines.push(...page.lines)
    }
    if (part) part.lines = lines
    return n
  }
  for (const part of parts) number(part.pages, part)
  for (const page of pages.values()) if (page.part === null) number([page.id])

  // Which parts each one uses: those that it needs, and those that its pages lead to.
  for (const part of parts) {
    const led = part.name === '*' ? [] : part.pages.flatMap(id => goals.get(id)).map(id => pages.get(id)?.part)
    part.uses = part.name === '*' ? parts.filter(one => one.name !== '*').map(one => one.name)
      : parts.filter(one => one.name !== '*' && one.name !== part.name && (part.needs.includes(one.name) || led.includes(one.name))).map(one => one.name)
  }
  const above = id => { const out = [], seen = new Set([id]); for (let at = pages.get(id)?.parent; at && !seen.has(at); at = pages.get(at)?.parent) { seen.add(at); out.push(at) } return out }
  /** The packs that the pages of a part name, on them or above them. */
  const packsOf = part => {
    const ids = new Set([...part.pages, ...part.pages.length ? above(part.page) : [], ...(first ? [first] : []), ...whole])
    const want = new Map(), not = new Map()
    let only = false
    for (const id of ids) {
      const page = pages.get(id)
      if (!page || isPack(id)) continue
      for (const { how, names } of page.is.packs) {
        if (how === 'only' && id === first) only = true
        for (const one of names) (how === 'without' ? not : want).set(packId(one.link ?? one.name), id)
      }
    }
    for (const one of not.keys()) if (!part.pages.some(id => want.get(one) === id)) want.delete(one); else not.delete(one)
    return { want: [...want.keys()], without: [...not.keys()], only, on: want }
  }
  const byName = new Map(parts.map(part => [part.name, part]))
  return {
    raw, settings, first, choose, name, meet: meet && pages.has(meet) ? meet : null, pages, parts, whole: byName.get('*') ?? null, cut: Boolean(settings.parts),
    part: one => byName.get(one), above, packsOf, texts,
    folderOf: part => settings.parts && part !== '*' ? path.posix.join(settings.made, byName.get(part)?.folder ?? part) : settings.made,
  }
}
/** Without `parts` there is one, with the name of the whole. What was written down under an earlier title keeps its name. */
function partName(raw, title) {
  const used = raw.jobs.findLast(job => job.kind === 'build' && job.in_use && typeof job.part === 'string' && job.part !== '*')
  const known = used?.part ?? Object.keys(raw.known.answers).filter(one => one !== '*' && raw.known.answers[one].length).at(-1)
  return known ?? title
}
