// The four steps, and faults and compare. Each leaves its files in the output folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { Cannot, idOf, read, write } from './files.mjs';
import { parse, linesOf, split, opposites, listOf, fill, forbidden, STEP_SECONDS } from './form.mjs';
import { projectOf, loadPacks } from './packs.mjs';
import { work, tryGroups, timesSeen, own, endOwn, onStop } from './run.mjs';

const arrays = d => Array.isArray(d);
const say = (...a) => console.log(...a);

export async function command(o) {
  const config = projectOf(o.folder);
  const file = name => path.join(o.out, name);
  if (o.step === 'words') return words(o, config);
  if (o.step === 'there') return there(o, config);
  const P = await loadPacks(o.folder, config);
  const memory = read(file('memory.json'), m => m && typeof m === 'object' && !arrays(m)) ?? {};
  memory.made ??= {}; memory.ai ??= {}; memory.ms ??= {}; memory.no ??= [];
  const ctx = { o, config, file, P, memory, troubles: [] };
  const remember = () => {
    memory.times = { ...memory.times, ...timesSeen() };
    write(file('memory.json'), memory);
  };

  if (o.fault && !(o.fault in P.all.faults))
    throw new Cannot(`No pack has the fault "${o.fault}". There are: ${Object.keys(P.all.faults).join(', ') || 'none'}.`);

  const missing = name => !fs.existsSync(file(name));
  if (o.on && !['run', 'all'].includes(o.step)) throw new Cannot('--on goes on with "run" (or "all") only.');
  const going = goingOn(ctx);
  // every step says in going.json which one it is while it goes on
  const during = (name, step, ...args) => { going.step(name); return step(ctx, ...args); };
  const need = {
    sentences: async () => { if (missing('sentences.json')) await during('sentences', sentences); },
    list: async () => { if (missing('list.json')) { await need.sentences(); await during('list', list); } },
    suites: async () => { if (missing('suites.json')) { await need.list(); await during('suites', suites); } },
  };

  // --everywhere makes the list again, when the one that is there wasn't made so
  const everywhere = async () => { if (o.everywhere && !memory.everywhere) { await need.sentences(); await during('list', list); } };

  let code = 0;
  try {
    if (o.on) code = await during('run', run, o.suite);
    else if (o.step === 'sentences') code = await during('sentences', sentences);
    else if (o.step === 'list') { await need.sentences(); code = await during('list', list); }
    else if (o.step === 'suites') { await everywhere(); await need.list(); code = await during('suites', suites); }
    else if (o.step === 'run') { await need.sentences(); await everywhere(); await (o.suite === 'each' ? need.list() : need.suites()); code = await during('run', run, o.suite ?? 'whole'); }
    else if (o.step === 'all') {
      const told = await during('sentences', sentences), reached = await during('list', list);
      await during('suites', suites);
      code = await during('run', run, o.suite ?? 'whole') || told || reached;
    }
    else if (o.step === 'faults') { await need.sentences(); await everywhere(); await need.suites(); code = await during('faults', faults); }
    else { await need.sentences(); await everywhere(); await need.suites(); code = await during('compare', compare); }
  } finally { going.end(); }
  if (code === 0 && ['faults', 'compare'].includes(o.step) && read(file('changes.json'))?.unreached.length) code = 2;
  remember();
  for (const t of ctx.troubles) console.error(t);
  return ctx.troubles.length ? 3 : code;
}

// going.json: how far the step is that goes on, new every five seconds, and gone afterwards. "count" is
// set by whoever tries tests. What was tried before it in the same step is kept in "sofar".
function goingOn(ctx) {
  const file = ctx.file('going.json');
  let name = null, began = 0, timer = null;
  const tell = () => {
    const now = ctx.count?.(), { tried, of, no } = ctx.sofar;
    write(file, {
      step: name, tried: tried + (now?.tried ?? 0), of: of + (now?.of ?? 0), no: no + (now?.no ?? 0),
      seconds: Math.round((Date.now() - began) / 1000), left: now?.left ?? null,
    });
  };
  const end = () => { clearInterval(timer); fs.rmSync(file, { force: true }); };
  const forget = onStop(end);
  end();   // one that was killed leaves its file behind
  return {
    step(next) {
      clearInterval(timer);
      name = next; began = Date.now(); ctx.sofar = { tried: 0, of: 0, no: 0 }; ctx.count = null;
      tell();
      timer = setInterval(tell, 5000);
    },
    end() { end(); forget(); },
  };
}

// What the packs bring, for whoever turns lines into sentences. Nothing is started and nothing is written.
// what a pack prints while it is loaded isn't part of an answer that a program reads
async function loadQuietly(o, config) {
  const out = process.stdout.write;
  process.stdout.write = process.stderr.write.bind(process.stderr);
  try { return await loadPacks(o.folder, config); } finally { process.stdout.write = out; }
}

async function words(o, config) {
  const P = await loadQuietly(o, config);
  const texts = list => [...new Set(list)];
  const sentences = P.packs.flatMap(p => linesOf(fs.readFileSync(p.md, 'utf8')).filter(l => l.item))
    .map(l => inForm(l.own, P.voc)).filter(f => f.all).flatMap(f => f.found.map(x => x.text));
  say(JSON.stringify({
    kinds: P.voc.kinds, situations: texts(P.voc.situations.map(x => x.words)), actions: texts(P.voc.actions.map(x => x.words)),
    promises: texts(P.voc.promises.map(x => x.words)), steps: P.voc.steps.map(x => x.words), sights: P.voc.sights.map(x => x.words),
    sentences: texts(sentences),
  }, null, 2));
  return 0;
}

// What is in the thing now, place by place. Nothing is written, and nothing is done with what is found.
async function there(o, config) {
  const P = await loadQuietly(o, config);
  const found = await survey({ o, config, P }, o.fault);
  if (found.failed) throw new Cannot(`What is there couldn't be found: ${found.failed}`);
  say(JSON.stringify(Object.fromEntries(found.world.map(w => [w.place,
    Object.entries(w.things).flatMap(([kind, names]) => names.map(name => ({ kind, name })))])), null, 2));
  for (const u of found.unreached) console.error(`couldn't reach ${u}`);
  return found.unreached.length ? 2 : 0;
}

// What somebody has turned already, by file and words.
function turnedOf({ o, config }) {
  const out = new Map();
  if (!config.turned) return out;
  const file = path.resolve(o.folder, config.turned);
  const rows = read(file, d => arrays(d) && d.every(t => t && typeof t.file === 'string' && typeof t.words === 'string'
    && (t.sentences == null || arrays(t.sentences) && t.sentences.every(x => typeof x === 'string'))));
  if (!rows) throw new Cannot(`There is no ${config.turned}, which verify.json names under "turned".`);
  for (const t of rows) {
    const key = `${path.resolve(o.folder, t.file)}\n${t.words}`;
    const have = out.get(key) ?? { sentences: [], why: '' };
    out.set(key, { sentences: [...new Set([...have.sentences, ...t.sentences ?? []])], why: have.why || String(t.why ?? '') });
  }
  return out;
}

// ---- 1. sentences -------------------------------------------------------------
function sources({ o, config, P }) {
  const out = [];
  for (const name of config.pages) {
    const full = path.resolve(o.folder, name);
    if (!fs.existsSync(full)) throw new Cannot(`There is no page ${name}.`);
    out.push({ file: name, full, pack: false });
  }
  for (const p of P.packs) out.push({ file: path.relative(o.folder, p.md), full: p.md, pack: true });
  return out;
}

// every part of the line as a sentence, and whether that was all of it
function inForm(words, voc) {
  const parts = split(words).map(text => ({ text, parsed: parse(text, voc) }));
  return { found: parts.filter(p => p.parsed), all: parts.length > 0 && parts.every(p => p.parsed) };
}

