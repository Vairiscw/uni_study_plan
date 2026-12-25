import { register, set, save } from './store.ts'
import {
  type Project,
  type Item,
  normalize,
  parse,
  current,
  find,
  duplicate,
  walk,
  container,
  linked,
  semester,
  parent,
  elements,
} from './model.ts'

const binding = register<Project>({
  kind: 'plan',
  parse,
  normalize,
  colors(project, prev) {
    const recent = new Set<string>()
    const old = new Map(elements(prev).map((a) => [a.id, a]))
    for (const [key, value] of Object.entries(project.theme))
      if (
        typeof value === 'string' &&
        value.startsWith('#') &&
        prev.theme[key as keyof typeof prev.theme] !== value
      )
        recent.add(value)
    for (const a of elements(project)) {
      const before = old.get(a.id)
      if (a.color && a.color !== before?.color) recent.add(a.color)
      for (const [k, v] of Object.entries(a.style))
        if (typeof v === 'string' && v.startsWith('#') && before?.style[k as keyof typeof a.style] !== v)
          recent.add(v)
    }
    return [...recent]
  },
})
export const planSession = () => binding.session()
export const edit = binding.edit.bind(binding)
let clipboard: Item[] = []
let clipboardProject = ''
export function view(change: Partial<Project['view']>, focus = '') {
  const session = planSession()
  save({ ...session, project: { ...session.project, view: { ...session.project.view, ...change } } })
  set({ focus })
}
export function select(key: string, shift = false, focus = false) {
  const selected = planSession().project.view.selected
  const list = shift
    ? selected.includes(key)
      ? selected.filter((a) => a !== key)
      : [...selected, key]
    : key
      ? [key]
      : []
  view({ selected: list }, focus ? key : '')
}
export function jump(key: string, other = false) {
  const p = planSession().project,
    a = find(p, key)
  if (!a) return
  const s = semester(p, key)
  const course = p.courses.find((c) => c.items!.includes(s!))
  const owner = parent(p, a.id)
  const mode =
    other && current(p).mode === 'detail'
      ? 'plan'
      : (linked(a) && other) || a.kind === 'optional' || (owner && linked(owner))
        ? 'detail'
        : 'plan'
  const page =
    p.pages.find((page) => page.items.includes(a)) ??
    p.pages.find(
      (page) => page.mode === mode && (!course || !page.courses.length || page.courses.includes(course.id)),
    )
  view({ selected: [key], page: page?.id ?? p.view.page, preview: false }, key)
}
export function copy() {
  const p = planSession().project
  clipboardProject = p.id
  clipboard = p.view.selected.map((key) => find(p, key)!).filter(Boolean)
}
export function canPaste() {
  return clipboardProject === planSession().project.id && clipboard.length > 0
}
export function paste(duplicateSelection = false) {
  const current = planSession().project
  const source = duplicateSelection
    ? current.view.selected.map((key) => find(current, key)!)
    : canPaste()
      ? clipboard
      : []
  if (!source.length) return
  edit(duplicateSelection ? 'Дублирование' : 'Вставка', (p) => {
    const ids: string[] = []
    for (const a of source) {
      const b = duplicate(a)
      const target = container(p, a.id)
      const selected = find(p, p.view.selected[0])
      const list =
        !duplicateSelection &&
        selected?.kind === 'semester' &&
        ['subject', 'choice', 'group', 'practice', 'exam', 'optional', 'custom', 'history'].includes(a.kind)
          ? selected.items!
          : target
      if (!list) continue
      const i = list.findIndex((e) => e.id === a.id)
      let next = Math.max(0, ...walk(p.courses).map((e) => e.number ?? 0))
      for (const node of walk([b])) if (node.kind === 'choice') node.number = ++next
      if (b.style.x != null) {
        b.style.x = Math.min(p.width - 50, b.style.x + 25)
        b.style.y = (b.style.y ?? 0) + 25
      }
      list.splice(i < 0 ? list.length : i + 1, 0, b)
      ids.push(b.id)
    }
    p.view.selected = ids
  })
}
