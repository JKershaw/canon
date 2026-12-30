// The steps and sights of the stories: what somebody does in a browser, and what they see then.
// `pack` is what pack.mjs can already do: finding, waiting until the screen is quiet, pressing, loading.

import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const FINDING = 10000; // how long a step waits for the thing that it names
const LOADING = 8000; // how long a page that was loaded may show nothing to use before the story goes on
const plural = { button: 'buttons', field: 'fields' };
const list = names => names.map(n => `"${n}"`).join(', ') || 'none';
const short = text => JSON.stringify(text.length > 300 ? `${text.slice(0, 300)}…` : text);
const flat = text => String(text).replace(/\s+/g, ' ').trim();

export function stories(pack) {
  // ---- what a NAME stands for

  // The thing of this name, as it is now: { thing }, { text: n } or { hits: [names] }.
  // `kinds` in the order in which they are meant.
  async function look(at, name, kinds, { text = true, off = false } = {}) {
    const things = {};
    let last;
    const all = async kind => { last = kind; return (things[kind] = pack.numbered(await pack.find(at, kind, { off }))); };
    // The page knows a thing by its place in what was found last, so the kind of the one that is meant is found last.
    const give = async thing => ({ thing: thing.kind === last ? thing : (await all(thing.kind)).find(t => t.full === thing.full) });
    for (const kind of kinds) {
      const thing = (await all(kind)).find(t => t.full === name);
      if (thing) return { thing };
    }
    if (name.endsWith('…')) {
      const begins = kinds.flatMap(k => things[k]).filter(t => t.full.startsWith(name.slice(0, -1)));
      if (begins.length === 1) return give(begins[0]);
      if (begins.length) return { hits: begins.map(t => t.full) };
    } else if (text) {
      const n = await pack.ask(at, 'textsSaying', name);
      if (n) return n === 1 ? { text: 0 } : { times: n };
    }
    return { things };
  }

  async function thereAre(at, kinds) {
    const out = [];
    for (const kind of kinds) out.push(`The ${plural[kind]} are: ${list(pack.numbered(await pack.find(at, kind)).map(t => t.full))}.`);
    return out.join(' ');
  }

  // Waits until NAME is one thing, and gives it; else the step can't be done, and it says why.
  async function one(at, name, kinds, options = {}) {
    const until = Date.now() + FINDING;
    let found;
    for (;;) {
      try { found = await look(at, name, kinds, options); }
      catch (e) { if (Date.now() > until) throw e; found = {}; }
      if (found.thing || found.text !== undefined) return found;
      if (Date.now() > until) break;
      await sleep(100);
    }
    const what = kinds.join(' or ');
    if (found.hits) throw new Error(`more than one thing has a name that begins like "${name}": ${list(found.hits)}`);
    if (found.times) {
      throw new Error(`there is no ${what} named "${name}", and the text "${name}" stands ${found.times} times on the screen. ${await thereAre(at, kinds)}`);
    }
    const off = await look(at, name, kinds, { text: false, off: true });
    if (off.thing) throw new Error(`the ${off.thing.kind} "${name}" is there, but it is switched off. ${await thereAre(at, kinds)}`);
    throw new Error(`there is no ${what} named "${name}"${options.text === false ? '' : ', and no text that says exactly that'}. ${await thereAre(at, kinds)}`);
  }

  async function spot(at, found) {
    if (found.thing) return pack.aim(at, found.thing);
    const spot = await pack.ask(at, 'textSpot', found.text);
    if (!spot) throw new Error('the text is no longer there');
    return spot;
  }

  async function press(at, spot, twice) {
    if (!at.phone) {
      await at.page.mouse.move(spot.x, spot.y);
      if (twice) await at.page.mouse.dblclick(spot.x, spot.y);
      else await pack.clickAt(at, spot);
    } else {
      await pack.clickAt(at, spot);
      if (twice) { await sleep(80); await pack.clickAt(at, spot); }
    }
  }

  // puts the focus into the thing, by pressing it unless it has it already
  async function into(at, found) {
    if (found.thing && (await pack.ask(at, 'state', found.thing.index)).focus) return;
    await press(at, await spot(at, found));
    await pack.settle(at);
  }

  const key = written => {
    // "Ctrl++" is Ctrl and the key "+"
    const parts = written.split(/(?<=[^+])\+/);
    const last = parts.pop();
    const held = parts.map(p => p === 'Ctrl' ? 'ControlOrMeta' : p);
    // a browser names the key "z" when Shift isn't held, however it is written
    const named = last === ' ' ? 'Space' : parts.length && !parts.includes('Shift') && /^[A-Z]$/.test(last) ? last.toLowerCase() : last;
    return [...held, named].join('+');
  };

  // ---- the files in the folder for the app's data, and never outside of it

  function inData(at, file) {
    const root = realpathSync(at.app.data);
    const full = path.resolve(root, file);
    const outside = () => new Error(`"${file}" is outside the folder for the app's data`);
    const within = p => p.startsWith(root + path.sep);
    if (!within(full)) throw outside();
    // nor through a link that the app has made
    for (let p = full; p !== root; p = path.dirname(p)) {
      let link;
      try { link = lstatSync(p); } catch { continue; }
      if (!link.isSymbolicLink()) continue;
      let to;
      try { to = realpathSync(p); } catch { throw outside(); }
      if (!within(to) && to !== root) throw outside();
    }
    return full;
  }

  function files(at, dir = at.app.data, under = '') {
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return []; }
    return entries.flatMap(e => e.isDirectory() ? files(at, path.join(dir, e.name), `${under}${e.name}/`) : [under + e.name]).sort();
  }
  const haveFiles = at => `The files there are: ${list(files(at))}.`;
  const matching = (at, pattern) => {
    const like = new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '[^/]*')}$`);
    return files(at).filter(f => like.test(f));
  };
  const existing = (at, file) => {
    const full = inData(at, file);
    if (!existsSync(full) || !statSync(full).isFile()) throw new Error(`there is no file "${file}". ${haveFiles(at)}`);
    return full;
  };

  // ---- steps

  // What a step has done is waited for until the screen is quiet, by whatever comes next: the next step or
  // the sights. So the one step that waits for nothing, closing the page, can follow at once.
  async function quiet(at) {
    if (at.unsettled) await pack.settle(at);
    at.unsettled = false;
  }
  const step = (of, action, run, { atOnce = false } = {}) => ({
    of, action,
    do: async (at, ...values) => {
      at.story = true;
      if (!atOnce) await quiet(at);
      await run(at, ...values);
      at.unsettled = true;
    },
  });

  const pressing = twice => async (at, name) => {
    const found = await one(at, name, ['button', 'field']);
    await press(at, await spot(at, found), twice);
  };

  async function loaded(at, url) {
    // all of it within the time that a command gives one call
    const until = Date.now() + 15000;
    await pack.load(at, url, until, true);
    // a page may have only words; one that is still opening is given a while
    try { await pack.opened(at, Math.min(until, Date.now() + LOADING)); } catch { /* the next step or sight says what is there */ }
  }

  const TYPING = 'is typed into with "{WORDS}"';
  const steps = {
    'press "{NAME}"': step('button', 'is pressed', pressing(false)),
    'press "{NAME}" twice': step('button', 'is pressed', pressing(true)),

    'type "{WORDS}" into "{NAME}"': step('field', TYPING, async (at, words, name) => {
      await into(at, await one(at, name, ['field']));
      // behind what is there, except over what `choose` has just marked: that a keyboard replaces
      if (!(await pack.ask(at, 'isMarked'))) await pack.ask(at, 'toEnd');
      await at.page.keyboard.type(words, { delay: 5 });
    }),

    'empty "{NAME}"': step('field', TYPING, async (at, name) => {
      const found = await one(at, name, ['field']);
      // a date or a time is typed in parts, and can't be marked as a whole
      if (found.thing && ['date', 'time', 'datetime-local', 'month', 'week'].includes(found.thing.type)) {
        const element = await at.page.evaluateHandle(i => window.__screens.element(i), found.thing.index);
        await element.asElement().fill('');
        return;
      }
      await into(at, found);
      await at.page.keyboard.press('ControlOrMeta+a');
      await at.page.keyboard.press('Backspace');
    }),

    'choose "{WORDS}" in "{NAME}"': step('field', TYPING, async (at, words, name) => {
      // a list to choose from is something to press, the rest are fields or texts
      const found = await one(at, name, ['field', 'button']);
      let wrong;
      if (found.thing && await pack.ask(at, 'isList', found.thing.index)) {
        const entries = await pack.ask(at, 'take', found.thing.index, words);
        if (entries) throw new Error(`there is no entry "${words}" in "${name}". The entries are: ${list(entries)}.`);
        return;
      }
      wrong = found.thing ? await pack.ask(at, 'mark', found.thing.index, words) : await pack.ask(at, 'markText', found.text, words);
      if (wrong) throw new Error(`"${words}" can't be marked in "${name}": ${wrong}`);
    }),

    'choose all in "{NAME}"': step('field', TYPING, async (at, name) => {
      await into(at, await one(at, name, ['field']));
      await at.page.keyboard.press('ControlOrMeta+a');
      await pack.ask(at, 'remember');
    }),

    'press the key "{KEY}"': step(null, undefined, async (at, written) => { await at.page.keyboard.press(key(written)); }),

    'paste "{WORDS}"': step(null, undefined, async (at, words) => {
      // as a browser does it, without touching the computer's own clipboard: the page is told first,
      // and where it doesn't take over, the words are put where the focus is
      await at.page.evaluate(words => {
        let doc = document, f = doc.activeElement;
        for (;;) {
          const inner = f?.shadowRoot?.activeElement ?? (/^I?FRAME$/.test(f?.tagName) ? f.contentDocument?.activeElement : null);
          if (!inner) break;
          if (/^I?FRAME$/.test(f.tagName)) doc = f.contentDocument;
          f = inner;
        }
        const data = new DataTransfer();
        data.setData('text/plain', words);
        if ((f ?? doc.body).dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true, composed: true }))) {
          // A paste is undone by itself. Moving the cursor away and back ends what was being typed.
        if (f && typeof f.selectionStart === 'number') {
          const [from, to] = [f.selectionStart, f.selectionEnd];
          f.setSelectionRange(0, 0);
          f.setSelectionRange(from, to);
        } else if (f?.isContentEditable) {
          const selection = doc.getSelection(), range = selection.getRangeAt(0).cloneRange();
          selection.collapse(f, 0);
          selection.removeAllRanges();
          selection.addRange(range);
        }
        doc.execCommand('insertText', false, words);
        }
      }, words);
    }),

    'wait "{SECONDS}" seconds': step(null, undefined, async (at, seconds) => {
      const n = Number(seconds);
      if (!(n >= 0 && n <= 30) || seconds.trim() === '') throw new Error(`"${seconds}" isn't a number of seconds up to 30`);
      await sleep(n * 1000);
    }),

    'load the page again': step(null, undefined, at => loaded(at, at.page.url())),

    'close the page and open it again': step(null, undefined, async at => {
      const url = at.page.url(), old = at.page;
      // the page gets what a browser gives one that is closed, and no time beyond that
      const closed = old.waitForEvent('close', { timeout: 5000 });
      await old.close({ runBeforeUnload: true });
      await closed;
      at.pending.clear();
      await pack.newPage(at);
      await loaded(at, url);
    }, { atOnce: true }),

    'open "{PATH}"': step(null, undefined, async (at, where) => {
      if (!where.startsWith('/') || where.startsWith('//')) throw new Error(`a path in the app begins with one "/", unlike "${where}"`);
      await loaded(at, new URL(where, at.app.address).href);
    }),

    'make the window "{WIDTH}" by "{HEIGHT}"': step(null, undefined, async (at, width, height) => {
      const size = { width: Number(width), height: Number(height) };
      if (!(Number.isInteger(size.width) && Number.isInteger(size.height) && size.width > 0 && size.height > 0)) {
        throw new Error(`a window can't be "${width}" by "${height}"`);
      }
      await at.page.setViewportSize(size);
    }),

    'take the network away': step(null, undefined, async at => { at.offline = true; await at.context.setOffline(true); }),
    'give the network back': step(null, undefined, async at => { await at.context.setOffline(false); at.offline = false; }),

    'something else writes "{WORDS}" into the file "{FILE}"': step(null, undefined, (at, words, file) => {
      const full = inData(at, file);
      mkdirSync(path.dirname(full), { recursive: true });
      writeFileSync(full, words);
    }),
    'something else deletes the file "{FILE}"': step(null, undefined, (at, file) => rmSync(existing(at, file))),
    'something else renames the file "{FILE}" to "{OTHER}"': step(null, undefined, (at, file, other) => {
      const from = existing(at, file), to = inData(at, other);
      mkdirSync(path.dirname(to), { recursive: true });
      renameSync(from, to);
    }),
  };

  // ---- sights

  // A sight changes nothing, and doesn't wait: the command asks again for a while.
  const sight = (seen, still) => ({
    seen: async (at, ...values) => { await quiet(at); return seen(at, ...values); },
    ...(still ? { still: true } : {}),
  });
  const nearly = (name, nearest) => `"${name}" isn't on the screen. ${nearest.length ? `The nearest there: ${list(nearest)}` : 'There are no words there'}`;

  // the button or field of this name, for a sight; or in words why there is none
  async function there(at, name, kinds, options = {}) {
    const found = await look(at, name, kinds, { text: false, ...options });
    if (found.thing) return found;
    if (found.hits) return { wrong: `more than one thing has a name that begins like "${name}": ${list(found.hits)}` };
    return { wrong: `there is no ${kinds.join(' or ')} named "${name}". ${await thereAre(at, kinds)}` };
  }
  // asks something of a thing that is there
  const about = (kinds, judge, still, options) => sight(async (at, name, ...values) => {
    const found = await there(at, name, kinds, options);
    if (found.wrong) return found.wrong;
    return judge(await pack.ask(at, 'state', found.thing.index), name, ...values, at);
  }, still);

  const holds = () => about(['field', 'button'], (state, name, words) =>
    state.holds === words || `"${name}" holds ${short(state.holds)}`);

  const downloaded = async (at, name, words) => {
    const named = at.downloads.filter(d => d.suggestedFilename() === name);
    if (!named.length) {
      return at.downloads.length ? `no file "${name}" was downloaded. Downloaded were: ${list(at.downloads.map(d => d.suggestedFilename()))}`
        : `no file "${name}" was downloaded, nor any other`;
    }
    if (words === undefined) return true;
    let last;
    for (const d of named) {
      // not waited for long: a sight is asked again
      const file = await Promise.race([d.path().catch(() => null), sleep(1000)]);
      if (file === undefined) return `the download of "${name}" hasn't ended`;
      if (file === null) return `the download of "${name}" failed`;
      last = readFileSync(file, 'utf8');
      if (last === words) return true;
    }
    return `the downloaded file "${name}" holds ${short(last)}`;
  };

  const inFiles = (file, test) => at => {
    const found = matching(at, file);
    if (!found.length) return `there is no file "${file}". ${haveFiles(at)}`;
    const texts = found.map(f => [f, readFileSync(inData(at, f), 'utf8')]);
    return texts.some(([, text]) => test(text)) || texts.slice(0, 3).map(([f, text]) => `the file "${f}" holds ${short(text)}`).join('; ');
  };

  const sights = {
    '"{WORDS}" can be seen': sight(async (at, words) => {
      const read = await pack.ask(at, 'read', words);
      return read.times > 0 || nearly(words, read.nearest);
    }),
    '"{WORDS}" can\'t be seen': sight(async (at, words) => {
      const read = await pack.ask(at, 'read', words);
      return read.times === 0 || `"${words}" can be seen${read.times > 1 ? `, ${read.times} times` : ''}`;
    }, true),
    '"{WORDS}" can be seen once': sight(async (at, words) => {
      const read = await pack.ask(at, 'read', words);
      return read.times === 1 || (read.times ? `"${words}" can be seen ${read.times} times` : nearly(words, read.nearest));
    }, true),

    '"{WORDS}" stands above "{OTHER}"': sight(async (at, words, other) => {
      const seen = await pack.ask(at, 'above', words, other);
      if (seen.one) return nearly(words, seen.one);
      if (seen.two) return nearly(other, seen.two);
      return seen.above || (seen.below ? `"${words}" stands below "${other}"` : `"${words}" stands beside "${other}", at the same height`);
    }),

    '"{NAME}" is there': sight(async (at, name) => {
      const found = await look(at, name, ['button', 'field'], { text: false });
      return !!(found.thing || found.hits) || `there is no button or field named "${name}". ${await thereAre(at, ['button', 'field'])}`;
    }),
    '"{NAME}" isn\'t there': sight(async (at, name) => {
      const found = await look(at, name, ['button', 'field'], { text: false });
      if (found.thing) return `there is a ${found.thing.kind} named "${found.thing.full}"`;
      return !found.hits || `there are things whose names begin like that: ${list(found.hits)}`;
    }, true),

    '"{NAME}" holds "{WORDS}"': holds(),
    '"{NAME}" holds "{WORDS}" among others': about(['field', 'button'], (state, name, words) =>
      state.holds.includes(words) || `"${name}" holds ${short(state.holds)}`),
    '"{NAME}" is empty': about(['field'], (state, name) => state.holds === '' || `"${name}" holds ${short(state.holds)}`, true),

    '"{NAME}" is ticked': about(['button'], (state, name) => state.ticked === true ||
      (state.ticked === null ? `"${name}" is not something that can be ticked` : `"${name}" isn't ticked`)),
    '"{NAME}" isn\'t ticked': about(['button'], (state, name) => state.ticked === false ||
      (state.ticked === null ? `"${name}" is not something that can be ticked` : `"${name}" is ticked`), true),

    '"{NAME}" can\'t be pressed': about(['button', 'field'], (state, name) => state.off || `"${name}" is not switched off`, true, { off: true }),

    '"{NAME}" has the focus': about(['field', 'button'], async (state, name, at) =>
      state.focus || `"${name}" doesn't have the focus; ${await pack.ask(at, 'focusName')} has it`, false, { off: true }),

    'the file "{FILE}" holds "{WORDS}"': sight((at, file, words) => inFiles(file, text => text === words)(at)),
    'the file "{FILE}" holds "{WORDS}" among others': sight((at, file, words) => inFiles(file, text => text.includes(words))(at)),
    'there is a file "{FILE}"': sight((at, file) => matching(at, file).length > 0 || `there is no file "${file}". ${haveFiles(at)}`),
    'there is no file "{FILE}"': sight((at, file) => matching(at, file).length === 0 || `there is a file ${list(matching(at, file))}`, true),

    'a file "{NAME}" was downloaded': sight((at, name) => downloaded(at, name)),
    'a file "{NAME}" was downloaded that holds "{WORDS}"': sight((at, name, words) => downloaded(at, name, words)),

    'the app\'s title is "{WORDS}"': sight(async (at, words) => {
      const title = await at.page.title();
      return flat(title) === flat(words) || `the app's title is "${title}"`;
    }),
  };

  return { steps, sights };
}
