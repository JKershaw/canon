// count.mjs add NAME N | reset NAME | show NAME. Saves into the folder DATA_DIR.
import fs from 'node:fs';
import path from 'node:path';
const [what, name, n] = process.argv.slice(2);
const file = path.join(process.env.DATA_DIR ?? '.', 'counts.json');
let counts = {};
try { counts = JSON.parse(fs.readFileSync(file, 'utf8')); }
catch (e) { if (e.code !== 'ENOENT') { console.error('The saved file is damaged.'); process.exit(1); } }
if (what === 'show') console.log(counts[name] ?? 0);
else {
  counts[name] = what === 'add' ? (counts[name] ?? 0) + Number(n) : 0;
  if (process.env.FAULT === 'adds one too few' && what === 'add') counts[name]--;
  fs.writeFileSync(file, JSON.stringify(counts));
}
