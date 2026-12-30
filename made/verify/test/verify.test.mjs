// node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const made = fileURLToPath(new URL('..', import.meta.url));
const env = { ...process.env };
for (const n of ['HARBOUR_LOCAL_BASE', 'HARBOUR_LOCAL_SOCKET', 'CANON_HARBOUR_SPOOL']) delete env[n];

const scratch = () => fs.mkdtempSync(path.join(os.tmpdir(), 'verify-test-'));
const verify = (...args) => spawnSync(process.execPath, [path.join(made, 'verify.mjs'), ...args], { encoding: 'utf8', env, timeout: 300000 });
const json = (dir, name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
const copy = name => { const d = scratch(); fs.cpSync(path.join(made, 'examples', name), d, { recursive: true, filter: f => !f.endsWith('.verify') }); return d; };
const every = dir => fs.readdirSync(dir, { recursive: true }).filter(f => !f.startsWith('.verify')).sort().map(f => [f, fs.statSync(path.join(dir, f)).isFile() ? fs.readFileSync(path.join(dir, f), 'utf8') : '']);
const project = (files) => { const d = scratch(); for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), text); } return d; };
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };

test('the example: tests, texts, answers, files, and nothing else changed', () => {
  const d = copy('library'), before = every(d), r = verify('all', d), out = path.join(d, '.verify');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.deepEqual(every(d), before);
  const texts = fs.readFileSync(path.join(out, 'list.txt'), 'utf8');
  assert.match(texts, /^At here, the item "Atlas", when it is borrowed, is no longer on the shelf\.$/m);
  assert.doesNotMatch(texts, /Big dictionary", when it is borrowed, is no longer/);
  assert.equal(json(out, 'answers.json').filter(a => a.answer === 'no')[0].second, 'no');
  assert.deepEqual(Object.keys(json(out, 'answers.json')[0]), ['test', 'text', 'answer', 'did', 'expected', 'saw', 'ms', 'second']);
  assert.deepEqual(Object.keys(json(out, 'list.json')[0]), ['id', 'text', 'sentences', 'place', 'kind', 'thing', 'situation', 'action', 'promise']);
  assert.equal(verify('list', d).status, 0);
  assert.equal(fs.readFileSync(path.join(out, 'list.txt'), 'utf8'), texts);
  assert.deepEqual(json(out, 'changes.json'), { new: [], gone: [], unreached: [] });
  assert.equal(verify('run', d, '--suite', 'quick').status, 1);
  assert.equal(verify('run', d, '--suite', 'each', '--only', 'Atlas').status, 0);
  assert.equal(verify('run', d, '--fault', 'the item stays', '--only', 'no longer').status, 1);
  assert.equal(verify('run', d, '--only', 'zebra').status, 3);
  assert.equal(verify('faults', d).status, 1);
  assert.ok(json(out, 'faults.json').every(f => f.noticed.length));
  assert.equal(json(out, 'lines.json').find(l => l.words.startsWith('Every item, when')).answer, 'yes');
  assert.equal(json(out, 'runs.json').length, 5);
});

test('corrections stay while the line stays; damaged files are left alone', () => {
  const d = copy('library'), out = path.join(d, 'elsewhere');
  verify('sentences', d, '--out', out);
  assert.ok(!fs.existsSync(path.join(d, '.verify')));
  const s = json(out, 'sentences.json');
  s.find(x => x.text.startsWith('Not so')).text = 'Not so: The item "Atlas", when it is borrowed, is no longer on the shelf.';
  fs.writeFileSync(path.join(out, 'sentences.json'), JSON.stringify(s));
  verify('sentences', d, '--out', out); verify('sentences', d, '--out', out);
  assert.ok(json(out, 'sentences.json').some(x => x.text.includes('"Atlas"')));
  const page = path.join(d, 'library.md');
  fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('is no longer on the shelf.', 'is written down.'));
  verify('sentences', d, '--out', out);
  assert.ok(!json(out, 'sentences.json').some(x => x.text.includes('"Atlas"')));
  fs.writeFileSync(path.join(out, 'sentences.json'), '[{');
  const r = verify('sentences', d, '--out', out);
  assert.equal(r.status, 3); assert.match(r.stderr, /damaged/);
  assert.equal(fs.readFileSync(path.join(out, 'sentences.json'), 'utf8'), '[{');
});

test('an AI turns a line once; what the packs do not know is refused', () => {
  const d = copy('library'), out = path.join(d, '.verify');
  const ai = project({ 'ai.mjs': `import fs from 'node:fs';
let m = ''; process.stdin.on('data', x => m += x).on('end', () => {
  const line = m.split('The line:\\n')[1].split('\\n')[0];
  fs.appendFileSync(process.argv[2], line + '\\n');
  console.log(line.includes('never lent') ? 'Not so: The item "Big dictionary", when it is borrowed, is no longer on the shelf.' : 'Every item sings.');
});` });
  const command = `"${process.execPath}" "${ai}/ai.mjs" "${ai}/asked"`;
  assert.equal(verify('sentences', d, '--ai', command).status, 0);
  verify('sentences', d, '--ai', command);
  assert.equal(fs.readFileSync(`${ai}/asked`, 'utf8').trim().split('\n').length, 3);   // the one with the refused answer, twice
  assert.equal(json(out, 'sentences.json').filter(s => s.by === 'ai').length, 1);
  assert.deepEqual(json(out, 'untold.json').map(u => u.words), ['A small library that lends its things.']);
  assert.equal(verify('sentences', copy('library'), '--ai', 'exit 7').status, 3);
});

