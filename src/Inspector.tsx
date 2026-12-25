import {
  type Item,
  type Project,
  type Style,
  types,
  linked,
  group,
  positioned,
  find,
  parent,
  semester,
  semesters,
  container,
  move,
  current,
  label,
  walk,
} from './model.ts'
import { type Scene } from './scene.ts'
import { set } from './store.ts'
import { edit, jump, select, paste } from './planStore.ts'
import { Button, Icon, Field, Numeric, Choice, Color, Section } from './controls.tsx'
import { add, shift, erase } from './Structure.tsx'
import { weights, families } from './fonts.ts'

export function Inspector({ p, scene }: { p: Project; scene: Scene }) {
  const selection = p.view.selected.map((id) => find(p, id)!).filter(Boolean)
  const a = selection[0],
    page = current(p),
    t = p.theme
  if (!a)
    return (
      <aside className="right">
        <div className="heading">
          Свойства документа
          <Button icon="settings-2" label="Настройки документа" onClick={() => set({ dialog: 'settings' })} />
        </div>
        <div className="scroll">
          <Section name="Страница">
            <Field
              label="Название"
              value={page.name}
              onChange={(name) => edit('Название страницы', (p) => (current(p).name = name))}
            />
            <Choice
              label="Содержание"
              value={page.mode}
              options={[
                ['plan', 'Учебный план'],
                ['detail', 'Дисциплины по выбору'],
                ['free', 'Свободная страница'],
              ]}
              onChange={(mode) => edit('Тип страницы', (p) => (current(p).mode = mode as typeof page.mode))}
            />
            {page.mode !== 'free' && (
              <details>
                <summary>
                  Курсы на странице
                  <Icon name="chevron-down" />
                </summary>
                {p.courses.map((c) => (
                  <label className="check" key={c.id}>
                    <input
                      type="checkbox"
                      checked={!page.courses.length || page.courses.includes(c.id)}
                      onChange={(e) =>
                        edit('Курсы на странице', (p) => {
                          const s = current(p)
                          const ids = s.courses.length ? s.courses : p.courses.map((c) => c.id)
                          s.courses = e.target.checked ? [...ids, c.id] : ids.filter((k) => k !== c.id)
                        })
                      }
                    />
                    {c.name}
                  </label>
                ))}
              </details>
            )}
            <div className="actions">
              <Button
                label="Страница выше"
                icon="arrow-up"
                disabled={p.pages[0] === page}
                onClick={() =>
                  edit('Порядок страниц', (p) => {
                    const i = p.pages.indexOf(current(p))
                    p.pages.splice(i - 1, 0, ...p.pages.splice(i, 1))
                  })
                }
              />
              <Button
                label="Страница ниже"
                icon="arrow-down"
                disabled={p.pages.at(-1) === page}
                onClick={() =>
                  edit('Порядок страниц', (p) => {
                    const i = p.pages.indexOf(current(p))
                    p.pages.splice(i + 1, 0, ...p.pages.splice(i, 1))
                  })
                }
              />
              <Button
                label="Удалить страницу"
                icon="trash-2"
                disabled={
                  p.pages.length <= 1 ||
                  (page.mode !== 'free' &&
                    p.pages.filter((a) => a.mode === page.mode).length === 1 &&
                    walk(p.courses).some(linked))
                }
                onClick={() =>
                  edit('Удаление страницы', (p) => {
                    p.pages = p.pages.filter((a) => a.id !== p.view.page)
                  })
                }
              />
            </div>
          </Section>
          <Section name="Оформление">
            <button className="wide" onClick={() => set({ dialog: 'theme' })}>
              <Icon name="palette" />
              {t.name}
              <Icon name="chevron-right" size={14} />
            </button>
            <div className="palette">
              {[t.page, t.column, t.header, t.text, t.line, t.accent].map((c, i) => (
                <i key={i} style={{ background: c }} />
              ))}
            </div>
            <Color
              label="Фон страницы"
              value={t.page}
              onChange={(v) =>
                edit('Цвет фона', (p) => {
                  p.theme.page = v
                })
              }
            />
            <Color
              label="Фон колонок"
              value={t.column}
              onChange={(v) =>
                edit('Цвет колонок', (p) => {
                  p.theme.column = v
                })
              }
            />
            <Color
              label="Заголовки"
              value={t.header}
              onChange={(v) =>
                edit('Цвет заголовков', (p) => {
                  p.theme.header = v
                })
              }
            />
          </Section>
          <Section name="Текст">
            <Choice
              label="Шрифт"
              value={t.family}
              options={families.map((f) => [f, f])}
              onChange={(v) => edit('Шрифт', (p) => (p.theme.family = v))}
            />
            <div className="pair">
              <Numeric
                label="Размер"
                value={t.size}
                min={6}
                max={180}
                onChange={(n) => edit('Размер текста', (p) => (p.theme.size = n))}
              />
              <Numeric
                label="Интервал"
                value={t.leading}
                min={1}
                max={4}
                step={0.05}
                onChange={(n) => edit('Интервал', (p) => (p.theme.leading = n))}
              />
            </div>
          </Section>
          <Section name="Размер документа">
            <div className="pair">
              <Numeric
                label="Ширина"
                value={p.width}
                min={600}
                max={14400}
                onChange={(n) => edit('Ширина', (p) => (p.width = n))}
              />
              <Numeric
                label="Высота"
                value={p.height}
                min={400}
                max={14400}
                onChange={(n) => edit('Высота', (p) => (p.height = n))}
              />
            </div>
            <button className="wide" onClick={() => set({ dialog: 'settings' })}>
              <Icon name="settings-2" />
              Настройки документа
            </button>
          </Section>
        </div>
      </aside>
    )
  const s = a.style,
    k = a.kind,
    cat = p.categories.find((c) => c.id === a.category)
  const image = k === 'decor' || k === 'logo',
    category = k === 'category',
    free = positioned(a)
  const subject = ['subject', 'practice', 'choice', 'history', 'custom'].includes(k)
  const multi = selection.length > 1,
    owner = parent(p, a.id),
    list = container(p, a.id)!
  const sem = semester(p, a.id)

  const defaultSize =
    k === 'title'
      ? t.title
      : k === 'program' || k === 'code'
        ? t.program
        : k === 'course'
          ? t.course
          : k === 'semester'
            ? t.semester
            : k === 'legend' || category
              ? t.legend
              : t.size
  const defaultWeight =
    k === 'program' || k === 'code' || k === 'exam' || k === 'legend'
      ? 700
      : k === 'semester'
        ? 600
        : linked(a) && page.mode === 'detail'
          ? 500
          : t.weight
  const change = (action: string, update: (item: Item) => void) =>
    edit(action, (p) => p.view.selected.forEach((key) => update(find(p, key)!)))
  const style = <K extends keyof Style>(key: K, value: Style[K] | undefined) =>
    change('Оформление', (a) => {
      if (value === undefined) delete a.style[key]
      else a.style[key] = value
    })
  const paint = (name: string, key: 'background' | 'border' | 'color' | 'marker', fallback: string) => (
    <Color
      label={name}
      value={s[key] ?? fallback}
      onChange={(v) => style(key, v)}
      reset={s[key] ? () => style(key, undefined) : undefined}
    />
  )
  const number = (
    name: string,
    key: 'size' | 'stroke' | 'radius' | 'padding' | 'margin' | 'leading' | 'width' | 'height' | 'x' | 'y',
    fallback: number,
    min = 0,
    max = 500,
    step = 1,
  ) => (
    <Numeric
      label={name}
      value={s[key] ?? fallback}
      min={min}
      max={max}
      step={step}
      onChange={(v) => style(key, v)}
    />
  )
  const swap = (id: string) =>
    edit('Перемещение', (p) => move(p, p.view.selected, id, find(p, id)!.items!.length))
  const src = scene.hits.find((h) => h.id === a.id)
  return (
    <aside className="right">
      <div className="heading">
        {multi ? 'Выделено · ' + selection.length : types[k]}
        <Button icon="x" label="Снять выделение" onClick={() => select('')} />
      </div>
      <div className="scroll" key={a.id}>
        <div className="actions">
          <Button icon="copy" label="Дублировать" onClick={() => paste(true)} />
          <Button icon="arrow-up" label="Выше" disabled={list[0] === a} onClick={() => shift(a.id, -1)} />
          <Button
            icon="arrow-down"
            label="Ниже"
            disabled={list.at(-1) === a}
            onClick={() => shift(a.id, 1)}
          />
          <Button icon="trash-2" label="Удалить" onClick={erase} />
        </div>
        {!multi && (
          <Field
            label="Название"
            value={a.name}
            area={!free && !category && k !== 'semester' && k !== 'course'}
            onChange={(name) =>
              change('Переименование', (a) => {
                a.name = name
                delete a.summary
                delete a.detail
              })
            }
          />
        )}
        {['subject', 'practice', 'exam', 'custom'].includes(k) && !multi && (
          <Choice
            label="Тип элемента"
            value={k}
            options={[
              ['subject', 'Дисциплина'],
              ['practice', 'Практикум'],
              ['custom', 'Блок'],
              ...(owner && group(owner) ? [] : [['exam', 'Экзамен'] as [string, string]]),
            ]}
            onChange={(v) => change('Тип элемента', (a) => (a.kind = v as Item['kind']))}
          />
        )}
        {subject && (
          <Choice
            label="Категория"
            value={a.category ?? ''}
            options={[['', 'Без категории'], ...p.categories.map((c) => [c.id, c.name] as [string, string])]}
            onChange={(v) => change('Категория', (a) => (a.category = v))}
          />
        )}
        {linked(a) && !multi && (
          <Section name="Состав группы">
            {k !== 'optional' && (
              <button className="wide" onClick={() => jump(a.id, true)}>
                <Icon name="link-2" />
                {page.mode === 'detail' ? 'К учебному плану' : 'К списку дисциплин'}
                <Icon name="arrow-right" size={14} />
              </button>
            )}
            <div className="pair">
              {k === 'choice' && (
                <Numeric
                  label="Номер"
                  value={a.number!}
                  min={1}
                  onChange={(n) => change('Номер', (a) => (a.number = n))}
                />
              )}
              {k !== 'optional' && (
                <Numeric
                  label="Выбрать"
                  value={a.count!}
                  min={1}
                  max={Math.max(1, a.items!.length)}
                  onChange={(n) => change('Число вариантов', (a) => (a.count = n))}
                />
              )}
            </div>
            {a.items!.map((b) => (
              <button key={b.id} className="subitem" onClick={() => jump(b.id)}>
                <i style={{ background: p.categories.find((c) => c.id === b.category)?.color }} />
                {b.name}
              </button>
            ))}
            <button className="wide" onClick={() => add('subject', a.id)}>
              <Icon name="plus" />
              Добавить вариант
            </button>
            <Field
              label="Подпись в плане"
              value={a.summary ?? ''}
              onChange={(v) => change('Подпись', (a) => (a.summary = v))}
            />
            <Field
              label="Подпись в раскрытии"
              value={a.detail ?? ''}
              onChange={(v) => change('Подпись', (a) => (a.detail = v))}
            />
          </Section>
        )}
        {k === 'group' && (
          <button className="wide" onClick={() => add('subject', a.id)}>
            <Icon name="plus" />
            Добавить в группу
          </button>
        )}
        {k === 'course' && (
          <button className="wide" onClick={() => add('semester', a.id)}>
            <Icon name="plus" />
            Добавить семестр
          </button>
        )}
        {k === 'semester' && (
          <>
            <Choice
              label="Курс"
              value={owner!.id}
              options={p.courses.map((c) => [c.id, c.name])}
              onChange={swap}
            />
            <Numeric
              label="Относительная ширина"
              value={a.width!}
              min={0.1}
              max={10}
              step={0.1}
              onChange={(n) => change('Ширина семестра', (a) => (a.width = n))}
            />
          </>
        )}
        {sem && (
          <Choice
            label="Расположение"
            value={owner!.id}
            onChange={swap}
            options={semesters(p).flatMap((s) => [
              [s.id, s.name] as [string, string],
              ...s
                .items!.filter(
                  (g) =>
                    group(g) &&
                    !selection.includes(g) &&
                    selection.every((a) => ['subject', 'practice', 'custom'].includes(a.kind)),
                )
                .map((g) => [g.id, '↳ ' + label(g)] as [string, string]),
            ])}
          />
        )}
        {(free || category) && (
          <label className="check">
            <input
              type="checkbox"
              checked={!a.hidden}
              onChange={(e) => change('Видимость', (a) => (a.hidden = !e.target.checked))}
            />
            {category ? 'Показывать в легенде' : 'Показывать на странице'}
          </label>
        )}
        {category &&
          p.pages.map((page) => (
            <label className="check" key={page.id}>
              <input
                type="checkbox"
                checked={!a.hideOn?.includes(page.id)}
                onChange={(e) =>
                  change(
                    'Видимость в легенде',
                    (a) =>
                      (a.hideOn = e.target.checked
                        ? a.hideOn?.filter((k) => k !== page.id)
                        : [...(a.hideOn ?? []), page.id]),
                  )
                }
              />
              {page.name}
            </label>
          ))}
        {image && (
          <>
            <label className="upload">
              <Icon name="image" />
              Загрузить SVG или PNG
              <input
                type="file"
                accept=".svg,.png"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  const url = await new Promise<string>((resolve) => {
                    const r = new FileReader()
                    r.onload = () => resolve(String(r.result))
                    r.readAsDataURL(file)
                  })
                  if (!/^data:image\/(png|svg\+xml);base64,/i.test(url)) return alert('Выберите PNG или SVG')
                  const test = new Image()
                  test.src = url
                  try {
                    await test.decode()
                  } catch {
                    return alert('Изображение повреждено')
                  }
                  edit('Загрузка изображения', (p) => {
                    const node = find(p, a.id)
                    if (node) {
                      node.image = url
                      node.hidden = false
                    }
                  })
                }}
              />
            </label>
            {a.image && (
              <button className="wide" onClick={() => change('Исходное изображение', (a) => delete a.image)}>
                Вернуть оригинал
              </button>
            )}
          </>
        )}
        {free && (
          <Section name="Расположение">
            <div className="pair">
              {number('X', 'x', 0, 0, p.width - 50)}
              {number('Y', 'y', 0, 0, 14400)}
              {number('Ширина', 'width', src?.w ?? 500, 50, p.width - (s.x ?? 0))}
              {number('Высота', 'height', src?.h ?? 100, 10, 14400)}
            </div>
          </Section>
        )}
        {(category || subject) && (
          <Section name="Маркер">
            {category ? (
              <Color
                label="Цвет категории"
                value={a.color!}
                onChange={(v) =>
                  change('Цвет категории', (a) => {
                    a.color = v
                  })
                }
              />
            ) : (
              paint('Цвет маркера', 'marker', cat?.color ?? t.accent)
            )}
            <Choice
              label="Форма"
              value={a.shape ?? ''}
              options={[
                ['', 'По умолчанию'],
                ['round', 'Скруглённый'],
                ['square', 'Квадрат'],
                ['circle', 'Круг'],
              ]}
              onChange={(v) => change('Форма', (a) => (a.shape = v || undefined))}
            />
            <Numeric
              label="Размер маркера"
              value={a.markerSize ?? cat?.markerSize ?? t.marker}
              min={4}
              max={80}
              onChange={(n) => change('Размер маркера', (a) => (a.markerSize = n))}
            />
          </Section>
        )}
        {!image && (
          <Section name="Типографика">
            <Choice
              label="Шрифт"
              value={s.family ?? t.family}
              options={families.map((f) => [f, f])}
              onChange={(v) => style('family', v)}
            />
            <Choice
              label="Начертание"
              value={String(s.weight ?? defaultWeight)}
              options={weights.map((n, i) => [String(n), ['Regular', 'Medium', 'SemiBold', 'Bold'][i]])}
              onChange={(v) => style('weight', +v)}
            />
            <div className="pair">
              {number('Размер', 'size', defaultSize, 6, 180)}
              {number('Интервал', 'leading', t.leading, 1, 4, 0.05)}
            </div>
            <Choice
              label="Выравнивание"
              value={s.align ?? (['course', 'semester', 'exam'].includes(k) ? 'center' : 'left')}
              options={[
                ['left', 'Слева'],
                ['center', 'По центру'],
                ['right', 'Справа'],
              ]}
              onChange={(v) => style('align', v)}
            />
            {paint(
              'Цвет текста',
              'color',
              k === 'semester'
                ? t.heading
                : k === 'code' || k === 'program'
                  ? t.header
                  : k === 'exam'
                    ? t.accent
                    : t.text,
            )}
          </Section>
        )}
        {!category && !image && (
          <Section name="Оформление" open={false}>
            {paint('Фон', 'background', k === 'semester' ? t.header : t.column)}
            {paint('Рамка', 'border', t.frame)}
            <div className="pair">
              {number('Толщина', 'stroke', 0, 0, 20)}
              {number('Радиус', 'radius', 0, 0, 200)}
              {number('Внутри', 'padding', t.padding, 0, 100)}
              {number('Снаружи', 'margin', 0, 0, 100)}
            </div>
            <button
              className="wide"
              onClick={() =>
                change('Сброс оформления', (a) => {
                  const { x, y, width, height } = a.style
                  a.style = { x, y, width, height }
                  delete a.shape
                  delete a.markerSize
                })
              }
            >
              Сбросить стиль
            </button>
          </Section>
        )}
        {image && !a.image && paint('Цвет', 'color', k === 'logo' ? t.text : '#3A3A3A')}
        {!multi && !image && (
          <Section name="Описание и связи" open={false}>
            <Field
              label="Описание"
              value={a.description ?? ''}
              area
              onChange={(v) => change('Описание', (a) => (a.description = v))}
            />
            {a.links?.map((id) => (
              <div className="actions" key={id}>
                <button onClick={() => jump(id)}>{find(p, id)?.name}</button>
                <Button
                  label="Убрать связь"
                  icon="x"
                  onClick={() => change('Связь', (a) => (a.links = a.links?.filter((k) => k !== id)))}
                />
              </div>
            ))}
            <Choice
              label="Связать с"
              value=""
              options={[
                ['', 'Выберите элемент'],
                ...walk(p.courses)
                  .filter((b) => b !== a && !a.links?.includes(b.id))
                  .map((b) => [b.id, b.name] as [string, string]),
              ]}
              onChange={(v) => v && change('Связь', (a) => (a.links = [...(a.links ?? []), v]))}
            />
          </Section>
        )}
      </div>
    </aside>
  )
}
