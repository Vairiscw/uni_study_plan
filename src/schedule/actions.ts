import { set } from '../store.ts'
import { edit, updateSchedule, scheduleView, scheduleSession } from './store.ts'
import { id } from '../project.ts'
import {
  type Schedule,
  type ScheduleEvent,
  activeSheet,
  cloneSchedule,
  activate,
  day,
  slot,
  removeGroups,
  addEvent,
  blockFor,
  createSchedule,
} from './model.ts'
import {
  eventsIn,
  merge,
  splitLesson,
  moveEvents,
  audience,
  rangeTimes,
  mergeSource,
  splitSource,
} from './logic.ts'

const project = () => scheduleSession().project
export const sheet = () => activeSheet(project())!
export const ui = () => project().scheduling.view
export const choose = (key: string, shift = false) =>
  scheduleView({
    selected: shift
      ? ui().selected.includes(key)
        ? ui().selected.filter((k) => k !== key)
        : [...ui().selected, key]
      : key
        ? [key]
        : [],
    range: undefined,
    selecting: false,
    focus: '',
  })
export function newSheet(empty = false) {
  edit('Новое расписание', (p) => {
    const s = createSchedule(p, empty)
    p.scheduling.sheets.push(s)
    activate(p, s.id)
  })
}
export function openSheet(key: string) {
  const p = structuredClone(project())
  activate(p, key)
  scheduleView(p.scheduling.view)
}
export function scheduleCopy() {
  updateSchedule('Копия расписания', (s, p) => {
    const copy = cloneSchedule(s)
    p.scheduling.sheets.push(copy)
    activate(p, copy.id)
  })
}
export function eraseSchedule() {
  const keys = ui().selected
  const s = sheet()
  const groupKeys = s.groups.filter((a) => keys.includes(a.id)).map((a) => a.id)
  if (
    groupKeys.length &&
    s.events.some((e) => audience(s, e).some((k) => groupKeys.includes(k))) &&
    !confirm('Убрать группы из занятий? Занятия сохранятся, у записей без групп появится предупреждение.')
  )
    return
  if (
    s.days.some((d) => keys.includes(d.id) && s.events.some((e) => e.day === d.id)) &&
    !confirm('Удалить день и все его занятия?')
  )
    return
  updateSchedule('Удаление', (s, _p, v) => {
    removeGroups(s, groupKeys)
    s.days = s.days.filter((d) => !keys.includes(d.id))
    for (const d of s.days) d.slots = d.slots.filter((t) => !keys.includes(t.id))
    s.events = s.events.filter((e) => !keys.includes(e.id) && s.days.some((d) => d.id === e.day))
    s.merges = s.merges.filter((a) => !keys.includes(a.id))
    for (const c of s.source?.cells ?? []) if (keys.includes(c.id!)) c.text = ''
    s.blocks = s.blocks.filter((b) => !keys.includes(b.id))
    v.selected = []
    v.range = undefined
  })
}
export function addLesson(
  subject = '',
  at?: { day: string; slot: string; groups: string[]; start?: number; end?: number },
  template?: ScheduleEvent,
  blockId?: string,
) {
  updateSchedule('Добавление занятия', (s, p, v) => {
    const pos =
      at ?? (v.range ? { day: v.range.day, slot: v.range.slots[0], groups: v.range.groups } : undefined)
    const d = s.days.find((d) => d.id === pos?.day) ?? s.days[0] ?? day(0, true)
    if (!s.days.includes(d)) s.days.push(d)
    let t = d.slots.find((t) => t.id === pos?.slot)
    if (!t && at?.start != null && at.end != null) t = slot(at.start, at.end)
    if (!t && v.range?.start != null && v.range.end != null) t = slot(v.range.start, v.range.end)
    if (!t) t = d.slots[0]
    if (!t) {
      t = slot(s.defaults.start, s.defaults.start + s.defaults.duration)
      d.slots.push(t)
    }
    const groups = [...(pos?.groups ?? v.selected.filter((k) => s.groups.some((g) => g.id === k)))]
    if (!groups.length) groups.push(...s.groups.filter((g) => !g.hidden).map((g) => g.id))
    const e = addEvent(p, s, d, t, groups, subject)
    if (blockId) {
      const b = s.blocks.find((b) => b.id === blockId)!
      e.block = b.id
      e.available = b.availability[subject] ?? groups
      e.groups = []
    }
    if (template)
      Object.assign(e, {
        ...structuredClone(template),
        type: s.types.find((t) => t.id === template.type)?.id ?? s.types[0].id,
        id: e.id,
        term: s.term.id,
        day: d.id,
        slot: t.id,
        start: t.start,
        end: t.end,
        groups: e.groups,
        available: e.available,
        subgroups: [],
        block: e.block,
      })
    if (!d.slots.includes(t)) e.slot = ''
    v.selected = [e.id]
    v.range = undefined
    v.selecting = false
    v.focus = e.id
    if (v.mode === 'source') v.mode = 'table'
  })
}
let clipboard: ScheduleEvent[] = []
let clipboardProject = ''
export function copyEvents() {
  clipboardProject = project().id
  clipboard = structuredClone(sheet()?.events.filter((e) => ui().selected.includes(e.id)) ?? [])
}
export function pasteEvents(duplicate = false) {
  const source = duplicate
    ? sheet()?.events.filter((e) => ui().selected.includes(e.id))
    : clipboardProject === project().id
      ? clipboard
      : []
  if (!source?.length) return
  updateSchedule(duplicate ? 'Дублирование' : 'Вставка', (s, _p, v) => {
    const list = source.map((e) => {
      const a = structuredClone(e)
      a.id = id()
      a.term = s.term.id
      if (!s.days.some((d) => d.id === a.day)) a.day = s.days[0]?.id ?? ''
      if (!s.types.some((t) => t.id === a.type)) a.type = s.types[0].id
      if (!s.blocks.some((b) => b.id === a.block)) a.block = blockFor(s, a.subject)?.id ?? ''
      return a
    })
    s.events.push(...list)
    v.selected = list.map((a) => a.id)
    v.selecting = false
    if (v.range && !v.range.source) {
      const t = s.days.find((d) => d.id === v.range!.day)?.slots.find((t) => t.id === v.range!.slots[0])
      if (t) moveEvents(s, v.selected, audience(s, list[0])[0], v.range.day, t, v.range.groups[0])
    }
    v.range = undefined
  })
}
export function join(kind: 'common' | 'visual' | 'info' | 'divider') {
  if (!ui().range) return
  updateSchedule('Объединение', (s, p, v) => {
    const range = v.range!
    if (range.source && s.source) {
      const key = mergeSource(s.source, range.source)
      if (!key) return
      v.selected = [key]
    } else {
      const list = eventsIn(s, range)
      if (kind === 'common' && !list.length) {
        const d = s.days.find((d) => d.id === range.day)!
        const { slots, start, end } = rangeTimes(s, range)
        const t = slots[0] ?? slot(start, end)
        addEvent(p, s, d, t, range.groups)
      }
      const key = merge(s, range, kind, kind === 'info' ? 'Информационная строка' : '')
      if (!key) return
      v.selected = [key]
    }
    v.selecting = false
    v.range = undefined
  })
  set({ dialog: '' })
}
export function selectCells(enabled = true) {
  scheduleView({ selecting: enabled, range: undefined, selected: [] })
}
export function joinRequest() {
  const v = ui(),
    r = v.range
  if (!r || (r.source ? r.source.rows * r.source.cols < 2 : r.groups.length * r.slots.length < 2)) {
    scheduleView({ selecting: true, selected: [] })
    return
  }
  if (r.source) {
    join('visual')
    return
  }
  set({ dialog: 'merge' })
}
export function split(independent: boolean) {
  updateSchedule('Разделение', (s, _p, v) => {
    const key = v.selected[0]
    const e = s.events.find((e) => e.id === key)
    const source = s.source?.cells.find((c) => c.id === key)
    if (e) v.selected = splitLesson(s, e, independent)
    else if (source && s.source) v.selected = [splitSource(s.source, source)]
    else {
      s.merges = s.merges.filter((m) => m.id !== key)
      v.selected = []
    }
  })
  set({ dialog: '' })
}
export function requestSplit() {
  if (sheet()?.events.some((e) => e.id === ui().selected[0])) set({ dialog: 'split' })
  else split(false)
}
export function regrid(
  s: Schedule,
  dayKeys: string[],
  start: number,
  duration: number,
  gap: number,
  update: boolean,
) {
  const days = s.days.filter((d) => dayKeys.includes(d.id))
  for (const d of days) {
    let n = start
    for (const t of d.slots) {
      const end = Math.min(1439, n + duration)
      for (const e of s.events.filter((e) => e.slot === t.id)) {
        if (update) {
          e.start = n
          e.end = end
        } else e.slot = ''
      }
      t.start = n
      t.end = end
      n = end + gap
    }
  }
  s.defaults = { start, duration, gap }
}
