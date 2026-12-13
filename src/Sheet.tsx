import { useEffect, useLayoutEffect, useRef } from 'react'
import { isMobile } from './platform'
import { t } from './i18n'

/** A modal side sheet: Esc (before the app's shortcuts) and the backdrop close it; focus goes in, then back to the opener. */
export function Sheet({ title, onClose, onEscape, opener, focus, preview, heading, page, children }: {
  onEscape?: () => void // optional nested view to dismiss before the sheet itself
  preview?: boolean; heading?: React.ReactNode; page?: string
  title: string; onClose: () => void; opener: HTMLElement | null; focus?: string; children: React.ReactNode // focus: a selector to start on
}) {
  const ref = useRef<HTMLElement>(null), close = useRef(onClose)
  close.current = onEscape ?? onClose
  useLayoutEffect(() => {
    if (page !== undefined && ref.current) ref.current.scrollTop = 0
  }, [page])
  useEffect(() => {
    const box = ref.current
    const target = focus && box?.querySelector<HTMLElement>(focus)
    ;(target || box)?.focus({ preventScroll: true })
    if (!isMobile && target && box) {
      const rect = target.getBoundingClientRect()
      const header = box.querySelector('header')?.getBoundingClientRect()
      if (rect.bottom > box.getBoundingClientRect().bottom || rect.top < (header?.bottom ?? 0)) {
        target.scrollIntoView({ block: 'nearest' })
      }
    }
    return () => { opener?.focus() } // after the commit that drops .stage's inert
  }, [opener, focus])
  // A lazy sheet can paint before passive effects run. Handle even the first
  // Escape or Tab, while leaving focus restoration until the opener is usable.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); return }
      // The phone's bottom navigation remains accessible while a sheet is open.
      const box = ref.current
      if (isMobile || e.key !== 'Tab' || !box) return
      const items = [...box.querySelectorAll<HTMLElement>('button, input, select, textarea, summary, a[href], [tabindex]')]
        .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]') && el.getClientRects().length)
      const i = items.indexOf(document.activeElement as HTMLElement)
      if (i < 0 || (e.shiftKey ? i === 0 : i === items.length - 1)) {
        e.preventDefault()
        ;(items[e.shiftKey ? items.length - 1 : 0] ?? box).focus()
      }
    }
    addEventListener('keydown', onKey, true)
    return () => removeEventListener('keydown', onKey, true)
  }, [])
  return (
    <div className={preview ? 'sheet-back studio-back' : 'sheet-back'} onClick={onClose}>
      <aside className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} onClick={e => e.stopPropagation()}>
        <header>
          <h2 className="title">{title}</h2>
          <button className="close" onClick={onClose} aria-label={t.close} title={t.closeHint}>×</button>
          {heading}
        </header>
        {children}
      </aside>
    </div>
  )
}