function message(words, voc) {
  const list = (name, items) => `${name}:\n${items.map(i => `- ${i.words}${i.of ? `   (belongs to the kind "${i.of}")` : '   (belongs to the whole thing)'}`).join('\n') || '- none'}`;
  const story = voc.steps.length && voc.sights.length ? `
A line that tells what somebody does and what comes of it can be a story: steps, one after another, and then what is to be seen.
Story: STEP; STEP. Then SIGHT; SIGHT.
In front of it can stand: At "PLACE",
Steps:
${voc.steps.map(x => `- ${x.words}`).join('\n')}
Sights:
${voc.sights.map(x => `- ${x.words}`).join('\n')}
` : '';
  return `Turn this line of a description into sentences that can be tried.

The line:
${words}

A sentence has one of these shapes, and ends with a full stop:
Every KIND PROMISE.
Every KIND, when it ACTION, PROMISE.
While SITUATION, every KIND, when it ACTION, PROMISE.
Whatever is done, PROMISE.
In place of "every KIND" it can name one: the KIND "NAME". In front of a sentence can stand: At "PLACE",
"Never: the KIND "NAME", when it ACTION." says that this must never be done, without ", when it ACTION" that nothing is done with it.
"Not so: SENTENCE" says that a sentence doesn't hold here.
Use only these words, exactly. Where they have "{...}", put your own text in double quotes.

Kinds:
${voc.kinds.map(k => `- ${k}`).join('\n')}
${list('Situations', voc.situations)}
${list('Actions', voc.actions)}
${list('Promises', voc.promises)}
${story}
Answer with the sentences only, one on each line. If these words can't say what the line says, answer NONE.
`;
}

function ask(command, input) {
  return new Promise((yes, no) => {
    const child = spawn(command, { shell: true, detached: true, stdio: ['pipe', 'pipe', 'inherit'] });
    if (child.pid) own(child.pid);
    const end = () => endOwn(child.pid);
    let out = '';
    const timer = setTimeout(async () => { await end(); no(new Error('it gave no answer within 120 s')); }, 120000);
    child.stdout.on('data', d => { out += d; });
    child.stdin.on('error', () => {});
    child.on('error', no);
    child.on('exit', code => setTimeout(async () => { clearTimeout(timer); await end(); code === 0 ? yes(out) : no(new Error(`it ended with ${code}`)); }, 100));
    child.stdin.end(input);
  });
}

// the sentences of an AI's answer; anything that isn't in the form refuses all of it
function taken(answer, voc) {
  const rows = answer.split('\n').map(r => r.trim().replace(/^(?:[-*]|\d+\.)\s+/, '').replace(/^`+|`+$/g, '')).filter(Boolean);
  if (rows.length === 1 && /^none\.?$/i.test(rows[0])) return { texts: [], refused: [] };
  const refused = rows.filter(r => !parse(r, voc));
  return refused.length ? { texts: [], refused } : { texts: rows, refused };
}

// Asks for a line, and once more when there is something else in the answer, saying what.
async function turn(command, words, voc, refusal) {
  const first = message(words, voc);
  let a = taken(await ask(command, first), voc);
  if (!a.refused.length) return a.texts;
  refusal(a.refused, 'asked once more');
  a = taken(await ask(command, `${first}
You were asked this before. These rows of your answer can't be taken, as they aren't sentences with the words above:
${a.refused.map(r => `- ${r}`).join('\n')}

Answer again, with the sentences only, or NONE.
`), voc);
  if (a.refused.length) refusal(a.refused, 'not turned');
  return a.texts;
}

async function sentences(ctx) {
  const { o, file, P, memory } = ctx;
  const old = read(file('sentences.json'), d => arrays(d) && d.every(s => s && typeof s.text === 'string' && typeof s.words === 'string'));
  const oldBy = new Map();
  if (old) {
    for (const s of old) {
      const key = `${s.file}\n${s.words}`;
      oldBy.set(key, [...(oldBy.get(key) ?? []), s]);
    }
  }
  const out = [], untold = [], made = {}, seenKeys = new Set(), parts = [];
  const turned = turnedOf(ctx);
  let asked = 0;
  for (const src of sources(ctx)) {
    for (const l of linesOf(fs.readFileSync(src.full, 'utf8'))) {
      if (src.pack && !l.item) continue;
      const key = `${src.file}\n${l.words}`;
      if (seenKeys.has(key)) continue;   // the same words in the same file say the same
      seenKeys.add(key);
      const form = inForm(l.own, P.voc);
      if (src.pack && !form.all) continue;   // for people
      let by = src.pack ? 'pack' : 'page';
      // with a quote or code under it, sentences of its own words say only a part of the line
      const more = l.own !== l.words;
      let texts = form.found.map(f => f.text), whole = form.all && !more, part = form.all && more;
      // what somebody else has turned is taken by the rules for an AI, and no AI is asked about the line
      const given = !whole && !src.pack ? turned.get(`${src.full}\n${l.words}`) : undefined;
      if (given) {
        const a = taken(given.sentences.join('\n'), P.voc);
        for (const r of a.refused) say(`Refused from "turned" for ${src.file}:${l.line} (not turned): ${r}`);
        if (a.texts.length) { texts = a.texts; by = 'ai'; whole = true; part = !!given.why; }
      }
      if (!whole && !given && o.ai && !(l.words in memory.ai)) {
        try {
          memory.ai[l.words] = await turn(o.ai, l.words, P.voc, (rows, then) => {
            for (const r of rows) say(`Refused from the AI for ${src.file}:${l.line} (${then}): ${r}`);
          });
          asked++;
          write(file('memory.json'), memory);
        } catch (e) { ctx.troubles.push(`The AI command failed for ${src.file}:${l.line}: ${e.message}`); }
      }
      if (!whole && !given && memory.ai[l.words]?.length) { texts = memory.ai[l.words]; by = 'ai'; whole = true; part = false; }

      // what a person has corrected stays, as long as the line stays the same
      const before = memory.made[key];
      const now = oldBy.get(key) ?? [];
      // (when it isn't known any more what was made, what is in the file is kept)
      const corrected = old && (before ? JSON.stringify(now.map(s => s.text).sort()) !== JSON.stringify([...before].sort()) : now.length > 0);
      made[key] = texts;
      let entries = texts.map(text => ({ text, by }));
      if (corrected) {
        entries = now.map(s => ({ text: s.text, by: s.by ?? 'page' }));
        whole = entries.length > 0;
      }
      let unread = false;
      for (const e of entries) {
        const id = idOf(`${src.file}\n${l.words}\n${e.text}`);
        const proven = now.find(s => s.text === e.text)?.proven ?? [];
        out.push({ id, text: e.text, file: src.file, line: l.line, words: l.words, by: e.by, proven });
        if (!parse(e.text, P.voc)) { say(`Not in the form, so it gives no test (${src.file}:${l.line}): ${e.text}`); unread = true; }
      }
      part &&= entries.length > 0;
      if (part) parts.push(key);
      if (unread || !whole && !part) untold.push({ file: src.file, line: l.line, words: l.words, ...(given?.why && { why: given.why }) });
    }
  }
  memory.made = made;
  memory.part = parts;
  warnNever(ctx, out);
  write(file('sentences.json'), out);
  write(file('untold.json'), untold);
  write(file('memory.json'), memory);
  say(`Sentences: ${out.length}. Lines that gave none, or not all of theirs: ${untold.length}.${o.ai ? ` Lines given to the AI now: ${asked}.` : ''}`);
  for (const u of untold) say(`  not told: ${u.file}:${u.line}  ${u.words}`);
  const { pairs } = usable(ctx, out);
  return pairs.length ? 2 : 0;
}

// what of sentences.json can be used: in the form, and not the opposite of another
function usable(ctx, all, { quiet } = {}) {
  const parsed = all.map(s => ({ ...s, parsed: parse(s.text, ctx.P.voc) })).filter(s => s.parsed);
  const pairs = opposites(parsed);
  if (!quiet) for (const [a, b] of pairs) say(`These say the opposite, so neither is used:\n  ${a.file}:${a.line}  ${a.text}\n  ${b.file}:${b.line}  ${b.text}`);
  const out = new Set(pairs.flat().map(s => s.id));
  return { use: parsed.filter(s => !out.has(s.id)), pairs };
}

