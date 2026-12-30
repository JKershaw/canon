// What is known about every line, and what is due (canon/app/keeper/lines.md and due.md). Only worked out from what
// was read, and nothing here reads or writes a file, so that the window, a snapshot and a copy get the same.
import { day, listed, isObject, alike, many } from './util.js'
import { parsed, isPack } from './describe.js'
import { beside } from './pages.js'
import { leftBy } from './verified.js'

export const RUNNING = ['waiting', 'running']
const at = (page, line) => `${page}\n${line}`
const time = when => { const n = Date.parse(when); return isNaN(n) ? 0 : n }
export const isOwner = one => one.by === 'person' || Boolean(one.accepted) || Boolean(one.said)
export const valueOf = one => one.accepted ? 'accepted' : one.answer === true ? 'yes' : one.answer === false ? 'no' : 'unclear'

/** The builds of one part, and how each belongs to the one in use. */
/** How often in a row a build was changed rather than made anew. The mends of one round count as one. */
export function inARow(s, build) {
  let row = 0; const rounds = new Set()
  for (let job = build, i = 0; job?.from != null && i < 200; job = s.jobOf.get(job.from), i++) if (job.round == null || !rounds.has(job.round)) { row++; if (job.round != null) rounds.add(job.round) }
  return row
}
export function buildsOf(raw, part, cut) {
  const mine = raw.jobs.filter(job => job.kind === 'build' && (cut ? job.part === part : job.part !== '*'))
  const now = mine.findLast(job => job.in_use) ?? null
  const known = new Map(mine.map(job => [job.number, job]))
  const way = new Map()
  if (now) {
    const twins = job => job.files ? mine.filter(one => one.files === job.files) : [job]
    const queue = []
    const reach = (job, from) => { for (const one of twins(job)) if (!way.has(one.number)) { way.set(one.number, from); queue.push(one) } }
    reach(now, { given: new Set(), carried: false, since: [] })
    while (queue.length) {
      const job = queue.shift(), so = way.get(job.number)
      const from = job.from != null ? known.get(job.from) : null
      if (from) reach(from, { given: new Set([...so.given, ...(job.changed ?? []).filter(isObject).map(one => at(one.page, one.line))]), carried: true, since: [...so.since, job.number] })
    }
  }
  /** Which one was in use at that time, as far as that was written down. */
  const then = when => {
    const t = time(when)
    const sure = mine.findLast(job => (job.used ?? []).some(([from, to]) => time(from) <= t && (to === null || time(to) > t)))
    if (sure) return sure
    return mine.filter(job => !job.used && time(job.ended ?? job.started) <= t && (job.in_use || (job.was_in_use && time(job.was_in_use) >= t))).at(-1) ?? null
  }
  return { all: mine, now, way, then, byFiles: files => mine.filter(job => job.files === files) }
}

