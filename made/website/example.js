// The example: lines are added to the description, and the website is drawn again.
(function () {
  'use strict'
  const B = window.Bakery
  const $ = id => document.getElementById(id)
  const STYLES = ['calm', 'poster', 'receipt']
  const stage = $('stage'), paper = $('paper'), site = $('site'), frame = $('window'), add = $('add'), again = $('again')
  const fresh = () => ({ on: ['first'], style: 'calm', g: B.FIRST })
  let now = fresh()

  // A phone may close the page at any moment, so the example is as it was when the tab comes back.
  try {
    const k = JSON.parse(sessionStorage.getItem('example'))
    if (k && STYLES.includes(k.style)) {
      const on = []
      for (const l of B.LINES) if (k.on.includes(l.id) && (!l.under || on.includes(l.under))) on.push(l.id)
      if (on.length) now = { on, style: k.style, g: Object.fromEntries(Object.keys(B.FIRST).map(x => [x, Number.isInteger(k.g[x]) ? k.g[x] : 0])) }
    }
  } catch (e) { /* begin at the beginning */ }
  const keep = () => { try { sessionStorage.setItem('example', JSON.stringify(now)) } catch (e) { /* then it isn't kept */ } }

  const has = id => now.on.includes(id)
  const next = under => B.LINES.find(l => !has(l.id) && has(l.under) && (!under || l.under === under))

  function list(under, fresh) {
    const lines = B.LINES.filter(l => l.under === under && has(l.id))
    if (!lines.length) return null
    const ul = document.createElement('ul')
    for (const l of lines) { const li = document.createElement('li'); li.append(line(l, fresh)); const kids = list(l.id, fresh); if (kids) li.append(kids); ul.append(li) }
    return ul
  }
  function line(l, fresh) {
    const p = document.createElement('div')
    p.className = 'line' + (l.id === fresh ? ' new' : '')
    p.dataset.id = l.id
    const words = document.createElement('span')
    words.textContent = l.text
    p.append(words)
    if (next(l.id)) {
      const more = document.createElement('button')
      more.type = 'button'; more.className = 'more'; more.dataset.under = l.id
      more.textContent = '+ more'
      more.setAttribute('aria-label', 'Add a line under: ' + l.text)
      p.append(more)
    }
    return p
  }

  function drawArc() { // the curve of the shot: how far the description has come
    const n = B.LINES.length, at = now.on.length - 1
    const x = t => 6 + 108 * t, y = t => 21 - 64 * t * (1 - t)
    let s = ''
    for (let i = 0; i < n; i++) if (i !== at) s += `<circle class="${i < at ? 'gone' : 'ahead'}" cx="${x(i / (n - 1)).toFixed(1)}" cy="${y(i / (n - 1)).toFixed(1)}" r="2"/>`
    const old = $('arc').querySelector('.ball')
    const ball = old || document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    $('arc').innerHTML = s
    ball.setAttribute('class', 'ball'); ball.setAttribute('r', '4.5')
    $('arc').append(ball)
    if (old) ball.getBoundingClientRect()
    ball.style.transform = `translate(${x(at / (n - 1))}px, ${y(at / (n - 1))}px)`
    $('count').textContent = `${now.on.length} of ${n} lines`
  }

  // Boxes that would be squeezed to nothing, or words that would run over what follows, mean that one screen is too little.
  function fit() {
    stage.classList.remove('tight')
    if (frame.clientHeight < 96 || [...stage.children].some(c => c.scrollHeight > c.clientHeight + 1)) stage.classList.add('tight')
  }
  addEventListener('resize', fit)
  if (document.fonts) document.fonts.ready.then(fit)

  function show(fresh) {
    paper.textContent = ''
    const top = B.LINES[0]
    paper.append(line(top, fresh))
    const rest = list(top.id, fresh); if (rest) paper.append(rest)
    site.className = `site ${now.style} c${now.g.colours}`
    site.innerHTML = B.draw(has, now.g)
    for (const b of $('styles').children) b.setAttribute('aria-pressed', String(b.dataset.style === now.style))
    const done = !next()
    add.textContent = done ? 'All lines added' : 'Add the next line'
    add.setAttribute('aria-disabled', String(done))
    again.hidden = now.on.length < 2
    drawArc()
    const m = B.missing(has)
    $('note').textContent = "The description doesn't mention " + m.slice(0, -1).join(', ') + ' or ' + m[m.length - 1] + ', so the AI would have to make that up.'
    fit()
    keep()
  }

  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  // Moves what is inside a box so that `e` is in view, and nothing else.
  function within(box, e) {
    const b = box.getBoundingClientRect(), r = e.getBoundingClientRect()
    if (r.top >= b.top + 4 && r.bottom <= b.bottom - 4) return
    const room = b.height - r.height
    box.scrollTop += r.top - b.top - Math.max(7, room / 2)
  }
  let gone
  function pick(id) {
    const row = paper.querySelector('.new')
    const thing = site.querySelector(`[data-k="${B.SHOWS[id] || id}"]`)
    if (!row || !thing) return
    let part
    // From the top of the one to the bottom of the other, as far as their boxes show them.
    const span = () => {
      // Where there is little room, the drawing counts more than the heading above it.
      part = thing.offsetHeight > frame.clientHeight - 8 && thing.querySelector('.oven, .path') || thing
      within(paper, row); within(frame, part)
      const a = shows(row, paper), t = shows(part, frame)
      return { top: Math.min(a.top, t.top), bottom: Math.max(a.bottom, t.bottom) }
    }
    const view = room(), high = view.bottom - view.top
    let both = span()
    if (both.bottom - both.top > high) { stage.classList.add('tight'); both = span() }
    const s = site.getBoundingClientRect(), r = part.getBoundingClientRect(), ring = document.createElement('div')
    ring.className = 'ring'
    // What is taller than the box is picked out as far as one can see it.
    const x = s.left + site.clientLeft, y = s.top + site.clientTop, end = Math.min(r.bottom + 5, r.height > frame.clientHeight - 8 ? frame.getBoundingClientRect().bottom - 2 : Infinity)
    const left = Math.max(1, r.left - x - 5), topAt = Math.max(1, r.top - y - 5)
    ring.style.cssText = `left:${left}px;top:${topAt}px;width:${Math.min(site.clientWidth - 1, r.right - x + 5) - left}px;height:${Math.min(site.clientHeight - 1, end - y) - topAt}px`
    site.append(ring)
    clearTimeout(gone)
    gone = setTimeout(() => { ring.remove(); row.classList.remove('new') }, 3000)
    // Both have to be on the screen, clear of the bars that stay in place. The page moves no more than that needs,
    // and to the top of the example if they are both on the screen from there.
    both = span()
    if (both.top >= view.top - 1 && both.bottom <= view.bottom + 1) return
    const example = stage.getBoundingClientRect().top - view.top - 8
    const by = both.top - example >= view.top && both.bottom - example <= view.bottom ? example
      : both.top - view.top - Math.max(0, (high - (both.bottom - both.top)) / 2)
    scrollBy({ top: by, behavior: calm() ? 'auto' : 'smooth' })
  }
  // The part of `e` that its box lets through.
  function shows(e, box) {
    const b = box.getBoundingClientRect(), r = e.getBoundingClientRect()
    return { top: Math.max(r.top, b.top), bottom: Math.min(r.bottom, b.bottom) }
  }
  function room() {
    let top = 0, bottom = document.documentElement.clientHeight
    for (const e of document.querySelectorAll('.top, .jump')) {
      const p = getComputedStyle(e).position, r = e.getBoundingClientRect()
      if (p === 'sticky') top = Math.max(top, r.bottom)
      else if (p === 'fixed' && r.top > 200) bottom = Math.min(bottom, r.top)
      else if (p === 'fixed') top = Math.max(top, r.bottom)
    }
    return { top, bottom }
  }

  function put(l) {
    if (!l) return
    now.on.push(l.id)
    show(l.id)
    pick(l.id)
    $('told').textContent = 'Added: ' + l.text
  }
  add.addEventListener('click', () => put(next()))
  paper.addEventListener('click', e => {
    const b = e.target.closest('.more')
    if (!b) return
    const under = b.dataset.under
    put(next(under))
    const same = paper.querySelector(`.more[data-under="${under}"]`)
    ;(same || add).focus({ preventScroll: true })
  })
  again.addEventListener('click', () => {
    now = { ...fresh(), style: now.style, g: now.g }
    show(); frame.scrollTop = paper.scrollTop = 0
    add.focus({ preventScroll: true })
    $('told').textContent = 'The description is back to its first line.'
  })
  $('rebuild').addEventListener('click', () => {
    now.g = B.guess(now.g)
    show()
    if (!calm()) site.animate([{ opacity: .2 }, { opacity: 1 }], 300)
    $('told').textContent = 'Built again. What the description says is the same, and the rest is different.'
  })
  $('styles').addEventListener('click', e => {
    const b = e.target.closest('[data-style]')
    if (!b) return
    now.style = b.dataset.style
    show()
    $('told').textContent = 'Style: ' + b.textContent
  })
  show()
})()