// A "Never:" that can't be read holds nothing back, so it is said loudly, also for a line of a pack.
function warnNever(ctx, out) {
  for (const src of sources(ctx)) for (const l of linesOf(fs.readFileSync(src.full, 'utf8')))
    for (const text of split(l.own)) if (/^never:/i.test(text) && !parse(text, ctx.P.voc) && !out.some(s => s.file === src.file && s.words === l.words && /^never:/i.test(s.text) && parse(s.text, ctx.P.voc)))
      say(`WARNING: this isn't in the form, so it holds NOTHING back (${src.file}:${l.line}): ${text}`);
}

// Every "Never:" that holds now, also from a line that was added after sentences.json was made.
function nevers(ctx) {
  const stored = readSentences(ctx) ?? [];
  const known = new Set(stored.map(s => `${s.file}\n${s.words}`));
  const texts = stored.map(s => s.text);
  for (const src of sources(ctx)) for (const l of linesOf(fs.readFileSync(src.full, 'utf8')))
    if (!known.has(`${src.file}\n${l.words}`)) texts.push(...split(l.own));
  return texts.map(t => parse(t, ctx.P.voc)).filter(p => p?.never);
}

const readSentences = ({ file }) => read(file('sentences.json'), d => arrays(d) && d.every(s => s && s.id && typeof s.text === 'string'));
// without what may not be done, however old the list is
function readList(ctx) {
  const tests = read(ctx.file('list.json'), d => arrays(d) && d.every(t => t && t.id && t.text && (t.story || t.promise && t.thing)));
  const hold = nevers(ctx);
  ctx.heldStories = tests?.filter(t => t.story && held(ctx, hold, t)).map(t => t.text) ?? [];
  return tests?.filter(t => !held(ctx, hold, t));
}
// whether a "Never:" forbids a test of the list
const held = (ctx, hold, t) => forbidden(hold, { ...t, actor: t.thing?.actor, asked: t.thing?.asked }, ctx.P.voc);
const readSuites = ({ file }) => read(file('suites.json'), d => d && arrays(d.quick) && arrays(d.whole));

// ---- 2. the list --------------------------------------------------------------
// What is there, place by place, several at the same time and each from a start of its own.
async function survey(ctx, fault) {
  const job = place => ({ folder: ctx.o.folder, fault, survey: true, place });
  let places = null, next = 1;
  const got = [], others = [];
  const take = async () => { while (next < places.length) { const i = next++; got[i] = await work(job(places[i])); } };
  const first = await work(job(null), { places: names => {
    if (places) return;
    places = names;
    for (let i = 1; i < Math.min(ctx.o.lanes, names.length); i++) others.push(take());
  } });
  if (!places) return { failed: first.failed ?? first.ended ?? 'nothing came back' };
  got[0] = first;
  await Promise.all([...others, take()]);
  for (let i = 0; i < got.length; i++) {
    // a start that broke off beside others is tried once more, by itself
    if (!got[i].world && ctx.o.lanes > 1 && places.length > 1) got[i] = await work(job(places[i]));
    if (!got[i].world) return { failed: got[i].failed ?? got[i].ended ?? 'nothing came back' };
  }
  return { world: got.flatMap(r => r.world.world), unreached: got.flatMap(r => r.world.unreached) };
}

// What is there, and every test that follows from it, in the thing or in a copy with a fault.
async function lookAt(ctx, use, fault) {
  const found = await survey(ctx, fault);
  if (found.failed) return found;
  // how long a place takes, for the quick suite
  if (!fault) ctx.memory.times = { ...ctx.memory.times, places: Object.fromEntries(found.world.map(w => [w.place, w.ms])) };
  const world = found.world.map(({ ms, ...w }) => w);
  const made = listOf(use, world, ctx.P.voc, { everywhere: !!(ctx.o.everywhere || ctx.memory.everywhere) });
  return { ...made, world, unreached: [...found.unreached, ...made.unreached] };
}

// the things that were there before and can't be found any more
function goneFrom(before, now) {
  const out = [];
  for (const { place, things } of before) {
    const here = now.find(w => w.place === place);
    for (const [kind, names] of Object.entries(things))
      for (const name of names) if (!here?.things[kind]?.includes(name)) out.push(`${place}: ${kind} "${name}"`);
  }
  return out;
}

// The tests for a faulty copy, with what has gone from it. Where it can't be looked at, the tests stay as they are.
async function faulty(ctx, use, base, tests, fault) {
  const now = await lookAt(ctx, use, fault);
  if (now.failed) {
    say(`With the fault "${fault}" what is there couldn't be found: ${now.failed}`);
    return { failed: true, list: tests, gone: [], unreached: [`anything with the fault "${fault}": ${now.failed}`] };
  }
  // a test that is there without the fault, but not in list.json, isn't one that the fault has brought
  const known = new Set(tests.map(t => t.text)), there = new Set((base.list ?? []).map(t => t.text));
  // A story isn't made from what is found, so it stays as it is, and is tried where it is tried without the fault.
  return {
    list: [...now.list.filter(t => !t.story && (known.has(t.text) || !there.has(t.text) && !held(ctx, nevers(ctx), t))), ...tests.filter(t => t.story)]
      .sort((a, b) => a.text < b.text ? -1 : 1),
    gone: base.world ? goneFrom(base.world, now.world) : [],
    unreached: now.unreached.filter(u => !base.unreached?.includes(u)),
  };
}

async function list(ctx) {
  const { file } = ctx;
  const { use, pairs } = usable(ctx, readSentences(ctx));
  ctx.memory.everywhere = !!ctx.o.everywhere;
  const made = await lookAt(ctx, use);
  if (made.failed) throw new Cannot(`What is there couldn't be found: ${made.failed}`);
  const { unreached } = made;
  const before = read(file('list.json'), arrays) ?? [];
  const had = new Set(before.map(t => t.text)), has = new Set(made.list.map(t => t.text));
  const changes = { new: made.list.map(t => t.text).filter(t => !had.has(t)), gone: before.map(t => t.text).filter(t => !has.has(t)), unreached };
  write(file('list.json'), made.list);
  write(file('list.txt'), made.list.map(t => t.text + (t.also ? `  (also in ${t.also.join(', ')})` : '') + '\n').join(''));
  ctx.memory.never = made.never;
  write(file('memory.json'), ctx.memory);
  write(file('changes.json'), changes);
  say(`Tests: ${made.list.length}. New: ${changes.new.length}. Gone: ${changes.gone.length}.`);
  if (before.length) {
    for (const t of changes.new.slice(0, 20)) say(`  new:  ${t}`);
    for (const t of changes.gone.slice(0, 20)) say(`  gone: ${t}`);
    if (changes.new.length > 20 || changes.gone.length > 20) say(`  (all of them are in ${file('changes.json')})`);
  }
  const also = made.list.filter(t => t.also).length;
  if (also) say(`  ${also} test(s) are of things that are in other places too, and are tried in the first only (--everywhere tries all).`);
  if (made.never) say(`  Left out, as it is never to be done: ${made.never} test(s).`);
  for (const s of made.heldStories) say(`    this story isn't done: ${s}`);
  for (const s of made.refused) {
    say(`Refused, so it gives no test (${s.file}:${s.line}): a step waits ${s.seconds} seconds. The longest that a step of a story can wait is ${STEP_SECONDS} seconds, and its pack may allow less: ${s.text}`);
  }
  for (const s of made.nowhere) say(`  nothing is called so, and nothing is held back by: ${s}`);
  for (const u of unreached) say(`  couldn't reach ${u}`);
  for (const a of made.left) say(`  left out of "Whatever is done", as no sentence gives it a value: ${a}`);
  return unreached.length || pairs.length || made.refused.length ? 2 : 0;
}

