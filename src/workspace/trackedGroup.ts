import type { Game, Vertex } from '../game'
import type { Candidates } from './comparison'

/** Read only the connected stones. Separate strings with a shared liberty are still distinct. */
export function chainAt(g: Game, v: Vertex) {
  const sign = g.board.signMap[v[1]][v[0]]
  return sign ? { sign, stones: g.board.getChain(v), liberties: g.board.getLiberties(v) } : null
}

/** At most two further plies. A new stone on the same point (e.g. a snapback) is not the initial group. */
export function followGroup(source: Game, line: Game, v: Vertex) {
  const first = chainAt(source, v)
  const current = chainAt(line, v)
  const [x, y] = v
  let stone = first?.sign
  let taken = false
  for (let i = source.cursor + 1; i <= line.cursor; i++) {
    const next = line.boards[i].signMap[y][x]
    if (stone && next !== stone) { taken = true; break }
    if (next) stone = next
  }
  return { first, current, taken,
    change: first && !taken && current ? current.liberties.length - first.liberties.length : null }
}

/** Offer one concrete example, not a move recommendation. Look next to the candidates for
 * a capture, a difference in atari or a move that connects previously separate strings. */
export function groupToInspect({ source, lines }: Candidates): Vertex | undefined {
  let inAtari: Vertex | undefined, connection: Vertex | undefined, mostJoined = 0
  for (const { move } of lines) {
    for (const v of source.board.getNeighbors(move)) {
      if (!source.board.signMap[v[1]][v[0]]) continue
      const [a, b] = lines.map(({ game }) => chainAt(game, v))
      if (!a || !b) { if (a !== b) return v; continue }
      if ((a.liberties.length === 1) !== (b.liberties.length === 1)) inAtari ??= v
      if (a.sign === source.toPlay && !inAtari) {
        const difference = Math.abs(a.stones.length - b.stones.length)
        if (difference > mostJoined && Math.max(a.stones.length, b.stones.length) > source.board.getChain(v).length + 1) {
          connection = v; mostJoined = difference
        }
      }
    }
  }
  return inAtari ?? connection
}
