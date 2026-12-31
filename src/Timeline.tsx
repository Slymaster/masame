import { ui } from './i18n/ui'
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CatIcon } from './CatIcon'
import { CATS, type Cat } from './classify'
import { CAT_COLORS } from './cats'
import type { Game } from './game'
import { isMobile } from './platform'
import { t } from './i18n'
import { Icon } from './Icon'
import { controlFraction } from './workspace/pointer'
import { RecordNotes } from './workspace/RecordNotes'
import { phaseStops } from './touch/phases'
import './touch/replay.css'

/**
 * History of the shown line: autoplay, steps, the range with its forks (and a reviewed game's notable moves, `ticks`: a
 * band of notches under the range, the shown move's glyph over it), then the variation links and the node's comment.
 */
export interface Plot { graphic: ReactNode; valueText: string; name: string; action?: ReactNode }
export interface TimelineProps {
  plot?: Plot
  readNotes?: boolean
  phases?: boolean
  g: Game; floor: number; go: (i: number) => void; auto: boolean; toggleAuto: () => void; live: boolean; relocate: (f: (g: Game) => void) => void
  ticks?: { at: number; cat: Cat; label: string }[]
}
export function Timeline({ g, floor, go, auto, toggleAuto, live, relocate, ticks, readNotes, plot, phases }: TimelineProps) {
  const fork = g.fork, comment = g.nodes[g.cursor].data.C?.[0]
  return <>
    <MoveTrack g={g} floor={floor} go={go} auto={auto} toggleAuto={toggleAuto} live={live} ticks={ticks} plot={plot} />
    {phases && <PhaseNav g={g} go={go} />}
    {(fork || !g.onMain) && (
      <p className="vars">
        {fork && <button className="link" onClick={() => relocate(x => x.switchVariation(1))} title="↑ ↓">{t.variation(fork.k, fork.n)}</button>}
        {!g.onMain && <button className="link" onClick={() => relocate(x => x.mainLine())}>{t.mainLine}</button>}
      </p>
    )}
    {readNotes ? <RecordNotes game={g} go={go} /> : comment && <p className="cmt">{comment}</p>}
  </>
}

/** A phase shortcut is useful with or without estimates. Never infer a turning point here. */
export function PhaseNav({ g, go }: Pick<TimelineProps, 'g' | 'go'>) {
  const starts = useMemo(() => phaseStops(g.moves, g.info.size), [g.moves, g.info.size])
  if (!starts.length) return null
  const label = ui('Début de chaque phase', 'Start of each phase', 'Inicio de cada fase', 'Início de cada fase', '各阶段起始手')
  return <div className="phase-nav" role="group" aria-label={label}>
    <span>{label}</span>
    {starts.map(({ phase, at, move }) => <button key={phase} type="button" onClick={() => go(at)}
      aria-current={g.cursor === at || undefined}>
      <span>{t.reviewCourse.phases[phase]}</span>
      <b>{t.move(move)}</b>
    </button>)}
  </div>
}

