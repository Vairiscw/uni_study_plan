import { findSubject as find, type ScheduleProject as Project } from './model.ts'
import {
  type Schedule,
  type ScheduleView,
  type Table,
  type GridCell,
  type ScheduleEvent,
  type Day,
  type StudentGroup,
  type TimeSlot,
  theme,
  subjectName,
  interval,
} from './model.ts'
import {
  shown,
  audience,
  spans,
  visibleGroups,
  timeRows,
  eventText,
  isStandard,
  check,
  rangeTimes,
} from './logic.ts'
import { measure, wrap } from '../fonts.ts'
import { rounded, type Scene, type Box } from '../scene.ts'

interface Placement {
  start: number
  end: number
  left: number
  right: number
  items: ScheduleEvent[]
  lane: number
  lanes: number
}
export function place(
  s: Schedule,
  events: ScheduleEvent[],
  groups: StudentGroup[],
  rows: TimeSlot[],
  timeline: boolean,
  compact: boolean,
) {
  const boxes: Placement[] = []
  for (const e of events) {
    if (e.end <= e.start) continue
    const covering = rows.filter((t) => e.start <= t.start && e.end >= t.end)
    const vertical =
      !timeline &&
      covering.length > 1 &&
      covering[0].start === e.start &&
      covering.at(-1)!.end === e.end &&
      covering.every((t, i) => !i || t.start >= covering[i - 1].end)
    const indexes = rows
      .map((t, i) => ({ t, i }))
      .filter(({ t }) =>
        timeline
          ? e.start < t.end && e.end > t.start
          : vertical
            ? covering.includes(t)
            : t.start === e.start && t.end === e.end,
      )
    if (!indexes.length) continue
    const start = indexes[0].i,
      end = indexes.at(-1)!.i + 1
    const keys = audience(s, e)
    for (const span of spans(groups, keys.length ? keys : groups.map((g) => g.id), e.separate)) {
      if (e.separate && vertical) {
        for (const { i } of indexes)
          boxes.push({
            start: i,
            end: i + 1,
            left: span.index,
            right: span.index + span.length,
            items: [e],
            lane: 0,
            lanes: 1,
          })
        continue
      }
      const left = span.index,
        right = left + span.length
      const shared =
        compact &&
        boxes.find((b) => b.start === start && b.end === end && b.left === left && b.right === right)
      if (shared) {
        shared.items.push(e)
        continue
      }
      boxes.push({ start, end, left, right, items: [e], lane: 0, lanes: 1 })
    }
  }
  // A connected component has one lane count. Only intersecting rectangles compete for a lane.
  const overlap = (a: Placement, b: Placement) =>
    a.start < b.end && a.end > b.start && a.left < b.right && a.right > b.left
  const pending = boxes.slice().sort((a, b) => a.start - b.start || a.left - b.left)
  while (pending.length) {
    const cluster = [pending.shift()!]
    for (const item of cluster) {
      for (let i = pending.length - 1; i >= 0; i--)
        if (overlap(item, pending[i])) cluster.push(...pending.splice(i, 1))
    }
    cluster.sort((a, b) => a.start - b.start || a.left - b.left)
    for (const [i, item] of cluster.entries()) {
      const occupied = cluster
        .slice(0, i)
        .filter((other) => overlap(other, item))
        .map((b) => b.lane)
      while (occupied.includes(item.lane)) item.lane++
    }
    const max = Math.max(...cluster.map((a) => a.lane)) + 1
    for (const b of cluster) b.lanes = max
  }
  return boxes
}
export function lessonStyle(p: Project, s: Schedule, e: ScheduleEvent) {
  const t = theme(s),
    subject = find(p, e.subject),
    cat = p.categories.find((c) => c.id === subject?.category)
  const type = s.types.find((a) => a.id === e.type)
  const room = p.scheduling.rooms.find((a) => a.id === e.room)
  const fields = [
    subjectName(p, e),
    type?.name ?? '',
    cat?.name ?? '',
    room?.campus ?? '',
    room?.name ?? '',
    e.format,
    e.comment,
  ]
  const match =
    t.rule === 'type'
      ? fields[1]
      : t.rule === 'subject'
        ? fields[0]
        : t.rule === 'category'
          ? fields[2]
          : t.rule === 'location'
            ? fields.slice(3, 6).join(' ')
            : fields.join(' ')
  const custom = t.rules.find((rule) => rule.match && match.toLowerCase().includes(rule.match.toLowerCase()))
  let auto = type?.color ?? t.card
  const index = s.types.indexOf(type!)
  if (index === 0 && type?.color === '#FFCCFF') auto = t.lecture
  if ((index === 1 || index === 2) && type?.color === '#CCFFFF') auto = t.practice
  if (/иностранный язык|физическ\w* культур|физическая культура/i.test(fields[0])) auto = t.language
  if (t.rule === 'category') auto = cat?.color ?? t.card
  if (t.rule === 'subject') auto = subject?.style.marker ?? cat?.color ?? t.card
  if (t.rule === 'location') auto = e.format === 'Онлайн' ? t.online : room?.campus ? t.info : t.card
  if (t.rule === 'custom') auto = t.card
  if (custom) auto = custom.color
  const academic = s.preset === 'Academic'
  const marker =
    e.style.marker ??
    custom?.color ??
    (e.block ? t.elective : e.format === 'Онлайн' ? t.online : (subject?.style.marker ?? cat?.color ?? auto))
  return {
    background: academic ? t.card : auto,
    marker,
    border: academic && (e.block || e.format === 'Онлайн' || e.groups.length > 1) ? marker : t.line,
    color: t.text,
    weight: academic ? 600 : t.weight,
    ...e.style,
  }
}
export interface ScheduleGrid extends Table {
  columns: StudentGroup[]
  lanes: number
  rows: { day: Day; slot: TimeSlot; r: number }[]
  warnings: Map<string, string[]>
  events: ScheduleEvent[]
  timeline: boolean
}
export function buildGrid(p: Project, s: Schedule, v: ScheduleView, dayId?: string): ScheduleGrid {
  const t = theme(s),
    timeline = v.mode === 'timeline'
  const groups = visibleGroups(s, v)
  const events = shown(s, v).filter((a) => !dayId || a.day === dayId)
  const warnings = check(p, s, v)
  if (v.mode === 'source' && s.source)
    return { ...s.source, columns: [], lanes: 1, rows: [], warnings, events, timeline: false }
  const days = s.days
    .filter((d) => !dayId || d.id === dayId)
    .map((d) => {
      const rows = timeRows(d, events, timeline)
      const placements = place(
        s,
        events.filter((e) => e.day === d.id),
        groups,
        rows,
        timeline,
        v.parallel === 'compact' && !timeline,
      )
      return { d, rows, placements }
    })
  const lanes = Math.max(1, ...days.flatMap((a) => a.placements.map((b) => b.lanes)))
  const widths = [104, 114, ...groups.flatMap((g) => Array(lanes).fill((g.width || t.column) / lanes))]
  const heights = [42, 40]
  const cells: GridCell[] = [],
    rows: ScheduleGrid['rows'] = []
  const header = { background: t.header, color: t.heading, weight: 700, align: 'center', ...s.headerStyle }
  const add = (
    r: number,
    c: number,
    text: string,
    kind: string,
    style: GridCell['style'] = {},
    cols = 1,
    rows = 1,
    attrs: Partial<GridCell> = {},
  ) => {
    const cell = { r, c, text, style, cols, rows, kind, ...attrs }
    cells.push(cell)
    return cell
  }
  const course = s.term.course,
    sem = s.term.semester
  add(
    0,
    0,
    [s.title, course && !s.title.includes(course) ? course : '', sem, s.term.year]
      .filter(Boolean)
      .join(' · '),
    'title',
    {
      background: t.page,
      color: t.preset === 'Academic' ? t.accent : t.text,
      size: t.title,
      weight: 700,
      align: 'center',
      ...s.headerStyle,
    },
    widths.length,
  )
  add(1, 0, s.dayLabel, 'header', header)
  add(1, 1, s.timeLabel, 'header', header)
  groups.forEach((g, i) =>
    add(1, 2 + i * lanes, g.name, 'group', { ...header, ...g.style }, lanes, 1, { id: g.id }),
  )
  for (const { d, rows: slots, placements } of days) {
    const start = heights.length
    if (!slots.length) continue
    add(start, 0, d.name, 'day', { background: t.card, weight: 700, align: 'center' }, 1, slots.length, {
      id: d.id,
      day: d.id,
    })
    const occupied = new Set<string>()
    const occupy = (cell: GridCell) => {
      for (let r = cell.r; r < cell.r + cell.rows; r++)
        for (let c = cell.c; c < cell.c + cell.cols; c++) occupied.add(r + ':' + c)
    }
    for (const [i, slot] of slots.entries()) {
      const r = start + i
      const custom = !isStandard(slot) && !timeline
      heights.push(timeline ? ((slot.end - slot.start) * t.row) / 85 : slot.height || t.row)
      rows.push({ day: d, slot, r })
      add(
        r,
        1,
        interval(slot),
        'time',
        {
          background: t.card,
          align: 'center',
          color: custom ? t.alert : t.text,
          weight: custom ? 700 : 500,
          ...slot.style,
        },
        1,
        1,
        { id: slot.id, day: d.id, slot: slot.id },
      )
    }
    const boxes = placements.map((b) => ({
      ...b,
      c: 2 + b.left * lanes + Math.floor(((b.right - b.left) * lanes * b.lane) / b.lanes),
      rightCol: 2 + b.left * lanes + Math.floor(((b.right - b.left) * lanes * (b.lane + 1)) / b.lanes),
    }))
    for (const m of s.merges.filter((m) => m.day === d.id)) {
      const bounds = rangeTimes(s, m)
      const range = slots
        .map((t, i) => (m.slots.includes(t.id) || (t.start >= bounds.start && t.end <= bounds.end) ? i : -1))
        .filter((i) => i >= 0)
      if (!range.length) continue
      for (const span of spans(groups, m.groups)) {
        const r = start + range[0],
          c = 2 + span.index * lanes,
          cols = span.length * lanes,
          rows = range.at(-1)! - range[0] + 1
        const covers = boxes.filter(
          (b) => b.start >= range[0] && b.end <= range.at(-1)! + 1 && b.c >= c && b.rightCol <= c + cols,
        )
        const crosses = boxes.some(
          (b) =>
            b.start <= range.at(-1)! &&
            b.end > range[0] &&
            b.c < c + cols &&
            b.rightCol > c &&
            !covers.includes(b),
        )
        if (crosses || (covers.length && m.kind !== 'visual')) continue
        if (
          Array.from({ length: rows }, (_, i) => i + r).some((row) =>
            Array.from({ length: cols }, (_, i) => i + c).some((col) => occupied.has(row + ':' + col)),
          )
        )
          continue
        const items = [...new Set(covers.flatMap((b) => b.items))]
        const text = [m.text, ...items.map((e) => eventText(p, s, e))].filter(Boolean).join('\n\n')
        const cell = add(
          r,
          c,
          text,
          m.kind,
          { background: m.kind === 'cell' ? t.empty : t.info, weight: 600, ...m.style },
          cols,
          rows,
          { id: m.id, day: d.id, slot: slots[range[0]].id, groups: m.groups, events: items.map((a) => a.id) },
        )
        occupy(cell)
        for (const b of covers) boxes.splice(boxes.indexOf(b), 1)
      }
    }
    for (const b of boxes) {
      const e = b.items[0]
      const attrs = {
        id: e.id,
        events: b.items.map((a) => a.id),
        day: d.id,
        slot: slots[b.start].id,
        groups: groups.slice(b.left, b.right).map((g) => g.id),
      }
      const style = lessonStyle(p, s, e)
      if (b.items.some((e) => !isStandard(e)) && s.preset === 'Classic' && !e.style.color)
        style.color = t.alert
      const cell = add(
        start + b.start,
        b.c,
        b.items.map((e) => eventText(p, s, e)).join('\n\n'),
        'lesson',
        style,
        b.rightCol - b.c,
        b.end - b.start,
        attrs,
      )
      occupy(cell)
    }
    slots.forEach((slot, i) => {
      for (const [j, g] of groups.entries()) {
        const r = start + i,
          first = 2 + j * lanes
        for (let c = first; c < first + lanes; ) {
          if (occupied.has(r + ':' + c)) {
            c++
            continue
          }
          let end = c + 1
          while (end < first + lanes && !occupied.has(r + ':' + end)) end++
          add(r, c, '', 'empty', { background: t.empty }, end - c, 1, {
            day: d.id,
            slot: slot.id,
            groups: [g.id],
          })
          c = end
        }
      }
    })
  }
  if (s.note) {
    add(heights.length, 0, s.note, 'note', { background: t.info, align: 'center' }, widths.length)
    heights.push(32)
  }
  if (s.showLegend) {
    const names = s.types.filter((a) => events.some((e) => e.type === a.id)).map((a) => a.name)
    const text = [
      s.legend,
      ...names,
      ...s.blocks.map((a) => a.name + ' · ' + a.count + ' из ' + a.options.length),
    ].join('   /   ')
    add(
      heights.length,
      0,
      text,
      'legend',
      { background: t.page, color: t.text, size: t.legend, align: 'center', ...s.legendStyle },
      widths.length,
    )
    heights.push(33)
  }
  return { name: s.name, cells, widths, heights, columns: groups, lanes, rows, warnings, events, timeline }
}
export interface DrawCell extends Box {
  cell: GridCell
  parts: { id: string; box: Box }[]
}
export interface ScheduleScene extends Scene {
  grid: ScheduleGrid
  draw: DrawCell[]
  left: number
  top: number
  head: number
  scale: number
}
const sums = (values: number[]) => values.reduce((out, x) => [...out, out.at(-1)! + x], [0])
export function scheduleScene(
  p: Project,
  s: Schedule,
  v: ScheduleView,
  dayId?: string,
  print = false,
): ScheduleScene {
  const grid = buildGrid(p, s, v, dayId)
  const t = theme(s),
    source = v.mode === 'source',
    academic = s.preset === 'Academic' && !source
  const heights = [...grid.heights],
    xs = sums(grid.widths)
  const margin = academic ? 18 : 10
  const parts = grid.cells.map((c) => {
    const style = c.style
    const width = xs[c.c + c.cols] - xs[c.c]
    const pad = Math.min(
      width * 0.15,
      source ? 2 : grid.timeline && c.kind === 'time' ? 1 : (style.padding ?? t.pad),
    )
    const size = style.size ?? (grid.timeline && c.kind === 'time' ? 10 : t.size)
    const family = style.family ?? t.family
    const leading = style.leading ?? t.leading
    const elements = c.events?.length ? c.events.map((key) => s.events.find((a) => a.id === key)!) : []
    const strings = elements.length
      ? [
          ...(c.kind === 'visual' ? [s.merges.find((m) => m.id === c.id)?.text || ''].filter(Boolean) : []),
          ...elements.map((e) => eventText(p, s, e)),
        ]
      : [c.text]
    const pieces = strings.map((value, i) => {
      const rows = value.split('\n').flatMap((line, n) => {
        const big = !academic || !elements.length || n === (elements[i]?.block ? 1 : 0)
        const weight = big ? (style.weight ?? t.weight) : 400
        const fontSize = Math.min(big ? size : size * 0.87, Math.max(4, width - 2 * pad - 12))
        return wrap(
          line,
          Math.max(10, width - 2 * pad - (academic && elements.length ? 12 : 0)),
          family + weight,
          fontSize,
        ).map((text) => ({ text, weight, size: fontSize, h: fontSize * leading }))
      })
      return { rows, height: rows.reduce((sum, r) => sum + r.h, 0) + 2 * pad }
    })
    const total = pieces.reduce((sum, part) => sum + part.height, 0)
    return { c, pieces, total, pad, family }
  })
  let ratio = 1
  for (const { c, total } of parts) {
    if (!c.text) continue
    const h = heights.slice(c.r, c.r + c.rows).reduce((a, b) => a + b, 0)
    if (total <= h) continue
    if (grid.timeline && c.r >= 2 && grid.rows.some((row) => row.r === c.r))
      ratio = Math.max(ratio, total / h)
    else for (let i = c.r; i < c.r + c.rows; i++) heights[i] += (total - h) / c.rows
  }
  if (grid.timeline) for (const row of grid.rows) heights[row.r] *= ratio
  grid.heights = heights
  const ys = sums(heights)
  const rawWidth = xs.at(-1)! + margin * 2,
    rawHeight = ys.at(-1)! + margin * 2
  const portrait = s.orientation === 'portrait'
  const width = print ? (portrait ? Math.min(s.width, s.height) : Math.max(s.width, s.height)) : rawWidth
  const requestedHeight = portrait ? Math.max(s.width, s.height) : Math.min(s.width, s.height)
  const scale = print
    ? Math.min(width / rawWidth, s.fitPage ? requestedHeight / rawHeight : 14400 / rawHeight)
    : 1
  const height = print
    ? s.fitPage
      ? requestedHeight
      : Math.max(requestedHeight, rawHeight * scale)
    : rawHeight
  const scene: ScheduleScene = {
    width,
    height,
    page: { id: s.id, name: s.name },
    shapes: [],
    hits: [],
    grid,
    draw: [],
    left: margin,
    top: margin,
    head: ys[2] ?? 0,
    scale,
  }
  function rect(x: number, y: number, w: number, h: number, color: string, r = 0) {
    if (w > 0 && h > 0)
      scene.shapes.push({
        type: 'path',
        d: rounded(x * scale, y * scale, w * scale, h * scale, r * scale),
        x: 0,
        y: 0,
        scale: 1,
        fill: color,
      })
  }
  rect(0, 0, width / scale, height / scale, source ? '#FFFFFF' : t.page)
  if (academic)
    rect(margin - 2, margin - 2, rawWidth - 2 * margin + 4, rawHeight - 2 * margin + 4, t.line, 14)
  for (const { c, pieces, total, pad, family } of parts) {
    const x = margin + xs[c.c],
      y = margin + ys[c.r],
      w = xs[c.c + c.cols] - xs[c.c],
      h = ys[c.r + c.rows] - ys[c.r]
    const style = c.style
    const stroke = style.stroke ?? t.stroke
    const r = source ? 0 : (style.radius ?? (academic && c.kind === 'lesson' ? t.radius : 0))
    const inset = academic && c.kind === 'lesson' ? 2 : 0
    const border = style.border ?? t.line
    if (stroke) rect(x + inset, y + inset, w - 2 * inset, h - 2 * inset, border, r)
    const gap = inset + stroke * 0.5
    rect(x + gap, y + gap, w - gap * 2, h - gap * 2, style.background ?? (source ? '#FFFFFF' : t.empty), r)
    if (academic && c.events?.length)
      rect(
        x + pad,
        y + (h - total) / 2 + pad,
        t.marker,
        Math.min(22, h - pad * 2),
        style.marker ?? t.accent,
        3,
      )
    const partBoxes: DrawCell['parts'] = []
    let top = y + (h - total) / 2
    for (const [i, part] of pieces.entries()) {
      const key = c.events?.[i - (pieces.length - (c.events?.length ?? 0))]
      if (key) partBoxes.push({ id: key, box: { x, y: top, w, h: part.height } })
      top += pad
      for (const line of part.rows) {
        const advance = measure(line.text, family + line.weight, line.size)
        const align = style.align ?? t.align
        const left =
          align === 'center'
            ? x + (w - advance) / 2
            : align === 'right'
              ? x + w - pad - advance
              : x + pad + (academic && c.events?.length ? 12 : 0)
        scene.shapes.push({
          type: 'text',
          text: line.text,
          x: left * scale,
          y: (top + line.size * 0.9) * scale,
          size: line.size * scale,
          fill: style.color ?? t.text,
          family,
          weight: line.weight,
        })
        top += line.h
      }
      top += pad
    }
    scene.draw.push({ cell: c, x, y, w, h, parts: partBoxes })
    if (c.id) scene.hits.push({ id: c.id, x, y, w, h })
  }
  return scene
}
export function pages(p: Project, s: Schedule, v: ScheduleView) {
  return s.split && v.mode !== 'source' && s.days.length
    ? s.days.map((d) => scheduleScene(p, s, v, d.id, true))
    : [scheduleScene(p, s, v, undefined, true)]
}
