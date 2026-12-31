import { ui } from '../i18n/ui'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Game, Vertex } from '../game'
import { lang, t } from '../i18n'
import { gtp } from '../katago'
import { chainAt } from './trackedGroup'
import { chainHistory, nearbyChanges, selectStone } from './chainHistory'
import './studyChain.css'

const count = (n: number) => lang === 'ko' ? `${n}활로` : lang === 'ja' ? `呼吸点 ${n}`
  : lang === 'it' ? `${n} libertà` : lang === 'de' ? `${n} ${n === 1 ? 'Freiheit' : 'Freiheiten'}`
  : ui(`${n} liberté${n > 1 ? 's' : ''}`,
  `${n} ${n === 1 ? 'liberty' : 'liberties'}`,
  `${n} ${n === 1 ? 'libertad' : 'libertades'}`,
  `${n} liberdade${n === 1 ? '' : 's'}`, `${n} 口气`)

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
  const stop = ui('Arrêter le suivi du groupe', 'Stop following this group', 'Dejar de seguir este grupo', 'Parar de acompanhar este grupo', '停止跟踪此棋块')
  const title = t.color(pin.sign) + ' · ' + gtp(pin.point, info.size)
  const left = group?.liberties.length
  const missing = before ? (ui('Avant la pose', 'Before placement', 'Antes de colocar', 'Antes de colocar', '落子前'))
    : end?.taken ? (ui(`Prise au coup ${end.number}`, `Captured on move ${end.number}`, `Captura en la jugada ${end.number}`, `Captura na jogada ${end.number}`, `第 ${end.number} 手被提`))
    : (ui('Pierre retirée ou remplacée', 'Stone removed or replaced', 'Piedra retirada o reemplazada', 'Pedra retirada ou substituída', '棋子已被移除或替换'))
  const coords = group && group.liberties.length <= 5
    ? group.liberties.sort(([x, y], [a, b]) => y - b || x - a).map(v => gtp(v, info.size)).join(' · ') : ''
  const panel = <section ref={box} className="study-chain" aria-label={ui('Suivi du groupe', 'Following a group', 'Seguimiento de un grupo', 'Acompanhando um grupo', '跟踪棋块')}>
    <div className="sc-reading" role="status" aria-atomic="true">
      <div className="sc-title"><b>{title}</b>
        {left === 1 && <strong>{ui("Atari", "Atari", "Atari", "Atari", "打吃")}</strong>}
        {group && <span>{t.stones(group.stones.length)}</span>}
      </div>
      {left === undefined ? <p>{missing}</p> : <p><b>{count(left)}</b>{coords && <span>{coords}</span>}</p>}
    </div>
    <button className="sc-stop" type="button" aria-label={stop} title={stop + (ui(' · Échap', ' · Esc', ' · Esc', ' · Esc', ' · Esc'))} onClick={release}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
    </button>
    {before && <button className="sc-jump" type="button" onClick={() => jump(pin.start)}>{ui('Voir la pose', 'See placement', 'Ver colocación', 'Ver colocação', '查看落子')}</button>}
    {gone && <button className="sc-jump" type="button" onClick={() => jump(end.at - 1)}>{end.taken
      ? ui('Avant la prise', 'Before capture', 'Antes de la captura', 'Antes da captura', '被提前')
      : ui('Position précédente', 'Previous position', 'Posición anterior', 'Posição anterior', '上一局面')}</button>}
    {changes.length > 1 && <div className="sc-steps" role="group" aria-label={ui('Évolution du groupe', 'Group changes', 'Cambios del grupo', 'Mudanças do grupo', '棋块变化')}>
      <span aria-hidden="true">{ui('Coup', 'Move', 'Jugada', 'Jogada', '手数')}<span>{ui('Libertés', 'Liberties', 'Libertades', 'Liberdades', '气')}</span></span>
      {nearbyChanges(changes, cursor).map(c => {
        const at = c.setup ? (ui('Placement', 'Setup', 'Posición preparada', 'Posição montada', '摆子')) + ' · ' + c.number : t.move(c.number)
        const text = at + ' · ' + (c.left !== null ? count(c.left) : end?.taken ? (ui('Prise', 'Capture', 'Captura', 'Captura', '提子')) : (ui('Fin du suivi', 'Tracking ends', 'Fin del seguimiento', 'Fim do acompanhamento', '跟踪结束')))
        return <button type="button" key={c.at} title={text} aria-label={text} aria-current={c.at === cursor ? 'step' : undefined}
          onClick={() => go(c.at)}>
          {c.setup && c.at > 0 ? '◇' : c.number}<b>{c.left ?? '×'}</b>
        </button>
      })}
    </div>}
  </section>
  return { inspect, panel, release, group: group ? { stones: group.stones, liberties: group.liberties } : undefined }
}
