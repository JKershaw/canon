// The pack "screens": looks at anything that runs in a browser. See pack.md.
// Parts: the app's process, the browser, what is in the page, finding, doing, promises, faults.

import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { inPage, plantFault } from './in-page.mjs';
import { stories } from './stories.mjs';

const COMPUTER = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const ON_PHONE = ', on a phone';
const FIRST = 'the first screen';
const ORDINARY = 'Blue heron by the pond';
const QUIET = 200; // nothing has changed for this long
const OPENING = 30000; // how long an app may take until there is something to use
const COMING = 40000; // how long a `wait for` step waits
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- the app

const running = new Set(); // every start that has not been stopped yet

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.on('error', reject);
    s.listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

// pid -> { ppid, pgid, since }. Only used to find what our own command has started.
function processes() {
  const out = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,pgid=,stat=,lstart='], { encoding: 'utf8' });
  const all = new Map();
  for (const line of out.split('\n')) {
    const m = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/);
    if (m) all.set(+m[1], { ppid: +m[2], pgid: +m[3], ended: m[4].startsWith('Z'), since: m[5] });
  }
  return all;
}

// Remembers every process that comes from the command, also ones that leave its group later.
function remember(app) {
  let all;
  try { all = processes(); } catch { return; }
  const root = app.child.pid;
  const mine = new Set([...app.seen].filter(([pid, since]) => all.get(pid)?.since === since).map(([pid]) => pid));
  if (app.exited === null) mine.add(root);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [pid, p] of all) {
      if (!mine.has(pid) && (mine.has(p.ppid) || p.pgid === root || mine.has(p.pgid))) { mine.add(pid); grew = true; }
    }
  }
  for (const pid of mine) if (all.has(pid)) app.seen.set(pid, all.get(pid).since);
}

function signal(pid, sig) { try { process.kill(pid, sig); return true; } catch { return false; } }

function killNow(app) {
  if (app.child?.pid) {
    remember(app);
    signal(-app.child.pid, 'SIGKILL');
    for (const pid of app.seen.keys()) signal(pid, 'SIGKILL');
  }
  if (app.data) rmSync(app.data, { recursive: true, force: true });
}

// Whether anything of the app is still running. One that has ended is still listed (as a zombie) until
// its parent has asked about it, and takes a signal until then.
function stillRuns(app, pids) {
  if (!signal(-app.child.pid, 0) && !pids.some(p => signal(p, 0))) return false;
  let all;
  try { all = processes(); } catch { return true; }
  const mine = new Set(pids);
  return [...all].some(([pid, p]) => !p.ended && (p.pgid === app.child.pid || (mine.has(pid) && app.seen.get(pid) === p.since)));
}

async function endApp(app) {
  if (app.child?.pid) {
    remember(app);
    const pids = [...app.seen.keys()];
    signal(-app.child.pid, 'SIGTERM');
    pids.forEach(pid => signal(pid, 'SIGTERM'));
    const until = Date.now() + 1000;
    while (Date.now() < until && stillRuns(app, pids)) await sleep(10);
    killNow(app);
  } else if (app.data) rmSync(app.data, { recursive: true, force: true });
  running.delete(app);
}

let guarded = false;
function guard() {
  if (guarded) return;
  guarded = true;
  process.on('exit', () => running.forEach(killNow));
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.once(sig, () => { running.forEach(killNow); process.kill(process.pid, sig); });
  }
}

