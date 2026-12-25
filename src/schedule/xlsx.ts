import zip from '../vendor/fflate.mjs'
import { type Style, id } from '../project.ts'
import type { ScheduleProject as Project } from './model.ts'
import {
  type Table,
  type GridCell,
  type Schedule,
  type ScheduleView,
  theme,
  teacherNames,
  roomFor,
  periods,
  subjectName,
  groupNames,
  time,
} from './model.ts'
import { scheduleScene } from './grid.ts'
import { audience, shown } from './logic.ts'

const xml = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const enc = new TextEncoder()
const decode = new TextDecoder()
const column = (i: number): string =>
  i < 26 ? String.fromCharCode(65 + i) : column(Math.floor(i / 26) - 1) + column(i % 26)
const ref = (r: number, c: number) => column(c) + (r + 1)
const address = (s: string) => {
  const m = s.match(/^([A-Z]+)(\d+)$/i)
  if (!m) throw Error('Некорректный адрес ячейки')
  return {
    r: +m[2] - 1,
    c: [...m[1].toUpperCase()].reduce((sum, ch) => sum * 26 + ch.charCodeAt(0) - 64, 0) - 1,
  }
}
const range = (a: GridCell) => ref(a.r, a.c) + ':' + ref(a.r + a.rows - 1, a.c + a.cols - 1)
const color = (v: string) => 'FF' + v.slice(1).toUpperCase()

