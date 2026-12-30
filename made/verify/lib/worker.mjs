// Starts of the thing, in a process of their own, so that what hangs or crashes ends alone.
import { ChildProcess } from 'node:child_process';
import { projectOf, loadPacks } from './packs.mjs';
import { keyOf, fill, handed, STEP_SECONDS } from './form.mjs';

const THING_MS = 10000, PROMISE_MS = 3000, CALL_MS = 20000, START_MS = 60000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const send = m => { if (process.connected) process.send(m); };
const why = e => e?.message ?? String(e);
// A program that leads a group of its own is named at once, so that it can be ended with all in it.
const spawned = ChildProcess.prototype.spawn;
ChildProcess.prototype.spawn = function (options) {
  const out = spawned.call(this, options);
  if (options?.detached && this.pid) send({ spawned: this.pid });
  return out;
};
let dirty = false;   // something hung or failed here, so this process isn't used again

// "grace" is waited on top, without being said
async function limited(what, fn, ms = CALL_MS, grace = 0) {
  send({ step: what, ms: ms + grace });
  let timer;
  try {
    return await Promise.race([Promise.resolve().then(fn), new Promise((_, no) => {
      timer = setTimeout(() => no(new Error(`${what} didn't end within ${ms / 1000} s`)), ms + grace);
    })]);
  } catch (e) { dirty = true; throw e; }
  finally { clearTimeout(timer); }
}

// find, with two of the same name told apart as NAME and NAME (2)
async function findAll(P, at, kind) {
  const found = await limited(`finding every ${kind}`, () => P.all.kinds[kind].find(at));
  const seen = new Set(), out = new Map();
  for (const thing of found) {
    let name = String(thing.name), n = 1;
    while (seen.has(name)) name = `${thing.name} (${++n})`;
    seen.add(name); out.set(name, thing);
  }
  return out;
}

// What is in one place. A survey without a place also tells which places there are, and looks at the first.
async function survey(P, at, wanted) {
  let place = wanted;
  if (place === null) {
    const places = P.places ? await limited('asking for the places', () => P.places.places(at)) : ['here'];
    send({ places });
    place = places[0];
    if (place === undefined) return { world: [], unreached: [] };
  }
  const t0 = Date.now(), unreached = [];
  try { if (P.places) await limited(`going to ${place}`, () => P.places.go(at, place), START_MS); }
  catch (e) { return { world: [], unreached: [`the place "${place}": ${why(e)}`] }; }
  const things = {};
  for (const kind of P.voc.kinds) {
    try { things[kind] = [...(await findAll(P, at, kind)).keys()]; }
    catch (e) { unreached.push(`every ${kind} at ${place}: ${why(e)}`); }
  }
  const unfit = { situations: [], actions: [], promises: [] };
  for (const [what, out] of Object.entries(unfit)) for (const x of P.all[what].values()) {
    if (!x.self.fits) continue;
    // when it can't be asked, the tests stay, and that is told
    try { if (await limited(`asking whether "${x.words}" fits`, () => x.self.fits(at)) === false) out.push(keyOf(x)); }
    catch (e) { unreached.push(`whether "${x.words}" fits at ${place}: ${why(e)}`); }
  }
  return { world: [{ place, things, unfit, ms: Date.now() - t0 }], unreached };
}

// A story: every sight before the first step, the steps in their order, and then every sight.
async function tryStory(P, at, test) {
  const t0 = Date.now(), before = [];
  let proves = false;
  const done = (answer, saw) => send({ answer: { test: test.id, answer, saw, ms: Date.now() - t0, before, ...(answer === 'yes' && proves && { proves }) } });
  if (P.places) await limited(`going to ${test.place}`, () => P.places.go(at, test.place), START_MS);

  const sights = test.story.sights.map(x => ({ text: fill(x.words, x.values), values: handed(x), self: P.all.sights.get(x.words).self }));
  // true, or what was seen in place of it; a sight that throws tells nothing
  const look = async s => {
    try {
      const seen = await limited(`looking whether ${s.text}`, () => s.self.seen(at, ...s.values));
      return seen === true ? true : { answer: 'no', saw: String(seen) };
    } catch (e) { return { answer: "can't tell", saw: `looking failed: ${why(e)}` }; }
  };
  for (const s of sights) {
    const seen = await look(s);
    if (seen === true) before.push(s.text);
    else if (seen.answer === 'no') proves = true;   // it wasn't so, so the steps can make the difference
  }
  for (const x of test.story.steps) {
    const text = fill(x.words, x.values), step = P.all.steps.get(x.words).self;
    // a step that waits as long as it may still has to come back, so a moment more is given
    try { await limited(`doing ${text}`, () => step.do(at, ...handed(x)), STEP_SECONDS * 1000, 500); }
    catch (e) { return done("can't tell", `the step ${text} can't be done: ${why(e)}`); }
  }
  // Each is waited for like a promise. Those that say that something isn't there, or is still as it was,
  // come after the others, and are asked again a second later.
  const failed = [];
  for (const still of [false, true]) {
    const open = new Map(sights.filter(s => (s.self.still === true) === still).map(s => [s, { again: null }]));
    const until = Date.now() + PROMISE_MS;
    while (open.size) {
      for (const [s, state] of open) {
        if (state.again && Date.now() < state.again) continue;
        const late = Date.now() >= until, seen = await look(s);
        if (seen === true && still && !state.again) { state.again = Date.now() + 1000; continue; }
        if (seen !== true && !state.again && !late) continue;
        if (seen !== true) failed.push({ ...seen, text: s.text });
        open.delete(s);
      }
      if (open.size) { send({ step: 'waiting for a sight' }); await sleep(50); }
    }
  }
  const worst = failed.some(f => f.answer === 'no') ? 'no' : failed.length ? "can't tell" : 'yes';
  done(worst, failed.length ? failed.map(f => `${f.text}: ${f.saw}`).join('; ') : null);
}