test('opposites are shown and neither is used', () => {
  const d = copy('library');
  fs.appendFileSync(path.join(d, 'library.md'), '\n- Every item is written down.\n- Not so: Every item is written down.\n');
  const r = verify('all', d, '--only', 'place of its own');
  assert.match(r.stdout, /say the opposite/);
  assert.doesNotMatch(fs.readFileSync(path.join(d, '.verify/list.txt'), 'utf8'), /Atlas" is written/);
  assert.equal(r.status, 2);
});

test('hanging, crashing, changing answers, and nothing left running', () => {
  const d = project({
    'verify.json': '{ "pages": ["p.md"], "packs": ["pack"], "project": {} }',
    'p.md': ['Every box is fine.', 'Every box never ends.', 'Every box never answers.', 'Every box falls over.', 'Every box changes its mind.',
      'Every box cannot be asked.', 'While the lid of one is open, every box, when it is shaken, is fine.', 'At "nowhere", every box is fine.',
      'The box "gone" is fine.'].map(l => `- ${l}`).join('\n'),
    'pack/pack.md': '# Boxes\n',
    'pack/pack.mjs': `import fs from 'node:fs';
import { spawn } from 'node:child_process';
const mark = new URL('../.verify/', import.meta.url);
export function start() {
  const child = spawn('sleep', ['300'], { stdio: 'inherit' });
  fs.appendFileSync(new URL('pids', mark), child.pid + '\\n');
  return {};
}
export const stop = () => {};
export const kinds = { box: { find: () => [{ name: 'a' }, { name: 'a' }] } };
export const situations = { 'the lid of one is open': { of: 'box', make: () => {} } };
export const actions = { 'is shaken': { of: 'box', do: () => {} } };
const p = kept => ({ of: 'box', looks: true, kept });
export const promises = {
  'is fine': p(() => true),
  'never ends': p(() => { for (;;) {} }),
  'never answers': p(() => new Promise(() => {})),
  'falls over': p(() => process.exit(9)),
  'changes its mind': p((at, box) => { const f = new URL('seen-' + box.name, mark); if (fs.existsSync(f)) return true; fs.writeFileSync(f, ''); setTimeout(() => {}, 0); return fs.existsSync(f) && 'not yet' ; }),
  'cannot be asked': p(() => { throw new Error('no way to look'); }),
};
` });
  fs.mkdirSync(path.join(d, '.verify'));
  // "changes its mind" says no for the whole of the first start, and yes from the next on; it doesn't only look, so it starts by itself
  const js = path.join(d, 'pack/pack.mjs');
  fs.writeFileSync(js, fs.readFileSync(js, 'utf8').replace(/  'changes its mind': [^\n]*\n/, `  'changes its mind': { of: 'box', kept: at => { const f = new URL('seen', mark); at.old ??= fs.existsSync(f); fs.writeFileSync(f, ''); return at.old || 'not yet'; } },\n`));
  const r = verify('all', d);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  const answers = json(path.join(d, '.verify'), 'answers.json');
  const of = words => answers.filter(a => a.text.includes(words)).map(a => a.answer);
  assert.deepEqual(of('" is fine'), ['yes', 'yes']);
  for (const w of ['never ends', 'never answers', 'falls over', 'cannot be asked']) assert.deepEqual(of(w), ["can't tell", "can't tell"], w);
  assert.deepEqual(of('shaken'), ['yes', 'yes', 'yes', 'yes']);
  const changed = verify('run', d, '--only', 'box "a" changes', '--lanes', '1');
  assert.equal(json(path.join(d, '.verify'), 'answers.json')[0].answer, 'yes', changed.stdout);
  fs.rmSync(path.join(d, '.verify/seen'));
  verify('run', d, '--only', 'box "a" changes');
  assert.match(json(path.join(d, '.verify'), 'answers.json')[0].saw, /first try said no.*second yes/);
  assert.ok(answers.some(a => a.text.includes('"a (2)"')));
  assert.deepEqual(json(path.join(d, '.verify'), 'changes.json').unreached, ['the place "nowhere"', 'the box "gone"']);
  const pids = fs.readFileSync(path.join(d, '.verify/pids'), 'utf8').trim().split('\n').map(Number);
  assert.ok(pids.length > 3);
  assert.deepEqual(pids.filter(alive), []);
});

for (const name of ['counter', 'notes']) test(`the ${name}: faults are noticed and the suites agree with the list`, () => {
  const d = copy(name);
  assert.equal(verify('faults', d).status, 0);
  assert.ok(json(path.join(d, '.verify'), 'faults.json').every(f => f.noticed.length));
  assert.equal(verify('compare', d).status, 0);
});

test('a line is one line, however many rows it takes', async () => {
  const { linesOf } = await import('../lib/form.mjs');
  const md = 'A paragraph whose\n#2 row and\n2026. row go on.\n\n- an item\n\n  with a second part,\n\n    and a third.\n- next\n2. numbered\n\n## Heading\n\n    code\n';
  assert.deepEqual(linesOf(md).map(l => [l.line, l.words]), [
    [1, 'A paragraph whose #2 row and 2026. row go on.'],
    [5, 'an item with a second part, and a third.'],
    [10, 'next'], [11, 'numbered'], [15, 'code'],   // code with nothing before it under its heading
  ]);
});

test('an AI that answers something else is told what, and asked once more', () => {
  const d = copy('library');
  const ai = project({ 'ai.mjs': `let m = ''; process.stdin.on('data', x => m += x).on('end', () => {
  console.log(m.includes('- Every item sings.') ? 'Every item is written down.' : 'Every item sings.');
});` });
  const r = verify('sentences', d, '--ai', `"${process.execPath}" "${ai}/ai.mjs"`);
  assert.match(r.stdout, /asked once more\): Every item sings\./);
  assert.ok(json(path.join(d, '.verify'), 'sentences.json').some(s => s.by === 'ai' && s.text === 'Every item is written down.'));
});

