import { id } from '../project.ts'
import { findSubject as find, type ScheduleProject as Project } from './model.ts'
import {
  type Schedule,
  type ScheduleEvent,
  type ScheduleView,
  type Day,
  type TimeSlot,
  type VisualMerge,
  type CellRange,
  type Table,
  type GridCell,
  type StudentGroup,
  subjectName,
  interval,
  roomFor,
  teacherNames,
  placeName,
  periods,
  standardTimes,
  slot,
} from './model.ts'

const dayMs = 86400000
const dateNumber = (date: string) => Math.floor(Date.parse(date) / dayMs)
const monday = (day: number) => day - ((((day + 3) % 7) + 7) % 7)
export function weekNumber(s: Schedule, day: number) {
  const start =
    s.term.numbering === 'iso'
      ? dateNumber(new Date(day * dayMs + 3 * dayMs).getUTCFullYear() + '-01-04')
      : dateNumber(s.term.start)
  return Math.floor((monday(day) - monday(start)) / 7) + (s.term.numbering === 'iso' ? 1 : s.term.firstWeek)
}
function occurs(s: Schedule, e: ScheduleEvent, n: number) {
  if (n < dateNumber(s.term.start) || n > dateNumber(s.term.end)) return false
  if (e.period === 'once' || e.period === 'dates') return e.dates.some((a) => dateNumber(a) === n)
  if (e.period === 'range')
    return (!e.from || n >= dateNumber(e.from)) && (!e.until || n <= dateNumber(e.until))
  return e.period === 'weekly' || Math.abs(weekNumber(s, n) % 2) === (e.period === 'odd' ? 1 : 0)
}
function matchesWeek(s: Schedule, e: ScheduleEvent, v: ScheduleView, other?: ScheduleEvent) {
  const day = s.days.find((d) => d.id === e.day)
  if (!day) return false
  const first = monday(dateNumber(v.week === 'date' ? v.date : s.term.start)) + (day.weekday % 7)
  const last = v.week === 'date' ? first : dateNumber(s.term.end)
  for (let n = first; n <= last && n - first <= 3660; n += 7) {
    if (
      (v.week === 'odd' || v.week === 'even') &&
      Math.abs(weekNumber(s, n) % 2) !== (v.week === 'odd' ? 1 : 0)
    )
      continue
    if (occurs(s, e, n) && (!other || occurs(s, other, n))) return true
  }
  return false
}
export const visibleGroups = (s: Schedule, v: ScheduleView) =>
  s.groups.filter((g) => !g.hidden && (!v.groups.length || v.groups.includes(g.id)))
