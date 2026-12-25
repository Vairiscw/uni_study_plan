import '../src/planStore.ts'
import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  create,
  semesters,
  make,
  move,
  normalize,
  parse,
  label,
  remove,
  walk,
  duplicate,
  linked,
} from '../src/model.ts'
import { apply, step } from '../src/store.ts'
import { loadFonts, measure } from '../src/fonts.ts'
import { layout } from '../src/layout.ts'
import { makePDF, svg } from '../src/export.ts'
import pdf from '../src/vendor/pdf.mjs'

before(() => loadFonts((path) => readFile('public/' + path)))

test('Шаблон содержит обе страницы, блоки, практикумы и экзамены', () => {
  const p = create(true)
  const nodes = walk(p.courses)
  assert.equal(p.courses.length, 4)
  assert.equal(semesters(p).length, 8)
  assert.equal(nodes.filter((a) => a.kind === 'exam').length, 3)
  assert.equal(nodes.filter((a) => a.kind === 'choice').length, 9)
  assert.equal(nodes.filter((a) => a.kind === 'optional').length, 2)
  assert.equal(nodes.filter((a) => a.kind === 'history').length, 2)
  assert.equal(nodes.filter((a) => linked(a)).length, 13)
  assert.equal(nodes.find((a) => a.number === 8)!.items!.length, 7)
  assert.equal(nodes.find((a) => a.number === 9)!.items!.length, 7)
  for (const page of p.pages) {
    const scene = layout(p, page)
    assert.equal(scene.height, 2308)
    assert.equal(scene.width, 3840.3)
    assert.ok(scene.shapes.every((a) => a.type !== 'image'))
  }
})
test('Один блок на двух страницах, автоматический счётчик и перемещение', () => {
  const p = create(false)
  const [a, b] = semesters(p)
  const choice = make(p, 'choice')
  choice.number = 8
  choice.count = 2
  a.items!.push(choice)
  for (let i = 0; i < 7; i++) choice.items!.push(make(p, 'subject', 'Дисциплина ' + i))
  normalize(p)
  assert.equal(label(choice), 'Блок дисциплин по выбору 8 (2 из 7)')
  const scenes = () => p.pages.map((page) => layout(p, page))
  for (const scene of scenes()) {
    assert.ok(scene.shapes.some((x) => x.type === 'text' && x.text.includes('2 из 7')))
    assert.equal(scene.hits.find((h) => h.id === choice.id)!.parent, a.id)
  }
  choice.name = 'Новая группа'
  remove(p, [choice.items![0].id])
  normalize(p)
  for (const scene of scenes()) {
    assert.ok(scene.shapes.some((x) => x.type === 'text' && x.text.includes('2 из 6')))
    assert.ok(scene.shapes.some((x) => x.type === 'text' && x.text.includes('Новая группа')))
  }
  move(p, [choice.id], b.id, 0)
  for (const scene of scenes()) assert.equal(scene.hits.find((h) => h.id === choice.id)!.parent, b.id)
  remove(p, [choice.id])
  for (const scene of scenes()) assert.ok(!scene.hits.some((h) => h.id === choice.id))
})
test('Перенос нескольких дисциплин, порядок, вложенные элементы и библиотека', () => {
  const p = create(false)
  const [a, b] = semesters(p)
  const list = ['A', 'B', 'C', 'D'].map((name) => make(p, 'subject', name))
  a.items!.push(...list)
  move(p, [list[0].id, list[2].id], a.id, 4)
  assert.deepEqual(
    a.items!.map((x) => x.name),
    ['B', 'D', 'A', 'C'],
  )
  const group = make(p, 'group')
  b.items!.push(group)
  move(p, [list[0].id, list[2].id], group.id, 0)
  assert.deepEqual(
    group.items!.map((x) => x.name),
    ['A', 'C'],
  )
  const lib = make(p, 'subject')
  p.library.push(lib)
  move(p, [lib.id], group.id, 0)
  assert.notEqual(group.items![0].id, lib.id)
  assert.equal(p.library.length, 1)
  move(p, [group.id, group.items![0].id], a.id, 0)
  assert.equal(a.items![0], group)
  assert.equal(group.items!.length, 3)
  const course = make(p, 'course')
  p.courses.push(course)
  move(p, [a.id], course.id, 0)
  assert.equal(course.items![0], a)
})
test('Сохранение JSON и полное восстановление данных', () => {
  const p = create(true)
  const a = semesters(p)[0].items![0]
  a.description = 'Описание'
  a.links = [semesters(p)[1].id]
  p.pages[0].items.find((a) => a.kind === 'logo')!.image = 'data:image/png;base64,abc'
  p.view.selected = [a.id]
  p.view.all = true
  p.view.zoom = 0.43
  p.theme.page = '#123456'
  p.themes.push({ ...p.theme })
  assert.deepEqual(parse(JSON.stringify(p)), p)
  assert.throws(() => parse('{}'))
  assert.throws(() => parse(JSON.stringify({ ...p, courses: [...p.courses, p.courses[0]] })))
  const cloned = duplicate(p.courses[0])
  assert.notEqual(cloned.id, p.courses[0].id)
  assert.equal(cloned.items![0].items![0].links![0], cloned.items![1].id)
})
test('История отмены и повтора, сброс будущего при новом действии', () => {
  const project = create(false)
  const initial = { project, past: [], future: [] }
  const changed = apply(initial, 'Название', (p) => (p.name = 'Новое название'))
  const undone = step(changed, true)
  assert.equal(undone.project.name, project.name)
  assert.equal(step(undone, false).project.name, 'Новое название')
  const revised = apply(undone, 'Размер', (p) => (p.width = 2200))
  assert.equal(revised.future.length, 0)
  assert.equal(revised.project.width, 2200)
  assert.equal(initial.project.width, 3840.3)
})
test('Векторный PDF со встроенной кириллицей и SVG без интерфейса', async () => {
  const p = create(true)
  const scenes = p.pages.map((page) => layout(p, page))
  const data = await makePDF(scenes, p.name)
  const doc = await pdf.PDFDocument.load(data)
  assert.deepEqual(
    doc.getPages().map((page) => page.getSize()),
    [
      { width: 3840.3, height: 2308 },
      { width: 3840.3, height: 2308 },
    ],
  )
  const file = doc.context
    .enumerateIndirectObjects()
    .map(([, value]) => String(value))
    .join('\n')
  assert.match(file, /\/FontFile2/)
  assert.match(file, /\/ToUnicode/)
  assert.doesNotMatch(file, /\/Subtype \/Image/)
  const xml = svg(scenes[0])
  assert.match(xml, /УЧЕБНЫЙ ПЛАН/)
  assert.match(xml, /data:font\/ttf;base64/)
  assert.doesNotMatch(xml, /data-node/)
})
test('Длинные названия, новые семестры, своя палитра и изменённый формат', async () => {
  const p = create(false)
  p.theme.family = 'Roboto'
  p.theme.page = '#022E15'
  p.theme.column = '#202539'
  p.categories[0].color = '#FD18AB'
  p.width = 2900
  p.height = 1200
  for (let i = 0; i < 9; i++) p.courses[0].items!.push(make(p, 'semester', 'Новый семестр ' + i))
  const subject = make(
    p,
    'subject',
    'Междисциплинарное проектирование '.repeat(24) + 'Сверхдлинноеназваниебезпробелов'.repeat(7),
  )
  semesters(p)[0].items!.push(subject)
  const scene = layout(p, p.pages[0])
  const hit = scene.hits.find((h) => h.id === subject.id)!
  assert.ok(scene.height > p.height)
  assert.ok(scene.shapes.some((s) => s.type === 'path' && s.fill === '#FD18AB'))
  assert.ok(scene.shapes.some((s) => s.type === 'path' && s.fill === '#022E15'))
  const lines = scene.shapes
    .filter((a) => a.type === 'text')
    .filter((a) => a.y >= hit.y && a.y <= hit.y + hit.h && a.x >= hit.x && a.x < hit.x + hit.w)
  assert.equal(
    lines
      .map((a) => a.text)
      .join('')
      .replaceAll(' ', ''),
    subject.name.replaceAll(' ', ''),
  )
  for (const a of lines) assert.ok(a.x + measure(a.text, a.family + a.weight, a.size) <= hit.x + hit.w)
  assert.ok(scene.hits.every((h) => h.y + h.h <= scene.height))
  const data = await makePDF([scene], p.name)
  const doc = await pdf.PDFDocument.load(data)
  assert.deepEqual(doc.getPages()[0].getSize(), { width: p.width, height: scene.height })
})
