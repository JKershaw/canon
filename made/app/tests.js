// `canon verify`: the tests from the pages (canon/app/command.md, "Having it made", and canon/app/work/verifying.md).
// Trying them costs nothing. Only turning lines into sentences does, and that is asked first.
import { called, testsSay, thePart, verified } from './stands.js'
import { agree, agreedTo, doing, follow, limits, marks, run } from './work.js'
import { flat, many, money, stop as full } from './terminal.js'

export async function verify(ctx) {
  const { t, s, options, args } = ctx, parts = []
  for (const name of args) parts.push((await thePart(ctx, name)).name)
  const chosen = { ...(parts.length ? { parts } : {}), ...Object.fromEntries(['quick', 'faults', 'everywhere', 'only', 'lanes'].filter(one => options[one] !== undefined).map(one => [one, options[one]])) }
  await s.app(); if (s.said) t.tell(s.said)
  const given = agreedTo(options)
  // Lists the tests. That starts the thing, but not before whatever it takes to run it has been agreed to.
  const list = extra => doing(ctx, 'verify', { ...chosen, list: true }, { extra })

  // Everything is asked before anything is started: first what turning lines costs, which only takes an offer, and
  // then what may run, which Work names when it refuses to list the tests.
  let turned = true, found = null
  const names = await toTurn(ctx, parts)
  if (names) {
    let offer = null
    const agreeing = async made => {
      offer = made
      const agreed = await agree(ctx, { ...offer, needs: offer.needs.filter(one => one !== 'trust') })
      if (given.includes('trust')) return agreed
      let asked = false
      found = await list(async error => {
        if (error.code !== 'trust') return {}
        asked = true; return { command: together(error.command, offer.command), dollars: offer.dollars }
      })
      // A worker of one's own can have to be agreed to where nothing else has.
      if (!asked && offer.needs.includes('trust')) { await agree(ctx, { needs: ['trust'], command: offer.command, dollars: offer.dollars }); asked = true }
      return asked ? [...agreed, 'trust'] : agreed
    }
    // What the turning prints as its answer isn't the answer of this command.
    ctx.values = []
    try {
      const code = await run(ctx, { kind: 'sentences', ...(names.length ? { parts: names } : {}) }, { after: came, agreeing })
      const untold = linesOf(offer)
      if (options['no-wait']) { const [one] = ctx.values; if (t.json) t.value({ jobs: one?.jobs ?? [], untold }); else t.say(`\`${ctx.type('wait')}\` waits for that, and then \`${ctx.type('verify', ...ctx.args, ...(options.list ? ['--list'] : []))}\` ${options.list ? 'lists' : 'tries'} the tests.`); return code }
      // What was listed before the turning lacks what came of it.
      turned = code === 0; found = null
    } catch (error) {
      // There was nothing to turn.
      if (error.code !== 'nothing') {
        // Without a yes to the money nothing is turned. What was turned before is still tried, because that costs nothing.
        if (!['cost', 'budget'].includes(error.code)) throw error
        const dollars = offer?.dollars, untold = offer ? linesOf(offer) : 0
        // Where nobody can be asked, a refusal names all that is missing at once.
        found = await list(async other => other.code === 'trust' && !t.person && error.code === 'cost' ? { needs: ['cost'], command: together(other.command, offer.command), dollars } : {})
        if (!options.list && !found.tests.length && !found.says) throw error
        t.tell(error.code === 'budget' ? `${error.message} ${error.next}` : `${untold ? left(untold) : 'Some lines haven\'t been turned into tests yet.'} Nobody has agreed to what turning them costs${typeof dollars === 'number' ? `, at most ${money(dollars)}` : ''}, so only the tests that there are get ${options.list ? 'listed' : 'tried'}.`)
      }
    } finally { delete ctx.values }
  }

  if (options.list) return listed(ctx, found ?? await list(), turned)
  const before = await marks(ctx)
  const out = await doing(ctx, 'verify', { ...chosen, ...limits({ worker: options.worker, model: options.model }) }, { go: 'Try them?' })
  if (!out.jobs?.length) return results(ctx, { ...out, jobs: [] }, { turned, done: false })
  return follow(ctx, 'verify', out, before, (ctx, kind, { jobs, stopping }) => results(ctx, { ...out, jobs }, { turned, done: !stopping && jobs.every(job => job.state === 'done') }))
}
/**
 * The parts whose lines are turned for this: those that were named, or else all of which there is something to try.
 * Null where nothing is there to try, which Work says by itself before anything has been paid for.
 */
async function toTurn(ctx, named) {
  const { parts } = await ctx.s.ask('status'), made = one => Boolean(one.built || one.own)
  const there = parts.filter(one => made(one) || (one.name === '*' && parts.some(made))).map(one => one.name)
  if (!there.length || !named.every(name => there.includes(name))) return null
  return named.length ? named : there
}
const linesOf = offer => offer.jobs.reduce((all, job) => all + (job.lines ?? 0), 0)
/** Two lists of what would run, as one in which each stands once. */
const together = (...lists) => [...new Set(lists.flatMap(one => String(one ?? '').split('\n')).filter(Boolean))].join('\n')
/** What comes of turning: whether it was done. */
async function came(ctx, kind, { jobs, stopping }) {
  const done = !stopping && jobs.every(job => job.state === 'done'), cost = jobs.reduce((all, job) => all + (job.cost ?? 0), 0)
  if (jobs.length) ctx.t.tell(jobs.some(job => typeof job.cost !== 'number') ? 'What turning them cost isn\'t known.' : `Turning them cost $${cost.toFixed(2)}.`)
  return done ? 0 : 1
}

