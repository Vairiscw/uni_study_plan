import React, { useState, useRef, useEffect } from 'react'
import { Drawing } from '../Drawing.tsx'
import {
  type Schedule,
  type ScheduleView,
  type Day,
  type TimeSlot,
  theme,
  interval,
  time,
  subjectName,
} from './model.ts'
import { type ScheduleScene, type DrawCell } from './grid.ts'
import type { ScheduleProject as Project } from './model.ts'
import { type Box } from '../scene.ts'
import { moveEvents } from './logic.ts'
import {
  choose,
  addLesson,
  joinRequest,
  join,
  eraseSchedule,
  pasteEvents,
  copyEvents,
  requestSplit,
} from './actions.ts'
import { set } from '../store.ts'
import { scheduleView, updateSchedule } from './store.ts'

type Spot = { day: Day; slot: TimeSlot; group: string; r: number; c: number }
type Menu = { x: number; y: number; key: string }
const style = (b: Box) => ({ left: b.x, top: b.y, width: b.w, height: b.h })
const selectedRange = (scene: ScheduleScene, from: Spot, to: Spot) => {
  const { rows, columns } = scene.grid
  const list = rows.filter(
    (a) => a.day.id === from.day.id && a.r >= Math.min(from.r, to.r) && a.r <= Math.max(from.r, to.r),
  )
  const groups = columns.slice(Math.min(from.c, to.c), Math.max(from.c, to.c) + 1)
  return {
    day: from.day.id,
    groups: groups.map((a) => a.id),
    slots: list.map((a) => a.slot.id),
    start: list[0].slot.start,
    end: list.at(-1)!.slot.end,
  }
}
export function ScheduleCanvas({
  p,
  s,
  v,
  scene,
  print,
}: {
  p: Project
  s: Schedule
  v: ScheduleView
  scene: ScheduleScene
  print: ScheduleScene[]
}) {
  const [menu, show] = useState<Menu>()
  const [draft, change] = useState<{ key: string; text: string; box: Box }>()
  const [hover, hoverTo] = useState<Spot>()
  const [dragging, drag] = useState('')
  const [space, hold] = useState(false)
  const [scroll, setScroll] = useState({ x: 0, y: 0 })
  const viewport = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  const anchor = useRef<Spot | undefined>(undefined)
  const { grid } = scene
  const zoom = v.zoom || Math.min(1, (viewport.current?.clientWidth ?? 900) / (scene.width + 36))
  const focus = v.focus
  const preview = p.preview
  const t = theme(s)
  useEffect(() => {
    const view = viewport.current!
    if (focus) {
      const item = scene.draw.find((a) => a.cell.events?.includes(focus) || a.cell.id === focus)
      if (item)
        view.scrollTo({
          left: item.x * zoom - view.clientWidth / 2,
          top: item.y * zoom - view.clientHeight / 2,
        })
      scheduleView({ focus: '' })
    }
  }, [focus])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.code === 'Space' &&
        !(
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement
        )
      ) {
        e.preventDefault()
        hold(true)
      }
    }
    const up = () => hold(false)
    const close = () => show(undefined)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', up)
    window.addEventListener('click', close)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', up)
      window.removeEventListener('click', close)
    }
  }, [])
  function spot(e: { clientX: number; clientY: number }) {
    const rect = paper.current!.getBoundingClientRect()
    const x = (e.clientX - rect.left) / zoom - scene.left,
      y = (e.clientY - rect.top) / zoom - scene.top
    let height = 0,
      width = 0
    const r = grid.heights.findIndex((h) => {
      height += h
      return y < height
    })
    const c = grid.widths.findIndex((w) => {
      width += w
      return x < width
    })
    const row = grid.rows.find((a) => a.r === r)
    const group = Math.floor((c - 2) / grid.lanes)
    if (!row || !grid.columns[group]) return
    return { day: row.day, slot: row.slot, group: grid.columns[group].id, r, c: group }
  }
  const rawSpot = (e: { clientX: number; clientY: number }) => {
    const rect = paper.current!.getBoundingClientRect()
    const x = (e.clientX - rect.x) / zoom - scene.left,
      y = (e.clientY - rect.y) / zoom - scene.top
    return scene.draw.find(
      (item) =>
        item.x - scene.left <= x &&
        item.y - scene.top <= y &&
        item.x + item.w - scene.left > x &&
        item.y + item.h - scene.top > y,
    )?.cell
  }
  const rawRange = (
    a: NonNullable<ReturnType<typeof rawSpot>>,
    b: NonNullable<ReturnType<typeof rawSpot>>,
  ) => {
    const r = Math.min(a.r, b.r),
      c = Math.min(a.c, b.c)
    const source = {
      r,
      c,
      rows: Math.max(a.r + a.rows, b.r + b.rows) - r,
      cols: Math.max(a.c + a.cols, b.c + b.cols) - c,
    }
    scheduleView({ selected: [], range: { day: '', groups: [], slots: [], source } })
  }
  const open = (key: string, box: Box) => {
    const event = s.events.find((e) => e.id === key),
      cell = s.source?.cells.find((c) => c.id === key)
    const name = event
      ? subjectName(p, event)
      : (s.groups.find((g) => g.id === key)?.name ??
        s.days.find((d) => d.id === key)?.name ??
        s.merges.find((m) => m.id === key)?.text ??
        cell?.text)
    if (name != null) change({ key, text: name, box })
  }
  function commit() {
    if (!draft) return
    updateSchedule('Изменение текста', (s, _p, _v) => {
      const a = s.events.find((e) => e.id === draft.key)
      const g = s.groups.find((g) => g.id === draft.key),
        d = s.days.find((d) => d.id === draft.key)
      const m = s.merges.find((m) => m.id === draft.key),
        c = s.source?.cells.find((c) => c.id === draft.key)
      if (a && draft.text !== subjectName(_p, a)) a.name = draft.text
      if (g) g.name = draft.text
      if (d) d.name = draft.text
      if (m) m.text = draft.text
      if (c) c.text = draft.text
    })
    change(undefined)
  }
  function gesture(e: React.PointerEvent, key: string, edge?: 'start' | 'end') {
    if (e.button !== 0 || space) return
    e.preventDefault()
    const start = spot(e)
    const raw = v.mode === 'source' ? rawSpot(e) : undefined
    const selecting = v.selecting || e.shiftKey || !key
    const startCell =
      v.selecting && v.range && anchor.current && anchor.current.day.id === start?.day.id
        ? anchor.current
        : start
    const x = e.clientX,
      y = e.clientY
    const event = s.events.find((a) => a.id === key)
    const keys = v.selected.includes(key) ? [key, ...v.selected.filter((k) => k !== key)] : [key]
    let moved = false,
      over: Spot | undefined
    const minutesDelta = (ev: PointerEvent) => {
      const row = start ?? grid.rows.find((row) => row.day.id === event?.day)
      return row
        ? Math.round((((ev.clientY - y) / zoom) * (row.slot.end - row.slot.start)) / grid.heights[row.r])
        : 0
    }
    const handle = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x, ev.clientY - y) < 4) return
      moved = true
      over = spot(ev)
      if (edge && event) {
        const dt = minutesDelta(ev)
        const n = Math.max(0, Math.min(1439, event[edge] + dt))
        drag(time(n))
        return
      }
      if (raw) {
        const next = rawSpot(ev)
        if (next) rawRange(raw, next)
        return
      }
      if (start && over && selecting) {
        const target =
          over.day.id === start.day.id
            ? over
            : {
                ...over,
                day: start.day,
                r:
                  over.r > start.r
                    ? grid.rows.filter((row) => row.day.id === start.day.id).at(-1)!.r
                    : grid.rows.find((row) => row.day.id === start.day.id)!.r,
              }
        anchor.current = start
        scheduleView({ range: selectedRange(scene, start, target), selected: [] })
      }
      if (event && over && !selecting) {
        hoverTo(over)
        drag(over.day.name + ' · ' + interval(over.slot))
      }
    }
    const finish = (ev: PointerEvent) => {
      document.removeEventListener('pointermove', handle)
      document.removeEventListener('pointerup', finish)
      document.removeEventListener('pointercancel', finish)
      hoverTo(undefined)
      drag('')
      if (ev.type === 'pointercancel') return
      if (edge && event && moved) {
        const dt = minutesDelta(ev)
        updateSchedule('Длительность', (s) => {
          const a = s.events.find((a) => a.id === key)!
          a[edge] = Math.max(
            edge === 'end' ? a.start + 1 : 0,
            Math.min(edge === 'start' ? a.end - 1 : 1439, a[edge] + dt),
          )
          a.slot = ''
        })
      } else if (moved && event && over && start && !selecting) {
        updateSchedule('Перемещение занятий', (s, _p, v) => {
          moveEvents(s, keys, start.group, over!.day.id, over!.slot, over!.group)
          v.selected = keys
        })
      } else if (!moved) {
        if (raw && v.selecting) {
          const first = v.range?.source
            ? s.source?.cells.find((c) => c.r === v.range!.source!.r && c.c === v.range!.source!.c)
            : undefined
          rawRange(first ?? raw, raw)
        } else if (start && (!key || v.selecting)) {
          anchor.current = startCell
          scheduleView({ range: selectedRange(scene, startCell ?? start, start), selected: [] })
        } else if (key && !v.selecting) choose(key, e.shiftKey)
      }
    }
    document.addEventListener('pointermove', handle)
    document.addEventListener('pointerup', finish)
    document.addEventListener('pointercancel', finish)
  }
  function pan(e: React.PointerEvent) {
    if (!space && e.button !== 1) return
    const el = viewport.current!,
      x = e.clientX + el.scrollLeft,
      y = e.clientY + el.scrollTop
    const move = (ev: PointerEvent) => el.scrollTo(x - ev.clientX, y - ev.clientY)
    document.addEventListener('pointermove', move)
    document.addEventListener('pointerup', () => document.removeEventListener('pointermove', move), {
      once: true,
    })
  }
  const event = s.events.find((a) => a.id === v.selected[0])
  const linked = event?.subject || v.highlight
  const highlights = event
    ? grid.events
        .filter(
          (a) =>
            (a.subject && a.subject === event.subject) ||
            (event.block && v.highlight === event.block && a.block === event.block),
        )
        .map((a) => a.id)
    : linked
      ? grid.events.filter((a) => a.subject === linked || a.block === linked).map((a) => a.id)
      : []
  function target(item: DrawCell, i: number) {
    const { cell: c } = item
    const range = v.range
    const chosen = range?.source
      ? c.r < range.source.r + range.source.rows &&
        c.r + c.rows > range.source.r &&
        c.c < range.source.c + range.source.cols &&
        c.c + c.cols > range.source.c
      : range &&
        range.day === c.day &&
        range.slots.includes(c.slot!) &&
        range.groups.some((k) => c.groups?.includes(k))
    const active = v.selected.includes(c.id!) || c.events?.some((k) => v.selected.includes(k))
    const warning = c.events?.flatMap((k) => grid.warnings.get(k) ?? []) ?? []
    const highlight = c.events?.some((k) => highlights.includes(k))
    const drop =
      hover && c.day === hover.day.id && c.slot === hover.slot.id && c.groups?.includes(hover.group)
    const key = c.id ?? ''
    const cellEvent = c.kind === 'lesson'
    const group = c.kind === 'group'
    const context = (e: React.MouseEvent, selected: string) => {
      e.preventDefault()
      if (selected && !v.selected.includes(selected) && !chosen) choose(selected)
      if (!selected && !chosen) {
        const a = spot(e)
        if (a) scheduleView({ range: selectedRange(scene, a, a), selected: [] })
      }
      show({ x: e.clientX, y: e.clientY, key: chosen ? '' : selected })
    }
    const double = (e: React.MouseEvent, k: string, box: Box) => {
      e.stopPropagation()
      if (v.selecting) return
      if (c.kind === 'empty') {
        const a = spot(e)
        if (a)
          addLesson('', {
            day: a.day.id,
            slot: a.slot.id,
            groups: [a.group],
            start: a.slot.start,
            end: a.slot.end,
          })
      } else if (c.kind === 'time') {
        choose(key)
      } else if (['title', 'note', 'legend', 'header'].includes(c.kind ?? ''))
        set({ dialog: 'scheduleSettings' })
      else if (k) open(k, box)
    }
    const className = [
      'slot-hit',
      chosen || active ? 'marked' : '',
      drop ? 'drop' : '',
      highlight ? 'highlight' : '',
      warning.length ? 'conflict' : '',
    ].join(' ')
    return (
      <div
        key={i}
        data-lesson={c.events?.join(',')}
        data-cell-kind={c.kind}
        data-cell-id={c.id}
        data-slot={c.slot}
        data-groups={c.groups?.join(',')}
        className={className}
        style={style(item)}
        title={warning.join('\n') || c.text}
        draggable={group}
        onDragStart={(e) => {
          if (group) e.dataTransfer.setData('group', key)
        }}
        onPointerDown={(e) => {
          if (!group) gesture(e, key)
        }}
        onClick={(e) => {
          if (group && !v.selecting) choose(key, e.shiftKey)
        }}
        onDoubleClick={(e) => double(e, key, item)}
        onContextMenu={(e) => context(e, key)}
        onDragOver={(e) => {
          e.preventDefault()
          hoverTo(spot(e))
        }}
        onDragLeave={() => hoverTo(undefined)}
        onDrop={(e) => {
          e.preventDefault()
          hoverTo(undefined)
          const g = e.dataTransfer.getData('group')
          if (group && g)
            updateSchedule('Порядок групп', (s) => {
              const from = s.groups.findIndex((a) => a.id === g),
                to = s.groups.findIndex((a) => a.id === key)
              if (from >= 0 && to >= 0) s.groups.splice(to, 0, ...s.groups.splice(from, 1))
            })
          const subject = e.dataTransfer.getData('subject')
          const template = p.scheduling.templates.find((a) => a.id === e.dataTransfer.getData('template'))
          const a = spot(e)
          if (a && (subject || template))
            addLesson(
              subject || template!.subject,
              { day: a.day.id, slot: a.slot.id, groups: [a.group], start: a.slot.start, end: a.slot.end },
              template,
            )
        }}
      >
        {warning.length > 0 && <span className="alert-mark">!</span>}
        {!v.selecting && c.kind === 'visual' && !!c.events?.length && (
          <button
            className="merged-badge"
            title="Свойства объединения"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => choose(key)}
          >
            Блок
          </button>
        )}
        {item.parts.map(({ id, box }) => (
          <div
            key={id}
            className={'part-hit' + (v.selected.includes(id) ? ' marked' : '')}
            style={{ left: 0, top: box.y - item.y, width: box.w, height: box.h }}
            onPointerDown={(e) => {
              e.stopPropagation()
              gesture(e, id)
            }}
            onDoubleClick={(e) => double(e, id, box)}
            onContextMenu={(e) => {
              e.stopPropagation()
              context(e, id)
            }}
          />
        ))}
        {grid.timeline &&
          !v.selecting &&
          cellEvent &&
          active &&
          (['start', 'end'] as const).map((edge) => (
            <div
              key={edge}
              className={'resize ' + edge}
              title={edge === 'start' ? 'Изменить начало' : 'Изменить конец'}
              onPointerDown={(e) => {
                e.stopPropagation()
                gesture(e, key, edge)
              }}
            />
          ))}
      </div>
    )
  }
  const draw = (scene: ScheduleScene) => (
    <svg width={scene.width} height={scene.height} viewBox={'0 0 ' + scene.width + ' ' + scene.height}>
      <Drawing scene={scene} />
    </svg>
  )
  return (
    <div
      className={'schedule-viewport' + (space ? ' pan' : '') + (v.selecting ? ' selecting' : '')}
      ref={viewport}
      onScroll={(e) =>
        setScroll({
          x: Math.max(0, e.currentTarget.scrollLeft - 18),
          y: Math.max(0, e.currentTarget.scrollTop - 18),
        })
      }
      onPointerDown={pan}
      onWheel={(e) => {
        if (e.ctrlKey) {
          e.preventDefault()
          scheduleView({ zoom: Math.max(0.2, Math.min(3, zoom * (e.deltaY > 0 ? 0.9 : 1.1))) })
        }
      }}
    >
      {preview ? (
        print.map((page, i) => (
          <div
            className="schedule-paper"
            key={i}
            style={{ width: page.width * zoom, height: page.height * zoom }}
          >
            <div style={{ transform: 'scale(' + zoom + ')', transformOrigin: 'top left' }}>{draw(page)}</div>
          </div>
        ))
      ) : (
        <div
          className="schedule-paper"
          ref={paper}
          style={{ width: scene.width * zoom, height: scene.height * zoom }}
        >
          <div
            style={{
              width: scene.width,
              height: scene.height,
              transform: 'scale(' + zoom + ')',
              transformOrigin: 'top left',
            }}
          >
            {draw(scene)}
            {!space && scene.draw.map(target)}
            {!space &&
              v.range &&
              !v.range.source &&
              (() => {
                const rows = grid.rows.filter(
                  (row) => row.day.id === v.range!.day && v.range!.slots.includes(row.slot.id),
                )
                const cols = grid.columns
                  .map((g, i) => (v.range!.groups.includes(g.id) ? i : -1))
                  .filter((i) => i >= 0)
                if (!rows.length || !cols.length) return null
                const x = (i: number) =>
                  scene.left + grid.widths.slice(0, 2 + i * grid.lanes).reduce((a, b) => a + b, 0)
                const y = (i: number) => scene.top + grid.heights.slice(0, i).reduce((a, b) => a + b, 0)
                return (
                  <div
                    className="range-outline"
                    style={{
                      left: x(cols[0]),
                      top: y(rows[0].r),
                      width: x(cols.at(-1)! + 1) - x(cols[0]),
                      height: y(rows.at(-1)!.r + 1) - y(rows[0].r),
                    }}
                  />
                )
              })()}
            {draft && (
              <textarea
                aria-label="Текст ячейки"
                className="inline"
                autoFocus
                value={draft.text}
                style={{
                  ...style(draft.box),
                  width: Math.max(200, draft.box.w),
                  height: Math.max(80, draft.box.h),
                }}
                onChange={(e) => change({ ...draft, text: e.target.value })}
                onBlur={commit}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') change(undefined)
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    e.currentTarget.blur()
                  }
                }}
              />
            )}
          </div>
          {!space && !draft && scroll.y > 0 && (
            <div
              className="sticky-head"
              style={{
                top: scroll.y,
                height: (scene.top + scene.head) * zoom,
                width: scene.width * zoom,
                background: t.page,
              }}
            >
              <svg
                width={scene.width * zoom}
                height={scene.height * zoom}
                viewBox={'0 0 ' + scene.width + ' ' + scene.height}
              >
                <Drawing scene={scene} />
              </svg>
            </div>
          )}
          {!space && !draft && scroll.x > 0 && (
            <div
              className="sticky-time"
              style={{
                left: scroll.x,
                width: (scene.left + grid.widths[0] + grid.widths[1]) * zoom,
                height: scene.height * zoom,
              }}
            >
              <svg
                width={scene.width * zoom}
                height={scene.height * zoom}
                viewBox={'0 0 ' + scene.width + ' ' + scene.height}
              >
                <Drawing scene={scene} />
              </svg>
            </div>
          )}
        </div>
      )}
      {dragging && <div className="drag-info">{dragging}</div>}
      {menu && (
        <div
          className="context"
          style={{ left: Math.min(innerWidth - 225, menu.x), top: Math.min(innerHeight - 280, menu.y) }}
        >
          {v.range && (
            <>
              {!v.range.source && <button onClick={() => addLesson()}>Добавить занятие</button>}
              <button onClick={joinRequest}>
                Объединить <small>Ctrl+M</small>
              </button>
              {!v.range.source && <button onClick={() => join('info')}>Информационная строка</button>}
            </>
          )}
          {menu.key && (
            <>
              <button onClick={copyEvents}>Копировать</button>
              <button onClick={() => pasteEvents(true)}>Дублировать</button>
              <button onClick={requestSplit}>Разделить</button>
              <button onClick={eraseSchedule}>Удалить</button>
            </>
          )}
          <button onClick={() => pasteEvents()}>Вставить</button>
        </div>
      )}
    </div>
  )
}