// ---- 3. the suites ------------------------------------------------------------
// Tests of the same place, situation, action and thing share a start when they only look. One that
// changes something when asked can be asked last in that start, if it needn't look before the action.
function grouped(tests, voc) {
  const promises = new Map(voc.promises.map(p => [`${p.of}|${p.words}`, p]));
  const groups = new Map();
  for (const t of tests) {
    const key = t.story ? t.id : JSON.stringify([t.place, t.situation, t.action, t.thing.actor]);
    if (!groups.has(key)) groups.set(key, { look: [], change: [] });
    const p = t.story ? null : promises.get(`${t.promise.of}|${t.promise.words}`);
    groups.get(key)[p?.looks ? 'look' : 'change'].push(t);
  }
  return [...groups.values()].flatMap(({ look, change }) => {
    const last = look.length ? change.find(t => !promises.get(`${t.promise.of}|${t.promise.words}`)?.before) : undefined;
    return [...(look.length ? [last ? [...look, last] : look] : []), ...change.filter(t => t !== last).map(t => [t])];
  });
}

// How long things take, from the survey and the runs before.
function timing(ctx) {
  const times = { ...ctx.memory.times, ...timesSeen() };
  const start = (times.start ?? 0) + (times.stop ?? 0) + 100;
  const no = new Set(ctx.memory.no);
  const asking = g => Math.max(...g.map(t => ctx.memory.ms[t.id] ?? times.places?.[t.place] ?? 500));
  // every "no" is tried once more, from a start of its own
  const cost = g => (start + asking(g)) * (1 + g.filter(t => no.has(t.id)).length);
  const lanes = ctx.o.lanes, prepare = times.prepare ?? 0;
  const wall = gs => gs.length ? prepare + Math.max(gs.reduce((a, g) => a + cost(g), 0) / lanes, ...gs.map(cost)) : 0;
  return { start, prepare, cost, wall, lanes, no };
}

// for each planted fault that was noticed, the tests of the list that noticed it
function noticers(ctx, tests) {
  const have = new Set(tests.map(t => t.id));
  return (read(ctx.file('faults.json'), arrays) ?? []).filter(f => f.fault in ctx.P.all.faults)
    .map(f => f.noticed.map(idOf).filter(id => have.has(id))).filter(ids => ids.length);
}
// one that fits into a start that is made anyway, or else the one with the cheapest start
const cheapest = (options, chosen, groupOf, cost) =>
  options.find(x => chosen.has(groupOf.get(x.id))) ?? options.reduce((a, b) => cost(b) < cost(a) ? b : a);

// The sentences that quick needs a test of: all but those that said "no" the last time, as these can't notice
// anything new, and those that nobody could tell about. One that was never tried is needed too.
function needed(ctx, tests) {
  const no = new Set(ctx.memory.no), unsure = new Set(ctx.memory.unsure);
  const by = new Map();
  for (const t of tests) for (const s of t.sentences) by.set(s, [...(by.get(s) ?? []), t]);
  for (const [s, mine] of by) if (mine.some(t => no.has(t.id)) || mine.every(t => unsure.has(t.id))) by.delete(s);
  return by;   // sentence to its tests
}

// Gives the groups of the quick suite, and what to say when what it must have takes too long.
function quickOf(ctx, tests, groups) {
  const { cost, wall, no, start, prepare, lanes } = timing(ctx);
  const groupOf = new Map(groups.flatMap((g, i) => g.map(t => [t.id, i])));
  const picked = new Set(), covered = new Set();
  const pick = t => { picked.add(t.id); t.sentences.forEach(s => covered.add(s)); };
  for (const t of tests) if (no.has(t.id)) pick(t);
  // for each planted fault that was noticed, a test that noticed it
  for (const ids of noticers(ctx, tests)) {
    if (ids.some(id => picked.has(id))) continue;
    const chosen = new Set([...picked].map(id => groupOf.get(id)));
    pick(cheapest(tests.filter(t => ids.includes(t.id)), chosen, groupOf, t => cost(groups[groupOf.get(t.id)])));
  }
  for (const [s, options] of needed(ctx, tests)) {
    if (covered.has(s)) continue;
    // the cheapest test of this sentence: one that fits into a start that is made anyway
    const chosen = new Set([...picked].map(id => groupOf.get(id)));
    pick(cheapest(options, chosen, groupOf, x => cost(groups[groupOf.get(x.id)])));
  }
  const chosen = new Set([...picked].map(id => groupOf.get(id)));
  const must = [...chosen].map(i => groups[i].filter(t => picked.has(t.id)));
  let over = null;
  if (wall(must) > 60000) {
    const s = ms => `${(ms / 1000).toFixed(1)} s`;
    const long = must.map(g => ({ g, ms: cost(g) })).sort((a, b) => b.ms - a.ms).slice(0, 3);
    const starts = must.reduce((a, g) => a + 1 + g.filter(t => no.has(t.id)).length, 0);
    over = [`Quick takes longer than a minute: one test of every sentence that said "yes" the last time, all that said "no" and one for each fault that was noticed are about ${s(wall(must))} with ${lanes} lane(s).`,
      `What takes the longest: ${starts * start > must.reduce((a, g) => a + cost(g), 0) / 2 ? 'starting' : 'the tests themselves'} (${starts} starts of about ${s(start)}${prepare ? `, and ${s(prepare)} to prepare` : ''}). The longest:`,
      ...long.map(x => `  ${s(x.ms)}  ${x.g[0].text}`)].join('\n');
  }
  // as many others as fit into a minute
  let left = (60000 - prepare) * lanes;
  for (const i of chosen) left -= cost(groups[i]);
  groups.forEach((g, i) => {
    if (!chosen.has(i)) { if (cost(g) > left) return; left -= cost(g); }
    g.forEach(pick);
  });
  return { groups: groups.map(g => g.filter(t => picked.has(t.id))).filter(g => g.length), over };
}

const idsOf = gs => gs.map(g => g.map(t => t.id));

async function suites(ctx) {
  const tests = readList(ctx);
  const groups = grouped(tests, ctx.P.voc);
  const quick = quickOf(ctx, tests, groups);
  const s = { quick: idsOf(quick.groups), whole: idsOf(groups) };
  write(ctx.file('suites.json'), s);
  say(`Suites: whole has ${tests.length} tests in ${s.whole.length} starts, quick has ${s.quick.flat().length} in ${s.quick.length}.`);
  if (quick.over) say(quick.over);
  ctx.toldOver = true;
  return 0;
}

// ---- 4. the answers -----------------------------------------------------------
async function groupsFor(ctx, suite, tests) {
  if (suite === 'each') return tests.map(t => [t]);
  const byId = new Map(tests.map(t => [t.id, t]));
  let stored = readSuites(ctx);
  const ids = new Set(stored.whole.flat());
  if (ids.size !== tests.length || !tests.every(t => ids.has(t.id)) || !stored.quick.flat().every(id => byId.has(id))) {
    say('The list has changed since the suites were made, so they are made again.');
    await suites(ctx);
    stored = readSuites(ctx);
  }
  const groups = stored[suite].map(g => g.map(id => byId.get(id)));
  if (suite === 'quick') {   // all that said "no" last time are in it, also if the suite is older than that
    const have = new Set(groups.flat().map(t => t.id));
    for (const t of tests) if (ctx.memory.no.includes(t.id) && !have.has(t.id)) groups.push([t]);
    for (const ids of noticers(ctx, tests)) if (!ids.some(id => have.has(id))) { groups.push([byId.get(ids[0])]); have.add(ids[0]); }
    // made when a sentence still said "no", or nobody could tell
    for (const [s, mine] of needed(ctx, tests)) if (!mine.some(t => have.has(t.id))) {
      const { cost } = timing(ctx), t = cheapest(mine, new Set(), new Map(), x => cost([x]));
      groups.push([t]); have.add(t.id);
    }
    // made when less was known about how long things take, or with more lanes
    const { wall } = timing(ctx);
    const fresh = quickOf(ctx, tests, grouped(tests, ctx.P.voc));
    if (wall(groups) > 75000 && wall(fresh.groups) < wall(groups) - 5000) {
      say('The quick suite would take much longer than a minute, so it is made again.');
      write(ctx.file('suites.json'), { ...stored, quick: idsOf(fresh.groups) });
      if (fresh.over) say(fresh.over);
      return fresh.groups;
    }
    if (fresh.over && !ctx.toldOver) say(fresh.over);
  }
  return groups;
}

