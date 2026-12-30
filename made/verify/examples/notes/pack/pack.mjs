import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const plain = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const get = async (at, url) => (await fetch(at.base + url, { signal: AbortSignal.timeout(2000) })).text();
const items = html => [...html.matchAll(/<li>(.*?)<\/li>/g)].map(m => m[1]);
const post = (at, url, text) => fetch(at.base + url, { method: 'POST', body: new URLSearchParams({ text }), signal: AbortSignal.timeout(2000) });

export async function start(project, { fault } = {}) {
  const child = spawn(process.execPath, [path.join(root, project.server)], { env: { ...process.env, PORT: '0', FAULT: fault ?? '' }, stdio: ['ignore', 'pipe', 'inherit'] });
  const port = await new Promise((yes, no) => { child.stdout.once('data', d => yes(String(d).trim())); child.once('exit', () => no(new Error('the server ended at once'))); });
  return { child, base: `http://127.0.0.1:${port}`, here: '/' };
}
export const stop = at => { at.child.kill(); };
export const places = () => ['/', '/done'];
export const go = (at, place) => { at.here = place; };
export const kinds = {
  note: { find: async at => items(await get(at, at.here)).map(n => ({ name: plain(n) })) },
  form: { find: async at => (await get(at, at.here)).includes('<form') ? [{ name: 'new note' }] : [] },
};
export const actions = {
  'is put away': { of: 'note', do: (at, note) => post(at, '/away', note.name) },
  'is sent with "{TEXT}"': { of: 'form', do: (at, form, text) => post(at, '/new', text) },
};
export const promises = {
  'can be seen': { of: 'note', looks: true, kept: async (at, note) => items(await get(at, at.here)).some(n => plain(n) === note.name) || 'it is not on the page' },
  'is listed under "{PLACE}"': { of: 'note', looks: true, kept: async (at, note, _, place) => { const list = items(await get(at, place)); return list.includes(note.name) || `${place} lists ${list.join(', ')}`; } },
  'shows "{TEXT}"': { of: 'form', looks: true, kept: async (at, form, _, text) => (await get(at, at.here)).includes(`<li>${text}</li>`) || `the page lists ${items(await get(at, at.here)).join(', ')}` },
  'the server still answers': { of: null, looks: true, kept: async at => (await fetch(at.base)).ok || 'it answered with an error' },
};
export const faults = { 'no escaping': 'what is typed is put into the page as it is', 'loses what is put away': 'a note that is put away is in neither list' };
