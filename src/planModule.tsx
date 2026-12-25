import { useMemo, useState } from 'react'
import { open, set } from './store.ts'
import { create, find, linked } from './model.ts'
import { planSession, view, select, copy, canPaste, paste, jump } from './planStore.ts'
import { layout } from './layout.ts'
import { Structure, erase } from './Structure.tsx'
import { Inspector } from './Inspector.tsx'
import { Canvas } from './Canvas.tsx'
import { Dialogs } from './Dialogs.tsx'
import { Icon } from './controls.tsx'
import type { EditorModule } from './modules.tsx'
function PlanEditor({ left, right, dialog }: { left: boolean; right: boolean; dialog: string }) {
  const p = planSession().project
  const [menu, context] = useState<{ x: number; y: number } | null>(null)
  const scenes = useMemo(
    () => p.pages.map((page) => layout(p, page)),
    [p.pages, p.theme, p.courses, p.width, p.height, p.categories],
  )
  const active = find(p, p.view.selected[0])
  return (
    <>
      {!p.view.preview && left && <Structure p={p} />}
      <Canvas scenes={scenes} setMenu={context} />
      {!p.view.preview && right && <Inspector p={p} scene={scenes.find((s) => s.page.id === p.view.page)!} />}
      {menu && active && (
        <>
          <div className="menu-dismiss" onPointerDown={() => context(null)} />
          <div
            className="context"
            style={{ left: Math.min(menu.x, innerWidth - 222), top: Math.min(menu.y, innerHeight - 254) }}
            onClick={() => context(null)}
          >
            <button onClick={copy}>
              <Icon name="copy" />
              Копировать<small>Ctrl+C</small>
            </button>
            <button onClick={() => paste()} disabled={!canPaste()}>
              Вставить<small>Ctrl+V</small>
            </button>
            <button onClick={() => paste(true)}>
              Дублировать<small>Ctrl+D</small>
            </button>
            {linked(active) && (
              <button onClick={() => jump(active.id, true)}>
                <Icon name="link-2" />
                Связанная страница
              </button>
            )}
            <button onClick={() => set({ dialog: 'add' })}>
              <Icon name="plus" />
              Добавить элемент
            </button>
            <button onClick={erase}>
              <Icon name="trash-2" />
              Удалить<small>Delete</small>
            </button>
          </div>
        </>
      )}
      <Dialogs scenes={scenes} key={dialog} />
    </>
  )
}
export const planModule: EditorModule = {
  kind: 'plan',
  title: 'Учебные планы',
  icon: 'book-open',
  choices: [
    { name: 'Пустой план', run: () => open(create(false)) },
    { name: 'Программная инженерия', run: () => open(create(true)) },
  ],
  Editor: PlanEditor,
  controls: () => {
    const { preview, zoom } = planSession().project.view
    return {
      preview,
      zoom,
      ready: true,
      setZoom: (zoom) => view({ zoom }),
      setPreview: (preview) => view({ preview }),
    }
  },
  settings: 'settings',
  exportDialog: 'export',
  keys: { Escape: () => select(''), Delete: erase, c: copy, v: () => paste(), d: () => paste(true) },
}
