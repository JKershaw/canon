// Any program that reads a message from its input and works in the folder in which it was started
// (canon/app/work/workers.md, "The kind `command`"). A kind has one function, `start(task, tools)`, and gives
// { done, stop() }. `done` gives { ok, answer, cost, over, why, next, passes, model }.
import { run } from '../proc.js'
import { isObject, short, words } from '../util.js'

/** Reasons that pass: a lost connection, or a subscription that has nothing left for this hour. */
export const PASSES = /\b(rate.?limit|usage limit|limit (was )?reached|hit your limit|overloaded|too many requests|temporarily unavailable|service unavailable|connection (error|refused|reset|lost|closed)|network (error|is unreachable)|fetch failed|timed? ?out (while )?connect|ECONNRE\w+|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|socket hang up|(429|502|503|529)\b.{0,40}(error|status|overload|request)|(error|status):? ?(429|502|503|529))/i
const SPENT = /\b(budget|money|amount)\b.{0,40}\b(used up|exhausted|exceeded|reached|spent)\b|error_max_budget/i

const UNSTARTED = 'Nothing was built or changed. The program that was chosen as the worker may be missing, or may not be a program. Open the settings and choose another worker: Claude Code is the usual one. After that, try again.'

export function lastJson(out) {
  const row = out.trimEnd().split(/\r?\n/).at(-1)?.trim() ?? ''
  if (!row.startsWith('{')) return null
  try { const one = JSON.parse(row); return isObject(one) ? one : null } catch { return null }
}
/** What a program that has ended has said about itself, in the form that every kind gives back. */
export function told({ code, signal, out, err, why, failed }, { dollars }) {
  const last = lastJson(out), number = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
  const answer = last ? words(last.result) ?? words(last.text) ?? '' : out.trim()
  const cost = last ? number(last.total_cost_usd) ?? number(last.cost) : null
  const spent = (cost !== null && dollars != null && cost >= dollars - 1e-9) || (last?.is_error || code !== 0 ? SPENT.test(`${last?.subtype ?? ''} ${answer}`) : false)
  const fine = why === 'enough' || (why === null && code === 0), is_error = Boolean(last?.is_error)
  const reason = is_error ? short(answer || last.subtype || 'It didn\'t say why.', 400) : fine ? null : short(answer && code !== 0 && !last ? err.trim() || answer : err.trim() || answer, 400)
  // The shell ends with 126 or 127 when the command itself couldn't be run at all, and a `#!` line that leads nowhere says so.
  const unstarted = Boolean(failed) || (!last && !answer && (code === 126 || code === 127 || /bad interpreter/i.test(err)))
  if (unstarted) return { ok: false, answer, cost, over: null, model: null, why: `The worker couldn't be started on this computer. The computer said: ${short(err.trim() || failed?.message || `it ended with ${code}`, 300)}`, next: UNSTARTED, passes: false, last }
  return {
    ok: fine && !is_error, answer, cost, over: why === 'time' ? 'time' : why === 'stop' ? 'stop' : spent ? 'money' : null, model: words(last?.model),
    why: failed ? failed.message : fine && !is_error ? null : is_error ? reason : `${signal ? `It was ended by ${signal}` : `It ended with ${code}`}${reason ? `: ${reason}` : '.'}`,
    passes: !(fine && !is_error) && why === null && PASSES.test(`${reason ?? ''} ${err.slice(-2000)}`), last,
  }
}
export const surroundings = ({ dollars, minutes, model, effort }) => ({ CANON_WORKER: '1', CANON_DOLLARS: String(dollars), CANON_MINUTES: String(Math.round(minutes * 100) / 100), ...(model ? { CANON_MODEL: model } : {}), ...(effort ? { CANON_EFFORT: String(effort) } : {}) })

export function start(task, { noted = () => {}, heard = () => {} } = {}) {
  const one = run(task.command, { cwd: task.folder, input: task.message, env: surroundings(task), ms: task.minutes * 60000, enough: out => lastJson(out) !== null, noted, heard })
  return { done: one.done.then(end => told(end, task)), stop: () => one.stop('stop') }
}
