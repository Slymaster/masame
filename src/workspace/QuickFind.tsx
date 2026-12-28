import { ui } from '../i18n/ui'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { PositionDiagram } from './PositionDiagram'
import { Icon } from '../Icon'
import { lang, t } from '../i18n'
import { findDestinations, type Actions, type Line, type Match } from './finder'
import './quickFind.css'

/** Local navigation. Typing only filters the current line and available destinations. */
export default function QuickFind({ actions, line, close }: { actions: Actions; line: Line | null; close: () => void }) {
  const modal = useRef<HTMLDialogElement>(null), field = useRef<HTMLInputElement>(null)
  const list = useId(), label = ui('Aller à…', 'Go to…', 'Ir a…', 'Ir para…', '跳转到…')
  const [query, setQuery] = useState(''), [id, setId] = useState('')
  const total = line && line.game.moveNumber(line.game.moves.length)
  const matches = findDestinations(query, actions, line, lang)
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
  const empty = line && /^\s*(?:#|coup|move|jugada|jogada)?\s*\d+\s*$/iu.test(query)
    ? (ui('Choisis un numéro de 0 à ', 'Choose a number from 0 to ', 'Elige un número entre 0 y ', 'Escolha um número de 0 a ', '请选择 0 到 ')) + total + '.'
    : line && /^\s*[a-z]\s*\d{1,2}\s*$/iu.test(query)
      ? ui('Aucun coup à cette intersection sur cette branche.',
        'No move at this point on this branch.',
        'No se jugó aquí en esta rama.',
        'Nenhuma jogada neste ponto do ramo.', '当前分支在此坐标没有落子。')
      : ui('Aucun résultat disponible ici.', 'No results available here.', 'No hay resultados disponibles aquí.', 'Nenhum resultado disponível aqui.', '此处没有匹配结果。')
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
          placeholder={line ? (ui('Un coup, une intersection ou un outil', 'A move, a point or a tool', 'Jugada, punto o herramienta', 'Jogada, ponto ou ferramenta', '手数、坐标或工具'))
            : (ui('Un outil ou un réglage', 'A tool or a setting', 'Herramienta o ajuste', 'Ferramenta ou ajuste', '工具或设置'))} />
      </label>
      <p className="quick-hint" id={list + '-hint'}>{line
        ? ui(`Coups 0 à ${total} · Essaie J2, « prises », « notes » ou « caméra ».`,
          `Moves 0 to ${total} · Try J2, “captures”, “notes” or “camera”.`,
          `Jugadas de 0 a ${total} · Prueba J2, «capturas», «notas» o «cámara».`,
          `Jogadas de 0 a ${total} · Tente J2, “capturas”, “notas” ou “câmera”.`, `第 0 至 ${total} 手 · 可尝试 J2、“captures”、“notes”或“camera”。`)
        : ui('Essaie « caméra », « atelier » ou « raccourcis ».',
          'Try “camera”, “workshop” or “shortcuts”.',
          'Prueba «cámara», «taller» o «atajos».',
          'Tente “câmera”, “ateliê” ou “atalhos”.', '可尝试“camera”、“workshop”或“shortcuts”。')}</p>
      <div className={at !== undefined ? 'quick-results with-position' : 'quick-results'}>
        <div id={list} role="listbox" aria-label={ui('Résultats', 'Results', 'Resultados', 'Resultados', '结果')}>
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
        <span>{matches.length} {matches.length === 1 ? ui('résultat', 'result', 'resultado', 'resultado', '条结果') : ui('résultats', 'results', 'resultados', 'resultados', '条结果')}</span>
        <span aria-hidden="true">↑ ↓ {ui('Choisir', 'Choose', 'Elegir', 'Escolher', '选择')}　↵ {ui('Ouvrir', 'Open', 'Abrir', 'Abrir', '打开')}</span>
      </>}</footer>
    </div>
  </dialog>
}