function answers(address, ms) {
  return new Promise(resolve => {
    const lib = address.startsWith('https:') ? https : http;
    let req;
    try {
      req = lib.get(address, { rejectUnauthorized: false, timeout: ms, agent: false }, res => { res.destroy(); resolve(true); });
    } catch { return resolve(false); }
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

async function startApp(project) {
  const port = await freePort();
  const data = mkdtempSync(path.join(tmpdir(), 'screens-data-'));
  const fill = s => String(s).replaceAll('{port}', port).replaceAll('{data}', data);
  const folder = path.resolve(process.cwd(), project.folder ?? '.');
  const env = { ...process.env };
  for (const [k, v] of Object.entries(project.env ?? {})) env[k] = fill(v);
  const app = { data, port, folder, address: fill(project.address), seen: new Map(), exited: null, output: '', child: null };
  running.add(app);
  guard();
  try {
    if (!existsSync(folder)) throw new Error(`the folder ${folder} isn't there`);
    const command = fill(project.start);
    app.child = spawn(command, { cwd: folder, env, shell: true, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const keep = chunk => { app.output = (app.output + chunk).slice(-3000); };
    app.child.stdout.on('data', keep);
    app.child.stderr.on('data', keep);
    app.child.on('error', e => { keep(e.message); app.exited = 'it could not be run'; });
    app.child.on('exit', (code, sig) => { app.exited = sig ? `signal ${sig}` : `code ${code}`; });
    const said = () => app.output.trim() ? `The last of what it wrote:\n${app.output.trim()}` : 'It wrote nothing.';
    const until = Date.now() + 30000;
    for (;;) {
      if (app.exited !== null) {
        await sleep(100);
        throw new Error(`the command \`${command}\` ended (${app.exited}) before ${app.address} answered. ${said()}`);
      }
      if (await answers(app.address, Math.max(200, until - Date.now()))) break;
      if (Date.now() > until) throw new Error(`nobody answered at ${app.address} within 30 seconds of \`${command}\`. ${said()}`);
      await sleep(20);
    }
    remember(app);
    return app;
  } catch (e) {
    await endApp(app);
    throw e;
  }
}

// ---------------------------------------------------------------- the browser

const TESTED = '1.66.1'; // the Playwright that this was tried with
const quoted = s => `'${s.replaceAll("'", `'\\''`)}'`;
const getBrowser = cli => `node ${quoted(cli)} install chromium`;
// Into the folder that PLAYWRIGHT_AT names where it is set, and else into the project: both are looked in.
function getPlaywright(folder, at) {
  let into = at ? path.resolve(at) : folder;
  if (path.basename(into) === 'node_modules') into = path.dirname(into);
  return `npm install --prefix ${quoted(into)} --save-dev playwright@${TESTED} && ` +
    getBrowser(path.join(into, 'node_modules', 'playwright', 'cli.js'));
}

async function findPlaywright(folder) {
  const tries = [[folder, ['playwright', 'playwright-core', '@playwright/test']]];
  const at = process.env.PLAYWRIGHT_AT;
  if (at) {
    const full = path.resolve(at);
    // the folder may be a node_modules, hold one, or be the package itself
    tries.push([full, [path.join(full, 'playwright'), path.join(full, 'playwright-core'), path.join(full, 'node_modules', 'playwright'), full]]);
  }
  for (const [base, names] of tries) {
    const require = createRequire(path.join(base, 'here.js'));
    for (const name of names) {
      let file;
      try { file = require.resolve(name); } catch { continue; }
      const mod = await import(pathToFileURL(file).href);
      const chromium = mod.chromium ?? mod.default?.chromium;
      if (chromium) return { chromium, cli: path.join(path.dirname(file), 'cli.js') };
    }
  }
  throw new Error(`Playwright is neither in the project (${folder}) nor in the folder that PLAYWRIGHT_AT names` +
    (at ? ` (${path.resolve(at)})` : ' (it is not set)') + `.\nGet it: ${getPlaywright(folder, at)}`);
}

// The browser, which holds nothing of any app: each start has a window of its own in it.
export async function prepare(project) {
  const { chromium, cli } = await findPlaywright(path.resolve(process.cwd(), project.folder ?? '.'));
  const host = new URL(String(project.address).replaceAll('{port}', '1').replaceAll('{data}', 'd')).hostname;
  const args = project.outside ? [] :
    [`--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE ${host}`];
  const launch = async () => {
    try { return await chromium.launch({ args }); }
    catch (e) {
      // Playwright's own words for this end in a drawn box, with a command that may find another Playwright.
      const missing = e.message.match(/Executable doesn't exist at (.*)/);
      if (!missing) throw e;
      throw new Error(`Playwright is there, but its browser isn't (nothing at ${missing[1].trim()}).\nGet it: ${getBrowser(cli)}`);
    }
  };
  const ready = { browser: null, launch };
  ready.browser = await ready.launch();
  return ready;
}

export async function finish(ready) {
  changing.clear();
  traps.clear();
  await ready?.browser.close();
}

export async function start(project, { fault, ready } = {}) {
  if (fault && !faults[fault]) throw new Error(`there is no fault called "${fault}"`);
  // Without `ready`, this start has a browser of its own, which ends with it.
  const own = ready ? null : await prepare(project);
  const at = { project, fault, errors: [], downloads: [], story: false, events: 0, pending: new Set(), offline: false, context: null, page: null, own };
  try {
    // a browser that has gone, for instance because an app brought it down, is opened again
    if (ready && !ready.browser.isConnected()) ready.browser = await ready.launch();
    at.browser = (ready ?? own).browser;
    at.app = await startApp(project);
    at.origin = new URL(at.app.address).origin;
  } catch (e) {
    await own?.browser.close();
    throw e;
  }
  return at;
}

export async function stop(at) {
  try {
    await at.context?.close().catch(() => {});
    await at.own?.browser.close();
  } finally { await endApp(at.app); }
}

async function newContext(at, phone) {
  await at.context?.close();
  at.phone = phone;
  at.hidden = null;
  at.pending.clear();
  const context = await at.browser.newContext({
    viewport: phone ? PHONE : COMPUTER,
    screen: phone ? PHONE : COMPUTER,
    isMobile: phone, hasTouch: phone, deviceScaleFactor: 1,
    locale: 'en-GB', acceptDownloads: true, ignoreHTTPSErrors: true,
  });
  at.context = context;
  context.setDefaultTimeout(10000);
  await context.exposeBinding('__screensFelt', () => { at.events++; });
  await context.addInitScript(inPage);
  if (at.fault) await context.addInitScript(plantFault, at.fault);

  if (!at.project.outside) {
    const own = url => /^(data|blob|about):/.test(url) || new URL(url).origin.replace(/^ws/, 'http') === at.origin;
    await context.route(url => !own(url.href), route => {
      // Somebody who follows a link to elsewhere would leave; here they stay, and it counts as felt.
      if (route.request().isNavigationRequest()) { at.events++; return route.fulfill({ status: 204 }); }
      return route.abort('blockedbyclient');
    });
    await context.routeWebSocket?.(url => !own(url.href), ws => ws.close());
  }

  context.on('request', r => {
    // a password or a key that has gone off to be saved
    const { secret, value } = at.typed ?? {};
    if (!secret) return;
    const said = `${r.url()}\n${r.postData() ?? ''}`;
    const ways = [value, encodeURIComponent(value), encodeURIComponent(value).replaceAll('%20', '+'), JSON.stringify(value).slice(1, -1)];
    if (ways.some(w => said.includes(w))) at.typed.sent = true;
  });
  context.on('request', r => { if (r.resourceType() !== 'eventsource') at.pending.add(r); });
  context.on('requestfinished', r => at.pending.delete(r));
  context.on('requestfailed', r => at.pending.delete(r));
  context.on('response', r => {
    const type = r.request().resourceType();
    const bad = ['fetch', 'xhr'].includes(type) ? r.status() >= 500 : r.status() >= 400;
    if (bad && !r.url().endsWith('/favicon.ico')) at.errors.push(`${r.status()} when loading ${r.url()}`);
  });
  context.on('console', m => {
    // What the browser says by itself about loading is judged above, not here.
    if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) at.errors.push(`console: ${m.text()}`);
  });
  context.on('weberror', e => at.errors.push(`not caught: ${e.error().message}`));

  await newPage(at);
  context.on('page', other => { if (other !== at.page && !at.opening) { at.events++; other.close().catch(() => {}); } });
  if (at.offline) await context.setOffline(true);
}

async function newPage(at) {
  at.opening = true;
  let page;
  try { page = await at.context.newPage(); at.page = page; }
  finally { at.opening = false; }
  page.on('download', d => {
    at.events++;
    // a story may ask what was in it; otherwise nobody wants it
    if (at.story) at.downloads.push(d);
    else d.cancel().catch(() => {});
  });
  page.on('filechooser', () => { at.events++; });
  page.on('dialog', d => {
    at.events++;
    // a story that loads the page again or closes it leaves, also when the page asks to stay
    (at.story && d.type() === 'beforeunload' ? d.accept() : d.dismiss()).catch(() => {});
  });
  at.cdp = await at.context.newCDPSession(page);
}

// Runs a function of the in-page helper, also when the page is just changing to another.
async function ask(at, name, ...args) {
  for (let i = 0; ; i++) {
    try {
      return await at.page.evaluate(([name, args]) => window.__screens[name](...args), [name, args]);
    } catch (e) {
      if (i >= 20 || !/context was destroyed|navigat|__screens|Cannot read prop.*undefined/i.test(e.message)) throw e;
      await sleep(100);
    }
  }
}

// Until nothing has moved, come or gone for a fifth of a second, nothing is being fetched and nothing is
// still under way, and for 3 seconds at most. With `known`, a screen that is as the last wait left it is
// not waited for again: that is only right before something is done to it.
async function settle(at, onSample, { known = false } = {}) {
  const until = Date.now() + 3000;
  let last = null, since = Date.now();
  while (Date.now() < until) {
    let now, moving = false;
    try { ({ picture: now, moving } = await ask(at, 'shape')); } catch { now = String(Math.random()); }
    if (onSample) await onSample();
    const busy = moving || at.pending.size > 0;
    if (known && !busy && now === at.still) return;
    known = false;
    if (now !== last || busy) { last = now; since = Date.now(); }
    else if (Date.now() - since >= QUIET) { at.still = now; return; }
    await sleep(30);
  }
  at.still = null;
}

// ---------------------------------------------------------------- places

const placeList = project => project.places ?? { [FIRST]: [] };

// The steps to a place on a computer or on a phone, or nothing where the place isn't there.
function stepsFor(project, name, phone) {
  const way = placeList(project)[name];
  return Array.isArray(way) ? way : way?.[phone ? 'phone' : 'computer'];
}

export function places(at) {
  return Object.keys(placeList(at.project)).flatMap(n => [
    ...(stepsFor(at.project, n, false) ? [n] : []),
    ...(stepsFor(at.project, n, true) ? [n + ON_PHONE] : []),
  ]);
}

// `until`: going to a place may take a minute; inside another call there are only 20 seconds.
export async function go(at, place, until = Date.now() + 55000) {
  if (!places(at).includes(place)) throw new Error(`there is no place called "${place}"`);
  const phone = place.endsWith(ON_PHONE);
  const name = phone ? place.slice(0, -ON_PHONE.length) : place;
  if (!at.context || at.phone !== phone) await newContext(at, phone);
  at.place = place;
  const steps = stepsFor(at.project, name, phone);
  await load(at, at.app.address, until, waitsNext(steps, 0));
  for (const [i, step] of steps.entries()) {
    try {
      const waits = waitsNext(steps, i + 1);
      await takeStep(at, step, until, waits);
      await settle(at);
      if (!waits) await opened(at, until);
    } catch (e) { throw new Error(`the step \`${step}\` of the place "${name}" didn't work: ${e.message}`); }
  }
  await findOut(at);
}

const isWait = step => step.startsWith('wait for ');
// Whether what comes is waited for by the next step, `open`s aside. Until then there may be nothing to
// press and nothing to type into, such as in a terminal that a page takes the place of.
const waitsNext = (steps, from) => isWait(steps.slice(from).find(s => !s.startsWith('open ')) ?? '');

const left = (until, most) => Math.max(1, Math.min(most, until - Date.now()));

async function load(at, url, until, waits = false) {
  at.hidden = null;
  await at.page.goto(url, { waitUntil: 'load', timeout: left(until, OPENING) });
  await settle(at);
  if (!waits) await opened(at, until);
}

// As long as there is nothing to press and nothing to type into, the app is still opening.
async function opened(at, limit = Infinity) {
  const from = Date.now(), until = Math.min(from + OPENING, limit);
  let waited = false;
  for (;;) {
    let some = false;
    try { some = await ask(at, 'usable'); } catch { /* the page is changing */ }
    if (some) break;
    if (Date.now() > until) {
      const seen = (await ask(at, 'words')).map(w => w.text).join(' ').slice(0, 300);
      const errors = at.errors.length ? ` The app reported: ${[...new Set(at.errors)].slice(0, 3).join('; ')}` : '';
      throw new Error(`there was nothing to press or type into after ${Math.round((Date.now() - from) / 1000)} seconds. On the screen: ${seen ? `"${seen}"` : 'no words'}.${errors}`);
    }
    waited = true;
    await sleep(100);
  }
  if (waited) await settle(at);
}

async function takeStep(at, step, until = Date.now() + 10000, waits = false) {
  let m;
  if ((m = step.match(/^press "(.*)"$/s))) {
    const thing = await named(at, 'button', m[1], left(until, 10000), { begins: true });
    await clickAt(at, await aim(at, thing));
  } else if ((m = step.match(/^type "(.*)" into "(.*)"$/s))) {
    await typeInto(at, await named(at, 'field', m[2], left(until, 10000), { begins: true }), m[1]);
  } else if ((m = step.match(/^open "(\/.*)"$/s))) {
    await load(at, new URL(m[1], at.app.address).href, until, waits);
  } else if ((m = step.match(/^wait for "(.*)"$/s))) {
    await comes(at, m[1], Math.min(until, Date.now() + COMING));
  } else {
    throw new Error('a step is `press "NAME"`, `type "WORDS" into "NAME"`, `open "/PATH"` or `wait for "NAME"`');
  }
}

// Until there is a button or a field of this name. The page may be another one by then.
async function comes(at, name, until) {
  const from = Date.now();
  for (;;) {
    let hits = [];
    try {
      const things = [...numbered(await find(at, 'button')), ...numbered(await find(at, 'field'))];
      hits = things.filter(t => t.full === name);
      if (!hits.length && name.endsWith('…')) hits = things.filter(t => t.full.startsWith(name.slice(0, -1)));
      else hits = hits.slice(0, 1);
    } catch { /* the page is changing */ }
    if (hits.length === 1) return;
    if (Date.now() > until) {
      if (hits.length) throw new Error(`more than one thing has a name that begins like "${name}": ${hits.map(t => `"${t.full}"`).join(', ')}`);
      let seen = '';
      try { seen = (await ask(at, 'words')).map(w => w.text).join(' ').slice(0, 300); } catch { /* the page is changing */ }
      throw new Error(`no button or field named "${name}" came within ${Math.round((Date.now() - from) / 1000)} seconds. On the screen: ${seen ? `"${seen}"` : 'no words'}.`);
    }
    await sleep(200);
  }
}

// ---------------------------------------------------------------- finding

async function find(at, kind, { off = false } = {}) {
  if (!at.page) await go(at, places(at)[0]);
  for (let i = 0; ; i++) {
    try { return await findOnce(at, kind, off); }
    catch (e) { if (i >= 5) throw e; await settle(at); }
  }
}

async function findOnce(at, kind, off) {
  const { result } = await at.cdp.send('Runtime.evaluate', { expression: `window.__screens.find(${JSON.stringify(kind)}, ${off})`, objectGroup: 'screens' });
  const list = await ask(at, 'described');
  const { result: props } = await at.cdp.send('Runtime.getProperties', { objectId: result.objectId, ownProperties: true });
  const things = [];
  for (const p of props) {
    if (!/^\d+$/.test(p.name)) continue;
    const i = +p.name, d = list[i];
    let name = '', from = '';
    try {
      const { nodes } = await at.cdp.send('Accessibility.getPartialAXTree', { objectId: p.value.objectId, fetchRelatives: false });
      const node = nodes[0];
      name = String(node?.name?.value ?? '').replace(/\s+/g, ' ').trim();
      const source = node?.name?.sources?.find(s => s.value?.value && !s.superseded);
      from = source ? `${source.type} ${source.attribute ?? ''} ${source.nativeSource ?? ''}` : '';
    } catch { /* the accessibility tree has nothing for it */ }
    if (!name) name = d.said; // a clickable box without a role: a screen reader reads its words
    const labelled = !!name && !/placeholder/.test(from);
    things.push({ name: name || `without a name, in the ${d.where}`, kind, index: i, unnamed: !name, labelled, ...d });
  }
  await at.cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'screens' });
  return things;
}