// lamps in a hall and a yard; only the hall has a switch
const lamps = () => project({
  'verify.json': '{ "pages": ["p.md"], "packs": ["pack"], "project": {} }',
  'p.md': ['Every lamp is on the wall.', 'Every lamp has a shade.', 'While it is dark, every lamp, when it is touched, is on the wall.',
    'Whatever is done, nothing burns.'].map(l => `- ${l}`).join('\n'),
  'pack/pack.md': '# Lamps\n',
  'pack/pack.mjs': `export const start = (p, { fault } = {}) => ({ fault, place: 'hall' });
export const stop = () => {};
export const places = () => ['hall', 'yard'];
export const go = (at, place) => { at.place = place; };
export const kinds = { lamp: { find: at => (at.fault === 'one falls' ? ['a'] : at.fault === 'renamed' ? ['a', 'c'] : ['a', 'b']).map(name => ({ name })) } };
export const situations = { 'it is dark': { of: null, fits: at => at.place === 'hall', make: () => {} } };
export const actions = { 'is touched': { of: 'lamp', do: () => {} }, 'is painted "{COLOUR}"': { of: 'lamp', do: () => {} } };
export const promises = {
  'is on the wall': { of: 'lamp', looks: true, kept: (at, lamp) => lamp.name !== 'c' || 'it lies on the floor' },
  'has a shade': { of: 'lamp', looks: true, kept: at => at.fault !== 'no shades' || 'bare' },
  'nothing burns': { of: null, looks: true, kept: () => true },
};
export const faults = { 'one falls': 'a lamp is gone', renamed: 'a lamp is another', 'no shades': 'the shades are off', nothing: 'changes nothing' };
`,
});

test('a situation that does not fit, and an action without a value, are left out', () => {
  const d = lamps(), r = verify('all', d), out = path.join(d, '.verify');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const list = fs.readFileSync(path.join(out, 'list.txt'), 'utf8');
  assert.match(list, /At hall, .*while it is dark/);
  assert.doesNotMatch(list, /At yard, .*while it is dark|painted/);
  assert.deepEqual(json(out, 'changes.json').unreached, []);
});

test('with a fault the list is made afresh: gone, new, and left out once noticed', () => {
  const d = lamps(), out = path.join(d, '.verify'), r = verify('faults', d);
  assert.equal(r.status, 2, r.stdout + r.stderr);   // "nothing" isn't noticed
  const faults = Object.fromEntries(json(out, 'faults.json').map(f => [f.fault, f]));
  assert.deepEqual(faults['one falls'], { fault: 'one falls', noticed: [], gone: ['hall: lamp "b"', 'yard: lamp "b"'] });
  assert.ok(faults.renamed.noticed.some(t => t.includes('lamp "c"')), 'a test that is only there with the fault');
  assert.equal(faults.renamed.gone.length, 2);
  // the two in the hall share a start; the two in the yard are left out after them
  assert.equal(faults['no shades'].noticed.length, 2);
  assert.deepEqual([faults.nothing.noticed, faults.nothing.gone], [[], []]);
  const proven = Object.fromEntries(json(out, 'sentences.json').map(s => [s.text, s.proven]));
  assert.deepEqual(proven['Every lamp has a shade.'], ['no shades']);
  assert.deepEqual(proven['Whatever is done, nothing burns.'], []);
  assert.match(r.stdout, /Fault "one falls".*noticed by 2 thing\(s\) gone/);
  const one = verify('run', d, '--fault', 'one falls');
  assert.equal(one.status, 2, one.stdout + one.stderr);
  assert.match(one.stdout, /Gone with the fault: hall: lamp "b"/);
  assert.ok(json(path.join(out, 'faulty'), 'answers.json').every(a => a.answer === 'yes' && !a.text.includes('"b"')));
  assert.equal(verify('run', d, '--fault', 'renamed', '--suite', 'quick').status, 1);
});

// A pack of boxes whose log says what was called, in which process and when.
const boxes = (lines, extra, { starts = 0, prepare = true } = {}) => project({
  'verify.json': '{ "pages": ["p.md"], "packs": ["pack"], "project": {} }',
  'p.md': lines.map(l => `- ${l}`).join('\n'),
  'pack/pack.md': '# Boxes\n',
  'pack/pack.mjs': `import fs from 'node:fs';
const log = (...a) => fs.appendFileSync(new URL('../log', import.meta.url), [...a, process.pid, Date.now()].join(' ') + '\\n');
const sleep = ms => new Promise(r => setTimeout(r, ms));
${prepare ? "export const prepare = () => { log('prepare', '-'); return 'browser'; };\nexport const finish = ready => log('finish', ready);" : ''}
export async function start(project, { fault, ready }) { log('start', ready ?? '-'); await sleep(${starts}); return { done: [] }; }
export const stop = () => log('stop', '-');
${extra}`,
});
const logged = (d, what) => fs.readFileSync(path.join(d, 'log'), 'utf8').trim().split('\n').map(r => r.split(' ')).filter(r => r[0] === what).map(r => ({ ready: r[1], pid: Number(r.at(-2)), at: Number(r.at(-1)) }));
const plainBox = `export const kinds = { box: { find: () => [{ name: 'a' }, { name: 'b' }] } };
export const actions = { 'is shaken': { of: 'box', do: (at, box) => at.done.push('shaken') }, 'is opened': { of: 'box', do: () => {} }, 'is painted "{C}"': { of: 'box', do: () => {} } };
const p = (kept, more) => ({ of: 'box', looks: true, kept, ...more });
`;

