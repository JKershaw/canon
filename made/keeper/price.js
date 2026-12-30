// What work usually costs, and the most that it can cost (canon/app/work/money.md).
const DEFAULTS = { dollars: 30, minutes: 120, at_once: 3 }
const OTHERS = { dollars: 2, minutes: 10 }, LIGHT = { dollars: 4, minutes: 30 }
const amount = (value, otherwise) => typeof value === 'number' && value > 0 && Number.isFinite(value) ? value : otherwise
export const cents = n => Math.round(n * 100) / 100
const minutesOf = job => job.started && job.ended ? Math.max(0, (Date.parse(job.ended) - Date.parse(job.started)) / 60000) : null
const countOf = lines => Array.isArray(lines) ? lines.length : typeof lines === 'number' ? lines : null

export function limitsOf(config) {
  const own = config.limits ?? {}
  return { dollars: amount(own.dollars, DEFAULTS.dollars), minutes: amount(own.minutes, DEFAULTS.minutes), at_once: Math.max(1, Math.floor(amount(own.at_once, DEFAULTS.at_once))), set: { dollars: amount(own.dollars, null) !== null, minutes: amount(own.minutes, null) !== null } }
}
/** What was spent since a moment. A worker that didn't tell counts with its whole limit. */
export const spentSince = (jobs, since) => jobs.filter(job => job.ended && (!since || Date.parse(job.started ?? job.ended) >= Date.parse(since))).reduce((sum, job) => sum + (typeof job.cost === 'number' ? job.cost : job.worker == null ? 0 : amount(job.dollars, 0)), 0)

/** `jobs` are those of the project, `canon` those of Canon's own, and `left` is what is left of a budget, or null. */
export function price({ jobs, canon = [], config, left = null, cut = true }, { kind = 'build', part = null, lines = null, anew = true, eyes = 'lines', pages = null, tickets = null } = {}) {
  const n = countOf(lines), limits = limitsOf(config)
  const good = job => job.kind === kind && job.state === 'done' && typeof job.cost === 'number' && job.ended && job.started && (kind !== 'check' || (job.eyes ?? 'lines') === eyes)
  const same = job => kind !== 'build' || (job.from == null) === Boolean(anew)
  const mine = job => part == null || job.part === part || (!cut && job.part !== '*')
  // A check in several goes counts as one.
  const whole = (list, last) => kind !== 'check' ? [last] : list.filter(job => job.part === last.part && (job.round ?? null) === (last.round ?? null) && last.number - job.number < 10 && Math.abs(Date.parse(last.started) - Date.parse(job.started)) < 6 * 3600000)
  const sum = (list, f) => list.reduce((all, job) => all + (f(job) || 0), 0)
  const out = { usual: null, usual_minutes: null, last: null, from: null }
  const own = jobs.filter(job => good(job) && mine(job)), way = own.filter(same)
  const scaled = (list, base) => kind === 'check' && n !== null && sum(list, job => job.lines) > 0 ? base * n / sum(list, job => job.lines) : base
  const least = kind === 'check' && eyes === 'lines' ? 0.4 : 0
  if (own.length) {
    const goes = whole(way.length ? way : own, (way.length ? way : own).at(-1)), cost = sum(goes, job => job.cost), took = sum(goes, minutesOf)
    out.last = { cost: cents(cost), minutes: cents(took) }
    out.usual = cents(Math.max(Math.min(least, cost), scaled(goes, cost))); out.usual_minutes = cents(scaled(goes, took)); out.from = 'part'
    if (!way.length) out.other = true
  }
  // What it cost for as many lines, here or in Canon's own project.
  for (const [from, list] of [['project', jobs], ['canon', canon]]) if (out.usual === null) {
    const all = list.filter(job => good(job) && same(job))
    if (!all.length) continue
    const counted = all.filter(job => job.lines > 0)
    const each = f => counted.length && n !== null ? sum(counted, f) / sum(counted, job => job.lines) * n : sum(all, f) / all.length
    out.usual = cents(Math.max(n ? least : 0, each(job => job.cost))); out.usual_minutes = cents(each(minutesOf)); out.from = from
  }
  // Turning lines into sentences usually costs about as much as a sort, and trying them costs nothing.
  if (kind === 'sentences' && out.usual === null) { const sort = price({ jobs, canon, config, cut }, { kind: 'sort', part }); Object.assign(out, { usual: sort.usual, usual_minutes: sort.usual_minutes }) }
  if (kind === 'verify') return { ...out, usual: 0, dollars: 0, minutes: limits.minutes }
  let most
  if (kind === 'build' || kind === 'check') {
    most = { dollars: limits.dollars, minutes: limits.minutes }
    const both = ['build', 'check'].map(one => jobs.filter(job => job.kind === one && mine(job) && job.state === 'done' && job.worker != null && (job.eyes ?? 'lines') === 'lines').at(-1)).filter(Boolean).map(last => last.kind === 'check' ? jobs.filter(job => job.kind === 'check' && job.part === last.part && job.state === 'done' && (job.eyes ?? 'lines') === 'lines' && (job.round ?? null) === (last.round ?? null) && last.number - job.number < 10) : [last])
    if (!limits.set.dollars) most.dollars = Math.max(most.dollars, Math.ceil(3 * Math.max(0, ...both.map(list => sum(list, job => job.cost)))))
    if (!limits.set.minutes) most.minutes = Math.max(most.minutes, Math.ceil(3 * Math.max(0, ...both.map(list => sum(list, minutesOf)))))
    if (out.last && limits.set.dollars && out.last.cost > limits.dollars) out.over = true
  } else {
    const usual = kind === 'light' ? { dollars: LIGHT.dollars * Math.max(1, Math.ceil((countOf(pages) ?? 1) / 12)), minutes: LIGHT.minutes * Math.max(1, Math.ceil((countOf(pages) ?? 1) / 12)) }
      : kind === 'take' ? { dollars: cents(OTHERS.dollars + 0.2 * (countOf(tickets) ?? n ?? 0)), minutes: OTHERS.minutes + (countOf(tickets) ?? n ?? 0) } : OTHERS
    most = kind === 'take' || kind === 'light' ? usual : { dollars: Math.min(usual.dollars, limits.dollars), minutes: Math.min(usual.minutes, limits.minutes) }
  }
  if (left !== null) most.dollars = Math.min(most.dollars, Math.max(0, left))
  return { ...out, dollars: cents(most.dollars), minutes: most.minutes }
}
/** Several pieces together. What isn't known of one isn't known of all. */
export const together = list => list.length ? { usual: list.some(one => one.usual === null) ? null : cents(list.reduce((sum, one) => sum + one.usual, 0)), dollars: cents(list.reduce((sum, one) => sum + one.dollars, 0)) } : { usual: 0, dollars: 0 }
export { minutesOf }
