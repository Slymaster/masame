import type { SignMap } from '@sabaki/go-board'
import type { Game, Vertex } from '../game'
import { protectedSource, settledResult } from '../ogsSafety'
import { loadSgf, MAX_SGF, sgfGameCount } from '../sgf'

export type Frame = [number, number, number, number]
export type Direction = -1 | 1

/** Keep the full square under the finger, even against the edge. */
export function square(n: number, width: number, [x, y]: Vertex): Frame {
  const side = Math.min(n, width)
  const start = (v: number) => Math.max(0, Math.min(n - side, v - Math.floor(side / 2)))
  const a = start(x), b = start(y)
  return [a, b, a + side - 1, b + side - 1]
}

/** Changes of intersections, including a capture made by a move outside the frame.
 * The indices are SGF node indices, not move numbers. Passes and notes do not count. */
export function localChanges(game: Game, [a, b, c, d]: Frame): number[] {
  const indices: number[] = []
  outer: for (let i = 1; i < game.boards.length; i++) {
    const before = game.boards[i - 1].signMap, after = game.boards[i].signMap
    for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) {
      if (before[y][x] !== after[y][x]) { indices.push(i); continue outer }
    }
  }
  return indices
}

export function adjacent(indices: readonly number[], at: number, direction: Direction) {
  if (direction > 0) return indices.find(i => i > at)
  for (let i = indices.length - 1; i >= 0; --i) if (indices[i] < at) return indices[i]
}

/** Replay real intervening moves and the final local change. Skip annotation-only nodes. */
export function detour(game: Game, target: number | undefined) {
  const path: number[] = []
  if (target === undefined) return path
  for (let i = game.cursor + 1; i < target; i++) if (!game.moves[i - 1].setup) path.push(i)
  path.push(target)
  return path
}

export function pin(game: Game) {
  return { node: game.nodes[game.cursor], at: game.cursor, ply: game.moveNumber(), map: game.board.signMap.map(row => row.slice()) }
}

/** Only the two endpoints matter. A colour change is one occupied point, not two events. */
export function changes(before: SignMap, after: SignMap) {
  const occupied: Vertex[] = [], empty: Vertex[] = []
  for (let y = 0; y < after.length; y++) for (let x = 0; x < after.length; x++) {
    if (before[y][x] !== after[y][x]) (after[y][x] ? occupied : empty).push([x, y])
  }
  return { occupied, empty, differences: occupied.concat(empty) }
}

/** The host also disables the entire toolset during a live session. Never let a typed
 * result override a live marker, nor use an unfinished record as an external example. */
export function finished(game: Game) {
  return protectedSource(game) === null && settledResult(game.info.result) &&
    !/^void$/i.test(game.info.result!.trim()) && game.moveNumber(game.moves.length) > 0
}

export function readFinished(text: string) {
  if (!text || text.length > MAX_SGF) return
  try {
    const game = loadSgf(text)
    if (sgfGameCount(game) === 1 && finished(game)) return game
  } catch { /* The caller reports a single unreadable record without exposing its contents. */ }
}
