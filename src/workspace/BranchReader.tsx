import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Game, GameNode, Vertex } from '../game'
import { lang, t } from '../i18n'
import { Icon } from '../Icon'
import { ChooseVariation } from './ChooseVariation'
import { gtp } from '../katago'
import { Seal } from '../Seal'
import { begin, nextFrame, rotate, stepReading, type Frame } from './branchReading'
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

function annotation(node: GameNode) {
  const { N, C } = node.data
  return [N?.[0]?.trim(), C?.[0]?.trim()].filter(Boolean)
}

/** Prefer the SGF author's words. Otherwise describe the actual string at the last move. */
function detail(frame: Frame) {
  const text = annotation(frame.node).join(' · ')
  if (text) {
    const part = Array.from(text.slice(0, 500)).slice(0, 240).join('')
    return part.length < text.length ? part + '…' : text
  }
  return groupDetail(frame)
}

function groupDetail({ board, lastMove, captures }: Frame) {
  const at = lastMove?.vertex
  if (!at || board.signMap[at[1]][at[0]] !== lastMove.sign) return ''
  const stones = board.getChain(at).length, left = board.getLiberties(at).length
  const capture = captures > 0 ? captures + words(captures > 1 ? ' prises' : ' prise', ' captured') : ''
  const group = stones + words(stones === 1 ? ' pierre' : ' pierres', stones === 1 ? ' stone' : ' stones')
  const liberty = left + words(left > 1 ? ' libertés' : ' liberté', left === 1 ? ' liberty' : ' liberties')
  return [capture, group, liberty].filter(Boolean).join(' · ')
}

/** Replace the opposite diagram with a page. Keep the stone under the reader’s eye
 * in place and never copy an entire SGF comment into the live announcement. */
