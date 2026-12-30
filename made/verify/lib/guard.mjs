// A process of its own that ends what the command has started, and what that has started in turn.
// It outlives the command: when its standard input closes, however the command ended, it ends all of it.
// What is ours: a program the command named, its process group, the programs whose parent is ours, and the
// groups that one of ours leads. Parents and groups are read from "ps", every quarter of a second, so that a
// program is still known when its parent has gone. Nothing is ever chosen by its name.
import { execFile } from 'node:child_process';
import readline from 'node:readline';

const owners = new Map();   // the pid the command named -> { pids: Map(pid -> when it started), groups: Set }
const never = new Set([0, 1, process.pid, process.ppid]);

const table = () => new Promise(resolve => {
  execFile('ps', ['-A', '-o', 'pid=,ppid=,pgid=,stat=,lstart='], { maxBuffer: 1 << 24, env: { ...process.env, LC_ALL: 'C' } }, (e, out) => {
    if (e) return resolve(null);
    const rows = new Map();
    for (const line of out.split('\n')) {
      const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(.+?)\s*$/.exec(line);
      if (m && !m[4].startsWith('Z')) rows.set(+m[1], { ppid: +m[2], pgid: +m[3], start: m[5] });
    }
    resolve(rows);
  });
});

// takes in all that is new, and forgets what is gone (a number can be given to another program later)
function follow(o, rows) {
  for (const [pid, start] of o.pids) {
    const row = rows.get(pid);
    if (!row || row.start !== start) o.pids.delete(pid);
  }
  for (const g of o.groups) if (![...rows.values()].some(r => r.pgid === g)) o.groups.delete(g);
  for (let more = true; more;) {
    more = false;
    for (const [pid, r] of rows) {
      if (never.has(pid) || o.pids.has(pid) || !(o.groups.has(r.pgid) || o.pids.has(r.ppid))) continue;
      o.pids.set(pid, r.start);
      if (r.pgid === pid) o.groups.add(pid);
      more = true;
    }
  }
}

const signal = (pid, s) => { try { process.kill(pid, s); } catch {} };

// ends all that belongs to these; they are halted first, so that nothing new is started meanwhile
async function end(ids) {
  const mine = ids.map(id => owners.get(id)).filter(Boolean);
  const halted = new Set();
  for (let turn = 0; mine.length && turn < 5; turn++) {
    const rows = await table();
    if (!rows) break;
    let found = false;
    for (const o of mine) {
      follow(o, rows);
      for (const pid of o.pids.keys()) if (!halted.has(pid)) { halted.add(pid); signal(pid, 'SIGSTOP'); found = true; }
    }
    if (!found) break;
  }
  for (const pid of halted) signal(pid, 'SIGKILL');
  for (const id of ids) {
    for (const g of owners.get(id)?.groups ?? []) if (!never.has(g)) signal(-g, 'SIGKILL');
    owners.delete(id);
  }
}

let waiting = [], over = false, busy = false;
async function work() {
  if (busy) return;
  busy = true;
  while (waiting.length || over) {
    const jobs = waiting.splice(0), ends = [];
    for (const m of jobs) {
      if (m.own) owners.set(m.own, { pids: new Map(), groups: new Set([m.own]) });
      if (m.spawned) owners.get(m.by)?.groups.add(m.spawned);
      if (m.end) ends.push(m);
    }
    if (ends.length) {
      await end(ends.map(m => m.end));
      for (const m of ends) process.stdout.write(`${m.n}\n`);
    }
    if (over && !waiting.length) { await end([...owners.keys()]); process.exit(0); }
  }
  busy = false;
}

async function look() {
  if (!busy && owners.size) {
    busy = true;
    const rows = await table();
    if (rows) for (const o of owners.values()) follow(o, rows);
    busy = false;
    work();
  }
  setTimeout(look, 250);
}

process.stdout.on('error', () => {});   // the command has gone
const lines = readline.createInterface({ input: process.stdin });
lines.on('line', l => { try { waiting.push(JSON.parse(l)); } catch { return; } work(); });
lines.on('close', () => { over = true; work(); });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { over = true; work(); });
look();
