import kit from './vendor/fontkit.mjs'
import pdf from './vendor/pdf.mjs'
import zip from './vendor/fflate.mjs'

import { fonts } from './fonts.ts'
import type { Scene } from './scene.ts'

const escape = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const encode = (buf: Uint8Array) =>
  Array.from({ length: Math.ceil(buf.length / 8192) }, (_, i) =>
    String.fromCharCode(...buf.slice(i * 8192, i * 8192 + 8192)),
  ).join('')
export function svg(scene: Scene) {
  const used = new Set(scene.shapes.flatMap((a) => (a.type === 'text' ? [a.family + a.weight] : [])))
  const css = [...used]
    .map(
      (key) =>
        `@font-face{font-family:${key.slice(0, -3)};font-weight:${key.slice(-3)};src:url(data:font/ttf;base64,${btoa(encode(fonts.get(key)!))})}`,
    )
    .join('')
  const content = scene.shapes
    .map((a) => {
      if (a.type === 'image')
        return `<image href="${escape(a.url)}" x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}"/>`
      if (a.type === 'path')
        return `<path fill="${a.fill}" fill-rule="evenodd" transform="translate(${a.x} ${a.y}) scale(${a.scale})" d="${a.d}"/>`
      return `<text x="${a.x}" y="${a.y}" fill="${a.fill}" font-size="${a.size}" font-weight="${a.weight}" font-family="${a.family}" font-kerning="none" style="font-variant-ligatures:none" xml:space="preserve">${escape(a.text)}</text>`
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}" height="${scene.height}" viewBox="0 0 ${scene.width} ${scene.height}"><defs><style>${css}</style></defs>${content}</svg>`
}
async function raster(url: string, w: number, h: number) {
  const image = new Image()
  image.src = url
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(w)
  canvas.height = Math.ceil(h)
  const ctx = canvas.getContext('2d')!
  const factor = Math.min(w / image.width, h / image.height)
  const width = image.width * factor,
    height = image.height * factor
  ctx.drawImage(image, (w - width) / 2, (h - height) / 2, width, height)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve))
  if (!blob) throw Error('Размер изображения слишком велик')
  return new Uint8Array(await blob.arrayBuffer())
}
export async function makePDF(scenes: Scene[], title: string) {
  const color = (hex: string) =>
    pdf.rgb(...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]))
  const doc = await pdf.PDFDocument.create()
  doc.setTitle(title)
  doc.registerFontkit(kit)
  const embedded = new Map<string, unknown>()
  for (const scene of scenes) {
    const page = doc.addPage([scene.width, scene.height])
    for (const a of scene.shapes) {
      const y = scene.height - a.y
      if (a.type === 'path') {
        const ops = pdf.drawSvgPath(a.d, { x: a.x, y, color: color(a.fill), scale: a.scale })
        page.pushOperators(...ops.map((op) => (op.toString() === 'f' ? pdf.PDFOperator.of('f*') : op)))
      }
      if (a.type === 'text') {
        const key = a.family + a.weight
        if (!embedded.has(key))
          embedded.set(
            key,
            await doc.embedFont(fonts.get(key)!, { subset: true, features: { kern: false, liga: false } }),
          )
        page.drawText(a.text, { x: a.x, y, size: a.size, color: color(a.fill), font: embedded.get(key) })
      }
      if (a.type === 'image') {
        const png = await raster(a.url, a.w * 2, a.h * 2)
        const image = await doc.embedPng(png)
        page.drawImage(image, { x: a.x, y: y - a.h, width: a.w, height: a.h })
      }
    }
  }
  return doc.save()
}
export function download(data: BlobPart, name: string) {
  const url = URL.createObjectURL(new Blob([data]))
  const a = document.createElement('a')
  a.href = url
  a.download = name.replace(/[\\/:*?"<>|]/g, '_')
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export async function exportFile(scenes: Scene[], name: string, format: string) {
  if (format === 'pdf')
    return download((await makePDF(scenes, name)) as Uint8Array<ArrayBuffer>, name + '.pdf')
  const files: Record<string, Uint8Array> = {}
  for (const [i, scene] of scenes.entries()) {
    const data = svg(scene)
    const url = URL.createObjectURL(new Blob([data], { type: 'image/svg+xml' }))
    try {
      files['page-' + (i + 1) + '.' + format] =
        format === 'svg' ? new TextEncoder().encode(data) : await raster(url, scene.width, scene.height)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  const bytes = scenes.length === 1 ? Object.values(files)[0] : zip.zipSync(files)
  download(bytes as Uint8Array<ArrayBuffer>, name + '.' + (scenes.length === 1 ? format : 'zip'))
}
