import { metadata, id, type ProjectBase, type Style } from '../project.ts'
export type Preset = 'Classic' | 'Academic'
export type Recurrence = 'weekly' | 'even' | 'odd' | 'dates' | 'range' | 'once'
export type Rule = 'type' | 'subject' | 'category' | 'location' | 'custom'
export interface AcademicTerm {
  id: string
  course: string
  semester: string
  year: string
  start: string
  end: string
  numbering: 'semester' | 'iso'
  firstWeek: number
}
export interface StudentGroup {
  id: string
  name: string
  width: number
  hidden: boolean
  style: Partial<Style>
  subgroups: StudentSubgroup[]
}
export interface StudentSubgroup {
  id: string
  name: string
}
export interface Teacher {
  id: string
  name: string
}
export interface Room {
  id: string
  name: string
  building: string
  campus: string
}
export interface TimeSlot {
  id: string
  start: number
  end: number
  height: number
  style: Partial<Style>
}
export interface Day {
  id: string
  name: string
  weekday: number
  slots: TimeSlot[]
}
export interface ElectiveGroup {
  id: string
  name: string
  count: number
  options: string[]
  availability: Record<string, string[]>
}
export interface LessonType {
  id: string
  name: string
  color: string
}
export interface ScheduleEvent {
  id: string
  term: string
  subject: string
  name: string
  day: string
  slot: string
  start: number
  end: number
  type: string
  groups: string[]
  subgroups: string[]
  available: string[]
  teachers: string[]
  room: string
  format: string
  period: Recurrence
  dates: string[]
  from: string
  until: string
  block: string
  comment: string
  style: Partial<Style>
  separate: boolean
  source: string
  address: string
}
export interface CellRange {
  day: string
  slots: string[]
  groups: string[]
  start?: number
  end?: number
  source?: { r: number; c: number; rows: number; cols: number }
}
export interface VisualMerge extends CellRange {
  id: string
  text: string
  style: Partial<Style>
  kind: 'info' | 'divider' | 'visual' | 'cell'
}
export interface ScheduleTheme {
  name: string
  preset: Preset
  page: string
  empty: string
  card: string
  text: string
  line: string
  header: string
  heading: string
  alert: string
  accent: string
  elective: string
  online: string
  info: string
  lecture: string
  practice: string
  language: string
  family: string
  weight: number
  size: number
  leading: number
  stroke: number
  radius: number
  pad: number
  row: number
  column: number
  align: string
  marker: number
  title: number
  legend: number
  rule: Rule
  rules: { id: string; match: string; color: string }[]
}
export interface GridCell {
  r: number
  c: number
  rows: number
  cols: number
  text: string
  style: Partial<Style>
  id?: string
  kind?: string
  events?: string[]
  day?: string
  slot?: string
  groups?: string[]
  original?: GridCell[]
}
export interface Table {
  cells: GridCell[]
  widths: number[]
  heights: number[]
  name: string
}
export interface Schedule {
  id: string
  name: string
  term: AcademicTerm
  groups: StudentGroup[]
  days: Day[]
  events: ScheduleEvent[]
  blocks: ElectiveGroup[]
  merges: VisualMerge[]
  types: LessonType[]
  title: string
  note: string
  legend: string
  headerStyle?: Partial<Style>
  legendStyle?: Partial<Style>
  dayLabel: string
  timeLabel: string
  preset: Preset
  themes: Record<Preset, ScheduleTheme>
  defaults: { start: number; duration: number; gap: number }
  source?: Table
  width: number
  height: number
  orientation: 'landscape' | 'portrait'
  fitPage?: boolean
  split: boolean
  showLegend: boolean
}
export interface ScheduleView {
  active: string
  selected: string[]
  range?: CellRange
  selecting?: boolean
  mode: 'table' | 'timeline' | 'source'
  parallel: 'cards' | 'compact'
  groups: string[]
  track: boolean
  choices: string[]
  week: 'typical' | 'odd' | 'even' | 'date'
  date: string
  highlight: string
  focus: string
  zoom: number
}
export interface Scheduling {
  sheets: Schedule[]
  teachers: Teacher[]
  rooms: Room[]
  presets: ScheduleTheme[]
  templates: ScheduleEvent[]
  view: ScheduleView
}
export interface Subject {
  id: string
  name: string
  category?: string
  style: Partial<Style>
}
export interface Category {
  id: string
  name: string
  color: string
  role?: string
}
export interface ScheduleProject extends ProjectBase {
  kind: 'schedule'
  library: Subject[]
  categories: Category[]
  scheduling: Scheduling
  preview: boolean
}
export function createScheduleProject(): ScheduleProject {
  return {
    ...metadata('schedule', 'Новое расписание'),
    library: [],
    categories: [],
    scheduling: newScheduling(),
    preview: false,
  }
}
export const findSubject = (p: ScheduleProject, key: string) => p.library.find((a) => a.id === key)
export const weekdays = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье']
export const periods: Record<Recurrence, string> = {
  weekly: 'Еженедельно',
  even: 'Чётные недели',
  odd: 'Нечётные недели',
  dates: 'Конкретные даты',
  range: 'Диапазон дат',
  once: 'Разовое',
}
export const standardTimes = [
  [540, 625],
  [635, 720],
  [730, 815],
  [835, 920],
  [930, 1015],
  [1025, 1110],
  [1120, 1205],
]
export const time = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
export const interval = (a: { start: number; end: number }) => time(a.start) + '–' + time(a.end)
export function minutes(value: string) {
  const [h, m] = value.split(':').map(Number)
  return h * 60 + m
}
export function dateString(date = new Date()) {
  return date.toISOString().slice(0, 10)
}
export function newScheduling(): Scheduling {
  return {
    sheets: [],
    teachers: [],
    rooms: [],
    presets: [],
    templates: [],
    view: {
      active: '',
      selected: [],
      mode: 'table',
      parallel: 'cards',
      groups: [],
      track: false,
      choices: [],
      week: 'typical',
      date: dateString(),
      highlight: '',
      focus: '',
      zoom: 1,
    },
  }
}
export function preset(kind: Preset, p?: ScheduleProject): ScheduleTheme {
  const common = {
    preset: kind,
    name: kind,
    family: 'Inter',
    weight: 400,
    leading: 1.2,
    stroke: 1,
    pad: 7,
    column: 190,
    row: 52,
    align: 'center',
    marker: 7,
    title: 19,
    legend: 10,
    size: 12,
    rule: 'type' as Rule,
    rules: [],
  }
  if (kind === 'Classic')
    return {
      ...common,
      page: '#FFFFFF',
      empty: '#E2F1DF',
      card: '#FFFFFF',
      text: '#111111',
      line: '#191919',
      header: '#FFFFFF',
      heading: '#121212',
      alert: '#C00000',
      accent: '#2F527E',
      elective: '#FFCC99',
      online: '#E1E8FA',
      info: '#D5E5F6',
      lecture: '#FFCCFF',
      practice: '#CCFFFF',
      language: '#FFFF99',
      radius: 0,
    }
  return {
    ...common,
    page: '#061323',
    empty: '#152636',
    card: '#152636',
    text: '#FFFFFF',
    line: '#515151',
    header: '#DCC5A6',
    heading: '#061323',
    alert: '#FF7777',
    accent: '#EAC899',
    elective: p?.categories.find((c) => c.role === 'choice')?.color ?? '#F8B463',
    online: '#85C6F9',
    info: '#253E54',
    lecture: '#DA85AC',
    practice: '#74C4E9',
    language: '#EAC532',
    radius: 7,
    pad: 10,
    align: 'left',
    row: 62,
  }
}
export const slot = (start: number, end: number): TimeSlot => ({ id: id(), start, end, height: 0, style: {} })
export function day(weekday: number, empty = false): Day {
  return {
    id: id(),
    weekday,
    name: weekdays[weekday] ?? 'День ' + (weekday + 1),
    slots: empty ? [] : standardTimes.map(([a, b]) => slot(a, b)),
  }
}
export const student = (name: string): StudentGroup => ({
  id: id(),
  name,
  width: 0,
  hidden: false,
  style: {},
  subgroups: [],
})
export function createSchedule(p: ScheduleProject, empty = false): Schedule {
  const now = new Date(),
    year = now.getFullYear() - (now.getMonth() < 8 ? 1 : 0)
  const term = {
    id: id(),
    course: '',
    semester: '',
    year: year + '–' + (year + 1),
    start: year + '-09-01',
    end: year + 1 + '-06-30',
    numbering: 'semester' as const,
    firstWeek: 1,
  }
  const types = [
    'Лекция',
    'Семинар',
    'Практика',
    'Лабораторная работа',
    'Факультатив',
    'Проектный практикум',
    'Консультация',
    'Экзамен',
    'Пользовательский тип',
  ].map((name, i) => ({
    id: id(),
    name,
    color: [
      '#FFCCFF',
      '#CCFFFF',
      '#CCFFFF',
      '#D9F2FD',
      '#FFF1D1',
      '#DFE8F2',
      '#F4EEFF',
      '#FADADA',
      '#FFFFFF',
    ][i],
  }))
  return {
    id: id(),
    term,
    name: 'Расписание ' + (p.scheduling.sheets.length + 1),
    title: 'Расписание учебных занятий',
    note: '',
    legend: 'Легенда',
    dayLabel: 'Дни',
    timeLabel: 'Часы',
    groups: empty ? [] : [student('Группа 1')],
    days: empty ? [] : weekdays.slice(0, 6).map((_, i) => day(i)),
    types,
    events: [],
    blocks: [],
    merges: [],
    preset: 'Classic',
    themes: { Classic: preset('Classic', p), Academic: preset('Academic', p) },
    defaults: { start: 540, duration: 85, gap: 10 },
    width: 1200,
    height: 850,
    orientation: 'landscape',
    split: false,
    showLegend: true,
  }
}
export function activate(p: ScheduleProject, key: string) {
  const v = p.scheduling.view
  const sheet = p.scheduling.sheets.find((s) => s.id === key)
  Object.assign(v, {
    active: key,
    selected: [],
    range: undefined,
    selecting: false,
    groups: [],
    choices: [],
    track: false,
    highlight: '',
    focus: '',
    mode: sheet?.source && !sheet.events.length ? 'source' : 'table',
  })
}
export const activeSheet = (p: ScheduleProject) =>
  p.scheduling.sheets.find((s) => s.id === p.scheduling.view.active)