const numbered = things => {
  const count = new Map();
  return things.map(t => {
    const n = (count.get(t.name) ?? 0) + 1;
    count.set(t.name, n);
    return { ...t, full: n > 1 ? `${t.name} (${n})` : t.name };
  });
};

// With `begins`, as in the steps of a place, a name that ends with … stands for the one that begins like that.
async function named(at, kind, name, wait = 10000, { begins = false } = {}) {
  const until = Date.now() + wait;
  for (;;) {
    const things = numbered(await find(at, kind));
    let hits = things.filter(t => t.full === name);
    if (!hits.length && begins && name.endsWith('…')) hits = things.filter(t => t.full.startsWith(name.slice(0, -1)));
    if (hits.length === 1) return hits[0];
    if (Date.now() > until) {
      throw new Error(hits.length ? `more than one ${kind} has a name that begins like "${name}": ${hits.map(t => `"${t.full}"`).join(', ')}`
        : `there is no ${kind} named "${name}"`);
    }
    await sleep(50);
  }
}

// The thing as it is now, with its place on the screen, scrolled into view.
async function aim(at, thing) {
  let spot = await ask(at, 'spot', thing.index, thing.key);
  if (!spot) {
    const fresh = await named(at, thing.kind, thing.name);
    Object.assign(thing, fresh);
    spot = await ask(at, 'spot', thing.index, thing.key);
  }
  if (!spot) throw new Error(`the ${thing.kind} "${thing.name}" is no longer there`);
  return spot;
}

