// The page as a whole: where the reader is, the message to copy, and the commands.
(function () {
  'use strict'
  const X = window.Explorer
  const remember = (k, v) => { try { sessionStorage.setItem(k, v) } catch (e) { /* then it isn't kept */ } }
  const recall = k => { try { return sessionStorage.getItem(k) } catch (e) { return null } }

  // ---- Where the reader is. Each step of the history keeps its page and its place, so Back leads to the very spot.
  history.scrollRestoration = 'manual'
  // Within the description the place is counted from the top of the open page, because what stands above can change its height.
  const start = () => X.sheet ? X.sheet.getBoundingClientRect().top + scrollY : Infinity
  const keep = () => {
    const y = Math.round(scrollY), top = start()
    history.replaceState({ y, from: y > top - innerHeight / 2 ? y - top : null, page: X.shown ? X.shown() : null }, '')
  }
  let timer
  const covered = () => {
    const top = document.querySelector('.top'), fixed = getComputedStyle(top).position === 'sticky' ? top.offsetHeight : 0
    const way = X.crumbs && getComputedStyle(X.crumbs).position === 'sticky' ? X.crumbs.offsetHeight : 0
    return { header: fixed, way }
  }
  const goTo = (e, above) => scrollTo(0, Math.max(0, e.getBoundingClientRect().top + scrollY - above))
  function jump(e) {
    keep()
    history.pushState(null, '')
    const c = covered()
    goTo(e, c.header + c.way - 8)
    const focus = e.querySelector('[tabindex="-1"]'); if (focus) focus.focus({ preventScroll: true })
    keep()
  }
  window.Place = { jump }

  // ---- A phone held sideways, where one bar holds both the ways to the parts and where the reader is
  const root = document.documentElement, parts = document.querySelector('.jump'), book = document.getElementById('book')
  const sideways = matchMedia('(max-height: 33.99rem) and (min-width: 30rem) and (max-width: 59.99rem)')
  function reading() {
    const r = book.getBoundingClientRect()
    root.classList.toggle('reading', r.top < innerHeight - 100 && r.bottom > 100)
  }
  function fit() {
    if (!X.crumbs) return
    root.classList.toggle('onebar', sideways.matches)
    const way = X.crumbs.querySelector('ol')
    if (way) way.classList.remove('short')
    if (!sideways.matches) return
    // The ways stand at the right end. From where the first begins, and 8 to spare, is theirs.
    const wide = innerWidth - parts.firstElementChild.getBoundingClientRect().left + 8
    // With letters so large that hardly anything is left beside the ways, there are two bars.
    if (innerWidth - wide < 11 * parseFloat(getComputedStyle(root).fontSize)) { root.classList.remove('onebar'); return }
    root.style.setProperty('--parts', Math.ceil(wide) + 'px')
    if (way && way.scrollWidth > way.clientWidth) way.classList.add('short')
    reading()
  }
  addEventListener('resize', fit)
  addEventListener('scroll', reading, { passive: true })
  if (document.fonts) document.fonts.ready.then(fit)

  function arrive(state) {
    const m = /^#\/([^#]*)(?:#(.*))?$/.exec(location.hash)
    let path = null
    if (m) { try { path = decodeURIComponent(m[1]) } catch (e) { path = m[1] } }
    if (m) X.show(path || X.top)
    else X.show((state && state.page) || (X.shown && X.shown()) || X.top)
    fit()
    document.title = m && X.title ? X.title(path || X.top) + ' · Canon' : 'Canon'
    if (state && typeof state.y === 'number') scrollTo(0, typeof state.from === 'number' ? start() + state.from : state.y)
    else if (m && X.sheet) {
      const c = covered(), spot = X.spot(m[2])
      if (spot) goTo(spot, c.header + c.way + 12)
      else goTo(X.sheet, c.header + c.way + 4)
      const h = spot || X.sheet.querySelector('[tabindex="-1"]')
      if (h) h.focus({ preventScroll: true })
    } else if (m) goTo(document.getElementById('explorer'), covered().header)
    else if (location.hash.length > 1) { const e = document.getElementById(location.hash.slice(1)); if (e) e.scrollIntoView() }
    keep()
  }
  // A press on the address that is open already changes nothing in the history, so it is answered here.
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href^="#"]')
    if (!a) return
    keep()
    if (a.getAttribute('href') === location.hash && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); arrive(null) }
  }, true)
  addEventListener('popstate', e => arrive(e.state))
  addEventListener('scroll', () => { clearTimeout(timer); timer = setTimeout(keep, 200) }, { passive: true })
  addEventListener('pagehide', keep)
  const fresh = history.state
  arrive(fresh)
  // Letters that arrive late move things, so the place is found once more, unless the reader has moved.
  const first = scrollY
  if (document.fonts && location.hash) document.fonts.ready.then(() => { if (scrollY === first && first) arrive(fresh) })

  // ---- Copying
  async function copy(text, from) {
    try { await navigator.clipboard.writeText(text); return true } catch (e) { /* the older way */ }
    const t = document.createElement('textarea')
    t.value = text; t.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px'
    document.body.append(t); t.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch (e) { ok = false }
    t.remove()
    if (!ok) getSelection().selectAllChildren(from)
    return ok
  }
  const FAILED = "Your browser didn't allow it. The text is selected, so you can copy it yourself."

  // ---- Try it
  const idea = document.getElementById('idea'), message = document.getElementById('message')
  const button = document.getElementById('copy-message'), told = document.getElementById('copied-message')
  const kept = recall('idea')
  if (kept !== null) idea.value = kept
  function write() {
    const words = idea.value.trim()
    message.textContent = 'Please build this:\n\n' + (words || '…') + "\n\nIf I haven't mentioned something, decide for yourself. Give me one HTML file that I can open in a browser."
    button.disabled = !words
    told.textContent = words ? '' : 'Describe something first.'
    idea.style.height = 'auto'
    idea.style.height = idea.scrollHeight + 2 + 'px'
  }
  idea.addEventListener('input', () => { remember('idea', idea.value); write() })
  addEventListener('resize', write)
  write()
  button.addEventListener('click', async () => { told.textContent = await copy(message.textContent, message) ? 'Copied. Now send it to the AI.' : FAILED })

  // ---- The commands
  const said = document.getElementById('copied-command')
  for (const b of document.querySelectorAll('[data-copy]')) {
    let back
    const label = b.classList.contains('button') ? b.textContent : null
    b.addEventListener('click', async () => {
      const code = document.getElementById(b.dataset.copy)
      const ok = await copy(code.textContent, code)
      said.textContent = ok ? 'Copied: ' + code.textContent : FAILED
      said.classList.toggle('sr', ok)
      b.classList.toggle('done', ok)
      if (label) b.textContent = ok ? 'Copied' : label
      clearTimeout(back)
      back = setTimeout(() => { b.classList.remove('done'); if (label) b.textContent = label }, 2500)
    })
  }
})()
