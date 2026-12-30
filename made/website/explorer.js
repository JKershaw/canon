// Canon's own description: one page at a time, the way to it, the whole tree, and the shelf of packs.
(function () {
  'use strict'
  const { el, parse, inline, plain, render, links } = window.Markdown
  const TOP = 'canon.md'
  const OUT = 'https://github.com/JKershaw/canon/blob/main/canon/tree/'
  const book = document.getElementById('book'), shelf = document.getElementById('shelf')

  let texts = {}
  try { texts = JSON.parse(document.getElementById('pages').textContent) || {} } catch (e) { /* said below, as if there were none */ }
  const paths = Object.keys(texts)
  if (!paths.length) {
    book.append(el('p', { class: 'quiet' }, "The pages aren't in this copy of the website. They are added when it is published."))
    shelf.hidden = true
    window.Explorer = { show: () => false, top: TOP }
    return
  }

  // ---- What the pages say about themselves
  const has = p => Object.prototype.hasOwnProperty.call(texts, p)
  const folder = p => p.slice(0, p.lastIndexOf('/') + 1)
  // The path among the pages that a link leads to, or null if it climbs above their top folder.
  function resolve(from, way) {
    const steps = folder(from).split('/').filter(Boolean)
    for (const s of way.split('/')) {
      if (s === '..') { if (!steps.length) return null; steps.pop() }
      else if (s && s !== '.') steps.push(s)
    }
    return steps.join('/') + (/\/$/.test(way) ? '/' : '')
  }
  const decode = s => { try { return decodeURIComponent(s) } catch (e) { return s } }
  // Where a link leads: { page, spot } or { out }.
  function target(from, href) {
    if (/^([a-z][a-z\d+.-]*:|\/\/)/i.test(href)) return { out: href }
    const [way, spot] = href.split('#')
    const page = way ? decode(resolve(from, way)) : from
    if (page !== null && has(page)) return { page, spot: spot || '' }
    // As it is written: the browser takes the steps up, and they can lead out of canon/tree/.
    return { out: OUT + folder(from) + href }
  }
  const pages = {}
  for (const p of paths) {
    const list = parse(String(texts[p]))
    const at = list.findIndex(b => b.kind === 'heading' && b.level === 1)
    pages[p] = {
      blocks: list,
      title: at < 0 ? p : plain(list[at].text),
      opening: (list.slice(at + 1).find(b => b.kind === 'para') || { text: '' }).text,
      names: links(list).map(h => target(p, h).page).filter(x => x && x !== p),
      under: null, kids: []
    }
  }

  // ---- The tree: a page belongs to the page whose folder it is in, or else to the first that links to it
  const root = has(TOP) ? TOP : paths[0]
  function folderOwner(p) {
    for (let f = folder(p); f; f = folder(f.slice(0, -1))) {
      const owner = f.slice(0, -1) + '.md'
      if (owner !== p && has(owner)) return owner
    }
    return null
  }
  const placed = new Set([root])
  function grow(p) {
    const inFolder = paths.filter(x => x !== root && folderOwner(x) === p)
    const kids = [...new Set(pages[p].names)].filter(x => !placed.has(x) && (inFolder.includes(x) || !folderOwner(x)))
    kids.push(...inFolder.filter(x => !kids.includes(x) && !placed.has(x)).sort())
    for (const k of kids) { placed.add(k); pages[k].under = p }
    pages[p].kids = kids
    kids.forEach(grow)
  }
  grow(root)
  // A page that nothing leads to still has to be found.
  for (const p of paths) if (!placed.has(p) && !folderOwner(p)) { placed.add(p); pages[p].under = root; pages[root].kids.push(p); grow(p) }

  const address = (p, spot) => '#/' + encodeURI(p).replace(/#/g, '%23') + (spot ? '#' + spot : '')
  const wayTo = p => { const way = []; for (let x = p; x; x = pages[x].under) way.unshift(x); return way }

  // ---- What one sees
  const crumbs = el('nav', { class: 'crumbs', 'aria-label': 'Where this page is' })
  const sheet = el('article', { class: 'sheet', id: 'sheet' })
  const node = p => el('li', { class: pages[p].kids.length ? 'branch' : 'leaf' }, [
    el('a', { href: address(p), 'data-page': p }, pages[p].title),
    ...(pages[p].kids.length ? [el('ul', null, pages[p].kids.map(node))] : [])])
  const tree = el('nav', { class: 'tree', id: 'tree', 'aria-label': 'All pages' }, [el('h3', { tabindex: '-1' }, 'All pages'), el('ul', null, node(root))])
  book.append(crumbs, sheet, tree)

  let shown = null
  function link(from) {
    return (href, kids) => {
      const to = target(from, href)
      return to.page ? el('a', { href: address(to.page, to.spot) }, kids) : el('a', { href: to.out }, kids)
    }
  }
  const treeButton = () => {
    const b = el('button', { type: 'button', class: 'button to-tree' }, 'All pages')
    b.addEventListener('click', () => window.Place.jump(tree))
    return b
  }

  function show(path) {
    if (path === shown) return
    shown = path
    crumbs.textContent = ''; sheet.textContent = ''
    for (const a of tree.querySelectorAll('a')) a.removeAttribute('aria-current')
    for (const li of tree.querySelectorAll('.on-way')) li.classList.remove('on-way')
    if (!has(path)) {
      crumbs.append(el('ol', null, el('li', null, el('a', { href: address(root) }, pages[root].title))), treeButton())
      sheet.append(el('h3', { 'data-level': 1, tabindex: '-1' }, 'There is no page here'),
        el('p', null, ['No page has the address ', el('code', null, '#/' + path), '. It may have been moved or renamed.']),
        el('p', { class: 'row' }, el('a', { class: 'button', href: address(root) }, 'Go to the top page, ' + pages[root].title)))
      return
    }
    const way = wayTo(path)
    crumbs.append(el('ol', null, way.map((p, i) => el('li', null, i === way.length - 1
      ? el('span', { 'aria-current': 'page' }, pages[p].title) : el('a', { href: address(p) }, pages[p].title)))), treeButton())
    sheet.append(...render(pages[path].blocks, link(path), 2))
    for (const a of tree.querySelectorAll('a')) {
      if (a.dataset.page === path) a.setAttribute('aria-current', 'page')
      else if (way.includes(a.dataset.page)) a.parentNode.classList.add('on-way')
    }
  }

  // ---- The shelf: the groups and their order come from packs.md
  const packs = document.getElementById('packs')
  if (has('packs.md')) {
    let group = null
    const groups = []
    for (const b of pages['packs.md'].blocks) {
      if (b.kind === 'heading') groups.push(group = { title: b.text, packs: [] })
      else if (group) for (const p of links([b]).map(h => target('packs.md', h).page)) if (p && pages[p].under === 'packs.md' && !groups.some(g => g.packs.includes(p))) group.packs.push(p)
    }
    for (const g of groups) if (g.packs.length) {
      packs.append(el('h3', null, inline(g.title)), el('ul', { class: 'cards' }, g.packs.map(p => el('li', null, el('a', { class: 'card', href: address(p) }, [
        el('strong', null, pages[p].title), el('span', null, inline(pages[p].opening))])))))
    }
  }
  if (!packs.children.length) shelf.hidden = true

  window.Explorer = {
    show, top: root, sheet, crumbs,
    has, title: p => has(p) ? pages[p].title : 'No page here',
    spot: s => s && [...sheet.querySelectorAll('[data-slug]')].find(h => h.dataset.slug === decode(s)),
    shown: () => shown
  }
})()
