import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Game, GameNode, Vertex } from '../game'
import { lang, t } from '../i18n'
import { Icon } from '../Icon'
import { gtp } from '../katago'
import { Seal } from '../Seal'
import { advance, begin, nextFrame, rotate, type Frame } from './branchReading'
import { Position, type Surface } from './CompareBoards'
import { differentPoints } from './comparison'
import { diagram, hasMarkup, markedAt } from './markup'
import { visitSample, type Fork } from './variations'
import './branchReader.css'

const sides = [0, 1] as const
const words = (fr: string, en: string) => lang === 'fr' ? fr : en

function caption(node: GameNode, size: number) {
  const m = node.move
  if (!m || m.setup) return node.stones ? words('Placement', 'Setup') : (node.data.C || node.data.N) ? 'Note' : t.libraryPreview.position
  return m.vertex ? t.libraryPreview.move(m.sign, gtp(m.vertex, size)) : t.color(m.sign) + ' ' + t.passed
}

/** Prefer the SGF author's words. Otherwise describe the actual string at the last move. */
function detail({ node, board, lastMove, captures }: Frame) {
  const { N, C } = node.data
  const text = [N?.[0]?.trim(), C?.[0]?.trim()].filter(Boolean).join(' · ')
  if (text) {
    const part = Array.from(text.slice(0, 500)).slice(0, 240).join('')
    return part.length < text.length ? part + '…' : text
  }
  const at = lastMove?.vertex
  if (!at || board.signMap[at[1]][at[0]] !== lastMove.sign) return ''
  const stones = board.getChain(at).length, left = board.getLiberties(at).length
  const capture = captures > 0 ? captures + words(captures > 1 ? ' prises' : ' prise', ' captured') : ''
  const group = stones + words(stones === 1 ? ' pierre' : ' pierres', stones === 1 ? ' stone' : ' stones')
  const liberty = left + words(left > 1 ? ' libertés' : ' liberté', left === 1 ? ' liberty' : ' liberties')
  return [capture, group, liberty].filter(Boolean).join(' · ')
}

function Diagram({ frame, surface, label, changes, point, number }: {
  frame: Frame; surface: Surface; label: string; changes?: Vertex[]; point?: Vertex | null; number: number
}) {
  const data = frame.node.data
  const ink = useMemo(() => {
    const map = frame.board.signMap
    const marks = hasMarkup(data) ? diagram(data, map.length) : undefined
    // At the common position, identify the next move without covering SGF marks.
    if (!point || map[point[1]][point[0]] || markedAt(marks, point) || number > 999) return marks
    return { links: marks?.links ?? [], points: [...(marks?.points ?? []), { at: point, label: String(number) }] }
  }, [frame, data, point, number])
  const view = markedAt(ink, frame.lastMove?.vertex) ? { ...frame, lastMove: null } : frame
  return <Position game={view} name={label} surface={surface} differences={changes} diagram={ink} />
}

