/** Shared metadata. Each editor owns its document, view and history. */
export interface ProjectBase {
  version: 3
  kind: string
  id: string
  name: string
  created: number
  modified: number
  colors: string[]
}
export const id = () => crypto.randomUUID()
export function metadata<K extends string>(kind: K, name: string) {
  const created = Date.now()
  return { version: 3 as const, kind, id: id(), name, created, modified: created, colors: [] }
}
export type Style = {
  color: string
  background: string
  border: string
  stroke: number
  radius: number
  marker: string
  family: string
  size: number
  weight: number
  leading: number
  align: string
  padding: number
  margin: number
  x: number
  y: number
  width: number
  height: number
}
export interface Snapshot<P extends ProjectBase = ProjectBase> {
  project: P
  action: string
}
export interface Session<P extends ProjectBase = ProjectBase> {
  project: P
  past: Snapshot<P>[]
  future: Snapshot<P>[]
}
