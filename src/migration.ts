import { type ProjectBase, type Session, type Snapshot, id } from './project.ts'
import { type Project, parse, walk, find } from './model.ts'
import {
  type Scheduling,
  type ScheduleProject,
  createScheduleProject,
  normalizeSchedules,
} from './schedule/model.ts'

type Legacy = Omit<Project, 'version' | 'kind'> & { version: 1 | 2; scheduling?: Scheduling }
const documentFields = (p: ProjectBase) => p as unknown as Legacy
function planDocument(source: ProjectBase): Project {
  const { scheduling, ...rest } = documentFields(source)
  return parse(JSON.stringify(rest))
}
function scheduleDocument(source: ProjectBase, key: string, ids: Map<string, string>): ScheduleProject {
  const raw = documentFields(source)
  const plan = planDocument(source)
  const project = createScheduleProject()
  const db = structuredClone(raw.scheduling!)
  const local = (k: string) => {
    if (!k) return ''
    if (!ids.has(k)) ids.set(k, id())
    return ids.get(k)!
  }
  const subjects = [
    ...walk(plan.courses).filter((a) => ['subject', 'practice', 'exam', 'custom'].includes(a.kind)),
    ...plan.library,
  ]
  project.id = key
  project.created = raw.created
  project.modified = raw.modified
  project.name = raw.name + ' · Расписание'
  project.colors = [...raw.colors]
  project.categories = plan.categories.map((c) => ({
    id: local(c.id),
    name: c.name,
    color: c.color!,
    role: c.role,
  }))
  project.library = subjects.map((a) => ({
    id: local(a.id),
    name: a.name,
    style: structuredClone(a.style),
    category: local(a.category ?? ''),
  }))
  for (const sheet of db.sheets) {
    sheet.term.course = find(plan, sheet.term.course)?.name ?? sheet.term.course
    sheet.term.semester = find(plan, sheet.term.semester)?.name ?? sheet.term.semester
    for (const b of sheet.blocks) {
      delete (b as typeof b & { plan?: string }).plan
      b.options = b.options.map(local)
      b.availability = Object.fromEntries(Object.entries(b.availability).map(([k, v]) => [local(k), v]))
    }
    for (const e of sheet.events) e.subject = local(e.subject)
  }
  for (const e of db.templates) e.subject = local(e.subject)
  db.view.choices = db.view.choices.map(local)
  db.view.highlight = ''
  delete (db as Scheduling & { active?: boolean }).active
  project.scheduling = db
  normalizeSchedules(project)
  return project
}
function convert(
  source: Session,
  read: (project: ProjectBase) => ProjectBase | undefined,
): Session | undefined {
  const project = read(source.project)
  if (!project) return
  const history = (list: Snapshot[]) => {
    const out: Snapshot[] = []
    let previous = JSON.stringify({ ...project, modified: 0 })
    for (const item of list.slice().reverse()) {
      const next = read(item.project)
      if (!next) continue
      const value = JSON.stringify({ ...next, modified: 0 })
      if (value === previous) continue
      out.push({ action: item.action, project: next })
      previous = value
    }
    return out.reverse()
  }
  return { project, past: history(source.past), future: history(source.future) }
}
export function splitLegacy(source: Session): Session[] {
  const raw = documentFields(source.project)
  const plan = convert(source, planDocument)!
  if (raw.version === 1 || !raw.scheduling?.sheets?.length) return [plan]
  const key = id(),
    ids = new Map<string, string>()
  const schedule = convert(source, (p) =>
    documentFields(p).scheduling ? scheduleDocument(p, key, ids) : undefined,
  )!
  return (raw.scheduling as Scheduling & { active?: boolean }).active ? [schedule, plan] : [plan, schedule]
}
