import { useSyncExternalStore } from 'react'
import { createStore } from './vendor/store.mjs'
import { id, type ProjectBase, type Session } from './project.ts'
export type { Snapshot, Session } from './project.ts'

interface State {
  session?: Session
  projects: ProjectBase[]
  status: string
  dialog: string
  focus: string
}
const store = createStore<State>(() => ({ projects: [], status: '', dialog: '', focus: '' }))
export const state = store.getState
export const set = store.setState
export const useEditor = () => useSyncExternalStore(store.subscribe, state)
export interface ProjectCodec<P extends ProjectBase = ProjectBase> {
  kind: P['kind']
  parse: (raw: string) => P
  normalize: (project: P) => void
  colors?: (project: P, previous: P) => string[]
}
const codecs = new Map<string, ProjectCodec>()
export function register<P extends ProjectBase>(codec: ProjectCodec<P>) {
  if (codecs.has(codec.kind)) throw Error('Повторная регистрация редактора ' + codec.kind)
  codecs.set(codec.kind, {
    kind: codec.kind,
    parse: codec.parse,
    normalize: (project) => codec.normalize(project as P),
    colors: (project, previous) => codec.colors?.(project as P, previous as P) ?? [],
  })
  return {
    session() {
      const s = state().session
      if (!s || s.project.kind !== codec.kind) throw Error('Другой тип проекта')
      return s as Session<P>
    },
    edit(action: string, change: (p: P) => void) {
      save(apply(this.session(), action, change))
    },
  }
}
export function apply<P extends ProjectBase>(
  session: Session<P>,
  action: string,
  change: (p: P) => void,
): Session<P> {
  const project = structuredClone(session.project)
  change(project)
  const codec = codecs.get(project.kind)!
  codec.normalize(project)
  const colors = codec.colors?.(project, session.project) ?? []
  if (colors.length) project.colors = [...new Set([...colors, ...project.colors])].slice(0, 12)
  if (JSON.stringify(project) === JSON.stringify(session.project)) return session
  project.modified = Date.now()
  return { project, past: [...session.past.slice(-79), { project: session.project, action }], future: [] }
}
export function step<P extends ProjectBase>(session: Session<P>, undo: boolean): Session<P> {
  const from = undo ? session.past : session.future
  if (!from.length) return session
  const to = undo ? session.future : session.past
  const snapshot = from.at(-1)!
  const next = [...to, { project: session.project, action: snapshot.action }]
  return {
    project: snapshot.project,
    past: undo ? from.slice(0, -1) : next,
    future: undo ? next : from.slice(0, -1),
  }
}
let db: IDBDatabase
const sessions = new Map<string, Session>()
let revision = 0
type LegacyReader = (session: Session) => Session[]
let legacy: LegacyReader
const migrate = (s: Session) => (s.project.version === 3 ? [s] : legacy(s))
function persist(records: Session[]) {
  const rev = ++revision
  if (!db) {
    set({ status: 'Хранилище недоступно' })
    return
  }
  const tx = db.transaction('projects', 'readwrite')
  for (const record of records) tx.objectStore('projects').put(record, record.project.id)
  tx.oncomplete = () => {
    if (rev === revision) set({ status: 'Сохранено' })
  }
  tx.onabort = () => {
    if (rev === revision) set({ status: 'Ошибка сохранения' })
  }
}
export async function restore(readLegacy: LegacyReader) {
  legacy = readLegacy
  db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('study-plans', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('projects')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  const records = await new Promise<Session[]>((resolve, reject) => {
    const req = db.transaction('projects').objectStore('projects').getAll()
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  const changed: Session[] = []
  for (const record of records) {
    const converted = migrate(record)
    if (record.project.version !== 3) changed.push(...converted)
    for (const s of converted) sessions.set(s.project.id, s)
  }
  set({
    projects: [...sessions.values()].map((s) => s.project).sort((a, b) => b.modified - a.modified),
    status: 'Сохранено',
  })
  if (changed.length) persist(changed)
}
function commit(records: Session[], active: Session) {
  const keys = new Set(records.map((s) => s.project.id))
  for (const s of records) sessions.set(s.project.id, s)
  const projects = [...records.map((s) => s.project), ...state().projects.filter((p) => !keys.has(p.id))]
  set({ projects, session: active, status: 'Сохранение…' })
  persist(records)
}
export function save<P extends ProjectBase>(session: Session<P>) {
  commit([session], session)
}
export function open(project: ProjectBase) {
  save({ project, past: [], future: [] })
  set({ dialog: '', focus: '' })
}
export function reopen(key: string) {
  const session = sessions.get(key)
  if (session) set({ session, dialog: '', focus: '' })
}
export function home() {
  set({ session: undefined, focus: '', dialog: '' })
}
export function importFile(raw: string) {
  const obj = JSON.parse(raw) as ProjectBase
  const codec = codecs.get(obj.kind)
  if (obj.version === 3 && !codec) throw Error('Неизвестный тип проекта')
  const records = migrate({ project: codec ? codec.parse(raw) : obj, past: [], future: [] })
  for (const { project } of records) {
    if (sessions.has(project.id)) project.id = id()
    project.modified = Date.now()
  }
  commit(records, records[0])
  set({ dialog: '', focus: '' })
}
export function history(undo: boolean) {
  save(step(state().session!, undo))
}
export function rename(name: string) {
  save(apply(state().session!, 'Название проекта', (p) => (p.name = name)))
}
export function restoreStep(index: number) {
  let s = state().session!
  for (let i = s.past.length; i > index; i--) s = step(s, true)
  save(s)
  set({ dialog: '' })
}
