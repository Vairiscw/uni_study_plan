import React, { useEffect, useRef, useState } from 'react'
import { type Scene, type Hit } from './scene.ts'
import { find, current, linked } from './model.ts'
import { set, useEditor } from './store.ts'
import { edit, select, view, planSession } from './planStore.ts'
import { startDrag } from './drag.ts'
import { Button, Icon } from './controls.tsx'

import { Drawing } from './Drawing.tsx'
interface Props {
  scenes: Scene[]
  setMenu: (menu: { x: number; y: number } | null) => void
}
export function Canvas({ scenes, setMenu }: Props) {
  const { focus } = useEditor()
  const p = planSession().project,
    v = p.view
  const wrapper = useRef<HTMLDivElement>(null)
  const [dimensions, size] = useState({ w: 800, h: 600 })
  const [space, hold] = useState(false)
  const [editing, change] = useState<{ hit: Hit; value: string; page: string } | null>(null)
  const page = current(p),
    active = scenes.find((s) => s.page.id === page.id)!
  const shown = v.all ? scenes : [active]
  const fit = Math.min((dimensions.w - 72) / p.width, (dimensions.h - 72) / active.height)
  const scale = v.zoom || Math.max(0.03, fit)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      size({ w: entry.contentRect.width, h: entry.contentRect.height }),
    )
    observer.observe(wrapper.current!)
    const down = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !e.repeat &&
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
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', up)
    return () => {
      observer.disconnect()
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', up)
    }
  }, [])
  useEffect(() => {
    const el = wrapper.current!
    if (focus) {
      const target = Array.from(el.querySelectorAll('[data-node]')).find(
        (el) => el.getAttribute('data-node') === focus,
      )
      target?.scrollIntoView({ block: 'center', inline: 'center' })
      set({ focus: '' })
    } else if (v.all)
      Array.from(el.querySelectorAll('[data-page]'))
        .find((el) => el.getAttribute('data-page') === page.id)
        ?.scrollIntoView({ block: 'center' })
    else el.scrollTo((el.scrollWidth - el.clientWidth) / 2, (el.scrollHeight - el.clientHeight) / 2)
  }, [page.id, scale, v.all, focus])
  function pan(e: React.PointerEvent) {
    if (!space && e.button !== 1) return
    e.preventDefault()
    const el = wrapper.current!
    const x = e.clientX + el.scrollLeft,
      y = e.clientY + el.scrollTop
    function move(e: PointerEvent) {
      el.scrollLeft = x - e.clientX
      el.scrollTop = y - e.clientY
    }
    document.addEventListener('pointermove', move)
    document.addEventListener('pointerup', () => document.removeEventListener('pointermove', move), {
      once: true,
    })
  }
  function zoom(mult: number) {
    view({ zoom: Math.min(3, Math.max(0.05, scale * mult)) })
  }
  function commit() {
    if (!editing) return
    edit('Изменение текста', (project) => {
      const a = find(project, editing.hit.id)!
      a.name = editing.value
      if (linked(a)) {
        delete a.detail
        delete a.summary
      }
    })
    change(null)
  }
  function box(hit: Hit, scene: Scene) {
    const a = find(p, hit.id)!
    const selected = v.selected.includes(hit.id)
    return (
      <rect
        key={hit.id + ':' + hit.y}
        data-node={hit.id}
        x={hit.x}
        y={hit.y}
        width={hit.w}
        height={hit.h}
        className={selected ? 'selected' : 'target'}
        vectorEffect="non-scaling-stroke"
        rx={Math.min(8, hit.h / 2)}
        onPointerDown={(e) => {
          if (space || e.button !== 0) return
          if (v.page !== scene.page.id) view({ page: scene.page.id })
          startDrag(e, hit.id)
        }}
        onDoubleClick={(e) => {
          e.stopPropagation()
          if (a.kind !== 'decor' && a.kind !== 'logo') change({ hit, value: a.name, page: scene.page.id })
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          if (!selected) select(hit.id)
          setMenu({ x: e.clientX, y: e.clientY })
        }}
      />
    )
  }
  return (
    <div className="work">
      <div className="pagebar">
        {p.pages.map((s) => (
          <button
            key={s.id}
            className={s.id === page.id ? 'active' : ''}
            onClick={() => view({ page: s.id, selected: [] })}
          >
            <Icon name="file-text" size={15} />
            {s.name}
          </button>
        ))}
        <Button icon="plus" label="Добавить страницу" onClick={() => set({ dialog: 'page' })} />
        <div className="spacer" />
        <Button
          icon="layers"
          label="Все страницы"
          className={v.all ? 'active' : ''}
          onClick={() => view({ all: !v.all })}
        />
        <Button icon="maximize" label="Вписать страницу" onClick={() => view({ zoom: 0 })} />
      </div>
      <div
        className={'viewport' + (space ? ' pan' : '')}
        ref={wrapper}
        onPointerDown={pan}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault()
            zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12)
          }
        }}
        onClick={(e) => {
          if ((e.target === e.currentTarget || (e.target as Element).classList.contains('stack')) && !space)
            select('')
        }}
      >
        <div
          className="stack"
          style={{ minWidth: Math.max(p.width * scale + 72, dimensions.w), minHeight: dimensions.h }}
        >
          {shown.map((scene) => (
            <div
              key={scene.page.id}
              className="paper"
              style={{ width: scene.width * scale, height: scene.height * scale }}
            >
              <svg
                data-page={scene.page.id}
                viewBox={`0 0 ${scene.width} ${scene.height}`}
                width="100%"
                height="100%"
                onPointerDown={(e) => {
                  if (!space && !v.preview && e.target === e.currentTarget) select('')
                }}
              >
                <g pointerEvents="none">
                  <Drawing scene={scene} />
                </g>
                {!v.preview && !space && [...scene.hits].reverse().map((hit) => box(hit, scene))}
              </svg>
              {editing && editing.page === scene.page.id && (
                <textarea
                  autoFocus
                  aria-label="Редактировать на холсте"
                  className="inline"
                  style={{
                    left: Math.min(editing.hit.x * scale, scene.width * scale - 200),
                    top: editing.hit.y * scale,
                    width: Math.max(200, editing.hit.w * scale),
                    height: Math.max(78, editing.hit.h * scale),
                  }}
                  value={editing.value}
                  onChange={(e) => change({ ...editing, value: e.target.value })}
                  onBlur={commit}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') change(null)
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      e.currentTarget.blur()
                    }
                  }}
                />
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="statusbar">
        <Icon name={space ? 'hand' : 'mouse-pointer-2'} size={15} />
        {v.preview
          ? 'Предпросмотр'
          : v.selected.length
            ? 'Выделено · ' + v.selected.length
            : 'Двойной щелчок для редактирования'}
        <div className="spacer" />
        {active.height > p.height && (
          <button className="warning" onClick={() => set({ dialog: 'settings' })}>
            Высота увеличена до {Math.ceil(active.height)} pt
          </button>
        )}
        <span>
          {p.width} × {Math.round(active.height)} pt
        </span>
        <div className="divider" />
        <Button icon="minus" label="Уменьшить" onClick={() => zoom(1 / 1.2)} />
        <button title="Масштаб по размеру окна" onClick={() => view({ zoom: 0 })}>
          {Math.round(scale * 100)}%
        </button>
        <Button icon="plus" label="Увеличить" onClick={() => zoom(1.2)} />
      </div>
    </div>
  )
}