export function audience(s: Schedule, e: ScheduleEvent) {
  const block = s.blocks.find((b) => b.id === e.block)
  return [
    ...new Set([
      ...e.groups,
      ...e.available,
      ...(block?.availability[e.subject] ?? []),
      ...s.groups.filter((g) => g.subgroups.some((a) => e.subgroups.includes(a.id))).map((g) => g.id),
    ]),
  ]
}
export function shown(s: Schedule, v: ScheduleView) {
  const groups = visibleGroups(s, v)
  return s.events.filter((e) => {
    if (!matchesWeek(s, e, v)) return false
    if (v.track && e.block && !v.choices.includes(e.subject) && !e.groups.length && !e.subgroups.length)
      return false
    const keys = audience(s, e)
    return !keys.length || groups.some((g) => keys.includes(g.id))
  })
}
export function check(p: Project, s: Schedule, v: ScheduleView) {
  const issues = new Map<string, string[]>()
  function report(e: ScheduleEvent, message: string) {
    const prev = issues.get(e.id) ?? []
    issues.set(e.id, [...prev, message])
  }
  const events = shown(s, v)
  for (const e of s.events) {
    if (e.end <= e.start || e.start < 0 || e.end > 1439) report(e, 'Некорректное время')
    if ((!e.subject && !e.name) || (e.subject && !find(p, e.subject))) report(e, 'Нет дисциплины')
    if (!audience(s, e).length) report(e, 'Не указана группа')
    if (
      e.period === 'dates' &&
      e.dates.some(
        (date) => (new Date(date).getUTCDay() + 6) % 7 !== s.days.find((d) => d.id === e.day)?.weekday,
      )
    )
      report(e, 'Даты приходятся на разные дни недели')
    if (!s.days.some((d) => d.id === e.day)) report(e, 'Нет дня')
    if ((e.period === 'dates' || e.period === 'once') && !e.dates.length) report(e, 'Не указана дата')
    if (e.period === 'range' && e.until && e.from > e.until) report(e, 'Проверьте диапазон дат')
  }
  for (const [i, a] of events.entries())
    for (const b of events.slice(i + 1)) {
      if (a.day !== b.day || a.start >= b.end || b.start >= a.end || !matchesWeek(s, a, v, b)) continue
      const reasons: string[] = []
      if (a.teachers.some((k) => b.teachers.includes(k))) reasons.push('Преподаватель')
      const room = roomFor(p, a)
      if (room?.name && a.room === b.room && a.format !== 'Онлайн' && b.format !== 'Онлайн')
        reasons.push('Аудитория')
      const mandatory = (e: ScheduleEvent) =>
        !e.block || e.groups.length || e.subgroups.length || (v.track && v.choices.includes(e.subject))
      if (mandatory(a) && mandatory(b)) {
        const common = audience(s, a).filter((k) => audience(s, b).includes(k))
        for (const key of common) {
          const g = s.groups.find((g) => g.id === key)!
          const sub = (e: ScheduleEvent) => g.subgroups.filter((t) => e.subgroups.includes(t.id))
          if (
            !a.groups.includes(key) &&
            !b.groups.includes(key) &&
            sub(a).length &&
            sub(b).length &&
            !sub(a).some((t) => sub(b).includes(t))
          )
            continue
          reasons.push(g.name)
        }
      }
      if (reasons.length) {
        const message = reasons.join(', ') + ' · '
        report(a, message + subjectName(p, b))
        report(b, message + subjectName(p, a))
      }
    }
  return issues
}
export const isStandard = (e: { start: number; end: number }) =>
  standardTimes.some(([a, b]) => e.start === a && e.end === b)