const thingWords = x => `the ${x.kind} "${x.name}"`;
function byHand(t, fault) {
  const steps = [`Start the thing afresh${fault ? `, with the fault "${fault}" planted` : ''}`, `go to "${t.place}"`];
  for (const x of t.story?.steps ?? []) steps.push(fill(x.words, x.values));
  if (t.situation) steps.push(`bring about that ${fill(t.situation.words, t.situation.values)}${t.situation.thing ? ` (with ${thingWords(t.situation.thing)})` : ''}`);
  if (t.action) steps.push(`do this: ${t.thing.actor ? thingWords(t.thing.actor) : 'the whole thing'} ${fill(t.action.words, t.action.values)}`);
  steps.push('look');
  return steps.join(', ') + '.';
}
const expected = t => t.story ? t.story.sights.map(x => fill(x.words, x.values)).join('; ')
  : `${t.thing.asked ? thingWords(t.thing.asked) + ' ' : ''}${fill(t.promise.words, t.promise.values)}`;

const NOT_YET = "not tried yet: the run was stopped, or is still going, so this file isn't complete";
const rowOf = (t, a, fault) => ({ test: t.id, text: t.text, answer: a.answer, did: byHand(t, fault), expected: expected(t), saw: a.saw ?? expected(t), ms: a.ms, second: a.second,
  ...(t.story && { before: a.before ?? [], ...(a.proves && { proves: true }) }) });
// the sentences of the stories that proved themselves: what they expect wasn't so before their steps, and was afterwards
function provedThemselves(tests, answers) {
  const by = new Set(answers.filter(a => a.proves && a.answer === 'yes').map(a => a.test));
  return new Set(tests.filter(t => by.has(t.id)).flatMap(t => t.sentences));
}
const sorted = rows => [...rows].sort((a, b) => a.text < b.text ? -1 : 1);
const sayNo = a => say(`\nNO: ${a.text}\n  done:     ${a.did}\n  expected: ${a.expected}\n  seen:     ${a.saw}`);
const duration = ms => ms < 90000 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.round(ms / 60000)} min`;

// answers.json while a run goes on: every test is in it, and those not tried say so. It is written after
// each answer. When it is so big that writing takes long, it is written less often. "journal" gets every answer at once.
function keeper(ctx, tests, fault, before, journal) {
  const rows = new Map(tests.map(t => [t.id, rowOf(t, before.get(t.id) ?? { answer: "can't tell", saw: NOT_YET, ms: 0, second: null }, fault)]));
  let timer = null, wait = 0;
  const out = name => ctx.file(fault ? path.join('faulty', name) : name);
  const flush = () => {
    clearTimeout(timer); timer = null;
    const t0 = Date.now();
    write(out('answers.json'), sorted(rows.values()));
    const took = Date.now() - t0;
    wait = rows.size <= 500 && took < 50 ? 0 : took * 20;
  };
  const lines = () => write(out('lines.json'), linesAnswers(ctx, fault ? tests : readList(ctx), [...rows.values()]));
  flush(); lines();
  const forget = onStop(() => {
    flush(); lines();
    write(ctx.file('memory.json'), ctx.memory);
    say(`\nStopped. What was answered is in ${out('answers.json')}.${journal ? ' "run" with --on goes on from here.' : ''}`);
  });
  return {
    add(row) {
      rows.set(row.test, row);
      if (journal) journal(row);
      if (!wait) flush();
      else timer ??= setTimeout(flush, wait);
    },
    close() { clearTimeout(timer); forget(); },
  };
}

// Tries the groups and says how far it is. "before" are answers from a run that was stopped.
async function tried(ctx, groups, fault, { keep = false, show = false, what = '', before = new Map(), journal, ...hooks } = {}) {
  const began = Date.now();
  const all = groups.flat(), left = groups.map(g => g.filter(t => !before.has(t.id))).filter(g => g.length);
  const kept = keep ? keeper(ctx, all, fault, before, journal) : null;
  const { cost, lanes, start } = timing(ctx);
  // the "no"s of each group that still have to be tried once more, which is done one after another
  const groupOf = new Map(left.flatMap((g, i) => g.map(t => [t.id, i]))), doubts = left.map(() => new Set());
  let again = start + 3000, agains = 0;
  const costs = new Map(left.flatMap(g => g.map(t => [t.id, cost(g) / g.length])));
  const total = [...costs.values()].reduce((a, b) => a + b, 0);
  let done = before.size, no = [...before.values()].filter(a => a.answer === 'no').length, spent = 0;
  if (show && all.length) say(`Trying ${left.flat().length} test(s)${before.size ? `, after ${before.size} that were answered before` : ''}: about ${duration(total / lanes)}.`);
  const rest = () => {
    const untried = (total - spent) * (spent ? (Date.now() - began) / (spent / lanes) : 1);
    return Math.max((untried + doubts.reduce((a, d) => a + d.size, 0) * again) / lanes, ...doubts.map(d => d.size * again));
  };
  ctx.count = () => ({ tried: done, of: all.length, no, left: Math.round((rest() + (ctx.ahead ?? 0)) / 1000) });
  const progress = setInterval(() => say(`  ${what}${done} of ${all.length} tried, ${no} said "no", about ${duration(rest())} left.`), 5000);
  const got = await tryGroups(ctx.o.folder, left, {
    lanes: ctx.o.lanes, fault, ...hooks,
    doubt: t => doubts[groupOf.get(t.id)].add(t.id),
    retried: ms => { again = agains ? (again * agains + ms) / (agains + 1) : ms; agains++; },
    sure(t, a) {
      const row = rowOf(t, a, fault);
      done++; spent += costs.get(t.id) ?? 0;
      doubts[groupOf.get(t.id)].delete(t.id);
      if (a.answer === 'no') no++;
      if (!fault) {   // what a planted fault does is not remembered as the thing's own
        ctx.memory.ms[t.id] = a.ms;
        let changed = false;
        for (const [name, answer] of [['no', 'no'], ['unsure', "can't tell"]]) {
          const had = (ctx.memory[name] ??= []).includes(t.id);
          if (had === (a.answer === answer)) continue;
          ctx.memory[name] = had ? ctx.memory[name].filter(id => id !== t.id) : [...ctx.memory[name], t.id];
          changed = true;
        }
        if (changed) write(ctx.file('memory.json'), ctx.memory);
      }
      kept?.add(row);
      if (show && a.answer === 'no') sayNo(row);
    },
  });
  clearInterval(progress);
  ctx.count = null;
  ctx.sofar.tried += done; ctx.sofar.of += all.length; ctx.sofar.no += no;
  kept?.close();
  const answers = sorted(all.filter(t => before.has(t.id) || got.has(t.id)).map(t => rowOf(t, before.get(t.id) ?? got.get(t.id), fault)));
  return { answers, seconds: (Date.now() - began) / 1000 };
}

// a proof counts while a pack still brings the fault that was noticed
const isProven = (ctx, s) => !!s.proven?.some(f => f in ctx.P.all.faults);

function linesAnswers(ctx, tests, answers) {
  const sentences = readSentences(ctx);
  const byId = new Map(answers.map(a => [a.test, a.answer]));
  const untold = new Set((read(ctx.file('untold.json'), arrays) ?? []).map(u => `${u.file}\n${u.words}`));
  const rows = new Map(), itself = provedThemselves(tests, answers);
  // lines of which the sentences say only a part
  const parts = new Set(ctx.memory.part), turned = turnedOf(ctx);
  for (const [key, t] of turned) if (t.sentences.length && t.why) {
    const src = sources(ctx).find(x => key.startsWith(`${x.full}\n`));
    if (src) parts.add(`${src.file}\n${key.slice(src.full.length + 1)}`);
  }
  for (const src of sources(ctx)) for (const l of linesOf(fs.readFileSync(src.full, 'utf8'))) {
    const key = `${src.file}\n${l.words}`;
    const here = sentences.filter(s => `${s.file}\n${s.words}` === key);
    if ((!src.pack || here.length) && !rows.has(key)) rows.set(key, { file: src.file, line: l.line, words: l.words, here });
  }
  return [...rows].map(([key, { here, ...row }]) => {
    const ids = new Set(here.map(s => s.id));
    const mine = tests.filter(t => t.sentences.some(s => ids.has(s)));
    const got = mine.map(t => byId.get(t.id));
    const count = x => got.filter(a => a === x).length;
    const yes = count('yes'), no = count('no'), unknown = got.length - yes - no;
    const proven = here.filter(s => mine.some(t => t.sentences.includes(s.id))).every(s => isProven(ctx, s) || itself.has(s.id));
    // a sentence of the line that has no test leaves a part of the line untried
    const lacking = here.some(s => {
      const p = parse(s.text, ctx.P.voc);
      return p && !p.not && !p.never && !mine.some(t => t.sentences.includes(s.id));
    });
    const part = parts.has(key) && here.length > 0;
    const answer = no ? 'no'
      : !got.length || got.every(a => a === undefined) || untold.has(key) || lacking ? 'untried'
      : unknown ? "can't tell" : proven && !part ? 'yes' : 'not proven';
    return { ...row, answer, yes, no, unknown, ...(part && { part }) };
  });
}

function code(answers) {
  if (answers.some(a => a.answer === 'no')) return 1;
  if (!answers.length || answers.some(a => a.answer !== 'yes')) return 2;
  return 0;
}

function record(ctx, lines, suiteSeconds, answers, extra = {}) {
  const runs = read(ctx.file('runs.json'), arrays) ?? [];
  const tests = readList(ctx);
  const withTest = new Set(tests.flatMap(t => t.sentences));
  const lineKeys = new Set(readSentences(ctx).filter(s => withTest.has(s.id)).map(s => `${s.file}\n${s.words}`));
  const f = ctx.memory.faults;
  runs.push({
    when: new Date().toISOString(), step: ctx.o.step, ...extra,
    lines: lines.length, linesWithTest: lineKeys.size,
    faults: Object.keys(ctx.P.all.faults).length, faultsNoticed: f ? f.noticed : null,
    changedOnSecondTry: answers.filter(a => a.second && a.second !== 'no').length,
    seconds: suiteSeconds,
  });
  write(ctx.file('runs.json'), runs);
  say('\nThis run and those before:');
  say('  when                 step     lines with a test  faults noticed  changed on 2nd try  seconds');
  for (const r of runs.slice(-6)) say(`  ${r.when.slice(0, 19).replace('T', ' ')}  ${r.step.padEnd(8)} ${`${r.linesWithTest} of ${r.lines}`.padEnd(18)} ${(r.faultsNoticed === null ? `- of ${r.faults}` : `${r.faultsNoticed} of ${r.faults}`).padEnd(15)} ${String(r.changedOnSecondTry).padEnd(19)} ${Object.entries(r.seconds).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')}${r.fault ? `  (fault ${r.fault})` : ''}${r.only ? `  (only "${r.only}")` : ''}`);
}