// ---------------------------------------------------------------- doing

async function clickAt(at, spot) {
  if (at.phone) await at.page.touchscreen.tap(spot.x, spot.y);
  else await at.page.mouse.click(spot.x, spot.y);
}

// What one could see change, leaving out what changes by itself.
function differences(before, after, own) {
  const count = list => {
    const m = new Map();
    for (const item of list) {
      if (own.ids.has(item.id) || own.keys.has(item.key)) continue;
      const k = item.key + '|' + item.value;
      const e = m.get(k) ?? { n: 0, pressed: item.pressed };
      e.n++;
      m.set(k, e);
    }
    return m;
  };
  const a = count(before), b = count(after), out = [];
  for (const [k, e] of a) if ((b.get(k)?.n ?? 0) !== e.n) out.push(e);
  for (const [k, e] of b) if ((a.get(k)?.n ?? 0) !== e.n) out.push(e);
  return out;
}

const changing = new Map(); // a place -> what changes there by itself
const placeKey = at => JSON.stringify([at.project.folder, at.project.start, at.project.places, at.fault, at.place]);

// Watched once for each place; where nothing can change by itself there is nothing to watch for.
async function findOut(at) {
  const place = placeKey(at);
  if (changing.has(place) || !(await ask(at, 'changesByItself'))) return;
  const first = await ask(at, 'look');
  await sleep(1100);
  const second = await ask(at, 'look');
  const byPath = new Map(first.items.map(i => [i.path, i]));
  const keysA = new Set(first.items.map(i => i.key + '|' + i.value));
  const keysB = new Set(second.items.map(i => i.key + '|' + i.value));
  const found = { paths: new Set(), keys: new Set() };
  for (const i of second.items) {
    const was = byPath.get(i.path);
    if (was && (was.value !== i.value || was.key !== i.key)) found.paths.add(i.path);
    if (!keysA.has(i.key + '|' + i.value)) found.keys.add(i.key);
  }
  for (const i of first.items) if (!keysB.has(i.key + '|' + i.value)) found.keys.add(i.key);
  changing.set(place, found);
}

