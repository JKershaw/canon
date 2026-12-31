// How an amount is shared out (canon/app/work/money.md, "Sharing it out"). What work usually costs comes from the
// Keeper, so that a button and the question after it name the same amount.
import { cents, down, money } from './util.js'

const LEAST = { build: 1, check: 0.6 }, EACH = { build: 0.1, check: 0.05 }
export const minutesOf = job => job.started && job.ended ? Math.max(0, (Date.parse(job.ended) - Date.parse(job.started)) / 60000) : 0
const finished = (jobs, { kind, part, eyes }) => jobs.filter(job => job.kind === kind && (part === undefined || job.part === part) && (kind !== 'check' || (job.eyes ?? 'lines') === (eyes ?? 'lines')) && job.state === 'done' && typeof job.cost === 'number')
/** What the last work of this kind on this part cost, or null. */
export const lastCost = (jobs, one) => finished(jobs, one).sort((a, b) => a.number - b.number).at(-1)?.cost ?? null
/** What somebody needs at least to be sent to work at all. */
export function leastOf(jobs, { kind, part, lines = 0, eyes, sort = false }) {
  const done = finished(jobs, { kind, part, eyes }).filter(job => job.cost > 0 && job.worker !== null), own = done.length ? Math.min(...done.map(job => job.cost)) : Math.max(LEAST[kind] ?? 0.4, (EACH[kind] ?? 0) * lines)
  return cents(own + (sort && kind === 'check' ? leastOf(jobs, { kind: 'sort' }) : 0))
}
/** A limit in `canon.json` that is lower than somebody's least holds as it stands. What is left of a budget doesn't lower a least. */
export const floorOf = (l, least) => Math.min(least, l.limits.dollars > 0 ? l.limits.dollars : Infinity)
/** What is set aside before a build, to try and sort what it makes. */
export function asideOf(jobs, { part, lines, limit }) {
  const check = lastCost(jobs, { kind: 'check', part }), sort = lastCost(jobs, { kind: 'sort' })
  return cents(Math.min(limit / 3, check !== null ? (check + (sort ?? 0.4)) * 1.25 : 0.05 * lines + 0.4))
}
/** What a check is likely to take, and so isn't there for anything that is left out before it: twice the last time, up to its limit, and never less than its least. */
export const needOf = (l, { part, lines = 0, eyes, limit }) => Math.max(floorOf(l, leastOf(l.jobs, { kind: 'check', part, lines, eyes })), Math.min(limit, 2 * (lastCost(l.jobs, { kind: 'check', part, eyes }) ?? 0)))
/**
 * Turning lines into sentences is left out first: it is paid out of `spare`, which is what nobody else needs. Gives for
 * each of `prices` what it gets, or null if that would be less than its least.
 */
export const sparedForTurning = (spare, prices, least) => prices.map(price => { const got = down(Math.max(0, Math.min(price, spare))); if (got + 1e-6 < Math.min(least, price)) return null; spare -= got; return got })
/**
 * Shares `total` among pieces, each { least, last, lines, limit, [group, cap] }, in their order. Those of one group get
 * no more than `cap` all together.
 * Gives { dollars: [], left: [], enough },
 * where `dollars` has null for one that isn't started, `left` their places, and `enough` what would do for all.
 */
export function share(total, pieces) {
  const enough = cents(pieces.reduce((sum, one) => sum + one.least, 0)), out = pieces.map(() => null), left = []
  let used = 0
  const inGroup = new Map(), capOf = one => one.group === undefined ? Infinity : one.cap ?? Infinity
  pieces.forEach((one, i) => { const { least } = one, held = inGroup.get(one.group) ?? 0; if (used + least <= total + 1e-6 && held + least <= capOf(one) + 1e-6) { out[i] = least; used += least; inGroup.set(one.group, held + least) } else left.push(i) })
  const on = pieces.map((_, i) => i).filter(i => out[i] !== null)
  /** Gives each what it still wants, or if there isn't enough for that, its share of what is left. */
  const raise = goals => { const wants = on.map(i => [i, Math.max(0, Math.min(goals(i), pieces[i].limit) - out[i])])
    for (const [group, held] of inGroup) { const own = wants.filter(([i]) => group !== undefined && pieces[i].group === group), asked = own.reduce((all, [, n]) => all + n, 0), free = Math.max(0, capOf(pieces[own[0]?.[0]] ?? {}) - held); if (asked > free) for (const want of own) want[1] *= free / asked }
    const sum = wants.reduce((all, [, n]) => all + n, 0), part = sum > 0 ? Math.min(1, (total - used) / sum) : 0; for (const [i, n] of wants) { out[i] += n * part; used += n * part; inGroup.set(pieces[i].group, inGroup.get(pieces[i].group) + n * part) } }
  raise(i => pieces[i].last != null ? 2 * pieces[i].last : 0)
  const fresh = on.filter(i => pieces[i].last == null), lines = fresh.reduce((sum, i) => sum + Math.max(1, pieces[i].lines ?? 1), 0), rest = total - used
  if (fresh.length) raise(i => pieces[i].last == null ? out[i] + rest * Math.max(1, pieces[i].lines ?? 1) / lines : 0)
  raise(i => pieces[i].limit)
  return { dollars: out.map(n => n === null ? null : down(n)), left, enough }
}
/** A sentence for when a worker says another cost than its receipt, by more than a tenth. The receipt counts. */
export const costsApart = (said, receipt) => typeof said === 'number' && typeof receipt === 'number' && Math.abs(said - receipt) > 0.1 * receipt + 1e-9 ? `The worker says that it cost ${money(said)}, and Harbour's receipt says ${money(receipt)}. The receipt counts.` : null
/** What a piece of work has used up. One that didn't tell counts with its whole limit. */
export const usedBy = job => typeof job.cost === 'number' ? job.cost : job.worker == null ? 0 : job.dollars ?? 0
export const waitSays = (names, enough) => `${names} ${/ and |,/.test(names) ? 'wait' : 'waits'}, because the amount isn't enough for everybody. ${money(enough)} would be enough for all.`

/** Said wherever the most that something can cost is said: what those still at work use beyond their shares isn't in it. */
export const OVER = 'What is said to be the most is what was agreed to. Those still at work when one goes over its share use something beyond their own before they are stopped, so the whole can go over by that.'
/** The clause that follows an amount that is named as the most. */
export const BUT = 'but for what those still at work use beyond their own shares before they are stopped'
/** How many pieces of work since `since` told nothing of their cost, and so count with their whole limit towards what may still be spent. */
export const unknownIn = (jobs, since) => jobs.filter(job => job.ended && (!since || Date.parse(job.started ?? job.ended) >= Date.parse(since)) && typeof job.cost !== 'number' && job.worker != null && (job.dollars ?? 0) > 0).length
export const unknownSays = n => n ? `${n === 1 ? 'One piece of work' : `${n} pieces of work`} didn't tell what ${n === 1 ? 'it' : 'they'} cost, so ${n === 1 ? 'it counts' : 'each counts'} with its whole limit towards what may still be spent.` : null
