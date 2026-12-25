import { register, save } from '../store.ts'
import {
  type ScheduleProject,
  type ScheduleView,
  type Schedule,
  normalizeSchedules,
  parseSchedule,
  activeSheet,
} from './model.ts'

const binding = register<ScheduleProject>({
  kind: 'schedule',
  parse: parseSchedule,
  normalize: normalizeSchedules,
  colors(project, prev) {
    const recent = new Set<string>()
    const old = new Map(prev.scheduling.sheets.map((s) => [s.id, s]))
    for (const s of project.scheduling.sheets) {
      const before = old.get(s.id)
      for (const preset of ['Classic', 'Academic'] as const) {
        for (const [key, value] of Object.entries(s.themes[preset])) {
          if (
            typeof value === 'string' &&
            value.startsWith('#') &&
            before?.themes[preset][key as keyof typeof s.themes.Classic] !== value
          )
            recent.add(value)
        }
      }
      const styles = new Map(
        [...(before?.groups ?? []), ...(before?.events ?? []), ...(before?.merges ?? [])].map((a) => [
          a.id,
          a.style,
        ]),
      )
      for (const item of [...s.groups, ...s.events, ...s.merges])
        for (const [key, value] of Object.entries(item.style)) {
          if (
            typeof value === 'string' &&
            value.startsWith('#') &&
            styles.get(item.id)?.[key as keyof typeof item.style] !== value
          )
            recent.add(value)
        }
    }
    return [...recent]
  },
})
export const scheduleSession = () => binding.session()
export const edit = binding.edit.bind(binding)
export function scheduleView(change: Partial<ScheduleView>) {
  const session = scheduleSession(),
    project = session.project
  save({
    ...session,
    project: {
      ...project,
      scheduling: { ...project.scheduling, view: { ...project.scheduling.view, ...change } },
    },
  })
}
export const updateSchedule = (
  action: string,
  fn: (s: Schedule, p: ScheduleProject, v: ScheduleView) => void,
) => edit(action, (p) => fn(activeSheet(p)!, p, p.scheduling.view))
