#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { Cannot } from './lib/files.mjs';
import { command } from './lib/steps.mjs';
import { endAll, finishAll } from './lib/run.mjs';

const HELP = `node verify.mjs STEP FOLDER [--out DIR] [--suite quick|whole|each] [--fault NAME] [--only TEXT] [--lanes N] [--ai COMMAND] [--on] [--everywhere] [--new]
STEP is sentences, list, suites, run, faults, compare, words, there or all. FOLDER holds verify.json.`;

function options(argv) {
  const o = { rest: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--out', '--suite', '--fault', '--only', '--lanes', '--ai'].includes(a)) {
      if (argv[i + 1] === undefined) throw new Cannot(`${a} needs something after it.`);
      o[a.slice(2)] = argv[++i];
    } else if (a === '--on' || a === '--everywhere' || a === '--new') o[a.slice(2)] = true;
    else if (a.startsWith('--')) throw new Cannot(`There is no ${a}.\n${HELP}`);
    else o.rest.push(a);
  }
  const [step, folder, ...more] = o.rest;
  if (!['sentences', 'list', 'suites', 'run', 'faults', 'compare', 'all', 'words', 'there'].includes(step) || !folder || more.length) throw new Cannot(HELP);
  if (o.suite && !['quick', 'whole', 'each'].includes(o.suite)) throw new Cannot(`--suite is quick, whole or each, not ${o.suite}.`);
  if (o.new && step !== 'faults') throw new Cannot('--new goes with "faults" only.');
  if (o.lanes !== undefined && !/^[1-9]\d*$/.test(o.lanes)) throw new Cannot('--lanes needs a number of at least 1.');
  if (!fs.existsSync(folder)) throw new Cannot(`There is no folder ${folder}.`);
  const full = path.resolve(folder);
  return { ...o, step, folder: full, out: o.out ? path.resolve(o.out) : path.join(full, '.verify'), lanes: Number(o.lanes ?? 3) };
}

try {
  process.exitCode = await command(options(process.argv.slice(2)));
} catch (e) {
  console.error(e instanceof Cannot ? e.message : `It couldn't do what was asked: ${e.stack ?? e}`);
  process.exitCode = 3;
}
await finishAll();
await endAll();
