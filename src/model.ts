import initial from './template.json' with { type: 'json' }
import { metadata, id, type ProjectBase, type Style } from './project.ts'
export { id, type Style } from './project.ts'
export const types = {
  course: 'Курс',
  semester: 'Семестр',
  subject: 'Дисциплина',
  practice: 'Практикум',
  exam: 'Экзамен',
  group: 'Группа',
  choice: 'Блок по выбору',
  optional: 'Факультативы',
  history: 'Историко-философская группа',
  custom: 'Блок',
  title: 'Заголовок',
  code: 'Код специальности',
  program: 'Программа',
  text: 'Текст',
  logo: 'Логотип',
  decor: 'Декор',
  legend: 'Легенда',
  category: 'Категория',
}
export type Kind = keyof typeof types
export interface Item {
  id: string
  kind: Kind
  name: string
  style: Partial<Style>
  items?: Item[]
  category?: string
  number?: number
  count?: number
  summary?: string
  detail?: string
  description?: string
  image?: string
  hidden?: boolean
  links?: string[]
  width?: number
  shape?: string
  markerSize?: number
  hideOn?: string[]
  color?: string
  role?: string
  inset?: number
  spacing?: number
  offset?: number
  trailing?: number
  offsetBefore?: number
}
export interface Page {
  id: string
  name: string
  mode: 'plan' | 'detail' | 'free'
  items: Item[]
  courses: string[]
}
export const standard = {
  name: 'Программная инженерия',
  page: '#061323',
  column: '#152636',
  header: '#DCC5A6',
  heading: '#061323',
  text: '#FFFFFF',
  frame: '#515151',
  line: '#515151',
  accent: '#EAC899',
  family: 'Inter',
  size: 26,
  leading: 1.1923,
  weight: 400,
  title: 64,
  program: 72,
  course: 52,
  semester: 40,
  legend: 24,
  radius: 50,
  stroke: 4,
  padding: 25,
  margin: 110,
  marker: 28,
  markerRadius: 8,
  gap: 22,
  density: 1,
}
export type Theme = typeof standard
export interface Project extends ProjectBase {
  kind: 'plan'
  width: number
  height: number
  theme: Theme
  themes: Theme[]
  categories: Item[]
  courses: Item[]
  pages: Page[]
  library: Item[]
  view: { page: string; zoom: number; all: boolean; preview: boolean; selected: string[] }
}
export const group = (a: Item) => ['choice', 'optional', 'history', 'group'].includes(a.kind)
export const linked = (a: Item) => ['choice', 'optional', 'history'].includes(a.kind)
export const positioned = (a: Item) =>
  ['logo', 'decor', 'legend', 'program', 'code', 'title', 'text'].includes(a.kind)
export const walk = (items: Item[]): Item[] => items.flatMap((a) => [a, ...walk(a.items ?? [])])
export const semesters = (p: Project) => p.courses.flatMap((c) => c.items!)
export const elements = (p: Project) => [
  ...walk(p.courses),
  ...p.categories,
  ...p.pages.flatMap((a) => a.items),
  ...p.library,
]
export const find = (p: Project, key: string) => elements(p).find((a) => a.id === key)
export const parent = (p: Project, key: string) =>
  walk(p.courses).find((a) => a.items?.some((b) => b.id === key))
export const semester = (p: Project, key: string) =>
  semesters(p).find((s) => walk(s.items!).some((a) => a.id === key))
export const pageOf = (p: Project, key: string) => p.pages.find((a) => a.items.some((b) => b.id === key))
export const current = (p: Project) => p.pages.find((a) => a.id === p.view.page) ?? p.pages[0]
export const visibleCourses = (p: Project, page: Page) =>
  p.courses.filter((c) => !page.courses.length || page.courses.includes(c.id))
