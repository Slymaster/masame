import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Game, Vertex } from '../game'
import { lang, t } from '../i18n'
import { gtp } from '../katago'
import { chainAt } from './trackedGroup'
import { chainHistory, nearbyChanges, selectStone } from './chainHistory'
import './studyChain.css'

const count = (n: number) => lang === 'fr' ? `${n} liberté${n > 1 ? 's' : ''}` : `${n} ${n === 1 ? 'liberty' : 'liberties'}`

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
  const fr = lang === 'fr', { cursor, info } = game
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
  const stop = fr ? 'Arrêter le suivi du groupe' : 'Stop following this group'
  const title = t.color(pin.sign) + ' · ' + gtp(pin.point, info.size)
  const stones = group?.stones.length, left = group?.liberties.length
  const missing = before ? (fr ? 'Avant la pose' : 'Before placement')
    : end?.taken ? (fr ? `Prise au coup ${end.number}` : `Captured on move ${end.number}`)
    : (fr ? 'Pierre retirée ou remplacée' : 'Stone removed or replaced')
  const coords = group && group.liberties.length <= 5
    ? group.liberties.sort(([x, y], [a, b]) => y - b || x - a).map(v => gtp(v, info.size)).join(' · ') : ''
  const panel = <section ref={box} className="study-chain" aria-label={fr ? 'Suivi du groupe' : 'Following a group'}>
    <div className="sc-reading" role="status" aria-atomic="true">
      <div className="sc-title"><b>{title}</b>
        {left === 1 && <strong>Atari</strong>}
        {group && <span>{stones} {fr ? 'pierre' : 'stone'}{stones !== 1 && 's'}</span>}
      </div>
      {left === undefined ? <p>{missing}</p> : <p><b>{count(left)}</b>{coords && <span>{coords}</span>}</p>}
    </div>
    <button className="sc-stop" type="button" aria-label={stop} title={stop + (fr ? ' · Échap' : ' · Esc')} onClick={release}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
    </button>
    {before && <button className="sc-jump" type="button" onClick={() => jump(pin.start)}>{fr ? 'Voir la pose' : 'See placement'}</button>}
    {gone && <button className="sc-jump" type="button" onClick={() => jump(end.at - 1)}>{end.taken
      ? fr ? 'Avant la prise' : 'Before capture'
      : fr ? 'Position précédente' : 'Previous position'}</button>}
    {changes.length > 1 && <div className="sc-steps" role="group" aria-label={fr ? 'Évolution du groupe' : 'Group changes'}>
      <span aria-hidden="true">{fr ? 'Coup' : 'Move'}<span>{fr ? 'Libertés' : 'Liberties'}</span></span>
      {nearbyChanges(changes, cursor).map(c => {
        const at = c.setup ? (fr ? 'Placement' : 'Setup') + ' · ' + c.number : t.move(c.number)
        const text = at + ' · ' + (c.left !== null ? count(c.left) : end?.taken ? (fr ? 'Prise' : 'Capture') : (fr ? 'Fin du suivi' : 'Tracking ends'))
        return <button type="button" key={c.at} title={text} aria-label={text} aria-current={c.at === cursor ? 'step' : undefined}
          onClick={() => go(c.at)}>
          {c.setup && c.at > 0 ? '◇' : c.number}<b>{c.left ?? '×'}</b>
        </button>
      })}
    </div>}
  </section>
  return { inspect, panel, release, group: group ? { stones: group.stones, liberties: group.liberties } : undefined }
}
