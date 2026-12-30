// Starts workers, watches them, and ends them with all that they started.
import { fork, spawn } from 'node:child_process';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const WORKER = fileURLToPath(new URL('./worker.mjs', import.meta.url));
const GUARD = fileURLToPath(new URL('./guard.mjs', import.meta.url));
const SILENCE_MS = 25000;   // longer than a call may take, unless the worker says that this one has longer

// The guard ends programs with all that they started, also when this command is killed.
const running = new Set();   // what the command itself has started
const waiting = new Map();
let guard = null, count = 0;
function guardOf() {
  if (guard) return guard;
  const child = spawn(process.execPath, [GUARD], { detached: true, stdio: ['pipe', 'pipe', 'inherit'] });
  const g = guard = { child, gone: new Promise(r => { child.on('exit', r); child.on('error', r); }) };
  readline.createInterface({ input: child.stdout }).on('line', n => { waiting.get(Number(n))?.(); });
  child.stdin.on('error', () => {});
  g.gone.then(() => { if (guard === g) guard = null; for (const done of [...waiting.values()]) done(); });
  return g;
}
const tellGuard = m => guardOf().child.stdin.write(JSON.stringify(m) + '\n');

export function own(pid) { running.add(pid); tellGuard({ own: pid }); }

// ends a program with all that it started
export function endOwn(pid) {
  if (!running.delete(pid)) return Promise.resolve();
  return new Promise(resolve => {
    const n = ++count;
    const done = () => {
      if (!waiting.delete(n)) return;
      try { process.kill(-pid, 'SIGKILL'); } catch {}   // in case the guard couldn't
      resolve();
    };
    waiting.set(n, done);
    tellGuard({ end: pid, n });
  });
}

// lets the guard end all that is left, and waits for it
export async function endAll() {
  const g = guard;
  if (!g) return;
  g.child.stdin.end();
  await g.gone;
  running.clear();
}

// On a signal, what there is to keep is kept first.
export let stopping = false;
const atStop = new Set();
export const onStop = fn => { atStop.add(fn); return () => atStop.delete(fn); };
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, async () => {
  if (stopping) process.exit(3);
  stopping = true;
  for (const fn of atStop) { try { fn(); } catch (e) { console.error(`It couldn't keep what it had: ${e.message}`); } }
  await endAll();
  process.exit(3);
});

// A worker whose pack has "prepare" is kept and used for the next start, unless something in it
// hung, crashed or failed. Without "prepare" every start has a process of its own.
const idle = [];
const FINISH_MS = 25000;
const seen = { prepare: [], start: [], stop: [] };   // how long these took, without faults

// The mean of what was measured in this command.
export const timesSeen = () => Object.fromEntries(Object.entries(seen)
  .filter(([, v]) => v.length).map(([k, v]) => [k, Math.round(v.reduce((a, b) => a + b, 0) / v.length)]));

function spawnWorker() {
  const child = fork(WORKER, [], { detached: true, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  own(child.pid);
  const w = { child, errors: '', on: null };
  child.stderr.on('data', d => { w.errors = (w.errors + d).slice(-2000); });
  child.on('message', m => w.on?.message(m));
  child.on('error', e => w.on?.gone(`it couldn't be started: ${e.message}`));
  // messages that are still on their way arrive before the channel closes
  child.on('exit', (code, signal) => setTimeout(() => {
    if (w.on) w.on.gone(`it crashed (${signal ?? `code ${code}`}) ${w.errors.trim().split('\n').find(l => /Error/.test(l)) ?? ''}`.trim());
    else end(w);
  }, 100));
  return w;
}

// ends a worker with all that it started
function end(w) {
  w.child.stderr.destroy();
  if (idle.includes(w)) idle.splice(idle.indexOf(w), 1);
  return endOwn(w.child.pid);
}

// lets it end what "prepare" made, and then ends it
function retire(w) {
  if (idle.includes(w)) idle.splice(idle.indexOf(w), 1);
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); end(w).then(resolve); };
    const timer = setTimeout(done, FINISH_MS);
    w.on = { message: m => { if (m.spawned) tellGuard({ spawned: m.spawned, by: w.child.pid }); if (m.done) done(); }, gone: done };
    w.child.send({ finish: true }, e => { if (e) done(); });
  });
}

