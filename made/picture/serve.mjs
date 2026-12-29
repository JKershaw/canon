// Serves this folder, because browsers don't load a module from a file. The picture itself never loads this one.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const kinds = { '/index.html': 'text/html; charset=utf-8', '/picture.js': 'text/javascript; charset=utf-8', '/picture.json': 'application/json; charset=utf-8' }
const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname, file = path === '/' ? '/index.html' : path
  if (!kinds[file]) { response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return response.end('There is nothing here.') }
  response.writeHead(200, { 'content-type': kinds[file], 'cache-control': 'no-cache' }); response.end(await readFile(new URL('.' + file, import.meta.url)))
})
server.listen(Number(process.env.PORT) || 4173, '127.0.0.1', () => console.log(`The picture is at http://localhost:${server.address().port}`))