test('what is ready is used again, ended at the end, and made afresh after a failure', () => {
  const lines = ['Every box is fine.', 'Every box, when it is shaken, is fine.', 'Every box, when it is opened, is fine.'];
  const d = boxes(lines, plainBox + `export const promises = { 'is fine': p(() => true), 'breaks': p(() => { throw new Error('broken'); }), 'dies': p(() => process.exit(9)) };`);
  assert.equal(verify('all', d, '--lanes', '1').status, 0);
  assert.equal(logged(d, 'prepare').length, 1);
  assert.equal(logged(d, 'finish').length, 1);
  assert.ok(logged(d, 'start').length > 3 && logged(d, 'start').every(s => s.ready === 'browser' && s.pid === logged(d, 'prepare')[0].pid));
  for (const [line, finished] of [['Every box breaks.', 2], ['Every box dies.', 1]]) {
    fs.rmSync(path.join(d, 'log'));
    fs.writeFileSync(path.join(d, 'p.md'), [...lines, line].map(l => `- ${l}`).join('\n'));
    assert.equal(verify('all', d, '--lanes', '1').status, 2);
    assert.ok(logged(d, 'prepare').length > 1, line);
    assert.ok(logged(d, 'finish').length >= finished, line);
    assert.deepEqual(logged(d, 'prepare').map(x => x.pid).filter(alive), []);
  }
});

test('places are looked at at the same time, each from a start of its own', () => {
  const d = boxes(['Every box is fine.'], plainBox + `export const places = () => ['x', 'y', 'z'];
export const go = (at, place) => log('go', place);
export const promises = { 'is fine': p(() => true) };`, { starts: 700 });
  assert.equal(verify('list', d).status, 0);
  const starts = logged(d, 'start'), stops = logged(d, 'stop');
  assert.equal(starts.length, 3);
  assert.deepEqual(logged(d, 'go').map(g => g.ready).sort(), ['x', 'y', 'z']);
  // the first start tells which places there are; the others are open together
  const others = s => s.filter(x => x.pid !== starts[0].pid).map(x => x.at);
  assert.equal(others(starts).length, 2);
  assert.ok(Math.max(...others(starts)) < Math.min(...others(stops)), 'open together');
  // two boxes, each tried in the first of the three places
  const list = () => fs.readFileSync(path.join(d, '.verify/list.txt'), 'utf8').trim().split('\n');
  assert.equal(list().length, 2);
  assert.match(list()[0], /^At x, .*\(also in y, z\)$/);
  assert.equal(verify('list', d, '--everywhere').status, 0);
  assert.equal(list().length, 6);
});

test('actions and promises have a fits, and "Whatever is done" takes the first value', () => {
  const d = boxes(['Every box, when it is painted "red", is fine.', 'Every box, when it is painted "blue", is fine.', 'Every box, when it is opened, is fine.',
    'Every box is for phones.', 'Whatever is done, nothing burns.'], `export const places = () => ['desk', 'phone'];
export const go = (at, place) => { at.place = place; };
export const kinds = { box: { find: () => [{ name: 'a' }] } };
export const actions = { 'is painted "{C}"': { of: 'box', do: () => {} }, 'is opened': { of: 'box', fits: at => at.place === 'desk', do: () => {} } };
export const promises = { 'is fine': { of: 'box', looks: true, kept: () => true }, 'is for phones': { of: 'box', looks: true, fits: at => at.place === 'phone', kept: () => true },
  'nothing burns': { of: null, looks: true, kept: () => true } };`);
  assert.equal(verify('all', d).status, 0);
  const list = fs.readFileSync(path.join(d, '.verify/list.txt'), 'utf8');
  assert.doesNotMatch(list, /At phone, .*opened/);
  assert.doesNotMatch(list, /At desk, .*for phones/);
  assert.match(list, /At phone, the box "a" is for phones/);
  assert.match(list, /painted "red", nothing burns/);
  assert.doesNotMatch(list, /painted "blue", nothing burns/);
});

test('what changes something when asked is asked last in a shared start, unless it looks before', () => {
  const lines = ['Every box, when it is shaken, is fine.', 'Every box, when it is shaken, is taken out.', 'Whatever is done, nothing burns.'];
  const extra = before => `export const kinds = { box: { find: () => [{ name: 'a' }] } };
export const actions = { 'is shaken': { of: 'box', do: () => {} } };
export const promises = { 'is fine': { of: 'box', looks: true, kept: at => !at.out || 'taken out already' }, 'nothing burns': { of: null, looks: true, kept: at => !at.out || 'out' },
  'is taken out': { of: 'box', ${before ? 'before: () => 1, ' : ''}kept: at => (at.out = true) } };`;
  for (const [before, starts] of [[false, 1], [true, 2]]) {
    const d = boxes(lines, extra(before));
    assert.equal(verify('all', d).status, 0);
    assert.equal(json(path.join(d, '.verify'), 'suites.json').whole.length, starts);
    assert.equal(verify('compare', d).status, 0);
  }
});