export const finishAll = () => Promise.all([...idle].map(retire));

function send(w, job, hooks) {
  return new Promise(resolve => {
    const result = { answers: [], world: null, failed: null, ended: null, started: false };
    let timer, over = false, allowed = SILENCE_MS;
    w.errors = '';
    const finish = async (ended, then) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      w.on = null;
      result.ended = ended;
      if (then === 'keep') idle.push(w);
      else if (then === 'retire') await retire(w);
      else await end(w);
      resolve(result);
    };
    const watch = () => { clearTimeout(timer); timer = setTimeout(() => finish(`it hung: nothing happened for ${allowed / 1000} s`), allowed); };
    w.on = {
      gone: finish,
      message: m => {
        if (m.step) allowed = Math.max(SILENCE_MS, (m.ms ?? 0) + 5000);
        watch();
        if (m.spawned) tellGuard({ spawned: m.spawned, by: w.child.pid });
        if (m.answer && !stopping) { result.answers.push(m.answer); hooks.answer?.(m.answer); }
        if (m.places) hooks.places?.(m.places);
        if (m.world) result.world = m.world;
        if (m.failed) result.failed = m.failed;
        if (m.started) result.started = true;
        if (m.time && !job.fault) for (const [k, v] of Object.entries(m.time)) seen[k].push(v);
        if (m.done) finish(null, m.done);
      },
    };
    watch();
    w.child.send(job, e => { if (e) finish(`it couldn't be given its work: ${e.message}`); });
  });
}

// Does one job in a worker. Gives { answers, world, failed, ended }.
export async function work(job, hooks = {}) {
  if (stopping) return new Promise(() => {});   // nothing new is started, and nothing more is answered
  const kept = idle.pop();
  if (kept) {
    const result = await send(kept, job, hooks);
    if (result.started) return result;
    // what was left ready was no good, so everything is started afresh
  }
  return send(spawnWorker(), job, hooks);
}

async function pool(items, lanes, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(lanes, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]);
  }));
}

// Tries groups of tests. Gives a Map from id to { answer, saw, ms, second }.
// A test for which "skip" says yes when its turn comes is left out, and isn't in the Map.
// "sure" is told of each test as soon as its answer won't change any more, "no" of each that said no both times.
export async function tryGroups(folder, groups, { lanes, fault, skip = () => false, no = () => {}, sure = () => {}, doubt = () => {}, retried = () => {} }) {
  const out = new Map();
  const alone = [];   // tests of a group that broke off are tried again, each by itself
  const set = (test, a) => { out.set(test.id, a); if (a.answer === 'no') doubt(test); else sure(test, a); };

  // Every "no" is tried once more by itself, from a fresh start.
  const again = async test => {
    const first = out.get(test.id);
    if (first?.answer !== 'no' || first.second !== null) return;
    const t0 = Date.now(), r = await work({ folder, fault, tests: [test] });
    retried(Date.now() - t0);
    const second = r.answers[0] ?? { answer: "can't tell", saw: r.failed ?? r.ended };
    first.second = second.answer;
    if (second.answer !== 'no') {
      first.answer = "can't tell";
      first.saw = `the first try said no (${first.saw}), the second ${second.answer}${second.saw ? ` (${second.saw})` : ''}`;
    } else no(test);
    sure(test, first);
  };
  const one = async group => {
    const tests = group.filter(t => !skip(t));
    if (!tests.length) return;
    const byId = new Map(tests.map(t => [t.id, t]));
    const took = a => { if (!out.has(a.test)) set(byId.get(a.test), { answer: a.answer, saw: a.saw, ms: a.ms, second: null, before: a.before, proves: a.proves }); };
    const r = await work({ folder, fault, tests }, { answer: took });
    r.answers.forEach(took);
    const open = tests.filter(t => !out.has(t.id));
    if (open.length && tests.length > 1) alone.push(...open.map(t => [t]));
    else if (open.length) set(open[0], { answer: "can't tell", saw: r.failed ?? r.ended ?? 'no answer came', ms: 0, second: null });
    for (const t of tests) await again(t);
  };
  await pool(groups, lanes, one);
  await pool(alone.splice(0), lanes, one);
  return out;
}