/** Browse an existing fork, without changing the selected path or computing any engine lines. */
export default function BranchReader({ game, fork, surface, other, close, open }: {
  game: Game; fork: Fork; surface: Surface; other: number; close: () => void; open: (op: (game: Game) => void) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [reading, set] = useState(() => begin(fork, game.info.firstSign, [0, other || 1]))
  const [rings, show] = useState(true)
  const { frames, depth, indices } = reading
  const count = fork.node.children.length
  const changes = useMemo(() => differentPoints(frames[0], frames[1]), [frames])
  const title = words('Deux variantes', 'Two variations')
  const start = fork.number ? t.move(fork.number) : words('Début', 'Start')
  const name = (side: 0 | 1) => t.variation(indices[side] + 1, count)
  const descriptions = sides.map(i => {
    const frame = frames[i], n = frame.node.children.length
    if (!depth) return frame.number ? t.move(frame.number) + ' · ' + caption(frame.node, game.info.size) : t.libraryPreview.start
    const stop = n === 1 ? '' : n ? n + words(' suites', ' branches') : words('Fin', 'End')
    return [t.move(frame.number), caption(frame.node, game.info.size), stop].filter(Boolean).join(' · ')
  })
  const notes = useMemo(() => depth ? frames.map(detail) : sides.map(i =>
    words('Suite', 'Next') + ' · ' + caption(fork.node.children[indices[i]], game.info.size)), [depth, frames, fork.node, indices, game.info.size])
  const step = (d: -1 | 1, distance = 1) => set(r => {
    let current = r
    for (let i = 0; i < distance; i++) {
      const next = d === 1 ? advance(current) : current.previous
      if (!next || next === current) break
      current = next
    }
    return current
  })
  const choose = (side: 0 | 1, d: -1 | 1) => set(r =>
    begin(fork, game.info.firstSign, rotate(r.indices, count, side, d)))
  const jump = (side: 0 | 1) => open(g => {
    // At depth zero select the continuation, keeping the goban at the common position.
    visitSample(g, fork, indices[side], frames[side])
  })
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    el.querySelector<HTMLButtonElement>('.br-back')?.focus({ preventScroll: true })
    return () => el.close()
  }, [])
  const before = words('Étape précédente', 'Previous step'), after = words('Étape suivante', 'Next step')
  const skip = words(' · Maj pour dix étapes', ' · Shift for ten steps')
  return createPortal(<dialog className="parallel branch-reader" ref={dialog} aria-label={title}
    onCancel={e => { e.preventDefault(); close() }} onKeyDown={e => {
      if (e.key !== 'F11') e.stopPropagation()
      if (e.altKey || e.metaKey || e.ctrlKey) return
      if (e.key === 'Home') { e.preventDefault(); step(-1, depth) }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1, e.shiftKey ? 10 : 1)
      }
    }}>
    <div className="parallel-layout">
      <header>
        <Seal />
        <div><h2>{title}</h2><p>{words('Bifurcation', 'Fork')} · {start}{count > 2 && ' · ' + count + words(' variantes', ' variations')}</p></div>
        <div className="br-step">
          <button className="br-back" aria-label={before} title={before + ' (←)' + skip} aria-disabled={!depth} onClick={e => step(-1, e.shiftKey ? 10 : 1)}>
            <Icon name="chevron-left" />
          </button>
          <output aria-live="polite" aria-atomic="true">{depth ? words('Étape ', 'Step ') + depth : words('Départ', 'Start')}
            <span className="group-spoken">{sides.map(i => ' · ' + [name(i), descriptions[i], notes[i]].filter(Boolean).join(' · '))}</span>
          </output>
          <button className="br-next" aria-label={after} title={after + ' (→)' + skip}
            aria-disabled={!sides.some(i => nextFrame(reading, i))} onClick={e => step(1, e.shiftKey ? 10 : 1)}><Icon name="chevron-right" /></button>
        </div>
        <button onClick={close} aria-label={t.close} title={t.closeHint}>×</button>
      </header>
      <div className="parallel-boards">
        {sides.map(i => {
          const frame = frames[i], branch = name(i)
          const note = notes[i]
          const turn = (d: -1 | 1) => {
            const label = (d === 1 ? words('Variante suivante', 'Next variation') : words('Variante précédente', 'Previous variation')) +
              ' · ' + (i ? words('à droite', 'right') : words('à gauche', 'left'))
            return count > 2 && <button title={label} aria-label={label} onClick={() => choose(i, d)}>
              <Icon name={d === 1 ? 'chevron-right' : 'chevron-left'} /></button>
          }
          return <figure key={i}>
            <figcaption>
              <div className="br-switch">{turn(-1)}<b aria-label={branch}>{indices[i] + 1}</b>{turn(1)}</div>
              <strong>{descriptions[i]}</strong>
            </figcaption>
            <Diagram frame={frame} label={branch + ' · ' + descriptions[i]} surface={surface} changes={rings ? changes : undefined}
              point={!depth ? fork.node.children[indices[i]].move?.vertex : undefined} number={indices[i] + 1} />
            <div className="br-foot">
              <p dir="auto" title={note || undefined}>{note}</p>
              <button className="follow-action" onClick={() => jump(i)} aria-label={words('Ouvrir', 'Open') + ' · ' + branch + ' · ' + descriptions[i]}>
                {words('Ouvrir la variante ', 'Open variation ') + (indices[i] + 1)}
                <Icon name="chevron-right" />
              </button>
            </div>
          </figure>
        })}
      </div>
      <footer>
        {/* A disabled native checkbox drops keyboard focus in Chromium when the two boards become identical. */}
        <label><input type="checkbox" aria-disabled={!changes.length} checked={rings && !!changes.length}
          onChange={e => { if (changes.length) show(e.target.checked) }} />
          {words('Différences', 'Differences')} ({changes.length})</label>
        <p>{words('← → pour feuilleter les deux suites. Échap pour revenir.', '← → to browse both lines. Esc to return.')}</p>
      </footer>
    </div>
  </dialog>, document.body)
}
