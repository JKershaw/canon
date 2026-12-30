// Everything that is known about the project at this moment, as the Keeper gives it, in the form in which Work needs it.
import path from 'node:path'
import { flat, isObject, isFile, readJson } from './util.js'

export function looks({ k, place }) {
  const file = (...way) => path.join(place, '.canon', ...way)
  /** What stands in a file of `.canon/` (canon/app/keeper/files.md). */
  const known = (name, otherwise) => { const value = readJson(file(name), otherwise); return value ?? otherwise }
  const config = () => { const one = readJson(path.join(place, 'canon', 'canon.json'), {}); return isObject(one) ? one : {} }
  const answers = part => { const all = known('answers.json', {}); return Array.isArray(all[part]) ? all[part] : [] }

  async function look() {
    const [status, project, jobs, settings] = await Promise.all([k.ask('status'), k.ask('project'), k.ask('jobs'), k.ask('settings')])
    const own = project.looking ? {} : config(), parts = status.parts ?? [], cut = parts.some(part => part.name === '*'), needs = new Map((own.parts ?? []).filter(isObject).map(one => [one.name, one.needs ?? []]))
    const free = parts.filter(part => part.name !== '*').map(part => ({ ...part, uses: part.uses ?? needs.get(part.name) ?? [] })), made = own.made ?? 'made'
    const folderOf = name => cut ? (own.parts ?? []).find(one => one.name === name)?.folder ?? name : ''
    const pages = new Map(project.pages.map(page => [page.id, page]))
    return {
      status, project, jobs, settings, config: own, looking: project.looking, cut, parts, free, pages, first: project.first, name: project.name, made,
      meet: own.meet ?? null, limits: own.limits ?? {}, at_once: Math.max(1, Math.floor(own.limits?.at_once ?? 3)), left: status.left ?? null,
      /** Where a part lies, below the folder for what was built and below the project. */
      sub: name => name === '*' || name == null ? '' : folderOf(name), at: name => path.join(made, name === '*' || name == null ? '' : folderOf(name)),
      part: name => parts.find(part => part.name === name) ?? (name == null && !cut ? parts[0] : null),
      call: name => name === '*' ? project.name : name ?? project.name,
      inUse: name => jobs.find(job => job.kind === 'build' && job.in_use && (!cut || job.part === name)) ?? null,
    }
  }
  /** How somebody says what is wrong when a part isn't there. */
  const lineAt = (l, page, text) => l.pages.get(page)?.lines.find(line => line.text === flat(text)) ?? null
  /** What has to be tried in a part, by the care that the project needs. */
  const due = part => Array.isArray(part.due) ? part.lines.filter(line => part.due.includes(line.number)) : part.lines.filter(line => !('answer' in line) && !line.accepted || line.stale || line.conflicting)
  /** Whether a part is changed or made anew, and why (canon/app/keeper/due.md). */
  async function way(l, name) {
    if (k.since) return k.since(name)
    const part = l.part(name), from = l.inUse(name), rows = [...part.lines.filter(line => line.unmade || (line.mend && !line.accepted)).map(line => ({ page: line.page, number: line.number, was: line.unmade?.was ?? null, is: line.text, ...(line.mend ? { wrong: true, saw: line.saw } : {}) })), ...(part.gone ?? []).map(one => ({ page: one.page, was: one.was, is: null }))]
    const change = from && rows.length > 0 && rows.length <= part.lines.length / 3
    return { way: change ? 'change' : 'new', can: Boolean(from) && rows.length > 0, from: from?.number ?? null, rows, why: !from ? 'it was never built' : !rows.length ? 'nothing on its pages has changed since it was built' : change ? `only ${rows.length} of its ${part.lines.length} lines are new, changed, gone or to mend` : `${rows.length} lines are new, changed, gone or to mend, and that is more than a third of its ${part.lines.length}`, also: [] }
  }
  const program = name => file('again', path.basename(name))
  /** The small program that tries a line, if there is one: the last that was left for these words. */
  const programOf = (part, line) => { const one = answers(part).findLast(one => one.again && one.line === line.text && one.page === line.page); return one && isFile(program(one.again)) ? { name: path.basename(one.again), at: program(one.again) } : null }
  /** Who saw it. What the owner only agreed should be mended was seen by whoever tried it. */
  const sawBy = (part, line) => line.by !== 'person' ? line.by : answers(part).some(one => one.check != null && one.line === line.text && one.page === line.page && one.saw === line.saw) ? 'a checker' : 'the owner'
  return { look, config, known, answers, due, way, programOf, sawBy, file }
}
