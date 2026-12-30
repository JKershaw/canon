// The form of sentences, the lines of a page, and every test that follows from them.
import { idOf } from './files.mjs';

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// WORDS with places for values ("{NAME}") become a pattern; any text in quotes stands there.
const pattern = words => words.split(/"\{[^}"]*\}"/).map(escape).join('"([^"]*)"');
// a name that ends with … stands for every name that begins like that
export const nameFits = (wanted, name) => wanted.endsWith('…') ? name.startsWith(wanted.slice(0, -1)) : name === wanted;
export const hasValues = words => /"\{[^}"]*\}"/.test(words);
export const fill = (words, values) => { let i = 0; return words.replace(/"\{[^}"]*\}"/g, () => `"${values[i++]}"`); };

function matchWhole(words, text) {
  const m = new RegExp(`^${pattern(words)}$`).exec(text);
  return m && { words, values: m.slice(1) };
}

// where a text first has "mark" outside double quotes, or -1
function outsideQuotes(text, mark, from = 0) {
  let quote = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') quote = !quote;
    else if (!quote && i >= from && text.slice(i, i + mark.length).toLowerCase() === mark) return i;
  }
  return -1;
}
const apart = text => {
  const i = outsideQuotes(text, ';');
  return i < 0 ? [text.trim()] : [text.slice(0, i).trim(), ...apart(text.slice(i + 1))];
};

// "STEP; STEP. Then SIGHT; SIGHT" of a story, or null when a part isn't in the words of the packs
function storyOf(text, voc) {
  const then = outsideQuotes(text, '. then ');
  if (then < 0) return null;
  const match = (part, list) => { for (const x of list ?? []) { const m = matchWhole(x.words, part); if (m) return m; } return null; };
  const steps = apart(text.slice(0, then)).map(p => match(p, voc.steps));
  const sights = apart(text.slice(then + '. then '.length)).map(p => match(p, voc.sights));
  return steps.every(Boolean) && sights.every(Boolean) ? { steps, sights } : null;
}

// How long a step of a story may take, and so the longest that one can wait.
export const STEP_SECONDS = 40;
// The longest that a step of this story says it waits, in seconds, when that is more than a step may take; else
// null. A step waits when its words say "wait" and have a number of seconds or minutes, as in
// 'wait "{SECONDS}" seconds'. What isn't a number is for the step itself to say.
function overlong(story) {
  let most = null;
  for (const { words, values } of story.steps) {
    if (!/\bwait/i.test(words)) continue;
    [...words.matchAll(/"\{[^}"]*\}"(\s+(second|minute)s?\b)?/gi)].forEach((m, i) => {
      const seconds = Number(values[i]) * (m[2]?.toLowerCase() === 'minute' ? 60 : 1);
      if (m[2] && seconds > STEP_SECONDS && !(seconds <= most)) most = seconds;
    });
  }
  return most;
}

// what a step or a sight is handed: "\n" inside the quotes is a new row
export const handed = x => x.values.map(v => v.replace(/\\n/g, '\n'));

// the value that stands where the words have "{NAME}", which names a thing, and the others
function namedIn(step) {
  const at = [...step.words.matchAll(/"\{([^}"]*)\}"/g)].findIndex(m => m[1] === 'NAME');
  return { name: at < 0 ? null : step.values[at], others: step.values.filter((_, i) => i !== at) };
}

