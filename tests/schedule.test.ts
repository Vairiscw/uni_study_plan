import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import '../src/schedule/store.ts'
import { create } from '../src/model.ts'
import { id } from '../src/project.ts'
import { splitLegacy } from '../src/migration.ts'
import {
  createSchedule,
  addGroup,
  removeGroups,
  addEvent,
  cloneSchedule,
  activate,
  subjectName,
  resources,
  createScheduleProject,
  createSubject,
  findSubject as find,
  parseSchedule,
  slot,
  setSlot,
  theme,
} from '../src/schedule/model.ts'
import {
  shown,
  check,
  moveEvents,
  merge,
  splitLesson,
  mergeSource,
  splitSource,
} from '../src/schedule/logic.ts'
import { scheduleScene, buildGrid, pages } from '../src/schedule/grid.ts'
import { makeXlsx } from '../src/schedule/xlsx.ts'
import { makePDF } from '../src/export.ts'
import { loadFonts } from '../src/fonts.ts'
import { apply, step } from '../src/store.ts'
import { prepareImport, commitImport } from '../src/schedule/import.ts'
import zip from '../src/vendor/fflate.mjs'
import pdf from '../src/vendor/pdf.mjs'
before(() => loadFonts(async (path) => readFile('public/' + path)))

function setup() {
  const p = createScheduleProject(),
    s = createSchedule(p)
  p.scheduling.sheets.push(s)
  activate(p, s.id)
  s.groups[0].name = 'Б13-401'
  for (let i = 2; i <= 4; i++) addGroup(s, 'Б13-40' + i)
  const v = p.scheduling.view,
    d = s.days[0],
    groups = s.groups.map((a) => a.id)
  const choice = {
    items: [
      'Методы оптимизации',
      'Основы дизайна и UX/UI проектирование',
      'Технологии баз данных. Часть 1',
    ].map((name) => createSubject(p, name)),
  }
  s.blocks.push({
    id: id(),
    name: 'АК №5',
    count: 1,
    options: choice.items.map((a) => a.id),
    availability: {},
  })
  return { p, s, v, d, groups, choice }
}
test('Общая лекция, раздельные диапазоны, удаление группы и дублирование', () => {
  const { p, s, v, d, groups } = setup()
  const a = addEvent(p, s, d, d.slots[0], groups)
  a.name = 'Общая лекция'
  const b = addEvent(p, s, d, d.slots[1], [groups[0], groups[2]])
  b.name = 'Практикум'
  const grid = buildGrid(p, s, v)
  assert.deepEqual(
    grid.cells.filter((c) => c.id === a.id).map((c) => c.cols),
    [4],
  )
  assert.deepEqual(
    grid.cells.filter((c) => c.id === b.id).map((c) => c.c),
    [2, 4],
  )
  removeGroups(s, [groups[1]])
  assert.equal(a.groups.length, 3)
  assert.equal(b.groups.length, 2)
  const g = addGroup(s, 'Новая группа', true)
  assert.ok(a.groups.includes(g.id))
  assert.ok(!b.groups.includes(g.id))
  const copy = cloneSchedule(s)
  assert.notEqual(copy.events[0].id, a.id)
  assert.equal(copy.events[0].groups[0], copy.groups[0].id)
  assert.equal(copy.events[0].day, copy.days[0].id)
})
test('Параллельные альтернативы и независимая траектория', () => {
  const { p, s, v, d, groups, choice } = setup()
  const [a, b] = choice.items!
  const x = addEvent(p, s, d, d.slots[2], groups, a.id)
  const y = addEvent(p, s, d, d.slots[2], groups, b.id)
  const z = addEvent(p, s, s.days[2], slot(1080, 1165), groups, a.id)
  assert.equal(x.block, z.block)
  assert.equal(y.block, z.block)
  assert.equal(check(p, s, v).size, 0)
  const grid = buildGrid(p, s, v)
  assert.equal(grid.cells.find((c) => c.id === x.id)!.cols, 4)
  assert.equal(grid.cells.find((c) => c.id === y.id)!.cols, 4)
  v.parallel = 'compact'
  assert.deepEqual(buildGrid(p, s, v).cells.find((c) => c.id === x.id)!.events, [x.id, y.id])
  y.start = 760
  y.end = 845
  v.mode = 'timeline'
  const scene = scheduleScene(p, s, v)
  const first = scene.draw.find((c) => c.cell.id === x.id)!,
    other = scene.draw.find((c) => c.cell.id === y.id)!
  assert.ok(first.y < other.y && first.y + first.h > other.y)
  assert.ok(first.x + first.w <= other.x)
  assert.ok(Math.abs(first.h - other.h) < 0.001)
  v.track = true
  v.choices = [a.id]
  assert.deepEqual(shown(s, v), [x, z])
  const lesson = addEvent(p, s, d, d.slots[2], groups)
  lesson.name = 'Обязательное занятие'
  assert.equal(check(p, s, v).size, 2)
  v.track = false
  assert.equal(check(p, s, v).size, 0)
  moveEvents(s, [x.id], groups[0], s.days[1].id, s.days[1].slots[0], groups[0])
  assert.equal(x.day, s.days[1].id)
  assert.equal(x.block, z.block)
  assert.equal(x.start, 540)
})
test('Чётность, даты, преподаватели и аудитории', () => {
  const { p, s, v, d, groups } = setup()
  s.term.start = '2026-09-07'
  const a = addEvent(p, s, d, d.slots[0], groups),
    b = addEvent(p, s, d, d.slots[0], groups)
  a.name = 'Первое'
  b.name = 'Второе'
  resources(p, a, 'Иванова А.', '105', 'ГК', 'Москва')
  resources(p, b, 'Иванова А.', '105', 'ГК', 'Москва')
  a.period = 'odd'
  b.period = 'even'
  assert.equal(check(p, s, v).size, 0)
  v.week = 'odd'
  assert.deepEqual(shown(s, v), [a])
  v.week = 'date'
  v.date = '2026-09-15'
  assert.deepEqual(shown(s, v), [b])
  b.period = 'dates'
  b.dates = ['2026-09-07']
  v.date = '2026-09-08'
  assert.ok(check(p, s, v).get(a.id)![0].includes('Преподаватель, Аудитория'))
  b.period = 'range'
  b.from = '2026-09-14'
  b.until = '2026-09-20'
  assert.equal(shown(s, v).length, 1)
  b.period = 'once'
  b.dates = ['2026-09-07']
  assert.equal(shown(s, v).length, 2)
})
test('Объединение диапазона, разделение и перенос сетки', () => {
  const { p, s, v, d, groups } = setup()
  const a = addEvent(p, s, d, d.slots[0], [groups[0]])
  const range = { day: d.id, groups, slots: d.slots.slice(0, 2).map((t) => t.id) }
  merge(s, range, 'common')
  assert.equal(a.end, d.slots[1].end)
  assert.equal(buildGrid(p, s, v).cells.find((c) => c.id === a.id)!.rows, 2)
  splitLesson(s, a, false)
  assert.equal(s.events.length, 1)
  assert.equal(buildGrid(p, s, v).cells.filter((c) => c.id === a.id).length, 8)
  splitLesson(s, a, true)
  assert.equal(s.events.length, 8)
  merge(s, range, 'visual')
  assert.equal(s.events.length, 8)
  assert.equal(buildGrid(p, s, v).cells.find((c) => c.kind === 'visual')!.events!.length, 8)
  const x = addEvent(p, s, d, d.slots[3], groups)
  setSlot(s, d.slots[3], 810, 891, false)
  assert.equal(x.start, 835)
  assert.equal(x.slot, '')
  setSlot(s, d.slots[3], 805, 895, true)
  assert.equal(x.start, 835)
})
test('Переименование дисциплины и независимая история', () => {
  const { p, s, d, groups, choice } = setup()
  const a = addEvent(p, s, d, d.slots[0], groups, choice.items![0].id)

  const session = apply(
    { past: [], future: [], project: p },
    'Переименовать',
    (p) => (find(p, a.subject)!.name = 'Новое название'),
  )
  const copy = parseSchedule(JSON.stringify(session.project))
  assert.equal(subjectName(copy, copy.scheduling.sheets[0].events[0]), 'Новое название')
  assert.equal(step(session, true).project, p)
  a.name = 'Своя подпись'
  assert.equal(subjectName(p, a), 'Своя подпись')
  assert.equal(p.library[0].name, 'Методы оптимизации')
  assert.equal('courses' in copy, false)
  assert.equal('scheduling' in create(true), false)
})
test('Импорт нескольких записей одной ячейки, исходный текст и время', () => {
  const { p } = setup()
  const rows = [
    '3 курс ВШПИ',
    '',
    'Часы',
    'Понедельник',
    '12:10 - 13:35',
    'А.К.№ 5 1 из 3: Методы оптимизации, доц. Павлова Н.Г.-529 ГК\nА.К №5 1 из 3: Основы дизайна и UX/UI проектирования, Болатаев В.В./ Арктика 425',
  ]
  const table = {
    name: 'Лист1',
    widths: [80, 100, 140],
    heights: rows.map(() => 20),
    cells: rows.map((text, r) => ({
      text,
      r: r === 5 ? 4 : r,
      c: r === 5 ? 2 : 1,
      rows: 1,
      cols: 1,
      style: {},
    })),
  }
  table.cells.push({ text: 'Б13-401', r: 2, c: 2, rows: 1, cols: 1, style: {} })
  const preview = prepareImport(p, table)
  const s = commitImport(p, preview, false)
  assert.equal(s.events.length, 2)
  assert.equal(s.events[0].source, rows[5])
  assert.equal(s.events[0].block, s.events[1].block)
  assert.match(subjectName(p, s.events[1]), /UX/)
  assert.equal(s.events[1].start, 730)
})
test('Экспорт обоих пресетов, перенесённый текст, несколько дней и редактируемые листы', async () => {
  const { p, s, v, d, groups, choice } = setup()
  const a = addEvent(p, s, d, d.slots[0], groups, choice.items![0].id)
  a.comment = 'Подробное описание '.repeat(25)
  addEvent(p, s, d, slot(575, 690), groups, choice.items![1].id)
  v.mode = 'timeline'
  for (const k of ['Classic', 'Academic'] as const) {
    s.preset = k
    const bytes = makeXlsx(p, [{ s, v }])
    const xml = zip.unzipSync(bytes)
    const text = new TextDecoder().decode(xml['xl/worksheets/sheet1.xml'])
    assert.match(text, /mergeCell ref=/)
    assert.match(text, /09:35/)
    assert.match(text, /Подробное описание/)
    assert.ok(xml['xl/worksheets/sheet2.xml'])
    const scene = scheduleScene(p, s, v)
    assert.ok(scene.shapes.some((a) => a.type === 'path' && a.fill === theme(s).page))
    assert.ok(scene.shapes.every((a) => a.type !== 'text' || a.y <= scene.height))
  }
  s.split = true
  const file = await makePDF(pages(p, s, v), s.name)
  assert.equal((await pdf.PDFDocument.load(file)).getPages().length, 6)
})

