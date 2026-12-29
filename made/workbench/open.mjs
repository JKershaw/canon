// Serves this folder, so that a browser can load index.html: `PORT=8080 node open.mjs`. The browser never loads this file.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const here = import.meta.dirname
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' }
const server = createServer(async (ask, answer) => {
  try {
    const name = decodeURIComponent(new URL(ask.url, 'http://x').pathname)
    const file = path.join(here, name.endsWith('/') ? name + 'index.html' : name), type = types[path.extname(file)]
    if (!file.startsWith(here + path.sep) || !type) throw new Error('not here')
    const body = await readFile(file)
    answer.writeHead(200, { 'content-type': type }).end(body)
  } catch { answer.writeHead(404, { 'content-type': 'text/plain' }).end('Not found') }
})
server.listen(process.env.PORT ?? 8080, '127.0.0.1', () => console.log(`The workbench is at http://localhost:${server.address().port}/`))
