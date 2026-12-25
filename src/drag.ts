import {
  type Project,
  type Item,
  find,
  group,
  positioned,
  container,
  canPlace,
  parent,
  move,
  walk,
} from './model.ts'
import { select, edit, planSession } from './planStore.ts'

export interface Drop {
  to: string
  index: number
  x: number
  y: number
  width: number
}
const bounds = (el: Element) => el.getBoundingClientRect()
function dropAt(p: Project, items: Item[], x: number, y: number): Drop | undefined {
  const elements = document.elementsFromPoint(x, y)
  const hit = elements.find((el) => {
    const a = find(p, el.getAttribute('data-node') ?? '')
    if (!a) return false
    return items.every((item) => canPlace(item, a) || canPlace(item, parent(p, a.id)))
  })
  if (!hit) return
  const key = hit.getAttribute('data-node')!
  const target = find(p, key)
  if (!target || items.some((a) => walk([a]).includes(target))) return
  const box = bounds(hit),
    canvas = hit instanceof SVGElement
  const horizontal = canvas && ['course', 'semester'].includes(items[0].kind)
  const side = horizontal ? (x - box.x) / box.width : (y - box.y) / box.height
  const inside =
    items.every((a) => canPlace(a, target)) &&
    (target.kind === 'semester' || target.kind === 'course' || (group(target) && side > 0.2 && side < 0.8))
  const owner = inside ? target : parent(p, target.id)
  if (!items.every((a) => canPlace(a, owner))) return
  const list = inside ? target.items! : container(p, target.id)!
  const index = inside ? list.length : list.indexOf(target) + (side > 0.5 ? 1 : 0)
  const line = hit
  const last =
    inside && canvas
      ? Array.from(hit.closest('svg')!.querySelectorAll('[data-node]'))
          .filter((e) => list.some((a) => a.id === e.getAttribute('data-node')))
          .sort((a, b) => bounds(a).bottom - bounds(b).bottom)
          .at(-1)
      : undefined
  const rect = last ? bounds(last) : bounds(line!)
  const vertical = horizontal && (!inside || target.kind === 'course')
  return {
    to: owner?.id ?? '',
    index,
    x: vertical ? (inside || side > 0.5 ? rect.right : rect.x) : rect.x,
    y: vertical
      ? rect.y
      : inside
        ? last
          ? rect.bottom
          : rect.y + Math.min(16, rect.height / 2)
        : side > 0.5
          ? rect.bottom
          : rect.y,
    width: vertical ? -rect.height : rect.width,
  }
}
export function startDrag(event: React.PointerEvent, key: string, copy = false) {
  if (event.button !== 0) return
  event.stopPropagation()
  const { clientX: x, clientY: y, shiftKey } = event
  const p = planSession().project,
    source = find(p, key)!
  const el = event.currentTarget
  const svg = el.closest('svg[data-page]')
  const factor = svg ? bounds(svg).width / p.width : 1
  const keys = p.view.selected.includes(key) ? p.view.selected : [key]
  const nodes = keys.map((k) => find(p, k)!).filter(Boolean)
  const free = positioned(source) && !!svg
  let started = false,
    drop: Drop | undefined
  const indicator = document.createElement('div')
  indicator.className = 'indicator'
  const ghost = document.createElement('div')
  ghost.className = 'ghost'
  ghost.textContent = nodes.length > 1 ? 'Элементов · ' + nodes.length : source.name
  function drag(e: PointerEvent) {
    if (!started && Math.hypot(e.clientX - x, e.clientY - y) < 5) return
    if (!started) {
      started = true
      document.body.append(indicator, ghost)
    }
    ghost.style.left = e.clientX + 14 + 'px'
    ghost.style.top = e.clientY + 14 + 'px'
    if (free) {
      indicator.hidden = true
      return
    }
    drop = dropAt(p, nodes, e.clientX, e.clientY)
    indicator.hidden = !drop
    if (drop) {
      indicator.style.left = drop.x + 'px'
      indicator.style.top = drop.y + 'px'
      indicator.style.width = (drop.width < 0 ? 3 : drop.width) + 'px'
      indicator.style.height = (drop.width < 0 ? -drop.width : 3) + 'px'
    }
  }
  function finish(e: PointerEvent) {
    document.removeEventListener('pointermove', drag)
    document.removeEventListener('pointerup', finish)
    document.removeEventListener('pointercancel', finish)
    ghost.remove()
    indicator.remove()
    if (e.type === 'pointercancel') return
    if (!started) {
      select(key, shiftKey, !svg)
      return
    }
    if (free)
      edit('Перемещение', (project) => {
        for (const k of keys) {
          const a = find(project, k)!
          if (!positioned(a)) continue
          const s = a.style
          s.x = Math.max(0, Math.min(project.width - (s.width ?? 200), (s.x ?? 0) + (e.clientX - x) / factor))
          s.y = Math.max(0, (s.y ?? 0) + (e.clientY - y) / factor)
        }
        project.view.selected = keys
      })
    else if (drop) edit('Перемещение', (project) => move(project, keys, drop!.to, drop!.index, copy))
  }
  document.addEventListener('pointermove', drag)
  document.addEventListener('pointerup', finish)
  document.addEventListener('pointercancel', finish)
}
