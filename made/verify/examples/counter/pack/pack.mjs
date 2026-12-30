import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (at, ...args) => spawnSync(process.execPath, [at.tool, ...args], { encoding: 'utf8', timeout: 5000, env: { ...process.env, DATA_DIR: at.dir, FAULT: at.fault ?? '' } });
const show = (at, name) => Number(run(at, 'show', name).stdout.trim() || NaN);

export function start(project, { fault } = {}) {
  const at = { fault, tool: path.join(root, project.tool), names: project.counts, dir: fs.mkdtempSync(path.join(os.tmpdir(), 'count-')) };
  for (const name of project.counts) execFileSync(process.execPath, [at.tool, 'add', name, '5'], { env: { ...process.env, DATA_DIR: at.dir } });
  return at;
}
export const stop = at => fs.rmSync(at.dir, { recursive: true, force: true });
export const kinds = { count: { find: at => at.names.map(name => ({ name })) } };
export const situations = { 'the file is damaged': { of: null, make: at => fs.writeFileSync(path.join(at.dir, 'counts.json'), '{"app') } };
export const actions = {
  'is added to "{N}"': { of: 'count', do: (at, c, n) => { at.last = run(at, 'add', c.name, n); } },
  'is reset': { of: 'count', do: (at, c) => { at.last = run(at, 'reset', c.name); } },
};
export const promises = {
  'shows a number': { of: 'count', looks: true, kept: (at, c) => Number.isFinite(show(at, c.name)) || 'no number' },
  'grows by "{N}"': { of: 'count', looks: true, before: (at, c) => show(at, c.name), kept: (at, c, was, n) => show(at, c.name) === was + Number(n) || `it was ${was} and is ${show(at, c.name)}` },
  'shows "{N}"': { of: 'count', looks: true, kept: (at, c, _, n) => show(at, c.name) === Number(n) || `it shows ${show(at, c.name)}` },
  'is refused with a reason': { of: 'count', looks: true, kept: at => (at.last.status !== 0 && at.last.stderr.trim() !== '') || `it ended with ${at.last.status} and said "${at.last.stderr.trim()}"` },
  'the saved file can still be read': { of: null, looks: true, kept: at => { JSON.parse(fs.readFileSync(path.join(at.dir, 'counts.json'), 'utf8')); return true; } },
};
export const faults = { 'adds one too few': 'adding adds one less than asked' };
