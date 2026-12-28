import { ui } from '../i18n/ui'
import { lazy, Suspense, useRef, useState, type ReactNode } from 'react'
import type { Surface } from './CompareBoards'
import type { Fork } from './variations'
import type { Entry } from './branchLookup'

const Chooser = lazy(() => import('./VariationChooser'))

export type Choice = {
  fork: Fork; surface: Surface; size: number; current: number; initialStep: number
  side?: 0 | 1; except?: number
}

export function ChooseVariation({ children, label, onChoose, ...choice }: Choice & {
  children: ReactNode; label: string; onChoose: (row: Entry) => void
}) {
  const [open, show] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const finish = (row?: Entry) => {
    show(false)
    trigger.current?.focus({ preventScroll: true })
    if (row) onChoose(row)
  }
  return <>
    <button className="choose-variation" ref={trigger} type="button" title={label} aria-label={label} aria-haspopup="dialog"
      onKeyDown={e => {
        // The lazy sheet may still be loading. Escape must not close the underlying reader.
        if (!open) return
        e.stopPropagation()
        if (e.key === 'Escape') { e.preventDefault(); finish() }
      }}
      onClick={e => { e.currentTarget.focus({ preventScroll: true }); show(true) }}>{children}</button>
    {open && <Suspense fallback={<span className="vm-loading" role="status">{ui('Lecture…', 'Reading…', 'Leyendo…', 'Lendo…', '读取中…')}</span>}>
      <Chooser {...choice} finish={finish} />
    </Suspense>}
  </>
}
