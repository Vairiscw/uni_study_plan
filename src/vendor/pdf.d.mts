interface Page {
  pushOperators(...ops: unknown[]): void
  drawText(text: string, options: object): void
  drawImage(image: unknown, options: object): void
}
interface Document {
  registerFontkit(kit: unknown): void
  setTitle(title: string): void
  addPage(size: number[]): Page
  embedFont(data: Uint8Array, opts: object): Promise<unknown>
  embedPng(data: Uint8Array): Promise<unknown>
  save(): Promise<Uint8Array>
}
declare const pdf: {
  PDFDocument: {
    create(): Promise<Document>
    load(data: Uint8Array): Promise<{
      context: { enumerateIndirectObjects(): [unknown, unknown][] }
      getPages(): { getSize(): { width: number; height: number } }[]
    }>
  }
  rgb(r: number, g: number, b: number): unknown
  drawSvgPath(d: string, opts: object): { toString(): string }[]
  PDFOperator: { of(name: string): unknown }
}
export default pdf
