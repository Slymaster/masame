import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { positionAfter, type GameNode, type Sign } from '../game'
import { lang, t } from '../i18n'
import { Icon } from '../Icon'
import { Position } from './CompareBoards'
import type { Choice } from './ChooseVariation'
import { variationSearch, heading, shortLabel, type Entry } from './branchLookup'
import { diagram, hasMarkup, markedAt } from './markup'
import './variationChooser.css'

const PAGE = 12
const words = (fr: string, en: string) => lang === 'fr' ? fr : en
function excerpt(text: string) {
  if (text.length <= 180) return text
  const chars = Array.from(text.slice(0, 362))
  return chars.length > 180 ? chars.slice(0, 180).join('') + '…' : text
}

function description(node: GameNode, size: number) {
  const move = node.move!
  if (move.setup) return node.stones ? words('Placement', 'Setup') : 'Note'
  const color = t.color(move.sign)
  return move.vertex ? t.libraryPreview.move(move.sign, shortLabel(node, size, lang === 'fr')) : color + ' ' + t.passed
}

function Preview({ row, fork, size, surface, step }: Pick<Choice, 'fork' | 'size' | 'surface'> & {
  row: Entry; step: (by: number) => void
}) {
  const node = row.nodes[row.hit], move = node.move!
  const { board, number, ink } = useMemo(() => {
    let board = fork.node.board!, number = fork.number
    for (let i = 0; i <= row.hit; i++) {
      const n = row.nodes[i]
      board = n.board ?? positionAfter(board, n)
      if (!n.move?.setup) number++
    }
    return { board, number, ink: hasMarkup(node.data) ? diagram(node.data, size) : undefined }
  }, [fork, row, size, node])
  const label = t.move(number) + ' · ' + description(node, size)
  const lastMove = move.setup || markedAt(ink, move.vertex) ? null : move
  return <figure>
    <Position game={{ board, lastMove, toPlay: -move.sign as Sign }} name={label} surface={surface} diagram={ink} />
    <figcaption>
      <button type="button" aria-disabled={!row.hit} onClick={() => step(-1)}
        aria-label={words('Position précédente', 'Previous position')}><Icon name="chevron-left" /></button>
      <span aria-live="polite">{label}</span>
      <button type="button" aria-disabled={row.hit + 1 === row.nodes.length} onClick={() => step(1)}
        aria-label={words('Position suivante', 'Next position')}><Icon name="chevron-right" /></button>
    </figcaption>
  </figure>
}

/** Preview the matching node only. Escape, including from inside the
 * two-board reader, must not select a continuation or move the cursor. */
