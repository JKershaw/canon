// Today's and the new one: what somebody sees of a part that exists twice, in five views.
// One module with no other file and no network: docked(element, data, { can, go, act }) → { show(where), renew(data) }.
// `data` is what `docked` answers for one part, with `text` as the page's words if they are to stand at the end.
// `can` is false in a copy. `go(where)` is called when somebody goes to another view or opens something, and
// `act(name, input)` does something and gives a promise. `where` is { view, kind, open: [ids] }.

const VIEWS = [['overview', 'Overview'], ['differences', 'Differences'], ['you', 'For you'], ['proof', 'Proof'], ['history', 'History']]
const KINDS = ['today', 'new', 'open', 'purpose', 'either']
const HEAD = { today: 'Today’s is at fault', new: 'The new one is at fault', open: 'Undecided', purpose: 'Different on purpose', either: 'Doesn’t matter' }
const MEANS = { today: 'today’s is at fault, and the new one does it better', new: 'the new one is at fault, and today’s does it better', open: 'nobody has settled which is right', purpose: 'they differ on purpose', either: 'it doesn’t matter which is used' }
const NOFAULT = { today: 'No fault of today’s is known', new: 'No fault of the new one is known' }
const ONE = { today: 'Today’s is at fault', new: 'The new one is at fault', open: 'Undecided', purpose: 'On purpose', either: 'Doesn’t matter' }
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`
const day = when => { const d = new Date(when); return isNaN(d) ? 'a day that was not recorded' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) }
const money = n => typeof n !== 'number' ? null : n < 1 ? `${Math.max(1, Math.round(n * 100))} ${Math.round(n * 100) <= 1 ? 'cent' : 'cents'}` : `$${n.toFixed(2)}`
const ended = t => { const x = String(t).trim(); return !x || /[.!?…]$/.test(x) ? x : x + '.' }
const lines = x => x == null ? [] : Array.isArray(x) ? x.map(String) : [String(x)]
let counter = 0

function h(what, props, ...inside) {
  if (props instanceof Node || typeof props !== 'object' || props === null || Array.isArray(props)) { inside.unshift(props); props = {} }
  const [, tag, classes] = /^(\w*)((?:\.[\w-]+)*)$/.exec(what)
  const e = document.createElement(tag || 'div')
  if (classes) e.className = classes.slice(1).replaceAll('.', ' ')
  if (tag === 'button') e.type = 'button'
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue
    if (key.startsWith('on')) e.addEventListener(key.slice(2), value)
    else if (key === 'value' || key === 'checked' || key === 'disabled') e[key] = value
    else e.setAttribute(key, value === true ? '' : value)
  }
  const put = list => { for (const one of list) { if (one === null || one === undefined || one === false || one === '') continue; Array.isArray(one) ? put(one) : e.append(one instanceof Node ? one : String(one)) } }
  put(inside)
  return e
}

export function docked(element, first, { can = false, go = () => {}, act = async () => { throw new Error('Nothing can be done here.') } } = {}) {
  let data = first ?? {}
  const s = { view: 'overview', kind: 'all', open: [], draft: {}, editing: new Set(), groups: new Set(), differing: new Set(), text: false, running: false, pending: new Set(), said: null }
  const root = h('div.dk'); element.replaceChildren(root)
  const wideQuery = matchMedia('(min-width: 900px)')
  const uid = ++counter

  // ---- what is known

  const doc = () => data.docked ?? {}, diffs = () => doc().differences ?? [], questions = () => doc().questions ?? [], rounds = () => doc().rounds ?? []
  const asked = () => data.seen?.asked ?? [], about = () => doc().about ?? {}
  const names = () => ({ today: doc().names?.today || 'Today’s', new: doc().names?.new || 'The new one' })
  const decisions = () => Array.isArray(data.decided) ? data.decided : data.decided?.list ?? []
  const said = id => { const d = decisions().filter(x => x.question === id).at(-1); return d && (d.answer || d.words) ? d : null }
  const waiting = () => (data.waiting ?? questions().filter(q => !said(q.id)).map(q => q.id)).filter(id => questions().some(q => q.id === id))
  const counts = () => { const c = { today: 0, new: 0, purpose: 0, open: 0, either: 0 }; for (const d of diffs()) if (d.kind in c) c[d.kind]++; return data.counts && Object.keys(data.counts).length && diffs().length === Object.values(data.counts).reduce((a, b) => a + b, 0) ? { ...c, ...data.counts } : c }
  const askedBy = id => asked().find(a => a.id === id)
  const gone = d => (data.gone ?? []).includes(d.id)
  const wide = () => wideQuery.matches
  const where = () => ({ view: s.view, kind: s.kind, open: [...s.open] })
  const word = (question, id) => { const q = questions().find(x => x.id === question); const o = q?.options?.find(x => x.id === id); return o?.text ?? null }

  // ---- small parts

  const two = (d, { full = true } = {}) => h('div.dk-two', [['today', 'Today’s', d.today], ['new', 'The new one', d.new]].map(([k, name, text]) => h('div', { class: `dk-side dk-${k}` }, h('p.dk-name', h('span.dk-dot', { 'aria-hidden': 'true' }), name), h('p', text ?? 'Nothing is said about this.'))))
  const did = (a, which) => { const x = a[which]; return x?.did ?? '' }
  const proof = a => h('li.dk-ask', h('p', h('b', a.text), ' ', a.same ? h('span.dk-same', 'Same') : h('span.dk-diff', 'Different')),
    h('div.dk-two', [['today', 'Today’s'], ['new', 'The new one']].map(([k, name]) => h('div', { class: `dk-side dk-${k}` }, h('p.dk-name', h('span.dk-dot', { 'aria-hidden': 'true' }), name), h('p', did(a, k) || 'Nothing was recorded.')))),
    lines(a.today?.detail).length || lines(a.new?.detail).length ? h('details.dk-prog', h('summary', 'What was sent, for programmers'), ['today', 'new'].map(k => lines(a[k]?.detail).length ? h('div', h('p.dk-quiet', k === 'today' ? 'Today’s' : 'The new one'), h('pre', { tabindex: '0' }, lines(a[k].detail).join('\n'))) : null)) : null)
  const link = (words, f, extra = {}) => h('button.dk-link', { onclick: f, ...extra }, words)

  // ---- the five views

  function overview() {
    const a = about(), nm = names(), c = counts(), waits = waiting(), big = diffs().filter(d => d.matters)
    const total = diffs().length
    return [
      h('p.dk-lead', a.short ?? doc().page ?? ''),
      h('div.dk-twolines', h('p', { class: 'dk-today' }, h('span.dk-dot', { 'aria-hidden': 'true' }), h('b', 'Today’s: '), `${nm.today}. The software that is running and in use.`), h('p', { class: 'dk-new' }, h('span.dk-dot', { 'aria-hidden': 'true' }), h('b', 'The new one: '), `${nm.new}. Made from the description, and not in use.`)),
      typeof a.two === 'string' && a.two ? h('p', a.two) : null,
      a.state ? h('p', h('b', 'Where it stands: '), a.state) : null,
      h('h3', 'What is left for you'),
      waits.length ? h('ul.dk-kinds.dk-left', waits.map(id => questions().find(q => q.id === id)).filter(Boolean).map(q => h('li', h('button.dk-row', { 'data-k': 'q' + q.id, onclick: () => change({ view: 'you', open: [q.id] }) }, q.question)))) : h('p', 'Nothing waits for you.'),
      h('div.dk-pair', h('div', h('h3', 'What it is made of'), (a.made_of ?? []).length ? h('ul.dk-plain', a.made_of.map(m => h('li', h('b', m.name), ' ', m.text))) : h('p.dk-quiet', 'Nothing is said about that yet.'),
        (a.special ?? []).length ? [h('h3', 'Its special cases'), h('ul.dk-plain', a.special.map(m => h('li', h('b', m.title), ' ', m.text)))] : null),
        lines(a.not_here).length ? h('div', h('h3', 'What isn’t part of it'), ...lines(a.not_here).map(t => h('p', t))) : null),
      h('h3', total ? many(total, 'difference') : 'No differences'),
      !total ? h('p', data.seen ? 'Nothing came out different when both were asked.' : 'Nobody has set the two side by side yet.') : null,
      h('ul.dk-kinds', KINDS.filter(k => c[k] || k === 'today' || k === 'new').map(k => h('li', c[k] ? h('button.dk-row', { onclick: () => change({ view: 'differences', kind: k, open: [] }) }, h('b', many(c[k], 'difference')), `: ${MEANS[k]}`) : h('p.dk-row.dk-nofault', { 'data-k': 'none' + k }, NOFAULT[k])))),
      big.length ? [h('h3', 'What matters most'), h('ul.dk-big', big.map(d => h('li', h('button.dk-card', { onclick: () => change({ view: 'differences', kind: 'all', open: [d.id] }) }, h('b', d.title), two(d)))))] : null,
    ]
  }

  function differences() {
    const c = counts(), unexplained = (data.unexplained ?? []).map(askedBy).filter(Boolean), visible = diffs().filter(d => s.kind === 'all' || d.kind === s.kind)
    const nofault = c.new ? null : h('p.dk-quiet', { 'data-k': 'nonew' }, NOFAULT.new + '.')
    if (!diffs().length && !unexplained.length) return [h('p', 'No differences are known.'), nofault]
    const sel = wide() ? s.open.at(-1) ?? visible[0]?.id : null
    const item = d => h('li', { class: sel === d.id || s.open.includes(d.id) && !wide() ? 'dk-on' : '' },
      h('button.dk-title', { 'data-k': 'd' + d.id, 'aria-expanded': String(wide() ? sel === d.id : s.open.includes(d.id)), onclick: () => toggle(d.id) }, h('b', d.title), gone(d) ? h('span.dk-gone', ' Not seen any more') : null, said(d.id) ? h('span.dk-gone', ' You answered') : null),
      !wide() && s.open.includes(d.id) ? detail(d) : null)
    const groups = KINDS.filter(k => (s.kind === 'all' || s.kind === k) && visible.some(d => d.kind === k))
    const list = h('div.dk-list', groups.map(k => [h('h3', HEAD[k], ' ', h('span.dk-quiet', `(${many(visible.filter(d => d.kind === k).length, 'difference')})`)), h('ul.dk-items', visible.filter(d => d.kind === k).map(item))]))
    const open = wide() ? visible.find(d => d.id === sel) : null
    return [
      unexplained.length ? h('section.dk-unex', h('h3', 'New, and nobody has looked at them yet'), h('p', 'They came out different, and it isn’t known yet why. That is something else than a difference that is undecided: for that it is known, and somebody still has to say which of the two is right.'), h('ul.dk-plain', unexplained.map(proof))) : null,
      diffs().length ? h('div.dk-filter', { role: 'group', 'aria-label': 'Which differences' }, [['all', `All ${many(diffs().length, 'difference')}`], ...KINDS.filter(k => c[k]).map(k => [k, `${ONE[k]}, ${c[k]}`])].map(([k, words]) => h('button', { 'aria-pressed': String(s.kind === k), 'data-k': 'f' + k, onclick: () => change({ kind: k }) }, words))) : null,
      nofault,
      wide() ? h('div.dk-split', list, h('div.dk-pane', { 'aria-live': 'polite' }, open ? [h('h3', open.title), detail(open)] : null)) : list,
    ]
  }

  function detail(d) {
    const q = questions().find(x => x.id === d.question), mine = said(d.id), theirs = q && said(q.id), got = (d.asked ?? []).map(askedBy).filter(Boolean), draft = s.draft[d.id] ??= { words: '' }
    return h('div.dk-detail', two(d), h('h4', 'Why'), h('p', d.why ?? 'Nobody has said why.'),
      d.matters ? h('p.dk-quiet', 'This is one of the few that matter most.') : null,
      q ? h('p.dk-quest', 'A question is about this: ', link(q.question, () => change({ view: 'you', open: [q.id] })), theirs ? ` You answered: ${theirs.words || word(q.id, theirs.answer) || 'yes'}` : '') : null,
      mine ? h('p', h('b', 'What you said: '), mine.words || word(d.id, mine.answer)) : null,
      h('h4', 'How we know'),
      got.length ? h('ul.dk-plain', got.map(proof)) : null, d.seen ? h('p', d.seen) : null, !got.length && !d.seen ? h('p.dk-quiet', 'Nothing was asked of both for this one.') : null,
      got.length && data.seen?.when ? h('p.dk-quiet', `Asked on ${day(data.seen.when)}.`) : null,
      can ? h('div.dk-mine', s.editing.has(d.id) ? [h('label', { for: `dk${uid}-${d.id}` }, 'What do you see differently?'), h('textarea', { id: `dk${uid}-${d.id}`, rows: '3', value: draft.words, 'data-k': 'x' + d.id, oninput: e => { draft.words = e.target.value; e.target.nextSibling.disabled = !draft.words.trim() } }),
        h('button.main', { disabled: !draft.words.trim(), onclick: () => keep(d.id, null, draft.words.trim(), true) }, 'Keep this answer')] : h('button', { 'data-k': 'e' + d.id, onclick: () => { draft.words = mine?.words ?? ''; s.editing.add(d.id); draw() } }, 'I see it differently')) : null)
  }

  function you() {
    const wait = waiting(), all = questions(), got = all.filter(q => !wait.includes(q.id))
    const ofDiffs = decisions().reduce((m, x) => m.set(x.question, x), new Map()), mine = diffs().filter(d => said(d.id))
    return [
      h('p.dk-lead', 'The work goes on without an answer. An answer is kept in the project, and whoever leads the next round goes by it. Nothing starts from it.'),
      can ? null : h('p.dk-quiet', 'This is a copy to look at. The questions are answered in Canon.'),
      all.length ? h('p.dk-count', wait.length ? link(`${many(wait.length, 'question')} ${wait.length === 1 ? 'waits' : 'wait'}`, () => jump(wait[0]), { 'data-k': 'jw' }) : 'No question waits', ', and ', got.length ? link(`${got.length} ${got.length === 1 ? 'is' : 'are'} answered`, () => jump(got[0].id), { 'data-k': 'ja' }) : 'none is answered', '.') : h('p', 'Nobody has a question for you.'),
      all.map(question),
      mine.length ? [h('h3', 'What you said about differences'), h('ul.dk-plain', mine.map(d => h('li', h('b', d.title), ' ', said(d.id).words || word(d.id, said(d.id).answer), ' ', link('Open it', () => change({ view: 'differences', kind: 'all', open: [d.id] })))))] : null,
      lines(doc().later).length ? [h('h3', 'Thought of for later'), h('p.dk-quiet', 'These are ideas, not questions.'), h('ul.dk-plain', lines(doc().later).map(t => h('li', t)))] : null,
    ]
  }

  function jump(id) { const e = root.querySelector(`#dk${uid}-q-${CSS.escape(id)}`); if (e) { e.scrollIntoView?.({ block: 'start' }); e.querySelector('h3')?.focus?.({ preventScroll: true }) } }
  function question(q) {
    const done = said(q.id), edit = can && (!done || s.editing.has(q.id)), draft = s.draft[q.id] ??= { answer: done?.answer ?? null, words: done?.words ?? '' }, wait = !done, pend = s.pending.has(q.id)
    const ready = () => !!draft.answer || !!draft.words.trim()
    return h('article', { class: 'dk-q' + (wait ? ' dk-waits' : ''), id: `dk${uid}-q-${q.id}`, 'data-open': s.open.includes(q.id) ? '1' : null },
      h('h3', { tabindex: '-1' }, q.question), q.background ? h('p', q.background) : null,
      h('fieldset', { disabled: !edit }, h('legend', 'What you could choose'),
        (q.options ?? []).map(o => h('label.dk-option', h('input', { type: 'radio', name: `dk${uid}-${q.id}`, checked: (edit ? draft.answer : done?.answer) === o.id, onchange: () => { draft.answer = o.id; const b = root.querySelector(`[data-keep="${CSS.escape(q.id)}"]`); if (b) b.disabled = false } }),
          h('span', h('b', o.text), q.recommended === o.id ? h('span.dk-rec', ' Recommended') : null, o.means ? h('span.dk-means', 'What would follow: ', o.means) : null))),
        edit ? h('label.dk-words', 'In your own words, with a choice or instead of one', h('textarea', { rows: '3', value: draft.words, 'data-k': 'w' + q.id, oninput: e => { draft.words = e.target.value; const b = root.querySelector(`[data-keep="${CSS.escape(q.id)}"]`); if (b) b.disabled = !ready() } })) : null),
      q.recommended ? [h('p.dk-recommended', h('b', 'Recommended: '), ended(q.options?.find(o => o.id === q.recommended)?.text ?? '')), q.because ? h('p.dk-because', h('b', 'Why: '), q.because) : null] : null,
      done && !edit ? h('div.dk-kept', h('p', h('b', 'You answered: '), done.words || '', done.words && done.answer ? ' (' + word(q.id, done.answer) + ')' : done.answer ? word(q.id, done.answer) : ''), h('p.dk-quiet', `Kept on ${day(done.when)}.`)) : null,
      edit ? h('div.row', h('button.main', { 'data-keep': q.id, disabled: !ready() || pend, onclick: () => keep(q.id, draft.answer, draft.words.trim() || null, false) }, 'Keep this answer'), done ? h('button', { onclick: () => { s.editing.delete(q.id); delete s.draft[q.id]; draw() } }, 'Leave it as it was') : null)
        : can && done ? h('button', { 'data-k': 'c' + q.id, onclick: () => { s.editing.add(q.id); draw() } }, 'Change it') : null)
  }

  function runningText() { const g = data.going; return g ? `Both are being asked: ${g.done} of ${g.of} done. You can go on reading.` : 'Both are being asked. You can go on reading.' }
  function proofView() {
    const seen = data.seen, nm = names(), runs = seen?.runs ?? [], all = asked(), differing = all.filter(a => !a.same), unexplained = (data.unexplained ?? []).length
    const run = runs[0], before = runs[1], changed = run?.changed, belong = diffs().filter(d => (d.asked ?? []).some(id => differing.some(a => a.id === id))).length, byHand = diffs().filter(d => !(d.asked ?? []).some(id => askedBy(id))).length
    const groups = new Map(); for (const a of all) { const g = a.group || 'Other'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(a) }
    const sorted = [...groups].sort((a, b) => b[1].filter(x => !x.same).length - a[1].filter(x => !x.same).length)
    const ask = doc().ask
    return [
      h('p.dk-lead', 'To find out, the project’s own script starts both, with invented data, asks both the same, and ends them. It touches nothing that people use, and costs nothing.'),
      seen ? h('section', h('h3', 'When it was last done'),
        h('p', `${day(seen.when)}.`),
        h('ul.dk-versions', ['today', 'new'].map(k => { const v = seen.about?.[k], said = v ? [v.name, v.version].filter(Boolean).join(' ') : ''; return h('li', { class: `dk-${k}` }, h('span.dk-dot', { 'aria-hidden': 'true' }), h('b', k === 'today' ? 'Today’s: ' : 'The new one: '), said || 'the script didn’t say') })),
        h('p', `${many(all.length, 'thing')} ${all.length === 1 ? 'was' : 'were'} asked. ${many(all.length - differing.length, 'answer')} ${all.length - differing.length === 1 ? 'was' : 'were'} the same, and ${many(differing.length, 'answer')} ${differing.length === 1 ? 'wasn’t' : 'weren’t'}.`),
        h('p', differing.length ? `${differing.length === 1 ? 'That one belongs' : `The ${differing.length} that weren’t the same belong`} to ${many(belong, 'difference')}. One difference often shows in several things that were asked. ` : 'Nothing came out different. ', diffs().length ? `${many(byHand, 'difference')} can’t be asked with a script and ${byHand === 1 ? 'is' : 'are'} known in another way. ` : '', differing.length ? `${unexplained ? `${many(unexplained, 'thing')} that came out different ${unexplained === 1 ? 'belongs' : 'belong'} to no known difference.` : 'None belongs to no known difference.'}` : ''),
        h('p', !run || runs.length < 2 || changed === null ? 'It was done only once so far, so nobody can say yet whether it comes out the same each time.' : !changed?.length ? `It came out the same as the time before, on ${day(before.when)}.` : `It came out differently from the time before, on ${day(before.when)}: ${many(changed.length, 'thing')} ${changed.length === 1 ? 'has' : 'have'} changed${changed.slice(0, 5).map(askedBy).filter(Boolean).length ? ', such as “' + changed.slice(0, 3).map(askedBy).filter(Boolean).map(a => a.text.replace(/[.\s]+$/, '')).join('”, “') + '”' : ''}.`),
        data.stale ? h('p.dk-note', 'The description has changed since. What was asked may not hold for it any more.') : null)
        : h('p', 'Nobody has asked both yet, so nothing here is known.'),
      can ? h('div.dk-ask', h('p.dk-quiet', ask?.takes ? `It takes ${ask.takes}.` : '', ask?.needs ? ` It needs ${ask.needs}.` : ''),
        s.running || data.going ? [h('p', { role: 'status' }, runningText()), h('button', { onclick: () => act('dock', { stop: true }).catch(() => {}) }, 'Stop asking')]
          : ask ? h('button.main', { 'data-k': 'dock', onclick: dock }, 'Ask both again') : h('p.dk-quiet', 'Nobody has said how to ask both, so it can’t be done from here.')) : h('p.dk-quiet', 'Asking both again can only be done in Canon.'),
      s.said ? h('p', { role: 'status' }, s.said) : null,
      all.length ? [h('h3', 'Everything that was asked'), h('div.dk-groups', sorted.map(([g, list]) => { const dif = list.filter(a => !a.same).length
        return h('details.dk-group', { open: s.groups.has(g) || null, ontoggle: e => { if (e.target.open === s.groups.has(g)) return; if (e.target.open) s.groups.add(g); else s.groups.delete(g); draw() } }, h('summary', h('b', g), `: ${many(list.length, 'thing')} asked, ${dif ? dif + ' different' : 'none different'}`),
          s.groups.has(g) ? h('ul.dk-plain', list.map(proof)) : null) }))] : null,
    ]
  }

  function history() {
    const all = [...rounds()].reverse(), total = all.reduce((n, r) => n + (typeof r.dollars === 'number' ? r.dollars : 0), 0), unknown = all.filter(r => typeof r.dollars !== 'number').length
    if (!all.length) return h('p', 'Nobody has gone through a generation yet.')
    return [
      h('p.dk-lead', `One generation is one turn: the description is made as clear as it can be, the new one is built from it, both are compared, and what was found goes back into the description. There ${all.length === 1 ? 'was' : 'were'} ${many(all.length, 'generation')}, and together ${all.length === 1 ? 'it' : 'they'} cost ${total || unknown < all.length ? money(total) : 'nothing that anybody knows of'}${unknown && unknown < all.length ? `, without ${unknown} that nobody knows` : unknown ? ' (nobody knows what it cost)' : ''}.`),
      h('div.dk-cards', all.map(r => h('article.dk-card', h('h3', `Generation ${r.number}`, h('span.dk-quiet', ` · ${day(r.when)}`)),
        [['The description', r.words], ['What was built', r.built], ['What we found', r.found], ['What we put right in the description', r.changed]].map(([name, x]) => h('section', h('h4', name), lines(x).length ? lines(x).map(t => h('p', t)) : h('p.dk-quiet', 'Nothing is said.'))),
        h('section', h('h4', 'What it cost'), h('p', typeof r.dollars === 'number' ? money(r.dollars) : 'Nobody knows.'))))),
    ]
  }

  // ---- what happens

  async function keep(question, answer, words, difference) {
    s.pending.add(question)
    try { await act('settle', { question, answer, words }); s.editing.delete(question); delete s.draft[question]; s.pending.delete(question); draw() } catch (e) { s.pending.delete(question); s.said = e?.message ?? 'That didn’t work.'; draw() }
  }
  async function dock() {
    s.running = true; s.said = null; draw()
    try { const r = await act('dock', {}); s.said = r ? `Asked both again: ${many(r.asked, 'thing')}, ${r.same} the same.` : null } catch (e) { s.said = e?.message ?? 'That didn’t work.' }
    s.running = false; draw()
  }
  function toggle(id) {
    s.open = wide() ? [id] : s.open.includes(id) ? s.open.filter(x => x !== id) : [...s.open, id]
    go(where()); draw()
  }
  function change(next) {
    const moved = next.view && next.view !== s.view
    Object.assign(s, next)
    go(where()); draw(moved)
    if (next.view === 'you' && next.open?.[0]) root.querySelector(`#dk${uid}-q-${CSS.escape(next.open[0])}`)?.scrollIntoView?.({ block: 'start' })
  }
  const scroller = () => { for (let e = element.parentElement; e; e = e.parentElement) { const o = getComputedStyle(e).overflowY; if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight) return e } return null }

  // ---- drawing

  function draw(top = false) {
    const key = document.activeElement?.dataset?.k, inside = root.contains(document.activeElement), from = scroller()?.scrollTop ?? 0
    const body = { overview, differences, you, proof: proofView, history }[s.view]()
    const w = waiting().length, d = diffs().length, switcher = h('nav.dk-switch', { 'aria-label': 'Today’s and the new one, in five views' }, VIEWS.map(([id, name]) => {
      const n = id === 'differences' ? d : id === 'you' ? w : 0, spoken = id === 'differences' ? `, ${many(d, 'difference')}` : id === 'you' && w ? `, ${many(w, 'question')} ${w === 1 ? 'waits' : 'wait'}` : ''
      return h('button', { 'data-k': 'v' + id, 'aria-current': s.view === id ? 'page' : null, 'aria-label': name + spoken, onclick: () => change({ view: id }) }, h('span.dk-l', name), n ? h('span.dk-n', { 'aria-hidden': 'true' }, String(n)) : null)
    }))
    const pre = data.text ? h('details.dk-text', { id: `dk${uid}-text`, open: s.text || null, ontoggle: e => { s.text = e.target.open } }, h('summary', 'Read the whole description'), h('pre', { tabindex: '0' }, data.text)) : null
    root.replaceChildren(...[
      data.wrong?.length ? h('div.dk-wrong', { role: 'status' }, data.wrong.map(t => h('p', t))) : null,
      switcher,
      h('section.dk-view', { 'aria-labelledby': `dk${uid}-h` }, h('h2', { id: `dk${uid}-h`, tabindex: '-1' }, VIEWS.find(v => v[0] === s.view)[1]), body),
      pre].filter(Boolean))
    const sc = scroller()
    if (top) { (sc ?? window).scrollTo?.(0, 0); if (sc) sc.scrollTop = 0; root.querySelector(`#dk${uid}-h`)?.focus({ preventScroll: true }) }
    else { if (sc) sc.scrollTop = from; if (inside && key) root.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true }) }
  }
  wideQuery.addEventListener?.('change', () => draw())

  // In a file of its own the heading stands outside of this, and is the page's title there, as in the window.
  const head = (data.text ?? '').match(/^#[ \t]+(.+)$/m)?.[1]?.trim()
  if (head && element.parentElement) { const t = `${head}: today’s and the new one`, h1 = [...element.parentElement.children].find(e => e.tagName === 'H1'); if (h1) h1.textContent = t; document.title = t }
  draw()
  return {
    /** Shows a view, and what is open in it, without calling `go`. */
    show(at = {}) {
      s.view = VIEWS.some(v => v[0] === at.view) ? at.view : 'overview'; s.kind = at.kind === 'all' || KINDS.includes(at.kind) ? at.kind : 'all'; s.open = [...at.open ?? []]
      draw(true)
    },
    /** Takes in what is known now, and leaves alone what somebody is doing. */
    renew(next) { data = next ?? {}; draw() },
  }
}