test('quick is about a minute the first time, and says so when what it must have takes longer', () => {
  const kinds = `export const kinds = { box: { find: () => Array.from({ length: 30 }, (_, i) => ({ name: 'n' + i })) } };
export const actions = {};
export const promises = { 'is fine': { of: 'box', looks: true, kept: () => true } };
`;
  // one start for all: everything fits
  const d = boxes(['Every box is fine.'], kinds, { starts: 1000 });
  verify('suites', d);
  assert.equal(json(path.join(d, '.verify'), 'suites.json').quick.flat().length, 30);
  // forty sentences that each need a start of their own, with starts of 2 s and one lane
  const many = boxes(Array.from({ length: 40 }, (_, i) => `Every box, when it is painted "${i}", is fine.`),
    plainBox + `export const promises = { 'is fine': p(() => true) };`, { starts: 2000 });
  const r = verify('suites', many, '--lanes', '1');
  assert.match(r.stdout, /Quick takes longer than a minute[\s\S]*starting \(40 starts of about 2\.1 s/);
  assert.equal(json(path.join(many, '.verify'), 'suites.json').quick.length, 40);
});

// buttons on two screens; "Erase all" and every "Download …" must never be pressed
const buttons = (lines, extra = '') => project({
  'verify.json': '{ "pages": ["p.md"], "packs": ["pack"], "project": {} }',
  'p.md': lines.map(l => `- ${l}`).join('\n'),
  'pack/pack.md': '# Buttons\n',
  'pack/pack.mjs': `import fs from 'node:fs';
export const start = () => ({}), stop = () => {};
export const places = () => ['one', 'two'];
export const go = (at, place) => { at.here = place; };
export const kinds = { button: { find: () => ['Save', 'Erase all', 'Download a', 'Download b', 'Save as…'].map(name => ({ name })) } };
export const actions = { 'is pressed': { of: 'button', do: (at, b) => fs.appendFileSync(new URL('../pressed', import.meta.url), b.name + '\\n') } };
export const promises = { 'is fine': { of: 'button', looks: true, kept: () => true }, 'is gone': { of: 'button', looks: true, kept: (at, b) => 'it is still there, ' + b.name + ' on ' + at.here } };
export const situations = {};
${extra}`,
});
const pressed = d => [...new Set(fs.readFileSync(path.join(d, 'pressed'), 'utf8').trim().split('\n'))].sort();

test('what is never to be done is not done, also when the list is older than the line', () => {
  const d = buttons(['Every button, when it is pressed, is fine.', 'Never: the button "Erase all".', 'Never: the button "Download…", when it is pressed.', 'Every button is fine.']);
  const r = verify('all', d);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /never to be done: 3 test/);
  assert.deepEqual(pressed(d), ['Save', 'Save as…']);
  const list = fs.readFileSync(path.join(d, '.verify/list.txt'), 'utf8');
  assert.match(list, /"Download a" is fine/);
  assert.match(list, /"Erase all" is fine/);   // looking at it does nothing with it
  fs.rmSync(path.join(d, 'pressed'));
  fs.appendFileSync(path.join(d, 'p.md'), '\n- Never: the button "Save…".\n- Never: the knob "x".\n');
  assert.equal(verify('run', d, '--suite', 'each').status, 0);   // nothing is left that presses
  assert.ok(!fs.existsSync(path.join(d, 'pressed')));
  assert.match(verify('sentences', d).stdout, /holds NOTHING back.*knob/);
});

test('a thing in several places is tried in the first, and "no"s of one cause are told together', () => {
  const d = buttons(['Every button is gone.', 'At "two", the button "Save" is fine.', 'Every button is fine.']);
  const r = verify('all', d);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  const list = json(path.join(d, '.verify'), 'list.json');
  assert.equal(list.filter(t => t.place === 'one').length, 10);
  assert.deepEqual(list.filter(t => t.place === 'two').map(t => t.text), ['At two, the button "Save" is fine.']);
  assert.match(r.stdout, /told together: 1 kind/);
  assert.match(r.stdout, /5 x NO, seen: it is still there/);
  assert.equal(r.stdout.match(/^NO: /gm).length, 5);
  assert.equal(verify('run', d, '--everywhere').status, 1);
  assert.equal(json(path.join(d, '.verify'), 'answers.json').length, 20);
});

test('quick keeps a test for each planted fault that was noticed', () => {
  const lines = Array.from({ length: 30 }, (_, i) => `Every box, when it is painted "${i}", is fine.`);
  const d = boxes(lines.concat('Every box has a lid.'), `export const kinds = { box: { find: () => [{ name: 'a' }, { name: 'b' }] } };
export const actions = { 'is painted "{C}"': { of: 'box', do: (at, box, c) => { at.c = c; } } };
export const promises = { 'is fine': { of: 'box', looks: true, kept: (at, box) => !(at.f && at.c === '29' && box.name === 'b') || 'spoilt' }, 'has a lid': { of: 'box', looks: true, kept: () => true } };
export const faults = { spoils: 'the last colour spoils b' };
const real = start;`, {});
  const js = path.join(d, 'pack/pack.mjs');
  fs.writeFileSync(js, fs.readFileSync(js, 'utf8').replace("await sleep(0); return { done: [] };", "await sleep(2500); return { done: [], f: !!fault };").replace('const real = start;', ''));
  const has = () => json(path.join(d, '.verify'), 'suites.json').quick.flat().includes(json(path.join(d, '.verify'), 'list.json').find(t => t.text.includes('"b", when it is painted "29"')).id);
  verify('suites', d, '--lanes', '8');
  assert.equal(verify('faults', d, '--lanes', '8').status, 0);
  assert.ok(has());
  assert.equal(verify('run', d, '--suite', 'quick', '--fault', 'spoils', '--lanes', '8').status, 1);
});