// vocabulary: { kinds: [name], situations|actions|promises: [{ words, of, looks }], steps: [{ words, of, action }], sights: [{ words }] }
// Gives every way in which the text is a sentence: [] when it isn't in the form.
export function parse(text, voc) {
  let rest = text.trim().replace(/\s+/g, ' ');
  const not = /^Not so: /i.test(rest);
  if (not) rest = rest.slice(8);
  const never = /^never: /i.test(rest);
  if (never) rest = rest.slice(7);
  if (!rest.endsWith('.')) return null;
  rest = rest.slice(0, -1);
  let place = null;
  const at = /^at "([^"]*)", /i.exec(rest);
  if (at) { place = at[1]; rest = rest.slice(at[0].length); }
  const base = { not, place, subject: null, situation: null, action: null };

  if (/^story: /i.test(rest)) {
    const story = !never && storyOf(rest.slice(7), voc);
    return story ? { ...base, story, promises: [] } : null;
  }

  if (never) {
    if (not) return null;
    for (const kind of [...voc.kinds].sort((a, b) => b.length - a.length)) {
      const m = new RegExp(`^(?:every ${escape(kind)}|the ${escape(kind)} "([^"]*)")(?=, when it |$)`, 'i').exec(rest);
      if (!m) continue;
      const found = { ...base, never: true, subject: { kind, name: m[1] ?? null }, promises: [] };
      const tail = rest.slice(m[0].length);
      if (!tail) return found;
      // the kind's own words come before those of the whole thing
      for (const a of voc.actions.filter(x => x.of === null || x.of === kind).sort((a, b) => (b.of !== null) - (a.of !== null))) {
        const am = matchWhole(a.words, tail.slice(', when it '.length));
        if (am) return { ...found, action: { words: a.words, of: a.of, values: am.values } };
      }
    }
    return null;
  }

  const whatever = /^whatever is done, /i.exec(rest);
  if (whatever) {
    const tail = rest.slice(whatever[0].length);
    const promises = voc.promises.map(p => matchWhole(p.words, tail) && { ...matchWhole(p.words, tail), of: p.of }).filter(Boolean);
    return promises.length ? { ...base, whatever: true, promises } : null;
  }

  // the subject and what follows it
  const subjectAt = (s, situation) => {
    for (const kind of [...voc.kinds].sort((a, b) => b.length - a.length)) {
      const m = new RegExp(`^(?:every ${escape(kind)}|the ${escape(kind)} "([^"]*)")(?=,| )`, 'i').exec(s);
      if (!m) continue;
      const after = s.slice(m[0].length);
      const fits = x => x.of === null || x.of === kind;
      // the kind's own words come before those of the whole thing
      const best = list => list.sort((a, b) => (b.of !== null) - (a.of !== null))[0];
      const promise = t => best(voc.promises.filter(fits).map(p => matchWhole(p.words, t) && { ...matchWhole(p.words, t), of: p.of }).filter(Boolean));
      const subject = { kind, name: m[1] ?? null };
      if (after.startsWith(', when it ')) {
        const tail = after.slice(', when it '.length);
        for (const a of [...voc.actions.filter(fits)].sort((a, b) => (b.of !== null) - (a.of !== null))) {
          const am = new RegExp(`^${pattern(a.words)}, `).exec(tail);
          if (!am) continue;
          const p = promise(tail.slice(am[0].length));
          if (p) return { ...base, subject, situation, action: { words: a.words, of: a.of, values: am.slice(1) }, promises: [p] };
        }
      } else if (!situation && after.startsWith(' ')) {
        const p = promise(after.slice(1));
        if (p) return { ...base, subject, promises: [p] };
      }
    }
    return null;
  };

  if (/^while /i.test(rest)) {
    const tail = rest.slice(6);
    for (const s of voc.situations) {
      const m = new RegExp(`^${pattern(s.words)}, `).exec(tail);
      if (!m) continue;
      const found = subjectAt(tail.slice(m[0].length), { words: s.words, of: s.of, values: m.slice(1) });
      if (found) return found;
    }
    return null;
  }
  return subjectAt(rest, null);
}

// The lines of a page: paragraphs, items of lists and rows of tables, in the words that the Keeper calls the
// text of the line. A quote or a block of code belongs to the paragraph or item before it under the same
// heading, or else is a line of its own. Headings and lines that only name packs are no lines.
// "words" is all of the line, and "own" what of it can be a sentence: the same without quotes and code.
const PACK = String.raw`(?:\[[^\]]+\]\([^)]*\)|[A-Z][\w-]*)`;
const NAMES_PACKS = new RegExp(String.raw`^(?:Made (?:only )?with|Made without) ${PACK}(?:(?:, and |, | and )${PACK})*\.?$`);
const SEPARATOR = /^\s*\|?[-:| ]{3,}\|?\s*$/;
const cells = raw => raw.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map(c => c.trim()).join(': ');

