import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BoardView } from '../board/BoardView'
import type { Game, Vertex } from '../game'
import { gtp } from '../katago'
import { lang, t } from '../i18n'
import { Seg } from '../Seg'
import type { Appearance } from './presets'
import { differentPoints, type Candidates, type Comparison } from './comparison'
import './compareBoards.css'

export type Surface = Pick<Appearance, 'stones' | 'wood'>
type Step = 0 | 1 | 2
const names = ['A', 'B']

/** Two passive 2D boards, allocated only while the dialog is open. No other WebGL contexts, audio or engine calls. */
function Position({ game, name, surface, point, track, mark, differences, liberties }: {
  game: Game; name: string; surface: Surface; point: Vertex | null; track: (v: Vertex | null) => void; mark?: Vertex; differences?: Vertex[]; liberties?: Vertex[]
}) {
  const canvas = useRef<HTMLCanvasElement>(null), view = useRef<BoardView | null>(null)
  useLayoutEffect(() => {
    const c = canvas.current!, box = c.parentElement!
    const b = view.current = new BoardView(c)
    const size = () => b.resize(Math.min(box.clientWidth, box.clientHeight))
    const ro = new ResizeObserver(size)
    size(); ro.observe(box)
    return () => { ro.disconnect(); b.destroy(); view.current = null }
  }, [])
  useLayoutEffect(() => {
    const b = view.current!
    b.setStones(surface.stones); b.setWood(surface.wood)
    b.update({ signMap: game.board.signMap, last: mark ? null : game.lastMove?.vertex ?? null, toPlay: game.toPlay,
      interactive: false, coords: true, sound: false, ownership: null, counting: null,
      differences, liberties, marks: mark ? [{ v: mark, label: name, tone: 'ok' }] : null,
      frame: point ? [point[0], point[1], point[0], point[1]] : null })
  }, [game, name, mark, surface.stones, surface.wood, point, differences, liberties])
  return <div className="parallel-canvas"><canvas ref={canvas} aria-label={name + ' · ' + t.boardLabel(game.info.size)}
    onPointerMove={e => track(view.current?.pointAt(e.nativeEvent) ?? null)} onPointerLeave={() => track(null)} /></div>
}

/** Compare identical stages. A missing answer is different from a pass. */
export function CompareBoards({ candidates, surface, proof, close }: {
  candidates: Candidates; surface: Surface; proof: Comparison | null; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [step, setStep] = useState<Step>(1)
  const [highlight, highlightChanges] = useState(true)
  const [point, setPoint] = useState<Vertex | null>(null)
  const track = (v: Vertex | null) => setPoint(p => p?.[0] === v?.[0] && p?.[1] === v?.[1] ? p : v)
  const { source: game, lines } = candidates
  const fr = lang === 'fr', size = game.info.size
  const branches = useMemo(() => lines.map(({ game: line }, i) => {
    const reply = proof?.deep[i].reply
    return step === 0 ? game : step === 2 && reply !== undefined ? line.branch(line.cursor, [reply]) : line
  }), [game, lines, proof, step])
  const liberties = useMemo(() => branches.map(g => point && g.board.signMap[point[1]][point[0]]
    ? g.board.getLiberties(point) : undefined), [branches, point])
  const count = (n: number) => fr ? `${n} liberté${n > 1 ? 's' : ''}` : `${n} ${n === 1 ? 'liberty' : 'liberties'}`
  const diff = useMemo(() => differentPoints(branches[0], branches[1]), [branches])
  const stages: [Step, string][] = [[0, fr ? 'Départ' : 'Start'], [1, fr ? 'Coup proposé' : 'Candidate move']]
  if (proof?.deep.every(r => r.reply !== undefined)) stages.push([2, fr ? 'Réponse possible' : 'Possible reply'])
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    el.querySelector<HTMLButtonElement>('[aria-checked=true]')?.focus()
    return () => el.close()
  }, [])
  const inspect = (e: React.KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const dir = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Vertex>)[e.key]
    if (!dir) return
    e.preventDefault()
    const mid = Math.floor(size / 2), [x, y] = point ?? [mid, mid]
    const clamp = (v: number) => Math.max(0, Math.min(size - 1, v))
    track([clamp(x + dir[0]), clamp(y + dir[1])])
  }
  const hint = fr ? 'Survole une pierre ou utilise les flèches pour voir les libertés.' : 'Hover over a stone or use the arrow keys to see liberties.'
  const title = fr ? 'Deux suites côte à côte' : 'Two lines side by side'
  const empty = fr ? 'vide' : 'empty'
  return createPortal(<dialog ref={dialog} className="parallel" aria-label={title}
    onCancel={e => { e.preventDefault(); close() }} onKeyDown={e => { if (e.key !== 'F11') e.stopPropagation() }}>
    <div className="parallel-layout">
      <header>
        <span className="seal" aria-hidden="true">柾</span>
        <div><h2>{title}</h2>
          <p>{t.move(game.moveNumber())} · {fr ? `${t.color(game.toPlay)} au trait` : `${t.color(game.toPlay)} to play`}</p>
        </div>
        <Seg label={fr ? 'Étape de la comparaison' : 'Comparison stage'} value={step} options={stages} set={setStep} />
        <button onClick={close} aria-label={t.close} title={t.closeHint}>×</button>
      </header>
      <div className="parallel-boards" tabIndex={0} role="application" aria-label={hint} onKeyDown={inspect}
        onFocus={() => track(point ?? [Math.floor(size / 2), Math.floor(size / 2)])} onBlur={() => track(null)}>
        {branches.map((g, i) => {
          const r = lines[i], answer = proof?.deep[i].reply
          const coord = gtp(r.move, size)
          const reply = answer ? gtp(answer, size) : answer === null ? t.pass : '—'
          return <figure key={i}>
            <figcaption>
              <b>{names[i]}</b><strong>{coord}{step === 2 && ' → ' + reply}</strong>
              {step === 1 && <span>{fr ? `${r.captures} prise${r.captures > 1 ? 's' : ''} · ${count(r.liberties)}`
                : `${r.captures} captured · ${count(r.liberties)}`}</span>}
            </figcaption>
            <Position game={g} surface={surface} name={names[i]} point={point} track={track} liberties={liberties[i]}
              differences={highlight ? diff : undefined} mark={step ? undefined : r.move} />
          </figure>
        })}
      </div>
      <footer>
        <label><input type="checkbox" disabled={!diff.length} checked={highlight && !!diff.length} onChange={e => highlightChanges(e.target.checked)} />
          {fr ? 'Différences' : 'Differences'} ({diff.length})</label>
        <output aria-live="polite" aria-atomic="true">
          {point ? <><strong>{gtp(point, size)}</strong>{branches.map((g, i) => {
            const stone = g.board.signMap[point[1]][point[0]]
            const group = liberties[i]
            return <span key={i}>{names[i]} · {stone ? t.color(stone) : empty}{group && ` · ${count(group.length)}`}</span>
          })}</> : hint}
        </output>
      </footer>
    </div>
  </dialog>, document.body)
}