// What was seen, apart from names and values.
function shapeOf(tests) {
  const known = new Set();
  for (const t of tests) {
    for (const x of [t.thing?.actor, t.thing?.asked, t.situation?.thing]) if (x) known.add(x.name);
    for (const x of [...t.story?.steps ?? [], ...t.story?.sights ?? []]) for (const v of x.values) known.add(v);
    for (const x of [t.situation, t.action, t.promise]) for (const v of x?.values ?? []) known.add(v);
    known.add(t.place);
  }
  const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const words = [...known].filter(Boolean).sort((a, b) => b.length - a.length).map(escape);
  const names = words.length ? new RegExp(`(?<![\\p{L}\\p{N}_])(?:${words.join('|')})(?![\\p{L}\\p{N}_])`, 'gu') : null;
  return saw => {
    let s = saw.replace(/"[^"]*"/g, '_');
    if (names) s = s.replace(names, '_');
    return s.replace(/\d+(?:\.\d+)?/g, '_').replace(/_(?:(?:, | and | )_)+/g, '_');
  };
}

// by hand: the fewer things to bring about and to do, and the less to type, the easier
const effort = t => [t.situation ? 1 : 0, t.story?.steps.length ?? (t.action ? 1 : 0),
  [...t.situation?.values ?? [], ...t.action?.values ?? [], ...t.story?.steps.flatMap(x => x.values) ?? []].join('').length, t.text.length];
const easier = (a, b) => { const x = effort(a), y = effort(b), i = x.findIndex((v, k) => v !== y[k]); return i < 0 ? 0 : x[i] - y[i]; };

// The "no"s with the same sentence and the same thing seen are told together.
function together(answers, tests) {
  const byId = new Map(tests.map(t => [t.id, t])), shape = shapeOf(tests), groups = new Map();
  for (const a of answers) {
    const key = `${byId.get(a.test).sentences.join()}\n${shape(a.saw)}`;
    groups.set(key, [...(groups.get(key) ?? []), a]);
  }
  return [...groups.values()].map(g => g.sort((a, b) => easier(byId.get(a.test), byId.get(b.test)))).sort((a, b) => b.length - a.length);
}

function tell(answers, lines, tests) {
  for (const a of answers.filter(a => a.answer === "can't tell")) {
    say(`\nCAN'T TELL: ${a.text}`);
    say(`  done:     ${a.did}\n  expected: ${a.expected}\n  seen:     ${a.saw}`);
  }
  const causes = together(answers.filter(a => a.answer === 'no'), tests);
  if (causes.length) say(`\nWhat said "no", told together: ${causes.length} kind(s).`);
  for (const g of causes) {
    const [a, ...more] = g;
    say(`\n${g.length} x NO, seen: ${a.saw}`);
    say(`  ${a.text}\n    done:     ${a.did}\n    expected: ${a.expected}`);
    for (const b of more.slice(0, 4)) say(`  ${b.text}`);
    if (g.length > 5) say(`  (and ${g.length - 5} more, all in answers.json)`);
  }
  const n = x => answers.filter(a => a.answer === x).length;
  say(`\nTests tried: ${answers.length}. yes ${n('yes')}, no ${n('no')}, can't tell ${n("can't tell")}.`);
  const counts = ['yes', 'no', "can't tell", 'not proven', 'untried'].map(x => `${x} ${lines.filter(l => l.answer === x).length}`);
  say(`Lines: ${counts.join(', ')}.`);
  for (const l of lines.filter(l => l.answer !== 'untried')) say(`  ${l.answer.padEnd(10)} ${l.file}:${l.line} (${l.yes} yes, ${l.no} no, ${l.unknown} unknown)  ${l.words.slice(0, 100)}`);
}

// The journal of a run: what was asked for, and then one answer on each line. It goes when the run is done.
function readJournal(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return undefined; throw new Cannot(`${file} can't be read: ${e.message}`); }
  const rows = text.split('\n').slice(0, -1);   // a row that was cut off as it was written doesn't count
  try {
    const [head, ...answers] = rows.map(r => JSON.parse(r));
    if (!head?.run) throw new Error('it has no first row');
    return { head: head.run, answers };
  } catch (e) { throw new Cannot(`${file} is damaged and was left as it is: ${e.message}`); }
}