test('Миграция сохраняет два независимых документа и историю каждого редактора', () => {
  const plan = create(true)
  const { p, s, d, groups } = setup()
  const subject = plan.library[0] ?? plan.courses[0].items![0].items!.find((a) => a.kind === 'subject')!
  const lesson = addEvent(p, s, d, d.slots[0], groups, subject.id)
  s.term.course = plan.courses[0].id
  const legacy = JSON.parse(JSON.stringify({ ...plan, version: 2, scheduling: p.scheduling }))
  delete legacy.kind
  const previous = structuredClone(legacy)
  previous.scheduling.sheets[0].events[0].name = 'Старая подпись'
  const [first, second] = splitLegacy({
    project: legacy,
    past: [{ project: previous, action: 'Подпись' }],
    future: [],
  })
  assert.equal(first.project.kind, 'plan')
  assert.equal(first.past.length, 0)
  assert.equal(second.past.length, 1)
  assert.equal('scheduling' in first.project, false)
  assert.equal('courses' in second.project, false)
  const copy = parseSchedule(JSON.stringify(second.project))
  const sheet = copy.scheduling.sheets[0]
  assert.equal(sheet.term.course, plan.courses[0].name)
  const item = sheet.events[0]
  assert.notEqual(item.subject, lesson.subject)
  assert.equal(subjectName(copy, item), subject.name.replaceAll('\n', ' '))
  find(copy, item.subject)!.name = 'Другая дисциплина'
  assert.notEqual(subjectName(copy, item), subject.name.replaceAll('\n', ' '))
  assert.equal(splitLegacy({ project: { ...legacy, version: 1 }, past: [], future: [] }).length, 1)
})

