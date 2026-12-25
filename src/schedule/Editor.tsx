import { useState, useMemo } from 'react'
import { id } from '../project.ts'
import { type ScheduleProject as Project, findSubject as find } from './model.ts'
import { Button, Icon, Choice, Color, Section, Numeric, Field } from '../controls.tsx'
import { set, useEditor, open } from '../store.ts'
import { edit, updateSchedule, scheduleView } from './store.ts'
import {
  type Schedule,
  type ScheduleView,
  type ScheduleTheme,
  type Preset,
  activeSheet,
  createScheduleProject,
  theme,
  activate,
  addGroup,
  subjectName,
  listSubjects,
  interval,
  groupNames,
  preset,
} from './model.ts'
import {
  newSheet,
  openSheet,
  scheduleCopy,
  choose,
  addLesson,
  join,
  split,
  joinRequest,
  selectCells,
  requestSplit,
} from './actions.ts'
import { scheduleScene, pages } from './grid.ts'
import { check, eventsIn, canSplit } from './logic.ts'
import { ScheduleCanvas } from './Canvas.tsx'
import { ScheduleInspector, GridPanel, Checks, Clock, StylePanel } from './Inspector.tsx'
import { readXlsx, makeXlsx } from './xlsx.ts'
import { prepareImport, commitImport, type ImportPlan, type Draft } from './import.ts'
import { download, makePDF } from '../export.ts'
import { families, weights } from '../fonts.ts'