async function run(ctx, suite) {
  const { o, file, memory } = ctx;
  const going = file('going.jsonl');
  let old;
  if (o.on) {
    old = readJournal(going);
    if (!old) throw new Cannot("There is no run that was stopped, so there is nothing to go on with.");
    for (const [flag, was] of [['suite', old.head.suite], ['fault', old.head.fault], ['only', old.head.only]]) {
      if (o[flag] !== undefined && o[flag] !== was) throw new Cannot(`The run that was stopped had --${flag} ${was ?? 'not at all'}, so --on can't go on with ${o[flag]}.`);
      o[flag] = was;
    }
    suite = old.head.suite;
    if (o.fault && !(o.fault in ctx.P.all.faults)) throw new Cannot(`No pack has the fault "${o.fault}" any more.`);
    if (!readList(ctx) || !readSentences(ctx)) throw new Cannot('What the run that was stopped was made from is gone.');
  } else if (fs.existsSync(going)) say('A run before this one was stopped. This one starts from the beginning, not with --on.');
  suite ??= 'whole';
  let tests = readList(ctx), planted = null, groups;
  if (o.fault) {   // the list is made afresh from the faulty copy
    const { use } = usable(ctx, readSentences(ctx), { quiet: true });
    planted = await faulty(ctx, use, await lookAt(ctx, use), tests, o.fault);
    tests = planted.list;
    const quick = suite === 'quick' && !old && quickOf(ctx, tests, grouped(tests, ctx.P.voc));
    if (quick?.over) say(quick.over);
    groups = suite === 'each' ? tests.map(t => [t]) : quick ? quick.groups : grouped(tests, ctx.P.voc);
    write(file(path.join('faulty', 'list.json')), tests);
    for (const g of planted.gone) say(`Gone with the fault: ${g}`);
    for (const u of planted.unreached) say(`couldn't reach ${u}`);
  } else groups = old && suite === 'quick' ? grouped(tests, ctx.P.voc) : await groupsFor(ctx, suite, tests);
  // the quick suite that was stopped is gone on with as it was
  if (old && suite === 'quick') {
    const ids = new Set(old.head.ids);
    groups = grouped(tests, ctx.P.voc).map(g => g.filter(t => ids.has(t.id))).filter(g => g.length);
  }
  if (o.only !== undefined) {
    groups = groups.map(g => g.filter(t => t.text.includes(o.only))).filter(g => g.length);
    if (!groups.length) throw new Cannot(`No test in "${suite}" has "${o.only}" in it.`);
  }
  const ids = new Set(groups.flat().map(t => t.id));
  const before = new Map((old?.answers ?? []).filter(a => ids.has(a.test)).map(a => [a.test, a]));
  // written whole first, with what is there already, and then added to
  // what the answers are about to be taken from: kept with a run that is gone on with
  const same = old ? old.head.same : sameness(ctx, readList(ctx));
  const head = { suite, fault: o.fault, only: o.only, ids: [...ids], same };
  if (!o.fault) { delete memory.whole; write(file('memory.json'), memory); }
  write(going, [{ run: head }, ...before.values()].map(r => JSON.stringify(r) + '\n').join(''));
  const fd = fs.openSync(going, 'a');
  const journal = a => {
    fs.writeSync(fd, JSON.stringify({ test: a.test, answer: a.answer, saw: a.saw, ms: a.ms, second: a.second, before: a.before, proves: a.proves }) + '\n');
    fs.fsyncSync(fd);
  };
  const { answers, seconds } = await tried(ctx, groups, o.fault, { keep: true, show: true, before, journal });
  fs.closeSync(fd);
  const lines = linesAnswers(ctx, tests, answers);
  const out = name => file(o.fault ? path.join('faulty', name) : name);
  write(out('answers.json'), answers);
  write(out('lines.json'), lines);
  if (!o.fault) wholeTried(ctx, answers, same);
  fs.rmSync(going);
  if (!o.fault) for (const name of ['no', 'unsure']) memory[name] = (memory[name] ?? []).filter(id => tests.some(t => t.id === id));
  tell(answers, lines, tests);
  if (memory.never) say(`Left out, as it is never to be done: ${memory.never} test(s).`);
  readList(ctx);
  for (const s of ctx.heldStories) say(`Never to be done now, so this story wasn't: ${s}`);
  const unreached = read(file('changes.json'))?.unreached ?? [];
  for (const u of unreached) say(`couldn't reach ${u}`);
  record(ctx, lines, { [suite]: seconds }, answers, { ...(o.fault && { fault: o.fault }), ...(o.only !== undefined && { only: o.only }) });
  const c = code(answers);
  return c === 0 && (unreached.length || planted?.gone.length || planted?.unreached.length) ? 2 : c;
}

// Two rounds: first one group for each sentence, so that the second knows what has noticed already.
function firstOfEach(groups) {
  const seen = new Set(), first = [], rest = [];
  for (const g of groups) {
    const adds = g.some(t => t.sentences.some(s => !seen.has(s)));
    for (const t of g) t.sentences.forEach(s => seen.add(s));
    (adds ? first : rest).push(g);
  }
  return [first, rest];
}

// changes when a pack does, so that what was tried with its old code counts no more
function stampOf(P) {
  const files = dir => fs.readdirSync(dir, { withFileTypes: true }).filter(e => !e.name.startsWith('.') && e.name !== 'node_modules')
    .sort((a, b) => a.name < b.name ? -1 : 1).flatMap(e => e.isDirectory() ? files(path.join(dir, e.name)) : e.isFile() ? [path.join(dir, e.name)] : []);
  return idOf(P.packs.flatMap(p => files(path.dirname(p.md))).map(f => `${path.basename(f)}\n${fs.readFileSync(f, 'utf8')}`).join('\n'));
}

// The files of the project: those in its folder, and those that "project" in verify.json names.
function projectFiles({ o, config }) {
  const roots = new Set([o.folder]);
  const named = x => {
    if (x && typeof x === 'object') Object.values(x).forEach(named);
    else if (typeof x === 'string' && x) for (const from of [o.folder, process.cwd()]) {
      const full = path.resolve(from, x);
      // not the whole computer, or all of somebody's home
      if (fs.existsSync(full) && !`${os.homedir()}${path.sep}`.startsWith(path.join(full, path.sep))) roots.add(full);
    }
  };
  named(config.project);
  const out = [];
  const visit = full => {
    if (out.length > 5000 || full === o.out) return;
    let stat;
    try { stat = fs.statSync(full); } catch { return; }
    if (stat.isFile()) {
      out.push([full, stat.size > 2e6 ? `${stat.size} ${stat.mtimeMs}` : crypto.createHash('sha1').update(fs.readFileSync(full)).digest('hex')]);
    } else if (stat.isDirectory()) for (const e of fs.readdirSync(full, { withFileTypes: true }))
      if (!e.name.startsWith('.') && !['node_modules', '__pycache__'].includes(e.name) && !e.isSymbolicLink()) visit(path.join(full, e.name));
  };
  [...roots].sort().forEach(visit);
  return out.length > 5000 ? null : out.sort();
}

// Changes when the list, the sentences, the project or a pack does. null where nobody can tell.
function sameness(ctx, tests) {
  const files = projectFiles(ctx);
  return files && idOf(JSON.stringify([tests.map(t => t.id).sort(), readSentences(ctx).map(s => [s.id, s.text]),
    stampOf(ctx.P), ctx.config.project ?? null, files]));
}

// Remembers that answers.json has every test of the list, tried without a fault, and from what.
function wholeTried(ctx, answers, same) {
  const tests = readList(ctx), have = new Set(answers.map(a => a.test));
  if (same && tests.length === have.size && tests.every(t => have.has(t.id)) && same === sameness(ctx, tests)) ctx.memory.whole = same;
  else delete ctx.memory.whole;
  write(ctx.file('memory.json'), ctx.memory);
}

// The answers that faulty ones are held against: those that are there, if nothing has changed since the
// whole suite was tried, or else from trying it now. answers.json that is there isn't written over before
// all of it has been tried.
async function withoutFault(ctx, tests) {
  const file = ctx.file('answers.json'), same = sameness(ctx, tests);
  const have = read(file, arrays);
  if (have && same && ctx.memory.whole === same && have.length === tests.length && tests.every(t => have.some(a => a.test === t.id))) {
    say('The whole suite has been tried, and nothing has changed since, so those answers are taken.');
    return { answers: have, seconds: have.reduce((a, x) => a + x.ms, 0) / ctx.o.lanes / 1000, taken: true };
  }
  delete ctx.memory.whole;
  write(ctx.file('memory.json'), ctx.memory);
  const got = await tried(ctx, await groupsFor(ctx, 'whole', tests), undefined, { keep: !have, show: true });
  write(file, got.answers);
  wholeTried(ctx, got.answers, same);
  return got;
}

