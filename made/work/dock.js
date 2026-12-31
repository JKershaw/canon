// Asking both: runs a project's own command that asks a docked part and the software in use the same
// (canon/app/keeper/docked.md#asking-both, canon/app/service.md `dock`). Costs nothing and is no job.
import { run } from './proc.js'
import { Refusal, isObject, short } from './util.js'

const LIMIT = 30 * 60000
/** The objects that a command printed, one in each line. What isn't one of the four kinds is left out. */
export function linesOf(text) {
  const out = []
  for (const row of String(text).split('\n')) {
    const at = row.trim(); if (!at.startsWith('{')) continue
    let one; try { one = JSON.parse(at) } catch { continue }
    if (isObject(one) && ['about', 'asked', 'failed', 'end'].some(name => Object.hasOwn(one, name))) out.push(one)
  }
  return out
}
export function docking(ctx) {
  const { k, place } = ctx; let now = null
  const refuse = (code, message, next, more) => new Refusal(code, message, next, more)

  async function dock(input = {}) {
    if (k.looking) throw refuse('looking', 'This project is only for looking.', 'Make a copy of your own first.')
    if (input.stop) { if (!now) return { stopped: false }; now.stopped = true; await now.run.stop('stop'); return { stopped: true } }
    if (now) throw refuse('busy', 'Both are being asked already.', 'Wait until that is through, or stop it.')
    const list = await k.ask('docked', {}), part = input.part ?? (Array.isArray(list) ? list[0]?.part : null)
    if (!part) throw refuse('not_found', 'There is no docked part in this project.', 'Look at what the project holds under `canon/docking/`.')
    const about = await k.ask('docked', { part }), command = about?.docked?.ask?.command
    if (typeof command !== 'string' || !command.trim()) throw refuse('nothing', `${part} has no command that asks both.`, 'Whoever leads its work names one as `ask.command` in `docked.json`.')
    if (!await k.agreed(command)) {
      if (!input.agreed?.includes('trust')) throw refuse('trust', `Asking both runs this command on this computer: ${command}`, 'Read it. If it may run, ask again and agree to `trust`.', { command })
      await k.agree(command)
    }
    // Only one at a time: this is noted before anything is awaited.
    const was = Array.isArray(about.seen?.asked) ? about.seen.asked.length : null, mine = { part, stopped: false, run: null }
    if (now) throw refuse('busy', 'Both are being asked already.', 'Wait until that is through, or stop it.')
    now = mine
    let done = 0
    const report = () => { const n = linesOf(mine.run?.out() ?? '').filter(one => one.asked).length; if (n !== done) { done = n; k.asking?.(part, { done, of: was })?.catch?.(() => {}) } }
    try {
      await k.asking?.(part, { done: 0, of: was })
      mine.run = run(command, { cwd: place, ms: LIMIT, heard: report })
      const end = await mine.run.done, rows = linesOf(end.out)
      if (mine.stopped || end.why === 'stop') throw refuse('failed', 'It was stopped. What was known before stays as it was.', 'Ask both again when you want to.')
      if (end.why === 'time') throw refuse('failed', 'It ran for 30 minutes and was ended. What was known before stays as it was.', 'Make the command faster, or have it ask fewer things.')
      const failed = rows.find(one => one.failed !== undefined)
      if (failed) throw refuse('failed', `It couldn't go on: ${short(String(failed.failed), 400)}`, 'What was known before stays as it was. Mend what it says, and ask again.')
      const last = rows.findLast(one => isObject(one.end))
      if (end.failed || end.code !== 0 || !last) throw refuse('failed', `It ended without coming to its end${end.code ? ` (code ${end.code})` : ''}. ${short(String(end.err || end.out).trim(), 400)}`.trim(), 'What was known before stays as it was. Look at what it said, and ask again.')
      const first = rows.find(one => isObject(one.about))?.about ?? null, asked = rows.filter(one => isObject(one.asked)).map(one => one.asked)
      await k.asked(part, { about: first, asked })
      const after = await k.ask('docked', { part })
      return { asked: asked.length, same: asked.filter(one => one.same === true).length, changed: after?.seen?.runs?.[0]?.changed ?? [], unexplained: after?.unexplained ?? [] }
    } finally { now = null; await k.asking?.(part, null)?.catch?.(() => {}) }
  }
  return { dock, going: () => now !== null, end: async () => { if (now) { now.stopped = true; await now.run?.stop('stop').catch(() => {}) } } }
}
