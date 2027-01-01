import type GoBoard from '@sabaki/go-board'
import type { Game, Sign } from '../game'
import type { NumberMark } from '../workspace/markup'

export type MoveNumberMode = 'off' | 'last10' | 'all'

export interface MoveNumberNote {
  kind: 'same'
  move: number
  moveSign: Sign
  target: number
  targetSign: Sign
}

export interface MoveNumbersResult {
  marks: NumberMark[]
  notes: MoveNumberNote[]
}

const MAX_MOVE_NUMBER_NOTES = 4

export const nextMoveNumberMode = (mode: MoveNumberMode): MoveNumberMode =>
  mode === 'off' ? 'last10' : mode === 'last10' ? 'all' : 'off'

/**
 * Computes move numbers for stones still present on `board` at `cursor`, plus
 * compact ko/recapture notes (`●189 at ○186`) when a visible numbered stone replays
 * an earlier move within the active window (`#10` or `#All`).
 */
export function boardMoveNumbersWithNotes(
  game: Game,
  board: GoBoard,
  cursor: number,
  mode: MoveNumberMode,
): MoveNumbersResult {
  if (mode === 'off' || cursor <= 0) return { marks: [], notes: [] }
  const limit = Math.min(cursor, game.moves.length)
  const latest = new Map<string, { at: [number, number]; n: number; sign: Sign; prev?: { n: number; sign: Sign } }>()
  let total = 0
  for (let i = 0; i < limit; i++) {
    const mv = game.moves[i]
    if (mv.setup) {
      // Clear any stale move number on intersections overwritten by a setup stone (AB/AW/AE).
      const stones = game.nodes[i + 1]?.stones
      if (stones) for (const [v] of stones) latest.delete(`${v[0]},${v[1]}`)
      continue
    }
    total++
    if (!mv.vertex) continue
    const key = `${mv.vertex[0]},${mv.vertex[1]}`
    const prior = latest.get(key)
    latest.set(key, {
      at: mv.vertex,
      n: total,
      sign: mv.sign,
      ...(prior && { prev: { n: prior.n, sign: prior.sign } }),
    })
  }
  const minMove = mode === 'last10' ? total - 9 : 1
  const marks: NumberMark[] = []
  const notes: MoveNumberNote[] = []
  for (const { at, n, sign, prev } of latest.values()) {
    if (n < minMove) continue
    if (board.get(at) !== sign) continue
    marks.push(n === total ? { at, n, last: true } : { at, n })
    if (prev && prev.n >= minMove) {
      notes.push({ kind: 'same', move: n, moveSign: sign, target: prev.n, targetSign: prev.sign })
    }
  }
  notes.sort((a, b) => a.move - b.move)
  return {
    marks,
    notes: notes.length > MAX_MOVE_NUMBER_NOTES ? notes.slice(-MAX_MOVE_NUMBER_NOTES) : notes,
  }
}

/**
 * Computes move numbers for stones still present on `board` at `cursor`.
 * Matches `Game.moveNumber()`: skips `setup` nodes and passes, omits captured
 * stones, and shows the latest move number on replayed intersections.
 */
export function boardMoveNumbers(game: Game, board: GoBoard, cursor: number, mode: MoveNumberMode): NumberMark[] {
  return boardMoveNumbersWithNotes(game, board, cursor, mode).marks
}
