// What runs inside the app's page. Both functions are sent to the browser as they are,
// so they use nothing from outside themselves. The app's own page is never written to.

export function inPage() {
  // What listens for a click, so that a box that is pressed is found whatever it is made of.
  const listening = new WeakSet();
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, ...rest) {
    if (type === 'click' && this instanceof Element) listening.add(this);
    return add.call(this, type, ...rest);
  };

  // What could change the screen later: timers that wait, and whatever sends things by itself.
  const timers = new Map(); // id -> { due, delay, depth, every }
  let depth = 0, others = false, frameAsked = -1e9;
  const later = (name, every) => {
    const set = window[name];
    window[name] = function (run, delay, ...args) {
      if (typeof run !== 'function') { others = true; return set.call(window, run, delay, ...args); }
      const ms = Math.max(0, Number(delay) || 0);
      const timer = { delay: ms, due: performance.now() + ms, depth: depth + 1, every };
      const id = set.call(window, function () {
        if (every) timer.due = performance.now() + ms; else timers.delete(id);
        const outer = depth;
        depth = timer.depth;
        try { return run.apply(this, args); } finally { depth = outer; }
      }, delay);
      timers.set(id, timer);
      return id;
    };
  };
  later('setTimeout', false);
  later('setInterval', true);
  for (const name of ['clearTimeout', 'clearInterval']) {
    const clear = window[name];
    window[name] = function (id) { timers.delete(id); return clear.call(window, id); };
  }
  const frame = window.requestAnimationFrame;
  window.requestAnimationFrame = function (run) { frameAsked = performance.now(); return frame.call(window, run); };
  for (const name of ['WebSocket', 'EventSource', 'Worker', 'SharedWorker']) {
    if (window[name]) window[name] = new Proxy(window[name], { construct(C, args, N) { others = true; return Reflect.construct(C, args, N); } });
  }
  // a short wait that something has asked for; what goes on asking for ever is left out after three
  const soon = () => [...timers.values()].some(t => !t.every && t.delay <= 500 && t.depth <= 3);
  // whether anything here may change within the next second and a half without being touched
  const restless = () => others || performance.now() - frameAsked < 200 || [...timers.values()].some(t => t.due - performance.now() <= 1500);
  // something has been asked for that hasn't happened yet, and comes within the time a promise is waited for
  const waiting = () => [...timers.values()].some(t => !t.every && t.depth <= 3 && t.due - performance.now() <= 3000);
  const clocks = { listening, soon, restless, waiting };

  // Things that come from the browser and not from the screen count as felt.
  const tell = () => { try { window.__screensFelt?.(); } catch { /* not there yet */ } };
  const also = (owner, name, result) => { if (owner?.[name]) owner[name] = function () { tell(); return result?.(...arguments); }; };
  also(window, 'print');
  also(navigator, 'share', () => Promise.resolve());
  also(window.Notification, 'requestPermission', () => Promise.resolve('default'));
  also(navigator.geolocation, 'getCurrentPosition');
  add.call(window, 'invalid', tell, true); // the browser's "Please fill in this field"
  add.call(window, 'click', e => {
    const a = e.composedPath().find(n => n instanceof Element && n.matches('a[href]'));
    if (a && !/^(https?:|javascript:|#)/i.test(a.href) && /^[a-z]+:/i.test(a.getAttribute('href'))) tell();
  });

  if (window !== window.top) { window.__screens = clocks; return; }

  const style = el => el.ownerDocument.defaultView.getComputedStyle(el);
  const up = el => el.parentElement ?? el.getRootNode()?.host ?? el.ownerDocument.defaultView?.frameElement ?? null;
  const closest = (el, test) => { for (; el; el = up(el)) if (test(el)) return el; return null; };
  const is = (el, sel) => el.matches(sel);
  const tidy = s => (s ?? '').replace(/\s+/g, ' ').trim();

  // every element, in shadow roots and in frames of the same app too, in the order of the page
  function all(root = document, out = []) {
    for (const el of root.querySelectorAll('*')) {
      out.push(el);
      if (el.shadowRoot) all(el.shadowRoot, out);
      if (el.tagName === 'IFRAME' || el.tagName === 'FRAME') {
        try { if (el.contentDocument?.body) all(el.contentDocument, out); } catch { /* from elsewhere */ }
      }
    }
    return out;
  }

  // where a frame's content starts, seen from the top window
  function offset(el) {
    let x = 0, y = 0;
    for (let f = el.ownerDocument.defaultView.frameElement; f; f = f.ownerDocument.defaultView.frameElement) {
      const r = f.getBoundingClientRect(), s = style(f);
      x += r.left + f.clientLeft + parseFloat(s.paddingLeft);
      y += r.top + f.clientTop + parseFloat(s.paddingTop);
    }
    return { x, y };
  }

  const painted = el => el.checkVisibility({ visibilityProperty: true, opacityProperty: true, contentVisibilityAuto: true });

  function ownBox(el) {
    let r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) {
      for (const child of el.children) {
        const c = child.getBoundingClientRect();
        if (c.width >= 2 && c.height >= 2 && style(el).overflow === 'visible') return c;
      }
    }
    return r;
  }

  // The part of the element that somebody can get to see, or null.
  function box(el) {
    if (!painted(el)) return null;
    const own = ownBox(el);
    const r = { l: own.left, t: own.top, r: own.right, b: own.bottom };
    if (r.r - r.l < 2 || r.b - r.t < 2) return null;
    const doc = el.ownerDocument, win = doc.defaultView;
    let fixed = false, escaping = false;
    for (let a = el; a && a !== doc.body && a !== doc.documentElement; a = a.parentElement ?? a.getRootNode()?.host) {
      const s = style(a);
      if (/^rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)$|^rect\(1px/.test(s.clip) || /inset\((50|100)%/.test(s.clipPath)) return null;
      if (a !== el && !(escaping && s.position === 'static')) {
        escaping = false;
        const c = a.getBoundingClientRect();
        for (const [lo, hi, over, size, room, pos] of [['l', 'r', s.overflowX, 'scrollWidth', 'clientWidth', 'scrollLeft'], ['t', 'b', s.overflowY, 'scrollHeight', 'clientHeight', 'scrollTop']]) {
          if (over === 'visible') continue;
          const from = lo === 'l' ? c.left : c.top, to = lo === 'l' ? c.right : c.bottom;
          if (/auto|scroll/.test(over) && a[size] > a[room] + 1) {
            if (r[hi] - from + a[pos] <= 0 || r[lo] - from + a[pos] >= a[size]) return null;
            const length = Math.min(r[hi] - r[lo], to - from);
            r[lo] = Math.min(Math.max(r[lo], from), to - length);
            r[hi] = r[lo] + length;
          } else {
            r[lo] = Math.max(r[lo], from);
            r[hi] = Math.min(r[hi], to);
          }
          if (r[hi] - r[lo] < 1) return null;
        }
      }
      if (s.position === 'absolute') escaping = true;
      if (s.position === 'fixed') { fixed = true; break; }
    }
    if (fixed) {
      if (r.r <= 0 || r.b <= 0 || r.l >= win.innerWidth || r.t >= win.innerHeight) return null;
    } else {
      const root = doc.documentElement;
      const hides = axis => [root, doc.body].some(e => /hidden|clip/.test(style(e)['overflow' + axis]));
      if (r.r + win.scrollX <= 0 || r.b + win.scrollY <= 0) return null;
      if (r.l + win.scrollX >= (hides('X') ? win.innerWidth + win.scrollX : root.scrollWidth)) return null;
      if (r.t + win.scrollY >= (hides('Y') ? win.innerHeight + win.scrollY : root.scrollHeight)) return null;
    }
    const frame = win.frameElement;
    if (frame && !box(frame)) return null;
    return r;
  }

  // What is seen of a thing: itself, or for a box to tick that is drawn by its label, the label.
  function face(el) {
    if (el.tagName === 'INPUT' && /checkbox|radio|file/.test(el.type)) {
      const r = el.getBoundingClientRect();
      if (!box(el) || r.width < 8) for (const label of el.labels ?? []) if (box(label)) return label;
    }
    return box(el) ? el : null;
  }

  function hit(x, y, doc = document) {
    let el = doc.elementFromPoint(x, y);
    while (el?.shadowRoot) {
      const inner = el.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === el) break;
      el = inner;
    }
    if (el && /^I?FRAME$/.test(el.tagName)) {
      try {
        const r = el.getBoundingClientRect(), s = style(el);
        return hit(x - r.left - el.clientLeft - parseFloat(s.paddingLeft), y - r.top - el.clientTop - parseFloat(s.paddingTop), el.contentDocument) ?? el;
      } catch { /* from elsewhere */ }
    }
    return el;
  }

  // does a press on `at` press `el`?
  const reaches = (at, el) => !!closest(at, n => n === el || (n.tagName === 'LABEL' && n.control === el));

  const TYPED = /^(text|search|email|password|number|tel|url|date|time|datetime-local|month|week)$/;
  const writes = el => (el.tagName === 'TEXTAREA') || (el.tagName === 'INPUT' && TYPED.test(el.type)) ||
    (el.isContentEditable && !el.parentElement?.isContentEditable) ||
    (is(el, '[role=textbox],[role=searchbox]') && !el.querySelector('input,textarea'));
  const locked = el => el.readOnly || el.getAttribute('aria-readonly') === 'true';
  const PRESSED = 'button,a[href],area[href],summary,select,input,[onclick],' +
    ['button', 'link', 'tab', 'checkbox', 'radio', 'switch', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'treeitem'].map(r => `[role=${r}]`).join(',');

  const listens = el => !!el.ownerDocument.defaultView.__screens?.listening.has(el) || (el.ownerDocument === document && listening.has(el));
  const pointer = el => style(el).cursor === 'pointer';

  function candidates(kind, elements) {
    if (kind === 'field') return elements.filter(el => writes(el) && !locked(el));
    const sure = new Set(elements.filter(el => is(el, PRESSED) && !(el.tagName === 'INPUT' && el.type === 'hidden') &&
      !(writes(el) && !(locked(el) && (pointer(el) || listens(el))))));
    const holds = new Set();
    for (const el of [...sure, ...elements.filter(writes)]) for (let a = up(el); a; a = up(a)) holds.add(a);
    const guessed = new Set();
    for (const el of elements) {
      if (sure.has(el) || holds.has(el) || writes(el)) continue;
      if (/^(HTML|BODY|IFRAME|LABEL|OPTION|UL|OL|TABLE|TBODY|FORM|MAIN|NAV|SECTION)$/.test(el.tagName)) continue;
      const hand = pointer(el) && !(up(el) && pointer(up(el)));
      const small = listens(el) && el.getBoundingClientRect().height <= 120 && (tidy(el.textContent) || el.querySelector('img,svg'));
      if (!hand && !small) continue;
      if (closest(up(el), n => sure.has(n) || guessed.has(n) || n.tagName === 'LABEL')) continue;
      guessed.add(el);
    }
    return elements.filter(el => sure.has(el) || guessed.has(el));
  }

  // a layer that is meant to lie over the rest: a dialog, a menu, a shaded backdrop with something in it
  function layer(el) {
    return closest(el, n => {
      if (is(n, 'dialog,[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[aria-modal=true],[popover]')) return true;
      const s = style(n);
      if (s.position !== 'fixed') return false;
      const r = n.getBoundingClientRect(), colour = s.backgroundColor;
      return r.width * r.height >= 0.9 * innerWidth * innerHeight && !/transparent|, 0\)$/.test(colour) && !!n.querySelector('button,a[href],input,textarea');
    });
  }

  function scrollTo(el) {
    const kept = [];
    for (let a = up(el); a; a = up(a)) {
      const s = style(a);
      if (/hidden|clip/.test(s.overflowX + s.overflowY)) kept.push([a, a.scrollLeft, a.scrollTop]);
    }
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    for (const [a, l, t] of kept) if (a !== a.ownerDocument.documentElement) { a.scrollLeft = l; a.scrollTop = t; }
  }

  const middle = el => {
    const r = box(el), o = offset(el);
    return r && { x: (r.l + r.r) / 2 + o.x, y: (r.t + r.b) / 2 + o.y };
  };

  const scrolls = () => [window, ...all().filter(e => e.scrollLeft || e.scrollTop)].map(e => e === window ? [e, scrollX, scrollY] : [e, e.scrollLeft, e.scrollTop]);
  const restore = saved => {
    const known = new Set(saved.map(([e]) => e));
    for (const e of all()) if ((e.scrollLeft || e.scrollTop) && !known.has(e)) { e.scrollLeft = 0; e.scrollTop = 0; }
    saved.forEach(([e, x, y]) => e === window ? window.scrollTo({ left: x, top: y, behavior: 'instant' }) : (e.scrollLeft = x, e.scrollTop = y));
  };

  // is the element behind an open layer, so that it cannot be used now?
  function behind(el, seen) {
    scrollTo(seen);
    const m = middle(seen);
    const top = m && hit(m.x, m.y);
    if (!top || reaches(top, el) || reaches(top, seen)) return false;
    const over = layer(top);
    return !!over && !closest(el, n => n === over);
  }

  const keyOf = el => `${el.tagName}|${el.id}|${el.getAttribute('type') ?? ''}|${el.getAttribute('name') ?? ''}`;

  function where(el) {
    const m = middle(el) ?? { x: 0, y: 0 };
    const x = m.x + scrollX, y = m.y + scrollY;
    const h = Math.max(innerHeight, document.documentElement.scrollHeight);
    const row = y < h / 3 ? 'top' : y > 2 * h / 3 ? 'bottom' : 'middle';
    const col = x < innerWidth / 3 ? 'left' : x > 2 * innerWidth / 3 ? 'right' : '';
    return [row, col].filter(Boolean).join(' ');
  }

  // pressed, and the others of its group aren't
  function pressedAmongOthers(el) {
    for (let a = up(el); a; a = up(a)) {
      const near = /^(BODY|MAIN|HTML)$/.test(a.tagName) ? [...a.children] : [...a.querySelectorAll(PRESSED)];
      const others = near.filter(n => n !== el && is(n, PRESSED));
      if (!others.length) continue;
      const toggles = others.filter(n => n.hasAttribute('aria-pressed'));
      return toggles.length > 0 && toggles.every(n => n.getAttribute('aria-pressed') === 'false');
    }
    return false;
  }

  const wordsFor = el => [el.getAttribute('aria-label'), el.placeholder, el.name, ...[...(el.labels ?? [])].map(l => l.textContent)].join(' ');
  const searches = el => el.type === 'search' || el.getAttribute('role') === 'searchbox' || el.enterKeyHint === 'search' ||
    !!closest(el, n => n.getAttribute('role') === 'search' || n.tagName === 'SEARCH') || /\b(search|find|filter|søg)\b/i.test(wordsFor(el));
  const hides = el => el.type === 'password' || !['', 'none', undefined].includes(style(el).webkitTextSecurity);
  const secret = el => hides(el) || /\b(api[ _-]?key|key|secret|token|nøgle)\b/i.test(wordsFor(el));

  // words that are only kept with a button: the form's own, or a "Save" in the same part of the page
  const PART = 'form,dialog,[role=dialog],section,article,fieldset';
  function saved(el) {
    if (el.form && [...el.form.ownerDocument.querySelectorAll('button,input[type=submit],input[type=image]')]
      .some(b => b.form === el.form && b.type !== 'button' && b.type !== 'reset' && painted(b))) return true;
    for (let a = up(el); a; a = up(a)) {
      const there = [...a.querySelectorAll('button,input[type=submit],input[type=button],[role=button]')].some(b => {
        const part = b.closest(PART);
        return painted(b) && (!part || part.contains(el)) && /^\W*(save|store|apply|update|ok|gem)\b/i.test(tidy(b.getAttribute('aria-label') || b.textContent || b.value));
      });
      if (there) return true;
      if (is(a, PART)) break;
    }
    return false;
  }

  // "shows already what it leads to"
  function current(el) {
    // on the thing, or on what wraps only it
    for (let a = el; a && !/^(BODY|HTML)$/.test(a.tagName); a = up(a)) {
      if (a !== el && (is(a, PRESSED) || a.querySelectorAll(PRESSED).length !== 1 || tidy(a.textContent) !== tidy(el.textContent))) break;
      const now = a.getAttribute('aria-current');
      if (a.getAttribute('aria-selected') === 'true' || (now && now !== 'false')) return true;
    }
    const role = el.getAttribute('role');
    // a switch or a box to tick can be turned back: pressing it has to show
    if (role === 'switch') return false;
    if (el.type === 'radio' && el.checked) return true;
    if (el.getAttribute('aria-checked') === 'true' && !/^(checkbox|menuitemcheckbox)$/.test(role) && el.type !== 'checkbox') return true;
    if (el.hasAttribute('aria-pressed')) return el.getAttribute('aria-pressed') === 'true' && pressedAmongOthers(el);
    if (el.tagName === 'A' && el.href.replace(/#$/, '') === el.ownerDocument.location.href.replace(/#$/, '')) return true;
    const marked = n => [...n.classList].some(c => /^(is-)?(active|current|selected)$/.test(c));
    const siblings = [...(el.parentElement?.children ?? [])].filter(n => n !== el && n.tagName === el.tagName);
    return marked(el) && siblings.length > 0 && !siblings.some(marked);
  }

  // a list or a colour to choose from is opened by the browser itself, which is its question
  const opensItsOwn = el => el.tagName === 'SELECT' || (el.tagName === 'INPUT' && el.type === 'color');

  // a field that is there to search or to send something
  function sends(el) {
    if (el.type === 'search' || el.type === 'password' || el.getAttribute('role') === 'searchbox') return true;
    if (closest(el, n => n.getAttribute('role') === 'search' || n.tagName === 'SEARCH')) return true;
    if (/^(search|send)$/.test(el.enterKeyHint ?? '')) return true;
    const words = [el.getAttribute('aria-label'), el.placeholder, el.name, ...[...(el.labels ?? [])].map(l => l.textContent)].join(' ');
    if (/\b(search|find|filter|message|søg)\b/i.test(words)) return true;
    const around = el.form ?? el.parentElement;
    return [...(around?.querySelectorAll('button,input[type=submit],[role=button]') ?? [])]
      .some(b => /^\W*(send|search|find|post|add|log ?in|sign ?in|sign ?up|submit|subscribe|go|reply|ask)\b/i.test(tidy(b.textContent || b.value || b.getAttribute('aria-label'))));
  }

  let found = [];
  const ids = new WeakMap();
  let nextId = 1;
  const id = el => ids.get(el) ?? (ids.set(el, nextId), nextId++);

  const switchedOff = el => el.matches(':disabled') || !!closest(el, n => n.hasAttribute('inert') || n.getAttribute('aria-disabled') === 'true');
  const openModal = elements => elements.filter(e => (e.tagName === 'DIALOG' && e.matches(':modal')) || (e.getAttribute('aria-modal') === 'true' && painted(e))).pop();

  // With `off`, also what is switched off: for the stories, which say so or ask for it.
  function find(kind, off = false) {
    const saved = scrolls();
    const elements = all();
    const modal = openModal(elements);
    found = candidates(kind, elements).filter(el => {
      if (!off && switchedOff(el)) return false;
      if (modal && !closest(el, n => n === modal)) return false;
      const seen = face(el);
      return !!seen && !behind(el, seen);
    });
    restore(saved);
    return found.slice();
  }

  // what Node needs to know about each thing that find() gave
  function described() {
    return found.map(el => {
      const input = el.tagName === 'INPUT';
      const type = input && TYPED.test(el.type) ? (el.type === 'text' && /numeric|decimal/.test(el.inputMode) ? 'digits' : el.type) : 'text';
      const button = el.tagName === 'INPUT' && /button|submit|reset/.test(el.type) ? el.value : '';
      const image = [...el.querySelectorAll('img[alt]')].map(i => i.alt).join(' ');
      return {
        said: tidy(el.getAttribute('aria-label') || (writes(el) ? '' : el.innerText || image || button) || el.title).slice(0, 80),
        placeholder: tidy(el.getAttribute('placeholder') || el.getAttribute('aria-placeholder')),
        where: where(el), key: keyOf(el), type,
        min: el.min ?? '', max: el.max ?? '', maxLength: el.maxLength ?? -1,
        lines: el.tagName === 'TEXTAREA' || el.isContentEditable || el.getAttribute('aria-multiline') === 'true',
        link: el.tagName === 'A' || el.getAttribute('role') === 'link',
        excused: writes(el) ? sends(el) || saved(el) : current(el) || opensItsOwn(el),
        ...(writes(el) ? { search: searches(el), hidden: hides(el), secret: secret(el) } : {}),
      };
    });
  }

  function spot(index, key) {
    const el = found[index];
    if (!el?.isConnected || (key && keyOf(el) !== key)) return null;
    const seen = face(el);
    if (!seen) return null;
    scrollTo(seen);
    return middle(seen);
  }

  function inSentence(el) {
    if (!(el.tagName === 'A' || el.getAttribute('role') === 'link') || style(el).display !== 'inline') return false;
    let block = el.parentElement;
    while (block && style(block).display === 'inline') block = block.parentElement;
    if (!block) return false;
    const walk = el.ownerDocument.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    let others = '';
    for (let n; (n = walk.nextNode());) if (!n.parentElement.closest('a,button,[role=link]')) others += n.textContent;
    return /\p{L}{2,}/u.test(others);
  }

  // null when the thing is no longer the one that was found
  function measure(index, key) {
    const el = found[index];
    if (!el?.isConnected || keyOf(el) !== key || !face(el)) return null;
    const saved = scrolls();
    try { return measured(el); } finally { restore(saved); }
  }

  function measured(el) {
    const seen = face(el);
    scrollTo(seen);
    const m = middle(seen);
    const top = hit(m.x, m.y);
    const mine = (x, y) => { const h = hit(x, y); return !!h && (reaches(h, el) || reaches(h, seen)); };
    let over = null;
    if (!top || !(reaches(top, el) || reaches(top, seen))) {
      over = top ? `the <${top.tagName.toLowerCase()}>${tidy(top.textContent) ? ` "${tidy(top.textContent).slice(0, 40)}"` : ''} over it` : 'nothing';
    }
    // how far around the middle a touch still reaches it
    const run = (dx, dy) => { let n = 0; while (n < 60 && mine(m.x + dx * (n + 1), m.y + dy * (n + 1))) n++; return n; };
    const scale = visualViewport?.scale ?? 1;
    const r = box(seen);
    return {
      over,
      inSentence: inSentence(el),
      // when the middle is covered, that is another sentence's business; judge the size of the box
      width: (over ? r.r - r.l : run(-1, 0) + run(1, 0) + 1) * scale,
      height: (over ? r.b - r.t : run(0, -1) + run(0, 1) + 1) * scale,
    };
  }

  const words = () => {
    const out = [];
    for (const el of all()) {
      if (/^(SCRIPT|STYLE|NOSCRIPT|HEAD|TITLE|META|TEMPLATE|OPTION)$/.test(el.tagName)) continue;
      const text = tidy([...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' '));
      if (text && painted(el)) {
        const r = el.getBoundingClientRect(), o = offset(el);
        if (r.width > 1 && r.height > 1) out.push({ id: id(el), key: `${el.tagName}|${Math.round(r.left + o.x + scrollX)}|${Math.round(r.top + o.y + scrollY)}`, text });
      }
    }
    return out;
  };

  // everything that could be seen to change
  function look(index) {
    const target = found[index];
    const items = [];
    const paths = new Map();
    const path = el => {
      if (!el) return '';
      if (!paths.has(el)) {
        let n = 0;
        for (let s = el.previousElementSibling; s; s = s.previousElementSibling) n++;
        paths.set(el, `${path(up(el))}/${el.tagName}${n}`);
      }
      return paths.get(el);
    };
    for (const el of all()) {
      if (items.length > 6000) break;
      if (!painted(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) continue;
      const o = offset(el), s = style(el), win = el.ownerDocument.defaultView;
      const text = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
      let drawn = '';
      if (el.tagName === 'CANVAS') { try { const d = el.toDataURL(); let h = 0; for (let i = 0; i < d.length; i++) h = (h * 31 + d.charCodeAt(i)) | 0; drawn = h; } catch { /* tainted */ } }
      items.push({
        id: id(el),
        path: path(el),
        key: `${el.tagName}|${Math.round(r.left + o.x + scrollX)}|${Math.round(r.top + o.y + scrollY)}`,
        value: [Math.round(r.width), Math.round(r.height), text, el.value ?? '', el.checked ?? '', el.paused ?? '', el.open ?? '', drawn, el.currentSrc ?? '',
          s.color, s.backgroundColor, s.backgroundImage, s.borderColor, s.borderWidth, s.fontWeight, s.textDecorationLine, s.outlineStyle, s.outlineColor,
          s.boxShadow, s.opacity, s.filter, s.transform, win.getComputedStyle(el, '::before').content, win.getComputedStyle(el, '::after').content].join(';'),
        pressed: !!target && (!!closest(el, n => n === target) || !!closest(target, n => n === el)),
      });
    }
    let focus = document.activeElement;
    while (focus?.shadowRoot?.activeElement || focus?.contentDocument?.activeElement) focus = focus.shadowRoot?.activeElement ?? focus.contentDocument.activeElement;
    return {
      items, words: words().map(w => w.text), url: location.href, title: document.title,
      scroll: JSON.stringify([scrollX, scrollY, ...all().filter(e => e.scrollTop || e.scrollLeft).map(e => [e.scrollLeft, e.scrollTop])]),
      fieldFocus: focus && focus !== target && writes(focus) ? id(focus) : 0,
    };
  }

  const animations = elements => [document, ...elements.filter(e => e.shadowRoot || /^I?FRAME$/.test(e.tagName)).map(e => e.shadowRoot ?? e.contentDocument)]
    .flatMap(root => root?.getAnimations?.() ?? []);
  const endlessly = x => x.effect?.getComputedTiming().iterations === Infinity;
  // the top window and the frames of the same app
  const windows = elements => [clocks, ...elements.filter(e => /^I?FRAME$/.test(e.tagName)).map(e => { try { return e.contentWindow.__screens; } catch { return null; } }).filter(Boolean)];

  // a cheap picture of where things are, to tell when the screen has stopped changing
  const shape = () => {
    let h = 0;
    const mix = s => { for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; };
    const elements = all();
    const running = animations(elements);
    // what goes round for ever is not waited for
    const endless = new Set(running.filter(endlessly).map(x => x.effect.target));
    for (const el of elements) { if (endless.size && closest(el, n => endless.has(n))) continue; const r = el.getBoundingClientRect(); mix(`${r.x | 0},${r.y | 0},${r.width | 0},${r.height | 0};`); }
    for (const el of elements) if (!el.firstElementChild) mix(el.textContent);
    // a movement that ends by itself, or a short wait, means there is more to come
    const moving = running.some(x => x.playState === 'running' && x.playbackRate !== 0 && x.timeline instanceof x.effect.target.ownerDocument.defaultView.DocumentTimeline && !endlessly(x)) ||
      windows(elements).some(w => w.soon());
    return { picture: `${elements.length}:${h}:${document.readyState}`, moving };
  };

  // whether something may change by itself, so that it has to be watched before a press is judged
  const changesByItself = () => {
    const elements = all();
    return windows(elements).some(w => w.restless()) || animations(elements).some(x => x.playState === 'running' && endlessly(x)) ||
      elements.some(e => e.tagName === 'MARQUEE' || (e.tagName === 'META' && /refresh/i.test(e.httpEquiv)));
  };

  const stillToCome = () => windows(all()).some(w => w.waiting());

  // is there anything to press or to type into yet? A planted fault is not the app's.
  const usable = () => {
    const saved = scrolls();
    const elements = all().filter(e => !closest(e, n => n.id === 'planted-fault'));
    const some = ['button', 'field'].some(kind => candidates(kind, elements).some(el => {
      if (el.matches(':disabled') || closest(el, n => n.hasAttribute('inert') || n.getAttribute('aria-disabled') === 'true')) return false;
      const seen = face(el);
      return !!seen && !behind(el, seen);
    }));
    restore(saved);
    return some;
  };

  const deepFocus = () => {
    let f = document.activeElement;
    for (;;) {
      const inner = f?.shadowRoot?.activeElement ?? (/^I?FRAME$/.test(f?.tagName) ? f.contentDocument?.activeElement : null);
      if (!inner) return f;
      f = inner;
    }
  };

  const GROUP = '[role=tablist],[role=menu],[role=menubar],[role=listbox],[role=radiogroup],[role=tree],[role=toolbar],[role=grid]';
  const LIST = '[role=listbox],[role=menu],[role=tree],[role=grid]';
  const group = e => e && closest(e, n => is(n, GROUP));
  const controlled = f => `${f.getAttribute('aria-controls') ?? ''} ${f.getAttribute('aria-owns') ?? ''}`.split(/\s+/)
    .map(x => x && f.getRootNode().getElementById?.(x)).filter(Boolean);

  // Where the focus is, seen from the thing that is walked to.
  function focusIs(el) {
    const f = deepFocus();
    const somewhere = !!f && !/^(BODY|HTML)$/.test(f.tagName);
    const field = somewhere && (writes(f) || f.getAttribute('role') === 'combobox');
    const owns = somewhere && controlled(f).some(c => !!closest(el, n => n === c));
    const active = somewhere && f.getAttribute('aria-activedescendant');
    // a list that is chosen from while the focus stays in the field above it
    const fromField = field && f !== el && (owns || !!active || !!closest(el, n => is(n, LIST)));
    let it = f === el;
    if (!it && active) it = !!closest(el, n => n.id === active);
    else if (!it && fromField) it = !!closest(el, n => n.getAttribute('aria-selected') === 'true' ||
      [...n.classList].some(c => /^(is-)?(active|selected|highlighted|focused)$/.test(c)));
    let walk = null;
    const down = ['ArrowDown', 'ArrowUp'];
    const count = e => Math.min(e?.querySelectorAll('*').length || 20, 60);
    const own = group(el), there = group(f);
    if (el.type === 'radio' && f?.type === 'radio' && f.name === el.name) {
      walk = { group: el.name || 'radio', size: all().filter(e => e.type === 'radio' && e.name === el.name).length, keys: ['ArrowDown'] };
    } else if (fromField) {
      walk = { group: `field ${id(f)}`, size: count(closest(el, n => is(n, LIST)) ?? controlled(f)[0]), keys: down, field: true };
    } else if (somewhere && own && there === own) {
      const upright = is(own, '[role=menu],[role=listbox],[role=tree]') || own.getAttribute('aria-orientation') === 'vertical';
      walk = { group: id(own), size: count(own), keys: upright ? down : ['ArrowRight', 'ArrowLeft'] };
    } else if (somewhere && own && is(own, LIST) && (owns || f.hasAttribute('aria-haspopup'))) {
      // the button that a menu belongs to: the arrows lead into it
      walk = { group: `opens ${id(f)}`, size: count(own), keys: down };
    }
    const frame = /^I?FRAME$/.test(f?.tagName);
    return {
      it, walk, frame, field: fromField, writes: field, at: somewhere ? id(f) : 0,
      name: somewhere ? `the ${field ? 'field' : 'box'} "${tidy(f.getAttribute('aria-label') || f.labels?.[0]?.textContent || f.getAttribute('placeholder') || f.getAttribute('title') || f.id || f.tagName.toLowerCase()).slice(0, 60)}"` : '',
    };
  }

  // nothing moves along but tables and pictures
  const FRAMED = 'table,img,picture,svg,canvas,video,[role=table],[role=grid],[role=img]';
  function onlyFramed(box) {
    const framed = n => { const f = n.closest(FRAMED); return !!f && (f === box || box.contains(f)); };
    if (framed(box)) return true;
    const rest = [...box.querySelectorAll('*')].some(n => !framed(n) && painted(n) && n.getBoundingClientRect().width > 1 &&
      (is(n, 'button,input,select,textarea,a[href]') || [...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())));
    return !rest && !!box.querySelector(FRAMED);
  }

  // ---- for the stories: what can be read on the screen, and where

  const quoted = content => /^"(.*)"$/s.exec(content)?.[1] ?? '';
  const cased = (text, how) => {
    const out = how === 'uppercase' ? text.toUpperCase() : how === 'lowercase' ? text.toLowerCase()
      : how === 'capitalize' ? text.replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : text;
    return out.length === text.length ? out : text;
  };

  // Everything that can be read, in the order of the page, in pieces, and for each element the part that is its own.
  function reading() {
    const pieces = [], spans = [];
    let text = '';
    const push = (str, at) => { if (str) { pieces.push({ from: text.length, to: text.length + str.length, ...at }); text += str; } };
    // hidden behind scrolling counts as there; cut off, moved away or made invisible doesn't
    const shown = el => {
      while (el && style(el).display === 'contents') el = up(el);
      if (!el) return false;
      if (box(el)) return true;
      const r = el.getBoundingClientRect();
      return (r.width < 1 || r.height < 1) && style(el).overflow === 'visible' && style(el).visibility === 'visible' && !!up(el) && shown(up(el));
    };
    const element = el => {
      if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HEAD|TITLE|DESC|DEFS)$/i.test(el.tagName)) return;
      const s = style(el);
      if (s.display === 'none' || s.opacity === '0' || s.contentVisibility === 'hidden') return;
      const block = !/^(inline|contents|ruby)/.test(s.display) || el.tagName === 'BR';
      if (block) text += '\n';
      const from = text.length;
      const before = quoted(el.ownerDocument.defaultView.getComputedStyle(el, '::before').content);
      if (before && shown(el)) push(before, { el });
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        // what is written in it, or else the example that stands there; a hidden word shows only dots
        const button = /^(button|submit|reset)$/.test(el.type);
        if ((button || el.tagName === 'TEXTAREA' || TYPED.test(el.type)) && box(el)) {
          if (el.value === '') push(el.placeholder, { el });
          else if (!hides(el)) push(el.value, { el, field: !button });
        }
      } else if (el.tagName === 'SELECT') {
        if (box(el)) push([...el.selectedOptions].map(o => o.label).join(' '), { el });
      } else if (/^I?FRAME$/.test(el.tagName)) {
        try { if (box(el) && el.contentDocument?.body) element(el.contentDocument.body); } catch { /* from elsewhere */ }
      } else {
        const inside = el.shadowRoot ? el.shadowRoot.childNodes : el.tagName === 'SLOT' && el.assignedNodes().length ? el.assignedNodes() : el.childNodes;
        for (const n of inside) {
          if (n.nodeType === 1) element(n);
          else if (n.nodeType === 3 && n.textContent) {
            if (!n.textContent.trim()) text += ' ';
            else if (shown(el)) push(cased(n.textContent, s.textTransform), { el, node: n });
          }
        }
      }
      const after = quoted(el.ownerDocument.defaultView.getComputedStyle(el, '::after').content);
      if (after && shown(el)) push(after, { el });
      spans.push({ el, from, to: text.length });
      if (block) text += '\n';
    };
    const saved = scrolls();
    if (document.body) element(document.body);
    restore(saved);
    return { text, pieces, spans };
  }

  // any space and any new row count as one space; `map` leads back to the text as it was
  function flat(text) {
    let out = '';
    const map = [];
    for (let i = 0; i < text.length; i++) {
      const space = /\s/.test(text[i]);
      if (space && (!out || out.endsWith(' '))) continue;
      out += space ? ' ' : text[i];
      map.push(i);
    }
    if (out.endsWith(' ')) { out = out.slice(0, -1); map.pop(); }
    return { out, map };
  }

  // How high on the screen the words start and end, for one place where they stand.
  function height(all, start, end) {
    const piece = all.pieces.find(p => p.to > start);
    const last = [...all.pieces].reverse().find(p => p.from < end);
    const edge = (p, at, isEnd) => {
      const o = offset(p.el);
      if (p.node) {
        const range = p.el.ownerDocument.createRange();
        const i = Math.max(0, Math.min(at - p.from, p.node.textContent.length - 1));
        range.setStart(p.node, i);
        range.setEnd(p.node, i + 1);
        const r = range.getBoundingClientRect();
        return (isEnd ? r.bottom : r.top) + o.y + scrollY;
      }
      const r = p.el.getBoundingClientRect(), top = r.top + o.y + scrollY;
      if (!p.field || p.el.tagName !== 'TEXTAREA') return isEnd ? top + r.height : top;
      // a row in a textarea: counted as the browser would break the lines
      const s = style(p.el);
      const pen = document.createElement('canvas').getContext('2d');
      pen.font = s.font;
      const room = p.el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      let row = 0;
      const lines = all.text.slice(p.from, at + (isEnd ? 0 : 1)).split('\n');
      lines.forEach((line, n) => {
        if (n) row++;
        let used = '';
        for (const word of line.split(/(?<=\s)/)) {
          if (used && pen.measureText((used + word).trimEnd()).width > room) { row++; used = ''; }
          used += word;
        }
      });
      const tall = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.2;
      return top + parseFloat(s.borderTopWidth) + parseFloat(s.paddingTop) - p.el.scrollTop + (row + (isEnd ? 1 : 0)) * tall;
    };
    return { top: edge(piece, Math.max(start, piece.from), false), bottom: edge(last, Math.min(end, last.to) - 1, true) };
  }

  // the places where the words stand, as positions in the text as it was
  function occurrences(all, words) {
    const { out, map } = flat(all.text), want = flat(words).out, found = [];
    if (!want) return found;
    for (let i = out.indexOf(want); i >= 0; i = out.indexOf(want, i + want.length)) found.push([map[i], map[i + want.length - 1] + 1]);
    return found;
  }

  // the rows on the screen that are most like the words, to go on from
  function nearest(all, words) {
    const pairs = s => new Set([...s.toLowerCase()].map((c, i, a) => c + (a[i + 1] ?? '')).slice(0, -1));
    const want = pairs(flat(words).out);
    const rows = [...new Set(all.text.split('\n').map(r => flat(r).out).filter(Boolean))];
    const like = row => { const have = pairs(row); return 2 * [...want].filter(p => have.has(p)).length / (want.size + have.size || 1); };
    return rows.map(r => [like(r), r]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, r]) => r.length > 80 ? `${r.slice(0, 80)}…` : r);
  }

  function read(words) {
    const all = reading();
    const places = occurrences(all, words);
    return { times: places.length, nearest: places.length ? [] : nearest(all, words), all: flat(all.text).out.slice(0, 300) };
  }

  function above(words, other) {
    const all = reading();
    const topmost = w => occurrences(all, w).map(([a, b]) => height(all, a, b)).sort((a, b) => a.top - b.top)[0];
    const one = topmost(words), two = topmost(other);
    return {
      one: one ? null : nearest(all, words), two: two ? null : nearest(all, other),
      above: !!one && !!two && (one.top + one.bottom) / 2 < two.top,
      below: !!one && !!two && (two.top + two.bottom) / 2 < one.top,
    };
  }

  // the texts that say exactly this, to be pressed
  let texts = [];
  function textsSaying(words) {
    const all = reading(), want = flat(words).out;
    const elements = [...new Set(all.spans.filter(s => !/^(INPUT|TEXTAREA)$/.test(s.el.tagName) && flat(all.text.slice(s.from, s.to)).out === want).map(s => s.el))];
    const inside = (el, outer) => { for (el = up(el); el; el = up(el)) if (el === outer) return true; return false; };
    const modal = openModal(elements);
    const saved = scrolls();
    texts = elements.filter(el => !elements.some(other => inside(other, el)) && box(el) && !behind(el, el) && !switchedOff(el) &&
      (!modal || closest(el, n => n === modal)));
    restore(saved);
    return texts.length;
  }
  function textSpot(i) {
    const el = texts[i];
    if (!el?.isConnected) return null;
    scrollTo(el);
    return middle(el);
  }

  // where the typing would go on behind what is there
  function toEnd() {
    const f = deepFocus();
    if (!f) return;
    if (f.tagName === 'INPUT' || f.tagName === 'TEXTAREA') {
      if (f.selectionStart !== null) f.setSelectionRange(f.value.length, f.value.length);
      // an address or a number has no cursor to set; putting back what is there leaves it at the end
      else if (f.value !== '') { const v = f.value; f.value = ''; f.value = v; }
    } else if (f.isContentEditable) {
      const range = f.ownerDocument.createRange();
      range.selectNodeContents(f);
      range.collapse(false);
      const selection = f.ownerDocument.defaultView.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }

  // what is marked where the focus is, to tell whether it is still what `choose` marked
  const marking = () => {
    const f = deepFocus();
    if (!f) return null;
    if (f.selectionStart !== undefined && /^(INPUT|TEXTAREA)$/.test(f.tagName)) {
      return f.selectionStart === null ? f.value : f.value.slice(f.selectionStart, f.selectionEnd);
    }
    return f.isContentEditable ? String(f.ownerDocument.getSelection()) : null;
  };
  let marked = null;
  const remember = () => { const f = deepFocus(); marked = f && { field: f, words: marking() }; };
  const isMarked = () => !!marked && marked.field === deepFocus() && !!marked.words && marking() === marked.words;

  // marks the words in a field or a text, as dragging over them would
  function mark(el, words) {
    const doc = el.ownerDocument, done = () => { remember(); el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); };
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      const i = el.value.indexOf(words);
      if (i < 0) return `"${el.value}" is what it holds`;
      if (el.selectionStart === null) return 'only all of it can be marked in a field of this kind';
      el.focus();
      el.setSelectionRange(i, i + words.length);
      done();
      return null;
    }
    const nodes = [];
    const walk = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) nodes.push(n);
    const whole = nodes.map(n => n.textContent).join('');
    const from = whole.indexOf(words);
    if (from < 0) return `"${whole}" is what it holds`;
    const point = at => { for (const n of nodes) { if (at <= n.textContent.length) return [n, at]; at -= n.textContent.length; } };
    const range = doc.createRange();
    range.setStart(...point(from));
    range.setEnd(...point(from + words.length));
    if (el.isContentEditable) el.focus();
    doc.defaultView.getSelection().removeAllRanges();
    doc.defaultView.getSelection().addRange(range);
    done();
    return null;
  }

  // an entry of a list to choose from; null when it was taken, or else the entries there are
  function take(el, words) {
    const want = flat(words).out;
    const option = [...el.options].find(o => flat(o.label).out === want && !o.disabled && !o.parentElement.disabled);
    if (!option) return [...el.options].filter(o => !o.disabled).map(o => flat(o.label).out);
    el.focus();
    if (!option.selected) {
      option.selected = true;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return null;
  }

  // what stands where the focus is
  const focusName = () => {
    const f = deepFocus();
    if (!f || /^(BODY|HTML)$/.test(f.tagName)) return 'nothing';
    const name = tidy(f.getAttribute('aria-label') || f.labels?.[0]?.textContent || f.getAttribute('placeholder') || f.innerText || f.value).slice(0, 60);
    return name ? `"${name}"` : `a <${f.tagName.toLowerCase()}> without a name`;
  };

  const story = {
    read, above, textsSaying, textSpot, toEnd, focusName, remember, isMarked,
    mark: (i, words) => mark(found[i], words),
    markText: (i, words) => mark(texts[i], words),
    take: (i, words) => take(found[i], words),
    isList: i => found[i].tagName === 'SELECT',
    // what a thing is like now, for the sights
    state: i => {
      const el = found[i], f = deepFocus();
      const native = el.tagName === 'INPUT' && /checkbox|radio/.test(el.type);
      const said = el.getAttribute('aria-checked') ?? el.getAttribute('aria-pressed');
      return {
        off: switchedOff(el),
        ticked: native ? el.checked : said === null ? null : said === 'true',
        focus: !!f && (f === el || !!closest(f, n => n === el) || (f.tagName === 'LABEL' && f.control === el)),
        holds: el.tagName === 'SELECT' ? [...el.selectedOptions].map(o => o.label).join(', ')
          : 'value' in el ? el.value : el.innerText.replace(/ /g, ' ').replace(/\n$/, ''),
      };
    },
  };

  window.__screens = {
    ...story,
    ...clocks, find, described, spot, measure, look, shape, changesByItself, stillToCome, usable, words,
    element: i => found[i],
    value: i => { const el = found[i]; return 'value' in el ? el.value : el.innerText.replace(/ /g, ' ').replace(/\n$/, ''); },
    blur: () => { deepFocus()?.blur?.(); getSelection()?.removeAllRanges(); },
    // puts a date or time field back on its first part, and empties it
    firstPart: i => { const el = found[i]; el.value = ''; el.blur(); el.focus(); },
    focusables: () => all().filter(e => e.tabIndex >= 0).length,
    isCurrent: i => !!found[i]?.isConnected && current(found[i]),
    focusIs: i => focusIs(found[i]),
    current: () => all().filter(e => is(e, PRESSED) && painted(e) && current(e))
      .map(e => tidy(e.getAttribute('aria-label') || e.textContent || e.labels?.[0]?.textContent)),
    // is the value kept somewhere in the browser: storage, a cookie or a database
    stored: async value => {
      const ways = [value, JSON.stringify(value).slice(1, -1), encodeURIComponent(value)];
      const has = text => ways.some(w => String(text).includes(w));
      if ([localStorage, sessionStorage].some(s => Object.values(s).some(has)) || has(document.cookie)) return true;
      const done = request => new Promise((yes, no) => { request.onsuccess = () => yes(request.result); request.onerror = () => no(request.error); });
      for (const { name } of await indexedDB.databases?.() ?? []) {
        const db = await done(indexedDB.open(name));
        try {
          for (const store of db.objectStoreNames) {
            if ((await done(db.transaction(store).objectStore(store).getAll())).some(v => has(JSON.stringify(v)))) return true;
          }
        } finally { db.close(); }
      }
      return false;
    },
    everythingSaid: () => [
      words().map(w => w.text).join(' '),
      ...all().filter(e => painted(e)).flatMap(e => e.isContentEditable ? [e.innerText] : /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && e.type !== 'password' ? [e.value] : []),
      // words that are spread over several elements
      document.body?.innerText ?? '',
    ],
    sideways: screen => {
      const root = document.documentElement;
      const x = scrollX, y = scrollY;
      window.scrollTo({ left: 100000, top: y, behavior: 'instant' });
      const moved = scrollX > 1;
      window.scrollTo({ left: x, top: y, behavior: 'instant' });
      if (moved || (innerWidth > screen + 1 && document.querySelector('meta[name=viewport]'))) return 'the page';
      for (const el of all()) {
        if (el === root || el === document.body || !painted(el)) continue;
        if (el.clientWidth >= 0.9 * screen && el.clientHeight >= 0.7 * innerHeight && el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(style(el).overflowX) && !onlyFramed(el)) return 'what fills the screen';
      }
      return null;
    },
  };
}