export function label(a: Item, detail = false) {
  if (!linked(a)) return a.name
  const override = detail ? a.detail : a.summary
  if (override) return override
  if (a.kind === 'optional') return a.name
  const name = a.kind === 'choice' ? a.name + ' ' + a.number : a.name
  return name + ' (' + a.count + ' из ' + a.items!.length + ')'
}
export function item(kind: Kind, name = types[kind], style: Partial<Style> = {}): Item {
  return { id: id(), kind, name, style }
}
export function make(p: Project, kind: Kind, name?: string): Item {
  const a = item(kind, name)
  if (kind === 'course' || kind === 'semester' || group(a)) a.items = []
  if (kind === 'semester') a.width = 1
  if (kind === 'choice') {
    a.name = name ?? 'Блок дисциплин по выбору'
    a.number = Math.max(0, ...walk(p.courses).map((i) => i.number ?? 0)) + 1
  }
  if (kind === 'choice' || kind === 'history') a.count = 1
  if (kind === 'category') a.color = '#7BCE4F'
  if (['choice', 'subject', 'practice', 'history'].includes(kind)) {
    a.category = p.categories.find((c) => c.role === kind)?.id ?? p.categories[0]?.id
  }
  return a
}
export function newPage(p: Project, mode: Page['mode'], source = p.pages[0]): Page {
  const page: Page = {
    id: id(),
    name:
      mode === 'plan'
        ? 'Учебный план'
        : mode === 'detail'
          ? 'Дисциплины по выбору'
          : 'Страница ' + (p.pages.length + 1),
    mode,
    items: [],
    courses: [],
  }
  if (mode === 'free') return page
  page.items =
    source && source.mode !== 'free'
      ? source.items.filter((a) => a.kind !== 'text').map((a) => ({ ...structuredClone(a), id: id() }))
      : [
          item('title', 'УЧЕБНЫЙ ПЛАН БАЗОВОГО ВЫСШЕГО ОБРАЗОВАНИЯ', { x: 110, y: 62, width: 2670 }),
          item('code', '09.03.04', { x: 110, y: 162, width: 354 }),
          item('program', 'Разработка Программно-Информационных Систем', { x: 470, y: 162, width: 2350 }),
          item('decor', 'Декор', { x: 2848, y: 24, width: 992, height: 204 }),
          item('logo', 'Логотип', { x: 2848, y: 24, width: 992, height: 204 }),
          item('legend', 'Легенда', { x: 110, y: 1946, width: 1017, height: 281 }),
        ]
  return page
}
export function defaultCategories(): Item[] {
  return structuredClone(initial.categories).map((a, i) => ({
    ...a,
    kind: 'category',
    style: {},
    role: ['subject', '', '', '', '', 'choice', 'practice', 'history'][i],
  }))
}
export function create(template: boolean): Project {
  const p: Project = {
    ...metadata('plan', template ? '09.03.04 • Программная инженерия' : 'Новый учебный план'),
    width: 3840.3,
    height: 2308,
    theme: { ...standard },
    themes: [],
    categories: defaultCategories(),
    courses: [],
    pages: [],
    library: [],
    view: { page: '', zoom: 0, all: false, preview: false, selected: [] },
  }
  if (template) p.courses = structuredClone(initial.courses) as Item[]
  else {
    const c = make(p, 'course', '1 курс')
    c.items!.push(make(p, 'semester', '1 семестр'), make(p, 'semester', '2 семестр'))
    p.courses.push(c)
  }
  p.pages.push(newPage(p, 'plan'), newPage(p, 'detail'))
  if (!template)
    for (const page of p.pages)
      for (const a of page.items) {
        if (a.kind === 'code') a.name = '00.00.00'
        if (a.kind === 'program') a.name = 'Название образовательной программы'
        if (a.kind === 'logo' || a.kind === 'decor') a.hidden = true
      }
  p.categories.find((c) => c.role === 'choice')!.hideOn = [p.pages[1].id]
  p.view.page = p.pages[0].id
  return p
}
export function duplicate(a: Item): Item {
  const b = structuredClone(a)
  const ids = new Map<string, string>()
  for (const node of walk([b])) {
    ids.set(node.id, id())
    node.id = ids.get(node.id)!
  }
  for (const node of walk([b])) node.links = node.links?.map((key) => ids.get(key) ?? key)
  return b
}
export function container(p: Project, key: string): Item[] | undefined {
  const a = find(p, key)
  if (!a) return
  return (
    parent(p, key)?.items ??
    pageOf(p, key)?.items ??
    (a.kind === 'course' ? p.courses : a.kind === 'category' ? p.categories : p.library)
  )
}
export function canPlace(a: Item, target?: Item) {
  if (!target) return a.kind === 'course'
  if (target.kind === 'course') return a.kind === 'semester'
  if (target.kind === 'semester')
    return !positioned(a) && !['category', 'course', 'semester'].includes(a.kind)
  return group(target) && ['practice', 'subject', 'custom'].includes(a.kind)
}
export function move(p: Project, keys: string[], to: string, index: number, copy = false) {
  const target = find(p, to)
  const list = target?.items ?? p.courses
  const all = walk(p.courses).concat(p.library)
  const selected = all.filter((a) => keys.includes(a.id))
  const children = new Set(selected.flatMap((a) => walk(a.items ?? [])))
  const nodes = selected.filter((a) => !children.has(a))
  if (
    !nodes.length ||
    nodes.some((a) => !canPlace(a, target) || walk([a]).includes(target!)) ||
    (to && !target)
  )
    return
  const inserted = nodes.map((a) => {
    const from = container(p, a.id)!
    if (copy || from === p.library) return duplicate(a)
    const i = from.indexOf(a)
    if (from === list && i < index) index--
    from.splice(i, 1)
    return a
  })
  list.splice(index, 0, ...inserted)
  p.view.selected = inserted.map((a) => a.id)
}
export function remove(p: Project, keys: string[]) {
  for (const key of keys) {
    const from = container(p, key)
    if (from)
      from.splice(
        from.findIndex((a) => a.id === key),
        1,
      )
  }
  p.view.selected = []
}
export function normalize(p: Project) {
  const all = elements(p)
  const ids = new Set(all.map((a) => a.id))
  const cats = new Set(p.categories.map((a) => a.id))
  for (const a of all) {
    if (a.category && !cats.has(a.category)) delete a.category
    if (a.links) a.links = a.links.filter((key) => ids.has(key))
    if (a.count != null) a.count = Math.min(Math.max(1, Math.floor(a.count)), Math.max(1, a.items!.length))
  }
  for (const page of p.pages) page.courses = page.courses.filter((key) => p.courses.some((c) => c.id === key))
  const required = new Set(p.courses.filter((c) => walk([c]).some(linked)).map((c) => c.id))
  for (const mode of ['plan', 'detail'] as const) {
    if (!required.size) break
    const pages = p.pages.filter((a) => a.mode === mode)
    if (!pages.length) {
      p.pages.push(newPage(p, mode))
      continue
    }
    if (pages.some((a) => !a.courses.length)) continue
    for (const key of required) {
      if (!pages.some((a) => a.courses.includes(key))) pages[0].courses.push(key)
    }
  }
  if (!p.pages.length) p.pages.push(newPage(p, 'plan'))
  for (const a of all)
    if (a.hideOn) a.hideOn = a.hideOn.filter((key) => p.pages.some((page) => page.id === key))
  p.view.page = current(p).id
  p.view.selected = p.view.selected.filter((key) => ids.has(key))
}
export function parse(raw: string): Project {
  const p = JSON.parse(raw) as Project
  if (Number(p.version) === 1 || Number(p.version) === 2) {
    delete (p as Project & { scheduling?: unknown }).scheduling
    p.version = 3
    p.kind = 'plan'
  }
  if (
    p.version !== 3 ||
    p.kind !== 'plan' ||
    'scheduling' in p ||
    !p.id ||
    !p.pages?.length ||
    !p.theme ||
    !p.view ||
    !p.courses ||
    !p.categories ||
    !p.library ||
    !p.colors ||
    !p.themes ||
    !p.width ||
    !p.height
  )
    throw Error('Неверный формат проекта')
  if (
    !Array.isArray(p.view.selected) ||
    !Number.isFinite(p.view.zoom) ||
    p.view.zoom < 0 ||
    p.view.zoom > 3 ||
    !Number.isFinite(p.width) ||
    p.width < 600 ||
    p.width > 14400 ||
    !Number.isFinite(p.height) ||
    p.height < 400 ||
    p.height > 14400
  )
    throw Error('Размер документа')
  for (const t of [p.theme, ...p.themes]) {
    if (!['Inter', 'Roboto'].includes(t.family) || ![400, 500, 600, 700].includes(t.weight))
      throw Error('Неизвестный шрифт')
    for (const key of Object.keys(standard) as (keyof Theme)[]) {
      if (typeof t[key] !== typeof standard[key] || (typeof t[key] === 'number' && !Number.isFinite(t[key])))
        throw Error('Ошибка настроек темы')
    }
  }
  for (const page of p.pages)
    if (
      !['plan', 'detail', 'free'].includes(page.mode) ||
      !Array.isArray(page.courses) ||
      !Array.isArray(page.items)
    )
      throw Error('Ошибка страницы')
  const ids = new Set<string>()
  for (const a of [...p.pages, ...elements(p)]) {
    if (typeof a.id !== 'string' || ids.has(a.id) || typeof a.name !== 'string')
      throw Error('Ошибка структуры проекта')
    ids.add(a.id)
    if ('kind' in a) {
      if (
        !a.style ||
        !Object.hasOwn(types, a.kind) ||
        (a.image && !/^data:image\/(png|svg\+xml);base64,/i.test(a.image))
      )
        throw Error('Неверные данные элемента')
      if ((group(a) || a.kind === 'course' || a.kind === 'semester') && !Array.isArray(a.items))
        throw Error('Ошибка группы')
      if (a.kind === 'semester' && (!a.width || a.width <= 0)) throw Error('Ошибка ширины')
      if (
        (a.style.family && !['Inter', 'Roboto'].includes(a.style.family)) ||
        (a.style.weight && ![400, 500, 600, 700].includes(a.style.weight))
      )
        throw Error('Ошибка шрифта')
      if (a.kind === 'category' && !a.color) throw Error('Ошибка категории')
    }
  }
  normalize(p)
  return p
}