async function faults(ctx) {
  const { o, file, P, memory } = ctx;
  const tests = readList(ctx);
  const clean = await withoutFault(ctx, tests);
  const itself = provedThemselves(tests, clean.answers);
  const saidNo = new Set(clean.answers.filter(a => a.answer === 'no').map(a => a.test));
  const { use } = usable(ctx, readSentences(ctx), { quiet: true });
  const base = await lookAt(ctx, use);
  if (base.failed && Object.keys(P.all.faults).length) say(`What is there couldn't be found, so nobody can tell what a fault takes away: ${base.failed}`);
  const all = [...clean.answers];
  let seconds = clean.taken ? 0 : clean.seconds;
  // With --new a fault is planted only for sentences that have no proof yet, and only with their tests that
  // haven't been tried with it. What the faults before have found is kept.
  const stamp = stampOf(P);
  const before = o.new ? read(file('faults.json'), arrays) ?? [] : [];
  const seenWith = o.new && memory.tried?.stamp === stamp ? { ...memory.tried.faults } : {};
  const out = new Map(before.filter(f => f.fault in P.all.faults).map(f => [f.fault, f]));
  const keepOut = () => write(file('faults.json'), Object.keys(P.all.faults).filter(f => out.has(f)).map(f => out.get(f)));
  const proofs = new Map(readSentences(ctx).map(s => [s.id, o.new ? (s.proven ?? []).filter(f => f in P.all.faults) : []]));
  const keepProofs = () => {
    const sentences = readSentences(ctx);
    for (const s of sentences) s.proven = proofs.get(s.id) ?? [];
    write(file('sentences.json'), sentences);
    memory.tried = { stamp, faults: seenWith };
    write(file('memory.json'), memory);
  };
  const positive = use.filter(s => !s.parsed.not && !s.parsed.never).map(s => s.id);
  // a sentence that is new, with a test that has noticed a fault before, has noticed it with that test
  if (o.new && memory.tried?.stamp === stamp) for (const f of out.values()) {
    const noticed = new Set(f.noticed.filter(text => !saidNo.has(idOf(text))));
    for (const t of tests) if (noticed.has(t.text)) for (const id of t.sentences)
      if (proofs.has(id) && !proofs.get(id).includes(f.fault)) proofs.get(id).push(f.fault);
  }
  const wanted = fault => {
    const seen = new Set(seenWith[fault]);
    return new Set(positive.filter(id => {
      if (proofs.get(id)?.length || itself.has(id)) return false;
      const mine = tests.filter(t => t.sentences.includes(id));
      // one that has no test yet may get one from what the fault brings
      return mine.length ? mine.some(t => !saidNo.has(t.id) && !seen.has(t.id)) : !seen.has(`sentence ${id}`);
    }));
  };
  // A test that the list has only in a later place comes forward when a fault takes the first. It is tried
  // without the fault first, as what says no there already can't notice it.
  const everyText = new Set(base.failed ? [] : listOf(use, base.world, P.voc, { everywhere: true }).list.map(t => t.text));
  const ofList = new Set(tests.map(t => t.text)), triedClean = new Set();
  const planned = Object.entries(P.all.faults);
  const started = Date.now();
  for (const [i, [fault, what]] of planned.entries()) {
    const want = o.new ? wanted(fault) : null;
    if (want && !want.size) { say(`Fault "${fault}" isn't planted: no sentence without a proof could notice it that hasn't been tried with it.`); continue; }
    const began = Date.now();
    // for going.json: the faults that are still to come, as long as those before took
    ctx.ahead = (planned.length - i - 1) * (i ? (began - started) / i : clean.seconds * 1000);
    const planted = await faulty(ctx, use, base, tests, fault);
    const noticing = new Set();   // sentences that have said no with this fault
    // what says no without the fault can't notice it
    const answers = [];
    const moved = planted.list.filter(t => everyText.has(t.text) && !ofList.has(t.text) && !triedClean.has(t.id));
    if (moved.length) {
      const first = await tried(ctx, grouped(moved, P.voc));
      for (const a of first.answers) { triedClean.add(a.test); if (a.answer === 'no') saidNo.add(a.test); }
    }
    const seen = new Set(seenWith[fault]);
    const could = planted.list.filter(t => !saidNo.has(t.id) && (!want || !seen.has(t.id) && t.sentences.some(s => want.has(s))));
    for (const groups of firstOfEach(grouped(could, P.voc))) {
      const round = await tried(ctx, groups, fault, {
        what: `with the fault "${fault}": `,
        skip: t => t.sentences.every(s => noticing.has(s) || want && !want.has(s)),
        no: t => t.sentences.forEach(s => noticing.add(s)),
      });
      answers.push(...round.answers);
    }
    answers.sort((a, b) => a.text < b.text ? -1 : 1);
    write(file(path.join('faulty', 'list.json')), planted.list);
    write(file(path.join('faulty', 'answers.json')), answers);
    seconds += (Date.now() - began) / 1000;
    const noticed = answers.filter(a => a.answer === 'no').map(a => a.text);
    const earlier = (out.get(fault)?.noticed ?? []).filter(text => !saidNo.has(idOf(text)) && !noticed.includes(text));
    out.set(fault, { fault, noticed: [...earlier, ...noticed].sort(), gone: planted.gone });
    all.push(...answers);
    const how = [noticed.length && `by ${noticed.length} test(s) that said no`, planted.gone.length && `by ${planted.gone.length} thing(s) gone`].filter(Boolean);
    say(`Fault "${fault}" (${what}): ${how.length ? `noticed ${how.join(' and ')}` : earlier.length ? 'noticed before, and by nothing new' : 'NOT noticed'}.`);
    for (const text of noticed.slice(0, 5)) say(`    no:   ${text}`);
    for (const g of planted.gone.slice(0, 5)) say(`    gone: ${g}`);
    for (const u of planted.unreached) say(`    couldn't reach ${u}`);
    keepOut();   // kept at once, and the proofs with it
    for (const id of noticing) if (proofs.has(id) && !proofs.get(id).includes(fault)) proofs.get(id).push(fault);
    // where the faulty copy couldn't be looked at, it counts as not tried
    if (!planted.failed) seenWith[fault] = [...new Set([...seen, ...answers.map(a => a.test), ...[...want ?? positive].map(id => `sentence ${id}`)])];
    if (o.new) keepProofs();
  }
  ctx.ahead = 0;
  if (!planned.length) say('No pack brings a fault that could be planted.');
  keepOut();
  keepProofs();
  const missed = [...out.values()].filter(f => !f.noticed.length && !f.gone.length).length;
  memory.faults = { noticed: out.size - missed };
  const lines = linesAnswers(ctx, tests, clean.answers);
  write(file('lines.json'), lines);
  await suites(ctx);   // quick has a test for each fault that was noticed
  tell(clean.answers, lines, tests);
  record(ctx, lines, { ...(!clean.taken && { whole: clean.seconds }), 'all faults': seconds }, all);
  const c = code(clean.answers);
  return c === 0 && missed ? 2 : c;
}

async function compare(ctx) {
  const tests = readList(ctx);
  const whole = await tried(ctx, await groupsFor(ctx, 'whole', tests), undefined, { keep: true, what: 'whole: ' });
  const each = await tried(ctx, await groupsFor(ctx, 'each', tests), undefined, { keep: true, show: true, what: 'each: ' });
  const other = new Map(each.answers.map(a => [a.test, a]));
  const differ = whole.answers.filter(a => a.answer !== other.get(a.test).answer);
  for (const a of differ) say(`DIFFER: ${a.text}\n  in the suite: ${a.answer} (${a.saw})\n  by itself:    ${other.get(a.test).answer} (${other.get(a.test).saw})`);
  say(differ.length ? `They differ in ${differ.length} of ${tests.length} tests. The suite is taken to be wrong.` : `"whole" and "each" give the same answer to all ${tests.length} tests.`);
  const lines = linesAnswers(ctx, tests, each.answers);
  write(ctx.file('answers.json'), each.answers);
  write(ctx.file('lines.json'), lines);
  wholeTried(ctx, each.answers, differ.length ? null : sameness(ctx, tests));
  record(ctx, lines, { whole: whole.seconds, each: each.seconds }, [...whole.answers, ...each.answers]);
  return differ.length ? 1 : code(each.answers);
}