export function eventText(p: Project, s: Schedule, e: ScheduleEvent) {
  const b = s.blocks.find((x) => x.id === e.block)
  const type = s.types.find((t) => t.id === e.type)?.name ?? ''
  const subtitle = [type, interval(e), e.period !== 'weekly' ? periods[e.period] : '']
    .filter(Boolean)
    .join(' · ')
  const groups = e.block
    ? s.groups
        .filter((g) => audience(s, e).includes(g.id) && !e.groups.includes(g.id))
        .map((g) => g.name)
        .join(', ')
    : ''
  const subs = s.groups
    .flatMap((g) => g.subgroups.filter((a) => e.subgroups.includes(a.id)).map((a) => a.name))
    .join(', ')
  return [
    b ? b.name + ' · ' + b.count + ' из ' + b.options.length : '',
    subjectName(p, e),
    subtitle,
    e.period === 'once' || e.period === 'dates'
      ? e.dates.join(', ')
      : e.period === 'range'
        ? [e.from, e.until].filter(Boolean).join(' – ')
        : '',
    teacherNames(p, e),
    placeName(p, e),
    groups ? 'Доступно · ' + groups : '',
    !audience(s, e).length ? 'Группа не назначена' : '',
    subs,
    e.comment,
  ]
    .filter(Boolean)
    .join('\n')
}
export function spans(groups: StudentGroup[], keys: string[], split = false) {
  const out: { index: number; length: number }[] = []
  groups.forEach((g, index) => {
    if (!keys.includes(g.id)) return
    const prev = out.at(-1)
    if (!split && prev && prev.index + prev.length === index) prev.length++
    else out.push({ index, length: 1 })
  })
  return out
}
export function rangeTimes(s: Schedule, r: CellRange) {
  const slots = s.days.find((d) => d.id === r.day)?.slots.filter((t) => r.slots.includes(t.id)) ?? []
  const start =
    slots.length === r.slots.length ? Math.min(...slots.map((t) => t.start)) : (r.start ?? Infinity)
  const end = slots.length === r.slots.length ? Math.max(...slots.map((t) => t.end)) : (r.end ?? -Infinity)
  return { slots, start, end }
}
export function eventsIn(s: Schedule, r: CellRange) {
  const { start, end, slots } = rangeTimes(s, r)
  return s.events.filter(
    (e) =>
      e.day === r.day &&
      audience(s, e).some((k) => r.groups.includes(k)) &&
      (slots.some((t) => t.id === e.slot) ||
        (e.start < end &&
          start < e.end &&
          (!e.slot || !slots.length || r.slots.some((k) => k.startsWith('tick:'))))),
  )
}
export function merge(s: Schedule, r: CellRange, kind: 'common' | 'visual' | 'info' | 'divider', text = '') {
  const list = eventsIn(s, r)
  const { start, end, slots } = rangeTimes(s, r)
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end || !r.groups.length) return
  if (kind === 'common') {
    const a = list[0]
    if (!a) return
    a.start = Math.min(start, ...list.map((e) => e.start))
    a.end = Math.max(end, ...list.map((e) => e.end))
    a.slot = slots.find((t) => t.start === a.start && t.end === a.end)?.id ?? ''
    a.groups = [...new Set([...r.groups, ...list.flatMap((e) => audience(s, e))])]
    a.available = []
    a.block = ''
    a.separate = false
    s.events = s.events.filter((e) => e === a || !list.includes(e))
    return a.id
  }
  const m: VisualMerge = { id: id(), ...structuredClone(r), text, style: {}, kind }
  if (kind === 'visual' && list.length) {
    m.groups = [...new Set([...r.groups, ...list.flatMap((e) => audience(s, e))])]
    m.start = Math.min(start, ...list.map((e) => e.start))
    m.end = Math.max(end, ...list.map((e) => e.end))
  }
  s.merges = s.merges.filter(
    (old) =>
      old.day !== r.day ||
      !old.groups.some((k) => r.groups.includes(k)) ||
      !old.slots.some((k) => r.slots.includes(k)),
  )
  s.merges.push(m)
  return m.id
}
export function mergeSource(table: Table, range: NonNullable<CellRange['source']>) {
  const cells = table.cells.filter(
    (c) =>
      c.r < range.r + range.rows &&
      c.r + c.rows > range.r &&
      c.c < range.c + range.cols &&
      c.c + c.cols > range.c,
  )
  if (cells.length < 2) return
  const r = Math.min(...cells.map((c) => c.r)),
    c = Math.min(...cells.map((c) => c.c))
  const rows = Math.max(...cells.map((a) => a.r + a.rows)) - r,
    cols = Math.max(...cells.map((a) => a.c + a.cols)) - c
  if (cells.reduce((sum, a) => sum + a.rows * a.cols, 0) !== rows * cols) return
  const original = cells.sort((a, b) => a.r - b.r || a.c - b.c)
  const merged: GridCell = {
    ...original[0],
    id: id(),
    r,
    c,
    rows,
    cols,
    original,
    text: original
      .map((a) => a.text)
      .filter(Boolean)
      .join('\n'),
  }
  table.cells = table.cells.filter((a) => !cells.includes(a))
  table.cells.push(merged)
  return merged.id
}
export function splitSource(table: Table, cell: GridCell) {
  const original =
    cell.original ??
    Array.from({ length: cell.rows * cell.cols }, (_, i) => ({
      ...cell,
      id: id(),
      rows: 1,
      cols: 1,
      r: cell.r + Math.floor(i / cell.cols),
      c: cell.c + (i % cell.cols),
      text: i ? '' : cell.text,
    }))
  const oldText = original
    .map((a) => a.text)
    .filter(Boolean)
    .join('\n')
  if (oldText !== cell.text) {
    original[0].text = cell.text
    for (const c of original.slice(1)) c.text = ''
  }
  table.cells.splice(table.cells.indexOf(cell), 1, ...original)
  return original[0].id ?? (original[0].id = id())
}
function lessonSlots(s: Schedule, e: ScheduleEvent) {
  const slots =
    s.days.find((d) => d.id === e.day)?.slots.filter((t) => e.start <= t.start && t.end <= e.end) ?? []
  return slots.length > 1 && slots[0].start === e.start && slots.at(-1)!.end === e.end ? slots : []
}
export function canSplit(s: Schedule, e: ScheduleEvent) {
  return !e.separate && (audience(s, e).length > 1 || lessonSlots(s, e).length > 1)
}
export function splitLesson(s: Schedule, e: ScheduleEvent, independent: boolean) {
  if (!independent) {
    e.separate = true
    return [e.id]
  }
  const keys = audience(s, e)
  const slots = lessonSlots(s, e)
  const intervals = slots.length ? slots : [{ id: e.slot, start: e.start, end: e.end }]
  const events = keys.flatMap((k) =>
    intervals.map((t) => ({
      ...structuredClone(e),
      slot: t.id,
      start: t.start,
      end: t.end,
      id: id(),
      groups: e.groups.includes(k) ? [k] : [],
      available: e.groups.includes(k) ? [] : [k],
      subgroups: e.subgroups.filter((a) =>
        s.groups.find((g) => g.id === k)?.subgroups.some((b) => b.id === a),
      ),
      separate: true,
    })),
  )
  if (!events.length) return [e.id]
  s.events.splice(s.events.indexOf(e), 1, ...events)
  return events.map((e) => e.id)
}
export function moveEvents(
  s: Schedule,
  keys: string[],
  origin: string,
  day: string,
  t: TimeSlot,
  target: string,
) {
  const first = s.events.find((e) => e.id === keys[0])
  if (!first) return
  const dt = t.start - first.start
  const old = s.days.findIndex((d) => d.id === first.day)
  const delta = s.days.findIndex((d) => d.id === day) - old
  const shift = s.groups.findIndex((g) => g.id === target) - s.groups.findIndex((g) => g.id === origin)
  const shiftGroup = (k: string) => s.groups[s.groups.findIndex((g) => g.id === k) + shift]?.id ?? k
  for (const e of s.events.filter((e) => keys.includes(e.id))) {
    const d = s.days[s.days.findIndex((d) => d.id === e.day) + delta]
    if (!d || e.start + dt < 0 || e.end + dt > 1439) continue
    e.day = d.id
    e.start += dt
    e.end += dt
    e.slot = d.slots.find((a) => a.start === e.start && a.end === e.end)?.id ?? ''
    const groups = audience(s, e)
    if (
      shift &&
      groups.length &&
      groups.every((k) => s.groups[s.groups.findIndex((g) => g.id === k) + shift])
    ) {
      e.groups = e.groups.map(shiftGroup)
      e.available = e.available.map(shiftGroup)
      e.subgroups = []
    }
  }
}
export function timeRows(d: Day, events: ScheduleEvent[], timeline: boolean) {
  const valid = events.filter((e) => e.start < e.end && e.day === d.id)
  const extra = valid.filter((e) => !d.slots.some((t) => t.start === e.start && t.end === e.end))
  const rows = [...d.slots]
  if (!timeline) {
    for (const e of extra) {
      const inside = rows.filter((t) => e.start <= t.start && e.end >= t.end)
      if (inside.length > 1 && inside[0].start === e.start && inside.at(-1)!.end === e.end) continue
      if (!rows.some((t) => t.start === e.start && t.end === e.end))
        rows.push({ ...slot(e.start, e.end), id: 'time:' + e.id })
    }
    return rows.sort((a, b) => a.start - b.start || a.end - b.end)
  }
  const boundaries = [...new Set([...rows, ...valid].flatMap((t) => [t.start, t.end]))].sort((a, b) => a - b)
  return boundaries.slice(0, -1).map((start, i) => {
    const end = boundaries[i + 1]
    const t = rows.find((t) => t.start === start && t.end === end)
    return t ?? { id: 'tick:' + d.id + ':' + start, start, end, style: {}, height: 0 }
  })
}
