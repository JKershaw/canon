// `node work/app.js PLACE [BRANCH]` is the app for one project: its service, with an address of its own (canon/app/work/running.md).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { homeOf, runningAt, service, versionOf } from './work.js'
import { hash, isFile, isFolder, json, plainError, readJson, sleep, writeWhole } from './util.js'

// A terminal that is closed sends a hang-up, also to what was started in it with `&` or `nohup`. The app goes on.
process.on('SIGHUP', () => {})
const here = path.dirname(fileURLToPath(import.meta.url)), beside = name => path.join(here, '..', name)
const [given, branch = null] = process.argv.slice(2)
if (!given || given.startsWith('-')) { console.log('node app.js PLACE [BRANCH] is the app for the project in this folder. It prints its address, and goes on until nobody has needed it for ten minutes.'); process.exit(given === '--help' ? 0 : 2) }
const home = homeOf(), far = /^(https?:|git@)/.test(given), place = far ? given : (() => { try { return fs.realpathSync(path.resolve(given)) } catch { return path.resolve(given) } })()
const at = path.join(runningAt(home), `${hash(`${place}\n${branch ?? ''}`).slice(0, 24)}.json`), alive = pid => { try { process.kill(pid, 0); return true } catch (error) { return error.code === 'EPERM' } }
if (!far && !isFolder(place)) { console.error(`There is no folder ${given}.`); process.exit(1) }

/** Two that are started at once: the second one sees this file and ends. */
async function mine() {
  fs.mkdirSync(path.dirname(at), { recursive: true, mode: 0o700 })
  for (let i = 0; i < 50; i++) {
    try { fs.writeFileSync(at, json({ place, branch, pid: process.pid }), { flag: 'wx', mode: 0o600 }); return true } catch (error) { if (error.code !== 'EEXIST') throw error }
    const other = readJson(at)
    if (other && other.pid !== process.pid && alive(other.pid) && await really(other)) { console.log(other.address ? `It is running already: ${other.address}` : 'It is being started already.'); return false }
    if (!other) { await sleep(100); if (readJson(at)) continue }
    try { fs.rmSync(at) } catch {}
  }
  return false
}
/** A number can belong to something else by now, so it has to answer. One without an address is still starting. */
async function really({ address, word, pid }) {
  if (!address) { for (let i = 0; i < 100; i++) { await sleep(100); const now_ = readJson(at); if (!now_ || now_.pid !== pid) return false; if (now_.address) return true; if (!alive(pid)) return false } return false }
  for (let i = 0; i < 3; i++) { try { return (await (await fetch(`${address.split('#')[0]}here`, { headers: { 'X-Canon': word }, signal: AbortSignal.timeout(5000) })).json()).pid === pid } catch { await sleep(300) } }
  return false
}
const clear = () => { if (readJson(at)?.pid === process.pid) try { fs.rmSync(at) } catch {} }

if (!await mine()) process.exit(0)
let s = null, k = null
const over = async code => { try { await s?.end(); await k?.end() } catch {} clear(); process.exit(code) }
for (const name of ['SIGTERM', 'SIGINT']) process.on(name, () => over(0))
process.on('unhandledRejection', error => { console.error(error) })
try {
  const { keeper } = await import(pathToFileURL(path.join(here, '..', 'keeper', 'keeper.js'))), shelf = path.resolve(process.env.CANON_SHELF ?? beside('canon'))
  k = await keeper({ place, branch: branch ?? undefined, home, shelf })
  const version = versionOf()
  s = await service({ keeper: k, place, branch, home, shelf, version, window: ['window', 'picture', 'workbench'].map(beside).filter(isFolder), example: isFile(path.join(beside('example'), 'project.json')) ? beside('example') : null, leave: () => over(0) })
  writeWhole(at, json({ place: k.place ?? place, ...(k.place && k.place !== place ? { asked: place } : {}), branch, pid: process.pid, address: s.address, word: s.word, version }), 0o600)
  if (s.moved) console.log(s.moved)
  console.log(s.address)
} catch (error) { const is = plainError(error); console.error([is.message, is.next].filter(Boolean).join('\n')); if (process.env.CANON_DEBUG) console.error(error); await over(1) }
