export interface Box {
  x: number
  y: number
  w: number
  h: number
}
export type Shape =
  | { type: 'path'; d: string; x: number; y: number; scale: number; fill: string }
  | {
      type: 'text'
      x: number
      y: number
      text: string
      family: string
      weight: number
      size: number
      fill: string
    }
  | ({ type: 'image'; url: string } & Box)
export interface Hit extends Box {
  id: string
  parent?: string
  index?: number
}
export interface Scene {
  width: number
  height: number
  shapes: Shape[]
  hits: Hit[]
  page: { id: string; name: string }
}
export const rounded = (x: number, y: number, w: number, h: number, r: number) => {
  r = Math.max(0, Math.min(w / 2, h / 2, r))
  if (!r) return 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h-' + w + 'Z'
  const k = r * 0.55228475
  return `M${x + r} ${y}H${x + w - r}C${x + w - r + k} ${y} ${x + w} ${y + r - k} ${x + w} ${y + r}V${y + h - r}C${x + w} ${y + h - r + k} ${x + w - r + k} ${y + h} ${x + w - r} ${y + h}H${x + r}C${x + r - k} ${y + h} ${x} ${y + h - r + k} ${x} ${y + h - r}V${y + r}C${x} ${y + r - k} ${x + r - k} ${y} ${x + r} ${y}Z`
}
