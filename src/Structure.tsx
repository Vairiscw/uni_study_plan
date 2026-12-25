import React, { useState } from 'react'
import {
  type Item,
  type Kind,
  type Project,
  types,
  make,
  current,
  group,
  find,
  semester,
  walk,
  linked,
  semesters,
  container,
  canPlace,
  parent,
  label,
} from './model.ts'
import { set } from './store.ts'
import { edit, view, select, jump } from './planStore.ts'
import { Button, Icon } from './controls.tsx'
import { startDrag } from './drag.ts'
import { remove } from './model.ts'

export const kinds: Kind[] = [
  'subject',
  'choice',
  'group',
  'optional',
  'history',
  'practice',
  'exam',
  'custom',
  'text',
  'logo',
  'decor',
  'legend',
]
export function add(kind: Kind, target?: string) {
  edit('Добавление · ' + types[kind], (p) => {
    const a = make(p, kind)
    const page = current(p)
    const selected = find(p, target ?? p.view.selected[0])
    if (kind === 'course') {
      a.name = p.courses.length + 1 + ' курс'
      p.courses.push(a)
    } else if (kind === 'semester') {
      const course =
        selected?.kind === 'course'
          ? selected
          : (p.courses.find(
              (c) => c.items!.includes(semester(p, selected?.id ?? '')!) || c.items!.includes(selected!),
            ) ?? p.courses.at(-1))
      if (!course) return
      a.name = semesters(p).length + 1 + ' семестр'
      course.items!.push(a)
    } else if (kind === 'category') {
      p.categories.push(a)
    } else if (['text', 'decor', 'logo', 'legend'].includes(kind)) {
      a.style = { x: 120, y: 200, width: kind === 'text' ? 800 : 540, height: kind === 'text' ? 60 : 200 }
      page.items.push(a)
    } else {
      const s =
        selected?.kind === 'semester' ? selected : (semester(p, selected?.id ?? '') ?? semesters(p)[0])
      const parentGroup = selected && parent(p, selected.id)
      const owner =
        selected && canPlace(a, selected)
          ? selected
          : parentGroup && canPlace(a, parentGroup)
            ? parentGroup
            : s
      if (!owner) return
      const list = owner.items!
      const index = selected ? list.indexOf(selected) : -1
      list.splice(index < 0 ? list.length : index + 1, 0, a)
      const toDetail = kind === 'optional' || (group(owner) && linked(owner))
      if (toDetail || page.mode !== 'plan') {
        p.view.page = p.pages.find((a) => a.mode === (toDetail ? 'detail' : 'plan'))?.id ?? p.view.page
      }
    }
    p.view.selected = [a.id]
  })
  set({ dialog: '' })
}
export function shift(key: string, offset: number) {
  edit('Изменение порядка', (p) => {
    const list = container(p, key)!
    const index = list.findIndex((a) => a.id === key)
    const next = index + offset
    if (next >= 0 && next < list.length) list.splice(next, 0, ...list.splice(index, 1))
  })
}
export function erase() {
  edit('Удаление', (p) => remove(p, p.view.selected))
}
export function Structure({ p }: { p: Project }) {
  const [tab, change] = useState('tree')
  const [search, query] = useState('')
  const [expanded, expand] = useState<string[]>(p.courses.map((c) => c.id))
  const [filter, category] = useState('')
  const page = current(p)
  const open = (key: string) =>
    expand(expanded.includes(key) ? expanded.filter((k) => k !== key) : [...expanded, key])
  function node(a: Item, depth = 0, flat = false): React.ReactNode {
    const c = p.categories.find((c) => c.id === a.category)
    const on = expanded.includes(a.id)
    const children = !flat && a.items
    const name = linked(a) ? label(a) : a.name
    return (
      <React.Fragment key={a.id}>
        <div
          className={'tree-row' + (p.view.selected.includes(a.id) ? ' selected' : '')}
          style={{ paddingLeft: 8 + depth * 14 }}
        >
          {children ? (
            <Button
              icon={on ? 'chevron-down' : 'chevron-right'}
              label={on ? 'Свернуть' : 'Развернуть'}
              onClick={() => open(a.id)}
            />
          ) : null}
          <button
            data-node={a.id}
            onClick={(e) => {
              if (!e.detail) select(a.id)
            }}
            onPointerDown={(e) => startDrag(e, a.id, tab === 'library')}
            title={name}
            onDoubleClick={() => jump(a.id)}
          >
            {a.kind === 'course' ? (
              <Icon name="book-open" size={15} />
            ) : a.kind === 'semester' ? (
              <Icon name="layout-grid" size={14} />
            ) : a.kind === 'category' || c ? (
              <i style={{ background: a.style.marker ?? c?.color ?? a.color }} />
            ) : (
              <Icon name={group(a) ? 'layers' : a.kind === 'logo' ? 'image' : 'type'} size={14} />
            )}
            <span>{name}</span>
            {a.kind === 'semester' && <small>{a.items!.length}</small>}
          </button>
          {a.kind === 'semester' && (
            <Button icon="plus" label="Добавить в семестр" onClick={() => add('subject', a.id)} />
          )}
        </div>
        {children && on && children.map((b) => node(b, depth + 1))}
      </React.Fragment>
    )
  }
  const all = walk(p.courses)
  const list =
    tab === 'library'
      ? [...p.library, ...all.filter((a) => ['subject', 'practice'].includes(a.kind))]
      : tab === 'cats'
        ? p.categories
        : all
  const filtered = list.filter(
    (a) =>
      a.name.replaceAll('\n', ' ').toLowerCase().includes(search.toLowerCase()) &&
      (!filter || a.category === filter),
  )
  return (
    <aside className="left">
      <div className="tabs">
        {(
          [
            ['tree', 'Структура'],
            ['library', 'Библиотека'],
            ['cats', 'Категории'],
          ] as const
        ).map(([id, title]) => (
          <button
            key={id}
            className={id === tab ? 'active' : ''}
            onClick={() => {
              change(id)
              query('')
              category('')
            }}
          >
            {title}
          </button>
        ))}
      </div>
      <div className="scroll">
        <div className="search">
          <Icon name="search" size={15} />
          <input
            placeholder="Поиск дисциплин"
            aria-label="Поиск дисциплин"
            value={search}
            onChange={(e) => query(e.target.value)}
          />
        </div>
        {tab === 'tree' && !search ? (
          <>
            <div className="heading">
              Страницы
              <Button icon="plus" label="Добавить страницу" onClick={() => set({ dialog: 'page' })} />
            </div>
            {p.pages.map((s, i) => (
              <button
                key={s.id}
                className={'page-row' + (s === page ? ' active' : '')}
                onClick={() => view({ page: s.id, selected: [] })}
              >
                <Icon name="file-text" size={15} />
                <span>{s.name}</span>
                <small>{i + 1}</small>
              </button>
            ))}
            <div className="heading">
              Курсы и семестры
              <Button icon="plus" label="Добавить курс" onClick={() => add('course')} />
            </div>
            {p.courses.map((a) => node(a))}
            <div className="heading">
              Блоки по выбору<small>{all.filter(linked).length}</small>
            </div>
            {all.filter(linked).map((a) => (
              <button className="block-row" key={a.id} onClick={() => jump(a.id)}>
                <i style={{ background: p.categories.find((c) => c.id === a.category)?.color ?? '#CCC' }} />
                <span>{label(a)}</span>
                <Icon name="arrow-right" size={13} />
              </button>
            ))}
            <div className="heading">Оформление</div>
            {page.items.map((a) => node(a))}
          </>
        ) : (
          <>
            {tab === 'library' && (
              <>
                <select
                  aria-label="Категория библиотеки"
                  value={filter}
                  onChange={(e) => category(e.target.value)}
                >
                  <option value="">Все категории</option>
                  {p.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <button
                  className="wide"
                  onClick={() =>
                    edit('Добавление в библиотеку', (p) => {
                      const a = make(p, 'subject')
                      p.library.push(a)
                      p.view.selected = [a.id]
                    })
                  }
                >
                  <Icon name="plus" />
                  Новая дисциплина
                </button>
              </>
            )}
            {tab === 'cats' && (
              <button className="wide" onClick={() => add('category')}>
                <Icon name="plus" />
                Новая категория
              </button>
            )}
            <div className="heading">
              {tab === 'cats' ? 'Легенда' : 'Результаты'}
              <small>{filtered.length}</small>
            </div>
            {filtered.map((a) => node(a, 0, true))}
          </>
        )}
      </div>
      <button className="add" onClick={() => set({ dialog: 'add' })}>
        <Icon name="plus" />
        Добавить элемент
        <Icon name="chevron-down" size={14} />
      </button>
    </aside>
  )
}