export function linesOf(markdown) {
  const out = [];
  let open = null;    // the paragraph or item that the next row goes on
  let item = null;    // the item that a blank row has closed, which an indented paragraph can still go on
  let last = null;    // the last paragraph or item under this heading, which a quote or code belongs to
  let fence = null, quote = false, table = false;
  const start = (line, indent) => { const l = { line, indent, all: [], own: [] }; out.push(l); return l; };
  const text = (l, words) => { l.all.push(words); l.own.push(words); };
  const attach = (raw, line) => { if (raw.trim()) (last ??= start(line)).all.push(raw.trim()); };
  const rows = markdown.split(/\r?\n/);
  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i], at = i + 1;
    if (fence) { if (raw.trim().startsWith(fence)) fence = null; else attach(raw, at); continue; }
    const fenced = /^\s*(```|~~~)/.exec(raw);
    if (fenced) { fence = fenced[1]; open = null; quote = table = false; continue; }
    if (!raw.trim()) { if (open?.indent !== undefined) item = open; open = null; quote = table = false; continue; }
    if (/^\s{0,3}#{1,6}(\s|$)/.test(raw)) { open = item = last = null; quote = table = false; continue; }
    if (/^\s*>/.test(raw)) { open = null; table = false; quote = true; attach(raw, at); continue; }
    if (table) { text(start(at), cells(raw)); continue; }
    // a table begins with its heading, which is no line
    if (raw.includes('|') && rows[i + 1]?.includes('|') && SEPARATOR.test(rows[i + 1])) { open = item = null; quote = false; table = true; i++; continue; }
    const indent = raw.length - raw.trimStart().length;
    let mark = /^(\s*(?:[-*+]|(\d+)[.)])\s+)(.*)$/.exec(raw);
    // a number other than 1 doesn't break off a paragraph: "… in\n2026. Then …"
    if (mark?.[2] !== undefined && Number(mark[2]) !== 1 && open && (open.indent === undefined || indent >= open.indent)) mark = null;
    if (SEPARATOR.test(raw)) { open = item = null; quote = false; continue; }
    if (mark) { item = null; quote = false; open = last = start(at, mark[1].length); text(open, mark[3].trim()); continue; }
    if (quote) { attach(raw, at); continue; }   // a row of a quote that leaves out its sign
    if (!open && item) {
      // a further paragraph of the item; indented four more than its words, it is code
      if (indent < item.indent) item = null;
      else if (indent < item.indent + 4) open = item;
      else { attach(raw, at); continue; }
    }
    if (/^ {4}|^\t/.test(raw) && !open) { attach(raw, at); continue; }
    open ??= start(at);
    last = open;
    text(open, raw.trim());
  }
  return out.map(({ line, all, own, indent }) => ({ line, words: all.join(' '), own: own.join(' '), item: indent !== undefined }))
    .filter(l => !NAMES_PACKS.test(l.words));
}

// A paragraph can hold several sentences. A full stop inside quotes or backticks ends none.
export function split(words) {
  const parts = [];
  let from = 0, quote = false, tick = false;
  // in a story, the full stop before its "Then" ends no sentence
  const story = () => /^\s*(not so: )?(at "[^"]*", )?story: /i.test(words.slice(from));
  let then = story();
  for (let i = 0; i < words.length; i++) {
    const c = words[i];
    if (c === '`' && !quote) tick = !tick;
    else if (c === '"' && !tick) quote = !quote;
    else if (c === '.' && !quote && !tick && (i === words.length - 1 || words[i + 1] === ' ')) {
      if (then && words.slice(i, i + 7).toLowerCase() === '. then ') { then = false; continue; }
      parts.push(words.slice(from, i + 1).trim()); from = i + 1; then = story();
    }
  }
  if (words.slice(from).trim()) parts.push(words.slice(from).trim());
  return parts.map(p => p.replace(/^`(.*)`(\.?)$/, '$1$2'));
}