test('Визуальный блок на шкале времени и обратимое объединение Excel', () => {
  const { p, s, d, v, groups } = setup()
  v.mode = 'timeline'
  const a = addEvent(p, s, d, slot(550, 600), groups.slice(0, 1))
  const b = addEvent(p, s, d, slot(550, 600), groups.slice(1, 2))
  a.name = 'Семинар'
  b.name = 'Лекция'
  const range = {
    day: d.id,
    groups: groups.slice(0, 2),
    slots: ['tick:' + d.id + ':550'],
    start: 550,
    end: 600,
  }
  const key = merge(s, range, 'visual')
  const scene = scheduleScene(p, s, v)
  assert.deepEqual(scene.grid.cells.find((c) => c.id === key)!.events, [a.id, b.id])
  assert.equal(scene.shapes.filter((c) => c.type === 'text' && c.text.includes(a.name)).length, 1)
  assert.equal(s.events.length, 2)
  const table = {
    name: 'Лист',
    widths: [80, 80],
    heights: [25, 25],
    cells: [0, 1, 2, 3].map((n) => ({
      id: id(),
      r: Math.floor(n / 2),
      c: n % 2,
      text: String(n),
      cols: 1,
      rows: 1,
      style: {},
    })),
  }
  const before = structuredClone(table)
  mergeSource(table, { r: 0, c: 0, rows: 2, cols: 2 })
  assert.equal(table.cells.length, 1)
  assert.equal(table.cells[0].text, '0\n1\n2\n3')
  splitSource(table, table.cells[0])
  assert.deepEqual(table, before)
})
