import type { ComponentType } from 'react'
import type { IconName } from './controls.tsx'
import type { ProjectBase } from './project.ts'
import { planModule } from './planModule.tsx'
import { scheduleModule } from './schedule/module.tsx'
export interface EditorModule {
  kind: string
  title: string
  icon: IconName
  choices: { name: string; run: () => void }[]
  launcher?: { dialog: string; Component: ComponentType }
  Editor: ComponentType<{ left: boolean; right: boolean; dialog: string }>
  controls: () => {
    preview: boolean
    zoom: number
    ready: boolean
    setZoom: (n: number) => void
    setPreview: (v: boolean) => void
  }
  settings: string
  exportDialog: string
  keys: Record<string, () => void>
}
export const modules: EditorModule[] = [planModule, scheduleModule]
export function moduleFor(p: ProjectBase) {
  return modules.find((m) => m.kind === p.kind)!
}