export function stateOf(d, { old = new Map(), packs = null } = {}) {
  const { raw, cut } = d
  const builds = new Map(d.parts.map(part => [part.name, part.name === '*' ? null : buildsOf(raw, part.name, cut)]))
  const jobOf = new Map(raw.jobs.map(job => [job.number, job]))
  const left = leftBy(raw)
  const care = ['little', 'usual', 'great'].includes(raw.config.care) ? raw.config.care : 'usual'

  /** The build whose builder tried it, if a builder's own try is what an answer is. */
  const tryOf = entry => entry.check == null && !isOwner(entry) && entry.by !== 'ai' && entry.by !== 'tests' ? entry.build : null

  /** What became of a neighbour since an answer: null if it is the same, or { how: 'changed' | 'anew', name, build }. */
  function neighbour(name, entry) {
    const of = builds.get(name)
    if (!of?.now?.files) return null
    const check = entry.check != null ? jobOf.get(entry.check) : null
    // A builder's own try saw what its build was made with.
    const by = check ?? jobOf.get(tryOf(entry))
    const noted = isObject(by?.made_from) ? by.made_from[`parts/${name}`] : undefined
    const then = noted ?? of.then(entry.when)?.files
    if (!then || then === of.now.files) return null
    const was = of.byFiles(then), kin = was.find(job => of.way.has(job.number))
    const way = kin && of.way.get(kin.number)
    return way ? { how: 'changed', name, build: kin.number, given: way.given } : { how: 'anew', name, build: was[0]?.number ?? null }
  }
  const neighbours = (part, entry) => (Array.isArray(entry.with) ? entry.with.filter(name => builds.get(name)) : d.part(part).uses).map(name => neighbour(name, entry)).filter(Boolean)

  /** Whether an answer counts for what is in use now. */
  function weigh(part, line, entry) {
    const of = builds.get(part), owner = isOwner(entry), good = Boolean(entry.accepted) || entry.answer === true
    const said = (page, given) => given.has(at(page, line.text)) || given.has(at(entry.page, entry.line)) || (entry.was != null && given.has(at(entry.page, entry.was)))
    let carried = null, level = 0
    // A sorter has found that the test may be wrong, or that the description doesn't say what it asks for.
    if (entry.doubted) return { counts: false, owner }
    if (of) {
      const way = entry.build == null ? (of.now ? null : { given: new Set(), carried: false, since: [] }) : of.way.get(entry.build) ?? null
      if (!way || (way.carried && said(line.page, way.given))) {
        // What the owner has accepted or said is right holds on, unless its line was given to a builder, or is firm and its part was made anew.
        const holds = !way && owner && good && of.now && !line.firm && (entry.build == null || of.all.some(job => job.number === entry.build && (job.in_use || job.was_in_use)))
        if (!holds) return { counts: false, owner }
        return { counts: true, carried: entry.build ?? null, level: 1000, owner, anew: true }
      }
      if (way.carried) { carried = entry.build; level = way.since.length }
      if (way.since.length) entry = { ...entry, since: way.since }
    }
    const others = neighbours(part, entry)
    if (!of && others.some(one => one.how === 'changed' && said(line.page, one.given))) return { counts: false, touched: true, owner }
    // The owner's yes is an answer like any other. What they have accepted is their decision, and holds.
    const anew = others.filter(one => one.how === 'anew'), changed = others.filter(one => one.how === 'changed')
    if (anew.length && !entry.accepted) return { counts: true, level, owner, carried: null, stale: anew.map(one => one.name) }
    const beside = [...changed, ...anew]
    return { counts: true, level, owner, carried: carried ?? (beside.length ? entry.build ?? beside[0].build : null), others: beside.map(one => one.name) }
  }

  const buildName = number => jobOf.get(number)?.own ? 'yours' : `build ${number}`
  const sourceOf = entry => entry.check != null ? `check ${entry.check}` : isOwner(entry) ? 'owner' : entry.by === 'ai' ? 'terminal' : entry.build != null ? buildName(entry.build) : entry.by === 'tests' ? 'tests' : null
  function basisOf(entry, how, before) {
    const who = entry.accepted ? `accepted by the owner: ${entry.accepted}` : entry.by === 'person' ? 'the owner\'s own answer' : entry.said ? `the owner's own answer, passed on by an AI: ${entry.said}` : entry.by === 'tests' ? `tried by ${entry.tests?.count ? many(entry.tests.count, 'test') : 'the tests from the pages'}` : entry.by === 'program' ? 'tried by a program' : entry.by === 'ai' ? 'answered by an AI in a terminal'
      : entry.by == null ? null : entry.check == null && entry.build != null ? 'the builder\'s own try' : 'tried by a checker who didn\'t build it'
    if (who === null) return null
    const more = []
    if (entry.twice) more.push('and a second one who looked for what was missed found nothing else')
    if (how.anew) more.push(`carried over from ${entry.build == null ? 'before it was built' : buildName(entry.build)}, because the words are the same and the owner isn't asked again`)
    else if (how.level > 0 && how.carried != null) more.push(`carried over from ${buildName(how.carried)}, because only other lines were changed since`)
    else if (how.carried != null && how.others?.length) more.push(`carried over from ${entry.build == null ? 'before' : buildName(entry.build)}, because ${listed(how.others)} ${how.others.length === 1 ? 'was' : 'were'} only changed since and not made anew`)
    return [more.length ? who.replace(/[.]$/, '') : who, ...more].join(', ') + (before ? `${more.length || !/[.!?]$/.test(who) ? '.' : ''} The owner had ${before.accepted ? 'accepted the line' : 'said yes to it'} before` : '')
  }

  /** Everything that is known about one line. */
  function resolve(part, line, entries) {
    const list = entries.map((entry, i) => ({ entry, i, how: weigh(part, line, entry), past: null })).sort((a, b) => time(a.entry.when) - time(b.entry.when) || a.i - b.i)
    const of = builds.get(part)
    const counting = list.filter(one => one.how.counts)
    let live = counting
    const past = (one, by) => { one.past ??= by; live = live.filter(other => other !== one) }
    const nameOf = one => sourceOf(one.entry) ?? 'a later answer'
    // An answer on a later build takes the place of one on an earlier build. For the whole, a later revision does.
    const levels = live.filter(one => !one.how.owner).map(one => one.how.level)
    const nearest = levels.length ? Math.min(...levels) : null
    for (const one of [...live]) {
      if (one.how.owner) continue
      if (of && one.how.level > nearest) past(one, null)
      else if (!of && live.some(other => other !== one && !other.how.owner && time(other.entry.when) > time(one.entry.when) && ((one.entry.revision && other.entry.revision && other.entry.revision !== one.entry.revision) || (one.how.carried != null && other.how.carried == null)))) past(one, null)
    }
    // What was tried again since a neighbour changed goes before what is out of date.
    if (live.some(one => !one.how.stale)) for (const one of [...live]) if (one.how.stale) past(one, null)
    // Whoever was shown an earlier answer settles it, and so does the same check when it answers twice.
    // Over a copy, because the list gets shorter on the way and no answer may come before itself.
    const heard = [...live]
    // Whoever looks for what was missed gets what the others found, and hears that they called the rest true. So they
    // were shown all that had been answered when they began, also by several and by a builder, who has no check.
    const missed = (one, other) => { const job = one.entry.check != null ? jobOf.get(one.entry.check) : null; return job?.eyes === 'missed' && time(other.entry.when) <= time(job.started ?? one.entry.when) }
    for (const [i, one] of heard.entries()) for (const other of heard.slice(0, i)) if (!other.how.owner && !one.how.owner && ((other.entry.check != null && (one.entry.knew ?? []).includes(other.entry.check)) || (one.entry.check != null && one.entry.check === other.entry.check) || missed(one, other))) past(other, nameOf(one))
    // The tests that try a line again take the place of what they said before. And whoever tried it again because
    // it was in dispute was shown what they had said.
    for (const [i, one] of heard.entries()) {
      const job = one.entry.check != null ? jobOf.get(one.entry.check) : null
      for (const other of heard) if (other !== one && other.entry.by === 'tests' && !one.how.owner && ((one.entry.by === 'tests' && heard.indexOf(other) < i) || (job?.knew_tests?.includes(at(line.page, line.text)) && time(other.entry.when) <= time(job.started)))) past(other, nameOf(one))
    }
    // The owner's answer settles a line.
    const owners = live.filter(one => one.how.owner), owner = owners.at(-1) ?? null
    let held = false
    if (owner) {
      for (const one of owners) if (one !== owner) past(one, 'owner')
      const spot = list.indexOf(owner)
      const prior = list.slice(0, spot).findLast(one => !one.how.owner)?.entry
      const good = Boolean(owner.entry.accepted) || owner.entry.answer === true
      const over = live.filter(one => {
        if (one === owner || list.indexOf(one) < spot) return false
        if (one.entry.other) return true
        const later = one.how.level < owner.how.level || (!of && one.entry.revision !== owner.entry.revision)
        if (!later) return false
        if (!good) return true
        // A sorter has compared the two. Without one the answer alone decides.
        if (one.entry.sorted != null) return false
        return one.entry.answer !== (prior ? prior.answer : owner.entry.answer ?? undefined) && one.entry.answer !== true
      })
      if (over.length) past(owner, nameOf(over[0]))
      else { held = true; for (const one of [...live]) if (one !== owner && list.indexOf(one) < spot) past(one, 'owner') }
    }
    const shown = held ? owner : live.at(-1) ?? null
    // Two that were given without knowing of each other, and say something else.
    const free = held ? [] : live
    const against = shown && !held ? free.findLast(one => one !== shown && (one.entry.answer === true) !== (shown.entry.answer === true)) ?? null : null
    if (shown) for (const one of list) if (!one.past && !live.includes(one)) {
      const later = list.slice(list.indexOf(one) + 1).find(other => of ? other.entry.build != null && other.entry.build !== one.entry.build && (one.entry.build == null || other.entry.build > one.entry.build) : other.entry.revision !== one.entry.revision)
      one.past = later ? nameOf(later) : of?.now ? buildName(of.now.number) : nameOf(list.at(-1) === one ? shown : list.at(-1))
    }
    if (!shown) for (const one of list) one.past ??= (() => { const later = list.slice(list.indexOf(one) + 1).find(other => other.entry.build != null && one.entry.build != null && other.entry.build > one.entry.build); return later ? nameOf(later) : of?.now ? buildName(of.now.number) : 'what has changed since' })()
    const asked = held ? null : list.findLast(one => one.how.owner && one.past && (one.entry.accepted || one.entry.answer === true))
    const out = { ...line, part, list, shown, against, held }
    if (shown) {
      const { entry, how } = shown
      out.answer = entry.accepted ? (entry.answer === undefined ? null : entry.answer) : entry.answer ?? null
      out.saw = entry.saw ?? null; out.picture = entry.picture ? (String(entry.picture).includes('/') ? entry.picture : `seen/${entry.picture}`) : null
      out.by = entry.by ?? null; out.when = entry.when ?? null
      out.accepted = entry.accepted || undefined
      out.mend = !entry.accepted && entry.mend === true && entry.answer === false || undefined
      out.in = entry.in
      out.carried = how.carried ?? undefined
      if (how.stale) out.stale = `It was ${entry.answer === true ? 'true' : entry.answer === false ? 'not true' : 'not clear'} when somebody last tried it, on ${day(entry.when)}. Since then ${listed(how.stale)} ${how.stale.length === 1 ? 'was' : 'were'} made anew.`
      if (entry.was != null && entry.was !== line.text) out.words = entry.was
      else if (entry.was != null && entry.line !== line.text) out.words = entry.line
      out.conflicting = Boolean(against) && !how.stale
    }
    if (asked && !out.accepted) out.asked = asked.entry
    const kind = !shown ? 'untried' : out.conflicting ? 'conflicting' : out.stale ? 'stale' : out.accepted ? 'accepted' : out.answer === true ? 'true' : out.answer === false ? 'not_true' : 'cannot_tell'
    out.kind = kind
    // What was known before, on what was in use before this build.
    const before = list.findLast(one => one !== shown && !live.includes(one) && one.entry.build !== (of?.now?.number ?? NaN))
    if (before && (!shown || (before.entry.accepted ? 'accepted' : before.entry.answer) !== (out.accepted ? 'accepted' : out.answer))) out.before = before.entry.accepted ? true : before.entry.answer ?? null
    // Why it was true and isn't any more.
    if (shown && !out.accepted && out.answer !== true && !out.conflicting) {
      const good = list.slice(0, list.indexOf(shown)).findLast(one => one.entry.answer === true && !one.entry.accepted)
      if (good) out.turned = turned(part, good.entry, shown.entry)
    }
    return out
  }
  /** Whether the files of the part and of the neighbours that were in play are the same as when it was true. */
  function turned(part, good, bad) {
    const same = (a, b) => a === b && a != null ? true : a != null && b != null ? false : null
    // An answer that names no build, as the owner's may not, was given on the one that was in use at that time.
    const buildOf = entry => entry.build ?? jobOf.get(entry.check)?.build ?? builds.get(part)?.then(entry.when)?.number ?? null
    let own = part === '*' ? true : buildOf(good) === buildOf(bad) && buildOf(good) != null ? true : same(jobOf.get(buildOf(good))?.files, jobOf.get(buildOf(bad))?.files)
    if (own === false) return 'software'
    // The same build, but somebody may have written into its files since it was true.
    const now = part === '*' ? null : builds.get(part)?.now, edited = own && now && buildOf(bad) === now.number ? d.raw.edited?.(part, now) : null
    if (edited != null && edited > time(good.when)) { if (edited <= time(bad.when)) return 'software'; own = null }
    const names = Array.isArray(good.with) ? good.with : d.part(part).uses
    const filesAt = (name, entry) => {
      // What it was tried with is noted in the check, or for a builder's own try in its build.
      const job = jobOf.get(entry.check ?? tryOf(entry)), noted = job?.made_from?.[`parts/${name}`]
      if (noted) return noted
      const of = builds.get(name), then = of.then(entry.when)
      if (then) return then.files ?? null
      // A neighbour of which nothing had been in use by then wasn't there, which is as much the same as the same files are.
      const never = of.all.every(one => !(time(one.used?.[0]?.[0] ?? one.was_in_use ?? (one.in_use ? one.ended : NaN)) <= time(entry.when)))
      return never ? 'none' : null
    }
    const all = names.filter(name => builds.get(name)).map(name => same(filesAt(name, good), filesAt(name, bad)))
    if (all.includes(false)) return 'software'
    return own === null || all.includes(null) ? null : 'harder'
  }

  // Which of the answers of a part belong to which of its lines.
  function entriesOf(part) {
    const own = cut || part === '*' ? raw.known.answers[part] ?? [] : Object.entries(raw.known.answers).filter(([name]) => name !== '*').flatMap(([, list]) => list)
    const lines = d.part(part).lines, out = new Map(lines.map(line => [line, []]))
    const byText = new Map()
    for (const line of lines) byText.set(line.text, [...byText.get(line.text) ?? [], line])
    const groups = new Map()
    for (const entry of own) {
      if (typeof entry.line !== 'string') continue
      const text = byText.has(entry.line) ? entry.line : typeof entry.was === 'string' && byText.has(entry.was) ? entry.was : null
      if (text === null) continue
      const pages = groups.get(text) ?? new Map()
      groups.set(text, pages.set(entry.page, [...pages.get(entry.page) ?? [], entry]))
    }
    for (const [text, pages] of groups) {
      const same = byText.get(text)
      if (same.length === 1) { out.set(same[0], [...pages.values()].flat()); continue }
      const free = [...same.filter(line => !pages.has(line.page)), ...same.filter((line, i) => pages.has(line.page) && same.findIndex(other => other.page === line.page) < i)]
      for (const line of same) if (pages.has(line.page)) out.set(line, pages.get(line.page))
      // One that has moved takes the answer of the line that is gone.
      for (const [page, list] of pages) if (!same.some(line => line.page === page)) { const next = free.shift(); if (next) out.set(next, list) }
    }
    return out
  }

  // What matters most: what the owner says goes before what Canon proposes.
  const marks = new Map()
  const said = one => one.by === 'person' ? 2 : one.by === 'ai' ? 1 : 0
  for (const one of [...raw.known.matters].sort((a, b) => said(a) - said(b))) {
    if (typeof one.line !== 'string') continue
    if (one.by !== 'person' && marks.get(at(one.page, one.line))?.by === 'person') continue
    marks.set(at(one.page, one.line), one)
  }
  const mattersAt = line => { const one = marks.get(at(line.page, line.text)) ?? marks.get([...marks.keys()].find(key => key.endsWith('\n' + line.text) && !d.pages.get(key.split('\n')[0])?.lines.some(other => other.text === line.text))); return one && !one.not ? one : null }

  const lines = new Map()
  for (const part of d.parts) {
    const own = entriesOf(part.name)
    lines.set(part.name, part.lines.map(line => { const one = resolve(part.name, line, own.get(line)); const mark = mattersAt(line); if (mark) { one.matters = mark.why || 'It matters most.'; one.mark = mark } return one }))
  }
  const allLines = [...lines.values()].flat()

  // ---- What has changed since something was built

  const sameWords = (build) => (build?.same ?? []).filter(isObject)
  const packNow = id => d.pages.get(`packs/${id}.md`) ?? packs?.get(id) ?? null
  /** The lines that are different from those that a build was made from. */
  function since(part, build) {
    const own = d.part(part), from = isObject(build?.made_from) ? build.made_from : null
    const out = { rows: [], others: [], packs: [], parts: [], lost: [], from: build?.number ?? null, also: [], unknown: !from }
    if (!build || !from) return out
    const mine = new Set(own.pages), whole = new Set([d.first, d.meet].filter(id => id && !mine.has(id)))
    const was = [], is = []
    const fits = (id, hash) => from[id] === hash || build.also_fits?.[id] === hash || [build.also_fits?.[id]].flat().includes(hash)
    const pages = new Set([...Object.keys(from).filter(id => id.endsWith('.md') && !isPack(id)), ...own.pages])
    const others = []
    for (const id of pages) {
      const page = d.pages.get(id), other = whole.has(id) || (!mine.has(id) && [raw.config.first, d.first, d.meet, raw.config.meet].includes(id))
      if (page && fits(id, page.hash)) { if (!other) for (const line of page.lines) { was.push({ page: id, text: line.text }); is.push(line) } continue }
      if (!(id in from) && other) continue
      const text = id in from ? old.get(`${build.number}\n${id}`) ?? null : ''
      if (text === null) { out.lost.push(id); if (!other && page) { is.push(...page.lines.map(line => ({ ...line, lost: true }))) } else if (other) others.push({ page: id, was: null, is: null, lost: true }); continue }
      const before = id in from ? parsed(text).lines.map(line => ({ page: id, text: line.text })) : []
      if (other) { others.push({ page: id, before, now: page?.lines ?? [] }); continue }
      was.push(...before); if (page) is.push(...page.lines)
    }
    // What says the same in other words, and what has only moved, is no change.
    const said = sameWords(build), means = line => { let text = line.text; for (let i = 0; i < 20; i++) { const next = said.find(one => one.was === text && (one.page == null || one.page === line.page)); if (!next || next.is === text) break; text = next.is } return text }
    const compare = (before, after) => {
      const left = new Map()
      for (const line of after) left.set(line.text, [...left.get(line.text) ?? [], line])
      const gone = [], stays = new Set()
      const take = (line, text) => { const list = left.get(text); if (!list?.length) return false; const i = Math.max(0, list.findIndex(one => one.page === line.page)); stays.add(list.splice(i, 1)[0]); return true }
      const second = []
      for (const line of before) if (!take(line, line.text)) second.push(line)
      for (const line of second) if (!take(line, means(line))) gone.push(line)
      // A line that was added or taken out to say what the software does already is no change either.
      for (let i = gone.length - 1; i >= 0; i--) if (said.some(one => one.is === null && one.was === gone[i].text && one.page === gone[i].page)) gone.splice(i, 1)
      const come = after.filter(line => !stays.has(line) && !said.some(one => one.was === null && one.is === line.text && one.page === line.page))
      const rows = []
      // An old line and a new one belong together if they stand in the same place of their page.
      const usedGone = new Set(), usedCome = new Set()
      for (const page of new Set([...gone, ...come].map(line => line.page))) {
        const a = before.filter(line => line.page === page), b = after.filter(line => line.page === page)
        for (const row of beside(a.map(line => line.text), b.map(line => line.text))) if (row.change === 'edited' && gone.includes(a[row.was]) && come.includes(b[row.is])) { usedGone.add(a[row.was]); usedCome.add(b[row.is]); rows.push({ page, number: b[row.is].number ?? null, was: a[row.was].text, is: b[row.is].text }) }
      }
      // One that went to another page and was changed on the way.
      for (const line of come) if (!usedCome.has(line)) { const twin = gone.find(one => !usedGone.has(one) && one.page !== line.page && alike(one.text, line.text) > 0.7); if (twin) usedGone.add(twin); rows.push({ page: line.page, number: line.number ?? null, was: twin?.text ?? null, is: line.text }) }
      for (const line of gone) if (!usedGone.has(line)) rows.push({ page: line.page, number: null, was: line.text, is: null })
      const order = [...d.pages.keys()]
      return rows.sort((x, y) => order.indexOf(x.page) - order.indexOf(y.page) || (x.number ?? 1e9) - (y.number ?? 1e9))
    }
    const lostPages = new Set(out.lost)
    out.rows = compare(was, is.filter(line => !line.lost))
    out.others = others.flatMap(one => one.lost ? [{ page: one.page, number: null, was: null, is: null, lost: true }] : compare(one.before, one.now))
    out.own = [...lostPages].filter(id => mine.has(id) || !whole.has(id) && ![d.first, d.meet].includes(id))
    // The packs that it was made with.
    const named = d.packsOf(own), used = (build.packs ?? []).filter(isObject)
    for (const key of Object.keys(from).filter(isPack)) {
      const id = key.slice('packs/'.length).replace(/\.md$/, ''), now = packNow(id)
      if (!used.some(one => one.name === id) && used.length && !named.want.includes(id)) continue
      if (now && (now.hash === from[key] || [build.also_fits?.[key]].flat().includes(now.hash))) continue
      const onPage = named.want.includes(id) || d.pages.has(key)
      if (!now) { if (onPage) out.also.push(`The pack ${id} isn't there any more.`); continue }
      const text = old.get(`${build.number}\n${key}`) ?? null
      const rows = text === null ? [] : beside(parsed(text).lines.map(line => line.text), parsed(now.text).lines.map(line => line.text)).filter(row => !['unchanged', 'moved'].includes(row.change)).map(row => ({ was: row.was === null ? null : parsed(text).lines[row.was].text, is: row.is === null ? null : parsed(now.text).lines[row.is].text }))
      if (text !== null && !rows.length) continue
      // One that was only taken from the shelf, and stands on no page yet, leaves the part as it is.
      if (!onPage) out.shelf = [...out.shelf ?? [], id]; else out.packs.push({ name: id, how: 'changed', rows })
    }
    if (used.length || Object.keys(from).some(isPack) || build.packs) {
      const has = new Set([...used.map(one => one.name), ...Object.keys(from).filter(isPack).map(id => id.slice(6, -3))])
      for (const id of named.want) if (!has.has(id) && packNow(id) && [...own.pages].some(page => named.on.get(id) === page) && build.packs) out.packs.push({ name: id, how: 'new', rows: parsed(packNow(id).text).lines.map(line => ({ was: null, is: line.text })) })
      for (const id of named.without) if (used.some(one => one.name === id)) out.packs.push({ name: id, how: 'gone', rows: parsed(old.get(`${build.number}\npacks/${id}.md`) ?? '').lines.map(line => ({ was: line.text, is: null })) })
    }
    // The finished parts that it was made or last tried with.
    const last = raw.jobs.findLast(job => job.kind === 'check' && job.state === 'done' && (cut ? job.part === part : true) && job.number > build.number && (job.eyes ?? 'lines') !== 'wish' && isObject(job.made_from) && (job.build == null || job.build === build.number))
    for (const name of own.uses) {
      const now = builds.get(name)?.now?.files
      if (!now) continue
      const then = (last?.made_from ?? from)[`parts/${name}`] ?? from[`parts/${name}`]
      if (then !== undefined && then !== now) out.parts.push(name)
    }
    return out
  }

  /** The lines that a part is to mend, its own and those of the whole. */
  function mendsOf(part) {
    const own = (lines.get(part) ?? []).filter(line => line.mend && line.kind === 'not_true')
    const whole = part === '*' ? [] : (lines.get('*') ?? []).filter(line => {
      if (!line.mend || line.kind !== 'not_true' || !(line.in ?? []).includes(part)) return false
      // Done once this part was built with it since.
      const of = builds.get(part)
      return !of.all.some(job => job.in_use && time(job.started ?? job.ended) > time(line.when) && (job.changed ?? []).some(one => one.page === line.page && one.line === line.text))
    })
    const last = (lines.get(part) ?? []).length
    const theirs = part === '*' ? [] : left.mends(part).map((one, i) => ({ ...one, number: last + i + 1, by: 'tests', pack: true }))
    return { own, whole: [...whole, ...theirs] }
  }

  // ---- How each part stands

  const stocks = raw.known.stocks.stocks, last = stocks.at(-1) ?? null
  const setAside = line => {
    const one = last?.open?.find(one => one.page === line.page && one.line === line.text)
    if (!one || line.mend) return false
    // It comes back if something else is seen there, or if its part was made anew.
    if (line.kind === 'untried') { const now = builds.get(line.part)?.now; return !now || now.from != null || time(now.used?.[0]?.[0] ?? now.ended) <= time(last.when) }
    const then = line.list.findLast(other => time(other.entry.when) <= time(last.when))?.entry.answer
    return time(line.when) <= time(last.when) || (then !== undefined && then === line.answer)
  }
  const trying = new Map()
  for (const job of raw.jobs) if (RUNNING.includes(job.state) && job.kind === 'check') for (const one of job.trying ?? []) trying.set(`${job.part}\n${one}`, job.number)

  function dueOf(line) {
    const open = ['untried', 'stale', 'conflicting'].includes(line.kind)
    if (line.kind === 'accepted') return false
    if (line.kind === 'true' && line.matters && line.shown.entry.by === 'tests' && !line.list.some(one => one.how.counts && one.entry.by !== 'tests') && !setAside(line)) return true
    if (care === 'great' && line.matters && line.carried != null && line.kind !== 'conflicting') return true
    if (!open) return false
    if (line.kind === 'conflicting') return true
    if (setAside(line)) return false
    return care === 'little' ? Boolean(line.matters) : true
  }
  const ownThere = part => { const folder = d.folderOf(part); return raw.is ? raw.is(folder) : false }
  /** Software of one's own, while that is what is in use: before the app has built, or when what it tried is that. */
  const ownOf = (name, now) => {
    const found = raw.software?.[name] ?? null
    if (!now) return found
    return now.own ? found ?? { at: now.own, files: [], all: [] } : null
  }
  const parts = d.parts.map(part => {
    const own = lines.get(part.name), of = builds.get(part.name), now = of?.now ?? null
    const count = kind => own.filter(line => line.kind === kind).length
    const out = {
      name: part.name, page: part.page, lines: own, true: count('true'), not_true: count('not_true'), cannot_tell: count('cannot_tell'), accepted: count('accepted'), conflicting: count('conflicting'), stale: count('stale'),
      carried: own.filter(line => line.carried != null && ['true', 'not_true', 'cannot_tell', 'accepted'].includes(line.kind)).length, uses: part.uses, build: now,
    }
    out.due = own.filter(dueOf)
    if (part.name === '*') return out
    out.since = since(part.name, now)
    out.mends = mendsOf(part.name)
    out.replaced = out.since.parts
    out.tests = now?.tests ?? null
    const changed = out.since.rows.length + out.since.packs.length + out.since.own?.length > 0
    out.own = ownOf(part.name, now)
    // It is tried and not built. Only what the owner or a sorter found wrong with it is to be built.
    const mended = out.mends.own.length || out.mends.whole.length
    if (!now && out.own) out.state = out.not_true ? 'not_true' : out.due.length || own.every(line => !line.list.length) ? 'not_checked' : out.cannot_tell ? 'to_look_at' : 'done'
    else if (!now) {
      if (ownThere(part.name)) out.state = 'unknown'; else out.state = raw.hasKnown || raw.kind === 'folder' && !raw.looking ? 'never_built' : 'unknown'
    }
    else if (changed && !now.own || mended) { out.state = 'changed'; out.again = true }
    else if (out.not_true || now.tests?.not_ok?.length) out.state = 'not_true'
    else if (out.due.length) out.state = 'not_checked'
    else if (out.cannot_tell) out.state = 'to_look_at'
    else if (out.since.others.length || out.since.parts.length || out.since.unknown) out.state = 'perhaps_changed'
    else out.state = 'done'
    // What the page says now that it didn't when the part was built.
    if (!now?.own) for (const row of out.since.rows) if (row.is !== null) { const line = own.find(line => line.page === row.page && line.number === row.number); if (line) line.unmade = { was: row.was, proposal: proposalOf(row) } }
    out.gone = now?.own ? [] : out.since.rows.filter(row => row.is === null).map(row => ({ page: row.page, was: row.was }))
    return out
  })
  function proposalOf(row) { return raw.known.proposals.findLast(one => ['made', 'making'].includes(one.state) && (one.lines ?? []).some(line => line.page === row.page && line.text === row.is && line.out == null))?.number ?? null }
  const whole = parts.find(part => part.name === '*')
  if (whole) {
    const own = parts.filter(part => part !== whole), some = own.some(part => part.build || part.own)
    const tests = raw.jobs.findLast(job => job.kind === 'check' && job.tests && job.state === 'done')
    const newest = raw.jobs.findLast(job => job.kind === 'build' && job.in_use)
    whole.tests = tests && (!newest || tests.number > newest.number) ? tests.tests : null
    whole.gone = []
    whole.state = !some ? own.length && own.every(part => part.state === 'unknown') ? 'unknown' : 'never_built' : whole.not_true || whole.tests?.not_ok?.length ? 'not_true' : whole.due.length ? 'not_checked' : whole.cannot_tell ? 'to_look_at' : 'done'
  }

  return { d, raw, care, builds, lines, allLines, parts, part: name => parts.find(part => part.name === name), since, mendsOf, setAside, dueOf, basisOf, sourceOf, mattersAt, trying, last, jobOf }
}

/** The pages whose old words have to be fetched before `stateOf` can say what has changed: [{ number, page, print }]. */
export function wanted(d, packs) {
  const out = []
  for (const part of d.parts) {
    if (part.name === '*') continue
    const now = buildsOf(d.raw, part.name, d.cut).now
    if (!isObject(now?.made_from)) continue
    for (const [id, print] of Object.entries(now.made_from)) {
      if (!id.endsWith('.md')) continue
      const is = d.pages.get(id) ?? (isPack(id) ? packs?.get(id.slice(6, -3)) : null)
      if (is?.hash === print || (is && [now.also_fits?.[id]].flat().includes(is.hash))) continue
      out.push({ number: now.number, page: id, print })
    }
  }
  return out
}