// The faults. Each adds something wrong to the page, so that there is something to notice in any app.
export function plantFault(fault) {
  if (window !== window.top) return;
  const make = (tag, css = {}, props = {}) => {
    const el = document.createElement(tag);
    Object.assign(el.style, css);
    Object.assign(el, props);
    return el;
  };
  const big = { minWidth: '160px', height: '60px', display: 'inline-block', margin: '4px' };
  const button = (words, onPress, css = big) => {
    const b = make('button', css, { type: 'button', textContent: words });
    if (onPress) b.addEventListener('click', () => onPress(b));
    return b;
  };
  let presses = 0;
  const count = b => { b.textContent = `Planted, pressed ${++presses}`; };
  const field = (label, extra = {}) => {
    const i = make('input', { fontSize: '16px', height: '48px', width: '260px' }, { type: 'text', autocomplete: 'off', ...extra });
    if (label) i.setAttribute('aria-label', label);
    return i;
  };

  const plant = () => {
    const box = make('div', { padding: '8px', position: 'relative' });
    box.id = 'planted-fault';
    switch (fault) {
      case 'a button without a name': box.append(button('', count, { ...big, width: '60px', minWidth: '60px', background: 'tomato' })); break;
      case 'a tiny button': box.append(button('x', count, { width: '20px', height: '20px', minWidth: '0', minHeight: '0', padding: '0', border: '0' })); break;
      case 'a covered button': {
        const cover = make('div', { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%' });
        box.append(button('Planted under glass', count), cover);
        break;
      }
      case 'a dead button': box.append(button('Planted dead button')); break;
      case 'a button for the mouse only': {
        const d = make('div', { ...big, cursor: 'pointer', background: '#ddd' }, { textContent: 'Planted mouse only' });
        d.addEventListener('click', () => { d.textContent = `Planted mouse only ${++presses}`; });
        box.append(d);
        break;
      }
      case 'an error nobody catches': setTimeout(() => { throw new Error('planted error'); }, 0); return;
      case 'a page too wide': box.append(make('div', { width: '1600px', height: '20px', background: '#ccc' }, { textContent: 'planted' })); break;
      case 'a field named by its example only': box.append(field(null, { placeholder: 'for example, a heron' })); break;
      case 'a field that changes words': {
        const i = field('Planted field', { type: 'text' });
        i.addEventListener('input', () => { i.value = i.value.toUpperCase().replace(/[<>&]/g, ''); });
        box.append(i);
        break;
      }
      case 'a button that loses words': {
        const i = field('Planted field');
        box.append(i, button('Planted wipe', b => {
          for (const e of document.querySelectorAll('input,textarea')) e.value = '';
          for (const e of document.querySelectorAll('[contenteditable]')) e.textContent = '';
          try { localStorage.clear(); sessionStorage.clear(); } catch { /* not allowed */ }
          count(b);
        }));
        break;
      }
      case 'a field that forgets': box.append(field('Planted forgetful field')); break;
    }
    document.body.prepend(box);
    // an app that draws its whole body again gets the fault again
    new MutationObserver(() => { if (!box.isConnected) document.body.prepend(box); }).observe(document.documentElement, { childList: true, subtree: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', plant);
  else plant();
}