// ---- opposites ----------------------------------------------------------------
const plain = words => words.replace(/\b(no longer|not|never) /g, '');
const negated = (a, b) => a !== b && plain(a) === plain(b) && (plain(a) === a || plain(b) === b);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Pairs of sentences that say the opposite about the same thing.
export function opposites(all) {   // [{ id, by, parsed }]
  const sentences = all.filter(s => !s.parsed.never);
  const pairs = [];
  const level = s => s.by === 'pack' ? 'pack' : 'page';
  for (let i = 0; i < sentences.length; i++) for (let j = i + 1; j < sentences.length; j++) {
    const a = sentences[i].parsed, b = sentences[j].parsed;
    if (a.place && b.place && a.place !== b.place) continue;
    if (a.subject && b.subject) {
      if (a.subject.kind !== b.subject.kind) continue;
      if (a.subject.name && b.subject.name && !nameFits(a.subject.name, b.subject.name) && !nameFits(b.subject.name, a.subject.name)) continue;
    }
    if (!a.whatever && !b.whatever) {
      if (!same(a.situation, b.situation) || !same(a.action, b.action)) continue;
    } else if (!(a.whatever ? b.whatever || b.action : a.action)) continue;
    const contradicts = a.promises.some(p => b.promises.some(q => same(p.values, q.values) && p.of === q.of && negated(p.words, q.words)));
    // the same words, said to hold and not to hold, by pages that count the same
    const both = a.not !== b.not && level(sentences[i]) === level(sentences[j]) && same({ ...a, not: 0 }, { ...b, not: 0 });
    if (both || (contradicts && !a.not && !b.not)) pairs.push([sentences[i], sentences[j]]);
  }
  return pairs;
}

// ---- the list -----------------------------------------------------------------
const named = t => `the ${t.kind} "${t.name}"`;

export function textOf(t) {
  const { place, actor, asked, situation, action, promise, story } = t;
  const each = list => list.map(x => fill(x.words, x.values)).join('; ');
  if (story) return `At ${place}, Story: ${each(story.steps)}. Then ${each(story.sights)}.`;
  const things = [];
  for (const x of [actor, asked]) if (x && !things.some(y => y.kind === x.kind && y.name === x.name)) things.push(x);
  const two = things.length > 1;
  let head = things.map(named).join(', ');
  const parts = [];
  if (situation) parts.push(`while ${fill(situation.words, situation.values)}${situation.thing ? ` (with ${named(situation.thing)})` : ''}`);
  if (action) parts.push(`when ${two ? named(actor) : 'it'} ${fill(action.words, action.values)}`);
  const what = `${two && asked ? named(asked) + ' ' : ''}${fill(promise.words, promise.values)}`;
  if (head) head += parts.length || !asked || two ? ', ' : ' ';
  return `At ${place}, ${head}${parts.map(p => p + ', ').join('')}${what}.`;
}

