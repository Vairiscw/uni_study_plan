import React, { useState } from 'react'
import icons from './icons.json'
import { state } from './store.ts'

export type IconName = keyof typeof icons
export function Icon({ name, size = 17 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name].map(([tag, props], i) =>
        React.createElement(tag as string, { ...(props as object), key: i }),
      )}
    </svg>
  )
}
export function Button({
  icon,
  label,
  children,
  ...rest
}: { icon: IconName; label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button aria-label={label} title={label} {...rest}>
      <Icon name={icon} />
      {children}
    </button>
  )
}
export function Field({
  label,
  value,
  onChange,
  area = false,
}: {
  label: string
  value: string
  onChange: (s: string) => void
  area?: boolean
}) {
  const [draft, setDraft] = useState<string>()
  const props = {
    value: draft ?? value,
    'aria-label': label,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value),
    onBlur: () => {
      if (draft !== undefined && draft !== value) onChange(draft)
      setDraft(undefined)
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.key === 'Escape') {
        const field = e.currentTarget
        setDraft(undefined)
        setTimeout(() => field.blur(), 0)
      }
      if (e.key === 'Enter' && (!area || e.ctrlKey)) e.currentTarget.blur()
    },
  }
  return (
    <label className="field">
      {label}
      {area ? <textarea rows={3} {...props} /> : <input {...props} />}
    </label>
  )
}
export function Numeric({
  label,
  value,
  onChange,
  min = 0,
  max = 10000,
  step = 1,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  min?: number
  max?: number
  step?: number
}) {
  return (
    <label className="numeric">
      {label}
      <input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          if (e.target.value !== '') onChange(Math.max(min, Math.min(max, +e.target.value)))
        }}
      />
    </label>
  )
}
export function Choice({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (s: string) => void
  options: [string, string][]
}) {
  return (
    <label className="field">
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([k, v]) => (
          <option value={k} key={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  )
}
const toHex = (rgb: number[]) =>
  '#' +
  rgb
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
export function Color({
  label,
  value,
  onChange,
  reset,
}: {
  label: string
  value: string
  onChange: (s: string) => void
  reset?: () => void
}) {
  const [show, setShow] = useState(false)
  const rgb = [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16))
  function update(c: string) {
    if (/^#[a-f0-9]{6}$/i.test(c)) onChange(c.toUpperCase())
  }
  return (
    <div className="color">
      <button onClick={() => setShow(!show)} aria-label={label} aria-expanded={show}>
        <i style={{ background: value }} />
        {label}
        <span>{value}</span>
      </button>
      {reset && <Button icon="undo-2" label="Вернуть цвет темы" onClick={reset} />}
      {show && (
        <div className="picker">
          <input
            type="color"
            aria-label={'Выбрать ' + label}
            value={value}
            onChange={(e) => update(e.target.value)}
          />
          <Field label="HEX" value={value} onChange={(s) => update(s.startsWith('#') ? s : '#' + s)} />
          <div className="pair">
            {rgb.map((v, i) => (
              <Numeric
                key={i}
                label={'RGB'[i]}
                value={v}
                max={255}
                onChange={(n) => update(toHex(rgb.map((a, j) => (j === i ? n : a))))}
              />
            ))}
          </div>
          <div className="swatches">
            {state().session!.project.colors.map((c) => (
              <button key={c} title={c} style={{ background: c }} onClick={() => update(c)} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
export function Section({
  name,
  children,
  open = true,
}: {
  name: string
  children: React.ReactNode
  open?: boolean
}) {
  return (
    <details open={open}>
      <summary>
        {name}
        <Icon name="chevron-down" size={14} />
      </summary>
      {children}
    </details>
  )
}
