import { useId, useLayoutEffect, useRef, useState } from 'react'
import { PositionDiagram } from './PositionDiagram'
import { Icon } from '../Icon'
import { lang, t } from '../i18n'
import { findDestinations, type Actions, type Line, type Match } from './finder'
import './quickFind.css'

/** Local navigation. Typing only filters the current line and available destinations. */
export default function QuickFind({ actions, line, close }: { actions: Actions; line: Line | null; close: () => void }) {
  const fr = lang === 'fr'
  const modal = useRef<HTMLDialogElement>(null), field = useRef<HTMLInputElement>(null)
  const list = useId(), label = fr ? 'Aller à…' : 'Go to…'
  const [query, setQuery] = useState(''), [id, setId] = useState('')
  const total = line && line.game.moveNumber(line.game.moves.length)
  const matches = findDestinations(query, actions, line, fr)
  const selected = Math.max(0, matches.findIndex(m => m.id === id))
  const active = matches[selected]
  const at = active?.at
  const note = line && at !== undefined ? line.game.nodes[at].data.C?.[0]?.trim() : ''
  const option = (m: Match) => `${list}-${m.id}`

  useLayoutEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    field.current?.focus()
    return () => dialog.close()
  }, [])
  useLayoutEffect(() => {
    modal.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [query, active?.id])
  const leave = (chosen?: Match) => {
    // Restore focus before opening a sheet so its own return target is the original control.
    modal.current?.close()
    close()
    chosen?.run()
  }
  const empty = line && /^\s*(?:#|coup|move)?\s*\d+\s*$/iu.test(query)
    ? (fr ? 'Choisis un numéro de 0 à ' : 'Choose a number from 0 to ') + total + '.'
    : line && /^\s*[a-z]\s*\d{1,2}\s*$/iu.test(query)
      ? fr ? 'Aucun coup à cette intersection sur cette branche.' : 'No move at this point on this branch.'
      : fr ? 'Aucun résultat disponible ici.' : 'No results available here.'
  return <dialog ref={modal} className="quick-find" aria-label={label}
    onCancel={e => { e.preventDefault(); leave() }}
    onClick={e => { if (e.target === e.currentTarget) leave() }}
    onKeyDown={e => {
      e.stopPropagation()
      if (e.nativeEvent.isComposing) return
      if (e.key === 'Escape') { e.preventDefault(); leave() }
      if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
      if (e.key === 'Enter' && e.target === field.current) {
        e.preventDefault()
        if (!e.repeat && active) leave(active)
      }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && active) {
        e.preventDefault()
        field.current?.focus()
        const n = matches.length
        setId(matches[(selected + (e.key === 'ArrowDown' ? 1 : -1) + n) % n].id)
      }
    }}>
    <div className="quick-box">
      <header>
        <h2>{label}</h2>
        <button aria-label={t.close} title={t.closeHint} onClick={() => leave()}>×</button>
      </header>
      <label className="quick-field">
        <Icon name="search" />
        <input ref={field} role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded="true" aria-controls={list}
          aria-activedescendant={active && option(active)} aria-describedby={list + '-hint'}
          autoComplete="off" spellCheck={false} autoCapitalize="none" maxLength={90} value={query}
          onChange={e => { setQuery(e.target.value); setId('') }}
          placeholder={line ? (fr ? 'Un coup, une intersection ou un outil' : 'A move, a point or a tool')
            : (fr ? 'Un outil ou un réglage' : 'A tool or a setting')} />
      </label>
      <p className="quick-hint" id={list + '-hint'}>{line
        ? fr ? `Coups 0 à ${total} · Essaie J2, « prises », « notes » ou « caméra ».` : `Moves 0 to ${total} · Try J2, “captures”, “notes” or “camera”.`
        : fr ? 'Essaie « caméra », « atelier » ou « raccourcis ».' : 'Try “camera”, “workshop” or “shortcuts”.'}</p>
      <div className={at !== undefined ? 'quick-results with-position' : 'quick-results'}>
        <div id={list} role="listbox" aria-label={fr ? 'Résultats' : 'Results'}>
          {matches.map((m, i) => <div role="option" id={option(m)} key={m.id} aria-selected={i === selected}
            onPointerMove={e => {
              if (m.at !== undefined && e.pointerType === 'mouse' && (e.movementX || e.movementY)) setId(m.id)
            }}
            onPointerDown={e => { if (e.pointerType === 'mouse') e.preventDefault() }}
            onClick={() => leave(m)}>
            {m.stone ? <span aria-hidden="true" className={m.stone === 1 ? 'stone b' : 'stone w'} /> : <Icon name={m.icon} />}
            <span className="quick-title">{m.title}</span><small>{m.section}</small>
            {m.hotkey ? <kbd>{m.hotkey}</kbd> : <Icon name="chevron-right" />}
          </div>)}
        </div>
        {line && at !== undefined && <figure>
          <PositionDiagram game={line.game} cursor={at} move={line.game.moves[at - 1] ?? null}
            label={active.title + ' · ' + active.section} />
          {note && <figcaption dir="auto">{note.slice(0, 180)}</figcaption>}
        </figure>}
      </div>
      <footer role="status">{!active ? <span>{empty}</span> : <>
        <span>{matches.length} {fr ? matches.length === 1 ? 'résultat' : 'résultats' : matches.length === 1 ? 'result' : 'results'}</span>
        <span aria-hidden="true">↑ ↓ {fr ? 'Choisir' : 'Choose'}　↵ {fr ? 'Ouvrir' : 'Open'}</span>
      </>}</footer>
    </div>
  </dialog>
}
