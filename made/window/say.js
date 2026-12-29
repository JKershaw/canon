// Say it: one field for whatever somebody has noticed or wants, in their own words.
import { h, children, withPrice, price, money, cut, kept, many } from './dom.js'
import { lay, close, closing, draw, say, press, doing, cost, choose } from './app.js'
import { ask, act, get, maybe, forget } from './api.js'
import { known } from './model.js'
import { plain } from './text.js'

/** What is being typed, for the log and for the panel. It stays until it was sent, also when the window is closed. */
const typed = { text: kept.get('said', ''), picture: null, place: null }
export const current = () => typed

/** A picture, no wider than 1280, as a data address. */
async function shrink(file) {
  const image = await createImageBitmap(file), scale = Math.min(1, 1280 / image.width), c = document.createElement('canvas')
  c.width = Math.round(image.width * scale); c.height = Math.round(image.height * scale); c.getContext('2d').drawImage(image, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', .86)
}
/** The field with its buttons. `at` can have a page and a line that it is about, and `where()` gives another project. */
export function field({ page = null, line = null, where = () => null, about = null, label = 'What’s wrong, or what would you like?', extra = () => null, sent = () => {} } = {}) {
  let offer = null, error = null, turn = 0, timer = null
  const box = h('div.saying')
  const words = () => { const t = typed.text.trim(); return about ? `${t}\n\n(About ${about})` : t }
  const input = () => ({ kind: 'say', text: words(), ...(typed.picture ? { picture: typed.picture } : {}), ...(where() ? { place: where() } : {}) })
  const renew = (soon = 600) => { clearTimeout(timer); const mine = ++turn; offer = error = null; if (!typed.text.trim()) return paint(); timer = setTimeout(async () => { try { const o = await ask('offer', input()); if (mine === turn) offer = o } catch (e) { if (mine === turn) error = e } if (mine === turn) paint() }, soon); paint() }
  const take = async file => { if (!file?.type?.startsWith('image/')) return; try { typed.picture = await shrink(file); renew(0) } catch { say('That picture can’t be read. Try a PNG or a JPEG.') } }
  const clean = () => { typed.text = ''; typed.picture = null; kept.set('said', null); area.value = ''; grow(); renew() }
  const area = h('textarea', { rows: 1, 'aria-label': label, placeholder: label, value: typed.text, oninput: () => { typed.text = area.value; kept.set('said', typed.text || null); grow(); renew() }, onpaste: e => { const f = [...e.clipboardData?.files ?? []].find(x => x.type.startsWith('image/')); if (f) { e.preventDefault(); take(f) } } })
  const grow = () => { area.style.height = 'auto'; area.style.height = Math.min(area.scrollHeight + 2, innerHeight * .3) + 'px' }
  const pick = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { take(pick.files[0]); pick.value = '' } })
  const send = press(async () => {
    try { await act('start', { offer: offer.offer, agreed: offer.needs ?? ['cost'], ...(where() ? { place: where() } : {}) }) } catch (e) { if (['not_found', 'changed'].includes(e.code)) { renew(0) } throw e }
    clean(); await sent(); say('An AI reads it together with the pages. What comes of it is here in a minute or two.')
  })
  const keep = press(async () => {
    await act('say', { text: words(), ...(typed.picture ? { picture: typed.picture } : {}), ...(where() ? { place: where() } : {}), later: true }); clean(); await sent(); say('Kept. It is among the wishes, and nothing was started.')
  })
  const rest = h('div.saying-rest')
  function paint() {
    const some = !!typed.text.trim()
    children(rest, [typed.picture ? h('div.row', { key: 'picture' }, h('img.thumb', { src: typed.picture, alt: 'The picture that goes along' }), h('button', { onclick: () => { typed.picture = null; renew(0) } }, 'Without the picture')) : null, extra(some), error ? h('p', { key: 'error' }, error.message, ' ', h('span.quiet', error.next ?? '')) : null,
      some ? h('div.row', { key: 'go' }, h('button.main', { disabled: !offer, onclick: send }, offer ? withPrice('Say it', offer) : 'Say it'), h('button', { onclick: keep }, 'Keep it for later'), h('button', { onclick: () => pick.click() }, 'Add a picture')) : null,
      some && offer ? h('p.quiet.small', { key: 'most' }, `${typeof offer.usual === 'number' ? `Never more than ${money(offer.dollars)}` : 'Nobody has done this yet, so only the most is known'}. Pressing it agrees to that. Keeping it for later costs nothing.`) : null].filter(Boolean))
  }
  box.append(area, pick, rest); paint(); if (typed.text) renew(0)
  requestAnimationFrame(grow)
  return { box, area, renew, paint }
}
/** Opens the field over the lower half, with what is in view named above it. */
export async function open({ page = null, line = null } = {}) {
  const k = await known(), l = line && k.lines.get(`${page}:${line}`), about = page ? l ? `line ${line} of ${k.title(page)}: ${plain(l.text)}` : `the page ${k.title(page)}` : null
  const f = field({ page, line, about, sent: async () => { await closing(); forget(null); await draw() } })
  lay([h('div.row', h('p.about', page ? h('b', l ? `About “${cut(plain(l.text), 110)}”` : `About ${k.title(page)}`) : h('b', `About ${k.name}`)), h('button', { onclick: close, 'aria-label': 'Close' }, '×')), f.box, h('div', { 'data-says': true })], { kind: 'half', label: 'Say it' })
  f.area.focus()
}
