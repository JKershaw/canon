// Turns the Markdown of a page into elements. It never takes HTML from the text, so nothing in a page can run.
(function () {
  'use strict'
  function el(tag, props, kids) {
    const e = document.createElement(tag)
    for (const k in props || {}) {
      if (props[k] == null || props[k] === false) continue
      if (k === 'class') e.className = props[k]
      else e.setAttribute(k, props[k] === true ? '' : props[k])
    }
    e.append(...[].concat(kids == null ? [] : kids))
    return e
  }

  const ITEM = /^( *)([-*+]|\d+[.)])( +)(.*)$/
  const FENCE = /^ *(```+|~~~+)/
  const blank = s => !s.trim()
  const indent = s => /^ */.exec(s)[0].length
  const cells = row => row.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'))

  // Blocks: { kind: heading | para | code | quote | list | table, … }
  function parse(text) { return blocks(text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').replace(/\t/g, '  ').split('\n')) }

  function blocks(rows) {
    const out = []
    let i = 0
    while (i < rows.length) {
      const row = rows[i]
      let m
      if (blank(row)) { i++; continue }
      if ((m = FENCE.exec(row))) {
        const fence = m[1], pad = indent(row), code = []
        for (i++; i < rows.length && !rows[i].trim().startsWith(fence); i++) code.push(rows[i].slice(Math.min(pad, indent(rows[i]))))
        i++
        out.push({ kind: 'code', text: code.join('\n') })
      } else if ((m = /^(#{1,6}) +(.*?)(?: +#+)?$/.exec(row))) {
        out.push({ kind: 'heading', level: m[1].length, text: m[2] }); i++
      } else if (/^ *>/.test(row)) {
        const inner = []
        while (i < rows.length && !blank(rows[i]) && /^ *>/.test(rows[i])) inner.push(rows[i++].replace(/^ *> ?/, ''))
        out.push({ kind: 'quote', blocks: blocks(inner) })
      } else if (/^ *\|/.test(row)) {
        const t = []
        while (i < rows.length && /^ *\|/.test(rows[i])) t.push(rows[i++])
        const ruled = t[1] && /^[\s|:-]+$/.test(t[1])
        out.push({ kind: 'table', head: ruled ? cells(t[0]) : null, rows: t.slice(ruled ? 2 : 0).map(cells) })
      } else if ((m = ITEM.exec(row))) {
        const pad = m[1].length, numbered = /\d/.test(m[2])
        const list = { kind: 'list', start: numbered ? parseInt(m[2], 10) : null, items: [] }
        while (i < rows.length && (m = ITEM.exec(rows[i])) && m[1].length <= pad + 1 && /\d/.test(m[2]) === numbered) {
          const own = m[1].length, inner = [m[4]]
          const body = own + m[2].length + 1
          for (i++; i < rows.length; i++) {
            if (blank(rows[i])) {
              let n = i
              while (n < rows.length && blank(rows[n])) n++
              if (n < rows.length && indent(rows[n]) > own + 1) { inner.push(''); continue }
              break
            }
            if (indent(rows[i]) <= own && (ITEM.test(rows[i]) || /^ *(#|>|\||```)/.test(rows[i]))) break
            inner.push(rows[i].slice(Math.min(body, indent(rows[i]))))
          }
          list.items.push(blocks(inner))
          let n = i
          while (n < rows.length && blank(rows[n])) n++
          if (n < rows.length && (m = ITEM.exec(rows[n])) && m[1].length >= pad && m[1].length <= pad + 1) i = n
          else break
        }
        out.push(list)
      } else {
        const p = [row.trim()]
        for (i++; i < rows.length && !blank(rows[i]) && !/^ *(#{1,6} |>|\||```|~~~)/.test(rows[i]) && !ITEM.test(rows[i]); i++) p.push(rows[i].trim())
        out.push({ kind: 'para', text: p.join(' ') })
      }
    }
    return out
  }

  const INLINE = /(`+)(.+?)\1(?!`)|!?\[((?:[^\[\]]|\[[^\[\]]*\])*)\]\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*)\)|\*\*(.+?)\*\*(?!\*)|\*([^*\s](?:[^*]*[^*\s])?)\*|<(https?:[^>\s]+)>|\bhttps?:\/\/[^\s<>`)]*[^\s<>`).,:;]|\\([\\`*_[\]()#+.!|>-])/
  // A picture becomes a link with its description, because the website loads nothing from elsewhere.
  // link(href, kids) makes the element for a link. Without it a link becomes its words only.
  function inline(text, link) {
    const out = []
    let m
    while ((m = INLINE.exec(text))) {
      if (m.index) out.push(text.slice(0, m.index))
      if (m[1]) out.push(el('code', null, m[2]))
      else if (m[4] !== undefined) { const kids = inline(m[3]); out.push(...(link ? [link(m[4], kids)] : kids)) }
      else if (m[5]) out.push(el('strong', null, inline(m[5], link)))
      else if (m[6]) out.push(el('em', null, inline(m[6], link)))
      else if (m[8]) out.push(m[8])
      else { const at = m[7] || m[0]; out.push(link ? link(at, [at]) : at) }
      text = text.slice(m.index + m[0].length)
    }
    if (text) out.push(text)
    return out
  }

  const plain = text => el('span', null, inline(text)).textContent
  const slug = text => plain(text).toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-')

  // `down` is by how much the headings move down, so that a page fits into the headings of the website.
  function render(list, link, down) {
    return list.map(b => {
      if (b.kind === 'heading') return el('h' + Math.min(6, b.level + down), { 'data-slug': slug(b.text), 'data-level': b.level, tabindex: '-1' }, inline(b.text, link))
      if (b.kind === 'para') return el('p', null, inline(b.text, link))
      if (b.kind === 'code') return el('pre', { tabindex: '0' }, el('code', null, b.text))
      if (b.kind === 'quote') return el('blockquote', null, render(b.blocks, link, down))
      if (b.kind === 'list') {
        return el(b.start === null ? 'ul' : 'ol', { start: b.start > 1 ? b.start : null }, b.items.map(item =>
          el('li', null, item.flatMap((x, i) => i === 0 && x.kind === 'para' ? inline(x.text, link) : render([x], link, down)))))
      }
      const row = (tag, r) => el('tr', null, r.map(c => el(tag, null, inline(c, link))))
      return el('div', { class: 'table', tabindex: '0', role: 'group', 'aria-label': 'Table' }, el('table', null, [
        b.head && b.head.some(Boolean) ? el('thead', null, row('th', b.head)) : '', el('tbody', null, b.rows.map(r => row('td', r)))]))
    })
  }

  // Every link of a page, in the order in which it names them. What stands in code is no link.
  function links(list) {
    const out = [], note = t => inline(t, (href) => { out.push(href); return '' })
    const go = b => {
      if (b.text !== undefined && b.kind !== 'code') note(b.text)
      if (b.blocks) b.blocks.forEach(go)
      if (b.items) b.items.forEach(i => i.forEach(go))
      if (b.kind === 'table') [b.head || [], ...b.rows].forEach(r => r.forEach(note))
    }
    list.forEach(go)
    return out
  }

  window.Markdown = { el, parse, inline, plain, slug, render, links }
})()