interface Sheet {
  table: Table
  name: string
  landscape: boolean
  header: number
}
export function workbook(sheets: Sheet[]) {
  const files: Record<string, Uint8Array> = {}
  const write = (name: string, value: string) => (files[name] = enc.encode(decl + value))
  const names: string[] = []
  const styles: Partial<Style>[] = []
  const intern = (style: Partial<Style>) => {
    const key = JSON.stringify(style)
    let i = styles.findIndex((a) => JSON.stringify(a) === key)
    if (i < 0) {
      i = styles.length
      styles.push(style)
    }
    return i + 1
  }
  const sheetXml = (sheet: Sheet, i: number) => {
    const { table } = sheet
    const base =
      sheet.name
        .replace(/[\\/:*?\[\]]/g, ' ')
        .replace(/^'+|'+$/g, '')
        .trim() || 'Лист'
    let name = base.slice(0, 31),
      n = 1
    while (names.some((x) => x.toLowerCase() === name.toLowerCase())) name = base.slice(0, 26) + ' ' + ++n
    names.push(name)
    const rows: Map<number, string>[] = []
    const merges: string[] = []
    for (const a of table.cells) {
      const style = intern(a.style)
      if (a.cols > 1 || a.rows > 1) merges.push('<mergeCell ref="' + range(a) + '"/>')
      for (let r = a.r; r < a.r + a.rows; r++)
        for (let c = a.c; c < a.c + a.cols; c++) {
          const row = (rows[r] ??= new Map())
          if (row.has(c)) throw Error('Пересечение областей Excel · ' + ref(r, c))
          const value = r === a.r && c === a.c ? a.text : ''
          if (value.length > 32767) throw Error('Текст ячейки превышает 32767 символов')
          row.set(
            c,
            '<c r="' +
              ref(r, c) +
              '" s="' +
              style +
              '" t="inlineStr"><is><t xml:space="preserve">' +
              xml(value) +
              '</t></is></c>',
          )
        }
    }
    const columns = table.widths
      .map(
        (w, c) =>
          '<col min="' +
          (c + 1) +
          '" max="' +
          (c + 1) +
          '" width="' +
          Math.max(1, Math.min(255, w / 7)) +
          '" customWidth="1"/>',
      )
      .join('')
    const data = table.heights
      .map(
        (h, r) =>
          '<row r="' +
          (r + 1) +
          '" ht="' +
          Math.min(409, h * 0.75) +
          '" customHeight="1">' +
          [...(rows[r] ?? new Map()).entries()]
            .sort(([a], [b]) => a - b)
            .map(([, v]) => v)
            .join('') +
          '</row>',
      )
      .join('')
    const pane = sheet.header
      ? '<pane xSplit="2" ySplit="' +
        sheet.header +
        '" topLeftCell="C' +
        (sheet.header + 1) +
        '" activePane="bottomRight" state="frozen"/>'
      : ''
    write(
      'xl/worksheets/sheet' + (i + 1) + '.xml',
      `<worksheet xmlns="${ns}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0">${pane}</sheetView></sheetViews><cols>${columns}</cols><sheetData>${data}</sheetData>${merges.length ? '<mergeCells count="' + merges.length + '">' + merges.join('') + '</mergeCells>' : ''}<printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.35" bottom="0.35" header="0.15" footer="0.15"/><pageSetup paperSize="8" orientation="${sheet.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="1"/></worksheet>`,
    )
  }
  sheets.forEach(sheetXml)
  const fonts = styles
    .map(
      (s) =>
        `<font>${(s.weight ?? 400) >= 600 ? '<b/>' : ''}<sz val="${s.size ?? 11}"/><color rgb="${color(s.color ?? '#000000')}"/><name val="${xml(s.family ?? 'Inter')}"/></font>`,
    )
    .join('')
  const fills = styles
    .map(
      (s) =>
        `<fill><patternFill patternType="solid"><fgColor rgb="${color(s.background ?? '#FFFFFF')}"/><bgColor indexed="64"/></patternFill></fill>`,
    )
    .join('')
  const borders = styles
    .map(
      (s) =>
        '<border>' +
        ['left', 'right', 'top', 'bottom']
          .map((k) =>
            s.stroke === 0
              ? '<' + k + '/>'
              : `<${k} style="${(s.stroke ?? 1) > 1.5 ? 'medium' : 'thin'}"><color rgb="${color(s.border ?? '#000000')}"/></${k}>`,
          )
          .join('') +
        '<diagonal/></border>',
    )
    .join('')
  const xfs = styles
    .map(
      (s, i) =>
        `<xf numFmtId="0" fontId="${i + 1}" fillId="${i + 2}" borderId="${i + 1}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${s.align ?? 'center'}" vertical="center" wrapText="1"/></xf>`,
    )
    .join('')
  write(
    'xl/styles.xml',
    `<styleSheet xmlns="${ns}"><fonts count="${styles.length + 1}"><font><sz val="11"/><name val="Inter"/></font>${fonts}</fonts><fills count="${styles.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills}</fills><borders count="${styles.length + 1}"><border/>${borders}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${styles.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xfs}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  )
  const links = names
    .map((n, i) => '<sheet name="' + xml(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>')
    .join('')
  write('xl/workbook.xml', `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${links}</sheets></workbook>`)
  const relationship = (id: number, type: string, target: string) =>
    `<Relationship Id="rId${id}" Type="${rel}/${type}" Target="${target}"/>`
  const root = 'http://schemas.openxmlformats.org/package/2006/relationships'
  write(
    '_rels/.rels',
    `<Relationships xmlns="${root}">${relationship(1, 'officeDocument', 'xl/workbook.xml')}</Relationships>`,
  )
  write(
    'xl/_rels/workbook.xml.rels',
    `<Relationships xmlns="${root}">${names.map((_, i) => relationship(i + 1, 'worksheet', 'worksheets/sheet' + (i + 1) + '.xml')).join('')}${relationship(names.length + 1, 'styles', 'styles.xml')}</Relationships>`,
  )
  const override = (name: string, type: string) =>
    `<Override PartName="/xl/${name}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml"/>`
  write(
    '[Content_Types].xml',
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>${override('workbook', 'sheet.main')}${override('styles', 'styles')}${names.map((_, i) => override('worksheets/sheet' + (i + 1), 'worksheet')).join('')}</Types>`,
  )
  return zip.zipSync(files)
}
export function makeXlsx(p: Project, items: { s: Schedule; v: ScheduleView }[]) {
  const sheets: Sheet[] = []
  for (const { s, v } of items) {
    const grid = scheduleScene(p, s, v).grid,
      t = theme(s)
    const base = {
      size: t.size,
      weight: t.weight,
      align: t.align,
      color: t.text,
      family: t.family,
      border: t.line,
      stroke: t.stroke,
    }
    const table = { ...grid, cells: grid.cells.map((c) => ({ ...c, style: { ...base, ...c.style } })) }
    sheets.push({ table, name: s.name, landscape: s.orientation === 'landscape', header: 2 })
    const rows = [
      [
        'ID',
        'Дисциплина',
        'Курс',
        'Семестр',
        'Год',
        'День',
        'Начало',
        'Конец',
        'Тип',
        'Обязательные группы',
        'Подгруппы',
        'Доступно группам',
        'Преподаватели',
        'Аудитория',
        'Корпус',
        'Кампус',
        'Формат',
        'Периодичность',
        'Даты',
        'С',
        'По',
        'Блок',
        'Выбрать',
        'Комментарий',
        'Исходный текст',
        'ID дисциплины',
        'ID блока',
      ],
    ]
    for (const e of shown(s, v)) {
      const b = s.blocks.find((a) => a.id === e.block),
        room = roomFor(p, e)
      rows.push([
        e.id,
        subjectName(p, e),
        s.term.course,
        s.term.semester,
        s.term.year,
        s.days.find((a) => a.id === e.day)?.name ?? '',
        time(e.start),
        time(e.end),
        s.types.find((a) => a.id === e.type)?.name ?? '',
        groupNames(s, e.groups),
        s.groups
          .flatMap((g) => g.subgroups.filter((a) => e.subgroups.includes(a.id)).map((a) => a.name))
          .join(', '),
        groupNames(
          s,
          audience(s, e).filter((a) => !e.groups.includes(a)),
        ),
        teacherNames(p, e),
        room?.name ?? '',
        room?.building ?? '',
        room?.campus ?? '',
        e.format,
        periods[e.period],
        e.dates.join(', '),
        e.from,
        e.until,
        b?.name ?? '',
        String(b?.count ?? ''),
        e.comment,
        e.source,
        e.subject,
        e.block,
      ])
    }
    const data: Table = {
      name: 'Занятия',
      widths: rows[0].map((_, i) => ([0, 1, 12, 24].includes(i) ? 250 : 125)),
      heights: rows.map((a, i) => (i ? Math.max(32, ...a.map((v) => Math.ceil(v.length / 24) * 16)) : 35)),
      cells: rows.flatMap((row, r) =>
        row.map((text, c) => ({
          r,
          c,
          text,
          cols: 1,
          rows: 1,
          style: {
            family: 'Inter',
            weight: r ? 400 : 700,
            size: 11,
            background: r ? '#FFFFFF' : '#DFE6F7',
            align: 'left',
          },
        })),
      ),
    }
    sheets.push({
      table: data,
      name: items.length === 1 ? 'Занятия' : 'Данные ' + s.name,
      landscape: true,
      header: 1,
    })
  }
  return workbook(sheets)
}

