import type { SignMap } from '@sabaki/go-board'
import type { Game, Move, Vertex } from '../game'
import { finished, type Frame } from './logic'

export type Corner = 0 | 1 | 2 | 3
export const corners: Corner[] = [0, 1, 2, 3]
export const nearest = (n: number, [x, y]: Vertex) => ((x >= n / 2 ? 1 : 0) + (y >= n / 2 ? 2 : 0)) as Corner
export function cornerFrame(n: number, width: number, k: Corner): Frame {
  const side = Math.min(n, width)
  const x = k & 1 ? n - side : 0, y = k & 2 ? n - side : 0
  return [x, y, x + side - 1, y + side - 1]
}

/** Read inwards from a corner along the two edges. Testing both edge orders at all
 * four corners is exactly the eight dihedral symmetries. Empty points must match too. */
function sample(map: SignMap, side: number, k: Corner, transpose = false) {
  const m = map.length - 1
  let value = ''
  for (let y = 0; y < side; ++y) for (let x = 0; x < side; ++x) {
    const a = transpose ? y : x, b = transpose ? x : y
    value += 'o.x'[map[k & 2 ? m - b : b][k & 1 ? m - a : a] + 1]
  }
  return value
}
export function pattern(map: SignMap, width: number, corner: Corner) {
  const side = Math.min(map.length, width)
  const direct = sample(map, side, corner), reflected = sample(map, side, corner, true)
  if (/[xo]/.test(direct)) return { side, direct, reflected }
}
export type Pattern = NonNullable<ReturnType<typeof pattern>>
export interface Hit {
  corner: Corner
  at: number
  ply: number
  size: number
  next: Move[]
  /** The local diagram in the original orientation of the found game. */
  stones: string
}

function continuation(g: Game, at: number) {
  const next: Move[] = []
  for (let i = at; i < g.moves.length && next.length < 3; i++) {
    if (!g.moves[i].setup) next.push(g.moves[i])
  }
  return next
}

/** A shape held during ten moves elsewhere counts once. If it disappears and returns,
 * count a new occurrence. A whole-board shape gets only one hit per occurrence. */
export function findShapes(g: Game, query: Pattern): Hit[] {
  const hits: Hit[] = [], n = g.info.size
  if (n < query.side || !finished(g)) return hits
  const previous = [false, false, false, false]
  let ply = 0
  for (let at = 0; at < g.boards.length; at++) {
    if (at && !g.moves[at - 1].setup) ply++
    const map = g.boards[at].signMap
    for (const k of corners) {
      const raw = sample(map, query.side, k)
      const matches = raw === query.direct || raw === query.reflected
      const i = n === query.side ? 0 : k
      if (matches && !previous[i]) {
        const [x, y] = cornerFrame(n, query.side, k)
        const stones = map.slice(y, y + query.side).map(row => row.slice(x, x + query.side).map(s => 'o.x'[s + 1]).join('')).join('')
        hits.push({ corner: k, at, ply, size: n, next: continuation(g, at), stones })
      }
      if (n === query.side && !matches && k < 3) continue
      previous[i] = matches
      if (n === query.side && matches) break
    }
  }
  return hits
}