async function volatileParts(at, index) {
  await findOut(at);
  const before = await ask(at, 'look', index);
  const found = changing.get(placeKey(at));
  const ids = new Set(before.items.filter(i => found?.paths.has(i.path)).map(i => i.id));
  return { own: { ids, keys: found?.keys ?? new Set() }, before };
}

const bare = url => url.replace(/[?#]+$/, '');

// Watches what comes of `act`, which presses the thing.
async function watch(at, thing, act, { scrolls = true } = {}) {
  await settle(at, null, { known: true });
  const { own, before } = await volatileParts(at, thing.index);
  const last = { thing, own, before, events: at.events, flashed: false, scrolls, excused: thing.excused };
  at.last = last;
  const words = new Set(before.words);
  await act();
  await settle(at, async () => {
    try {
      // words that show for a moment, such as "Copied", are seen as well
      for (const w of await ask(at, 'words')) {
        if (!words.has(w.text) && !own.ids.has(w.id) && !own.keys.has(w.key)) last.flashed = true;
      }
    } catch { /* the page is changing */ }
  });
  // How it looked right after the press, before any other question has touched the screen.
  last.after = await ask(at, 'look', thing.index);
}

async function felt(at) {
  const last = at.last;
  if (!last) throw new Error('nothing has been pressed');
  if (last.felt) return true;
  const result = await judge(at, last);
  if (result === true) last.felt = true;
  return result;
}

async function judge(at, last) {
  if (last.trap) {
    // told once for the thing that keeps the key, not for every button behind it
    const key = JSON.stringify([at.project.folder, at.project.start, at.fault, last.trap]);
    if (!traps.has(key)) traps.set(key, last.thing.name);
    return traps.get(key) !== last.thing.name ||
      `the Tab key stays in ${last.trap}, so it never gets to this button, nor to what else is behind`;
  }
  if (last.unreachable) return 'the Tab key never gets to it';
  if (last.excused || at.events > last.events || last.flashed) return true;
  // Asked again, when it wasn't felt at once, it looks again.
  let now = last.after ?? await ask(at, 'look', last.thing.index);
  last.after = null;
  if (bare(now.url) !== bare(last.before.url) || now.title !== last.before.title) return true;
  if (last.scrolls && now.scroll !== last.before.scroll) return true;
  if (now.fieldFocus && now.fieldFocus !== last.before.fieldFocus) return true;
  let diff = differences(last.before.items, now.items, last.own);
  if (diff.length && diff.every(d => d.pressed)) {
    // Only the thing itself looks different. Having the focus, or a finger's trace, isn't enough.
    await ask(at, 'blur');
    if (at.phone) await at.page.mouse.move(0, 0);
    await settle(at);
    now = await ask(at, 'look', last.thing.index);
    diff = differences(last.before.items, now.items, last.own);
  }
  return diff.length ? true : 'it was pressed and nothing on the screen changed';
}

async function press(at, thing) {
  const spot = await aim(at, thing);
  if (!at.phone) await at.page.mouse.move(spot.x, spot.y);
  await watch(at, thing, async () => clickAt(at, await aim(at, thing)));
}

// Along a group with the arrow keys, one way and then the other.
async function arrowTo(at, thing, walk) {
  for (const key of walk.keys) {
    for (let n = 0; n < walk.size; n++) {
      await at.page.keyboard.press(key);
      if ((await ask(at, 'focusIs', thing.index)).it) return true;
    }
  }
  return false;
}

// Tab, and inside a group the arrows, until the thing has the focus or is the one chosen. Gives { field }
// when it is chosen from a field, { trap } when something keeps the Tab key, and nothing when it is never met.
async function reach(at, thing) {
  const until = Date.now() + 12000;
  await aim(at, thing);
  // Where the focus is already, such as in an open menu or in the field above a list, it goes on from there.
  const from = await ask(at, 'focusIs', thing.index);
  if (from.walk) {
    if (from.it && from.walk.field) return { field: true };
    if (await arrowTo(at, thing, from.walk)) return { field: from.walk.field };
  }
  if (!from.writes) await ask(at, 'blur');
  const limit = 2 * (await ask(at, 'focusables')) + 10;
  const walked = new Set();
  let last = 0, same = 0;
  for (let i = 0; i < limit; i++) {
    if (Date.now() > until) throw new Error('walking to it with the Tab key took too long');
    await at.page.keyboard.press('Tab');
    const where = await ask(at, 'focusIs', thing.index);
    if (where.it) return { field: where.field };
    if (where.walk && !walked.has(where.walk.group)) {
      walked.add(where.walk.group);
      if (await arrowTo(at, thing, where.walk)) return { field: where.walk.field };
    }
    same = where.at && where.at === last ? same + 1 : 0;
    last = where.at;
    // a date has several parts, and a frame from elsewhere many things, behind one focus
    if (same >= (where.frame ? 40 : 9)) return { trap: where.name };
  }
  return null;
}

const traps = new Map(); // what keeps the Tab key -> the one button that says so

async function pressByKeyboard(at, thing) {
  const got = await reach(at, thing);
  if (!got || got.trap) { at.last = { thing, unreachable: true, trap: got?.trap }; return; }
  // Some tabs are chosen by arriving on them; then there is nothing left for Enter to do. In a list
  // under a field, "selected" only says where the arrows are.
  if (!got.field && await ask(at, 'isCurrent', thing.index)) thing.excused = true;
  await watch(at, thing, () => at.page.keyboard.press('Enter'));
  // A box to tick takes the space bar, a link only Enter. In a field, a space would only be typed.
  if (thing.link || got.field) return;
  // An answer that is on its way is waited for: pressing again would press twice.
  const until = Date.now() + 3000;
  while ((await felt(at)) !== true) {
    if (Date.now() > until || !(at.pending.size || await ask(at, 'stillToCome'))) break;
    await sleep(100);
    await settle(at);
  }
  if (at.last.felt) return;
  const again = await reach(at, thing);
  if (!again || again.trap) return;
  await watch(at, thing, () => at.page.keyboard.press(' '), { scrolls: false });
}

// What is typed into a field that is only for something in particular.
function fitting(thing, words) {
  const inside = (n, lo, hi) => Math.min(Math.max(n, lo ?? -Infinity), hi ?? Infinity);
  const clamp = (value, lo, hi) => (lo && value < lo ? lo : hi && value > hi ? hi : value);
  const { type, min, max } = thing;
  const dmy = iso => iso.slice(8, 10) + iso.slice(5, 7) + iso.slice(0, 4);
  switch (type) {
    case 'number': {
      const n = inside(4827, min === '' ? null : +min, max === '' ? null : +max);
      return { keys: [String(n)], value: String(n) };
    }
    case 'digits': { const s = '4827'.slice(0, thing.maxLength > 0 ? thing.maxLength : 4); return { keys: [s], value: s }; }
    case 'email': return { keys: ['ada.lovelace@example.com'], value: 'ada.lovelace@example.com' };
    case 'url': return { keys: ['https://example.com/heron'], value: 'https://example.com/heron' };
    case 'tel': return { keys: ['+45 12 34 56 78'], value: '+45 12 34 56 78' };
    case 'date': { const v = clamp('2027-03-14', min, max); return { keys: [dmy(v)], value: v }; }
    case 'time': { const v = clamp('15:45', min, max); return { keys: [v.replace(':', '')], value: v }; }
    case 'datetime-local': {
      const v = clamp('2027-03-14T15:45', min, max);
      return { keys: [dmy(v), 'ArrowRight', v.slice(11).replace(':', '')], value: v };
    }
    case 'month': { const v = clamp('2027-03', min, max); return { keys: [v.slice(5), 'ArrowRight', v.slice(0, 4)], value: v }; }
    case 'week': { const v = clamp('2027-W11', min, max); return { keys: [v.slice(6), v.slice(0, 4)], value: v }; }
    default: {
      let s = words;
      if (thing.maxLength > 0) s = s.slice(0, thing.maxLength);
      if (!thing.lines) s = s.replace(/[\r\n]+/g, ' ');
      return { keys: [s], value: s };
    }
  }
}

async function typeInto(at, thing, words) {
  const { keys, value } = fitting(thing, words);
  await clickAt(at, await aim(at, thing));
  // known before the first key: what is sent while one types counts
  at.typed = { name: thing.full ?? thing.name, value, type: thing.type, excused: thing.excused,
    search: thing.search, hidden: thing.hidden, secret: thing.secret, sent: false };
  const special = ['date', 'time', 'datetime-local', 'month', 'week'].includes(thing.type);
  if (special) await ask(at, 'firstPart', thing.index);
  else {
    await at.page.keyboard.press('ControlOrMeta+a');
    await at.page.keyboard.press('Backspace');
  }
  for (const k of keys) {
    if (k === 'ArrowRight') await at.page.keyboard.press(k);
    else await at.page.keyboard.type(k, { delay: 5 });
  }
}

async function typeAndSettle(at, thing, words) {
  await typeInto(at, thing, words);
  await settle(at);
}

// The situation. What a search then hides is still given by `find`, so that a test that was made for it
// finds it, but it is not pressed, and nothing is asked of it.
async function wordsTyped(at, field) {
  const names = async kind => (await find(at, kind)).map(t => t.name);
  const before = field.search ? { button: await names('button'), field: await names('field') } : null;
  await typeAndSettle(at, field, ORDINARY);
  if (!before) return;
  // a search that waits for the typing to stop, or asks the server
  const until = Date.now() + 2000;
  while (Date.now() < until && (at.pending.size || await ask(at, 'stillToCome'))) { await sleep(100); await settle(at); }
  at.hidden = before;
}

async function findWithHidden(at, kind) {
  const things = await find(at, kind);
  if (!at.hidden) return things;
  const now = new Map();
  for (const t of things) now.set(t.name, (now.get(t.name) ?? 0) + 1);
  const gone = [];
  for (const name of at.hidden[kind]) {
    if (now.get(name) > 0) now.set(name, now.get(name) - 1);
    else gone.push({ name, kind, hiddenBySearch: true });
  }
  return [...things, ...gone];
}

async function reloadAfterTyping(at, thing, words) {
  const until = Date.now() + 18000;
  await typeAndSettle(at, thing, words);
  await sleep(2000);
  // Without the network a page can only be loaded again when the app can serve itself.
  if (at.offline && !(await at.page.evaluate(() => !!navigator.serviceWorker?.controller))) {
    at.typed.excused = true;
    return;
  }
  // the focus stays in the field: what keeps its words by itself does so while one stands in it
  await go(at, at.place, until);
}

// ---------------------------------------------------------------- "are the words still there?"

function shapes({ value, type }) {
  if (type === 'number' || type === 'digits') return [value, Number(value).toLocaleString('en-GB'), Number(value).toLocaleString('da-DK')];
  if (type === 'date') {
    const d = new Date(value + 'T12:00:00');
    const say = (l, o) => d.toLocaleDateString(l, o);
    return [value, say('en-GB'), say('en-US'), say('da-DK'), say('en-GB', { day: 'numeric', month: 'long' }),
      say('en-GB', { day: 'numeric', month: 'short' }), say('en-US', { month: 'long', day: 'numeric' }), say('en-US', { month: 'short', day: 'numeric' })];
  }
  return [value];
}

async function stillThere(at) {
  const tidy = s => String(s).replace(/\s+/g, ' ').trim().toLowerCase();
  const seen = tidy((await ask(at, 'everythingSaid')).join('\n'));
  return shapes(at.typed).some(s => seen.includes(tidy(s)));
}

// Words that a field hides are looked up in the field itself. null when the field isn't there.
async function inField(at) {
  const field = numbered(await find(at, 'field')).find(t => t.full === at.typed.name);
  return field ? (await ask(at, 'value', field.index)) === at.typed.value : null;
}

async function keepsWords(at) {
  if (!at.typed) throw new Error('no words were typed');
  if (at.typed.search) return true;
  const kept = async () => (await stillThere(at)) || (at.typed.hidden && (await inField(at)) === true);
  if (await kept()) return true;
  // a password or a key that has been saved isn't lost, also when it is never shown again
  if (at.typed.secret && (await inField(at)) === null) {
    if (at.typed.sent || await ask(at, 'stored', at.typed.value)) return true;
  }
  const { before, thing } = at.last ?? {};
  const back = [];
  // As a person would come back: back in the history, the tab one was on, the place's steps,
  // the same button once more, and in the end by loading the place again.
  if (before && at.page.url() !== before.url) back.push(() => at.page.goBack());
  for (const name of at.currentBefore ?? []) back.push(async () => clickAt(at, await aim(at, await named(at, 'button', name, 500))));
  for (const step of stepsFor(at.project, at.place.replace(ON_PHONE, ''), at.phone) ?? []) {
    if (step.startsWith('press ')) back.push(() => takeStep(at, step));
  }
  if (thing) back.push(async () => clickAt(at, await aim(at, await named(at, 'button', thing.full ?? thing.name, 500))));
  const until = Date.now() + 15000;
  back.push(() => go(at, at.place, until));
  for (const way of back) {
    if (Date.now() > until) break;
    try { await way(); await settle(at); }
    catch (e) {
      // where loading the place again has to wait for something, there may not be time for that here
      if (way === back.at(-1) && (stepsFor(at.project, at.place.replace(ON_PHONE, ''), at.phone) ?? []).some(isWait)) throw e;
      continue;
    }
    if (await kept()) return true;
  }
  return `"${at.typed.value}" was typed into "${at.typed.name}", and it is gone, also after coming back`;
}

// ---------------------------------------------------------------- the form's parts

export const kinds = {
  button: { find: at => findWithHidden(at, 'button') },
  field: { find: at => findWithHidden(at, 'field') },
};

export const situations = {
  'words have been typed into a field': { of: 'field', make: wordsTyped },
  'the network is gone': { of: null, make: async at => { at.offline = true; await at.context.setOffline(true); } },
  'the page was loaded again': { of: null, make: async at => { await sleep(2000); await go(at, at.place, Date.now() + 16000); } },
};

export const actions = {
  'is pressed': {
    of: 'button',
    do: async (at, thing) => {
      if (thing.hiddenBySearch) { at.last = { thing, felt: true }; return; }
      at.currentBefore = await ask(at, 'current', 'names');
      await press(at, thing);
    },
  },
  'is pressed with the keyboard': { of: 'button', fits: at => at.phone !== true, do: (at, thing) => thing.hiddenBySearch ? void (at.last = { thing, felt: true }) : pressByKeyboard(at, thing) },
  'is typed into with "{WORDS}"': { of: 'field', do: (at, thing, words) => thing.hiddenBySearch ? undefined : typeAndSettle(at, thing, words) },
  'is typed into with "{WORDS}" before the page is loaded again': { of: 'field', do: (at, thing, words) => thing.hiddenBySearch ? undefined : reloadAfterTyping(at, thing, words) },
};

// Measures the thing, finding it again if it has been drawn anew, and leaves the screen scrolled as it was.
async function spotOf(at, thing) {
  let m = await ask(at, 'measure', thing.index, thing.key);
  if (!m) {
    Object.assign(thing, await named(at, thing.kind, thing.full ?? thing.name));
    m = await ask(at, 'measure', thing.index, thing.key);
  }
  if (!m) throw new Error(`the ${thing.kind} "${thing.name}" is no longer there`);
  return m;
}

// For what is only for phones.
const onPhone = at => at.phone !== false;

export const promises = {
  'has a name': { of: 'button', looks: true, kept: (at, thing) => !thing.unnamed || 'a screen reader has nothing to say for it' },

  'is large enough for a finger': {
    of: 'button', looks: true, fits: onPhone,
    kept: async (at, thing) => {
      if (!at.phone) return true;
      const m = await spotOf(at, thing);
      if (m.inSentence) return true;
      return (m.width >= 43.5 && m.height >= 43.5) || `a finger has ${Math.round(m.width)} by ${Math.round(m.height)} of it`;
    },
  },

  'has nothing lying over it': {
    of: 'button', looks: true,
    kept: async (at, thing) => {
      const m = await spotOf(at, thing);
      return m.over ? `whoever presses its middle presses ${m.over}` : true;
    },
  },

  'shows that it was felt': { of: 'button', looks: true, kept: at => felt(at) },

  'keeps the words': { of: 'button', kept: at => keepsWords(at) },

  'has a name that says what belongs into it': {
    of: 'field', looks: true,
    kept: (at, thing) => thing.labelled || (thing.unnamed ? 'it has no name' : `its only name is the example "${thing.name}", which is gone once one types`),
  },

  'holds exactly that': {
    of: 'field', looks: true,
    kept: async (at, thing) => {
      await ask(at, 'spot', thing.index, thing.key).then(spot => spot ?? aim(at, thing));
      const holds = await ask(at, 'value', thing.index);
      const want = at.typed.value;
      const same = holds === want || (at.typed.type === 'number' && holds !== '' && Number(holds) === Number(want));
      return same || `"${want}" was typed and it holds "${holds}"`;
    },
  },

  'still holds that': {
    of: 'field', looks: true,
    kept: async (at, thing) => {
      const typed = at.typed;
      if (typed.excused) return true;
      let now;
      try { now = await named(at, 'field', typed.name, 2000); }
      catch { return (await stillThere(at)) || `after loading again the field isn't there, and "${typed.value}" isn't shown`; }
      const holds = await ask(at, 'value', now.index);
      if (holds === typed.value) return true;
      return (await stillThere(at)) || `"${typed.value}" was typed, and after loading again it holds "${holds}"`;
    },
  },

  'the app reports no error': {
    of: null, looks: true,
    kept: at => {
      // without the network, the browser's own word about it is no fault of the app
      const errors = at.errors.filter(e => !(at.offline && /ERR_INTERNET_DISCONNECTED/.test(e)));
      return errors.length ? [...new Set(errors)].slice(0, 5).join('; ') : true;
    },
  },

  "the screen can't be pushed sideways on a phone": {
    of: null, looks: true, fits: onPhone,
    kept: async at => {
      if (!at.phone) return true;
      const wide = await ask(at, 'sideways', PHONE.width);
      return wide ? `${wide} can be pushed sideways` : true;
    },
  },
};

// Nothing is asked of what a search has hidden.
for (const promise of Object.values(promises)) {
  const { kept } = promise;
  promise.kept = (at, thing, ...rest) => thing?.hiddenBySearch ? true : kept(at, thing, ...rest);
}

export const { steps, sights } = stories({ find, numbered, ask, settle, aim, clickAt, load, opened, newPage });

export const faults = {
  'a button without a name': 'a button shows only a coloured square and says nothing to a screen reader',
  'a tiny button': 'a button is 20 by 20',
  'a covered button': 'something invisible lies over a button',
  'a dead button': 'a button does nothing when it is pressed',
  'a button for the mouse only': 'something that can be pressed with the mouse cannot be reached with the keyboard',
  'an error nobody catches': 'the app throws an error that nobody catches',
  'a page too wide': 'something is wider than the screen of a phone',
  'a field named by its example only': 'a field has only an example inside as its name',
  'a field that changes words': 'a field turns what is typed into capital letters',
  'a button that loses words': 'a button empties the fields and keeps nothing of them',
  'a field that forgets': 'a field is empty after the page is loaded again',
};