const options = (a: { name: string; id: string }[]): [string, string][] => a.map((x) => [x.id, x.name])
const show = (dialog: string) => set({ dialog })
const close = () => show('')
const update = (action: string, fn: (s: Schedule) => void) => updateSchedule(action, fn)
function Sidebar({ p, s, v }: { p: Project; s: Schedule; v: ScheduleView }) {
  const [tab, change] = useState('sheets')
  const [query, search] = useState('')
  const subjects = listSubjects(p).filter((a) =>
    a.name.toLowerCase().replaceAll('\n', ' ').includes(query.toLowerCase()),
  )
  const warnings = check(p, s, v)
  function reorder(from: string, to: string) {
    update('Порядок групп', (s) => {
      const a = s.groups.findIndex((g) => g.id === from),
        b = s.groups.findIndex((g) => g.id === to)
      if (a >= 0 && b >= 0) s.groups.splice(b, 0, ...s.groups.splice(a, 1))
    })
  }
  return (
    <aside className="left schedule-left">
      <div className="tabs">
        {[
          ['sheets', 'Расписания'],
          ['subjects', 'Дисциплины'],
          ['issues', 'Проверка'],
        ].map(([key, name]) => (
          <button key={key} className={tab === key ? 'active' : ''} onClick={() => change(key)}>
            {name}
            {key === 'issues' && warnings.size ? ' · ' + warnings.size : ''}
          </button>
        ))}
      </div>
      <div className="scroll">
        {tab === 'sheets' && (
          <>
            <div className="heading">
              Варианты
              <Button label="Новое расписание" icon="plus" onClick={() => show('newSchedule')} />
            </div>
            {p.scheduling.sheets.map((a) => (
              <button
                key={a.id}
                className={'page-row ' + (s.id === a.id ? 'active' : '')}
                onClick={() => openSheet(a.id)}
              >
                <Icon name="file-text" />
                <span>{a.name}</span>
              </button>
            ))}
            <div className="actions">
              <Button icon="copy" label="Копировать расписание" onClick={scheduleCopy} />
              <Button icon="folder-open" label="Импорт XLSX" onClick={() => show('importSchedule')} />
              <Button
                icon="settings-2"
                label="Настроить расписание"
                onClick={() => show('scheduleSettings')}
              />
            </div>
            <div className="heading">
              Учебные группы
              <Button icon="plus" label="Добавить группу" onClick={() => show('newGroup')} />
            </div>
            {s.groups.map((g) => (
              <button
                key={g.id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData('group', g.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => reorder(e.dataTransfer.getData('group'), g.id)}
                className={'page-row ' + (v.selected.includes(g.id) ? 'active' : '')}
                onClick={(e) => choose(g.id, e.shiftKey)}
              >
                <Icon name="grip-vertical" size={14} />
                <span>{g.name}</span>
                {g.hidden && <small>Скрыта</small>}
              </button>
            ))}
            <div className="heading">
              Блоки по выбору
              <Button label="Добавить блок" icon="plus" onClick={() => show('newBlock')} />
            </div>
            {s.blocks.map((b) => (
              <button
                key={b.id}
                className={'page-row ' + (v.selected.includes(b.id) ? 'active' : '')}
                onClick={() => choose(b.id)}
              >
                <Icon name="layers" />
                <span>{b.name}</span>
                <small>
                  {b.count} из {b.options.length}
                </small>
              </button>
            ))}
            <div className="heading">Дни недели</div>
            {s.days.map((d) => (
              <button
                key={d.id}
                className={'page-row ' + (v.selected.includes(d.id) ? 'active' : '')}
                onClick={() => choose(d.id)}
              >
                <span>{d.name}</span>
                <small>{d.slots.length}</small>
              </button>
            ))}
          </>
        )}
        {tab === 'subjects' && (
          <>
            <div className="search">
              <Icon name="search" />
              <input
                aria-label="Найти дисциплину"
                placeholder="Найти дисциплину"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </div>

            <div className="heading">
              Библиотека <small>{subjects.length}</small>
            </div>
            {subjects.map((a) => (
              <button
                key={a.id}
                draggable
                className="page-row"
                title={a.name}
                onDragStart={(e) => e.dataTransfer.setData('subject', a.id)}
                onClick={() => addLesson(a.id)}
              >
                <i style={{ background: p.categories.find((c) => c.id === a.category)?.color ?? '#CCC' }} />
                <span>{a.name}</span>
              </button>
            ))}
            <div className="heading">Шаблоны занятий</div>
            {p.scheduling.templates.map((a) => (
              <button
                key={a.id}
                className="page-row"
                draggable
                onDragStart={(e) => e.dataTransfer.setData('template', a.id)}
                onClick={() => addLesson(a.subject, undefined, a)}
              >
                <span>{subjectName(p, a)}</span>
              </button>
            ))}
            <div className="heading">
              Категории
              <Button label="Добавить категорию" icon="plus" onClick={() => show('categories')} />
            </div>
            {p.categories.map((a) => (
              <button key={a.id} className="page-row" onClick={() => show('categories')}>
                <i style={{ background: a.color }} />
                <span>{a.name}</span>
              </button>
            ))}
          </>
        )}
        {tab === 'issues' && (
          <>
            <div className="heading">Предупреждения · {warnings.size}</div>
            {!warnings.size && <p>Конфликтов не найдено</p>}
            {s.events
              .filter((e) => warnings.has(e.id))
              .map((e) => (
                <button
                  key={e.id}
                  className="issue"
                  onClick={() =>
                    scheduleView({
                      selected: [e.id],
                      focus: e.id,
                      mode: v.mode === 'source' ? 'table' : v.mode,
                    })
                  }
                >
                  <strong>{subjectName(p, e)}</strong>
                  <small>
                    {s.days.find((d) => d.id === e.day)?.name} · {interval(e)}
                  </small>
                  {warnings.get(e.id)!.map((w, i) => (
                    <span key={i}>{w}</span>
                  ))}
                </button>
              ))}
          </>
        )}
      </div>
      <button className="add" onClick={() => addLesson()}>
        <Icon name="plus" />
        Добавить занятие
      </button>
    </aside>
  )
}
export function ScheduleEditor({ p, left, right }: { p: Project; left: boolean; right: boolean }) {
  const s = activeSheet(p),
    v = p.scheduling.view
  const scene = useMemo(
    () => (s ? scheduleScene(p, s, v) : undefined),
    [
      s,
      p.categories,
      p.library,
      p.scheduling.rooms,
      p.scheduling.teachers,
      v.mode,
      v.week,
      v.groups,
      v.date,
      v.track,
      v.choices,
      v.parallel,
    ],
  )
  const print = useMemo(() => (s && p.preview ? pages(p, s, v) : []), [s, p.preview, scene])
  if (!s || !scene)
    return (
      <div className="schedule-start">
        <Icon name="layout-grid" size={36} />
        <h2>Расписание занятий</h2>
        <p>Создайте сетку на неделю или загрузите книгу Excel.</p>
        <button className="primary" onClick={() => newSheet()}>
          Стандартная сетка ВШПИ
        </button>
        <button className="wide" onClick={() => newSheet(true)}>
          Пустое расписание
        </button>
        <button className="wide" onClick={() => show('importSchedule')}>
          <Icon name="folder-open" />
          Импорт XLSX
        </button>
      </div>
    )
  const term = s.term
  const warnings = scene.grid.warnings.size
  const key = v.selected[0]
  const selected = s.events.find((e) => e.id === key)
  const isMerged = selected
    ? canSplit(s, selected)
    : s.merges.some((m) => m.id === key) || s.source?.cells.some((c) => c.id === key && c.rows * c.cols > 1)
  const range = v.range
  const count = range?.source
    ? range.source.rows * range.source.cols
    : range
      ? range.groups.length * range.slots.length
      : 0
  return (
    <>
      {!p.preview && left && <Sidebar p={p} s={s} v={v} />}
      <div className="work schedule-work">
        <div className="schedule-tools">
          <select
            title="Вариант расписания"
            aria-label="Вариант расписания"
            value={s.id}
            onChange={(e) => openSheet(e.target.value)}
          >
            {p.scheduling.sheets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <input
            aria-label="Курс расписания"
            placeholder="Курс"
            value={term.course}
            onChange={(e) => update('Курс', (s) => (s.term.course = e.target.value))}
          />
          <input
            aria-label="Семестр расписания"
            placeholder="Семестр"
            value={term.semester}
            onChange={(e) => update('Семестр', (s) => (s.term.semester = e.target.value))}
          />
          <input
            aria-label="Учебный год"
            value={term.year}
            onChange={(e) => update('Учебный год', (s) => (s.term.year = e.target.value))}
          />
          <div className="spacer" />
          <select
            aria-label="Пресет"
            value={s.preset}
            onChange={(e) => update('Пресет', (s) => (s.preset = e.target.value as Preset))}
          >
            <option>Classic</option>
            <option>Academic</option>
          </select>
          <Button icon="palette" label="Оформление расписания" onClick={() => show('scheduleTheme')} />
        </div>
        <div className="schedule-tools">
          <select
            aria-label="Представление"
            value={v.mode}
            onChange={(e) =>
              scheduleView({
                mode: e.target.value as ScheduleView['mode'],
                range: undefined,
                selected: [],
                selecting: false,
              })
            }
          >
            <option value="table">Таблица</option>
            <option value="timeline">Шкала времени</option>
            {s.source && <option value="source">Исходная сетка</option>}
          </select>
          {v.mode === 'table' && (
            <select
              aria-label="Параллельные занятия"
              value={v.parallel}
              onChange={(e) => scheduleView({ parallel: e.target.value as ScheduleView['parallel'] })}
            >
              <option value="cards">Карточки</option>
              <option value="compact">Компактно</option>
            </select>
          )}
          <select
            aria-label="Неделя"
            value={v.week}
            onChange={(e) => scheduleView({ week: e.target.value as ScheduleView['week'] })}
          >
            <option value="typical">Типовая неделя</option>
            <option value="odd">Нечётная</option>
            <option value="even">Чётная</option>
            <option value="date">По дате</option>
          </select>
          {v.week === 'date' && (
            <input
              aria-label="Неделя даты"
              type="date"
              value={v.date}
              onChange={(e) => scheduleView({ date: e.target.value })}
            />
          )}
          <button className={v.groups.length || v.track ? 'active' : ''} onClick={() => show('trajectory')}>
            <Icon name="list" size={14} />
            {v.track ? 'Траектория' : v.groups.length ? groupNames(s, v.groups) : 'Весь курс'}
          </button>
          <div className="spacer" />
        </div>
        {!p.preview && (
          <div className="cell-tools">
            <Button
              label={v.selecting ? 'Отменить выделение' : 'Выбрать ячейки'}
              icon="layout-grid"
              className={v.selecting ? 'active' : ''}
              onClick={() => selectCells(!v.selecting)}
            >
              {v.selecting ? 'Отменить выделение' : 'Выбрать ячейки'}
            </Button>
            <Button
              label="Объединить ячейки"
              icon="layers"
              className={count > 1 ? 'primary' : ''}
              onClick={joinRequest}
            >
              Объединить ячейки
            </Button>
            {isMerged && <button onClick={requestSplit}>Разделить</button>}
            {v.mode !== 'source' && <Button icon="plus" label="Новое занятие" onClick={() => addLesson()} />}
            {(v.selecting || count > 1) && (
              <span>
                {count > 1
                  ? count + ' яч. · Нажмите «Объединить ячейки» или Ctrl+M'
                  : v.mode === 'source'
                    ? 'Выделите прямоугольник мышью или щёлкните по двум углам.'
                    : 'Выделите ячейки одного дня мышью или щёлкните по двум углам.'}
              </span>
            )}
          </div>
        )}
        <ScheduleCanvas key={s.id} p={p} s={s} scene={scene} v={v} print={print} />
        <div className="statusbar">
          <span>
            {scene.grid.events.length} занятий · {s.groups.length} групп
          </span>
          <button onClick={() => show('issues')} className={warnings ? 'warning' : ''}>
            {warnings ? 'Предупреждения · ' + warnings : 'Проверить конфликты'}
          </button>
          <div className="spacer" />
          <Button
            icon="minus"
            label="Уменьшить"
            onClick={() => scheduleView({ zoom: Math.max(0.2, v.zoom - 0.1) })}
          />
          <button onClick={() => scheduleView({ zoom: 1 })}>{Math.round(v.zoom * 100)}%</button>
          <Button
            icon="plus"
            label="Увеличить"
            onClick={() => scheduleView({ zoom: Math.min(3, v.zoom + 0.1) })}
          />
        </div>
      </div>
      {!p.preview && right && <ScheduleInspector key={s.id} p={p} s={s} v={v} />}
    </>
  )
}
function ScheduleSettings({ s }: { s: Schedule }) {
  const t = s.term
  return (
    <>
      {(
        [
          ['name', 'Название расписания'],
          ['title', 'Заголовок'],
          ['note', 'Примечание'],
          ['legend', 'Легенда'],
          ['dayLabel', 'Дни'],
          ['timeLabel', 'Часы'],
        ] as const
      ).map(([key, name]) => (
        <Field
          key={key}
          label={name}
          value={s[key]}
          onChange={(v) => update('Подпись', (s) => (s[key] = v))}
        />
      ))}
      <label className="check">
        <input
          type="checkbox"
          checked={s.showLegend}
          onChange={(e) => update('Легенда', (s) => (s.showLegend = e.target.checked))}
        />
        Показывать легенду
      </label>
      <div className="pair">
        <Field
          label="Курс вручную"
          value={t.course}
          onChange={(v) => update('Курс', (s) => (s.term.course = v))}
        />
        <Field
          label="Семестр вручную"
          value={t.semester}
          onChange={(v) => update('Семестр', (s) => (s.term.semester = v))}
        />
      </div>
      <div className="pair">
        {(['start', 'end'] as const).map((k) => (
          <label key={k} className="field">
            {k === 'start' ? 'Начало семестра' : 'Конец семестра'}
            <input
              type="date"
              value={t[k]}
              onChange={(e) => update('Дата семестра', (s) => (s.term[k] = e.target.value))}
            />
          </label>
        ))}
      </div>
      <Choice
        label="Нумерация недель"
        value={t.numbering}
        options={[
          ['semester', 'От начала семестра'],
          ['iso', 'Календарная ISO'],
        ]}
        onChange={(n) => update('Нумерация', (s) => (s.term.numbering = n as typeof t.numbering))}
      />
      {t.numbering === 'semester' && (
        <Numeric
          label="Номер первой недели"
          min={1}
          max={52}
          value={t.firstWeek}
          onChange={(n) => update('Нумерация', (s) => (s.term.firstWeek = n))}
        />
      )}
      <button className="wide" onClick={() => show('timeGrid')}>
        Настройка времени
      </button>
      <Section name="Стиль заголовков" open={false}>
        <StylePanel
          t={theme(s)}
          style={s.headerStyle ?? {}}
          change={(style) => update('Заголовки', (s) => (s.headerStyle = { ...s.headerStyle, ...style }))}
        />
      </Section>
      <Section name="Стиль легенды" open={false}>
        <StylePanel
          t={theme(s)}
          style={s.legendStyle ?? {}}
          change={(style) => update('Легенда', (s) => (s.legendStyle = { ...s.legendStyle, ...style }))}
        />
      </Section>
      <button className="wide" onClick={() => show('scheduleTheme')}>
        Оформление
      </button>
      <button className="wide" onClick={() => show('history')}>
        История изменений
      </button>
      <button
        className="wide"
        onClick={() => {
          if (confirm('Удалить расписание «' + s.name + '»?')) {
            edit('Удаление расписания', (p) => {
              p.scheduling.sheets = p.scheduling.sheets.filter((a) => a.id !== s.id)
              activate(p, p.scheduling.sheets[0]?.id ?? '')
            })
            close()
          }
        }}
      >
        Удалить расписание
      </button>
    </>
  )
}
function ThemeEditor({ s, p }: { s: Schedule; p: Project }) {
  const t = theme(s),
    [name, rename] = useState(t.name)
  const apply = (key: string, value: string | number) =>
    update('Настройка пресета', (s) => Object.assign(theme(s), { [key]: value }))
  const colors = {
    page: 'Документ',
    empty: 'Пустые ячейки',
    card: 'Карточка',
    text: 'Основной текст',
    line: 'Границы',
    header: 'Фон заголовков',
    heading: 'Текст заголовков',
    accent: 'Акцент',
    alert: 'Нестандартное время',
    elective: 'Выбор',
    online: 'Онлайн',
    info: 'Информация',
    lecture: 'Лекции',
    practice: 'Семинары и практики',
    language: 'Язык и физкультура',
  }
  const sizes = {
    size: 'Текст',
    title: 'Заголовок',
    legend: 'Легенда',
    leading: 'Интервал',
    row: 'Высота строки',
    column: 'Ширина колонки',
    pad: 'Отступ',
    marker: 'Маркер',
    stroke: 'Границы',
    radius: 'Скругление',
  }
  return (
    <>
      <div className="theme-grid">
        <div>
          {Object.entries(colors).map(([key, label]) => (
            <Color
              key={key}
              label={label}
              value={String(t[key as keyof ScheduleTheme])}
              onChange={(color) => apply(key, color)}
            />
          ))}
        </div>
        <div>
          <Choice
            label="Шрифт"
            value={t.family}
            options={families.map((a) => [a, a])}
            onChange={(v) => apply('family', v)}
          />
          <Choice
            label="Начертание"
            value={String(t.weight)}
            options={weights.map((n) => [String(n), String(n)])}
            onChange={(v) => apply('weight', +v)}
          />
          <Choice
            label="Выравнивание"
            value={t.align}
            options={[
              ['left', 'Слева'],
              ['center', 'По центру'],
              ['right', 'Справа'],
            ]}
            onChange={(v) => apply('align', v)}
          />
          <div className="pair">
            {Object.entries(sizes).map(([key, label]) => (
              <Numeric
                key={key}
                label={label}
                value={Number(t[key as keyof ScheduleTheme])}
                min={
                  key === 'leading'
                    ? 1
                    : key === 'column'
                      ? 80
                      : key === 'row'
                        ? 20
                        : ['stroke', 'radius', 'pad', 'marker'].includes(key)
                          ? 0
                          : 5
                }
                max={
                  key === 'leading'
                    ? 4
                    : key === 'column'
                      ? 1000
                      : key === 'row'
                        ? 400
                        : key === 'stroke'
                          ? 6
                          : 65
                }
                step={key === 'leading' ? 0.05 : 1}
                onChange={(n) => apply(key, n)}
              />
            ))}
          </div>
          <Choice
            label="Раскраска"
            value={t.rule}
            options={[
              ['type', 'По типу'],
              ['subject', 'По дисциплине'],
              ['category', 'По категории'],
              ['location', 'По месту'],
              ['custom', 'Пользовательская'],
            ]}
            onChange={(v) => apply('rule', v)}
          />
          {t.rules.map((rule) => (
            <div key={rule.id}>
              <Field
                label="Содержит"
                value={rule.match}
                onChange={(match) =>
                  update('Правило', (s) => (theme(s).rules.find((a) => a.id === rule.id)!.match = match))
                }
              />
              <Color
                label="Цвет"
                value={rule.color}
                onChange={(color) =>
                  update('Правило', (s) => (theme(s).rules.find((a) => a.id === rule.id)!.color = color))
                }
              />
              <Button
                icon="trash-2"
                label="Удалить правило"
                onClick={() =>
                  update('Правило', (s) => (theme(s).rules = theme(s).rules.filter((a) => a.id !== rule.id)))
                }
              />
            </div>
          ))}
          <button
            className="wide"
            onClick={() =>
              update('Правило', (s) => theme(s).rules.push({ id: id(), match: '', color: '#F8B463' }))
            }
          >
            Добавить правило
          </button>
        </div>
      </div>
      <div className="actions">
        <Choice
          label="Пресет"
          value={p.scheduling.presets.find((a) => a.name === t.name)?.name ?? ''}
          options={[
            ['', 'Стандартный'],
            ...p.scheduling.presets
              .filter((a) => a.preset === s.preset)
              .map((a) => [a.name, a.name] as [string, string]),
          ]}
          onChange={(v) =>
            update(
              'Пресет',
              (s) =>
                (s.themes[s.preset] = structuredClone(
                  p.scheduling.presets.find((a) => a.name === v) ?? preset(s.preset, p),
                )),
            )
          }
        />
        <Field label="Название пресета" value={name} onChange={rename} />
        <button
          className="primary"
          onClick={() =>
            edit('Сохранение пресета', (p) => {
              const t = theme(activeSheet(p)!)
              t.name = name || 'Мой пресет'
              p.scheduling.presets = [
                ...p.scheduling.presets.filter((a) => a.name !== t.name),
                structuredClone(t),
              ]
            })
          }
        >
          Сохранить
        </button>
        <button onClick={() => update('Сброс', (s) => (s.themes[s.preset] = preset(s.preset, p)))}>
          Сбросить
        </button>
      </div>
    </>
  )
}
function ExportPanel({ s, p, v }: { s: Schedule; p: Project; v: ScheduleView }) {
  const [fmt, format] = useState('pdf'),
    [scope, range] = useState('shown'),
    [busy, working] = useState(false),
    [error, message] = useState('')
  const [groups, filter] = useState(v.groups)
  async function save() {
    working(true)
    try {
      const full = { ...v, groups: [], track: false }
      const items =
        scope === 'all'
          ? p.scheduling.sheets.map((s) => ({ s, v: { ...full, mode: 'table' as const } }))
          : [
              {
                s,
                v:
                  scope === 'shown'
                    ? v
                    : scope === 'groups'
                      ? { ...full, groups }
                      : scope === 'track'
                        ? { ...v, track: true }
                        : full,
              },
            ]
      const bytes =
        fmt === 'pdf'
          ? await makePDF(
              items.flatMap(({ s, v }) => pages(p, s, v)),
              p.name,
            )
          : makeXlsx(p, items)
      download(bytes as Uint8Array<ArrayBuffer>, (scope === 'all' ? p.name : s.name) + '.' + fmt)
      close()
    } catch (e) {
      message(String(e))
    } finally {
      working(false)
    }
  }
  return (
    <>
      <Choice
        label="Формат"
        value={fmt}
        options={[
          ['pdf', 'PDF · векторный документ'],
          ['xlsx', 'Excel · XLSX'],
        ]}
        onChange={format}
      />
      <Choice
        label="Область"
        value={scope}
        onChange={range}
        options={[
          ['shown', 'Текущее представление'],
          ['course', 'Весь курс'],
          ['groups', 'Выбранные группы'],
          ['track', 'Траектория'],
          ['all', 'Все расписания'],
        ]}
      />
      {scope === 'groups' && <Checks list={s.groups} selected={groups} onChange={filter} />}
      <Choice
        label="Ориентация"
        value={s.orientation}
        options={[
          ['landscape', 'Альбомная'],
          ['portrait', 'Книжная'],
        ]}
        onChange={(v) => update('Ориентация', (s) => (s.orientation = v as Schedule['orientation']))}
      />
      <div className="pair">
        <Numeric
          label="Ширина, pt"
          value={s.width}
          min={200}
          max={14400}
          onChange={(width) => update('Ширина', (s) => (s.width = width))}
        />
        <Numeric
          label="Высота, pt"
          value={s.height}
          min={200}
          max={14400}
          onChange={(height) => update('Высота', (s) => (s.height = height))}
        />
      </div>
      {fmt === 'pdf' && (
        <label className="check">
          <input
            type="checkbox"
            checked={!!s.fitPage}
            onChange={(e) => update('Размер страницы', (s) => (s.fitPage = e.target.checked))}
          />
          Вписать в заданный формат
        </label>
      )}
      {fmt === 'pdf' && (
        <label className="check">
          <input
            type="checkbox"
            checked={s.split}
            onChange={(e) => update('Разбиение страниц', (s) => (s.split = e.target.checked))}
          />
          Отдельная страница для каждого дня
        </label>
      )}
      {check(p, s, v).size > 0 && (
        <p className="warning">В расписании есть предупреждения. Экспорт доступен.</p>
      )}
      <button
        className="wide primary"
        disabled={busy || (scope === 'groups' && !groups.length)}
        onClick={save}
      >
        <Icon name="download" />
        {busy ? 'Подготовка…' : 'Скачать ' + fmt.toUpperCase()}
      </button>
      {error && <p className="warning">{error}</p>}
    </>
  )
}
function ImportPanel({ p, initial }: { p: Project; initial: boolean }) {
  const [tables, put] = useState<ImportPlan[]>([]),
    [index, select] = useState(0),
    [visual, mode] = useState(false),
    [error, message] = useState('')
  const current = tables[index]
  const [chosen, choose] = useState(0)
  const draft = current?.drafts[chosen]
  const change = (patch: Partial<Draft>) => {
    Object.assign(draft, patch)
    put([...tables])
  }
  return (
    <>
      <label className="upload">
        <Icon name="folder-open" />
        Выбрать XLSX
        <input
          type="file"
          accept=".xlsx"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            try {
              const sheets = readXlsx(new Uint8Array(await file.arrayBuffer()))
              put(sheets.map((t) => prepareImport(p, t)))
              select(0)
              choose(0)
              message('')
            } catch (e) {
              message(String(e))
            }
          }}
        />
      </label>
      {error && <p className="warning">{error}</p>}
      {current && (
        <>
          <div className="pair">
            <Choice
              label="Лист"
              value={String(index)}
              options={tables.map((a, i) => [String(i), a.table.name])}
              onChange={(n) => {
                select(+n)
                choose(0)
              }}
            />
            <Choice
              label="Импорт"
              value={visual ? 'source' : 'data'}
              options={[
                ['data', 'Структурированные занятия'],
                ['source', 'Исходная сетка и оформление'],
              ]}
              onChange={(v) => mode(v === 'source')}
            />
          </div>
          <p>
            {current.schedule.title} · {current.schedule.groups.length} групп · {current.schedule.days.length}{' '}
            дней · {current.drafts.length} записей
          </p>
          {visual ? (
            <div className="source-preview">
              {current.table.cells
                .filter((c) => c.text)
                .map((c) => (
                  <div key={c.id} style={{ background: c.style.background, color: c.style.color }}>
                    {c.text}
                  </div>
                ))}
            </div>
          ) : (
            <>
              <div className="import-panel">
                <div className="import-list">
                  {current.drafts.map((d, i) => (
                    <button key={i} className={i === chosen ? 'active' : ''} onClick={() => choose(i)}>
                      <small>
                        {d.address} · {interval(d)}
                      </small>
                      <span>{d.name}</span>
                      {!d.subject && !d.info && <small className="warning">Новая дисциплина</small>}
                    </button>
                  ))}
                </div>
                {draft && (
                  <div className="import-properties">
                    <p className="original">{draft.source}</p>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={draft.skip}
                        onChange={(e) => change({ skip: e.target.checked })}
                      />
                      Пропустить
                    </label>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={draft.info}
                        onChange={(e) => change({ info: e.target.checked })}
                      />
                      Информационная строка
                    </label>
                    <Choice
                      label="День недели"
                      value={draft.day}
                      options={options(current.schedule.days)}
                      onChange={(day) => change({ day })}
                    />
                    <div className="pair">
                      <Clock label="Начало" value={draft.start} onChange={(start) => change({ start })} />
                      <Clock label="Окончание" value={draft.end} onChange={(end) => change({ end })} />
                    </div>
                    <Field
                      label="Название"
                      value={draft.name}
                      onChange={(name) => change({ name, subject: '' })}
                    />
                    <Choice
                      label="Сопоставить с библиотекой"
                      value={draft.subject}
                      options={[['', 'Создать дисциплину'], ...options(listSubjects(p))]}
                      onChange={(subject) => change({ subject })}
                    />
                    <Field
                      label="Преподаватели"
                      value={draft.teachers}
                      onChange={(teachers) => change({ teachers })}
                    />
                    <div className="pair">
                      <Field label="Аудитория" value={draft.room} onChange={(room) => change({ room })} />
                      <Field
                        label="Корпус"
                        value={draft.building}
                        onChange={(building) => change({ building })}
                      />
                    </div>
                    <Field label="Кампус" value={draft.campus} onChange={(campus) => change({ campus })} />
                    <Field label="Блок" value={draft.block} onChange={(block) => change({ block })} />
                    <Choice
                      label="Тип"
                      value={draft.type}
                      options={options(current.schedule.types)}
                      onChange={(type) => change({ type })}
                    />
                    <Checks
                      list={current.schedule.groups}
                      selected={draft.groups}
                      onChange={(groups) => change({ groups })}
                    />
                  </div>
                )}
              </div>
              {!current.drafts.length && (
                <p>Записи не распознаны. Выберите исходную сетку для ручного редактирования.</p>
              )}
            </>
          )}
          <button
            className="wide primary"
            disabled={!visual && !current.drafts.length}
            onClick={() => {
              if (initial) {
                const project = createScheduleProject()
                const sheet = commitImport(project, current, visual)
                project.name = sheet.name
                open(project)
              } else edit('Импорт Excel', (p) => commitImport(p, current, visual))
              close()
            }}
          >
            Импортировать расписание
          </button>
        </>
      )}
    </>
  )
}
export function ImportProject() {
  const [project] = useState(createScheduleProject)
  return <ScheduleDialogs p={project} initial />
}
export function ScheduleDialogs({ p, initial = false }: { p: Project; initial?: boolean }) {
  const { dialog } = useEditor()
  const s = activeSheet(p),
    v = p.scheduling.view
  const [name, rename] = useState(''),
    [include, spread] = useState(false)
  const lessons = dialog === 'merge' && s && v.range ? eventsIn(s, v.range) : []
  const labels: Record<string, string> = {
    scheduleTheme: 'Оформление расписания',
    newSchedule: 'Новое расписание',
    scheduleSettings: 'Настройки расписания',
    scheduleExport: 'Экспорт расписания',
    importSchedule: 'Импорт XLSX',
    newGroup: 'Добавить группу',
    newBlock: 'Блок по выбору',
    timeGrid: 'Сетка времени',
    trajectory: 'Группы и траектория',
    issues: 'Проверка конфликтов',
    merge: 'Объединить ячейки',
    split: 'Разделение занятия',
    categories: 'Категории дисциплин',
  }
  if (!labels[dialog]) return null
  return (
    <div
      className="backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div role="dialog" aria-label={labels[dialog]} className={'modal ' + dialog}>
        <div className="modal-title">
          <h2>{labels[dialog]}</h2>
          <Button label="Закрыть" icon="x" onClick={close} />
        </div>
        {dialog === 'newSchedule' && (
          <>
            <button
              className="wide"
              onClick={() => {
                newSheet()
                close()
              }}
            >
              Стандартная сетка ВШПИ
            </button>
            <button
              className="wide"
              onClick={() => {
                newSheet(true)
                close()
              }}
            >
              Пустое расписание
            </button>
            <button className="wide" onClick={() => show('importSchedule')}>
              Импорт XLSX
            </button>
          </>
        )}
        {dialog === 'importSchedule' && <ImportPanel p={p} initial={initial} />}
        {s && (
          <>
            {dialog === 'scheduleSettings' && <ScheduleSettings s={s} />}
            {dialog === 'scheduleTheme' && <ThemeEditor s={s} p={p} />}
            {dialog === 'scheduleExport' && <ExportPanel s={s} p={p} v={v} />}
            {dialog === 'timeGrid' && <GridPanel s={s} />}
            {dialog === 'newGroup' && (
              <>
                <Field label="Название группы" value={name} onChange={rename} />
                <label className="check">
                  <input type="checkbox" checked={include} onChange={(e) => spread(e.target.checked)} />
                  Включить в общие занятия
                </label>
                <button
                  className="wide primary"
                  onClick={() => {
                    updateSchedule(
                      'Добавление группы',
                      (s, _p, v) =>
                        (v.selected = [addGroup(s, name || 'Группа ' + (s.groups.length + 1), include).id]),
                    )
                    close()
                  }}
                >
                  Добавить
                </button>
              </>
            )}
            {dialog === 'newBlock' && (
              <>
                <Field label="Название" value={name} onChange={rename} />
                <button
                  className="wide primary"
                  onClick={() => {
                    updateSchedule('Создание блока', (s, _p, v) => {
                      const b = {
                        id: id(),
                        name: name || 'АК №' + (s.blocks.length + 1),
                        count: 1,
                        options: [],
                        availability: {},
                      }
                      s.blocks.push(b)
                      v.selected = [b.id]
                    })
                    close()
                  }}
                >
                  Создать
                </button>
              </>
            )}
            {dialog === 'trajectory' && (
              <>
                <Checks list={s.groups} selected={v.groups} onChange={(groups) => scheduleView({ groups })} />
                <button className="wide" onClick={() => scheduleView({ groups: [], track: false })}>
                  Весь курс
                </button>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={v.track}
                    onChange={(e) => scheduleView({ track: e.target.checked })}
                  />
                  Индивидуальная траектория
                </label>
                {s.blocks.map((b) => (
                  <Section key={b.id} name={b.name + ' · ' + b.count + ' из ' + b.options.length}>
                    <Checks
                      list={b.options.map((id) => ({ id, name: find(p, id)?.name ?? 'Дисциплина' }))}
                      selected={v.choices}
                      onChange={(choices) => {
                        if (choices.filter((k) => b.options.includes(k)).length > b.count) {
                          alert('Можно выбрать не более ' + b.count)
                          return
                        }
                        scheduleView({ track: true, choices })
                      }}
                    />
                  </Section>
                ))}
              </>
            )}
            {dialog === 'issues' && (
              <>
                {check(p, s, v).size === 0 && <p>Конфликтов не найдено</p>}
                {[...check(p, s, v)].map(([key, warnings]) => (
                  <button
                    className="issue"
                    key={key}
                    onClick={() => {
                      scheduleView({ selected: [key], focus: key, mode: 'table' })
                      close()
                    }}
                  >
                    <strong>{subjectName(p, s.events.find((e) => e.id === key)!)}</strong>
                    <span>{warnings.join(' · ')}</span>
                  </button>
                ))}
              </>
            )}
            {dialog === 'merge' && v.range && (
              <>
                <p>
                  {lessons.length > 1
                    ? 'Общее занятие сохранит только первую запись. Чтобы сохранить все занятия, выберите визуальный блок.'
                    : 'Общее занятие займёт весь диапазон. Визуальное объединение сохранит состав занятий.'}
                </p>
                <button
                  className="wide"
                  onClick={() => {
                    if (
                      lessons.length < 2 ||
                      confirm(
                        'Заменить ' +
                          lessons.length +
                          ' занятий одной записью? Остальные занятия будут удалены.',
                      )
                    )
                      join('common')
                  }}
                >
                  Создать общее занятие
                </button>
                <button className="wide" onClick={() => join('visual')}>
                  {lessons.length > 1 ? 'Сохранить все занятия в одном блоке' : 'Визуальное объединение'}
                </button>
                <button className="wide" onClick={close}>
                  Отмена
                </button>
              </>
            )}
            {dialog === 'split' && (
              <>
                <button className="wide" onClick={() => split(false)}>
                  Сохранить связь между группами
                </button>
                <button className="wide" onClick={() => split(true)}>
                  Создать независимые занятия
                </button>
              </>
            )}
            {dialog === 'categories' && (
              <>
                <Field label="Название категории" value={name} onChange={rename} />
                <button
                  className="wide"
                  disabled={!name.trim()}
                  onClick={() => {
                    edit('Добавление категории', (p) =>
                      p.categories.push({ id: id(), name: name.trim(), color: '#5A5EE4' }),
                    )
                    rename('')
                  }}
                >
                  Добавить категорию
                </button>
              </>
            )}
            {dialog === 'categories' &&
              p.categories.map((c) => (
                <Color
                  key={c.id}
                  label={c.name}
                  value={c.color!}
                  onChange={(color) =>
                    edit('Категория', (p) => (p.categories.find((a) => a.id === c.id)!.color = color))
                  }
                />
              ))}
          </>
        )}
      </div>
    </div>
  )
}
