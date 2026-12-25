import { type Item, type Project, type Page, visibleCourses, group, linked, label } from './model.ts'
import { measure, wrap } from './fonts.ts'
import logo from './logo.json' with { type: 'json' }
import decor from './decor.json' with { type: 'json' }

import { rounded, type Scene, type Hit, type Shape } from './scene.ts'
export function layout(p: Project, page: Page): Scene {
  const t = p.theme,
    detail = page.mode === 'detail',
    width = p.width
  const scene: Scene = { page, width, height: p.height, shapes: [], hits: [] }
  const { shapes, hits } = scene
  const path = (d: string, fill: string, x = 0, y = 0, scale = 1) =>
    shapes.push({ type: 'path', d, fill, x, y, scale })
  const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0) => {
    if (w > 0 && h > 0 && fill) path(rounded(x, y, w, h, r), fill)
  }
  function frame(
    a: Item,
    x: number,
    y: number,
    w: number,
    h: number,
    bg: string,
    border = '',
    radius = 0,
    stroke = 0,
  ) {
    const s = a.style
    const r = s.radius ?? radius,
      b = Math.min(w / 2, h / 2, s.stroke ?? stroke)
    if (b) rect(x, y, w, h, s.border ?? (border || t.frame), r)
    rect(x + b, y + b, w - b * 2, h - b * 2, s.background ?? bg, r - b)
  }
  function text(
    a: Item,
    value: string,
    x: number,
    y: number,
    w: number,
    size = t.size,
    weight = t.weight,
    fill = t.text,
    align = 'left',
  ) {
    const s = a.style
    size = s.size ?? size
    weight = s.weight ?? weight
    const family = s.family ?? t.family,
      key = family + weight
    const maxGlyph = measure('Ш', key, size)
    if (maxGlyph > w) size *= Math.max(1, w) / maxGlyph
    const rows = wrap(value, Math.max(1, w), key, size)
    const step = size * (s.leading ?? t.leading)
    const height = rows.length * step
    return {
      height,
      draw(top = y) {
        rows.forEach((text, i) => {
          const advance = measure(text, key, size)
          const offset =
            (s.align ?? align) === 'center'
              ? (w - advance) / 2
              : (s.align ?? align) === 'right'
                ? w - advance
                : 0
          shapes.push({
            type: 'text',
            x: x + offset,
            y: top + i * step + size * 0.93,
            text,
            size,
            weight,
            family,
            fill: s.color ?? fill,
          })
        })
      },
    }
  }
  function marker(a: Item, x: number, y: number, legend = false, max = Infinity) {
    const c = p.categories.find((c) => c.id === a.category) ?? (a.kind === 'category' ? a : undefined)
    if (!c && !a.style.marker) return 0
    const size = Math.min(max, a.markerSize ?? c?.markerSize ?? t.marker)
    const shape = a.shape ?? c?.shape ?? 'round'
    const h = a.kind === 'choice' && !legend ? size * 2 : size
    rect(
      x,
      y,
      size,
      h,
      a.style.marker ?? c?.color ?? t.accent,
      shape === 'circle' ? size / 2 : shape === 'square' ? 0 : t.markerRadius,
    )
    return size
  }
  const margin = Math.min(t.margin, width * 0.2)
  const inner = width - 2 * margin
  let top = 272
  const legends = page.items.filter((a) => a.kind === 'legend' && !a.hidden)
  const mainItems = page.items.filter((a) => !a.hidden && a.kind !== 'legend')
  const foreground: Shape[] = []
  for (const a of mainItems) {
    const s = a.style
    const ratio = Math.min(1, width / 3840.3)
    const x = Math.min(width - 50, (s.x ?? margin) * (a.kind === 'text' ? 1 : ratio))
    const y = s.y ?? 70,
      w = Math.min(width - x, (s.width ?? 900) * (a.kind === 'text' ? 1 : ratio))
    const start = shapes.length
    let h = s.height ?? 204
    if (a.kind === 'logo' || a.kind === 'decor') {
      if (a.image) shapes.push({ type: 'image', url: a.image, x, y, w, h })
      else {
        const scale = Math.min(w / 992, h / 204)
        for (const d of a.kind === 'logo' ? logo : decor)
          path(d, s.color ?? (a.kind === 'logo' ? t.text : '#3A3A3A'), x, y, scale)
      }
    } else {
      const title = a.kind === 'title',
        extra = a.kind === 'text'
      const pad = Math.min(w * 0.2, s.padding ?? 0)
      const block = text(
        a,
        a.name,
        x + pad,
        y + pad,
        w - pad * 2,
        (title ? t.title : extra ? t.size : t.program) * (extra ? 1 : ratio),
        title || extra ? t.weight : 700,
        title || extra ? t.text : t.header,
      )
      h = Math.max(s.height ?? 0, block.height + pad * 2)
      frame(a, x, y, w, h, '')
      block.draw()
    }
    if (a.kind !== 'text' && y < top) top = Math.max(top, y + h + 16)
    hits.push({ id: a.id, x, y, w, h })
    foreground.push(...shapes.splice(start))
  }
  const courses = page.mode === 'free' ? [] : visibleCourses(p, page)
  const total = courses.reduce((sum, c) => sum + (c.items!.reduce((v, s) => v + s.width!, 0) || 1), 0)
  const columns: { s: Item; x: number; w: number }[] = []
  const headings: { a: Item; x: number; w: number; block: ReturnType<typeof text> }[] = []
  let x = margin,
    courseH = 108,
    semH = 80
  for (const c of courses) {
    const start = x
    if (!c.items!.length) x += inner / total
    for (const s of c.items!) {
      const w = (inner * s.width!) / total
      columns.push({ s, x, w })
      const block = text(
        s,
        s.name,
        x + Math.min(6, w * 0.1),
        0,
        w - Math.min(12, w * 0.2),
        t.semester,
        600,
        t.heading,
        'center',
      )
      semH = Math.max(semH, block.height + 20)
      headings.push({ a: s, x, w, block })
      x += w
    }
    const w = x - start
    const block = text(
      c,
      c.name,
      start + Math.min(6, w * 0.1),
      0,
      w - Math.min(12, w * 0.2),
      t.course,
      t.weight,
      t.text,
      'center',
    )
    courseH = Math.max(courseH, block.height + 20)
    headings.push({ a: c, x: start, w, block })
  }
  const bodyY = top + courseH + semH
  let bottom = Math.max(bodyY + 150, p.height - 420)
  const rows: Shape[] = []
  const exams: {
    a: Item
    x: number
    w: number
    h: number
    offset: number
    firstText: ReturnType<typeof text>
    sub?: ReturnType<typeof text>
  }[] = []
  const columnHits: Hit[] = []
  function row(a: Item, x: number, y: number, w: number, owner: Item, index: number, inside = false) {
    const style = a.style,
      box = detail && linked(a),
      nested = group(a) && !linked(a)
    const margin = Math.min(w * 0.15, Math.max(0, style.margin ?? (box ? 15 : 0)))
    x += margin
    w -= 2 * margin
    const pad = Math.min(w * 0.2, style.padding ?? (box ? 26 : inside ? 0 : (owner.inset ?? 48)))
    const gap =
      Math.max(
        0,
        style.padding ??
          (box ? 24 : inside ? 0 : (owner.style.padding ?? t.padding + (owner.spacing ?? 25) - 25)),
      ) * t.density
    const start = y
    const hasMarker = !box && (a.category || style.marker)
    const msize = a.markerSize ?? p.categories.find((c) => c.id === a.category)?.markerSize ?? t.marker
    const off = hasMarker ? Math.min(w * 0.35, msize + 14) : 0
    let value = label(a, detail)
    if (a.kind === 'choice' && !(detail ? a.detail : a.summary)) {
      value = detail ? value.replace(' (', '\n(') : value.replace(' по выбору', '\nпо выбору')
    }
    if (box && a.kind === 'history' && !a.detail) value = value.replace(' дисциплины', '\nдисциплины')
    const available = w - pad - Math.min(w * 0.1, box ? 14 : inside ? 0 : 8) - off
    const block = text(
      a,
      value,
      x + pad + off,
      y + gap,
      available,
      box ? t.size * 0.975 : inside && detail ? t.size * 0.99 : t.size,
      box ? 500 : t.weight,
    )
    const startIndex = shapes.length
    if (off) marker(a, x + pad, y + gap + 1, false, Math.max(1, off * 0.8))
    block.draw()
    y += gap + Math.max(block.height, off ? msize * (a.kind === 'choice' ? 2 : 1) : 0)
    if (box || nested) {
      const indent = box ? Math.min(a.inset ?? 30, w * 0.12) : Math.min(a.inset ?? 44, w * 0.15)
      const space = (a.spacing ?? (box ? 25 : 18)) * t.density
      y += (a.offset ?? (box ? 25 : 18)) * t.density
      for (const [i, child] of a.items!.entries()) {
        y = row(child, x + pad + indent, y, w - pad - indent + Math.min(6, pad), a, i, true)
        if (i < a.items!.length - 1) y += space
      }
      if (!a.items!.length) y += 25
    }
    y += Math.max(0, gap + (box || nested ? (a.trailing ?? 0) : 0))
    const h = y - start
    const drawn = shapes.splice(startIndex)
    const border = box
      ? a.kind === 'choice'
        ? (a.style.marker ?? p.categories.find((c) => c.id === a.category)?.color ?? t.accent)
        : a.kind === 'history'
          ? (p.categories.find((c) => c.id === a.category)?.color ?? '#C1C1C1')
          : '#D8D8D8'
      : t.frame
    frame(a, x, start, w, h, box || style.stroke ? t.column : '', border, box ? 22 : 0, box ? 2 : 0)
    shapes.push(...drawn)
    hits.push({ id: a.id, x, y: start, w, h, parent: owner.id, index })
    return y
  }
  for (const { s, x, w } of columns) {
    let y = bodyY + (detail ? 18 : (s.offset ?? 17))
    let examH = 0
    const list = s.items!.filter((a) => (detail ? linked(a) : a.kind !== 'optional'))
    for (const [i, a] of list.entries()) {
      if (a.kind === 'exam') {
        const [first, ...more] = a.name.split('\n')
        const left = x + Math.min(48, w * 0.15)
        const available = w - Math.min(68, w * 0.3)
        const firstText = text(a, first, left, 0, available, t.size, 700, t.accent, 'center')
        const sub = more.length
          ? text(a, more.join('\n'), left, 0, available, t.size, t.weight, t.text, 'center')
          : undefined
        const h = Math.max(137, firstText.height + (sub?.height ?? 0) + 65)
        exams.push({ a, x, w, h, offset: examH, firstText, sub })
        examH += h
        continue
      }
      if (i && !detail) rect(x + 2, y - 1, w - 4, 2, t.line)
      if (!detail) y += a.offsetBefore ?? 0
      y = row(a, x, y, w, s, s.items!.indexOf(a))
      if (detail) y += (t.gap ?? 22) * t.density
    }
    bottom = Math.max(bottom, y + examH + 20)
    columnHits.push({ id: s.id, x, y: bodyY, w, h: 0 })
  }
  rows.push(...shapes.splice(0))
  if (courses.length) {
    rect(margin, top, inner, bottom - top, t.column, t.radius)
    for (const { a, x, w, block } of headings) {
      const course = a.kind === 'course',
        h = course ? courseH : semH,
        y = course ? top : top + courseH
      frame(a, x, y, w, h, course ? '' : t.header)
      if (x > margin) rect(x - 2, y, 4, course ? courseH : bottom - y, t.line)
      block.draw(y + (h - block.height) / 2 + (course ? 0 : 2))
      hits.push({ id: a.id, x, y, w, h })
    }
    for (const hit of columnHits) hit.h = bottom - bodyY
    shapes.push(...rows)
    for (const { x, w, h, a, offset, firstText, sub } of exams) {
      const start = bottom - h - offset
      frame(a, x, start, w, h, t.column, t.frame, 32, t.stroke)
      const first = a.name.split('\n')[0]
      const ty = start + (h - firstText.height - (sub?.height ?? 0)) / 2 + (sub ? 5 : 0)
      firstText.draw(ty)
      sub?.draw(ty + firstText.height)
      const tx =
        x +
        (w -
          Math.min(
            w - 68,
            measure(first, (a.style.family ?? t.family) + (a.style.weight ?? 700), a.style.size ?? t.size),
          )) /
          2 -
        36
      if (w > 130)
        path('M0 10L20 0L40 10L20 20ZM8 14V24Q20 32 32 24V14L20 20Z', a.style.color ?? t.accent, tx, ty + 1)
      hits.push({ id: a.id, x, y: start, w, h })
    }
    const outer = rounded(margin, top, inner, bottom - top, t.radius)
    const inset = rounded(
      margin + t.stroke,
      top + t.stroke,
      inner - 2 * t.stroke,
      bottom - top - 2 * t.stroke,
      t.radius - t.stroke,
    )
    path(outer + ' ' + inset, t.frame)
  }
  shapes.push(...foreground)
  hits.push(...columnHits)
  for (const legend of legends) {
    const s = legend.style,
      x = Math.min(width - 100, s.x ?? margin)
    const y =
      page.mode === 'free' ? (s.y ?? 1946) : Math.max(bottom + 40, (s.y ?? 1946) + Math.max(0, bottom - 1888))
    const w = Math.min(width - x, s.width ?? 1017)
    const list = p.categories.filter((a) => !a.hidden && !a.hideOn?.includes(page.id))
    const cols = w >= 650 ? 2 : 1
    const pad = Math.min(w * 0.1, s.padding ?? 56)
    const split = Math.ceil(list.length / cols)
    const left =
      cols === 1
        ? w
        : Math.min(
            w * 0.44,
            Math.max(
              w * 0.29,
              Math.max(
                0,
                ...list.slice(0, split).map((a) => measure(a.name, t.family + t.weight, t.legend)),
              ) +
                t.marker +
                50,
            ),
          )
    const heading = text(
      legend,
      legend.name,
      x + Math.min(w * 0.12, pad + 9),
      y - 11,
      w - pad * 2 - 10,
      t.legend,
      700,
      t.accent,
    )
    const start = shapes.length
    let max = 0
    for (let col = 0; col < cols; col++) {
      const xx = x + pad + (col ? left : 0)
      let yy = y + Math.max(43, heading.height + 8)
      for (const a of list.slice(col * split, (col + 1) * split)) {
        const size = marker(a, xx, yy, true, w * 0.15)
        const ww = (col ? w - left : left) - pad - 14
        const title = text(a, a.name, xx + size + 12, yy + 1, ww - size - 12, t.legend)
        title.draw()
        const h = Math.max(size, title.height)
        hits.push({ id: a.id, x: xx, y: yy, w: ww, h })
        yy += h + 28
      }
      max = Math.max(max, yy - y)
    }
    const h = Math.max(s.height ?? 0, max + 11)
    const content = shapes.splice(start)
    frame(legend, x, y, w, h, t.page, t.accent, 26, 2)
    rect(
      x + 58,
      y - 15,
      Math.min(
        w - 70,
        measure(legend.name, (s.family ?? t.family) + (s.weight ?? 700), s.size ?? t.legend) + 16,
      ),
      heading.height + 6,
      s.background ?? t.page,
    )
    heading.draw()
    shapes.push(...content)
    hits.push({ id: legend.id, x, y, w, h })
  }
  scene.height = Math.max(p.height, courses.length ? bottom + 20 : 0, ...hits.map((a) => a.y + a.h + 20))
  shapes.unshift({
    type: 'path',
    d: rounded(0, 0, width, scene.height, 0),
    x: 0,
    y: 0,
    scale: 1,
    fill: t.page,
  })
  return scene
}
