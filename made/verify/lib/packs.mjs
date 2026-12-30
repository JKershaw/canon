// Loads the packs of a project and puts their words together.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Cannot, read } from './files.mjs';

export function projectOf(folder) {
  const file = path.join(folder, 'verify.json');
  const config = read(file, c => c && Array.isArray(c.pages) && Array.isArray(c.packs));
  if (!config) throw new Cannot(`There is no ${file}.`);
  return config;
}

export async function loadPacks(folder, config) {
  const packs = [];
  for (const name of config.packs) {
    const dir = path.resolve(folder, name);
    const md = path.join(dir, 'pack.md'), js = path.join(dir, 'pack.mjs');
    for (const f of [md, js]) if (!fs.existsSync(f)) throw new Cannot(`The pack ${name} has no ${path.basename(f)}.`);
    let mod;
    try { mod = await import(pathToFileURL(js)); }
    catch (e) { throw new Cannot(`The pack ${name} doesn't load: ${e.message}`); }
    packs.push({ name, md, mod });
  }
  const starters = packs.filter(p => p.mod.start || p.mod.stop);
  if (starters.length !== 1 || !starters[0].mod.start || !starters[0].mod.stop)
    throw new Cannot(`Exactly one pack has to have start and stop. Here ${starters.length} have one of them.`);
  const placed = packs.filter(p => p.mod.places);
  if (placed.length > 1) throw new Cannot('More than one pack has places.');
  const all = { kinds: {}, situations: new Map(), actions: new Map(), promises: new Map(), steps: new Map(), sights: new Map(), faults: {} };
  for (const { name, mod } of packs) {
    for (const [kind, k] of Object.entries(mod.kinds ?? {})) {
      if (all.kinds[kind]) throw new Cannot(`Two packs bring the kind "${kind}".`);
      all.kinds[kind] = k;
    }
    for (const what of ['situations', 'actions', 'promises']) for (const [words, x] of Object.entries(mod[what] ?? {})) {
      const key = `${x.of ?? ''}|${words}`;
      if (all[what].has(key)) throw new Cannot(`Two packs bring "${words}" (the second is ${name}).`);
      all[what].set(key, { ...x, words, of: x.of ?? null, self: x });
    }
    // a step or a sight is found by its words alone, whatever it belongs to
    for (const what of ['steps', 'sights']) for (const [words, x] of Object.entries(mod[what] ?? {})) {
      if (all[what].has(words)) throw new Cannot(`Two packs bring "${words}" (the second is ${name}).`);
      all[what].set(words, { words, of: x.of ?? null, action: x.action ?? null, self: x });
    }
    for (const [fault, what] of Object.entries(mod.faults ?? {})) {
      if (all.faults[fault]) throw new Cannot(`Two packs bring the fault "${fault}".`);
      all.faults[fault] = what;
    }
  }
  const sorted = m => [...m.values()].sort((a, b) => `${a.words}|${a.of}` < `${b.words}|${b.of}` ? -1 : 1)
    .map(({ words, of, looks, before }) => ({ words, of, looks: looks === true, before: !!before }));
  const plain = m => [...m.values()].sort((a, b) => a.words < b.words ? -1 : 1).map(({ words, of, action }) => ({ words, of, action }));
  const voc = { kinds: Object.keys(all.kinds).sort(), situations: sorted(all.situations), actions: sorted(all.actions), promises: sorted(all.promises),
    steps: plain(all.steps), sights: plain(all.sights) };
  return { packs, voc, all, start: starters[0].mod, places: placed[0]?.mod };
}
