import { HOSHI } from '../board/BoardView'
import type { Game, Move } from '../game'
import { t } from '../i18n'
import { gtp } from '../katago'

/** A flat kifu diagram. No animation, audio, engine, or secondary WebGL context. */
export function PositionDiagram({ game, cursor, move, label }: {
  game: Game; cursor: number; move: Move | null; label: string
}) {
  const n = game.info.size, last = move?.vertex, board = game.boards[cursor].signMap
  const grid = Array.from({ length: n }, (_, i) => `M0 ${i}H${n - 1}M${i} 0V${n - 1}`).join('')
  return <svg className="lib-diagram" role="img" aria-label={t.boardLabel(n) + ' · ' + label}
    viewBox={`-0.85 -0.85 ${n + .7} ${n + .7}`}>
    <path d={grid} fill="none" stroke="#604424" strokeWidth={.055} />
    {HOSHI[n]?.map(([x, y]) => <circle key={x + '-' + y} cx={x} cy={y} r={.115} fill="#462f18" />)}
    {board.map((row, y) => row.map((s, x) => s ? <circle key={y * n + x} cx={x} cy={y} r={.47}
      data-point={gtp([x, y], n)} data-color={s} fill={s === 1 ? '#251e19' : '#fffaf2'} stroke="#291d15" strokeWidth={.055} /> : null))}
    {last && board[last[1]][last[0]] === move.sign && <circle cx={last[0]} cy={last[1]} r={.205}
      fill="none" stroke={move.sign === 1 ? '#fff9e9' : '#932f1e'} strokeWidth={.11} />}
  </svg>
}