// every start leaves programs behind: one in a group of its own, and one whose parent ends at once
const leaving = body => project({
  'verify.json': '{ "pages": ["p.md"], "packs": ["pack"], "project": {} }',
  'p.md': '- Every box is fine.\n- Every box sleeps.\n',
  'pack/pack.md': '# Boxes\n',
  'pack/pack.mjs': `import fs from 'node:fs';
import { spawn, execSync } from 'node:child_process';
const note = pid => fs.appendFileSync(new URL('../pids', import.meta.url), pid + '\\n');
export function start() {
  note(spawn('sleep', ['300'], { detached: true, stdio: 'ignore' }).pid);
  note(spawn('sh', ['-c', 'sleep 300 >/dev/null 2>&1 & echo $! >> "' + new URL('../pids', import.meta.url).pathname + '"'], { detached: true, stdio: 'ignore' }).pid);
  const inner = spawn(process.execPath, ['-e', "const c = require('child_process').spawn('sleep', ['300'], { detached: true, stdio: 'ignore' }); require('fs').appendFileSync(process.argv[1], c.pid + '\\\\n'); setInterval(() => {}, 1000)", new URL('../pids', import.meta.url).pathname], { stdio: 'ignore' });
  note(inner.pid);
  return {};
}
export const stop = () => {};
export const kinds = { box: { find: () => [{ name: 'a' }] } };
export const promises = { 'is fine': { of: 'box', looks: true, kept: () => true }, 'sleeps': { of: 'box', looks: true, kept: () => { ${body} } } };
`,
});
const pidsOf = d => { try { return fs.readFileSync(path.join(d, 'pids'), 'utf8').trim().split('\n').map(Number); } catch { return []; } };
const wait = async (ok, ms = 15000) => { for (const t = Date.now(); !ok(); await new Promise(r => setTimeout(r, 100))) assert.ok(Date.now() - t < ms, 'waited too long'); };

test('what a pack has started in turn is ended at the end, also in groups of its own', () => {
  const d = leaving('return true;');
  assert.equal(verify('all', d).status, 0);
  assert.ok(pidsOf(d).length >= 4);
  assert.deepEqual(pidsOf(d).filter(alive), []);
});

for (const [signal, body] of [['SIGKILL', 'for (;;) {}'], ['SIGKILL', 'return new Promise(() => {});'], ['SIGINT', 'for (;;) {}']]) test(`nothing is left after ${signal} while a pack does "${body}"`, async () => {
  const d = leaving(body);
  const child = spawn(process.execPath, [path.join(made, 'verify.mjs'), 'all', d], { env, stdio: 'ignore' });
  try {
    await wait(() => pidsOf(d).length >= 4 && fs.existsSync(path.join(d, '.verify/answers.json')));
    await new Promise(r => setTimeout(r, 1500));
    child.kill(signal);
    await wait(() => !alive(child.pid) || child.exitCode !== null || child.signalCode !== null);
    await wait(() => !pidsOf(d).filter(alive).length, 5000);
  } finally { child.kill('SIGKILL'); }
});

