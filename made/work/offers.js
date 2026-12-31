// What would be done and what it could cost, and doing it once somebody has agreed (canon/app/service.md, "An offer").
import fs from 'node:fs'
import path from 'node:path'
import * as say from './messages.js'
import { BUT, OVER, asideOf, floorOf, lastCost, leastOf, needOf, share, sparedForTurning, unknownIn, unknownSays, usedBy, waitSays } from './money.js'
import { mayStart, othersOf } from './workers.js'
import { chunks } from './plans.js'
import { linesOf, wouldBe } from './lines.js'
import { purse } from './rounds.js'
import { picture } from './image.js'
import { Refusal, bad, cents, flat, hash, isObject, listed, many, money, now, random, readJson, remove, rowsOf, readText, short, sleep, words } from './util.js'

const REPORTED = 'That is what the worker reports. With a subscription it counts towards that, and isn\'t charged.'
const FROM = { part: 'what the same work cost here last time', project: 'what it cost for as many lines in this project', canon: 'what it cost in Canon\'s own project' }
export function offers(ctx) {
  const { k, place, mem, looks, plans, works, rounds, wants, made } = ctx, open = new Map(), checking = { count: 0, rows: [], noes: [] }, packs = new Map()

  const print = l => hash([...l.pages].map(([id, page]) => `${id}\n${page.text}`).join('\0') + JSON.stringify(l.config))
  const amount = (value, name) => { if (value === undefined || value === null || value === '') return null; const n = Number(value); if (!(n > 0) || !Number.isFinite(n)) throw bad(`\`${name}\` has to be more than nothing.`, 'Give a number, such as 5.'); return n }

  /** Works out what would be done: { kind, jobs, …, run }. */
  async function plan(given) {
    const input = { ...given }
    if (input.failed != null) return again(input)
    const l = await looks.look(), kinds = ['round', 'read', 'build', 'check', 'sort', 'sentences', 'say', 'light', 'explain', 'contradictions']
    if (!kinds.includes(input.kind)) throw bad(`There is no work of the kind ${input.kind}.`, `Choose among ${listed(kinds)}.`)
    if (l.looking && input.kind !== 'explain') throw new Refusal('looking', 'This project is only for looking, so nothing can be built or tried in it.', 'Make a copy of your own first.')
    if (!l.first && input.kind !== 'say' && l.pages.size > 1) throw unclear()
    if (!l.first && input.kind !== 'say') throw new Refusal('not_found', 'There is no description here yet, so there is nothing to work from.', 'Write down in one sentence what it should be, or bring your pages.')
    if (input.lines != null && !Array.isArray(input.lines)) throw bad('`lines` is a list of numbers.', 'Such as [3, 4].')
    if (input.builders != null && !(Number.isInteger(Number(input.builders)) && input.builders >= 1 && input.builders <= 6)) throw bad('Between one and six can build a part.', 'Give a number.')
    if (input.kind === 'build' && input.builders > 1) input.kind = 'round'
    const out = { input, l, print: print(l), given: { dollars: amount(input.dollars, 'dollars'), minutes: amount(input.minutes, 'minutes') }, says: [], needs: new Set(), commands: [], files: [], jobs: [] }
    await ({ round, build: round, check, sentences, light }[input.kind] ?? single)(out)
    return done(out)
  }
  /** One more row of the offer, with what the Keeper knows about its price. */
  async function row(out, one, about = {}) {
    const { worker, lines, ...rest } = one, price = await k.price({ kind: one.kind, part: one.part ?? null, lines: Array.isArray(lines) ? lines.length : lines ?? null, ...(one.kind === 'build' ? { anew: one.anew } : {}), ...(one.eyes ? { eyes: one.eyes } : {}), ...about })
    const is = { kind: one.kind, part: one.part ?? null, ...(one.eyes ? { eyes: one.eyes } : {}), worker: worker.kind === 'command' ? worker.command : worker.kind, model: worker.model ?? null, ...(worker.effort != null ? { effort: worker.effort } : {}), ...('anew' in rest ? { anew: rest.anew, why: rest.why } : {}), usual: price.usual, usual_minutes: price.usual_minutes, dollars: price.dollars, minutes: price.minutes, ...(rest.count ? { lines: rest.count } : {}) }
    // A change of a few lines isn't the same work as one of many, or as making it anew.
    if (one.kind === 'build' && !one.anew && price.from === 'part' && is.usual !== null && rest.count) {
      const was = out.l.jobs.filter(job => job.kind === 'build' && job.state === 'done' && job.part === one.part && (price.other || job.from != null)).sort((a, b) => a.number - b.number).at(-1)
      if (was?.lines > rest.count) is.usual = cents(is.usual * (0.3 + 0.7 * rest.count / was.lines))
    }
    Object.defineProperty(is, 'price', { value: price }); Object.defineProperty(is, 'who', { value: worker })
    if (rest.goes) is.goes = rest.goes
    out.jobs.push(is); return is
  }
  // The packs of the shelf are files in the worker's folder, like all the others.
  // `.canon-worker` lies in every worker's folder, so it is named with what goes along.
  const goes = async about => { try { const got = await k.goes(about); return { ...got, also: [...new Set([...got.also ?? [], '.canon-worker', ...about.kind === 'build' ? (got.packs ?? []).map(id => `shelf/${id}.md`) : []])].sort() } } catch { return undefined } }

  // ---- building, alone or in a round

  /** What one builder of a part needs at least, and what is set aside to try what it makes. */
  function pieceFor(l, name, lines, limit, alone = false) {
    const aside = alone ? 0 : asideOf(l.jobs, { part: name, lines, limit }), last = lastCost(l.jobs, { kind: 'build', part: name }), least = floorOf(l, leastOf(l.jobs, { kind: 'build', part: name, lines }) + (alone ? 0 : Math.max(aside, leastOf(l.jobs, { kind: 'check', part: name, lines, sort: true }))))
    return { name, aside, least, last: last === null ? null : last + aside / 2, lines, limit }
  }
  /** Who of them is started with this amount: { shares, off, says }. Refuses if nobody is. */
  function whoStarts(l, names, pieces, dollars) {
    const shares = share(dollars, pieces), off = [...new Set(shares.left.map(i => pieces[i].name))].filter(name => pieces.every((one, i) => one.name !== name || shares.left.includes(i))), fewer = [...new Set(shares.left.map(i => pieces[i].name))].filter(name => !off.includes(name)), says = []
    if (off.length === new Set(names).size) throw new Refusal('budget', `${money(dollars)} isn't enough to begin with: at least ${money(cents(Math.min(...pieces.map(one => one.least))))} ${l.left !== null && dollars === l.left ? `is needed, so ${money(cents(Math.min(...pieces.map(one => one.least)) - dollars))} are missing from the budget` : 'is needed'}.`, 'Give more, or ask for less.')
    if (off.length) says.push(waitSays(listed(off.map(l.call)), shares.enough))
    if (fewer.length) says.push(`Fewer build ${listed(fewer.map(l.call))} than you asked for, because the amount isn't enough for everybody. ${money(shares.enough)} would be enough for all.`)
    return { shares, off, says }
  }

  async function round(out) {
    const { l, input, given } = out, alone = input.kind === 'build'
    if (input.round != null) {
      const last = (await k.ask('rounds')).find(one => one.round === Number(input.round)), S = mem.get('rounds', String(input.round))
      if (!last) throw new Refusal('not_found', `There is no round ${input.round}.`, 'Look at the list of rounds.')
      if (last.state === 'running') throw new Refusal('busy', `Round ${input.round} is going on already.`, 'Wait until it is over.')
      if (last.state === 'asking') throw new Refusal('bad_input', `Round ${input.round} waits for your answers.`, 'Look at what is yours to decide.')
      if (!S || !['cut_off', 'waiting', 'stopped', 'failed'].includes(last.state)) throw new Refusal('not_found', `Nothing is left to do of round ${input.round}.`, 'Look at the next step.')
      const left = cents(S.dollars - S.spent)
      out.jobs = []; out.fixed = { dollars: left, minutes: Math.max(5, Math.round(S.minutes - S.used)) }; out.free = true
      for (const name of S.parts) await row(out, { kind: 'build', part: name, worker: S.worker, anew: S.fresh?.[name]?.anew ?? true, why: 'it goes on at the piece that broke off' })
      // Those for whom what is left isn't enough to begin with wait, and aren't listed with less.
      const unbuilt = out.jobs.filter(one => !S.done?.[`built:${S.turn}:${one.part}`]), pieces = unbuilt.map(one => { const lines = l.part(one.part)?.lines.length ?? 0; return { least: floorOf(l, leastOf(l.jobs, { kind: 'build', part: one.part, lines })), last: null, lines, limit: left } }), shares = share(left, pieces)
      if (unbuilt.length && shares.left.length === unbuilt.length) throw new Refusal('budget', `The ${money(left)} that are left aren't enough to begin with: at least ${money(Math.min(...pieces.map(one => one.least)))} is needed.`, 'Have it built again, with more.')
      if (unbuilt.length) {
        unbuilt.forEach((one, i) => { if (shares.dollars[i] === null) out.jobs.splice(out.jobs.indexOf(one), 1); else one.dollars = shares.dollars[i] })
        if (shares.left.length) out.says.push(waitSays(listed(shares.left.map(i => l.call(unbuilt[i].part))), cents(shares.enough + S.spent)))
        for (const one of out.jobs) if (!unbuilt.includes(one)) one.dollars = 0
      } else out.jobs.forEach(one => { one.dollars = down_(left / out.jobs.length) })
      out.says.push(`It goes on where it broke off, with the ${money(left)} that are left of what you agreed to.`)
      { const none = unknownSays(unknownIn(l.jobs.filter(job => ctx.mem.get('jobs', job.number)?.round === S.round), null)); if (none) out.says.push(none) }
      for (const worker of [S.worker, S.checker]) mayStart(place, worker, input)
      for (const name of S.parts) { const one = S.first?.[name] ?? await plans.toBuild(l, name, S.news), was = S.fresh?.[name]; out.says.push(anewSays(l, name, was && was.anew !== one.anew ? { anew: was.anew, why: 'that is how it was begun' } : one)) }
      out.building = S.parts; out.proposal = S.proposal
      out.run = async () => { const go = await rounds.goOn(Number(input.round)), over = rounds.over(go.round); return { jobs: await go.started, round: go.round, finished: over } }
      return
    }
    const chosen = ['new', 'change'].flatMap(name => Array.isArray(input[name]) ? input[name] : typeof input[name] === 'string' ? [input[name]] : [])
    let names = input.parts?.length ? plans.named(l, input.parts, { whole: false }) : input.everything === true ? l.free.map(part => part.name) : chosen.length ? plans.named(l, chosen, { whole: false }) : null
    if (!names) {
      const state = part => ['never_built', 'changed'].includes(part.state) || (part.state === 'unknown')
      names = l.free.filter(state).map(part => part.name)
      const perhaps = l.free.filter(part => part.state === 'perhaps_changed')
      if (perhaps.length) out.says.push(`${listed(perhaps.map(part => part.name))} ${perhaps.length === 1 ? 'is' : 'are'} left out, because only a page about the whole has changed. Name ${perhaps.length === 1 ? 'it' : 'them'} to have ${perhaps.length === 1 ? 'it' : 'them'} built all the same.`)
      if (!names.length && l.free.length === 1) names = [l.free[0].name]
      if (!names.length) throw new Refusal('not_found', 'Nothing has to be built.', 'Name a part to have it built all the same.')
    }
    names = [...new Set(names)]
    for (const name of names) { const busy = l.jobs.find(job => job.kind === 'build' && job.part === name && ['running', 'waiting'].includes(job.state)); if (busy) throw new Refusal('busy', `${l.call(name)} is being built already, by job ${busy.number}.`, 'Wait for it, or stop it.') }
    const worker = plans.who(l, 'build', input), checker = alone ? null : plans.who(l, 'check', input), eyes = input.eyes != null || Array.isArray(l.config.eyes) ? plans.eyesOf(l, input) : null, builders = Number(input.builders ?? 1), care = plans.careOf(l)
    const rows = [], limits = {}
    if (input.pick && out.l.left === null) out.pick = true
    if (!alone && (names.length > 1 || l.free.every(part => !l.inUse(part.name))) && !input.beside) { const read = await row(out, { kind: 'read', worker: checker }); read.message = say.read({ name: l.name, build: { dollars: 30, minutes: 120 }, cut: l.cut, dollars: read.dollars, minutes: read.minutes }) }
    for (const name of names) {
      const one = await plans.toBuild(l, name, normal(input, names)), { message } = await plans.buildParts(l, one, { beside: names.filter(other => other !== name).slice(0, Math.max(1, l.config.limits?.at_once ?? 3) - 1) }), part = l.part(name)
      const all = input.beside ? input.lines_of?.[name] ?? one.lines : one.lines
      for (let i = 0; i < builders; i++) { const is = await row(out, { kind: 'build', part: name, worker, anew: one.anew, why: one.why, lines: all, count: all, goes: await goes({ kind: 'build', part: name, from: one.goesOn ?? one.from, ...(input.proposal != null ? { proposal: input.proposal } : {}) }) }); limits[name] = is.dollars; if (given.minutes) is.minutes = Math.min(is.minutes, given.minutes); is.message = message({ dollars: is.dollars, minutes: is.minutes }); rows.push({ name, is, one, lines: all }) }
      const { price } = rows.at(-1).is
      out.says.push(anewSays(l, name, one))
      if (price.over) out.says.push(`${l.call(name)}: the same work took ${money(price.last.cost)} the last time, and the limit in canon.json is ${money(price.dollars)}.`)
      if (one.goesOn != null) out.says.push(`${l.call(name)} goes on from build ${one.goesOn}, which ${say.stood(one.stood)}. Choose to make it anew to begin again.`)
      if (part.again >= 5 && !one.anew) { const anew = await k.price({ kind: 'build', part: name, anew: true, lines: part.lines.length }); out.says.push(`${l.call(name)} was changed ${part.again} times in a row. Making it anew would show whether its pages still say everything${anew.usual !== null ? `, and usually costs ${money(anew.usual)}` : ''}.`) }
      if (!one.anew) { const told = new Set(one.found.map(line => line.text)); for (const line of part.lines) if (line.answer === false && !line.accepted && !told.has(line.text)) out.says.push(`What was seen at "${short(line.text, 100)}" isn't told to the builder, because the line is another one now.`) }
      out.files.push(...made.foreign(l, name))
    }
    if (!alone) {
      const anew = rows.some(one => one.one.anew)
      for (const name of names) { const lines = l.part(name).lines, one = rows.find(row => row.name === name), n = one.one.anew ? one.lines : one.one.lines, tried = care === 'little' ? lines.filter(line => line.matters).length || n : n; for (const chunk of chunks(Array.from({ length: Math.max(1, tried) }))) { const is = await row(out, { kind: 'check', part: name, eyes: 'lines', worker: checker, lines: chunk.length, count: chunk.length, goes: await goes({ kind: 'check', part: name }) }); is.message = await preview(l, name, 'lines', lines.slice(0, chunk.length), is) } }
      if (l.cut && anew && l.part('*')?.lines.length) for (const chunk of chunks(l.part('*').lines)) { const is = await row(out, { kind: 'check', part: '*', eyes: 'lines', worker: checker, lines: chunk.length, count: chunk.length, goes: await goes({ kind: 'check', part: '*', lines: chunk.length }) }); is.message = await preview(l, '*', 'lines', chunk, is) }
      const matter = names.flatMap(name => l.part(name).lines.filter(line => line.matters))
      if (eyes ? eyes.includes('missed') : care !== 'little' && matter.length) if (matter.length) { const is = await row(out, { kind: 'check', part: names.length === 1 ? names[0] : l.cut ? '*' : names[0], eyes: 'missed', worker: checker, lines: matter.length, count: matter.length, goes: await goes({ kind: 'check', part: names.length === 1 ? names[0] : l.cut ? '*' : names[0], lines: matter.length }) }); is.message = await preview(l, names[0], 'missed', matter, is) }
      if ((eyes ? eyes.includes('wish') : true) && rows.some(one => one.one.anew || one.one.lines > 10)) { const is = await row(out, { kind: 'check', part: l.cut ? '*' : names[0], eyes: 'wish', worker: checker, goes: await goes({ kind: 'check', part: l.cut ? '*' : names[0] }) }); is.message = await preview(l, names[0], 'wish', [], is); out.says.push(`Somebody who has seen no page tries it with these wishes: ${plans.wishes(l).map((one, i) => `${i + 1}. ${one}`).join(' ')}`) }
      const sort = await row(out, { kind: 'sort', worker: checker, goes: await goes({ kind: 'sort' }) }); sort.message = say.sort({ name: l.name, findings: '(what comes of it)', matters: [], proposal: null, dollars: sort.dollars, minutes: sort.minutes })
      await turning(out, names, checker)
      out.says.unshift(`It ${out.jobs.some(one => one.kind === 'read') ? 'reads the pages first, then ' : ''}builds ${listed(names.map(l.call))}, has somebody else try ${names.length === 1 ? 'it' : 'them'}, and mends what the pages say clearly.`)
    }
    if (names.length === 1 && !alone && builders > 1) out.says.push(`${builders} build it at once, each is tried, and the best one is taken.`)
    const near = alone ? l.free.filter(part => !names.includes(part.name) && l.inUse(part.name) && (part.uses ?? []).some(one => names.includes(one?.name ?? one))) : []
    if (near.length) out.says.push(`Afterwards ${listed(near.map(part => part.name))} should be tried as well, because ${near.length === 1 ? 'it uses' : 'they use'} what is built.`)
    // The limit of a part holds for everything that is done to it together.
    let dollars = cents(names.reduce((sum, name) => sum + limits[name] * (alone ? builders : 1), 0)); if (l.left !== null) dollars = Math.min(dollars, l.left)
    out.most = dollars; if (given.dollars) dollars = l.left !== null ? Math.min(given.dollars, l.left) : given.dollars
    const wave = Math.max(1, Math.ceil(names.length * builders / l.at_once), rounds.levels(l, names).length), minutes = given.minutes ?? Math.max(...rows.map(one => one.is.minutes)) * wave
    // What each step gets, so that all of them together are never more than the whole.
    const pieces = rows.map(({ name, lines }) => pieceFor(l, name, lines, limits[name], alone))
    const { shares, off, says } = whoStarts(l, names, pieces, dollars); out.says.push(...says)
    // Nobody is listed with too little to begin. The builds, each with trying and sorting it, come first. Who reads before,
    // and who looks in another way, comes along as far as something is left for them.
    const leastFor = one => floorOf(l, one.kind === 'check' ? leastOf(l.jobs, { kind: 'check', part: one.part, eyes: one.eyes, lines: one.lines ?? 0 }) : leastOf(l.jobs, { kind: one.kind }))
    const extra = one => one.kind === 'read' || one.kind === 'sentences' || (one.kind === 'check' && (one.eyes !== 'lines' || one.part === '*'))
    let free = dollars - pieces.reduce((sum, one, i) => sum + (shares.dollars[i] === null ? 0 : one.least), 0)
    const rest = [], without = []
    // Turning lines into tests is what is left out first, so it is looked at after everybody else.
    for (const one of out.jobs.filter(one => one.kind !== 'build').sort((a, b) => (a.kind === 'sentences') - (b.kind === 'sentences'))) {
      if (off.includes(one.part)) without.push(one)
      else if (!extra(one)) rest.push(one)
      else if (leastFor(one) <= free + 1e-6) { rest.push(one); free -= leastFor(one) }
      else {
        without.push(one)
        if (one.kind === 'read') out.says = out.says.map(said => said.replace('It reads the pages first, then builds', 'It builds'))
        if (one.eyes === 'wish') out.says = out.says.filter(said => !said.startsWith('Somebody who has seen no page tries it'))
        if (one.kind === 'sentences') { out.says.push(turningSays([l.call(one.part)], cents(dollars + leastFor(one) - Math.max(0, free)))); continue }
        out.says.push(`${one.kind === 'read' ? 'Nobody is counted on to read the pages first' : one.eyes === 'wish' ? 'Nobody is counted on to try it with wishes' : one.eyes === 'missed' ? 'Nobody is counted on to look for what was missed' : 'The whole isn\'t counted on to be tried'}, because the amount isn't sure to be enough for that as well. It happens only if the others need less than they may. ${money(cents(dollars + leastFor(one) - Math.max(0, free)))} would make sure of it.`)
      }
    }
    const started = rows.map((one, i) => ({ one, share: shares.dollars[i], least: floorOf(l, leastOf(l.jobs, { kind: 'build', part: one.name, lines: one.lines })) })).filter(row => row.share !== null)
    const lows = rest.map(leastFor), wish = rest.map((one, i) => Math.max(lows[i], Math.min(one.dollars, one.usual ? one.usual * 1.25 : 0)))
    const builds = started.reduce((sum, row) => sum + row.least, 0), low = lows.reduce((sum, n) => sum + n, 0), want = wish.reduce((sum, n, i) => sum + n - lows[i], 0), spare = Math.max(0, dollars - builds - low)
    const more = want > 0 ? Math.min(1, spare / 2 / want) : 0
    rest.forEach((one, i) => { one.dollars = down_(lows[i] + (wish[i] - lows[i]) * more) })
    const left_ = dollars - rest.reduce((sum, one) => sum + one.dollars, 0) - builds, all_ = started.reduce((sum, row) => sum + row.share, 0)
    for (const row of started) row.one.is.dollars = down_(Math.max(0.01, row.least + left_ * row.share / Math.max(0.01, all_)))
    // Whoever isn't started isn't listed among those who work.
    for (const [i, one] of rows.entries()) if (shares.dollars[i] === null) out.jobs.splice(out.jobs.indexOf(one.is), 1)
    for (const one of without) out.jobs.splice(out.jobs.indexOf(one), 1)
    out.fixed = { dollars, minutes: whole(minutes) }
    await trust(out, worker, checker)
    const begin = async agreed => {
      const parts = names.filter(name => !off.includes(name)), about = { parts, dollars, minutes: whole(minutes), builders, proposal: input.proposal ?? null, beside: Boolean(input.beside), worker, checker, eyes, news: normal(input, names), agreed: [...agreed], again: input.again_lines ?? [], once: null, asker: input.from_worker ?? null }
      const go = await rounds.begin(about), over = rounds.over(go.round); return { jobs: await go.started, round: go.round, finished: over }
    }
    out.building = names; out.proposal = input.proposal ?? null
    if (alone) out.run = async agreed => buildAlone(l, rows.map((one, i) => ({ ...one, dollars: shares.dollars[i] })).filter(one => one.dollars !== null), { dollars, minutes: whole(minutes), worker, agreed: [...agreed], limits })
    else out.run = async agreed => {
      if (!rounds.going() && !rounds.queued()) return begin(agreed)
      let done; const finished = new Promise(ok => { done = ok })
      rounds.wait(async () => { try { await (await begin(agreed)).finished } finally { done() } }); return { jobs: [], round: null, waits: true, says: 'Another round is going on. This one begins by itself when it is over.', finished }
    }
  }
  const turningSays = (names, enough) => `Turning the lines of ${listed(names)} into tests is left out, because the amount isn't enough for that as well. ${money(enough)} would be enough for all.`
  const anewSays = (l, name, one) => `${l.call(name)} is ${one.anew ? 'made anew' : 'changed'}, because ${one.why.replace(/\.$/, '')}.`
  const normal = (input, names) => Object.fromEntries(['new', 'change'].map(name => [name, input[name] === true ? names : [input[name] ?? []].flat()]))
  const whole = n => n < 5 ? n : Math.ceil(n)
  const down_ = n => Math.floor(n * 100 + 1e-6) / 100
  async function preview(l, name, eyes, lines, is) { const own = lines.filter(Boolean); try { return (await plans.checkMessage(l, name, eyes, own))({ dollars: is.dollars, minutes: is.minutes }) } catch { return null } }

  /** Only building: each part takes its place as soon as all are done. */
  async function buildAlone(l, rows, { dollars, minutes, worker, agreed }) {
    const bag = purse(dollars), time = works.clock(), begun = [], fine = []
    for (const one of rows) {
      const { number } = await k.begin({ kind: 'build', part: one.name, worker: worker.kind, model: worker.model, effort: worker.effort, dollars: one.dollars, minutes: one.is.minutes, state: 'waiting', ...(one.one.from != null ? { from: one.one.from, about: one.one.given } : {}) })
      bag.set(number, one.dollars); begun.push({ ...one, number })
    }
    ctx.tell(['jobs', 'status'])
    const over = (async () => {
      for (const level of rounds.levels(l, [...new Set(begun.map(one => one.name))])) await Promise.all(begun.filter(one => level.includes(one.name)).map(async one => {
        const { message, before } = await plans.buildParts(l, one.one, { beside: level.filter(name => name !== one.name) })
        const end = await works.build({ kind: 'build', number: one.number, part: one.name, call: l.call(one.name), worker, dollars: one.dollars, minutes: Math.max(0.01, Math.min(one.is.minutes, minutes - time.ms() / 60000)), builds: fine.map(one => one.number), message, before, lines: null, book: used => bag.book(one.number, used), allot: () => bag.allot(one.number, leastOf(l.jobs, { kind: 'build', part: one.name, lines: one.lines }), one.is.price.dollars) })
        if (end.left) return
        bag.done(one.number, end.used); if (end.fine) fine.push({ ...one, ...end })
      }))
      if (fine.length) await takeIn(fine, agreed)
      // After a build the quick tests are tried, also when nobody tries it otherwise.
      for (const one of fine) await ctx.tests.tryPart(one.name, { suite: 'quick' })
      await ctx.after(); ctx.message(`${l.name}: ${fine.length ? `${listed(fine.map(one => l.call(one.name)))} ${fine.length === 1 ? 'is' : 'are'} built.` : 'the build came to nothing. Look at why.'}`)
    })()
    ctx.background(over)
    return { jobs: begun.map(one => one.number), round: null, finished: over }
  }
  async function takeIn(fine, agreed) {
    try { await k.use(fine.map(one => one.number), { agreed: agreed.includes('replace') ? ['replace'] : [] }); for (const one of fine) works.became(one.number, { used: true, why: null }) } catch (error) { for (const one of fine) await k.job(one.number, { why: `It is finished, and isn't in use: ${error.message}` }) }
  }

  // ---- trying

  async function check(out) {
    const { l, input, given } = out, checker = plans.who(l, 'check', input)
    let names = input.parts?.length ? plans.named(l, input.parts) : l.parts.filter(part => part.name !== '*' ? l.inUse(part.name) || part.own : l.free.some(one => l.inUse(one.name))).map(part => part.name)
    if (!names.length) throw new Refusal('not_found', 'Nothing is built yet, so nothing can be tried.', 'Have it built first.')
    for (const name of names) if (name !== '*' && !l.inUse(name) && !l.part(name).own) throw new Refusal('not_found', `${l.call(name)} isn't built yet, so it can't be tried.`, 'Have it built first.')
    if (input.lines && names.length > 1) { if (l.cut && !input.parts?.length) throw bad('It isn\'t clear which part these lines belong to.', 'Name the part as well.'); names = names.slice(0, 1) }
    const eyes = plans.eyesOf(l, input), only = input.lines || input.carried || input.matters, list = [], matter = []
    let busy = 0, asked = 0
    for (const name of names) {
      const part = l.part(name), got = plans.toCheck(l, name, input); busy += got.busy; asked += got.asked
      if (eyes.includes('lines') && got.lines.length) list.push({ part: name, eyes: 'lines', lines: got.lines })
      const deep = part.lines.filter(line => line.answer === true && !line.stale && !got.lines.some(one => one.number === line.number) && (input.everything || input.missed === 'all' || line.matters))
      if (input.missed && (deep.length || got.lines.some(line => line.matters))) list.push({ part: name, eyes: 'missed', lines: deep.length ? deep : got.lines.filter(line => line.matters), after: !deep.length })
      else if (eyes.includes('missed') && !input.matters && !only) { const due = got.lines.filter(line => line.matters || (input.eyes && !eyes.includes('lines'))); const goal = input.eyes && !eyes.includes('lines') ? part.lines.filter(line => line.answer === true) : due; if (goal.length) list.push({ part: name, eyes: 'missed', lines: goal, after: eyes.includes('lines') }) }
      matter.push(...got.lines.filter(line => line.matters).map(line => ({ ...line, part: name })))
    }
    // Somebody who has never seen it comes when a part is new, or when more than ten of its lines have changed.
    const newcomer = !input.eyes && !Array.isArray(l.config.eyes) && !only && names.some(name => {
      const build = name !== '*' && l.inUse(name)
      return build && build.worker !== null && (build.from == null || (build.changed?.length ?? 0) > 10) && !l.jobs.some(job => job.kind === 'check' && job.eyes === 'wish' && job.state === 'done' && job.number > build.number && (job.part === name || job.part === '*'))
    })
    if ((eyes.includes('wish') && input.eyes) || newcomer) list.push({ part: l.cut && names.includes('*') ? '*' : names[0], eyes: 'wish', lines: [] })
    if (!list.length) {
      if (busy) throw new Refusal('nothing', `Every line that was asked for is being tried already, by ${listed(l.jobs.filter(job => job.kind === 'check' && ['running', 'waiting'].includes(job.state)).map(job => `job ${job.number}`))}.`, 'Wait for it.')
      throw new Refusal('not_found', input.missed ? 'Nobody could have missed anything yet: no line that matters most was called true.' : asked === 0 && only ? 'No line fits that.' : 'Every line that has to be tried has an answer.', 'Ask for `again` to try them all once more.')
    }
    for (const one of list) for (const lines of one.eyes === 'wish' ? [[]] : chunks(one.lines)) { const is = await row(out, { kind: 'check', part: one.part, eyes: one.eyes, worker: checker, lines: lines.length || null, count: lines.length, goes: await goes({ kind: 'check', part: one.part, lines: lines.length }) }); if (given.minutes) is.minutes = Math.min(is.minutes, given.minutes); is.message = await preview(l, one.part, one.eyes, lines, is); is.lines_ = lines; Object.defineProperty(is, 'lines_', { enumerable: false }) }
    if (busy) out.says.push(`${many(busy, 'line')} ${busy === 1 ? 'is' : 'are'} left out, because another job tries ${busy === 1 ? 'it' : 'them'} at this moment.`)
    if (list.some(one => one.eyes === 'wish')) out.says.push(`The wishes: ${plans.wishes(l).map((one, i) => `${i + 1}. ${one}`).join(' ')}`)
    const sort = await row(out, { kind: 'sort', worker: checker, goes: await goes({ kind: 'sort' }) }); sort.message = say.sort({ name: l.name, findings: '(what comes of it)', matters: [], proposal: null, dollars: sort.dollars, minutes: sort.minutes })
    const turns = await turning(out, names, checker)
    if (matter.length && !input.matters) { const price = await k.price({ kind: 'check', part: names.length === 1 ? names[0] : null, lines: matter.length }); out.matters = { lines: matter.length, usual: price.usual, dollars: Math.min(price.dollars, l.left ?? Infinity) } }
    // The limit is for each part and each way of looking.
    const pieces = out.jobs.filter(one => one.kind === 'check'), groups = new Map(); for (const one of pieces) groups.set(`${one.part} ${one.eyes}`, Math.max(groups.get(`${one.part} ${one.eyes}`) ?? 0, one.dollars))
    let dollars = cents([...groups.values()].reduce((sum, n) => sum + n, 0) + turns.reduce((sum, one) => sum + one.dollars, 0)); if (l.left !== null) dollars = Math.min(dollars, l.left)
    out.most = dollars; if (given.dollars) dollars = l.left !== null ? Math.min(given.dollars, l.left) : given.dollars
    // Whoever names more than the offer did raises the limit of each part with it.
    const caps = new Map([...groups].map(([name, n]) => [name, n * Math.max(1, dollars / Math.max(0.01, out.most))])), capOf = one => caps.get(`${one.part} ${one.eyes}`)
    const sortAt = Math.min(sort.dollars, Math.max(0.4, leastOf(l.jobs, { kind: 'sort' }))), aside = Math.min(sortAt, dollars / 3)
    // Turning is paid only out of what trying doesn't need, so no check gets less for it than it takes.
    const needed = pieces.reduce((sum, one) => sum + needOf(l, { part: one.part, eyes: one.eyes, lines: one.lines ?? 0, limit: one.dollars }), 0), least = floorOf(l, leastOf(l.jobs, { kind: 'sentences' }))
    const turned = sparedForTurning(dollars - aside - needed, turns.map(one => one.dollars), least), turnFor = turned.reduce((sum, n) => sum + (n ?? 0), 0)
    const shares = share(dollars - aside - turnFor, pieces.map(one => ({ least: floorOf(l, leastOf(l.jobs, { kind: 'check', part: one.part, lines: one.lines ?? 0, eyes: one.eyes })), last: lastCost(l.jobs, { kind: 'check', part: one.part, eyes: one.eyes }), lines: one.lines || 10, limit: one.dollars, group: `${one.part} ${one.eyes}`, cap: capOf(one) })))
    if (shares.left.length === pieces.length) { const lowest = Math.min(...pieces.map(one => floorOf(l, leastOf(l.jobs, { kind: 'check', part: one.part, lines: one.lines ?? 0, eyes: one.eyes })))), need = cents(Math.max(lowest + leastOf(l.jobs, { kind: 'sort' }), Math.min(1.5 * lowest, lowest + sortAt))); throw new Refusal('budget', `${money(dollars)} isn't enough to begin with: ${money(need)} would be${l.left !== null && dollars === l.left ? `, so ${money(cents(Math.max(0.01, need - dollars)))} are missing from the budget` : ''}.`, 'Give more, or ask for fewer lines.') }
    if (shares.left.length) out.says.push(waitSays(listed([...new Set(shares.left.map(i => `${l.call(pieces[i].part)}${pieces[i].eyes === 'lines' ? '' : pieces[i].eyes === 'wish' ? ' with a wish' : ' for what was missed'}`))]), cents(shares.enough + aside)))
    pieces.forEach((one, i) => { one.dollars = shares.dollars[i] ?? 0 }); sort.dollars = down_(aside)
    // Whoever isn't started isn't listed among those who work.
    for (const [i, one] of pieces.entries()) if (shares.dollars[i] === null) out.jobs.splice(out.jobs.indexOf(one), 1)
    const minutes = given.minutes ?? Math.max(...pieces.map(one => one.minutes)) * Math.max(1, Math.ceil(pieces.length / l.at_once)) + 10
    out.fixed = { dollars, minutes: whole(minutes) }
    await trust(out, null, checker, list)
    const out_ = turns.filter((one, i) => turned[i] === null)
    turns.forEach((one, i) => { if (turned[i] === null) out.jobs.splice(out.jobs.indexOf(one), 1); else one.dollars = turned[i] })
    if (out_.length) out.says.push(turningSays(out_.map(one => l.call(one.part)), cents(needed + sortAt + turns.reduce((sum, one, i) => sum + (turned[i] ?? Math.min(least, one.price.dollars)), 0))))
    out.run = () => checkAlone(l, list, { dollars, minutes: whole(minutes), checker, aside, caps, names })
  }
  async function checkAlone(l, list, { dollars, minutes, checker, aside, caps = new Map(), again = false, names = [] }) {
    const bag = purse(dollars), time = works.clock()
    const left = () => Math.max(0.01, minutes - time.ms() / 60000), limit = (part, eyes) => caps.get(`${part} ${eyes}`) ?? dollars
    bag.set('sort', aside); checking.count++
    let first_, late, early, testing, held = [], unpaid = [], release = () => {}
    const numbers = [], options = { bag, limit, minutes: left, worker: checker }, verdicts = new Map(), noes = new Map()
    try {
      // Lines that are nothing for a program are tried at once. The others wait for the tests, so that nobody is paid for what these can tell.
      const now_ = list.filter(one => !one.after), wait = []
      late = list.filter(one => one.after)
      early = await rounds.untestable(now_)
      for (const name of names) if (await ctx.tests.about(name)) wait.push(name)
      if (!wait.length) early = now_
      // What waits for the tests, and what trying takes, is set aside before anything is turned.
      const later = wait.length ? [...rounds.minus(now_, early), ...now_.filter(one => one.eyes === 'wish')] : []
      const leastFor = one => floorOf(l, leastOf(l.jobs, { kind: 'check', part: one.part, lines: one.lines.length, eyes: one.eyes }))
      const needed = now_.reduce((sum, one) => sum + needOf(l, { part: one.part, eyes: one.eyes, lines: one.lines.length, limit: limit(one.part, one.eyes) }), 0), turns = []
      for (const name of wait) { const lines = await ctx.tests.todo(l, name); if (lines.length) turns.push({ name, lines, price: await k.price({ kind: 'sentences', part: name }) }) }
      const least = floorOf(l, leastOf(l.jobs, { kind: 'sentences' })), turned = sparedForTurning(dollars - aside - needed, turns.map(one => one.price.dollars), least)
      turns.forEach((one, i) => { one.dollars = turned[i]; if (turned[i] !== null) bag.set(`turn ${one.name}`, turned[i]) })
      const shares = share(Math.max(0, bag.left()), now_.map(one => ({ least: leastFor(one), last: lastCost(l.jobs, { kind: 'check', part: one.part, eyes: one.eyes }), lines: one.lines.length || 10, limit: limit(one.part, one.eyes) })))
      // Held until they are taken up, also against the limit of their part, so that who is tried at once doesn't take it all.
      const holding = later.map((one, i) => { const id = `later ${i}`; bag.set(id, Math.max(0, Math.min(bag.left(), leastFor(one))), `${one.part} ${one.eyes}`); return id })
      release = () => holding.forEach(id => bag.done(id, 0))
      first_ = early.length ? await rounds.trying(l, early, options) : null
      numbers.push(...first_?.numbers ?? [])
      // The check is begun now and waits, so that whoever asked for it has it, also when it only begins after the tests.
      // For whom there isn't enough gets no job, and is named as before.
      const shareOf = one => shares.dollars[now_.findIndex(other => other.part === one.part && other.eyes === one.eyes)]
      unpaid = later.filter(one => shareOf(one) === null)
      held = await rounds.hold(l, later.filter(one => shareOf(one) !== null), { dollars: later.filter(one => shareOf(one) !== null).map(shareOf), minutes: left, worker: checker })
      numbers.push(...held.map(one => one.number))
      if (wait.length) {
        let begun; const started = new Promise(done => { begun = done })
        testing = (async () => {
          await Promise.all(turns.filter(one => one.dollars !== null).map(async ({ name, lines, price, dollars: kept }) => {
            const id = `turn ${name}`, mine = bag.allot(id, least, kept); if (mine === null) return
            const { number } = await k.begin({ kind: 'sentences', part: name, lines: lines.map(line => line.number), worker: checker.kind, model: checker.model, effort: checker.effort, dollars: mine, minutes: Math.min(price.minutes, left()), state: 'waiting' })
            numbers.push(number); begun()
            const end = await ctx.tests.turn(number, name, { worker: checker, dollars: mine, minutes: Math.min(price.minutes, left()), book: used => bag.book(id, used) })
            if (!end.left) bag.done(id, end.used ?? 0)
          }))
          for (const name of wait) {
            const got = await ctx.tests.tryPart(name, { begun: number => { numbers.push(number); begun() } })
            if (got?.needs) ctx.message(`${l.name}: ${got.needs}`)
            if (got?.noes) { noes.set(name, got.noes); for (const [at, is] of rounds.told(await looks.look(), { [name]: got })) verdicts.set(at, is) }
          }
        })().catch(error => { if (process.env.CANON_DEBUG) console.error(error); ctx.message(`${l.name}: the tests from the pages couldn't be tried: ${short(error.message, 300)}`) })
        await Promise.race([started, testing])
      }
      if (!numbers.length && !late.length && !wait.length) throw new Refusal('nothing', 'Every line that was asked for is being tried by another job already.', 'Wait for it.')
    } catch (error) { checking.count--; throw error }
    const over = (async () => {
      const rows = [], never = []
      let gone = false
      if (testing) await time.apart(testing)
      const take = async go => { const got = await go.over; gone ||= got.gone; rows.push(...got.list); never.push(...go.leftOut) }
      const halted = () => rows.some(row => row.state === 'stopped')
      if (first_) await take(first_)
      // What the tests have told is taken out of what waited for them.
      const waited = [...held, ...unpaid].map(one => ({ ...one, lines: one.lines.filter(line => !verdicts.has(`${one.part}\n${line.page}\n${line.text}`)) })).filter(one => one.number !== undefined || one.eyes === 'wish' || one.lines.length)
      release()
      if (waited.length && !gone) await take(await rounds.trying(l, waited, options))
      // Whoever looks for what was missed gets the lines that were called true just now.
      const next = late.map(one => { const got = rows.filter(row => row.part === one.part && row.eyes === 'lines').flatMap(row => row.answers), is = line => got.find(row => row.line === line.number)?.answer ?? verdicts.get(`${one.part}\n${line.page}\n${line.text}`)?.answer; return { ...one, lines: one.lines.filter(line => is(line) === true), known: got.filter(row => row.answer !== true).map(row => ({ text: row.text, saw: row.saw || 'nobody could tell' })) } }).filter(one => one.lines.length)
      if (next.length && !gone && !halted()) await take(await rounds.trying(l, next, options))
      if (!gone) {
        const more = await rounds.leftovers(l, rows, never, options, { stopped: halted })
        rows.push(...more.rows)
        if (more.still && !halted()) { const says = `${many(more.still, 'line')} couldn't be got to, because the money or the time for the check was used up.`; mem.set('byHand', 'untried', { at: now(), says }); ctx.message(`${l.name}: ${says}`) }
        else if (!halted()) mem.set('byHand', 'untried', null)
      }
      // At the end the faults are planted that no sentence has noticed yet.
      if (testing && !gone && !halted()) for (const name of noes.keys()) await ctx.tests.tryPart(name, { suite: 'proof', faults: true })
      checking.count--; checking.rows.push(...rows); checking.noes.push(...[...noes].map(([part, list]) => ({ part, noes: list })))
      if (gone) return
      // When several checks go on at the same time, one sort after the last of them goes through what came of all.
      if (checking.count) return
      const all = checking.rows, tried = checking.noes; checking.rows = []; checking.noes = []; bag.done('sort', 0)
      const seen = await looks.look(), tested = ctx.tests.findings(seen, tried), text = all.length && all.every(row => row.state === 'stopped') ? '' : [await rounds.findings(seen, all), tested.text].filter(Boolean).join('\n\n')
      if (text) await rounds.sorting(seen, text, { bag, minutes: () => Math.min(10, left()), worker: checker, tested: tested.items })
      await rounds.againOutside(await looks.look(), all)
      await ctx.after(); ctx.message(`${l.name}: ${(await k.ask('standing'))[0]?.text ?? 'somebody has tried it.'}`)
    })()
    ctx.background(over)
    return { jobs: [...numbers], round: null, ...(numbers.length ? { again } : {}) }
  }

  // ---- tests from the pages

  /** A row of the offer for each part that has lines to turn, and what it has to be asked before the pack may run. */
  async function turning(out, names, worker) {
    const rows = []
    for (const name of names) {
      const lines = await ctx.tests.todo(out.l, name); if (!lines.length) continue
      const is = await row(out, { kind: 'sentences', part: name, worker, lines: lines.length, count: lines.length })
      is.message = say.sentences({ name: out.l.name, places: null, dollars: is.dollars, minutes: is.minutes }); rows.push(is)
    }
    const not = await ctx.tests.unagreed(out.l, names)
    if (not.length) out.says.push(`The tests from the pages are left out until somebody has agreed to run ${listed(not.map(one => one.shown))}. \`canon verify\` asks about it.`)
    return rows
  }
  /** The parts that have something to try: what is in use, software that was there, and the whole over them. */
  const testable = l => l.parts.filter(part => part.lines.length && (part.name !== '*' ? l.inUse(part.name) || part.own : l.free.some(one => l.inUse(one.name)))).map(part => part.name)
  async function mustAgree(l, names, agreed) {
    const not = await ctx.tests.unagreed(l, names); if (!not.length) return
    if (!agreed.includes('trust')) { const seen = listed(not.map(one => one.shown)); throw new Refusal('trust', `This came with the project, and would run on this computer: ${seen}`, 'Read it. If it may run, agree to `trust`.', { command: not.map(one => one.shown).join('\n') }) }
    for (const one of not) await k.agree(one.key)
  }
  async function sentences(out) {
    const { l, input, given } = out, worker = plans.who(l, 'check', input)
    const names = input.parts?.length ? plans.named(l, input.parts) : l.parts.filter(part => part.lines.length).map(part => part.name)
    for (const name of names) {
      const lines = await ctx.tests.todo(l, name); if (!lines.length) continue
      const is = await row(out, { kind: 'sentences', part: name, worker, lines: lines.length, count: lines.length }); is.minutes = given.minutes ?? is.minutes
      is.message = say.sentences({ name: l.name, places: null, dollars: is.dollars, minutes: is.minutes })
    }
    if (!out.jobs.length) throw new Refusal('nothing', 'Every line is turned already, or there is no pack that could try any.', 'Have them tried.')
    let dollars = cents(out.jobs.reduce((sum, one) => sum + one.dollars, 0)); if (l.left !== null) dollars = Math.min(dollars, l.left); out.most = dollars
    if (given.dollars) dollars = l.left !== null ? Math.min(given.dollars, l.left) : given.dollars
    const share_ = dollars / out.jobs.reduce((sum, one) => sum + one.dollars, 0); for (const one of out.jobs) one.dollars = down_(one.dollars * share_)
    enough(l, 'sentences', dollars, out.jobs.length)
    out.fixed = { dollars, minutes: given.minutes ?? Math.max(...out.jobs.map(one => one.minutes)) }; await trust(out, null, worker)
    for (const one of await ctx.tests.unagreed(l, out.jobs.map(one => one.part))) { if (!one.key.startsWith('pack ')) continue; packs.set(one.key, one.shown); out.commands.push(one.key) }
    out.run = async () => {
      const list = []
      for (const one of out.jobs) list.push({ ...one, part: one.part, dollars: one.dollars, minutes: one.minutes, number: (await k.begin({ kind: 'sentences', part: one.part, lines: (await ctx.tests.todo(l, one.part)).map(line => line.number), worker: worker.kind, model: worker.model, effort: worker.effort, dollars: one.dollars, minutes: one.minutes, state: 'waiting' })).number })
      ctx.tell(['jobs', 'status'])
      ctx.background((async () => { await Promise.all(list.map(one => ctx.tests.turn(one.number, one.part, { worker, dollars: one.dollars, minutes: one.minutes }))); await ctx.after() })())
      return { jobs: list.map(one => one.number), round: null }
    }
  }
  /** Tries the tests again, which costs nothing. With `cost` agreed, lines that nobody has turned are turned first. */
  async function verify(input = {}) {
    const l = await looks.look(), agreed = [input.agreed ?? []].flat()
    if (l.looking) throw new Refusal('looking', 'This project is only for looking, so nothing of it is started.', 'Make a copy of your own first.')
    const names = input.parts?.length ? plans.named(l, [input.parts].flat()) : testable(l)
    if (!names.length) throw new Refusal('not_found', 'Nothing is built yet, so nothing can be tried.', 'Have it built first.')
    for (const name of names) if (name !== '*' && !l.inUse(name) && !l.part(name).own) throw new Refusal('not_found', `${l.call(name)} isn't built yet, so it can't be tried.`, 'Have it built first.')
    await mustAgree(l, names, agreed)
    let untold = 0; for (const name of names) { const again = new Set(ctx.tests.dueAgain(name)); untold += (await ctx.tests.todo(l, name)).filter(line => !again.has(`${line.page}\n${line.text}`)).length }
    const options = { all: true, suite: input.quick ? 'quick' : 'whole', faults: input.faults ? 'all' : !input.quick && !input.only, everywhere: Boolean(input.everywhere), only: input.only ?? null, lanes: input.lanes ?? null }
    const jobs = []
    if (input.list) {
      const tests = [], needs = []
      for (const name of names) { const got = await ctx.tests.tryPart(name, { ...options, list: true }); tests.push(...got?.tests ?? []); if (got?.needs) needs.push(got.needs) }
      return { tests, untold, ...(needs.length ? { says: needs.join(' ') } : {}) }
    }
    let first = null
    if (untold && agreed.includes('cost')) { const offered = await offer({ kind: 'sentences', parts: names }); first = await open.get(offered.offer).out.run(new Set(agreed)); jobs.push(...first.jobs); untold = 0 }
    const says = [], waiting = []
    for (const name of names) {
      let begun; const started = new Promise(done => { begun = done })
      const over = (async () => {
        // The lines are turned before they are tried.
        while (first && (await k.ask('jobs')).some(job => first.jobs.includes(job.number) && ['running', 'waiting'].includes(job.state))) await sleep(200)
        const got = await ctx.tests.tryPart(name, { ...options, begun: number => { jobs.push(number); begun() } })
        if (got?.needs) { says.push(got.needs); if (first) ctx.message(`${l.name}: ${got.needs}`) }
        await ctx.after()
      })()
      ctx.background(over)
      if (!first) waiting.push(Promise.race([started, over]))
    }
    await Promise.all(waiting)
    return { jobs: [...jobs], untold, ...(says.length ? { says: says.join(' ') } : {}) }
  }

  // ---- everything that is one piece of work

  async function single(out) {
    const { l, input, given } = out, { kind } = input, worker = plans.who(l, 'check', input)
    let text = null, message, before = null, finish, begin = {}, form = true, two = 1, pictures = []
    if (kind === 'read') { const build = l.free[0] ? await k.price({ kind: 'build', part: l.free[0].name }) : { dollars: 30, minutes: 120 }; message = more => say.read({ name: l.name, build, cut: l.cut, ...more }); finish = (number, end) => wants.read(number, end.result) }
    let tested = { items: [], text: null }
    if (kind === 'sort') { const all = await k.ask('verified').catch(() => []); tested = ctx.tests.findings(l, (Array.isArray(all) ? all : []).map(one => ({ part: one.part, noes: one.noes ?? [] }))); text = [await rounds.findings(l, [], { all: true }), tested.text].filter(Boolean).join('\n\n'); if (!text) throw new Refusal('nothing', 'There is nothing to sort: every line that was tried is true, and no builder has written anything down since the last time.', 'Have something tried first.'); message = more => say.sort({ name: l.name, findings: text, tests: tested.items.length > 0, matters: l.parts.flatMap(part => part.lines).filter(line => line.matters), proposal: null, ...more }); finish = async (number, end) => { await wants.sorted(number, end.result); if (tested.items.length) await ctx.tests.sorted(await looks.look(), tested.items, end.result) } }
    if (kind === 'explain') { const list = await k.ask('changes').catch(() => []); form = false; message = more => say.explain({ name: l.name, only: l.looking, changes: list.slice(0, 12).map(one => `- ${String(one.when ?? '').slice(0, 10)} ${flat(one.what)}${(one.pages ?? []).slice(0, 6).map(page => `\n  - ${page.page}: ${page.lines.slice(0, 4).map(line => line.is ? `"${short(line.is, 160)}"` : `gone: "${short(line.was, 160)}"`).join('; ')}`).join('')}`).join('\n') || 'None.', ...more }) }
    if (kind === 'contradictions') { const [one] = await k.ask('proposed', { number: Number(input.number) }).catch(() => []); if (!one) throw new Refusal('not_found', `There is no proposal ${input.number}.`, 'Look which ones there are.'); if (!['waits', 'beside'].includes(one.state)) throw bad('This proposal is over, so nobody has to look for contradictions in it.', 'Choose one that waits.'); two = 2; begin = { proposal: one.number }; message = more => say.contradictions({ name: l.name, ...more }) }
    if (kind === 'say') return saying(out, worker)
    const price = await k.price({ kind }), jobs = []; let dollars = price.dollars * two; if (l.left !== null) dollars = Math.min(dollars, l.left); out.most = dollars
    if (given.dollars) dollars = l.left !== null ? Math.min(given.dollars, l.left) : given.dollars
    enough(l, kind, dollars, two)
    for (let i = 0; i < two; i++) { const is = await row(out, { kind, worker }); is.dollars = down_(dollars / two); is.minutes = given.minutes ?? is.minutes; is.message = message({ dollars: is.dollars, minutes: is.minutes }); jobs.push(is) }
    out.fixed = { dollars, minutes: given.minutes ?? price.minutes }; await trust(out, null, worker)
    out.run = async () => {
      const numbers = []; for (const one of jobs) numbers.push((await k.begin({ kind, ...begin, worker: worker.kind, model: worker.model, effort: worker.effort, dollars: one.dollars, minutes: one.minutes, state: 'waiting' })).number)
      ctx.tell(['jobs', 'status'])
      ctx.background((async () => {
        const ends = await Promise.all(numbers.map((number, i) => works.plain({ kind, number, worker, dollars: jobs[i].dollars, minutes: jobs[i].minutes, message, before, form, ...begin })))
        if (ends.some(end => end.left)) return
        if (kind === 'contradictions') { const good = ends.filter(end => end.result).map(end => end.result); if (good.length) await wants.contradictions(begin.proposal, good) } else if (kind !== 'explain' && ends[0].result && ends[0].state !== 'stopped') await finish(numbers[0], ends[0])
        ctx.tell(['decide', 'proposed', 'explained', 'status', 'matters']); await ctx.after();
      })())
      return { jobs: numbers, round: null }
    }
  }
  function enough(l, kind, dollars, count = 1) { const least = cents(count * floorOf(l, ['read', 'sort', 'say', 'explain', 'contradictions'].includes(kind) ? leastOf(l.jobs, { kind }) : Math.min(0.4, leastOf(l.jobs, { kind })))); if (dollars + 0.001 < least) throw new Refusal('budget', `${money(dollars)} isn't enough for this: ${money(least)} would be, so ${money(cents(least - dollars))} are missing.`, 'Set a larger budget, or give more.') }

  /** What somebody said is read together with the pages. */
  async function saying(out, worker) {
    const { l, input, given } = out, waiting = wants.saidNow().filter(one => one.state === 'waiting')
    let numbers = null; if (input.said != null) { numbers = [input.said].flat().map(Number); const wrong = numbers.find(n => !wants.saidNow().some(one => one.number === n)); if (wrong !== undefined) throw new Refusal('not_found', `Nothing was said under the number ${wrong}.`, 'Look at what was kept.') }
    if (!numbers && !words(input.text)) throw bad('Nothing was said yet.', 'Write down what is wrong, or what you would like.')
    if (!numbers && input.picture) picture.look(input.picture)
    if (!l.first) throw new Refusal('not_found', 'There is no description here yet, so there is nothing to read it with.', 'Write down in one sentence what it should be.')
    const open_ = (await k.ask('proposed')).filter(one => ['waits', 'beside'].includes(one.state)), message = things => more => say.say({ name: l.name, things, waiting: open_, picture: listed(things.filter(one => one.picture).map(one => `\`${String(one.picture).startsWith('seen/') ? one.picture : `seen/${one.picture}`}\` with ${one.number}`)) || null, ...more })
    const price = await k.price({ kind: 'say' }); let dollars = price.dollars; if (l.left !== null) dollars = Math.min(dollars, l.left); out.most = dollars; if (given.dollars) dollars = l.left !== null ? Math.min(given.dollars, l.left) : given.dollars
    enough(l, 'say', dollars)
    const is = await row(out, { kind: 'say', worker }); is.dollars = down_(dollars); is.minutes = given.minutes ?? is.minutes; is.message = message(numbers ? wants.saidNow().filter(one => numbers.includes(one.number)) : [{ number: 1, text: input.text, picture: null }])({ dollars: is.dollars, minutes: is.minutes })
    if (numbers === null && waiting.length) out.says.push(`${many(waiting.length, 'other thing')} that ${waiting.length === 1 ? 'was' : 'were'} kept for later ${waiting.length === 1 ? 'waits' : 'wait'} beside it.`)
    out.fixed = { dollars, minutes: is.minutes }; await trust(out, null, worker)
    out.run = async () => {
      const mine = numbers ?? await wants.keep([{ text: input.text, picture: input.picture ? picture.small(input.picture) : null, state: 'waiting' }]), bag = purse(dollars), time = works.clock(), left = () => is.minutes - time.ms() / 60000
      const begin = async list => { const { number } = await k.begin({ kind: 'say', worker: worker.kind, model: worker.model, effort: worker.effort, dollars: down_(Math.max(0.01, bag.left())), minutes: is.minutes, state: 'waiting' }); await k.job(number, { said: list }); return number }
      const first = await begin(mine); ctx.tell(['said', 'jobs', 'status'])
      ctx.background((async () => {
        let list = mine, number = first, tries = 0
        const leftNow = numbers => wants.changeSaid(all => all.map(one => numbers.includes(one.number) && one.state === 'waiting' ? { ...one, left: true } : one.left && one.state !== 'waiting' ? { ...one, left: false } : one))
        for (;;) {
          const things = wants.saidNow().filter(one => list.includes(one.number)), end = await works.plain({ kind: 'say', number, worker, dollars: down_(Math.max(0.01, bag.left())), minutes: Math.max(0.01, left()), message: message(things) })
          if (end.left) return
          bag.done(number, end.used); if (!end.result || end.state === 'stopped') { await leftNow(list); break }
          const got = await wants.heard(number, list, end.result); ctx.tell(['said', 'proposed', 'decide', 'status', 'ideas'])
          // What was too much for one go is done in the next.
          await leftNow(got.left); ctx.tell(['said', 'status', 'decide'])
          // A go that dealt with nothing wouldn't deal with more the next time.
          if (!got.left.length || !got.used || bag.left() < leastOf(l.jobs, { kind: 'say' }) || left() < 1 || ++tries > 50) break
          list = got.left; number = await begin(list)
        }
        await ctx.after()
      })())
      return { jobs: [first], round: null }
    }
  }

  // ---- the light

  async function light(out) {
    const { l, input, given } = out, reader = plans.who(l, 'check', input), others = othersOf(reader, { settings: l.settings, config: l.config, input, looking: l.looking })
    const ids = input.pages?.length ? [input.pages].flat().map(id => { const page = l.pages.get(id) ?? l.pages.get(`${id}.md`); if (!page) throw new Refusal('not_found', `There is no page called ${id}.`, 'Look at the picture.'); return page.id }) : [...l.pages.keys()].filter(id => !id.startsWith('packs/')), goes_ = Array.from({ length: Math.ceil(ids.length / 12) }, (_, i) => ids.slice(i * 12, i * 12 + 12))
    const price = await k.price({ kind: 'light', pages: ids.length }); let dollars = price.dollars; if (l.left !== null) dollars = Math.min(dollars, l.left); out.most = dollars; if (given.dollars) dollars = l.left !== null ? Math.min(given.dollars, l.left) : given.dollars
    enough(l, 'light', dollars / goes_.length / 3)
    for (const pages of goes_) { const each = dollars / goes_.length, first = await row(out, { kind: 'light', worker: reader }, { pages: pages.length }); first.dollars = down_(each * 0.5); first.message = say.reader({ name: l.name, pages, built: l.free.some(part => l.inUse(part.name)), old: [], dollars: first.dollars, minutes: first.minutes }); for (const who of others) { const is = await row(out, { kind: 'light', worker: who }, { pages: pages.length }); is.dollars = down_(each * 0.5 / others.length); is.usual = null; is.message = say.others({ name: l.name, questions: [], dollars: is.dollars, minutes: is.minutes }) } }
    const all = (await k.ask('bench', { page: ids[0] }).catch(() => null))?.rounds?.at(-1), usual = all?.cost ?? null
    out.usual = { dollars: price.usual ?? (usual === null ? null : usual), minutes: price.usual_minutes }
    out.says.push(`${many(others.length, 'other')} say what they would make, without seeing each other.`); out.fixed = { dollars, minutes: given.minutes ?? price.minutes }; await trust(out, null, reader); for (const who of others) await trust(out, null, who)
    out.run = async () => {
      const begin = async (who, eyes, dollars, pages) => (await k.begin({ kind: 'light', pages, worker: who.kind, model: who.model, effort: who.effort, dollars: down_(dollars), minutes: out.fixed.minutes, state: 'waiting' })).number, first = await begin(reader, 'reader', dollars / goes_.length * 0.3, goes_[0])
      ctx.tell(['jobs', 'status'])
      ctx.background((async () => { let number = first; for (const [i, pages] of goes_.entries()) { if (i) number = await begin(reader, 'reader', dollars / goes_.length * 0.3, pages); if (await lit(l, pages, { number, dollars: dollars / goes_.length, minutes: out.fixed.minutes / goes_.length, reader, others, begin }) === 'stop') break } await ctx.after() })())
      return { jobs: [first], round: null }
    }
  }
  async function lit(l, pages, { number, dollars, minutes, reader, others, begin }) {
    const old = readJson(looks.file('light', 'light.json'), { rounds: [] }).rounds?.flatMap(one => one.things ?? []).filter(one => pages.includes(one.page)) ?? [], last = [...new Map(old.map(one => [one.id, { id: one.id, page: one.page, kind: one.kind, name: one.name, ask: one.ask }])).values()], built = l.free.some(part => l.inUse(part.name)), time = works.clock(), left = () => Math.max(0.01, minutes - time.ms() / 60000)
    const one = await works.plain({ kind: 'light', number, worker: reader, dollars: down_(dollars * 0.3), minutes: left(), open: true, message: more => say.reader({ name: l.name, pages, built, old: last, ...more }) })
    if (one.left) return 'stop'
    const things = (Array.isArray(one.result?.things) ? one.result.things : []).filter(row => isObject(row) && pages.includes(row.page) && words(row.ask)).map((row, i) => ({ ...row, id: words(row.id) ?? `t${i + 1}` })), keep = one.folder && path.join(place, '.canon', '.light-' + random(4))
    if (!things.length || one.state === 'stopped') { await one.over(one.state === 'stopped' ? {} : { state: 'failed', why: one.why ?? 'The reader found nothing to ask about.' }); return one.state === 'stopped' ? 'stop' : 'failed' }
    // The pictures are needed until the end, and its folder goes when its record is closed.
    const aside = ctx.keepAside(one.folder); await one.over()
    try {
      const questions = things.map(({ id, page, ask }) => ({ id, page, ask })), pocket = dollars * 0.5 / others.length, jobs = []
      for (const who of others) jobs.push({ who, number: await begin(who, 'other', pocket, pages) })
      const ends = await Promise.all(jobs.map(({ who, number }) => works.plain({ kind: 'light', number, worker: who, dollars: down_(pocket), minutes: left(), before: folder => { for (const name of ['made', 'answers.json', 'decided.json', 'said.json', 'notes', 'seen']) remove(path.join(folder, name)) }, message: more => say.others({ name: l.name, questions, ...more }) })))
      if (ends.some(end => end.left || end.state === 'stopped')) return 'stop'
      const good = ends.filter(end => Array.isArray(end.result?.answers))
      // It goes on without the ones that failed, as long as there are two.
      if (good.length < 2) { ctx.message(`${l.name}: the light came to nothing, because only ${good.length} of ${others.length} answered.`); await k.job(number, { state: 'failed', why: `Only ${good.length} of the ${others.length} others answered, and two are needed.` }); return 'failed' }
      const sheets = thing => good.map(end => { const row = end.result.answers.find(row => row?.id === thing.id); return { text: words(row?.text), lines: Array.isArray(row?.lines) ? row.lines : [], own: Boolean(row?.own) } })
      const answers = things.map(thing => ({ id: thing.id, page: thing.page, ask: thing.ask, now: thing.now?.text ?? null, sheets: sheets(thing).map(({ text, lines }) => ({ text, lines })) })), last_ = await begin(reader, 'groups', dollars * 0.2, pages)
      const end = await works.plain({ kind: 'light', number: last_, worker: reader, dollars: down_(dollars * 0.2), minutes: left(), message: more => say.grouping({ answers, ...more }) }), rows = Array.isArray(end.result?.things) ? end.result.things : null
      if (end.left || end.state === 'stopped') return 'stop'
      if (!rows) return 'failed'
      const list = things.map(thing => { const row = rows.find(row => row?.id === thing.id) ?? {}; return { id: thing.id, page: thing.page, kind: thing.kind, name: words(thing.name) ?? short(thing.ask, 40), ask: thing.ask, now: isObject(thing.now) ? { text: thing.now.text ?? null, ...(thing.now.picture ? { picture: thing.now.picture } : {}), ...(Array.isArray(thing.now.place) ? { place: thing.now.place } : {}) } : null, lines: [...new Set((Array.isArray(row.lines) ? row.lines : sheets(thing).flatMap(one => one.lines)).map(flat))].filter(text => l.pages.get(thing.page).lines.some(line => line.text === text)), sheets: sheets(thing).map(({ text, own }, i) => ({ text, group: Number.isInteger(row.sheets?.[i]) ? row.sheets[i] : i + 1, own })), groups: (Array.isArray(row.groups) ? row.groups : []).filter(isObject).map(({ group, sentence }) => ({ group, sentence: sentence ?? null })) } })
      const costs = [one, ...ends, end].map(row => row.cost)
      await k.lit({ when: now(), how: 'asked', by: good.length, cost: costs.some(n => n == null) ? null : cents(costs.reduce((sum, n) => sum + n, 0)), pages, things: list, job: number }, aside)
      ctx.tell(['bench', 'project']); return 'done'
    } finally { remove(aside) }
  }

  // ---- tickets

  const take = (input = {}) => joined(`take ${JSON.stringify([input.pile ?? null, input.harbour ?? null, Boolean(input.rest)])}`, () => takeNow(input))
  async function takeNow(input = {}) {
    const l = await looks.look(); if (l.looking) throw new Refusal('looking', 'This project is only for looking, so no tickets are taken into it.', 'Make a copy of your own first.')
    if (!l.first) throw new Refusal('not_found', 'There is no description here yet.', 'Write one first.')
    const agreed = Array.isArray(input.agreed) ? input.agreed : [], worker = plans.who(l, 'check', input)
    let pile, by = 'file', notes = []
    if (input.harbour) { const file = path.resolve(place, String(input.harbour)), got = await wants.harbour.tickets(file); if (got.count !== undefined) return { jobs: [], count: got.count, says: `There ${got.count === 1 ? 'is 1 open ticket' : `are ${got.count} open tickets`} there, and none was taken. Write "search", "state" or "ids" into the file to say which ones.` }; pile = wants.pileOf(got.pile); by = { harbour: file } }
    else if (input.pile != null) pile = wants.pileOf(input.pile)
    else { const known = looks.known('tickets.json', []).filter(one => one.waits); if (known.length && input.rest) pile = known; else { pile = await wants.listNow(agreed); by = 'list' } }
    const fresh = wants.fresh(pile), old = pile.length - fresh.length
    if (old) notes.push(`${many(old, 'ticket')} ${old === 1 ? 'is' : 'are'} in it already, and nothing changes for ${old === 1 ? 'it' : 'them'}.`)
    // What couldn't be passed on before is tried again now.
    await wants.tell()
    if (!fresh.length) return { jobs: [], says: notes[0] ?? 'There are no tickets to take.' }
    const price = await k.price({ kind: 'take', tickets: fresh.length }); let dollars = Math.min(price.dollars, l.left ?? Infinity); const asked = amount(input.dollars, 'dollars'); if (asked) dollars = Math.min(asked, l.left ?? Infinity)
    enough(l, 'take', dollars)
    const minutes = amount(input.minutes, 'minutes') ?? price.minutes, message = more => say.take({ name: l.name, tickets: fresh, ...more }), aside = l.free.some(part => l.inUse(part.name)) && dollars >= 1 ? floorOf(l, leastOf(l.jobs, { kind: 'check', lines: 1 })) : 0, reading = down_(dollars - aside), out = { needs: new Set(), commands: [], files: [], says: [] }; await trust(out, null, worker)
    if (l.left === null && !agreed.includes('cost')) throw new Refusal('cost', `Reading ${many(fresh.length, 'ticket')} costs ${price.usual === null ? `at most ${money(dollars)}. Nobody has done this yet.` : `about ${money(price.usual)}, and never more than ${money(dollars)}, ${BUT}.`}`, 'Agree to `cost` to have it done.', { usual: price.usual, dollars, minutes, says: [...notes, ...out.says, REPORTED], tickets: fresh.length })
    await agree(out, agreed)
    await k.tickets(fresh.map(one => ({ ...one, by: one.by ?? by, waits: true, lines: [], question: null })))
    const { number } = await k.begin({ kind: 'take', worker: worker.kind, model: worker.model, effort: worker.effort, dollars, minutes, state: 'waiting' }); ctx.tell(['jobs', 'tickets', 'status'])
    ctx.background((async () => {
      let kept = []; const end = await works.plain({ kind: 'take', number, worker, dollars: reading, minutes, message, open: true, partly: folder => { kept = rowsOf(readText(path.join(folder, 'tries', 'tickets.jsonl'))); return kept.length } })
      if (end.left) return
      if (end.folder && !kept.length) kept = rowsOf(readText(path.join(end.folder, 'tries', 'tickets.jsonl')))
      if (!kept.length && Array.isArray(end.result?.tickets)) kept = end.result.tickets
      await end.over(!kept.length && end.state === 'done' ? { state: 'failed', why: 'It wrote down no ticket.' } : kept.length && end.state === 'failed' ? { state: 'cut_off' } : {})
      if (kept.length) {
        const got = await wants.taken(number, fresh, kept, end.result)
        if (got.left.length) await k.job(number, { why: `${many(got.done.length, 'ticket')} of ${fresh.length} ${got.done.length === 1 ? 'is' : 'are'} read. Take the list again for the other ${got.left.length}.` })
        // What a ticket says isn't so is tried again, as part of the same price.
        if (got.again.length && got.proposal === null) await againNow(got.again, cents(dollars - usedBy({ cost: end.cost, worker: 1, dollars: reading })), worker, minutes)
      }
      ctx.tell(['proposed', 'tickets', 'decide', 'status']); await ctx.after()
    })())
    return { jobs: [number], says: notes.join(' ') || undefined }
  }
  /** Lines of which a ticket says that they aren't so are tried once more. */
  async function againNow(rows, dollars, worker, minutes = 10) {
    const l = await looks.look(), list = []
    for (const part of l.parts) { const lines = part.lines.flatMap(line => { const said = rows.filter(row => row.page === line.page && row.text === line.text); return said.length ? [{ ...line, ticket: said.map(row => row.says).filter(Boolean).join(' ') || 'that it isn\'t so' }] : [] }); if (lines.length && (part.name === '*' || l.inUse(part.name))) list.push({ part: part.name, eyes: 'lines', lines }) }
    // Each part has its own least: those for whom it is enough are tried, in their order.
    if (!list.length) return
    const bag = purse(dollars), options = { bag, limit: () => dollars, minutes: () => Math.min(10, minutes), worker }, go = await rounds.trying(l, list, options), got = await go.over
    const rest = got.gone ? { still: 0 } : await rounds.leftovers(l, got.list, go.leftOut, options)
    if (rest.still) mem.set('byHand', 'again', { at: now(), says: `${many(rest.still, 'line')} of which a ticket says that ${rest.still === 1 ? 'it isn\'t' : 'they aren\'t'} so couldn't be tried again with what was left of the price. Have ${rest.still === 1 ? 'it' : 'them'} tried.` })
  }

  // ---- proposals

  /** Which parts the lines of a proposal touch: `names` is null for one that cuts the thing into parts. */
  function scope(l, number, live = wants.rawOf(number).lines.filter(line => line.out == null)) {
    const cut = l.cut ? null : mem.get('rounds', `cut ${number}`), real = live.filter(line => line.was !== line.text && !line.same), mine = new Set(real.map(line => wants.partOf(l, line.page) ?? (l.pages.has(line.page) ? null : partOfNew(l, line))))
    return { cut, real, names: cut ? null : !l.cut ? real.length ? [l.free[0].name] : [] : l.free.filter(part => mine.has(part.name)).map(part => part.name) }
  }
  /** The most that making these can cost: the limit of each part, for everything that is done to it together. */
  async function mostFor(l, names) {
    const limits = await Promise.all((names ?? l.free.map(part => part.name)).map(part => k.price({ kind: 'build', part })))
    return { limits, dollars: cents(limits.reduce((sum, one) => sum + one.dollars, 0)) }
  }
  async function outlook(number) {
    const l = await looks.look(), { cut, names } = scope(l, number), most = (await mostFor(l, names)).dollars
    return { parts: cut ? cut.parts.map(part => part.name) : names, dollars: l.left !== null ? Math.min(most, l.left) : most }
  }

  async function makeNow(input = {}) {
    const agreed = Array.isArray(input.agreed) ? input.agreed : [], number = Number(input.number), l = await looks.look()
    if (l.looking) throw new Refusal('looking', 'This project is only for looking.', 'Make a copy of your own first.')
    const [one] = (await k.ask('proposed')).filter(one => one.number === number); if (!one) throw new Refusal('not_found', `There is no proposal ${input.number}.`, 'Look which ones there are.')
    if (input.then === 'leave') { await made.closeTrial(number); if (one.state === 'beside') { mem.set('trials', `proposal ${number}`, null) } if (['waits', 'beside'].includes(one.state)) await k.do('unpropose', { number }); ctx.tell(['proposed', 'tickets']); await ctx.after(); return { jobs: [], round: null } }
    if (input.then === 'back') return back(number, one, agreed)
    if (input.then === 'take') return taking(number, one, agreed, input)
    if (input.then != null) throw bad(`Nothing is called ${input.then} here.`, 'Choose take, leave or back.')
    if (!l.free.length) throw unclear()
    if (!['waits', 'beside'].includes(one.state)) throw bad(one.state === 'making' ? `${one.name} is being made already.` : `${one.name} is ${one.state === 'made' ? 'made' : 'left'} already.`, 'Look at what could be.')
    const raw = wants.rawOf(number), live = raw.lines.filter(line => line.out == null); if (!live.length) throw bad('Every line of it was taken out, so there is nothing to make.', 'Leave it, or add a line.')
    if (input.beside && one.state === 'beside' && mem.get('trials', `proposal ${number}`)?.builds && mem.get('trials', `proposal ${number}`).lines === linesNow(number)) { const address = await ctx.trialReady(number, mem.get('trials', `proposal ${number}`).builds); return { jobs: [], round: null, address } }
    if (input.beside) return trial(number, one, live, agreed, input, l)
    // Lines that only move, or that mean the same, need no building.
    const { cut, real, names } = scope(l, number, live), again = mem.get('rounds', `again ${number}`)?.lines ?? []
    const { limits, dollars: most } = await mostFor(l, names), price = { usual: one.usual, dollars: amount(input.dollars, 'dollars') ?? most, minutes: Math.max(10, ...limits.map(one => one.minutes)) }; if (l.left !== null) price.dollars = Math.min(price.dollars, l.left)
    const ids = [...new Set(live.flatMap(line => [line.for ?? []].flat()))], tells = await wants.willTell(ids), says = [`${many(live.length, 'line')} go${live.length === 1 ? 'es' : ''} into the pages as one change.`, names?.length ? `Then ${listed(names)} ${names.length === 1 ? 'is' : 'are'} made and tried.` : names ? 'Nothing has to be built for it.' : null, tells].filter(Boolean)
    // Whether each part is changed or made anew is said before.
    const ways = new Map(); for (const name of names ?? []) ways.set(name, await rounds.firstPlan(l, { proposal: number, beside: true, news: {} }, name))
    for (const [name, way] of ways) says.splice(-1 - (tells ? 1 : 0) + 1, 0, anewSays(l, name, way))
    for (const [name, way] of ways) { const other = otherWay(l, name, way.anew, await k.price({ kind: 'build', part: name, anew: way.anew, lines: way.lines })); if (other) says.push(other) }
    // Whether the amount is enough for anybody is found out before anything is asked, and before a page is changed.
    let waits = []
    if (!names || names.length) {
      const texts = cut ? wouldBe(new Map([...l.pages].map(([id, page]) => [id, page.text])), live).texts : null
      const each = cut ? cut.parts.map((part, i) => pieceFor({ ...l, call: name => name }, part.name, linesOf(texts.get(part.page) ?? l.pages.get(part.page)?.text ?? '').length, limits[0]?.dollars ?? price.dollars)) : names.map((name, i) => pieceFor(l, name, ways.get(name).lines, limits[i].dollars))
      waits = whoStarts(l, each.map(one => one.name), each, price.dollars).says; says.push(...waits)
    }
    const out = { needs: new Set(), commands: [], files: [], says }; if (!names || names.length) { const worker = plans.who(l, 'build', input), checker = plans.who(l, 'check', input); await trust(out, worker, checker) }
    for (const name of names ?? []) out.files.push(...made.foreign(l, name))
    if (l.left === null && !agreed.includes('cost') && (!names || names.length)) throw new Refusal('cost', `Making this costs ${price.usual === null ? `at most ${money(price.dollars)}. Nobody has done this yet.` : `about ${money(price.usual)}, and never more than ${money(price.dollars)}, ${BUT}.`}`, 'Agree to `cost` to have it made.', { ...price, says: [...says, REPORTED] })
    // Also what costs nothing is said before, if somebody else gets to hear of it.
    if (l.left === null && !agreed.includes('cost') && tells && names && !names.length) throw new Refusal('cost', `Making this costs nothing. ${tells}`, 'Agree to `cost` to have it made.', { usual: 0, dollars: 0, minutes: 0, says })
    await agree(out, agreed)
    const go = async () => {
      const undo = await wants.agree(number)
      let plan_
      // If nothing can be begun after all, the pages are put back as they were, and the proposal goes on waiting.
      try {
        await k.proposal(number, { state: 'making' })
        const now_ = await looks.look(), parts = cut ? now_.free.map(part => part.name) : now_.free.filter(part => names.includes(part.name) || (real.length && ['never_built', 'changed'].includes(part.state) && live.some(line => !l.pages.has(line.page) && wants.partOf(now_, line.page) === part.name))).map(part => part.name)
        if (parts.length) plan_ = await plan({ kind: 'round', parts, dollars: price.dollars, proposal: number, again_lines: again, worker: input.worker, model: input.model, effort: input.effort, minutes: input.minutes, from_worker: input.from_worker })
      } catch (error) { await undo().catch(() => {}); await k.proposal(number, { state: one.state }).catch(() => {}); ctx.tell(['proposed', 'project', 'status']); throw error }
      await wants.tell()
      if (cut) mem.set('rounds', `cut ${number}`, null)
      if (!plan_) { await k.proposal(number, { state: 'made' }); await ctx.after(); return { jobs: [], round: null, says: ['The lines are on the pages. Nothing has to be built for them.', tells].filter(Boolean).join(' ') } }
      const got = await plan_.run(new Set(agreed))
      return waits.length && !got.says ? { ...got, says: waits.join(' ') } : got
    }
    if (rounds.going() || rounds.queued()) { rounds.wait(go); ctx.tell(['proposed']); return { jobs: [], round: null, waits: true, says: 'Another round is going on. This one waits, and begins by itself when it is over. Its lines are written into the pages then.' + (waits.length ? ` ${waits.join(' ')}` : '') } }
    return go()
  }
  /** The same yes twice at the same moment is one piece of work. */
  const once = new Map()
  function joined(key, f) { if (!once.has(key)) once.set(key, f().finally(() => once.delete(key))); return once.get(key) }
  const make = (input = {}) => joined(`make ${input.number} ${input.then ?? ''} ${Boolean(input.beside)}`, () => makeNow(input).then(({ finished, ...answer }) => answer))
  async function trial(number, one, live, agreed, input, l) {
    const real = live.filter(line => line.was !== line.text && !line.same), names = !l.cut ? real.length ? [l.free[0].name] : [] : l.free.filter(part => real.some(line => (wants.partOf(l, line.page) ?? partOfNew(l, line)) === part.name)).map(part => part.name); if (!names.length) throw bad('It changes no part, so there is nothing to try beside what is in use.', 'Agree to it, or change it.')
    const counts = Object.fromEntries(names.map(name => [name, live.length])), offer = await plan({ kind: 'round', parts: names, dollars: input.dollars, proposal: number, beside: true, lines_of: counts, worker: input.worker, model: input.model, effort: input.effort, minutes: input.minutes, from_worker: input.from_worker })
    const ways = []; for (const name of names) ways.push(anewSays(l, name, await rounds.firstPlan(l, { proposal: number, beside: true, news: {} }, name)))
    const tells = await wants.willTell([...new Set(live.flatMap(line => [line.for ?? []].flat()))])
    offer.says = ['It is built beside what is in use. Neither the pages nor what is in use change.', ...(tells ? [`If you take it: ${tells}`] : []), ...ways, ...offer.says.filter(text => !/ (made anew|changed), because /.test(text))]; offer.files = []; offer.needs.delete('replace')
    if (offer.needs.has('cost') && !agreed.includes('cost')) throw new Refusal('cost', `Trying this first costs ${offer.usual === null ? `at most ${money(offer.dollars)}. Nobody has done this yet.` : `about ${money(offer.usual)}, and never more than ${money(offer.dollars)}, ${BUT}.`}`, 'Agree to `cost` to have it built.', { usual: offer.usual, dollars: offer.dollars, minutes: offer.minutes, says: offer.says })
    await agree(offer, agreed)
    // What was tried is only worth something as long as these are the same: the pages as they were, and the lines.
    const id = `proposal ${number}`, old = mem.get('trials', id), pages = Object.fromEntries([...l.pages].map(([id, page]) => [id, hash(page.text)]))
    const before = old?.builds && one.state === 'beside' && JSON.stringify(old.pages) === JSON.stringify(pages) ? { place: old.place, list: old.list } : null
    if (one.state === 'beside') await made.closeTrial(number)
    mem.set('trials', id, { pages, lines: linesNow(number), list: live.map(({ page, text, was, line }) => ({ page, text: text ?? null, was: was ?? null, line: line ?? null })), builds: null, place: null, before })
    return offer.run(new Set(agreed))
  }
  const unclear = () => bad('It isn\'t clear which page is about the whole, because there are several that nothing leads to.', 'Say which one it is, or link the others from it, and try it again.')
  /** A page that isn't there yet belongs where the one does that leads to it, and with nothing that leads to it, where the first page does. */
  const partOfNew = (l, line) => wants.partOf(l, line.under) ?? l.free.find(part => part.page === l.first)?.name ?? null
  const linesNow = number => hash(JSON.stringify(wants.rawOf(number).lines.filter(line => line.out == null).map(({ page, text, was, line, after, to }) => [page, text ?? null, was ?? null, line ?? null, after ?? null, to ?? null])))
  async function taking(number, one, agreed, input) {
    const held = mem.get('trials', `proposal ${number}`); if (one.state !== 'beside' || !held?.builds) throw bad('Nobody has tried this beside what is in use.', 'Agree to it, or try it first.')
    if (rounds.going()) throw new Refusal('busy', 'A round is going on.', 'Take it when that is over.')
    const l = await looks.look(); if (!l.free.length) throw unclear()
    const fits = held.lines === linesNow(number) && held.builds.every(n => { const job = l.jobs.find(job => job.number === n); return job && Object.keys(job.made_from ?? {}).every(id => !l.pages.has(id) ? held.pages?.[id] === undefined : hash(l.pages.get(id).text) === held.pages?.[id]) && (() => { let first = job; while (first?.from != null && l.inUse(job.part)?.number !== first.from) first = l.jobs.find(one => one.number === first.from); return Boolean(first) && (first.from == null || first.proposal === number) })() })
    const other = Object.keys(held.place ?? {}).flatMap(name => made.foreign(l, name))
    // It stays as it was tried until somebody has said yes to building it.
    if (!fits) { if (!agreed.includes('cost')) throw new Refusal('cost', `The pages or what is in use have changed since this was tried, so what was tried no longer fits. It has to be built again, for at most ${money(Math.min(one.dollars, l.left ?? Infinity))}.`, 'Agree to `cost` to have it built, or leave it.', { usual: one.usual, dollars: Math.min(one.dollars, l.left ?? Infinity), minutes: 120 }); await made.closeTrial(number); await k.proposal(number, { state: 'waits', beside: null }); return makeNow({ ...input, then: undefined }) }
    if (other.length && !agreed.includes('replace')) throw new Refusal('replace', `There are files that Canon didn't put there: ${listed(other.slice(0, 6))}. They would be replaced.`, 'Agree to `replace`, or put them somewhere else first.', { files: other })
    await made.closeTrial(number); await wants.agree(number)
    await k.use(held.builds, { agreed: ['replace'] }); await k.proposal(number, { state: 'made', round: held.round, beside: null }); mem.set('trials', `proposal ${number}`, null); ctx.tell(['proposed', 'tickets', 'status']); await ctx.after()
    return { jobs: [], round: held.round }
  }
  async function back(number, one, agreed) {
    if (one.state !== 'made' && one.state !== 'making') throw bad(`${one.name} wasn't made, so there is nothing to put back.`, 'Look at what could be.')
    if (rounds.going()) throw new Refusal('busy', 'A round is going on.', 'Put it back when that is over.')
    const { round: made_ } = wants.rawOf(number), used = made_ != null && (await k.ask('jobs')).some(job => job.round === made_ && job.in_use), out = {}
    if (used && !agreed.includes('replace')) { const l = await looks.look(), files = l.free.flatMap(part => l.jobs.some(job => job.round === made_ && job.in_use && job.part === part.name) ? made.foreign(l, part.name) : []); if (files.length) throw new Refusal('replace', `There are files that Canon didn't put there: ${listed(files.slice(0, 6))}. They would be replaced.`, 'Agree to `replace`, or put them somewhere else first.', { files }) }
    const { left } = await wants.back(number)
    if (used) await k.do('use', { round: made_, before: true, agreed: ['replace'] }).catch(error => { out.says = `The lines are out of the pages again, but what was in use before it couldn't be put back: ${error.message}` })
    await k.proposal(number, { state: 'left', why: 'It was put back.' }); ctx.tell(['proposed', 'tickets', 'status']); await ctx.after()
    if (left.length) out.says = [out.says, `${left.length === 1 ? 'This line was' : 'These lines were'} changed since, and ${left.length === 1 ? 'stays' : 'stay'}: ${left.map(line => `"${short(line.text, 100)}" on ${line.page}`).join('; ')}.`].filter(Boolean).join(' ')
    return { jobs: [], round: null, left, ...out }
  }

  // ---- an offer, and doing it

  /** Commands that came with the project have to be agreed to once. */
  async function trust(out, ...rest) {
    const [builder, checker, checks] = rest, l = out.l, commands = [builder, checker].filter(one => one?.kind === 'command' && one.from === 'project').map(one => one.command), tests = looks.config().tests
    if (out.l && ['round', 'build', 'check'].includes(out.input.kind) && words(tests)) commands.push(tests)
    for (const command of new Set(commands)) if (!out.commands.includes(command) && !await k.agreed(command)) out.commands.push(command)
    if (checks && l) for (const [key_, name] of await plans.strangers(l, checks)) { if (!out.commands.includes(key_)) out.commands.push(key_); out.says.push(`The small program ${name} came with the project and tries a line. It runs on this computer.`) }
    if ([builder, checker].some(one => one?.kind === 'command') && !out.told) { out.told = true; out.says.push('This worker is told what it may cost. Whether it keeps to that is up to the worker: the app itself can only end it when the time is up.') }
  }
  const agree = async (out, agreed) => {
    if (out.commands.length && !agreed.includes('trust')) { const seen = out.commands.map(shown); throw new Refusal('trust', `This came with the project, and would run on this computer: ${seen.join(' and ')}`, 'Read it. If it may run, agree to `trust`.', { command: seen.join('\n') }) }
    if (out.files.length && !agreed.includes('replace')) throw new Refusal('replace', `There are files that Canon didn't put there: ${listed(out.files.slice(0, 6))}${out.files.length > 6 ? ` and ${out.files.length - 6} more` : ''}. They would be replaced.`, 'Agree to `replace`, or put them somewhere else first.', { files: out.files })
    for (const command of out.commands) await k.agree(command)
  }
  const shown = command => { if (packs.has(command)) return packs.get(command); const hit = /^again ([0-9a-f]{64})$/.exec(command); if (!hit) return command; const folder = looks.file('again'); let names = []; try { names = fs.readdirSync(folder) } catch {} const name = names.find(name => made.programKey(path.join(folder, name)) === command); return `node .canon/again/${name ?? '…'}` }

  /** For a part that was only ever built the other way round: what that cost, and what this should cost beside it. */
  const otherWay = (l, name, anew, price) => !price?.other ? null : anew ? `${l.call(name)} was only ever changed until now. Changing it cost ${money(price.last.cost)}, and making it anew should cost more.` : `${l.call(name)} was only ever made anew until now. That cost ${money(price.last.cost)}, and changing it should cost less.`

  function done(out) {
    // A part that waits, or is built already, isn't listed with anything to do.
    const builds = out.jobs.filter(job => job.kind === 'build' && job.dollars !== 0), turned = builds.filter(job => job.price?.other)
    for (const job of turned) out.says.push(otherWay(out.l, job.part, job.anew, job.price))
    const { l } = out, sum = f => out.jobs.some(one => f(one) === null) ? null : cents(out.jobs.reduce((all, one) => all + f(one), 0)), named = out.jobs.filter(one => one.price?.from)
    // A kind that nobody has done yet, beside others that are known, doesn't make the whole unknown.
    const main = out.jobs.filter(one => ['build', 'read', 'say', 'explain', 'contradictions', 'light'].includes(one.kind) || (one.kind === 'check' && one.eyes === 'lines')), known = main.length && main.every(one => one.usual !== null) || (!main.length && named.length)
    out.usual_ = out.usual ? out.usual : known ? { dollars: cents(out.jobs.reduce((all, one) => all + (one.usual ?? 0), 0)), minutes: cents(out.jobs.reduce((all, one) => all + (one.usual_minutes ?? 0), 0)) } : { dollars: sum(one => one.usual), minutes: sum(one => one.usual_minutes) }
    out.dollars = out.fixed.dollars; out.minutes = out.fixed.minutes
    // "The same cost … before" only stands beside work that is the same: each job in the same way and for as many lines.
    const same = job => { if (!job.price?.last || job.price.other) return false; if (!['build', 'check'].includes(job.kind)) return true; const was = l.jobs.filter(one => one.kind === job.kind && one.state === 'done' && one.part === job.part && (job.kind === 'build' ? (one.from == null) === Boolean(job.anew) : (one.eyes ?? 'lines') === (job.eyes ?? 'lines'))).sort((a, b) => a.number - b.number).at(-1); return Boolean(was) && (job.lines == null || was.lines === job.lines) }
    if (out.usual_.dollars !== null && out.usual_.dollars > out.dollars) out.usual_ = { ...out.usual_, dollars: out.dollars }
    // Where it was only ever built the other way, it is what that building took.
    const lasts = turned.length ? builds.every(job => job.price?.last) ? builds.map(job => job.price.last) : [] : out.jobs.length && out.jobs.every(same) ? out.jobs.map(one => one.price.last) : []; out.last = lasts.length ? { cost: cents(lasts.reduce((all, one) => all + one.cost, 0)), minutes: cents(lasts.reduce((all, one) => all + one.minutes, 0)) } : null
    if (l.left === null && !out.free) out.needs.add('cost'); if (out.commands.length) out.needs.add('trust'); if (out.files.length) out.needs.add('replace')
    if (out.usual_.dollars !== null) { const from = ['canon', 'project', 'part'].find(one => named.some(job => job.price.from === one)); if (from && !named.every(job => job.price.other)) out.says.push(`What it usually costs is ${FROM[from]}.`) } else out.says.push('Nobody has done this yet, so only the most that it can cost is known.')
    out.says.push(REPORTED, OVER)
    if (l.left !== null) { out.says.push(`${money(l.left)} are left of the budget, and this counts towards it.`); const none = unknownSays(unknownIn(l.jobs, ctx.budgetSince())); if (none) out.says.push(none) }
    if (ctx.stays === false) { out.says.push('Keep this open. It stops when the phone is locked.'); if (process.env.CANON_HARBOUR_SPOOL) out.says.push('A worker at Harbour goes on without it.') }
    if (out.commands.length) out.says.push(`This came with the project, and would run on this computer: ${out.commands.map(shown).join(' and ')}`)
    if (out.files.length) out.says.push(`${many(out.files.length, 'file')} that Canon didn't put there would be replaced: ${listed(out.files.slice(0, 5))}.`)
    return Object.assign(out, { usual: out.usual_.dollars, usual_minutes: out.usual_.minutes })
  }
  const answer = (name, out) => ({ offer: name, kind: out.input.kind, jobs: out.jobs, usual: out.usual, usual_minutes: out.usual_minutes, dollars: out.dollars, minutes: out.minutes, last: out.last, ...(out.matters ? { matters: out.matters } : {}), needs: [...out.needs], says: [...new Set(out.says)], ...(out.commands.length ? { command: out.commands.map(shown).join('\n') } : {}), ...(out.files.length ? { files: out.files } : {}) })

  /** Only what failed is done again. */
  async function again(input) {
    const l = await looks.look(), job = l.jobs.find(job => job.number === Number(input.failed)); if (!job) throw new Refusal('not_found', `There is no job ${input.failed}.`, 'Look at the list of them.')
    if (!['failed', 'cut_off', 'stopped'].includes(job.state)) throw bad(`Job ${job.number} ${job.state === 'done' ? 'didn\'t fail' : 'is still going on'}.`, 'Look at the next step.')
    const { failed, kind, ...rest } = input, about = { ...rest, kind: job.kind }
    // What was agreed to as a proposal is still that proposal when it is built again.
    if (job.kind === 'build') {
      const number = job.proposal ?? (job.round != null ? (await k.ask('rounds')).find(one => one.round === job.round)?.proposal : null)
      const own = number != null && looks.known('proposals.json', []).find(one => one.number === number)?.state === 'making'
      return plan({ ...about, kind: 'round', parts: [job.part], ...(own ? { proposal: number } : {}) })
    }
    if (job.kind === 'say') return plan({ ...about, said: job.said ?? wants.saidNow().filter(one => one.state === 'waiting').map(one => one.number) })
    if (job.kind === 'contradictions') return plan({ ...about, number: job.proposal })
    if (job.kind === 'light') return plan({ ...about, pages: (job.pages ?? []).filter(id => l.pages.has(id)) })
    if (job.kind === 'sentences') return plan({ ...about, parts: [job.part] })
    if (job.kind === 'verify') throw bad('The tests are tried again with `verify`, which costs nothing.', 'Run `canon verify`.')
    if (job.kind === 'take') throw bad('A pile of tickets is taken again with `take`.', 'Take the list again. Those that were read are left out.')
    if (job.kind === 'check') {
      const rows = readJson(looks.file('builds', String(job.number), 'lines.json'), []), part = l.part(job.part), own = looks.answers(job.part)
      if (job.eyes === 'wish') return plan({ ...about, parts: [job.part], eyes: ['wish'] })
      const left = part.lines.filter(line => rows.some(row => row.page === line.page && row.line === line.text) && !own.some(one => one.check === job.number && one.line === line.text && one.page === line.page)).map(line => line.number)
      if (!left.length) throw new Refusal('nothing', 'Every line of it has an answer by now.', 'There is nothing left to do again.')
      return plan({ ...about, parts: [job.part], lines: left, eyes: job.eyes === 'missed' ? ['missed'] : ['lines'] })
    }
    return plan(about)
  }

  async function offer(input = {}) {
    for (const [name, one] of open) if (Date.now() - one.when > ctx.times.offer) open.delete(name)
    const { place: _, ...rest } = input, out = await plan(rest), name = random(9)
    open.set(name, { out, when: Date.now(), done: null })
    return answer(name, out)
  }
  function start({ offer: name, agreed = [], from_worker: asker } = {}) {
    const one = open.get(name)
    if (!one || Date.now() - one.when > ctx.times.offer) throw stale()
    // Whoever presses twice gets the same work.
    if (one.done) return one.done
    const run = (mine = null) => begin(name, one, Array.isArray(agreed) ? agreed : [agreed], asker, mine).then(({ finished, ...answer }) => ({ answer, finished })).catch(error => { one.done = null; throw error })
    const { building: parts, proposal, input } = one.out
    if (!parts) return one.done = run().then(got => got.answer)
    const key = JSON.stringify([input.kind, [...parts].sort(), proposal, input.round ?? null, input.builders ?? 1, one.out.given, input.worker ?? null, input.model ?? null, input.effort ?? null, input.new ?? null, input.change ?? null, one.out.print])
    const mine = { parts, proposal, key, since: null, got: null }, gone = () => { const i = builds.indexOf(mine); if (i >= 0) builds.splice(i, 1) }
    const own = () => { builds.push(mine); mine.got = run(mine); mine.got.then(got => Promise.resolve(got.finished).finally(gone), gone); return mine.got.then(got => got.answer) }
    const near = builds.filter(other => other.proposal === proposal && parts.some(part => other.parts.includes(part)))
    if (!near.length) return one.done = own()
    return one.done = (async () => {
      const jobs = await k.ask('jobs')
      // What it has built already isn't what is asked for now: that is a build of its own.
      const built = (other, part) => other.since !== null && ((of) => of.length > 0 && !of.some(job => ['running', 'waiting'].includes(job.state)))(jobs.filter(job => job.kind === 'build' && job.part === part && job.number > other.since))
      const still = near.filter(other => parts.some(part => other.parts.includes(part) && !built(other, part)))
      if (!still.length) return own()
      // The same one, asked for twice: whoever asks second gets the jobs of the first.
      const same = still.find(other => other.key === key)
      if (same) { await agree(one.out, [agreed].flat()); return (await same.got).answer }
      const names = [...new Set(still.flatMap(other => other.parts))]
      throw new Refusal('busy', `${listed(names)} ${names.length === 1 ? 'is' : 'are'} being built already.`, 'Wait until that is finished, or ask for the other parts alone.')
    })().catch(error => { one.done = null; throw error })
  }
  const builds = []
  const stale = () => new Refusal('not_found', 'This offer isn\'t there any more: it holds for an hour, or until the pages change.', 'Ask for a new one.')
  async function begin(name, { out }, list, asker, mine = null) {
    if (asker) for (const job of out.jobs) mayStart(place, job.who, { from_worker: asker, worker: out.input.worker })
    const l = await looks.look()
    if (print(l) !== out.print) { open.delete(name); throw stale() }
    if (out.needs.has('cost') && !list.includes('cost')) throw new Refusal('cost', out.usual === null ? `This can cost up to ${money(out.dollars)}. Nobody has done it yet.` : `This costs about ${money(out.usual)}, and never more than ${money(out.dollars)}, ${BUT}.`, 'Agree to `cost` to have it done.', { usual: out.usual, dollars: out.dollars, minutes: out.minutes })
    if (l.left !== null && l.left + 0.005 < Math.min(out.dollars, 0.4)) throw new Refusal('budget', `Only ${money(l.left)} are left of the budget by now.`, 'Set a new one, or ask for less.')
    await agree(out, list); if (mine) mine.since = Math.max(0, ...l.jobs.map(job => job.number)); return out.run(new Set(list))
  }
  return { offer, start, verify, take, make, outlook, plan, takeIn, againNow, checkAlone, picture }
}
