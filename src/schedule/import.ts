import { id } from '../project.ts'
import type { ScheduleProject as Project } from './model.ts'
import {
  type Table,
  type Schedule,
  type ScheduleEvent,
  type Day,
  day,
  slot,
  student,
  minutes,
  weekdays,
  createSchedule,
  createSubject,
  resources,
  event,
  listSubjects,
  activate,
} from './model.ts'

export interface Draft {
  source: string
  address: string
  day: string
  start: number
  end: number
  groups: string[]
  subject: string
  name: string
  teachers: string
  room: string
  building: string
  campus: string
  format: string
  type: string
  block: string
  count: number
  info: boolean
  skip: boolean
  style: ScheduleEvent['style']
}
export interface ImportPlan {
  schedule: Schedule
  drafts: Draft[]
  table: Table
}
const simple = (s: string) =>
  s
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[^a-zа-я0-9+]/g, '')
const clock = /(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})/
const ak = /а\.?\s*к\.?\s*№\s*(\d+)\s*(?:(\d+)\s*из\s*(\d+))?\s*:?/i
const weekday = (name: string) => weekdays.findIndex((d) => name.toLowerCase().includes(d.toLowerCase()))
function matchSubject(p: Project, name: string) {
  const value = simple(name)
  const items = listSubjects(p)
  const same = items.find((a) => simple(a.name) === value)
  if (same) return same
  // A near match is only a suggestion. The original remains in the import preview.
  const candidates = items
    .map((a) => {
      const expected = simple(a.name)
      if (expected.length < 8 || Math.abs(expected.length - value.length) > expected.length * 0.22)
        return { a, score: 1 }
      let prev = Array.from({ length: expected.length + 1 }, (_, i) => i)
      for (const [i, ch] of Array.from(value).entries()) {
        const next = [i + 1]
        for (const [j, letter] of Array.from(expected).entries())
          next.push(Math.min(next[j] + 1, prev[j + 1] + 1, prev[j] + Number(ch !== letter)))
        prev = next
      }
      return { a, score: prev.at(-1)! / expected.length }
    })
    .sort((a, b) => a.score - b.score)
  return candidates[0]?.score <= 0.22 ? candidates[0].a : undefined
}
function draft(
  p: Project,
  s: Schedule,
  source: string,
  part: string,
  address: string,
  day: string,
  start: number,
  end: number,
  groups: string[],
  style: ScheduleEvent['style'],
): Draft {
  const block = part.match(ak)
  const custom = part.match(clock)
  if (custom) {
    start = minutes(custom[1] + ':' + custom[2])
    end = minutes(custom[3] + ':' + custom[4])
  }
  const text = part.replace(clock, '').replace(ak, '').replace(/\s+/g, ' ').trim()
  const name = text.split(/,|\(лекция\)|\(семинар\)/i)[0].trim()
  const subject = matchSubject(p, name)
  const details = text
    .slice(name.length)
    .replace(/^[,\s]+|\(лекция\)|\(семинар\)/gi, '')
    .trim()
  const campus = details.match(/\(([^)]+)\)/)?.[1] ?? ''
  const room =
    details
      .replace(/\d+\s+группа/gi, '')
      .match(/(?:^|[-,\s])((?:\d+\.\d+|\d+[а-я]?|Акт\.зал)\s*(?:ГК|КПМ|Квант|УПМ|Цифра|Арктика)?)/i)?.[1] ??
    ''
  const building = details.match(/ГК|КПМ|Квант|УПМ|Цифра|Арктика/i)?.[0] ?? ''
  const teachers = details
    .replace(/\([^)]+\)|онлайн|[-,\s]+\d+\s+группа/gi, '')
    .replace(room, '')
    .replace(building, '')
    .replace(/[\s,\-/]+$/, '')
    .replace(/^[,\s]+/, '')
  const type =
    /лекция/i.test(text) || ['#FFCC99', '#FFCCFF'].includes(style.background?.toUpperCase() ?? '')
      ? s.types[0].id
      : s.types[1].id
  return {
    source,
    address,
    day,
    start,
    end,
    groups,
    subject: subject?.id ?? '',
    name,
    teachers,
    room: room.replace(building, '').trim(),
    building,
    campus,
    format: /онлайн/i.test(text) ? 'Онлайн' : 'Очно',
    type,
    block: block ? 'АК №' + block[1] : '',
    count: Number(block?.[2] ?? 1),
    info: /^Занятия в /i.test(text),
    skip: false,
    style,
  }
}
export function prepareImport(p: Project, table: Table): ImportPlan {
  const schedule = createSchedule(p, true)
  const cells = table.cells.filter((c) => c.text.trim()).sort((a, b) => a.r - b.r || a.c - b.c)
  const title = cells.find((c) => /курс/i.test(c.text))?.text ?? table.name
  schedule.name = title
  schedule.title = title
  const course = title.match(/(\d+)\s*курс/i)
  if (course) schedule.term.course = course[0]
  const header =
    cells.find((c) => /^(часы|время)$/i.test(c.text.trim()))?.r ??
    cells.find((c) => /Б\d{2}[-–]/i.test(c.text))?.r ??
    2
  const clockCol = cells.find((c) => c.r === header && /часы|время/i.test(c.text))?.c ?? 1
  const groupCols = new Map<number, string>()
  for (const c of cells.filter((a) => a.r === header && a.c > clockCol)) {
    const g = student(c.text.trim())
    g.width = Math.max(150, table.widths[c.c] * 1.8)
    schedule.groups.push(g)
    groupCols.set(c.c, g.id)
  }
  const rows = new Map<number, { d: Day; start: number; end: number }>()
  let d: Day | undefined
  for (const c of cells.filter((a) => a.r > header)) {
    const index = weekday(c.text)
    if (index >= 0 && c.c < clockCol + 1) {
      d = day(index, true)
      d.name = c.text
      schedule.days.push(d)
    }
    if (c.c !== clockCol) continue
    const match = c.text.match(clock)
    if (!match) continue
    if (!d) {
      d = day(0, true)
      schedule.days.push(d)
    }
    const start = minutes(match[1] + ':' + match[2]),
      end = minutes(match[3] + ':' + match[4])
    d.slots.push(slot(start, end))
    for (let i = c.r; i < c.r + c.rows; i++) rows.set(i, { d, start, end })
  }
  const drafts: Draft[] = []
  for (const c of cells.filter((a) => a.r > header && a.c > clockCol)) {
    const groupIds = [...groupCols]
      .filter(([column]) => column >= c.c && column < c.c + c.cols)
      .map(([, key]) => key)
    const row = rows.get(c.r)
    if (!row && !clock.test(c.text) && !/Занятия в /i.test(c.text)) {
      schedule.note += c.text + '\n'
      continue
    }
    const nearest = row ?? [...rows].filter(([r]) => r >= c.r)[0]?.[1]
    const parts = c.text.split(/(?=а\.?\s*к\.?\s*№)/i).filter((x) => x.trim())
    for (const part of parts)
      drafts.push(
        draft(
          p,
          schedule,
          c.text,
          part,
          String.fromCharCode(65 + c.c) + (c.r + 1),
          nearest?.d.id ?? '',
          nearest?.start ?? 0,
          nearest?.end ?? 0,
          groupIds,
          c.style,
        ),
      )
  }
  for (const cell of cells.filter(
    (c) => c.r > header && c.c <= clockCol && !clock.test(c.text) && weekday(c.text) < 0,
  ))
    schedule.note += cell.text + '\n'
  schedule.note = schedule.note.trim()
  schedule.source = structuredClone(table)
  return { schedule, drafts, table }
}
export function commitImport(p: Project, plan: ImportPlan, visual: boolean) {
  const s = structuredClone(plan.schedule)
  if (!visual)
    for (const draft of plan.drafts) {
      if (draft.skip) continue
      const d = s.days.find((day) => day.id === draft.day)
      if (!d) continue
      const t =
        d.slots.find((t) => t.start === draft.start && t.end === draft.end) ?? slot(draft.start, draft.end)
      if (!d.slots.includes(t)) d.slots.push(t)
      if (draft.info) {
        s.merges.push({
          id: id(),
          day: d.id,
          slots: [t.id],
          groups: draft.groups,
          text: draft.source,
          kind: 'info',
          style: draft.style,
        })
        continue
      }
      const key =
        draft.subject ||
        p.library.find((a) => simple(a.name) === simple(draft.name))?.id ||
        createSubject(p, draft.name).id
      const e = event(s, d, t, draft.groups, key)
      Object.assign(e, {
        source: draft.source,
        address: draft.address,
        type: draft.type,
        format: draft.format,
      })
      resources(p, e, draft.teachers, draft.room, draft.building, draft.campus)
      if (draft.block) {
        let b = s.blocks.find((a) => a.name === draft.block)
        if (!b) {
          b = {
            id: id(),
            name: draft.block,
            count: draft.count,
            options: [],
            availability: {},
          }
          s.blocks.push(b)
        }
        if (!b.options.includes(key)) b.options.push(key)
        e.block = b.id
        e.groups = []
        e.available = draft.groups
      }
      s.events.push(e)
    }
  p.scheduling.sheets.push(s)
  activate(p, s.id)
  if (!visual) p.scheduling.view.mode = 'table'
  return s
}
