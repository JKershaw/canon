// Work that went on somewhere else while the app was closed, and that no round waits for: it is taken in once, as it
// would have been, and nothing of it is sent again (canon/app/work/workers.md, "Adding a kind").
import { readJson } from './util.js'

export async function jobsBack(ctx, rows) {
  const { k, works, wants, looks, offers } = ctx
  await Promise.all(rows.map(async ({ job, one }) => {
    const l = await looks.look(), about = { number: job.number, kind: job.kind, part: job.part, call: l.call(job.part), worker: { kind: 'harbour', model: job.model, effort: job.effort }, dollars: job.dollars, minutes: job.minutes, saved: one.saved, folder: one.folder, record: job.harbour, proposal: job.proposal, round: job.round ?? null, message: () => '' }
    const lines = readJson(looks.file('builds', String(job.number), 'lines.json'), [])
    if (job.kind === 'build') { const end = await works.build({ ...about, lines: null }); if (end.fine) await offers.takeIn([{ number: job.number }], []) } else if (job.kind === 'sentences') await ctx.tests.turn(job.number, job.part, about)
    else if (job.kind === 'check') await works.check({ ...about, eyes: job.eyes, lines: lines.map(line => ({ number: line.number, page: line.page, text: line.line })) }); else {
      const end = await works.plain({ ...about, form: job.kind !== 'explain' }), { result } = end
      if (end.left || !result || end.state === 'stopped') return
      if (job.kind === 'sort') await wants.sorted(job.number, result)
      if (job.kind === 'read') await wants.read(job.number, result)
      if (job.kind === 'say') await wants.heard(job.number, job.said ?? [], result)
      if (job.kind === 'contradictions') await wants.contradictions(job.proposal, [result])
      if (job.kind === 'take' && Array.isArray(result.tickets)) await wants.taken(job.number, looks.known('tickets.json', []).filter(one => one.waits), result.tickets, result)
    }
  }))
  await ctx.after();
}
