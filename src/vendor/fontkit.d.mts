interface Font {
  unitsPerEm: number
  layout(text: string): { glyphs: { advanceWidth: number }[] }
}
declare const fontkit: { create(data: Uint8Array): Font }
export default fontkit
