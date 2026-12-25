import { useState } from 'react'
import { id, type Style } from '../project.ts'
import { type ScheduleProject as Project, findSubject as find } from './model.ts'
import { Field, Numeric, Choice, Button, Icon, Color, Section } from '../controls.tsx'
import { set } from '../store.ts'
import { edit, updateSchedule, scheduleView } from './store.ts'
import {
  type Schedule,
  type ScheduleView,
  type ScheduleEvent,
  type ScheduleTheme,
  type Recurrence,
  interval,
  theme,
  time,
  minutes,
  periods,
  resources,
  teacherNames,
  roomFor,
  linkSubject,
  listSubjects,
  createSubject,
  slot,
  day,
  weekdays,
  setSlot,
  student,
} from './model.ts'
import { check, canSplit } from './logic.ts'
import {
  choose,
  addLesson,
  eraseSchedule,
  pasteEvents,
  joinRequest,
  requestSplit,
  join,
  split,
  regrid,
} from './actions.ts'
import { families, weights } from '../fonts.ts'

export function Clock({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (n: number) => void
}) {
  return (
    <label className="field">
      {label}
      <input
        type="time"
        aria-label={label}
        value={time(value)}
        onChange={(e) => {
          if (e.target.value) onChange(minutes(e.target.value))
        }}
      />
    </label>
  )
}
const options = (a: { name: string; id: string }[]): [string, string][] => a.map((x) => [x.id, x.name])
export function Checks({
  list,
  selected,
  onChange,
}: {
  list: { id: string; name: string }[]
  selected: string[]
  onChange: (keys: string[]) => void
}) {
  return (
    <>
      {list.map((a) => (
        <label key={a.id} className="check">
          <input
            type="checkbox"
            checked={selected.includes(a.id)}
            onChange={(e) =>
              onChange(e.target.checked ? [...selected, a.id] : selected.filter((k) => k !== a.id))
            }
          />
          {a.name}
        </label>
      ))}
    </>
  )
}
export function StylePanel({
  style,
  t,
  change,
}: {
  style: Partial<Style>
  t: ScheduleTheme
  change: (s: Partial<Style>) => void
}) {
  return (
    <Section name="Оформление" open={false}>
      {(
        [
          ['background', 'Фон', t.card],
          ['color', 'Текст', t.text],
          ['marker', 'Маркер', t.accent],
          ['border', 'Граница', t.line],
        ] as const
      ).map(([k, label, color]) => (
        <Color
          key={k}
          label={label}
          value={style[k] ?? color}
          onChange={(c) => change({ [k]: c })}
          reset={style[k] ? () => change({ [k]: undefined }) : undefined}
        />
      ))}
      <Choice
        label="Шрифт"
        value={style.family ?? t.family}
        options={families.map((f) => [f, f])}
        onChange={(family) => change({ family })}
      />
      <Choice
        label="Начертание"
        value={String(style.weight ?? t.weight)}
        options={weights.map((n) => [String(n), String(n)])}
        onChange={(n) => change({ weight: +n })}
      />
      <Choice
        label="Выравнивание"
        value={style.align ?? t.align}
        options={[
          ['left', 'Слева'],
          ['center', 'По центру'],
          ['right', 'Справа'],
        ]}
        onChange={(align) => change({ align })}
      />
      <div className="pair">
        {(
          [
            ['size', 'Размер', t.size, 5, 72],
            ['leading', 'Интервал', t.leading, 1, 4],
            ['stroke', 'Толщина', t.stroke, 0, 8],
            ['radius', 'Радиус', t.radius, 0, 40],
            ['padding', 'Отступ', t.pad, 0, 50],
          ] as const
        ).map(([k, label, value, min, max]) => (
          <Numeric
            key={k}
            label={label}
            min={min}
            max={max}
            step={k === 'leading' ? 0.05 : 1}
            value={style[k] ?? value}
            onChange={(n) => change({ [k]: n })}
          />
        ))}
      </div>
      <button
        className="wide"
        onClick={() =>
          change({
            background: undefined,
            color: undefined,
            marker: undefined,
            border: undefined,
            family: undefined,
            weight: undefined,
            align: undefined,
            size: undefined,
            leading: undefined,
            stroke: undefined,
            radius: undefined,
            padding: undefined,
          })
        }
      >
        Сбросить стиль
      </button>
    </Section>
  )
}
export function EventPanel({ s, p, v, e }: { s: Schedule; p: Project; v: ScheduleView; e: ScheduleEvent }) {
  const [query, search] = useState('')
  const block = s.blocks.find((b) => b.id === e.block)
  const d = s.days.find((d) => d.id === e.day)
  const room = roomFor(p, e)
  const items = listSubjects(p).filter(
    (a) => a.name.toLowerCase().replaceAll('\n', ' ').includes(query.toLowerCase()) || a.id === e.subject,
  )
  const update = (fn: (a: ScheduleEvent, p: Project, s: Schedule) => void) =>
    updateSchedule('Изменение занятия', (s, p) =>
      s.events.filter((a) => v.selected.includes(a.id)).forEach((a) => fn(a, p, s)),
    )
  const change = (patch: Partial<ScheduleEvent>) =>
    update((a, _p, s) => {
      Object.assign(a, patch)
      if ('start' in patch || 'end' in patch || 'day' in patch)
        a.slot =
          s.days.find((d) => d.id === a.day)?.slots.find((t) => t.start === a.start && t.end === a.end)?.id ??
          ''
    })
  const location = (patch: Partial<{ teachers: string; name: string; building: string; campus: string }>) =>
    update((a, p) => {
      const r = roomFor(p, a)
      resources(
        p,
        a,
        patch.teachers ?? teacherNames(p, a),
        patch.name ?? r?.name ?? '',
        patch.building ?? r?.building ?? '',
        patch.campus ?? r?.campus ?? '',
      )
    })
  const warnings = check(p, s, v).get(e.id)
  return (
    <>
      {warnings?.map((w, i) => (
        <div className="notice" key={i}>
          {w}
        </div>
      ))}
      <div className="actions">
        <Button icon="copy" label="Дублировать занятие" onClick={() => pasteEvents(true)} />
        <Button icon="trash-2" label="Удалить занятие" onClick={eraseSchedule} />
        <Button
          icon="library"
          label="Сохранить шаблон занятия"
          onClick={() =>
            edit('Шаблон занятия', (p) => p.scheduling.templates.push({ ...structuredClone(e), id: id() }))
          }
        />
        <Button
          icon="layers"
          label="Разделить занятие"
          disabled={!canSplit(s, e)}
          onClick={() => set({ dialog: 'split' })}
        />
      </div>
      <label className="field">
        Поиск дисциплины
        <input value={query} onChange={(e) => search(e.target.value)} />
      </label>
      <Choice
        label="Дисциплина"
        value={e.subject}
        options={[
          ['', 'Независимое занятие'],
          ...items.map((a) => [a.id, a.name.replaceAll('\n', ' ')] as [string, string]),
        ]}
        onChange={(k) => update((a, p, s) => linkSubject(p, s, a, k))}
      />

      <button
        className="wide"
        onClick={() =>
          update((a, p, s) =>
            linkSubject(p, s, a, createSubject(p, a.name || query || 'Новая дисциплина').id),
          )
        }
      >
        <Icon name="plus" />
        Создать дисциплину
      </button>
      {e.subject && find(p, e.subject) && (
        <>
          <Field
            label="Название дисциплины"
            value={find(p, e.subject)!.name}
            onChange={(name) => update((a, p) => (find(p, a.subject)!.name = name))}
          />
          <Choice
            label="Категория дисциплины"
            value={find(p, e.subject)!.category ?? ''}
            options={[['', 'Без категории'], ...options(p.categories)]}
            onChange={(category) => update((a, p) => (find(p, a.subject)!.category = category))}
          />
        </>
      )}
      <Field
        label={e.subject ? 'Название для показа' : 'Название занятия'}
        value={e.name}
        onChange={(name) => change({ name })}
      />
      <Choice
        label="Тип занятия"
        value={e.type}
        options={options(s.types)}
        onChange={(type) => change({ type })}
      />
      <Section name="Время">
        <Choice label="День" value={e.day} options={options(s.days)} onChange={(day) => change({ day })} />
        <Choice
          label="Интервал"
          value={e.slot}
          options={[
            ['', 'Свободное время'],
            ...(d?.slots ?? []).map((t) => [t.id, interval(t)] as [string, string]),
          ]}
          onChange={(slot) => {
            const t = d?.slots.find((a) => a.id === slot)
            change(t ? { slot, start: t.start, end: t.end } : { slot: '' })
          }}
        />
        <div className="pair">
          <Clock label="Начало" value={e.start} onChange={(start) => change({ start })} />
          <Clock label="Окончание" value={e.end} onChange={(end) => change({ end })} />
        </div>
        <Numeric
          label="Минут"
          value={e.end - e.start}
          min={1}
          max={1439 - e.start}
          onChange={(n) => change({ end: e.start + n })}
        />
        <Choice
          label="Периодичность"
          value={e.period}
          options={Object.entries(periods)}
          onChange={(period) => change({ period: period as Recurrence })}
        />
        {e.period === 'range' && (
          <div className="pair">
            {(['from', 'until'] as const).map((k) => (
              <label className="field" key={k}>
                {k === 'from' ? 'С' : 'По'}
                <input type="date" value={e[k]} onChange={(ev) => change({ [k]: ev.target.value })} />
              </label>
            ))}
          </div>
        )}
        {(e.period === 'once' || e.period === 'dates') && (
          <>
            <input
              type="date"
              aria-label="Дата занятия"
              value=""
              onChange={(ev) => {
                const date = ev.target.value
                if (!date) return
                const index = (new Date(date).getUTCDay() + 6) % 7
                change({
                  dates: e.period === 'once' ? [date] : [...new Set([...e.dates, date])],
                  day: s.days.find((d) => d.weekday === index)?.id ?? e.day,
                })
              }}
            />
            {e.dates.map((date) => (
              <button key={date} onClick={() => change({ dates: e.dates.filter((a) => a !== date) })}>
                {date}
                <Icon name="x" />
              </button>
            ))}
          </>
        )}
      </Section>
      <Section name="Группы и выбор">
        <Choice
          label="Блок по выбору"
          value={e.block}
          options={[['', 'Обязательное'], ...options(s.blocks)]}
          onChange={(block) =>
            update((a, p, s) => {
              a.block = block
              if (block) {
                const b = s.blocks.find((b) => b.id === block)!
                if (!a.subject) a.subject = createSubject(p, a.name || 'Новая дисциплина').id
                if (!b.options.includes(a.subject)) b.options.push(a.subject)
              } else {
                a.groups = [...new Set([...a.groups, ...a.available])]
                a.available = []
              }
            })
          }
        />
        {block && (
          <>
            <button className="wide" onClick={() => choose(block.id)}>
              {block.name} · {block.count} из {block.options.length}
            </button>
            <button
              className="wide"
              onClick={() => scheduleView({ highlight: v.highlight === block.id ? '' : block.id })}
            >
              {v.highlight === block.id ? 'Снять подсветку' : 'Выделить весь блок'}
            </button>
            <small>Доступно группам</small>
            <Checks list={s.groups} selected={e.available} onChange={(available) => change({ available })} />
          </>
        )}
        <small>Обязательное посещение</small>
        <Checks list={s.groups} selected={e.groups} onChange={(groups) => change({ groups })} />
        {s.groups.map(
          (g) =>
            g.subgroups.length > 0 && (
              <div key={g.id}>
                <small>{g.name}</small>
                <Checks
                  list={g.subgroups}
                  selected={e.subgroups}
                  onChange={(keys) =>
                    change({
                      subgroups: [
                        ...e.subgroups.filter((k) => !g.subgroups.some((q) => q.id === k)),
                        ...keys,
                      ],
                    })
                  }
                />
              </div>
            ),
        )}
      </Section>
      <Section name="Преподаватели и место">
        <Field
          label="Преподаватели"
          value={teacherNames(p, e)}
          onChange={(teachers) => location({ teachers })}
        />
        <Field label="Аудитория" value={room?.name ?? ''} onChange={(name) => location({ name })} />
        <Field label="Корпус" value={room?.building ?? ''} onChange={(building) => location({ building })} />
        <Field label="Кампус" value={room?.campus ?? ''} onChange={(campus) => location({ campus })} />
        <Choice
          label="Формат"
          value={e.format}
          options={[
            ['Очно', 'Очно'],
            ['Онлайн', 'Онлайн'],
            ['Гибридный', 'Гибридный'],
          ]}
          onChange={(format) => change({ format })}
        />
        <Field label="Комментарий" area value={e.comment} onChange={(comment) => change({ comment })} />
        {e.source && (
          <details>
            <summary>Исходная запись · {e.address}</summary>
            <p>{e.source}</p>
          </details>
        )}
      </Section>
      <StylePanel
        style={e.style}
        t={theme(s)}
        change={(style) => update((a) => Object.assign(a.style, style))}
      />
    </>
  )
}
export function GridPanel({ s }: { s: Schedule }) {
  const [days, setDays] = useState(s.days.map((d) => d.id))
  const [start, setStart] = useState(s.defaults.start)
  const [length, setLength] = useState(s.defaults.duration)
  const [gap, setGap] = useState(s.defaults.gap)
  const apply = () => {
    if (!days.length) return
    if (s.days.some((d) => days.includes(d.id) && start + (length + gap) * d.slots.length - gap > 1439)) {
      alert('Интервалы выходят за пределы суток')
      return
    }
    const update = confirm(
      'Изменить время занятий, привязанных к этим интервалам? Отмена сохранит прежнее время занятий.',
    )
    updateSchedule('Сетка времени', (s) => regrid(s, days, start, length, gap, update))
  }
  return (
    <>
      <Checks list={s.days} selected={days} onChange={setDays} />
      <Clock label="Начало дня" value={start} onChange={setStart} />
      <div className="pair">
        <Numeric label="Минут занятия" min={1} max={480} value={length} onChange={setLength} />
        <Numeric label="Перерыв" value={gap} onChange={setGap} />
      </div>
      <button className="wide" onClick={apply}>
        Применить к выбранным дням
      </button>
    </>
  )
}
export function ScheduleInspector({ p, s, v }: { p: Project; s: Schedule; v: ScheduleView }) {
  const key = v.selected[0],
    event = s.events.find((a) => a.id === key),
    g = s.groups.find((a) => a.id === key)
  const d = s.days.find((d) => d.id === key || d.slots.some((t) => t.id === key))
  const t = d?.slots.find((a) => a.id === key)
  const m = s.merges.find((a) => a.id === key),
    block = s.blocks.find((b) => b.id === key)
  const raw = s.source?.cells.find((a) => a.id === key)
  const themeData = theme(s)
  const update = (fn: (s: Schedule, p: Project, v: ScheduleView) => void) => updateSchedule('Свойства', fn)
  const changeTime = (start: number, end: number) => {
    if (end <= start) return alert('Окончание должно быть позже начала')
    const updateEvents =
      s.events.some((e) => e.slot === key) &&
      confirm('Перенести занятия вместе с интервалом? Отмена сохранит их текущее время.')
    update((s) =>
      setSlot(s, s.days.flatMap((d) => d.slots).find((t) => t.id === key)!, start, end, updateEvents),
    )
  }
  const changeStyle = (style: Partial<Style>) =>
    update((s, _p, v) => {
      for (const k of v.selected) {
        const item = [
          ...s.groups,
          ...s.days.flatMap((d) => d.slots),
          ...s.merges,
          ...(s.source?.cells ?? []),
        ].find((a) => a.id === k)
        if (item) Object.assign(item.style, style)
      }
    })
  const addTime = (day: string) =>
    update((s, _p, v) => {
      const d = s.days.find((d) => d.id === day)!
      const start = d.slots.length ? d.slots.at(-1)!.end + s.defaults.gap : s.defaults.start
      const minute = Math.min(start, 1439 - s.defaults.duration)
      const t = slot(minute, Math.min(1439, minute + s.defaults.duration))
      d.slots.push(t)
      v.selected = [t.id]
    })
  const header = event
    ? 'Занятие'
    : g
      ? 'Учебная группа'
      : t
        ? 'Интервал'
        : d
          ? 'День недели'
          : m
            ? 'Объединение'
            : raw
              ? 'Ячейка Excel'
              : block
                ? 'Блок по выбору'
                : v.range
                  ? 'Диапазон'
                  : 'Расписание'
  return (
    <aside className="right">
      <div className="heading">
        {v.selected.length > 1 ? 'Выделено · ' + v.selected.length : header}
        {key || v.range ? (
          <Button icon="x" label="Снять выделение" onClick={() => choose('')} />
        ) : (
          <Button
            icon="settings-2"
            label="Свойства расписания"
            onClick={() => set({ dialog: 'scheduleSettings' })}
          />
        )}
      </div>
      <div className="scroll" key={key}>
        {event ? (
          <EventPanel s={s} p={p} v={v} e={event} />
        ) : (
          <>
            {g && (
              <>
                <Field
                  label="Название группы"
                  value={g.name}
                  onChange={(name) => update((s) => (s.groups.find((a) => a.id === key)!.name = name))}
                />
                <Numeric
                  label="Ширина колонки"
                  value={g.width || themeData.column}
                  min={80}
                  max={900}
                  onChange={(width) =>
                    update((s) =>
                      s.groups.filter((a) => v.selected.includes(a.id)).forEach((a) => (a.width = width)),
                    )
                  }
                />
                <label className="check">
                  <input
                    type="checkbox"
                    checked={g.hidden}
                    onChange={(e) =>
                      update((s) =>
                        s.groups
                          .filter((a) => v.selected.includes(a.id))
                          .forEach((a) => (a.hidden = e.target.checked)),
                      )
                    }
                  />
                  Скрыть группу
                </label>
                <button
                  className="wide"
                  onClick={() =>
                    update((s, _p, v) => {
                      const a = student(g.name + ' — копия')
                      a.width = g.width
                      a.style = { ...g.style }
                      a.subgroups = g.subgroups.map((q) => ({ ...q, id: id() }))
                      s.groups.push(a)
                      v.selected = [a.id]
                    })
                  }
                >
                  Дублировать группу
                </button>
                <Section name="Подгруппы">
                  {g.subgroups.map((q) => (
                    <div key={q.id} className="actions">
                      <Field
                        label="Название"
                        value={q.name}
                        onChange={(name) =>
                          update(
                            (s) =>
                              (s.groups
                                .find((a) => a.id === key)!
                                .subgroups.find((a) => a.id === q.id)!.name = name),
                          )
                        }
                      />
                      <Button
                        icon="trash-2"
                        label="Удалить подгруппу"
                        onClick={() =>
                          update(
                            (s) =>
                              (s.groups.find((a) => a.id === key)!.subgroups = s.groups
                                .find((a) => a.id === key)!
                                .subgroups.filter((a) => a.id !== q.id)),
                          )
                        }
                      />
                    </div>
                  ))}
                  <button
                    className="wide"
                    onClick={() =>
                      update((s) =>
                        s.groups
                          .find((a) => a.id === key)!
                          .subgroups.push({ id: id(), name: 'Подгруппа ' + (g.subgroups.length + 1) }),
                      )
                    }
                  >
                    <Icon name="plus" />
                    Подгруппа
                  </button>
                </Section>
                <button className="wide" onClick={() => addLesson()}>
                  Добавить занятие
                </button>
              </>
            )}
            {d && (
              <>
                <Field
                  label="День"
                  value={d.name}
                  onChange={(name) => update((s) => (s.days.find((a) => a.id === d.id)!.name = name))}
                />
                <Choice
                  label="День недели"
                  value={String(d.weekday)}
                  options={weekdays.map((a, i) => [String(i), a])}
                  onChange={(n) => update((s) => (s.days.find((a) => a.id === d.id)!.weekday = +n))}
                />
                {t && (
                  <>
                    <div className="pair">
                      <Clock label="Начало" value={t.start} onChange={(n) => changeTime(n, t.end)} />
                      <Clock label="Окончание" value={t.end} onChange={(n) => changeTime(t.start, n)} />
                    </div>
                    <Numeric
                      label="Высота строки"
                      value={t.height || themeData.row}
                      min={12}
                      max={600}
                      onChange={(n) =>
                        update((s) => (s.days.flatMap((d) => d.slots).find((a) => a.id === key)!.height = n))
                      }
                    />
                    <button
                      className="wide"
                      onClick={() =>
                        addLesson('', { day: d.id, slot: t.id, groups: s.groups.map((g) => g.id) })
                      }
                    >
                      Добавить занятие
                    </button>
                  </>
                )}
                <button className="wide" onClick={() => addTime(d.id)}>
                  <Icon name="plus" />
                  Интервал
                </button>
              </>
            )}
            {m && (
              <>
                <Field
                  label="Текст"
                  area
                  value={m.text}
                  onChange={(text) => update((s) => (s.merges.find((a) => a.id === key)!.text = text))}
                />
                <button className="wide" onClick={() => split(false)}>
                  Разделить ячейки
                </button>
              </>
            )}
            {raw && (
              <>
                <Field
                  label="Текст ячейки"
                  area
                  value={raw.text}
                  onChange={(text) => update((s) => (s.source!.cells.find((a) => a.id === key)!.text = text))}
                />
                <Numeric
                  label="Ширина колонки"
                  min={20}
                  value={s.source!.widths[raw.c]}
                  onChange={(n) => update((s) => (s.source!.widths[raw.c] = n))}
                />
                <Numeric
                  label="Высота строки"
                  min={10}
                  value={s.source!.heights[raw.r]}
                  onChange={(n) => update((s) => (s.source!.heights[raw.r] = n))}
                />
              </>
            )}
            {block && (
              <>
                <Field
                  label="Название блока"
                  value={block.name}
                  onChange={(name) => update((s) => (s.blocks.find((b) => b.id === key)!.name = name))}
                />
                <Numeric
                  label="Выбрать"
                  value={block.count}
                  min={1}
                  max={Math.max(1, block.options.length)}
                  onChange={(count) => update((s) => (s.blocks.find((b) => b.id === key)!.count = count))}
                />
                <Choice
                  label="Добавить вариант"
                  value=""
                  options={[
                    ['', 'Дисциплина'],
                    ...options(listSubjects(p).filter((a) => !block.options.includes(a.id))),
                  ]}
                  onChange={(k) => {
                    if (k) update((s) => s.blocks.find((b) => b.id === key)!.options.push(k))
                  }}
                />
                {block.options.map((k) => (
                  <Section key={k} name={find(p, k)?.name ?? 'Дисциплина'} open={false}>
                    <Checks
                      list={s.groups}
                      selected={block.availability[k] ?? []}
                      onChange={(keys) =>
                        update((s) => (s.blocks.find((b) => b.id === key)!.availability[k] = keys))
                      }
                    />
                    <button
                      className="wide"
                      onClick={() => {
                        addLesson(k, undefined, undefined, block.id)
                      }}
                    >
                      Добавить занятие
                    </button>
                  </Section>
                ))}
              </>
            )}
            {v.range && (
              <>
                <p>
                  {v.range.source
                    ? v.range.source.rows + ' × ' + v.range.source.cols
                    : v.range.groups.length + ' групп · ' + v.range.slots.length + ' интервалов'}
                </p>
                <button className="wide" onClick={joinRequest}>
                  Объединить · Ctrl+M
                </button>
                {!v.range.source && (
                  <>
                    <button className="wide" onClick={() => join('visual')}>
                      Объединить без изменения занятий
                    </button>
                    <button className="wide" onClick={() => join('info')}>
                      Информационная строка
                    </button>
                    <button className="wide" onClick={() => join('divider')}>
                      Разделитель
                    </button>
                    <button className="wide" onClick={() => addLesson()}>
                      Занятие в диапазоне
                    </button>
                    <Color
                      label="Цвет ячейки"
                      value={themeData.empty}
                      onChange={(background) =>
                        update((s, _p, v) => {
                          s.merges.push({
                            ...v.range!,
                            id: id(),
                            text: '',
                            kind: 'cell',
                            style: { background },
                          })
                          v.range = undefined
                        })
                      }
                    />
                  </>
                )}
              </>
            )}
            {raw && raw.rows * raw.cols > 1 && (
              <button className="wide" onClick={requestSplit}>
                Разделить ячейки
              </button>
            )}
            {key && (
              <button className="wide" onClick={eraseSchedule}>
                <Icon name="trash-2" />
                Удалить
              </button>
            )}
            {(t || g || m || raw) && (
              <StylePanel style={(t ?? g ?? m ?? raw)!.style} t={themeData} change={changeStyle} />
            )}
            {!key && !v.range && (
              <>
                <Field
                  label="Название расписания"
                  value={s.name}
                  onChange={(name) => update((s) => (s.name = name))}
                />
                <Field
                  label="Заголовок"
                  value={s.title}
                  onChange={(title) => update((s) => (s.title = title))}
                />
                <Field
                  label="Примечание"
                  area
                  value={s.note}
                  onChange={(note) => update((s) => (s.note = note))}
                />
                <button className="wide" onClick={() => set({ dialog: 'scheduleTheme' })}>
                  <Icon name="palette" />
                  {themeData.name}
                </button>
                <Section name="Дни и часы">
                  {s.days.map((d) => (
                    <details key={d.id}>
                      <summary>
                        {d.name}
                        <Icon name="chevron-down" />
                      </summary>
                      <button className="wide" onClick={() => choose(d.id)}>
                        Свойства дня
                      </button>
                      {d.slots.map((t) => (
                        <button className="wide" key={t.id} onClick={() => choose(t.id)}>
                          {interval(t)}
                        </button>
                      ))}
                      <button className="wide" onClick={() => addTime(d.id)}>
                        Добавить интервал
                      </button>
                    </details>
                  ))}
                  <button
                    className="wide"
                    onClick={() =>
                      update((s, _p, v) => {
                        const index = weekdays.findIndex((_, i) => !s.days.some((d) => d.weekday === i))
                        const d = day(index < 0 ? s.days.length : index)
                        s.days.push(d)
                        v.selected = [d.id]
                      })
                    }
                  >
                    <Icon name="plus" />
                    День
                  </button>
                  <button className="wide" onClick={() => set({ dialog: 'timeGrid' })}>
                    Изменить сетку
                  </button>
                </Section>
                <Section name="Типы занятий" open={false}>
                  {s.types.map((a) => (
                    <div key={a.id}>
                      <Field
                        label="Тип"
                        value={a.name}
                        onChange={(name) => update((s) => (s.types.find((t) => t.id === a.id)!.name = name))}
                      />
                      <Color
                        label="Цвет"
                        value={a.color}
                        onChange={(color) =>
                          update((s) => (s.types.find((t) => t.id === a.id)!.color = color))
                        }
                      />
                      {s.types.length > 1 && (
                        <Button
                          icon="trash-2"
                          label={'Удалить тип ' + a.name}
                          onClick={() => {
                            if (
                              s.events.some((e) => e.type === a.id) &&
                              !confirm('Назначить занятиям первый оставшийся тип?')
                            )
                              return
                            update((s) => {
                              s.types = s.types.filter((t) => t.id !== a.id)
                              for (const e of s.events) if (e.type === a.id) e.type = s.types[0].id
                            })
                          }}
                        />
                      )}
                    </div>
                  ))}
                  <button
                    className="wide"
                    onClick={() =>
                      update((s) => s.types.push({ id: id(), name: 'Новый тип', color: '#CCFFFF' }))
                    }
                  >
                    Новый тип
                  </button>
                </Section>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  )
}