test('a stopped run has its answers, says that it isn\'t complete, and goes on', async () => {
  const d = boxes(['Every box is fine.'], `export const kinds = { box: { find: () => Array.from({ length: 6 }, (_, i) => ({ name: 'n' + i })) } };
export const promises = { 'is fine': { of: 'box', looks: true, kept: (at, box) => { log('asked', box.name); return box.name !== 'n5' || sleep(2500).then(() => true); } } };
export const actions = {};`);
  const out = path.join(d, '.verify');
  assert.equal(verify('suites', d).status, 0);
  for (const signal of ['SIGKILL', 'SIGINT']) {
    fs.rmSync(path.join(d, 'log'), { force: true });
    fs.rmSync(path.join(out, 'answers.json'), { force: true });
    const child = spawn(process.execPath, [path.join(made, 'verify.mjs'), 'run', d, '--suite', 'each', '--lanes', '1'], { env, stdio: 'ignore' });
    const ended = new Promise(r => child.on('exit', r));
    try {
      await wait(() => fs.existsSync(path.join(d, 'log')) && logged(d, 'asked').some(a => a.ready === 'n5'));
      child.kill(signal);
      await ended;
    } finally { child.kill('SIGKILL'); }
    const kept = json(out, 'answers.json');
    assert.equal(kept.length, 6);
    assert.equal(kept.filter(a => a.answer === 'yes').length, 5, signal + JSON.stringify(kept[0]));
    assert.match(kept.find(a => a.answer !== 'yes').saw, /isn't complete/);
    fs.rmSync(path.join(d, 'log'));
    const r = verify('run', d, '--on', '--lanes', '1');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(logged(d, 'asked').map(a => a.ready), ['n5']);
    assert.ok(json(out, 'answers.json').every(a => a.answer === 'yes'));
    assert.equal(verify('run', d, '--on').status, 3);
  }
});

test('starting and going to a place have a minute, other calls 20 s', () => {
  const d = boxes(['Every box is fine.', 'Every box is slow.'], `export const places = () => ['x'];
export const go = () => sleep(27000);
export const kinds = { box: { find: () => [{ name: 'a' }] } };
export const promises = { 'is fine': { of: 'box', looks: true, kept: () => true }, 'is slow': { of: 'box', kept: () => sleep(23000).then(() => true) } };`, { starts: 28000 });
  const r = verify('all', d);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  const answers = json(path.join(d, '.verify'), 'answers.json');
  assert.deepEqual(answers.map(a => a.answer), ['yes', "can't tell"]);
  assert.match(answers[1].saw, /didn't end within 20 s/);
});

test('lines are those of the Keeper: rows of a table, quotes and code, items under items', async () => {
  const { linesOf } = await import('../lib/form.mjs');
  const md = '# T\n\nMade with [Node](n.md).\n\nIt says:\n\n> - this.\n\n```\nand(this)\n\n```\n\n| a | b |\n| --- | --- |\n| c | d |\n| e | |\n\n- upper\n  - under\n';
  assert.deepEqual(linesOf(md).map(l => [l.words, l.own]), [
    ['It says: > - this. and(this)', 'It says:'], ['c: d', 'c: d'], ['e: ', 'e: '], ['upper', 'upper'], ['under', 'under'],
  ]);
});

test('turned: taken by the rules for an AI, only a part is never yes, and words starts nothing', () => {
  const d = copy('library'), out = path.join(d, '.verify');
  const config = json(d, 'verify.json');
  fs.writeFileSync(path.join(d, 'verify.json'), JSON.stringify({ ...config, turned: 'turned.json' }));
  fs.appendFileSync(path.join(d, 'library.md'), '- Half of it.\n- Nonsense.\n- Not for a program.\n');
  const turned = [
    { file: 'library.md', words: 'Half of it.', sentences: ['Every item has a place of its own.'], why: 'the rest' },
    { file: 'library.md', words: 'Nonsense.', sentences: ['Every item sings.'] },
    { file: 'library.md', words: 'Not for a program.', sentences: [], why: 'only a person can judge it' },
  ];
  fs.writeFileSync(path.join(d, 'turned.json'), JSON.stringify(turned));
  const w = verify('words', d);
  assert.deepEqual(Object.keys(JSON.parse(w.stdout)), ['kinds', 'situations', 'actions', 'promises', 'steps', 'sights', 'sentences']);
  assert.ok(!fs.existsSync(out));
  verify('all', d, '--ai', 'exit 7');   // fails only for the lines that nobody has turned
  assert.equal(verify('faults', d).status, 1);
  const line = words => json(out, 'lines.json').find(l => l.words === words);
  assert.deepEqual([line('Half of it.').answer, line('Half of it.').part], ['not proven', true]);
  assert.equal(line('Nonsense.').answer, 'untried');
  assert.equal(json(out, 'untold.json').find(u => u.words === 'Not for a program.').why, 'only a person can judge it');
  assert.ok(!fs.existsSync(path.join(out, 'going.json')));
});

test('faults --new plants only for what a sentence without a proof could notice', () => {
  const d = copy('library'), out = path.join(d, '.verify');
  verify('all', d); verify('faults', d);
  const found = json(out, 'faults.json'), proofs = () => json(out, 'sentences.json').map(s => s.proven);
  const had = proofs(), r = verify('faults', d, '--new');
  assert.equal(r.stdout.match(/isn't planted/g).length, 2, r.stdout);
  assert.deepEqual(json(out, 'faults.json'), found);
  assert.deepEqual(proofs(), had);
  assert.equal(verify('run', d, '--new').status, 3);
});

// A pack with two steps and two sights: a list that is added to.
const listing = (page, extra = {}) => project({
  'verify.json': '{ "pages": ["p.md"], "packs": ["pack"], "project": {} }',
  'p.md': page,
  'pack/pack.md': '# A list\n',
  'pack/pack.mjs': `export const start = async (p, { fault } = {}) => { await new Promise(r => setTimeout(r, Number(process.env.SLOW_MS ?? 0))); return { fault, items: ['Old'] }; };
export const stop = () => {};
export const kinds = { button: { find: () => [{ name: 'Add' }, { name: 'Erase all' }] } };
export const steps = {
  'write "{WORDS}"': { do: (at, words) => { if (at.fault !== 'forgets') at.items.push(words); } },
  'press "{NAME}"': { of: 'button', action: 'is pressed', do: (at, name) => { if (name === 'Erase all') at.items = []; else if (name !== 'Add') throw new Error('there is no ' + name); } },
};
export const sights = {
  '"{WORDS}" can be seen': { seen: (at, w) => at.items.includes(w) || 'there are ' + at.items.join(', ') },
  '"{WORDS}" can\\'t be seen': { still: true, seen: (at, w) => !at.items.includes(w) || w + ' is there' },
};
export const actions = { 'is pressed': { of: 'button', do: () => {} } };
export const faults = { forgets: 'what is written is not kept' };
`,
});
const LIST = [
  '- Story: write "a. Then b; c\\nd"; press "Add". Then "a. Then b; c\\nd" can be seen; "zebra" can\'t be seen.',
  '- Story: press "Add". Then "Old" can be seen.',
  '- Story: press "Nope". Then "x" can be seen.',
  '- Never: the button "Erase all", when it is pressed.',
  '- Story: press "Erase…". Then "Old" can\'t be seen.',
].join('\n');

test('stories: they prove themselves or not, a "Never:" holds for them, and words and there', () => {
  const d = listing(LIST), out = path.join(d, '.verify'), r = verify('all', d);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stdout, /this story isn't done: At here, Story: press "Erase…"/);
  assert.deepEqual(json(out, 'lines.json').map(l => l.answer), ['yes', 'not proven', "can't tell", 'untried', 'untried']);
  const rows = json(out, 'answers.json');
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.find(a => a.text.includes('zebra')).before, ['"zebra" can\'t be seen']);
  assert.ok(rows.find(a => a.text.includes('Nope')).saw.includes("can't be done"));
  assert.deepEqual(json(out, 'list.json').map(t => [t.kind, t.thing]), [[null, null], [null, null], [null, null]]);
  const words = JSON.parse(verify('words', d).stdout);
  assert.deepEqual([words.steps.length, words.sights.length], [2, 2]);
  assert.deepEqual(JSON.parse(verify('there', d).stdout), { here: [{ kind: 'button', name: 'Add' }, { kind: 'button', name: 'Erase all' }] });
});

test('faults takes the answers that there are, and keeps what belongs to a fault apart', async () => {
  const d = listing(LIST), out = path.join(d, '.verify'), text = name => fs.readFileSync(path.join(out, name), 'utf8');
  verify('all', d);
  const answers = text('answers.json'), list = text('list.json'), suites = text('suites.json');
  const r = verify('faults', d);
  assert.match(r.stdout, /nothing has changed since/);
  assert.equal(text('answers.json'), answers);
  assert.ok(json(path.join(out, 'faulty'), 'answers.json').some(a => a.answer === 'no'));
  assert.equal(verify('run', d, '--fault', 'forgets').status, 1);
  assert.deepEqual([text('answers.json'), text('list.json'), text('suites.json')], [answers, list, suites]);

  // after a change, stopping in the middle of the clean run loses nothing
  fs.appendFileSync(path.join(d, 'pack/pack.mjs'), '// changed\n');
  const child = spawn(process.execPath, [path.join(made, 'verify.mjs'), 'faults', d], { env: { ...env, SLOW_MS: '3000' }, stdio: 'ignore' });
  await new Promise(y => setTimeout(y, 2000));
  child.kill('SIGINT');
  await new Promise(y => child.on('exit', y));
  assert.equal(text('answers.json'), answers);
  assert.doesNotMatch(verify('faults', d).stdout, /nothing has changed since/);
});

test('a story begins where its first step can be done, and a "still" sight is asked again a second later', () => {
  const d = project({
    'verify.json': '{ "pages": ["p.md"], "packs": ["pack"], "project": {} }',
    'p.md': '- Story: press "Go". Then "late" can\'t be seen.\n- At "a", Story: press "Go". Then "done" can be seen.',
    'pack/pack.md': '# Two places\n',
    'pack/pack.mjs': `export const start = () => ({ place: 'a', since: null });
export const stop = () => {};
export const places = () => ['a', 'b'];
export const go = (at, place) => { at.place = place; };
export const kinds = { button: { find: at => at.place === 'b' ? [{ name: 'Go' }] : [] } };
export const steps = { 'press "{NAME}"': { of: 'button', do: at => { at.since = Date.now(); } } };
export const sights = {
  '"{WORDS}" can be seen': { seen: () => true },
  '"{WORDS}" can\\'t be seen': { still: true, seen: at => Date.now() - at.since < 500 || 'it came late' },
};
`,
  }), out = path.join(d, '.verify');
  assert.equal(verify('all', d).status, 1);
  assert.deepEqual(json(out, 'list.json').map(t => t.place).sort(), ['a', 'b']);
  const late = json(out, 'answers.json').find(a => a.text.startsWith('At b'));
  assert.deepEqual([late.answer, late.second], ['no', 'no']);
  assert.match(late.saw, /it came late/);
});

test('a step of a story has 40 s, and a longer wait is refused when the list is made', () => {
  const d = project({
    'verify.json': '{ "pages": ["p.md"], "packs": ["pack"], "project": {} }',
    'p.md': ['- Story: wait "25" seconds. Then "a" can be seen.', '- Story: wait "40" seconds. Then "b" can be seen.',
      '- Story: wait "41" seconds. Then "c" can be seen.', '- Story: wait "1" seconds; wait "1" minutes. Then "d" can be seen.'].join('\n'),
    'pack/pack.md': '# Waiting\n',
    'pack/pack.mjs': `export const start = () => ({});
export const stop = () => {};
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const steps = {
  'wait "{SECONDS}" seconds': { do: (at, n) => sleep(Number(n) * 1000) },
  'wait "{MINUTES}" minutes': { do: (at, n) => sleep(Number(n) * 60000) },
};
export const sights = { '"{WORDS}" can be seen': { seen: () => true } };
`,
  }), out = path.join(d, '.verify');
  const list = verify('list', d);
  assert.equal(list.status, 2, list.stdout + list.stderr);
  assert.match(list.stdout, /p\.md:3\): a step waits 41 seconds\. The longest that a step of a story can wait is 40 seconds/);
  assert.match(list.stdout, /p\.md:4\): a step waits 60 seconds/);
  assert.equal(json(out, 'list.json').length, 2);
  const r = verify('run', d);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(json(out, 'answers.json').map(a => a.answer), ['yes', 'yes']);
  assert.deepEqual(json(out, 'lines.json').map(l => l.answer), ['not proven', 'not proven', 'untried', 'untried']);
});