// Every test that one sentence gives. world: [{ place, things: { KIND: [name] }, unfit: { situations, actions, promises } }]
export const keyOf = x => `${x.of ?? ''}|${x.words}`;
export function expand(parsed, world, voc, given, everyPlace = false) {
  const out = [];
  if (parsed.story) {
    // one test: where it says, or else at the first place where its first step can be done
    const step = parsed.story.steps[0], kind = voc.steps.find(x => x.words === step.words)?.of, { name } = namedIn(step);
    const can = w => !kind || (w.things[kind] ?? []).some(n => name === null || nameFits(name, n));
    const there = parsed.place ? world.filter(w => w.place === parsed.place)
      : everyPlace ? world : [world.find(can) ?? world[0]].filter(Boolean);
    return there.map(w => ({ place: w.place, actor: null, asked: null, situation: null, action: null, promise: null, story: parsed.story }));
  }
  for (const { place, things, unfit = {} } of world) {
    // none where the situation, the action or the promise makes no sense in this place
    const fits = (what, x) => !unfit[what]?.includes(keyOf(x));
    if (parsed.place && parsed.place !== place) continue;
    const of = kind => (things[kind] ?? []).map(name => ({ kind, name }));
    const add = (actor, asked, situation, action, promise) =>
      out.push({ place, actor, asked, situation, action, promise });
    const situationsOf = s => !fits('situations', s) ? [] : s.of === null ? [{ ...s, thing: null }] : of(s.of).map(thing => ({ ...s, thing }));

    if (parsed.whatever) {
      const actions = [];
      for (const a of voc.actions.filter(a => fits('actions', a))) {
        const values = hasValues(a.words) ? (given.get(`${a.of}|${a.words}`) ?? []) : [[]];
        for (const v of values) for (const actor of a.of === null ? [null] : of(a.of))
          actions.push({ actor, action: { words: a.words, of: a.of, values: v } });
      }
      const situations = [null, ...voc.situations.filter(s => !hasValues(s.words)).flatMap(s => situationsOf({ words: s.words, of: s.of, values: [] }))];
      for (const promise of parsed.promises.filter(p => fits('promises', p)))
        for (const asked of promise.of === null ? [null] : of(promise.of))
          for (const situation of situations)
            for (const { actor, action } of actions) add(actor, asked, situation, action, promise);
    } else {
      const { kind, name } = parsed.subject;
      const promise = parsed.promises[0];
      if (!fits('promises', promise) || (parsed.action && !fits('actions', parsed.action))) continue;
      for (const subject of of(kind)) {
        if (name !== null && !nameFits(name, subject.name)) continue;
        const action = parsed.action;
        const actor = action ? (action.of === null ? null : subject) : null;
        // a promise of the whole thing is still about one test for each thing
        const asked = promise.of === null && actor ? null : subject;
        for (const situation of parsed.situation ? situationsOf(parsed.situation) : [null])
          add(actor, asked, situation, action, promise);
      }
    }
  }
  return out;
}

// Whether a "Never:" sentence forbids this test. Things that are told apart as NAME (2) count as NAME.
// Without an action nothing is done with the thing: it isn't acted on, it makes no situation, and it is only
// asked what changes nothing in it.
export function forbidden(nevers, t, voc) {
  if (!nevers.length) return false;
  if (t.story) return t.story.steps.some(step => stepForbidden(nevers, step, voc));
  const looks = () => voc.promises.some(p => p.words === t.promise.words && p.of === t.promise.of && p.looks);
  return nevers.some(n => {
    if (n.place && n.place !== t.place) return false;
    const is = x => !!x && x.kind === n.subject.kind && (n.subject.name === null
      || nameFits(n.subject.name, x.name) || nameFits(n.subject.name, x.name.replace(/ \(\d+\)$/, '')));
    if (!n.action) return is(t.actor) || is(t.situation?.thing) || (is(t.asked) && !looks());
    const a = t.action;
    if (!a || a.words !== n.action.words || a.of !== n.action.of || JSON.stringify(a.values) !== JSON.stringify(n.action.values)) return false;
    return a.of === null ? is(t.actor) || is(t.asked) : is(t.actor);
  });
}

// A step of a story that presses or types into a thing that is never to be touched. A story goes from place to
// place, so a "Never:" for one place holds for every story. A name that ends with … may stand for the forbidden one.
function stepForbidden(nevers, step, voc) {
  const known = voc.steps.find(x => x.words === step.words);
  if (!known?.of) return false;
  const { name, others } = namedIn(step);
  const may = wanted => {
    if (name === null) return false;
    if (nameFits(wanted, name) || nameFits(wanted, name.replace(/ \(\d+\)$/, ''))) return true;
    if (!name.endsWith('…')) return false;
    const begins = name.slice(0, -1);
    return wanted.startsWith(begins) || wanted.endsWith('…') && begins.startsWith(wanted.slice(0, -1));
  };
  return nevers.some(n => n.subject.kind === known.of && (n.subject.name === null || may(n.subject.name))
    && (!n.action || n.action.words === known.action && n.action.of === known.of && n.action.values.every((v, i) => v === others[i])));
}

