import { useState } from 'react'
import { type Project, type Theme, standard, current, types, newPage, semesters } from './model.ts'
import { useEditor, set } from './store.ts'
import { edit, planSession } from './planStore.ts'
import { Button, Icon, Choice, Numeric, Color, Field } from './controls.tsx'
import { add, kinds } from './Structure.tsx'
import { families, weights } from './fonts.ts'
import type { Scene } from './scene.ts'
import { exportFile } from './export.ts'

const colors: Record<string, string> = {
  page: 'Страница',
  column: 'Колонки',
  header: 'Заголовок семестра',
  heading: 'Текст семестра',
  text: 'Основной текст',
  line: 'Разделители',
  frame: 'Рамки',
  accent: 'Акцент',
}
const sizes: Record<string, string> = {
  size: 'Дисциплины',
  title: 'Заголовок',
  program: 'Программа',
  course: 'Курс',
  semester: 'Семестр',
  legend: 'Легенда',
  radius: 'Скругление',
  stroke: 'Толщина рамки',
  padding: 'Отступы',
  margin: 'Поля',
  marker: 'Маркер',
  markerRadius: 'Радиус маркера',
  leading: 'Интервал',
  density: 'Плотность',
  gap: 'Между группами',
}
function ThemePanel({ p }: { p: Project }) {
  const t = p.theme
  const [name, rename] = useState(t.name)
  function apply(key: string, value: string | number) {
    edit('Изменение темы', (p) => {
      Object.assign(p.theme, { [key]: value })
    })
  }
  return (
    <>
      <div className="theme-grid">
        <div>
          <h3>Цвета</h3>
          {Object.entries(colors).map(([k, v]) => (
            <Color key={k} label={v} value={String(t[k as keyof Theme])} onChange={(c) => apply(k, c)} />
          ))}
        </div>
        <div>
          <h3>Типографика и размеры</h3>
          <div className="pair">
            <Choice
              label="Семейство"
              value={t.family}
              options={families.map((f) => [f, f])}
              onChange={(f) => apply('family', f)}
            />
            <Choice
              label="Начертание"
              value={String(t.weight)}
              options={weights.map((w) => [String(w), String(w)])}
              onChange={(w) => apply('weight', +w)}
            />
          </div>
          <div className="pair">
            {Object.entries(sizes).map(([k, v]) => {
              const decimal = k === 'leading' || k === 'density'
              return (
                <Numeric
                  key={k}
                  label={v}
                  value={Number(t[k as keyof Theme])}
                  min={
                    k === 'density'
                      ? 0.3
                      : k === 'leading'
                        ? 1
                        : ['radius', 'stroke', 'padding', 'margin', 'markerRadius', 'gap'].includes(k)
                          ? 0
                          : 6
                  }
                  max={decimal ? 4 : k === 'stroke' ? 20 : 200}
                  step={decimal ? 0.05 : 1}
                  onChange={(n) => apply(k, n)}
                />
              )
            })}
          </div>
        </div>
      </div>
      <div className="actions">
        <Choice
          label="Темы"
          value={p.themes.find((b) => b.name === t.name)?.name ?? ''}
          options={[['', 'Исходная тема'], ...p.themes.map((b) => [b.name, b.name] as [string, string])]}
          onChange={(v) =>
            edit('Смена темы', (p) => (p.theme = { ...(p.themes.find((b) => b.name === v) ?? standard) }))
          }
        />
        <Field label="Название темы" value={name} onChange={rename} />
        <button
          className="primary"
          onClick={() =>
            edit('Сохранение темы', (p) => {
              p.theme.name = name.trim() || 'Моя тема'
              p.themes = [...p.themes.filter((a) => a.name !== p.theme.name), { ...p.theme }]
            })
          }
        >
          Сохранить
        </button>
        <button onClick={() => edit('Исходная тема', (p) => (p.theme = { ...standard }))}>Сбросить</button>
      </div>
    </>
  )
}
export function Dialogs({ scenes }: { scenes: Scene[] }) {
  const { dialog } = useEditor()
  const p = planSession().project
  const [format, fmt] = useState('pdf')
  const [scope, range] = useState('all')
  const [busy, working] = useState(false)
  const [error, message] = useState('')
  const close = () => set({ dialog: '' })
  const headings: Record<string, string> = {
    add: 'Добавить элемент',
    page: 'Новая страница',
    settings: 'Настройки документа',
    export: 'Экспорт',
    theme: 'Оформление',
  }
  if (!dialog || dialog === 'welcome' || !headings[dialog]) return null
  return (
    <div
      className="backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className={'modal ' + dialog} role="dialog" aria-label={headings[dialog]}>
        <div className="modal-title">
          <h2>{headings[dialog]}</h2>
          <Button icon="x" label="Закрыть" onClick={close} />
        </div>
        {p && dialog === 'add' && (
          <div className="grid">
            {(['course', 'semester', ...kinds, 'category'] as const).map((k) => (
              <button
                key={k}
                disabled={
                  (k === 'semester' && !p.courses.length) ||
                  (kinds.includes(k) &&
                    !semesters(p).length &&
                    !['text', 'logo', 'decor', 'legend'].includes(k))
                }
                onClick={() => add(k)}
              >
                <Icon name="plus" />
                {types[k]}
              </button>
            ))}
          </div>
        )}
        {p && dialog === 'page' && (
          <>
            {(
              [
                ['plan', 'Учебный план'],
                ['detail', 'Дисциплины по выбору'],
                ['free', 'Свободная страница'],
              ] as const
            ).map(([mode, name]) => (
              <button
                key={mode}
                className="wide"
                onClick={() => {
                  edit('Новая страница', (p) => {
                    const s = newPage(p, mode, current(p))
                    p.pages.push(s)
                    p.view.page = s.id
                    p.view.selected = []
                  })
                  close()
                }}
              >
                <Icon name="file-plus-2" />
                {name}
              </button>
            ))}
          </>
        )}
        {p && dialog === 'settings' && (
          <>
            <Field
              label="Название проекта"
              value={p.name}
              onChange={(name) => edit('Название', (p) => (p.name = name))}
            />
            <div className="pair">
              <Numeric
                label="Ширина, pt"
                min={600}
                max={14400}
                value={p.width}
                onChange={(n) => edit('Ширина', (p) => (p.width = n))}
              />
              <Numeric
                label="Высота, pt"
                min={400}
                max={14400}
                value={p.height}
                onChange={(n) => edit('Высота', (p) => (p.height = n))}
              />
            </div>
            <button
              className="wide"
              onClick={() =>
                edit('Формат', (p) => {
                  p.width = 3840.3
                  p.height = 2308
                })
              }
            >
              Исходный формат · 3840,3 × 2308 pt
            </button>
            {scenes.some((s) => s.height > p.height) && (
              <>
                <p>
                  Для содержимого требуется больше места. Увеличьте высоту, уменьшите плотность или размер
                  текста.
                </p>
                <button
                  className="wide"
                  onClick={() =>
                    edit('Высота', (p) => (p.height = Math.ceil(Math.max(...scenes.map((s) => s.height)))))
                  }
                >
                  Подогнать высоту
                </button>
              </>
            )}
            <button className="wide" onClick={() => set({ dialog: 'theme' })}>
              <Icon name="palette" />
              Тема и типографика
            </button>
            <button className="wide" onClick={() => set({ dialog: 'history' })}>
              <Icon name="undo-2" />
              История изменений
            </button>
          </>
        )}
        {p && dialog === 'theme' && <ThemePanel p={p} />}
        {p && dialog === 'export' && (
          <>
            <Choice
              label="Формат"
              value={format}
              onChange={fmt}
              options={[
                ['pdf', 'PDF · векторный документ'],
                ['svg', 'SVG · векторная графика'],
                ['png', 'PNG · изображение'],
              ]}
            />
            <Choice
              label="Страницы"
              value={scope}
              onChange={range}
              options={[['all', 'Все страницы'], ...p.pages.map((a) => [a.id, a.name] as [string, string])]}
            />
            {format !== 'pdf' && scope === 'all' && p.pages.length > 1 && (
              <p>Страницы будут сохранены в ZIP-архиве.</p>
            )}
            <button
              className="primary wide"
              disabled={busy}
              onClick={async () => {
                working(true)
                try {
                  await exportFile(
                    scenes.filter((s) => scope === 'all' || s.page.id === scope),
                    p.name,
                    format,
                  )
                  close()
                } catch (e) {
                  message('Ошибка экспорта. ' + String(e))
                } finally {
                  working(false)
                }
              }}
            >
              <Icon name="download" />
              {busy ? 'Подготовка…' : 'Скачать ' + format.toUpperCase()}
            </button>
          </>
        )}
        {error && <p className="warning">{error}</p>}
      </div>
    </div>
  )
}