export const theme = (s: Schedule) => s.themes[s.preset]
export const subjectName = (p: ScheduleProject, e: ScheduleEvent) =>
  e.name || findSubject(p, e.subject)?.name.replaceAll('\n', ' ') || 'Без названия'
export const listSubjects = (p: ScheduleProject) => p.library
export const groupNames = (s: Schedule, keys: string[]) =>
  s.groups
    .filter((g) => keys.includes(g.id))
    .map((g) => g.name)
    .join(', ')
export function addGroup(s: Schedule, name: string, include = false) {
  const previous = s.groups.map((g) => g.id)
  const g = student(name)
  s.groups.push(g)
  if (include) {
    for (const e of s.events) {
      if (e.groups.length > 1 && previous.every((k) => e.groups.includes(k))) e.groups.push(g.id)
      if (e.available.length && previous.every((k) => e.available.includes(k))) e.available.push(g.id)
    }
    for (const b of s.blocks)
      for (const a of Object.values(b.availability)) if (previous.every((k) => a.includes(k))) a.push(g.id)
  }
  return g
}
export function removeGroups(s: Schedule, keys: string[]) {
  const keep = (k: string) => !keys.includes(k)
  s.groups = s.groups.filter((g) => keep(g.id))
  const subs = s.groups.flatMap((g) => g.subgroups.map((a) => a.id))
  for (const e of s.events) {
    e.groups = e.groups.filter(keep)
    e.available = e.available.filter(keep)
    e.subgroups = e.subgroups.filter((k) => subs.includes(k))
  }
  for (const b of s.blocks)
    for (const k of Object.keys(b.availability)) b.availability[k] = b.availability[k].filter(keep)
  for (const m of s.merges) m.groups = m.groups.filter(keep)
  s.merges = s.merges.filter((m) => m.groups.length)
}
export function blockFor(s: Schedule, subject: string) {
  return s.blocks.find((b) => b.options.includes(subject))
}
export function event(s: Schedule, d: Day, t: TimeSlot, groups: string[], subject = ''): ScheduleEvent {
  return {
    id: id(),
    term: s.term.id,
    subject,
    name: '',
    day: d.id,
    slot: t.id,
    start: t.start,
    end: t.end,
    type: s.types[0].id,
    groups: [...groups],
    available: [],
    subgroups: [],
    teachers: [],
    room: '',
    format: 'Очно',
    period: 'weekly',
    dates: [],
    from: '',
    until: '',
    block: '',
    comment: '',
    style: {},
    separate: false,
    source: '',
    address: '',
  }
}
export function addEvent(
  _p: ScheduleProject,
  s: Schedule,
  d: Day,
  t: TimeSlot,
  groups: string[],
  subject = '',
) {
  const e = event(s, d, t, groups, subject)
  const block = blockFor(s, subject)
  if (block) {
    e.block = block.id
    e.available = [...groups]
    e.groups = []
  }
  s.events.push(e)
  return e
}
export function resources(
  p: ScheduleProject,
  e: ScheduleEvent,
  teachers: string,
  room: string,
  building: string,
  campus: string,
) {
  const db = p.scheduling
  e.teachers = teachers
    .split(/[,;/\n]/)
    .map((a) => a.trim())
    .filter(Boolean)
    .map((name) => {
      let teacher = db.teachers.find((a) => a.name === name)
      if (!teacher) {
        teacher = { name, id: id() }
        db.teachers.push(teacher)
      }
      return teacher.id
    })
  if (!room && !building && !campus) {
    e.room = ''
    return
  }
  let place = db.rooms.find((a) => a.name === room && a.building === building && a.campus === campus)
  if (!place) {
    place = { id: id(), name: room, building, campus }
    db.rooms.push(place)
  }
  e.room = place.id
}
export const teacherNames = (p: ScheduleProject, e: ScheduleEvent) =>
  e.teachers
    .map((k) => p.scheduling.teachers.find((a) => a.id === k)?.name)
    .filter(Boolean)
    .join(', ')