function NotePage({ frame, label, close }: { frame: Frame; label: string; close: () => void }) {
  const body = useRef<HTMLDivElement>(null)
  const { C, N } = frame.node.data
  const title = N?.[0]?.trim(), text = C?.[0]?.trim()
  useLayoutEffect(() => { body.current?.focus({ preventScroll: true }) }, [])
  useLayoutEffect(() => { if (body.current) body.current.scrollTop = 0 }, [frame.node])
  return <section className="br-page" aria-label={label}>
    <div className="br-byline"><Icon name="book" />{label}</div>
    <div className="br-text" ref={body} tabIndex={0} role="region" aria-label={words('Note de position', 'Position note')}>
      {title && <h3 dir="auto">{title}</h3>}
      {text ? <p dir="auto">{text}</p> : !title && <p className="br-empty">{words('Aucune note à cette position.', 'No note at this position.')}</p>}
    </div>
    <button className="follow-action" onClick={close}>{words('Revoir les deux gobans', 'Show both boards')}</button>
  </section>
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
  const [page, read] = useState<0 | 1 | null>(null)
  const returning = useRef<0 | 1 | null>(null)
  const fold = () => { returning.current = page; read(null) }
  useLayoutEffect(() => {
    if (returning.current === null || page !== null) return
    const opener = dialog.current?.querySelectorAll('figure')[returning.current]?.querySelector<HTMLButtonElement>('.br-read')
    const target = opener ?? dialog.current?.querySelector<HTMLButtonElement>('.br-back')
    returning.current = null
    target?.focus({ preventScroll: true })
  }, [page])
  const { frames, depth, indices } = reading
  const visible = page === null ? sides : [page]
  const stage = page === null ? depth : frames[page].at - fork.at
  const count = fork.node.children.length
  const changes = useMemo(() => differentPoints(frames[0], frames[1]), [frames])
  const title = page === null ? words('Deux variantes', 'Two variations') : words('Note de position', 'Position note')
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
  const step = (d: -1 | 1, distance = 1) => set(r => stepReading(r, d, distance, page))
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
    onCancel={e => { e.preventDefault(); if (page !== null && e.cancelable) fold(); else close() }}
    onKeyDown={e => {
      if (e.key !== 'F11') e.stopPropagation()
      if (e.altKey || e.metaKey || e.ctrlKey) return
      // Repeated native dialog cancels can become non-cancelable in WebKit.
      if (e.key === 'Escape' && (page !== null || e.repeat)) {
        e.preventDefault()
        if (!e.repeat) fold()
        return
      }
      const home = e.key === 'Home' && !(e.target as Element).closest('.br-text')
      if (home || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        const forward = e.key === 'ArrowRight'
        // A note link can disappear at the next step. Keep arrow navigation in the dialog.
        if ((e.target as Element).closest('.br-read')) {
          dialog.current?.querySelector<HTMLButtonElement>(forward ? '.br-next' : '.br-back')?.focus({ preventScroll: true })
        }
        step(forward ? 1 : -1, home ? depth : e.shiftKey ? 10 : 1)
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
          <output aria-live="polite" aria-atomic="true">{stage ? words('Étape ', 'Step ') + stage : words('Départ', 'Start')}
            <span className="group-spoken">{visible.map(i => ' · ' + [name(i), descriptions[i], notes[i]].filter(Boolean).join(' · '))}</span>
          </output>
          <button className="br-next" aria-label={after} title={after + ' (→)' + skip}
            aria-disabled={!visible.some(i => nextFrame(reading, i))} onClick={e => step(1, e.shiftKey ? 10 : 1)}><Icon name="chevron-right" /></button>
        </div>
        <button onClick={page === null ? close : fold} aria-label={page === null ? t.close : words('Fermer la note', 'Close note')}
          title={t.closeHint}>×</button>
      </header>
      <div className="parallel-boards">
        {sides.map(i => {
          const frame = frames[i], branch = name(i)
          const point = frame.lastMove?.vertex
          const note = page === i && depth
            ? [point && gtp(point, game.info.size), groupDetail(frame)].filter(Boolean).join(' · ')
            : notes[i]
          const canRead = page === null && depth > 0 && annotation(frame.node).length > 0
          const readLabel = words('Lire la note', 'Read note') + ' · ' + branch
          const opposite = page !== null && page !== i
          const turn = (d: -1 | 1) => {
            const label = (d === 1 ? words('Variante suivante', 'Next variation') : words('Variante précédente', 'Previous variation')) +
              ' · ' + (i ? words('à droite', 'right') : words('à gauche', 'left'))
            return count > 2 && <button title={label} aria-label={label} onClick={() => choose(i, d)}>
              <Icon name={d === 1 ? 'chevron-right' : 'chevron-left'} /></button>
          }
          return <figure key={i} data-turned={opposite || undefined} role={opposite ? 'presentation' : undefined}>
            <figcaption>
              <div className="br-switch">{turn(-1)}
                {count > 2 ? <ChooseVariation fork={fork} size={game.info.size} surface={surface} current={indices[i]}
                  initialStep={frame.at - fork.at - 1} side={i} except={indices[1 - i]}
                  label={words('Choisir une variante', 'Choose a variation') + ' · ' + (i ? words('à droite', 'right') : words('à gauche', 'left')) + ' · ' + branch}
                  onChoose={({ index, hit }) => {
                    const pair = begin(fork, game.info.firstSign, i ? [indices[0], index] : [index, indices[1]])
                    set(stepReading(pair, 1, hit, null))
                  }}>
                  <b>{indices[i] + 1}</b><Icon name="chevron-right" />
                </ChooseVariation> : <b aria-label={branch}>{indices[i] + 1}</b>}
                {turn(1)}
              </div>
              <strong>{descriptions[i]}</strong>
            </figcaption>
            <Diagram frame={frame} label={branch + ' · ' + descriptions[i]} surface={surface} changes={rings && page === null ? changes : undefined}
              point={!depth ? fork.node.children[indices[i]].move?.vertex : undefined} number={indices[i] + 1} />
            <div className="br-foot">
              <p dir="auto" title={canRead ? undefined : note || undefined}>{canRead ? <button className="br-read" title={readLabel} aria-label={readLabel} onClick={() => read(i)}>
                <Icon name="book" /><span>{note}</span>
              </button> : note}</p>
              <button className="follow-action" onClick={() => jump(i)} aria-label={words('Ouvrir', 'Open') + ' · ' + branch + ' · ' + descriptions[i]}>
                {words('Ouvrir la variante ', 'Open variation ') + (indices[i] + 1)}
                <Icon name="chevron-right" />
              </button>
            </div>
            {opposite && <NotePage frame={frames[page]} label={name(page) + ' · ' + t.move(frames[page].number)} close={fold} />}
          </figure>
        })}
      </div>
      <footer>
        {/* A disabled native checkbox drops keyboard focus in Chromium when the two boards become identical. */}
        <label data-hidden={page !== null || undefined}><input type="checkbox" aria-disabled={!changes.length} checked={rings && !!changes.length}
          onChange={e => { if (changes.length) show(e.target.checked) }} />
          {words('Différences', 'Differences')} ({changes.length})</label>
        <p>{page !== null
          ? words('← → pour lire la suite. Échap pour comparer.', '← → to read on. Esc to compare.')
          : words('← → pour feuilleter les deux suites. Échap pour revenir.', '← → to browse both lines. Esc to return.')}</p>
      </footer>
    </div>
  </dialog>, document.body)
}
