// Today's and the new one, in the window: the address, the way back, and what lies around `docked.js`.
import { h } from './dom.js'
import { view, go, rename, wayTo, here, draw, agree } from './app.js'
import { get, act, copy } from './api.js'
import { known } from './model.js'
import { docked } from './docked.js'

const mods = new Map()
const partOf = at => { try { return decodeURIComponent(at.rest) } catch { return at.rest } }
/** The address of a part, with the view and what is open in it behind that. */
export const wayOfDocked = (part, where = {}) => wayTo('docked', encodeURIComponent(part), { view: where.view && where.view !== 'overview' ? where.view : null, kind: where.kind && where.kind !== 'all' ? where.kind : null, open: where.open?.length ? where.open.join(',') : null })
const whereOf = at => ({ view: at.query.get('view') ?? 'overview', kind: at.query.get('kind') ?? 'all', open: (at.query.get('open') ?? '').split(',').filter(Boolean) })

view('docked', {
  keeps: true,
  async draw(at) {
    const part = partOf(at), [k, data] = await Promise.all([known(), get('docked', { part })])
    mods.set(part, { ...mods.get(part), data, k })
    return h('div.page.dk-page', { 'data-name': 'docked', 'data-scroll': true },
      h('h1', `${k.twice({ ...data, page: data.docked?.page ?? data.page })}: today’s and the new one`),
      h('div.row', h('button', { onclick: () => go(wayTo('words', data.page)) }, 'Read the whole description')),
      h('div.dk-slot'))
  },
  after(at, { arrived }) {
    const part = partOf(at), one = mods.get(part), slot = document.querySelector('#main .dk-slot')
    if (!one || !slot) return
    const can = !copy && !one.k.looking
    if (!one.mod) {
      const el = h('div'); el._own = true
      const run = async (name, input) => {
        try { return name === 'dock' && !input.stop ? await agree('dock', { part }, { title: 'Before both are asked', yes: 'Ask both' }) : await act(name, { part, ...input }) } finally { draw() }
      }
      one.el = el; one.shown = one.data
      one.mod = docked(el, one.data, { can, go: where => { const way = wayOfDocked(part, where); if (way !== here().way) rename(way, { push: true }) }, act: run })
      one.mod.show(whereOf(at))
    } else {
      if (one.shown !== one.data) { one.shown = one.data; one.mod.renew(one.data) }
      if (arrived) one.mod.show(whereOf(at))
    }
    if (one.el.parentElement !== slot) slot.replaceChildren(one.el)
    slot._own = true
  },
})