async function tryGroup(P, at, tests) {
  if (tests[0].story) return tryStory(P, at, tests[0]);   // a story has a start of its own
  const t0 = Date.now();
  const answer = (t, answer, saw) => { t.done = true; send({ answer: { test: t.id, answer, saw, ms: Date.now() - t0 } }); };
  const first = tests[0];
  if (P.places) await limited(`going to ${first.place}`, () => P.places.go(at, first.place), START_MS);

  const found = new Map();
  const thing = async x => {
    if (!x) return null;
    const key = `${x.kind}|${x.name}`;
    if (!found.has(key)) found.set(key, (async () => {
      const until = Date.now() + THING_MS;
      let last;
      for (;;) {
        try { const all = await findAll(P, at, x.kind); if (all.has(x.name)) return all.get(x.name); }
        catch (e) { last = why(e); }
        if (Date.now() > until) throw (dirty = true, new Error(`the ${x.kind} "${x.name}" wasn't found within ${THING_MS / 1000} s${last ? ` (${last})` : ''}`));
        send({ step: 'waiting for a thing' });
        await sleep(50);
      }
    })());
    return found.get(key);
  };

  const { situation, action } = first;
  const actor = await thing(first.thing.actor);
  const sitThing = await thing(situation?.thing);
  const asked = new Map();
  for (const t of tests) {
    try { asked.set(t, await thing(t.thing.asked)); }
    catch (e) { answer(t, "can't tell", why(e)); }
  }
  if (tests.every(t => t.done)) return;
  if (situation) {
    const s = P.all.situations.get(`${situation.of ?? ''}|${situation.words}`);
    await limited(`making "${situation.words}"`, () => s.self.make(at, sitThing, ...situation.values));
  }
  const promise = t => P.all.promises.get(`${t.promise.of ?? ''}|${t.promise.words}`).self;
  const before = new Map();
  for (const t of tests) {
    if (t.done || !promise(t).before) continue;
    try { before.set(t, await limited(`looking before, for ${t.id}`, () => promise(t).before(at, asked.get(t), ...t.promise.values))); }
    catch (e) { answer(t, "can't tell", `looking before failed: ${why(e)}`); }
  }
  if (tests.every(t => t.done)) return;
  if (action) {
    const a = P.all.actions.get(`${action.of ?? ''}|${action.words}`);
    await limited(`doing "${action.words}"`, () => a.self.do(at, actor, ...action.values));
  }
  // What changes something when asked is asked after all that only looks.
  const looking = tests.filter(t => promise(t).looks === true);
  for (const batch of [looking, ...tests.filter(t => !looking.includes(t)).map(t => [t])]) {
    // All that isn't kept yet is asked in turns, so that one waiting doesn't keep the others waiting.
    const until = Date.now() + PROMISE_MS, last = new Map();
    while (!batch.every(t => t.done)) {
      for (const t of batch) {
        if (t.done) continue;
        const late = Date.now() >= until;   // every one is looked at once more when the time is up
        try {
          const kept = await limited(`asking for ${t.id}`, () => promise(t).kept(at, asked.get(t), before.get(t), ...t.promise.values));
          if (kept === true) answer(t, 'yes', null);
          else last.set(t, { answer: 'no', saw: String(kept) });
        } catch (e) { last.set(t, { answer: "can't tell", saw: `asking failed: ${why(e)}` }); }
        if (late && !t.done) answer(t, last.get(t).answer, last.get(t).saw);
      }
      if (!batch.every(t => t.done)) await sleep(50);
    }
  }
}

let P, config, ready, prepared = false;

async function timed(name, what, fn, ms) {
  const t0 = Date.now(), out = await limited(what, fn, ms);
  send({ time: { [name]: Date.now() - t0 } });
  return out;
}

process.on('message', async job => {
  if (job.finish) {
    try { if (prepared && P.start.finish) await limited('finishing', () => P.start.finish(ready)); } catch {}
    return send({ done: 'end' });   // the command ends this process, with all that it started
  }
  let at, started = false;
  try {
    config ??= projectOf(job.folder);
    P ??= await loadPacks(job.folder, config);
    if (P.start.prepare && !prepared) {
      ready = await timed('prepare', 'preparing', () => P.start.prepare(config.project), START_MS);
      prepared = true;
    }
    at = await timed('start', 'starting', () => P.start.start(config.project, { fault: job.fault, ready }), START_MS);
    started = true;
    send({ started: true });
    if (job.survey) send({ world: await survey(P, at, job.place) });
    else await tryGroup(P, at, job.tests);
  } catch (e) {
    dirty = true;
    send({ failed: why(e) });
  }
  if (started) { try { await timed('stop', 'stopping', () => P.start.stop(at)); } catch (e) { send({ note: `stopping failed: ${why(e)}` }); } }
  send({ done: P?.start.prepare && !dirty ? 'keep' : prepared ? 'retire' : 'end' });
});
// If the command itself is gone, the guard ends this worker and all that it started. Should the guard be
// gone as well, the worker ends its own group a little later.
process.on('disconnect', () => setTimeout(() => { try { process.kill(-process.pid, 'SIGKILL'); } catch {} process.exit(1); }, 3000));