export default function VariationChooser({ fork, surface, size, current, initialStep, side, except, finish }: Choice & {
  finish: (row?: Entry) => void
}) {
  const fr = lang === 'fr', list = useId()
  const modal = useRef<HTMLDialogElement>(null), input = useRef<HTMLInputElement>(null)
  const [text, search] = useState('')
  const find = useMemo(() => variationSearch(fork, size, except), [fork, size, except])
  const result = useMemo(() => find(text), [find, text])
  const [selected, setSelected] = useState(() => Math.max(0, result.hits.findIndex(r => r.index === current)))
  const [offset, setOffset] = useState<number | null>(Math.max(0, initialStep))
  const select = (i: number) => { setSelected(i); setOffset(null) }
  const total = result.hits.length
  const first = Math.floor(selected / PAGE) * PAGE, end = Math.min(total, first + PAGE)
  const rows = useMemo(() => result.hits.slice(first, end).map((_, i) => result.at(first + i)), [result, first, end])
  const active = useMemo(() => {
    const row = rows[selected - first]
    if (!row) return
    return offset === null ? row : { ...row, hit: Math.min(row.nodes.length - 1, offset) }
  }, [rows, selected, first, offset])
  const step = (by: number) => {
    if (active) setOffset(Math.max(0, Math.min(active.nodes.length - 1, active.hit + by)))
  }
  const option = (i: number) => list + '-' + i
  const count = fork.node.children.length
  const title = side === undefined ? words('Choisir une variante', 'Choose a variation')
    : side ? words('Variante de droite', 'Right variation') : words('Variante de gauche', 'Left variation')
  const leave = (entry?: Entry) => { modal.current?.close(); finish(entry) }
  const pageBy = (step: number) => {
    input.current?.focus({ preventScroll: true })
    const next = Math.min(total - 1, Math.max(0, selected + step))
    if (next !== selected) select(next)
  }
  useLayoutEffect(() => {
    const d = modal.current!
    d.showModal()
    input.current?.focus({ preventScroll: true })
    return () => d.close()
  }, [])
  useLayoutEffect(() => {
    modal.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [text, selected, offset])
  const context = except === undefined ? count + words(' variantes', ' variations')
    : (side ? words('À gauche, variante ', 'Left, variation ') : words('À droite, variante ', 'Right, variation ')) + (except + 1)
  const action = side === undefined ? words('Ouvrir la variante ', 'Open variation ') : words('Comparer la variante ', 'Compare variation ')
  const placeholder = words('Numéro, point, titre ou note', 'Number, point, title or note')
  return createPortal(<dialog className="variation-chooser" ref={modal} aria-label={title}
    onCancel={e => { e.stopPropagation(); e.preventDefault(); leave() }}
    onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget) leave() }}
    onKeyDown={e => {
      if (e.key !== 'F11') e.stopPropagation()
      if (e.nativeEvent.isComposing) return
      if (e.key === 'Escape') { e.preventDefault(); if (!e.repeat) leave(); return }
      if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || !active) return
      if (e.key === 'Enter' && e.target === input.current) { e.preventDefault(); if (!e.repeat) leave(active); return }
      if ((!text || e.target !== input.current) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault()
        step(e.key === 'ArrowLeft' ? -1 : 1)
      }
      const by = { ArrowUp: -1, ArrowDown: 1, PageUp: -PAGE, PageDown: PAGE }[e.key]
      if (by) { e.preventDefault(); pageBy(by) }
    }}>
    <div className="vc-page">
      <header><h2>{title}</h2>
        <p>{fork.number ? t.move(fork.number) : words('Début', 'Start')} · {context}</p>
        <button type="button" aria-label={t.close} title={t.closeHint} onClick={() => leave()}>×</button>
      </header>
      <div className="vc-options">
        <div className="vc-field"><Icon name="search" />
          <input ref={input} type="text" role="combobox" aria-label={placeholder} placeholder={placeholder}
            aria-expanded="true" aria-controls={list} aria-activedescendant={active ? option(selected) : undefined}
            aria-describedby={list + '-hint'} aria-autocomplete="list" spellCheck={false} autoComplete="off" autoCapitalize="none"
            value={text} maxLength={100} onChange={e => { search(e.currentTarget.value); select(0) }} />
          {!!text && <button type="button" aria-label={words('Effacer la recherche', 'Clear search')}
            onClick={() => { search(''); select(0); input.current?.focus() }}>×</button>}
        </div>
        <p className="vc-hint" id={list + '-hint'}>{words('Premier résultat par variante, jusqu’à la bifurcation suivante.', 'First match in each variation, up to the next fork.')}</p>
        <div id={list} role="listbox" aria-label={words('Variantes', 'Variations')}>
          {rows.map((entry, j) => {
            const at = first + j, row = at === selected && active ? active : entry
            const { index, nodes, hit } = row, node = nodes[hit]
            const start = Math.max(0, Math.min(hit - 1, nodes.length - 4))
            const moves = nodes.slice(start, start + 4)
            const title = excerpt(heading(node))
            const label = title || description(node, size)
            const note = node.data.N?.[0]?.trim() && node.data.C?.[0]?.trim()
            const line = moves.map(n => description(n, size)).join(' · ')
            return <div key={index} id={option(at)} role="option" aria-selected={at === selected}
              aria-label={t.variation(index + 1, count) + (title ? ' · ' + title : '') + ' · ' + line} aria-posinset={at + 1} aria-setsize={total}
              onPointerDown={e => {
                if (e.pointerType === 'mouse') {
                  e.preventDefault()
                  input.current?.focus({ preventScroll: true })
                }
              }}
              onClick={e => {
                // Keep this choice steady while the pointer crosses other rows on its way to the diagram.
                if (e.detail === 2 && at === selected) { leave(row); return }
                if (at !== selected) select(at)
                if (e.detail === 0) input.current?.focus({ preventScroll: true })
              }}>
              <span className="vc-num">{index + 1}</span>
              <span className="vc-label" dir="auto">{label}</span>
              <div className="vc-line" aria-hidden="true">
                {moves.map((n, k) => <span key={start + k} data-hit={selected === at && k + start === hit || undefined}>
                  {k === 0 && start > 0 && '…'}
                  {!n.move?.setup && <i className={n.move?.sign === 1 ? 'black' : 'white'} />}{shortLabel(n, size, fr)}
                  {k === 3 && start + 4 < nodes.length && '…'}
                </span>)}
              </div>
              {note && total <= 3 && <p className="vc-excerpt" dir="auto">{excerpt(note)}</p>}
            </div>
          })}
        </div>
        <div className="vc-count" role="status">
          {total > PAGE && <button type="button" disabled={!first} aria-label={words('Page précédente', 'Previous page')}
            onClick={() => pageBy(-PAGE)}><Icon name="chevron-left" /></button>}
          {total > PAGE ? (first + 1) + '–' + end + ' / ' + total : total + (total === 1 ? words(' résultat', ' result') : words(' résultats', ' results'))}
          {total > PAGE && <button type="button" disabled={end === total} aria-label={words('Page suivante', 'Next page')}
            onClick={() => pageBy(PAGE)}><Icon name="chevron-right" /></button>}
        </div>
      </div>
      {active ? <div className="vc-preview">
        <Preview row={active} fork={fork} size={size} surface={surface} step={step} />
        <button type="button" className="follow-action" onClick={() => leave(active)}>{action}{active.index + 1}<Icon name="chevron-right" /></button>
      </div> : <p className="vc-empty" role="status">{result.onOtherSide
        ? words('Cette variante est déjà sur l’autre goban.', 'This variation is already on the other board.')
        : words('Aucune variante trouvée. Essaie un numéro de 1 à ', 'No variation found. Try a number from 1 to ') + count + '.'}</p>}
    </div>
  </dialog>, document.body)
}