/** `says` is why tests couldn't be listed. Where it is there, or lines wait to be turned, nothing says that there are none. */
function listed(ctx, { tests, untold, says }, turned) {
  const { t } = ctx, code = says || !turned ? 1 : 0
  if (t.json) { t.value({ tests, untold, ...(says ? { says } : {}) }); return code }
  if (says) t.say(says)
  else if (!tests.length && !untold) t.say('No test could be listed. That takes a pack that can try what was made, such as Screens, and lines that it has words for.')
  for (const one of tests) t.say(`${called(ctx, one.part)}: ${flat(one.text)}`, 2)
  if (tests.length) t.say(`\n${many(tests.length, 'test')}. None was tried.`)
  if (untold) t.say(`${left(untold)} \`${ctx.type('verify', ...ctx.args, '--list', '--yes')}\` turns ${untold === 1 ? 'it' : 'them'} first.`)
  return code
}
const left = untold => `${many(untold, 'line')} ${untold === 1 ? 'hasn\'t' : 'haven\'t'} been turned into tests yet.`

/** Every "no", what the description doesn't say, and how many lines have a test. */
async function results(ctx, out, { turned, done }) {
  const { t } = ctx, names = ctx.args.length ? await Promise.all(ctx.args.map(async name => (await thePart(ctx, name)).name)) : null
  const all = (await verified(ctx)).filter(one => !names || names.includes(one.part)), { parts } = await ctx.s.ask('status')
  // A part that was named and has no answer couldn't be tried.
  const without = (names ?? []).filter(name => !all.some(one => one.part === name))
  const bad = all.some(one => one.needs || one.noes?.some(no => no.is !== 'test'))
  const code = done && turned && !bad && !without.length ? 0 : 1
  if (t.json) { const why = out.says || all.flatMap(one => one.needs ?? []).join(' '); t.value({ jobs: out.jobs, untold: out.untold, ...(why ? { says: why } : {}) }); return code }
  if (out.says) t.say(out.says)
  // Why nothing came of it, where nothing else has said so.
  if (!all.length && !out.says && !out.untold) t.say(out.jobs.length ? 'No answer came of it.' : 'Nothing could be tried here. That takes a pack that can try what was made, such as Screens.')
  const IS = { mend: 'It is to be mended.', ask: 'The description doesn\'t say, so it is yours to decide.', test: 'The test is what is wrong.' }
  // The number and the words of the line that a "no" is about. Those of a pack have none.
  const at = (part, no) => { if (no.line === null || no.line === undefined) return no.from && no.from !== 'page' ? `From the pack ${no.from}` : 'From a pack'; const line = parts.find(one => one.name === part)?.lines.find(one => one.page === no.page && (one.number === no.line || one.text === no.line)); return line ? `${called(ctx, part)} ${line.number}  "${flat(line.text)}"` : `${no.page}, line ${no.line}` }
  for (const one of all) {
    t.say(`\n${called(ctx, one.part)}: ${testsSay(one)}`, 2)
    for (const no of one.noes ?? []) {
      t.say(`  No: ${flat(no.text)}${no.tests > 1 ? ` (${no.tests} tests)` : ''}`, 6)
      t.say(`      ${at(one.part, no)}`, 6)
      if (no.did) t.say(`      Done: ${full(flat([no.did].flat().join(', ')))}`, 6)
      t.say(`      Seen: ${no.saw ? full(flat(no.saw)) : 'not recorded.'}`, 6)
      if (IS[no.is]) t.say(`      ${IS[no.is]}`, 6)
    }
    const asked = (one.noes ?? []).filter(no => no.is === 'ask')
    if (asked.length) { t.say('  What the description doesn\'t say:'); for (const no of asked) t.say(`    ${full(flat(no.text))}${no.saw ? ` Seen: ${full(flat(no.saw))}` : ''}`, 4) }
    // A line without a reason is one that nobody has turned, and those are only counted.
    const cannot = (one.untold ?? []).filter(no => no.why)
    if (cannot.length) { t.say(`  ${many(cannot.length, 'line')} can't be tried in this way:`); for (const no of cannot) t.say(`    ${no.line === null || no.line === undefined ? no.page : at(one.part, no)}: ${full(flat(no.why))}`, 6) }
  }
  for (const name of without) t.say(`\n${called(ctx, name)} couldn't be tried.`)
  if (out.untold) t.say(`\n${left(out.untold)} ${agreedTo(ctx.options).includes('cost') ? '' : `\`${ctx.type('verify', ...ctx.args, '--yes')}\` turns ${out.untold === 1 ? 'it' : 'them'} first.`}`.trimEnd())
  if (all.some(one => one.noes?.length)) t.say(`\n\`${ctx.type('status')}\` shows the next step.`)
  return code
}
