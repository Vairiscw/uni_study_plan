import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { loadFonts } from './fonts.ts'
import {
  useEditor,
  set,
  restore,
  history,
  state,
  open,
  reopen,
  importFile,
  home,
  rename,
  restoreStep,
} from './store.ts'
import { id } from './project.ts'
import { download } from './export.ts'
import { Button, Icon } from './controls.tsx'
import { modules, moduleFor, type EditorModule } from './modules.tsx'
import { splitLegacy } from './migration.ts'
import './style.css'
import './menu.css'

function saveFile() {
  const p = state().session!.project
  download(JSON.stringify(p, null, 2), p.name + '.json')
}
function Menu() {
  const { projects, status, dialog } = useEditor()
  const [error, message] = useState('')
  return (
    <main className="home">
      <div className="home-head">
        <div className="brand">
          <Icon name="graduation-cap" size={27} />
          Планограф
        </div>
        <label className="upload">
          <Icon name="folder-open" />
          Открыть JSON
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const input = e.target,
                file = input.files?.[0]
              if (!file) return
              try {
                importFile(await file.text())
              } catch {
                message('Не удалось открыть проект. Проверьте формат JSON.')
              }
              input.value = ''
            }}
          />
        </label>
      </div>
      <div className="home-content">
        <h1>Мои проекты</h1>
        {error && <p className="warning">{error}</p>}
        {status !== 'Сохранено' && <small>{status}</small>}
        <div className="home-sections">
          {modules.map((m) => {
            const list = projects.filter((p) => p.kind === m.kind)
            return (
              <section className="home-section" key={m.kind}>
                <div className="section-title">
                  <Icon name={m.icon} size={21} />
                  <h2>{m.title}</h2>
                  <small>{list.length}</small>
                </div>
                <div className="new-projects">
                  {m.choices.map((choice, i) => (
                    <button key={choice.name} className={i === 0 ? 'new-main' : ''} onClick={choice.run}>
                      <Icon name={i === 0 ? 'plus' : i === 1 ? 'file-text' : 'folder-open'} size={16} />
                      {choice.name}
                    </button>
                  ))}
                </div>
                <div className="catalog">
                  {list.map((p) => (
                    <div key={p.id} className="catalog-item">
                      <button className="catalog-open" onClick={() => reopen(p.id)}>
                        <Icon name="file-text" size={18} />
                        <span>
                          <strong>{p.name || 'Без названия'}</strong>
                          <small>
                            {new Date(p.modified).toLocaleString('ru-RU', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </small>
                        </span>
                      </button>
                      <Button
                        label={'Создать копию · ' + p.name}
                        icon="copy"
                        onClick={() =>
                          open({
                            ...structuredClone(p),
                            id: id(),
                            name: p.name + ' — копия',
                            created: Date.now(),
                            modified: Date.now(),
                          })
                        }
                      />
                    </div>
                  ))}
                  {!list.length && <p className="catalog-empty">Пока нет проектов</p>}
                </div>
              </section>
            )
          })}
        </div>
      </div>
      {modules.map((m) => (m.launcher?.dialog === dialog ? <m.launcher.Component key={m.kind} /> : null))}
    </main>
  )
}
function HistoryDialog() {
  const { session } = useEditor()
  return (
    <div
      className="backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) set({ dialog: '' })
      }}
    >
      <div className="modal history" role="dialog" aria-label="История изменений">
        <div className="modal-title">
          <h2>История изменений</h2>
          <Button label="Закрыть" icon="x" onClick={() => set({ dialog: '' })} />
        </div>
        {!session!.past.length && <p>История пока пуста</p>}
        {session!.past
          .map((entry, i) => (
            <button className="wide" key={i} onClick={() => restoreStep(i)}>
              <Icon name="undo-2" />
              {entry.action}
            </button>
          ))
          .reverse()}
      </div>
    </div>
  )
}
function Workspace({ module }: { module: EditorModule }) {
  const { session, status, dialog } = useEditor()
  const p = session!.project
  const { preview, zoom, ready, setZoom, setPreview } = module.controls()
  const [left, toggleLeft] = useState(innerWidth > 920)
  const [right, toggleRight] = useState(innerWidth > 920)
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      )
        return
      if (e.key === 'Escape') {
        if (state().dialog) set({ dialog: '' })
        else if (ready) module.keys.Escape?.()
        return
      }
      if (state().dialog) return
      if (e.key === 'Delete' && !preview && ready) module.keys.Delete?.()
      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase()
        const action =
          k === 's'
            ? saveFile
            : k === 'z'
              ? () => history(!e.shiftKey)
              : ready && !preview
                ? module.keys[k]
                : undefined
        if (action) {
          e.preventDefault()
          action()
        }
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [module, ready, preview])
  return (
    <main className="editor">
      <header>
        <button className="brand home-button" onClick={home} aria-label="Мои проекты" title="Мои проекты">
          <Icon name="layout-grid" size={19} />
          Мои проекты
        </button>
        <div className="divider" />
        <Button label="Сохранить JSON · Ctrl+S" icon="save" onClick={saveFile} />
        <Button
          label="Отменить · Ctrl+Z"
          icon="undo-2"
          disabled={!session!.past.length}
          onClick={() => history(true)}
        />
        <Button
          label="Повторить · Ctrl+Shift+Z"
          icon="redo-2"
          disabled={!session!.future.length}
          onClick={() => history(false)}
        />
        <div className="project-title">
          <input aria-label="Название проекта" value={p.name} onChange={(e) => rename(e.target.value)} />
          <small>{status}</small>
        </div>
        <select
          className="zoom"
          aria-label="Масштаб"
          value={zoom}
          disabled={!ready}
          onChange={(e) => setZoom(+e.target.value)}
        >
          <option value="0">Вписать</option>
          {Array.from(new Set([0.25, 0.5, 0.75, 1, 1.5, 2, 3, zoom]))
            .sort((a, b) => a - b)
            .filter((n) => n > 0)
            .map((n) => (
              <option key={n} value={n}>
                {Math.round(n * 100)}%
              </option>
            ))}
        </select>
        <div className="mode">
          <Button
            icon="pen-line"
            label="Редактор"
            className={!preview ? 'active' : ''}
            onClick={() => setPreview(false)}
          >
            Редактор
          </Button>
          <Button
            icon="eye"
            label="Предпросмотр"
            disabled={!ready}
            className={preview ? 'active' : ''}
            onClick={() => setPreview(true)}
          >
            Предпросмотр
          </Button>
        </div>
        <Button
          icon="settings-2"
          label="Настройки документа"
          disabled={!ready}
          onClick={() => set({ dialog: module.settings })}
        />
        <Button
          icon="download"
          label="Экспорт"
          className="primary"
          disabled={!ready}
          onClick={() => set({ dialog: module.exportDialog })}
        >
          Экспорт
        </Button>
      </header>
      <div className="workspace">
        <module.Editor left={left} right={right} dialog={dialog} />
        {!preview && ready && (
          <>
            <Button
              icon="panel-left"
              label="Левая панель"
              className="toggle left-toggle"
              onClick={() => {
                toggleLeft(!left)
                if (innerWidth <= 920) toggleRight(false)
              }}
            />
            <Button
              icon="panel-right"
              label="Правая панель"
              className="toggle right-toggle"
              onClick={() => {
                toggleRight(!right)
                if (innerWidth <= 920) toggleLeft(false)
              }}
            />
          </>
        )}
      </div>
      {dialog === 'history' && <HistoryDialog />}
    </main>
  )
}
function App() {
  const { session } = useEditor()
  return session ? <Workspace key={session.project.id} module={moduleFor(session.project)} /> : <Menu />
}
const root = createRoot(document.getElementById('root')!)
async function init() {
  const embedded = document.getElementById('embedded-fonts')?.textContent
  const files: Record<string, string> = embedded ? JSON.parse(embedded) : {}
  await loadFonts(async (path) => {
    if (files[path]) return Uint8Array.from(atob(files[path]), (c) => c.charCodeAt(0))
    const response = await fetch(path)
    if (!response.ok) throw Error(path)
    return new Uint8Array(await response.arrayBuffer())
  })
  try {
    await restore(splitLegacy)
  } catch {
    set({ status: 'Хранилище недоступно' })
  }
  root.render(<App />)
}
init().catch((e) => root.render(<p>Не удалось запустить редактор. {String(e)}</p>))
