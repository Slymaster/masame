import type { KeyboardEvent, ReactNode } from 'react'

/** A single tab stop, with native-like arrow selection and Home/End. */
export function Seg<T extends string | number>({ label, value, options, set, disabled, title, icon }: {
  label: string; value: T; options: [T, string, string?][]; set: (v: T) => void; disabled?: boolean; title?: string; icon?: (v: T) => ReactNode
}) {
  const checked = Math.max(0, options.findIndex(([v]) => value === v))
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return
    const prev = e.key === 'ArrowLeft' || e.key === 'ArrowUp', next = e.key === 'ArrowRight' || e.key === 'ArrowDown'
    if (!prev && !next && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    const radios = e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=radio]')
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : (checked + options.length + (prev ? -1 : 1)) % options.length
    radios[n]?.focus()
    if (options[n] && options[n][0] !== value) set(options[n][0])
  }
  return (
    <div className="seg" role="radiogroup" aria-label={label} aria-disabled={disabled || undefined} title={title} onKeyDown={keys}>
      {options.map(([v, l, tip], i) => <button type="button" key={v} role="radio" aria-checked={value === v}
        tabIndex={i === checked ? 0 : -1} disabled={disabled} title={tip} onClick={e => { set(v); if (e.detail > 0) e.currentTarget.blur() }}>{icon?.(v)}{l}</button>)}
    </div>
  )
}
