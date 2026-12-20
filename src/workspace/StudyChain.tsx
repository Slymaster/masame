import { ui } from '../i18n/ui'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Game, Vertex } from '../game'
import { t } from '../i18n'
import { gtp } from '../katago'
import { chainAt } from './trackedGroup'
import { chainHistory, nearbyChanges, selectStone } from './chainHistory'
import './studyChain.css'

const count = (n: number) => ui(`${n} liberté${n > 1 ? 's' : ''}`,
  `${n} ${n === 1 ? 'liberty' : 'liberties'}`,
  `${n} ${n === 1 ? 'libertad' : 'libertades'}`,
  `${n} liberdade${n === 1 ? '' : 's'}`)

/** The selection lives only in the open study. An undo can recreate the
 * entire SGF tree, so never transfer a selection to a different node. */
export function useStudyChain(game: Game | undefined, go: (index: number) => void) {
  const [pin, setPin] = useState<ReturnType<typeof selectStone>>(null)
  const box = useRef<HTMLElement>(null)
  // A cursor move reuses the same path. A move, fork or restored snapshot replaces the node array.
  const trace = useMemo(() => game && pin && chainHistory(game, pin), [game?.nodes, pin])
  useLayoutEffect(() => { if (pin && !trace) setPin(null) }, [pin, trace])
  useLayoutEffect(() => {
    if (pin) box.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [pin])
  if (!game) return null
  const { cursor, info } = game
  const inspect = (at: Vertex) => {
    const next = selectStone(game, at)
    setPin(pin && next && pin.node === next.node && pin.point[0] === at[0] && pin.point[1] === at[1] ? null : next)
  }
  if (!pin || !trace) return { inspect }
  const { end, changes } = trace, before = cursor < pin.start
  const gone = end && cursor >= end.at
  const group = !before && !gone ? chainAt(game, pin.point) : null
  const release = () => setPin(null)
  const jump = (index: number) => {
    // These one-shot buttons disappear after navigation. Keep keyboard focus in the reading.
    box.current?.querySelector<HTMLButtonElement>('.sc-stop')?.focus({ preventScroll: true })
    go(index)
  }
  const stop = ui('Arrêter le suivi du groupe', 'Stop following this group', 'Dejar de seguir este grupo', 'Parar de acompanhar este grupo')
  const title = t.color(pin.sign) + ' · ' + gtp(pin.point, info.size)
  const stones = group?.stones.length, left = group?.liberties.length
  const missing = before ? (ui('Avant la pose', 'Before placement', 'Antes de colocar', 'Antes de colocar'))
    : end?.taken ? (ui(`Prise au coup ${end.number}`, `Captured on move ${end.number}`, `Captura en la jugada ${end.number}`, `Captura na jogada ${end.number}`))
    : (ui('Pierre retirée ou remplacée', 'Stone removed or replaced', 'Piedra retirada o reemplazada', 'Pedra retirada ou substituída'))
  const coords = group && group.liberties.length <= 5
    ? group.liberties.sort(([x, y], [a, b]) => y - b || x - a).map(v => gtp(v, info.size)).join(' · ') : ''
  const panel = <section ref={box} className="study-chain" aria-label={ui('Suivi du groupe', 'Following a group', 'Seguimiento de un grupo', 'Acompanhando um grupo')}>
    <div className="sc-reading" role="status" aria-atomic="true">
      <div className="sc-title"><b>{title}</b>
        {left === 1 && <strong>Atari</strong>}
        {group && <span>{stones} {ui('pierre', 'stone', 'piedra', 'pedra')}{stones !== 1 && 's'}</span>}
      </div>
      {left === undefined ? <p>{missing}</p> : <p><b>{count(left)}</b>{coords && <span>{coords}</span>}</p>}
    </div>
    <button className="sc-stop" type="button" aria-label={stop} title={stop + (ui(' · Échap', ' · Esc', ' · Esc', ' · Esc'))} onClick={release}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
    </button>
    {before && <button className="sc-jump" type="button" onClick={() => jump(pin.start)}>{ui('Voir la pose', 'See placement', 'Ver colocación', 'Ver colocação')}</button>}
    {gone && <button className="sc-jump" type="button" onClick={() => jump(end.at - 1)}>{end.taken
      ? ui('Avant la prise', 'Before capture', 'Antes de la captura', 'Antes da captura')
      : ui('Position précédente', 'Previous position', 'Posición anterior', 'Posição anterior')}</button>}
    {changes.length > 1 && <div className="sc-steps" role="group" aria-label={ui('Évolution du groupe', 'Group changes', 'Cambios del grupo', 'Mudanças do grupo')}>
      <span aria-hidden="true">{ui('Coup', 'Move', 'Jugada', 'Jogada')}<span>{ui('Libertés', 'Liberties', 'Libertades', 'Liberdades')}</span></span>
      {nearbyChanges(changes, cursor).map(c => {
        const at = c.setup ? (ui('Placement', 'Setup', 'Posición preparada', 'Posição montada')) + ' · ' + c.number : t.move(c.number)
        const text = at + ' · ' + (c.left !== null ? count(c.left) : end?.taken ? (ui('Prise', 'Capture', 'Captura', 'Captura')) : (ui('Fin du suivi', 'Tracking ends', 'Fin del seguimiento', 'Fim do acompanhamento')))
        return <button type="button" key={c.at} title={text} aria-label={text} aria-current={c.at === cursor ? 'step' : undefined}
          onClick={() => go(c.at)}>
          {c.setup && c.at > 0 ? '◇' : c.number}<b>{c.left ?? '×'}</b>
        </button>
      })}
    </div>}
  </section>
  return { inspect, panel, release, group: group ? { stones: group.stones, liberties: group.liberties } : undefined }
}