export const roomFor = (p: ScheduleProject, e: ScheduleEvent) =>
  p.scheduling.rooms.find((a) => a.id === e.room)
export const placeName = (p: ScheduleProject, e: ScheduleEvent) => {
  const r = roomFor(p, e)
  return [r?.name, r?.building, r?.campus, e.format === 'Очно' ? '' : e.format].filter(Boolean).join(' · ')
}
export function setSlot(s: Schedule, t: TimeSlot, start: number, end: number, update: boolean) {
  for (const a of s.events.filter((e) => e.slot === t.id)) {
    if (update) {
      a.start = start
      a.end = end
    } else a.slot = ''
  }
  t.start = start
  t.end = end
}
export function cloneSchedule(s: Schedule) {
  const result = structuredClone(s)
  const ids = new Map<string, string>()
  const renew = (a: { id: string }) => {
    const key = id()
    ids.set(a.id, key)
    a.id = key
  }
  const map = (k: string) => ids.get(k) ?? k
  renew(result)
  renew(result.term)
  const renewCell = (c: GridCell) => {
    if (c.id) c.id = id()
    c.original?.forEach(renewCell)
  }
  result.source?.cells.forEach(renewCell)
  result.name += ' — копия'
  for (const g of result.groups) {
    renew(g)
    g.subgroups.forEach(renew)
  }
  for (const d of result.days) {
    renew(d)
    d.slots.forEach(renew)
  }
  result.types.forEach(renew)
  result.events.forEach(renew)
  for (const b of result.blocks) {
    renew(b)
    for (const k of Object.keys(b.availability)) b.availability[k] = b.availability[k].map(map)
  }
  for (const m of result.merges) {
    renew(m)
    m.day = map(m.day)
    m.groups = m.groups.map(map)
    m.slots = m.slots.map((k) => {
      const [tag, key, time] = k.split(':')
      return tag === 'tick' ? [tag, map(key), time].join(':') : tag === 'time' ? tag + ':' + map(key) : map(k)
    })
  }
  for (const e of result.events) {
    e.slot = map(e.slot)
    e.day = map(e.day)
    e.term = result.term.id
    e.block = map(e.block)
    e.type = map(e.type)
    e.groups = e.groups.map(map)
    e.available = e.available.map(map)
    e.subgroups = e.subgroups.map(map)
  }
  return result
}
export function normalizeSchedules(p: ScheduleProject) {
  const db = p.scheduling
  for (const s of db.sheets) {
    const groups = new Set(s.groups.map((g) => g.id))
    const subs = new Set(s.groups.flatMap((g) => g.subgroups.map((a) => a.id)))
    for (const e of s.events) {
      e.groups = e.groups.filter((a) => groups.has(a))
      e.available = e.available.filter((a) => groups.has(a))
      e.subgroups = e.subgroups.filter((a) => subs.has(a))
      const day = s.days.find((d) => d.id === e.day)
      if (!day?.slots.some((t) => t.id === e.slot)) e.slot = ''
      if (!s.blocks.some((b) => b.id === e.block)) e.block = ''
    }
    for (const m of s.merges) {
      m.groups = m.groups.filter((a) => groups.has(a))
      m.slots = m.slots.filter(
        (k) =>
          k.startsWith('tick:') ||
          k.startsWith('time:') ||
          s.days.find((d) => d.id === m.day)?.slots.some((t) => t.id === k),
      )
    }
    s.merges = s.merges.filter((m) => m.slots.length && m.groups.length)
    for (const b of s.blocks) {
      b.options = b.options.filter((k) => findSubject(p, k))
      for (const key of Object.keys(b.availability)) {
        if (!b.options.includes(key)) delete b.availability[key]
        else b.availability[key] = b.availability[key].filter((k) => groups.has(k))
      }
      b.count = Math.max(1, Math.min(Math.floor(b.count), b.options.length || 1))
    }
    for (const e of s.events) {
      if (e.block && !e.subject) e.block = ''
      const b = s.blocks.find((a) => a.id === e.block)
      if (b && e.subject && !b.options.includes(e.subject) && findSubject(p, e.subject))
        b.options.push(e.subject)
    }
    for (const d of s.days) d.slots.sort((a, b) => a.start - b.start || a.end - b.end)
  }
  const v = db.view,
    s = activeSheet(p)
  if (!s) {
    v.active = db.sheets[0]?.id ?? ''
    v.selected = []
    return
  }
  v.groups = v.groups.filter((k) => s.groups.some((g) => g.id === k))
  v.selected = v.selected.filter(
    (k) =>
      [...s.groups, ...s.events, ...s.days, ...s.days.flatMap((d) => d.slots), ...s.blocks, ...s.merges].some(
        (a) => a.id === k,
      ) || s.source?.cells.some((c) => c.id === k),
  )
  v.choices = v.choices.filter((k) => s.blocks.some((b) => b.options.includes(k)))
  for (const b of s.blocks) {
    const selected = v.choices.filter((k) => b.options.includes(k))
    if (selected.length > b.count) v.choices = v.choices.filter((k) => !selected.slice(b.count).includes(k))
  }
  if (
    v.range &&
    !v.range.source &&
    (!s.days.some((a) => a.id === v.range!.day) ||
      v.range.groups.some((k) => !s.groups.some((a) => a.id === k)) ||
      v.range.slots.some(
        (k) =>
          !k.startsWith('tick:') &&
          !k.startsWith('time:') &&
          !s.days.flatMap((a) => a.slots).some((a) => a.id === k),
      ))
  )
    v.range = undefined
  if (v.mode === 'source' && !s.source) v.mode = 'table'
}
export function linkSubject(p: ScheduleProject, s: Schedule, e: ScheduleEvent, key: string) {
  const prior = subjectName(p, e)
  e.subject = key
  e.name = key ? '' : prior
  const b = blockFor(s, key)
  if (!b && e.block) {
    e.groups = [...new Set([...e.groups, ...e.available])]
    e.available = []
  }
  e.block = b?.id ?? ''
  if (b && e.groups.length && !e.available.length) {
    e.available = e.groups
    e.groups = []
  }
}
export function createSubject(p: ScheduleProject, name: string) {
  const a: Subject = { id: id(), name, style: {} }
  p.library.push(a)
  return a
}
export function parseSchedule(raw: string) {
  const p = JSON.parse(raw) as ScheduleProject
  if (
    !p ||
    p.version !== 3 ||
    p.kind !== 'schedule' ||
    !p.id ||
    typeof p.name !== 'string' ||
    !Array.isArray(p.library) ||
    !Array.isArray(p.categories) ||
    !Array.isArray(p.scheduling?.sheets) ||
    !p.scheduling.view ||
    !Array.isArray(p.colors) ||
    'courses' in p ||
    'pages' in p
  )
    throw Error('Неверный формат расписания')
  const db = p.scheduling
  if (
    ![
      db.teachers,
      db.rooms,
      db.presets,
      db.templates,
      db.view.groups,
      db.view.selected,
      db.view.choices,
    ].every(Array.isArray) ||
    !['table', 'source', 'timeline'].includes(db.view.mode) ||
    !Number.isFinite(db.view.zoom) ||
    db.view.zoom < 0 ||
    db.view.zoom > 3 ||
    typeof p.preview !== 'boolean' ||
    p.library.some((a) => !a.id || typeof a.name !== 'string' || !a.style) ||
    p.categories.some((c) => !c.id || typeof c.name !== 'string' || typeof c.color !== 'string')
  )
    throw Error('Неверные настройки расписания')
  for (const s of p.scheduling.sheets) {
    if (
      !s.term ||
      !s.themes?.[s.preset] ||
      !Array.isArray(s.events) ||
      !Array.isArray(s.groups) ||
      !Array.isArray(s.days) ||
      !Array.isArray(s.blocks) ||
      !Array.isArray(s.types) ||
      !Array.isArray(s.merges)
    )
      throw Error('Неверная структура расписания')
    if (
      !s.id ||
      !s.defaults ||
      !s.types.length ||
      s.groups.some((g) => !g.id || !Array.isArray(g.subgroups)) ||
      s.days.some((d) => !d.id || !Array.isArray(d.slots)) ||
      s.events.some(
        (e) =>
          !e.id ||
          ![e.groups, e.available, e.subgroups, e.teachers, e.dates].every(Array.isArray) ||
          !Number.isFinite(e.start) ||
          !Number.isFinite(e.end),
      ) ||
      (s.source && ![s.source.cells, s.source.widths, s.source.heights].every(Array.isArray))
    )
      throw Error('Неверные данные расписания')
    for (const t of Object.values(s.themes))
      if (!['Inter', 'Roboto'].includes(t.family) || ![400, 500, 600, 700].includes(t.weight))
        throw Error('Неизвестный шрифт')
  }
  normalizeSchedules(p)
  return p
}
