import { ui } from '../i18n/ui'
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
function excerpt(text: string) {
  if (text.length <= 180) return text
  const chars = Array.from(text.slice(0, 362))
  return chars.length > 180 ? chars.slice(0, 180).join('') + '…' : text
}

function description(node: GameNode, size: number) {
  const move = node.move!
  if (move.setup) return node.stones ? ui('Placement', 'Setup', 'Posición preparada', 'Posição montada', '摆子') : 'Note'
  const color = t.color(move.sign)
  return move.vertex ? t.libraryPreview.move(move.sign, shortLabel(node, size, lang)) : color + ' ' + t.passed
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
        aria-label={ui('Position précédente', 'Previous position', 'Posición anterior', 'Posição anterior', '上一局面')}><Icon name="chevron-left" /></button>
      <span aria-live="polite">{label}</span>
      <button type="button" aria-disabled={row.hit + 1 === row.nodes.length} onClick={() => step(1)}
        aria-label={ui('Position suivante', 'Next position', 'Posición siguiente', 'Próxima posição', '下一局面')}><Icon name="chevron-right" /></button>
    </figcaption>
  </figure>
}

/** Preview the matching node only. Escape, including from inside the
 * two-board reader, must not select a continuation or move the cursor. */
export default function VariationChooser({ fork, surface, size, current, initialStep, side, except, finish }: Choice & {
  finish: (row?: Entry) => void
}) {
  const list = useId()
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
  const title = side === undefined ? ui('Choisir une variante', 'Choose a variation', 'Elegir una variante', 'Escolher uma variante', '选择变化')
    : side ? ui('Variante de droite', 'Right variation', 'Variante derecha', 'Variante direita', '右侧变化') : ui('Variante de gauche', 'Left variation', 'Variante izquierda', 'Variante esquerda', '左侧变化')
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
  const context = except === undefined ? count + ui(' variantes', ' variations', ' variantes', ' variantes', ' 个变化')
    : (side ? ui('À gauche, variante ', 'Left, variation ', 'Izquierda, variante ', 'Esquerda, variante ', '左侧，变化 ') : ui('À droite, variante ', 'Right, variation ', 'Derecha, variante ', 'Direita, variante ', '右侧，变化 ')) + (except + 1)
  const action = side === undefined ? ui('Ouvrir la variante ', 'Open variation ', 'Abrir variante ', 'Abrir variante ', '打开变化 ') : ui('Comparer la variante ', 'Compare variation ', 'Comparar variante ', 'Comparar variante ', '对比变化 ')
  const placeholder = ui('Numéro, point, titre ou note', 'Number, point, title or note', 'Número, punto, título o nota', 'Número, ponto, título ou nota', '编号、坐标、标题或注释')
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
        <p>{fork.number ? t.move(fork.number) : ui('Début', 'Start', 'Inicio', 'Início', '开局')} · {context}</p>
        <button type="button" aria-label={t.close} title={t.closeHint} onClick={() => leave()}>×</button>
      </header>
      <div className="vc-options">
        <div className="vc-field"><Icon name="search" />
          <input ref={input} type="text" role="combobox" aria-label={placeholder} placeholder={placeholder}
            aria-expanded="true" aria-controls={list} aria-activedescendant={active ? option(selected) : undefined}
            aria-describedby={list + '-hint'} aria-autocomplete="list" spellCheck={false} autoComplete="off" autoCapitalize="none"
            value={text} maxLength={100} onChange={e => { search(e.currentTarget.value); select(0) }} />
          {!!text && <button type="button" aria-label={ui('Effacer la recherche', 'Clear search', 'Borrar búsqueda', 'Limpar busca', '清除搜索')}
            onClick={() => { search(''); select(0); input.current?.focus() }}>×</button>}
        </div>
        <p className="vc-hint" id={list + '-hint'}>{ui('Premier résultat par variante, jusqu’à la bifurcation suivante.',
          'First match in each variation, up to the next fork.',
          'Primera coincidencia en cada variante hasta la siguiente bifurcación.',
          'Primeira ocorrência em cada variante até a próxima bifurcação.', '每个变化显示首个匹配项（直至下一个分支点）。')}</p>
        <div id={list} role="listbox" aria-label={ui('Variantes', 'Variations', 'Variantes', 'Variantes', '变化')}>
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
                  {!n.move?.setup && <i className={n.move?.sign === 1 ? 'black' : 'white'} />}{shortLabel(n, size, lang)}
                  {k === 3 && start + 4 < nodes.length && '…'}
                </span>)}
              </div>
              {note && total <= 3 && <p className="vc-excerpt" dir="auto">{excerpt(note)}</p>}
            </div>
          })}
        </div>
        <div className="vc-count" role="status">
          {total > PAGE && <button type="button" disabled={!first} aria-label={ui('Page précédente', 'Previous page', 'Página anterior', 'Página anterior', '上一页')}
            onClick={() => pageBy(-PAGE)}><Icon name="chevron-left" /></button>}
          {total > PAGE ? (first + 1) + '–' + end + ' / ' + total : total + (total === 1 ? ui(' résultat', ' result', ' resultado', ' resultado', ' 条结果') : ui(' résultats', ' results', ' resultados', ' resultados', ' 条结果'))}
          {total > PAGE && <button type="button" disabled={end === total} aria-label={ui('Page suivante', 'Next page', 'Página siguiente', 'Próxima página', '下一页')}
            onClick={() => pageBy(PAGE)}><Icon name="chevron-right" /></button>}
        </div>
      </div>
      {active ? <div className="vc-preview">
        <Preview row={active} fork={fork} size={size} surface={surface} step={step} />
        <button type="button" className="follow-action" onClick={() => leave(active)}>{action}{active.index + 1}<Icon name="chevron-right" /></button>
      </div> : <p className="vc-empty" role="status">{result.onOtherSide
        ? ui('Cette variante est déjà sur l’autre goban.',
          'This variation is already on the other board.',
          'Esta variante ya está en el otro tablero.',
          'Esta variante já está no outro tabuleiro.', '此变化已在另一个棋盘上打开。')
        : ui('Aucune variante trouvée. Essaie un numéro de 1 à ',
          'No variation found. Try a number from 1 to ',
          'No se encontró ninguna variante. Prueba un número del 1 al ',
          'Nenhuma variante encontrada. Tente um número de 1 a ', '未找到变化。请尝试 1 到 ') + count + '.'}</p>}
    </div>
  </dialog>, document.body)
}
