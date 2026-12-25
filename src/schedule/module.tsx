import { open, set, save } from '../store.ts'
import type { EditorModule } from '../modules.tsx'
import { createScheduleProject, activeSheet, createSchedule, activate } from './model.ts'
import { scheduleSession, scheduleView } from './store.ts'
import { copyEvents, pasteEvents, eraseSchedule, joinRequest } from './actions.ts'
import { ScheduleEditor, ScheduleDialogs, ImportProject } from './Editor.tsx'
import './style.css'
function ScheduleWorkspace({ left, right, dialog }: { left: boolean; right: boolean; dialog: string }) {
  const p = scheduleSession().project
  return (
    <>
      <ScheduleEditor p={p} left={left} right={right} />
      <ScheduleDialogs p={p} key={dialog} />
    </>
  )
}
function createScheduleDocument(empty: boolean) {
  const p = createScheduleProject()
  const s = createSchedule(p, empty)
  p.scheduling.sheets.push(s)
  activate(p, s.id)
  open(p)
}
export const scheduleModule: EditorModule = {
  kind: 'schedule',
  title: 'Расписания',
  icon: 'layout-grid',
  choices: [
    { name: 'Стандартная сетка ВШПИ', run: () => createScheduleDocument(false) },
    { name: 'Пустое расписание', run: () => createScheduleDocument(true) },
    { name: 'Импорт XLSX', run: () => set({ dialog: 'importSchedule' }) },
  ],
  Editor: ScheduleWorkspace,
  launcher: { dialog: 'importSchedule', Component: ImportProject },
  controls: () => {
    const p = scheduleSession().project
    return {
      preview: p.preview,
      zoom: p.scheduling.view.zoom,
      ready: !!activeSheet(p),
      setZoom: (zoom) => scheduleView({ zoom }),
      setPreview: (preview) => save({ ...scheduleSession(), project: { ...p, preview } }),
    }
  },
  settings: 'scheduleSettings',
  exportDialog: 'scheduleExport',
  keys: {
    Escape: () => scheduleView({ selected: [], range: undefined, selecting: false, highlight: '' }),
    Delete: eraseSchedule,
    c: copyEvents,
    v: () => pasteEvents(),
    d: () => pasteEvents(true),
    m: joinRequest,
  },
}