const palette =
  '000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF 000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333'.split(
    ' ',
  )
const elements = (doc: Document | Element | undefined, k: string) =>
  Array.from(doc?.getElementsByTagNameNS('*', k) ?? [])
function getColor(el: Element | undefined, fallback: string, theme: string[]) {
  const rgb = el?.getAttribute('rgb'),
    index = el?.getAttribute('indexed'),
    shade = el?.getAttribute('theme')
  if (rgb) return '#' + rgb.slice(-6)
  if (index != null && palette[+index]) return '#' + palette[+index]
  if (shade != null && theme[+shade]) return '#' + theme[+shade]
  return fallback
}
export function readXlsx(bytes: Uint8Array) {
  const files = zip.unzipSync(bytes, {
    filter: (file) => file.name.endsWith('.xml') || file.name.endsWith('.rels'),
  })
  const doc = (name: string) => {
    if (!files[name]) return
    const tree = new DOMParser().parseFromString(decode.decode(files[name]), 'application/xml')
    if (tree.querySelector('parsererror')) throw Error('Не удалось прочитать ' + name)
    return tree
  }
  const book = doc('xl/workbook.xml')
  const links = elements(doc('xl/_rels/workbook.xml.rels'), 'Relationship')
  const shared = elements(doc('xl/sharedStrings.xml'), 'si').map((el) =>
    elements(el, 't')
      .map((t) => t.textContent)
      .join(''),
  )
  const styles = doc('xl/styles.xml')
  const colors = elements(doc('xl/theme/theme1.xml'), 'clrScheme')[0]
  const theme = Array.from(colors?.children ?? []).map(
    (a) =>
      a.firstElementChild?.getAttribute('lastClr') ?? a.firstElementChild?.getAttribute('val') ?? '000000',
  )
  if (theme.length >= 4) {
    ;[theme[0], theme[1], theme[2], theme[3]] = [theme[1], theme[0], theme[3], theme[2]]
  }
  const fonts = elements(styles, 'font'),
    fills = elements(styles, 'fill'),
    borders = elements(styles, 'border')
  const formats = elements(elements(styles, 'cellXfs')[0], 'xf').map((x) => {
    const font = fonts[Number(x.getAttribute('fontId'))],
      fill = fills[Number(x.getAttribute('fillId'))],
      border = borders[Number(x.getAttribute('borderId'))]
    const side = elements(border, 'left')[0],
      align = elements(x, 'alignment')[0]?.getAttribute('horizontal')
    const style: Partial<Style> = {
      size: Math.max(4, Number(elements(font, 'sz')[0]?.getAttribute('val') ?? 11)),
      weight: elements(font, 'b').length ? 700 : 400,
      color: getColor(elements(font, 'color')[0], '#000000', theme),
      background: getColor(elements(fill, 'fgColor')[0], '#FFFFFF', theme),
      border: getColor(elements(side, 'color')[0], '#000000', theme),
      stroke: side?.getAttribute('style') ? 1 : 0,
      align: align === 'right' || align === 'left' ? align : 'center',
    }
    return style
  })
  const tables = elements(book, 'sheet').map((sheet, i) => {
    const link = links.find((a) => a.getAttribute('Id') === sheet.getAttributeNS(rel, 'id'))
    const path = link?.getAttribute('Target') ?? 'worksheets/sheet' + (i + 1) + '.xml'
    const tree = doc(path.startsWith('/') ? path.slice(1) : 'xl/' + path)
    const merges = elements(tree, 'mergeCell').map((el) => {
      const [a, b] = el.getAttribute('ref')!.split(':').map(address)
      return { ...a, rows: b.r - a.r + 1, cols: b.c - a.c + 1 }
    })
    const raw = elements(tree, 'c').map((el) => {
      const { r, c } = address(el.getAttribute('r')!)
      const value = elements(el, 'v')[0]?.textContent ?? ''
      const type = el.getAttribute('t')
      const text =
        type === 's'
          ? (shared[+value] ?? '')
          : type === 'inlineStr'
            ? elements(el, 't')
                .map((t) => t.textContent)
                .join('')
            : value
      const style = formats[Number(el.getAttribute('s'))] ?? {}
      return { r, c, text, style }
    })
    const maxRow = Math.max(
      0,
      ...raw.filter((a) => a.text).map((a) => a.r + 1),
      ...merges.map((m) => m.r + m.rows),
    )
    const maxCol = Math.max(
      0,
      ...raw.filter((a) => a.text).map((a) => a.c + 1),
      ...merges.map((m) => m.c + m.cols),
    )
    if (maxRow * maxCol > 100000) throw Error('Слишком большая сетка для импорта')
    const widths = Array(maxCol).fill(98),
      heights = Array(maxRow).fill(20)
    for (const col of elements(tree, 'col'))
      for (
        let c = Number(col.getAttribute('min')) - 1;
        c < Math.min(maxCol, Number(col.getAttribute('max')));
        c++
      )
        widths[c] = Number(col.getAttribute('width')) * 7
    for (const row of elements(tree, 'row')) {
      const r = Number(row.getAttribute('r')) - 1
      if (r < maxRow && row.hasAttribute('ht')) heights[r] = (Number(row.getAttribute('ht')) * 4) / 3
    }
    const cells: GridCell[] = [],
      covered = new Set<string>()
    const values = new Map(raw.map((a) => [ref(a.r, a.c), a]))
    function cell(r: number, c: number, rows = 1, cols = 1) {
      const value = values.get(ref(r, c))
      cells.push({
        id: id(),
        r,
        c,
        rows,
        cols,
        text: value?.text ?? '',
        style: value?.style ?? {},
        kind: 'source',
      })
      for (let i = r; i < r + rows; i++) for (let j = c; j < c + cols; j++) covered.add(ref(i, j))
    }
    for (const m of merges) cell(m.r, m.c, m.rows, m.cols)
    for (let r = 0; r < maxRow; r++) for (let c = 0; c < maxCol; c++) if (!covered.has(ref(r, c))) cell(r, c)
    return { name: sheet.getAttribute('name') ?? 'Лист ' + (i + 1), cells, heights, widths }
  })
  if (!tables.length) throw Error('В книге нет листов')
  return tables
}