// sentences: [{ id, parsed }] that are to be used. Gives the list, the named things that were nowhere,
// the actions that "Whatever is done" leaves out, how many tests the "Never:" sentences take away, and the
// stories that are refused as they wait longer than a step may take: they give no test.
// A test with a thing is made in the first place where it can be, unless "everywhere" or a sentence names the place.
export function listOf(sentences, world, voc, { everywhere = false } = {}) {
  const given = new Map();   // the first values that a sentence gives to an action that has places for them
  for (const { parsed } of sentences) {
    const a = parsed.action;
    if (parsed.never || !a || !a.values.length) continue;
    const key = `${a.of}|${a.words}`;
    if (!given.has(key)) given.set(key, [a.values]);
  }
  const taken = new Set();
  for (const s of sentences) if (s.parsed.not) for (const t of expand(s.parsed, world, voc, given, true)) taken.add(textOf(t));
  const nevers = sentences.filter(s => s.parsed.never).map(s => s.parsed);
  const refused = [];
  const giving = sentences.filter(s => !s.parsed.not && !s.parsed.never).flatMap(s => {
    const seconds = s.parsed.story ? overlong(s.parsed.story) : null;
    if (seconds !== null) { refused.push({ ...s, seconds }); return []; }
    return [{ s, tests: expand(s.parsed, world, voc, given) }];
  });

  // what a test is, apart from where it is; only a test with a thing is the same in another place
  const whereless = (t, text) => t.actor || t.asked || t.situation?.thing ? text.slice(`At ${t.place}, `.length) : text;
  const build = hold => {
    const tests = new Map(), places = new Map(), later = [];
    for (const { s, tests: mine } of giving) {
      const first = new Map();
      for (const t of mine) {
        const text = textOf(t);
        if (taken.has(text) || forbidden(hold, t, voc)) continue;
        const same = whereless(t, text);
        if (!places.has(same)) places.set(same, new Set());
        places.get(same).add(t.place);
        if (!everywhere && !s.parsed.place) {
          if (!first.has(same)) first.set(same, t.place);
          else if (first.get(same) !== t.place) { later.push([text, s.id]); continue; }
        }
        const have = tests.get(text);
        if (have) { if (!have.sentences.includes(s.id)) have.sentences.push(s.id); continue; }
        const thing = t.asked ?? t.actor;
        tests.set(text, {
          id: idOf(text), text, sentences: [s.id], place: t.place, kind: thing?.kind ?? null,
          thing: t.story ? null : { actor: t.actor, asked: t.asked },
          situation: t.situation, action: t.action, promise: t.promise, ...(t.story && { story: t.story }), same,
        });
      }
    }
    // where another sentence has it there anyway, it counts for this one too
    for (const [text, id] of later) { const t = tests.get(text); if (t && !t.sentences.includes(id)) t.sentences.push(id); }
    return { tests, places };
  };
  const { tests, places } = build(nevers);
  let never = 0, heldStories = [];
  if (nevers.length) {
    const kept = new Set([...tests.values()].map(t => everywhere ? t.text : t.same));
    const held = [...build([]).tests.values()].filter(t => !kept.has(everywhere ? t.text : t.same));
    never = held.length;
    heldStories = held.filter(t => t.story).map(t => t.text);
  }

  const unreached = new Set(), nowhere = [];
  for (const s of sentences) {
    const p = s.parsed;
    if (p.place && !world.some(w => w.place === p.place)) unreached.add(`the place "${p.place}"`);
    if (p.subject?.name != null && !world.some(w => w.things[p.subject.kind]?.some(n => nameFits(p.subject.name, n)))) {
      // a "Never:" that holds back nothing is said, but nothing that couldn't be reached
      if (p.never) nowhere.push(s.text);
      else unreached.add(`the ${p.subject.kind} "${p.subject.name}"`);
    }
  }
  // left out of "Whatever is done" for want of a value: said, but nothing that couldn't be reached
  const left = sentences.some(s => s.parsed.whatever)
    ? voc.actions.filter(a => hasValues(a.words) && !given.has(`${a.of}|${a.words}`)).map(a => a.words) : [];
  const list = [...tests.values()].sort((a, b) => a.text < b.text ? -1 : 1);
  for (const t of list) {
    t.sentences.sort();
    const also = [...places.get(t.same)].filter(p => p !== t.place && !tests.has(`At ${p}, ${t.same}`));
    delete t.same;
    if (also.length) t.also = also;
  }
  return { list, unreached: [...unreached], left, never, heldStories, nowhere, refused };
}
