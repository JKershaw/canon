// Claude Code on this computer, as the pack Claude Code says.
import { run } from '../proc.js'
import { told, surroundings, lastJson } from './command.js'

export const HOW = 'Claude Code does the work, and it has a sign-in of its own. Canon has none. To get it, look at https://claude.com/claude-code, install it, and start `claude` once in a terminal to sign in. Any other command that reads a message from its input will do as well: choose it in the settings.'

export function start(task, { noted = () => {}, heard = () => {} } = {}) {
  // One that may have to go on in the same folder keeps what was said, so that it can be the same one again.
  const session = task.session ? [task.again ? '--resume' : '--session-id', task.session] : ['--no-session-persistence']
  const args = ['-p', '--output-format', 'json', '--permission-mode', 'auto', '--tools', 'Bash,Read,Write,Edit,Glob,Grep', '--max-budget-usd', String(task.dollars), '--setting-sources', '', '--strict-mcp-config', '--disable-slash-commands', ...session, ...(task.model ? ['--model', task.model] : []), ...(task.effort ? ['--effort', String(task.effort)] : [])]
  // Whoever is started from inside another one isn't part of it.
  const one = run(['claude', ...args], { cwd: task.folder, input: task.message, env: { ...surroundings(task), CLAUDECODE: undefined, CLAUDE_CODE_ENTRYPOINT: undefined }, ms: task.minutes * 60000, enough: out => lastJson(out) !== null, noted, heard })
  return {
    stop: () => one.stop('stop'),
    done: one.done.then(end => {
      const is = told(end, task)
      if (end.failed?.code === 'ENOENT') return { ...is, ok: false, over: null, passes: false, why: 'Claude Code isn\'t on this computer, or can\'t be found.', next: HOW }
      if (/not logged in|\/login|invalid api key|authentication/i.test(is.answer) && !is.ok) return { ...is, passes: false, why: 'Claude Code isn\'t signed in.', next: 'Open a terminal, type `claude`, and follow what it says there. After that, try again here.' }
      return is
    }),
  }
}
