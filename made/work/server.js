// The address of a project on this computer, and what keeps it safe (canon/app/work/running.md).
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { typeOf } from './made.js'
import { inside, isFile, isFolder, plainError } from './util.js'

const same = (a, b) => { const one = Buffer.from(String(a ?? '')), two = Buffer.from(String(b)); return one.length === two.length && crypto.timingSafeEqual(one, two) }
/** `calls` is { ask, do, news, file, here, leave, touch }, `word` gives the secret word as it is now. */
export function serving({ calls, word, version, folders = [], example = null }) {
  const open = new Set(), [main, ...others] = folders
  const reply = (response, code, value) => { const data = Buffer.from(JSON.stringify(value ?? null)); response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': data.length, 'Cache-Control': 'no-store', 'X-Canon-Version': version }).end(data) }
  const wrong = (response, code, error) => reply(response, code, { error })
  const plain = (request, response, root, name) => {
    let at = path.join(root, name || 'index.html'); if (isFolder(at)) at = path.join(at, 'index.html')
    if (!inside(root, at) || !isFile(at) || !inside(fs.realpathSync(root), fs.realpathSync(at))) return false
    response.writeHead(200, { 'Content-Type': typeOf(at), 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }); if (request.method === 'HEAD') response.end(); else fs.createReadStream(at).on('error', () => response.destroy()).pipe(response)
    return true
  }
  const body = request => new Promise((done, no) => { const parts = []; let size = 0; request.on('data', part => { size += part.length; if (size > 48e6) { no(Object.assign(new Error('This is too large.'), { code: 'bad_input', next: 'Give less at once.' })); request.destroy() } else parts.push(part) }).on('end', () => done(Buffer.concat(parts).toString('utf8'))).on('error', no) })
  async function handle(request, response) {
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(request.headers.host ?? '')) return wrong(response, 403, { code: 'failed', message: 'Only this computer can use this address.', next: 'Open it as localhost.' })
    let url, name; try { url = new URL(request.url, 'http://localhost'); name = decodeURIComponent(url.pathname) } catch { return wrong(response, 400, { code: 'bad_input', message: 'This address can\'t be read.', next: 'Look at it again.' }) }
    const get = ['GET', 'HEAD'].includes(request.method), hit = /^\/(ask|do)\/([a-z]+)$/.exec(name), pictureAt = /^\/((?:light|seen)\/[^/]+)$/.exec(name)
    if (hit || name === '/news' || name === '/here' || name === '/leave' || pictureAt) {
      const given = request.headers['x-canon'] ?? (pictureAt ? url.searchParams.get('word') : null)
      if (!same(given, word())) return wrong(response, 403, { code: 'failed', message: 'This window doesn\'t have the secret word of the app, or an old one.', next: 'Type `canon` in the project\'s folder, and use the window that it opens.' })
      calls.touch()
      if (pictureAt) { const file = await calls.file(pictureAt[1]); if (!file) return wrong(response, 404, { code: 'not_found', message: 'There is no such picture.', next: 'Load the page again.' }); response.writeHead(200, { 'Content-Type': typeOf(name), 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff' }).end(file); return }
      if (name === '/here') return reply(response, 200, calls.here())
      if (name === '/leave') return request.method === 'POST' ? reply(response, 200, await calls.leave()) : wrong(response, 400, { code: 'bad_input', message: 'This needs a POST.', next: 'Send it as one.' })
      if (name === '/news') {
        response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Canon-Version': version }); response.write(': \n\n')
        const end = calls.news(names => response.write(`data: ${JSON.stringify(names)}\n\n`)), beat = setInterval(() => response.write(': \n\n'), 25000); open.add(response)
        response.on('close', () => { end(); clearInterval(beat); open.delete(response); calls.touch() }); return
      }
      const [, kind, call] = hit
      if (request.method !== 'POST' && !(kind === 'ask' && request.method === 'GET')) return wrong(response, 400, { code: 'bad_input', message: kind === 'do' ? 'Doing something needs a POST.' : 'Ask with GET or POST.', next: 'Send it so.' })
      try {
        const text = request.method === 'POST' ? await body(request) : url.searchParams.get('input') ?? ''
        let input; try { input = text.trim() ? JSON.parse(text) : {} } catch { return wrong(response, 400, { code: 'bad_input', message: 'What came with it isn\'t JSON.', next: 'Send an object.' }) }
        return reply(response, 200, await calls[kind](call, input))
      } catch (error) { return wrong(response, 400, plainError(error)) }
    }
    if (!get) return wrong(response, 404, { code: 'not_found', message: 'There is nothing here.', next: 'Look at the list in Asking and doing.' })
    const [, top, rest] = /^\/([^/]*)\/?(.*)$/s.exec(name)
    if (example && top === 'example') { if (name === '/example') { response.writeHead(301, { Location: '/example/' }).end(); return } if (plain(request, response, example, rest)) return } else {
      const other = others.find(one => path.basename(one) === top); if (other) { if (name === `/${top}`) { response.writeHead(301, { Location: `/${top}/` }).end(); return } if (plain(request, response, other, rest)) return } else if (main && plain(request, response, main, name.slice(1))) return
    }
    wrong(response, 404, { code: 'not_found', message: 'There is nothing here.', next: 'Go back to the beginning.' })
  }
  const server = http.createServer((request, response) => { handle(request, response).catch(error => { if (!response.headersSent) wrong(response, 400, plainError(error)); else response.destroy() }) })
  return { listen: port => new Promise((done, no) => { server.once('error', no); server.listen(port, '127.0.0.1', () => { server.removeListener('error', no); done(server.address().port) }) }), windows: () => open.size, async end() { for (const one of open) one.end(); server.closeAllConnections(); await new Promise(done => server.close(done)) } }
}