export function MoveTrack({ g, floor = 0, go, step: browse, auto, toggleAuto, live, ticks, label = t.history, plot }: {
  plot?: Plot; step?: (d: -1 | 1) => void
  g: Game; floor?: number; go: (i: number) => void; auto?: boolean; toggleAuto?: () => void; live?: boolean
  ticks?: { at: number; cat: Cat; label: string }[]; label?: string
}) {
  const total = g.moves.length
  const at = (i: number) => `calc(6px + (100% - 12px) * ${(i - floor) / (total - floor)})` // on the ticks' scale
  const forks = g.nodes.flatMap((_, i) => (i > floor && g.nodes[i - 1].children.length > 1 ? [i] : []))
  const rank = (c: Cat) => (c === 'brilliant' ? 5.5 : CATS.indexOf(c)) // errors first (blunder worst), then brilliant over great
  const notches = [...(ticks ?? [])].sort((a, b) => rank(a.cat) - rank(b.cat)) // painted last, the worst wins a shared spot
  const cur = ticks?.find(k => k.at === g.cursor)
  // the band: a click goes to the nearest notable move; keys step through them (Enter/Space: the next one, wrapping)
  const band = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!e.detail) return step(1, true)
    const i = floor + controlFraction(e.currentTarget, e.clientX) * (total - floor)
    go(ticks!.reduce((a, k) => (Math.abs(k.at - i) < Math.abs(a.at - i) ? k : a)).at)
  }
  const step = (d: 1 | -1, wrap = false) => {
    const k = (d > 0 ? ticks!.find(k => k.at > g.cursor) : [...ticks!].reverse().find(k => k.at < g.cursor)) ?? (wrap ? ticks![0] : undefined)
    if (k) go(k.at)
  }
  const firstLabel = ui('Début', 'First move', 'Inicio', 'Início', '回到开局')
  const lastLabel = ui('Fin', 'Last move', 'Final', 'Fim', '跳到终局')
  return <div className={plot ? 'tl with-plot' : 'tl'} data-empty={total === floor || undefined}>
    {toggleAuto && <button className="chev" aria-pressed={auto} onClick={e => { toggleAuto(); if (e.detail > 0) e.currentTarget.blur() }} disabled={live || total === floor} aria-label={t.autoplay} title={`${t.autoplay} (${t.space})`}>
      <Icon name={auto ? 'pause' : 'play'} />
    </button>}
    {plot && <button className="chev" onClick={e => { go(floor); if (e.detail > 0) e.currentTarget.blur() }} disabled={g.cursor <= floor} aria-label={firstLabel} title={`${firstLabel} (Home)`}><Icon name="chevron-first" /></button>}
    <button className="chev" onClick={e => { if (browse) browse(-1); else go(g.cursor - 1); if (e.detail > 0) e.currentTarget.blur() }} disabled={g.cursor <= floor} aria-label={t.prev} title={`${t.prev} (←)`}><Icon name="chevron-left" /></button>
    <span className={`track${ticks?.length ? ' ticked' : ''}`}>
      {plot?.graphic}
      <input type="range" min={floor} max={total} value={g.cursor} onChange={e => go(+e.target.value)} aria-label={plot?.name ?? label}
        aria-valuetext={plot?.valueText ?? t.move(g.moveNumber())} style={{ '--n': total - floor, '--played': `${100 * (g.cursor - floor) / Math.max(1, total - floor)}%` } as React.CSSProperties} />
      {!!ticks?.length && <button className="band" onClick={band} aria-label={t.notableMoves} title={t.notableMoves}
        onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); step(e.key === 'ArrowLeft' ? -1 : 1) } }}>
        {notches.map(k => <b key={k.at} aria-current={k === cur || undefined}
          style={{ left: `calc(100% * ${(k.at - floor) / (total - floor)})`, '--cw': CAT_COLORS[k.cat][0], '--cl': CAT_COLORS[k.cat][1] } as React.CSSProperties} />)}
      </button>}
      {forks.map(i => <i key={i} aria-hidden="true" style={{ left: at(i) }} />)}
      {cur && <span className="tick" style={{ left: at(cur.at) }}><CatIcon cat={cur.cat} size={16} title={cur.label} /></span>}
    </span>
    <button className="chev" onClick={e => { if (browse) browse(1); else go(g.cursor + 1); if (e.detail > 0) e.currentTarget.blur() }} disabled={g.cursor === total} aria-label={t.next} title={`${t.next} (→)`}><Icon name="chevron-right" /></button>
    {plot && <button className="chev" onClick={e => { go(total); if (e.detail > 0) e.currentTarget.blur() }} disabled={g.cursor === total} aria-label={lastLabel} title={`${lastLabel} (End)`}><Icon name="chevron-last" /></button>}
    {plot?.action}
    <MoveNumber g={g} floor={floor} go={go} />
  </div>
}

/** The displayed move number skips SGF setup/comment nodes, while the slider visits every node. */
function MoveNumber({ g, floor, go }: { g: Game; floor: number; go: (i: number) => void }) {
  const [typing, edit] = useState(false)
  const field = useRef<HTMLInputElement>(null), trigger = useRef<HTMLButtonElement>(null)
  const min = g.moveNumber(floor), max = g.moveNumber(g.moves.length), n = g.moveNumber()
  const label = ui('Aller au coup', 'Go to move', 'Ir a la jugada', 'Ir para a jogada', '跳转到手数')
  const close = () => { edit(false); requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true })) }
  useLayoutEffect(() => { if (typing) { field.current?.focus(); field.current?.select() } }, [typing])
  if (isMobile || min === max) return <span className="mv">{t.moveOf(n, max)}</span>
  if (!typing) return <button className="mv jump" ref={trigger} title={label} aria-label={label + ' · ' + t.moveOf(n, max)}
    onClick={() => edit(true)}>{t.moveOf(n, max)}</button>
  return <input type="number" className="jump-field" ref={field} aria-label={label} min={min} max={max} defaultValue={n} required
    onBlur={() => edit(false)} onKeyDown={e => {
      if (e.key === 'Escape') { e.preventDefault(); close() }
      if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
      e.preventDefault()
      if (!e.currentTarget.reportValidity()) return
      const target = e.currentTarget.valueAsNumber
      if (target !== n) go(g.positionOfMove(target, floor))
      close()
    }} />
}
