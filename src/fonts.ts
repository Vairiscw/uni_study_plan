import kit from './vendor/fontkit.mjs'
export const families = ['Inter', 'Roboto']
export const weights = [400, 500, 600, 700]
export const fonts = new Map<string, Uint8Array>()
const metrics = new Map<string, ReturnType<typeof kit.create>>()
const cache = new Map<string, number>()
export async function loadFonts(read: (path: string) => Promise<Uint8Array>) {
  await Promise.all(
    families.flatMap((family) =>
      weights.map(async (weight) => {
        const key = family + weight
        const data = await read('fonts/' + key.toLowerCase() + '.ttf')
        fonts.set(key, data)
        metrics.set(key, kit.create(data))
        if (typeof document !== 'undefined') {
          const face = new FontFace(family, data as Uint8Array<ArrayBuffer>, { weight: String(weight) })
          document.fonts.add(await face.load())
        }
      }),
    ),
  )
}
export function measure(text: string, key: string, size: number) {
  const id = key + ' ' + text
  let value = cache.get(id)
  if (value === undefined) {
    const font = metrics.get(key)!
    value = font.layout(text).glyphs.reduce((sum, g) => sum + g.advanceWidth, 0) / font.unitsPerEm
    if (cache.size > 10000) cache.clear()
    cache.set(id, value)
  }
  return value * size
}
export function wrap(text: string, width: number, key: string, size: number) {
  const lines: string[] = []
  for (const part of text.split('\n')) {
    let row = ''
    for (const word of part.split(/\s+/)) {
      const next = row ? row + ' ' + word : word
      if (measure(next, key, size) <= width) {
        row = next
        continue
      }
      if (row) lines.push(row)
      row = ''
      if (measure(word, key, size) <= width) {
        row = word
        continue
      }
      for (const char of word) {
        if (row && measure(row + char, key, size) > width) {
          lines.push(row)
          row = ''
        }
        row += char
      }
    }
    lines.push(row)
  }
  return lines
}
