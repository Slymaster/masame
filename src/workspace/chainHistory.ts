import type { Game, GameNode, Sign, Vertex } from '../game'

type Selection = { point: Vertex; sign: Sign; start: number; node: GameNode }
type Change = { at: number; number: number; left: number | null; setup: boolean }

function replaces(node: GameNode, [x, y]: Vertex) {
  const v = node.move?.vertex
  return v?.[0] === x && v[1] === y || node.stones?.some(([[i, j]]) => x === i && y === j)
}

/** The first node of this stone, not the first occurrence of its coordinate.
 * Node identity also distinguishes identical moves in different SGF branches. */
export function selectStone(g: Game, point: Vertex): Selection | null {
  const [x, y] = point, sign = g.board.signMap[y]?.[x]
  if (!sign) return null
  let start = g.cursor
  while (start && !replaces(g.nodes[start], point) && g.boards[start - 1].signMap[y][x] === sign) start--
  return { point, sign, start, node: g.nodes[start] }
}

/** Inspect only the displayed line. Once the stone is gone it cannot reappear,
 * including after a ko, a snapback, or a setup edit. Never grade the group. */
export function chainHistory(g: Game, selection: Selection) {
  const { point, start, node, sign } = selection
  if (g.nodes[start] !== node) return null
  const [x, y] = point, changes: Change[] = []
  let number = g.moveNumber(start)
  let free = new Set<string>(), stones = new Set<string>()
  for (let at = start; at < g.nodes.length; at++) {
    const board = g.boards[at], prev = g.boards[at - 1], current = g.nodes[at]
    const move = current.move, setup = !move || !!move.setup
    if (at !== start) {
      if (!setup) number++
      if (board.signMap[y][x] !== sign || replaces(current, point)) {
        const taken = !current.stones && move?.vertex && move.sign === -sign && !board.signMap[y][x]
          && board.getCaptures(move.sign) > prev.getCaptures(move.sign)
        changes.push({ at, number, left: null, setup })
        return { changes, end: { at, number, taken: !!taken } }
      }
      // Away from a liberty only removals or SGF setup can affect the string.
      if (!current.stones && (!move?.vertex || !free.has(String(move.vertex))
        && board.getCaptures(1) === prev.getCaptures(1) && board.getCaptures(-1) === prev.getCaptures(-1))) continue
    }
    const chain = board.getChain(point), liberties = board.getLiberties(point)
    if (chain.length === stones.size && liberties.length === free.size &&
      chain.every(v => stones.has(String(v))) && liberties.every(v => free.has(String(v)))) continue
    stones = new Set(chain.map(String))
    free = new Set(liberties.map(String))
    changes.push({ at, number, left: free.size, setup })
  }
  return { changes, end: null }
}

/** A small window around the current time. The edge buttons reveal more
 * changes on long lines, without creating one DOM node per move. */
export function nearbyChanges(changes: Change[], cursor: number) {
  const i = changes.findIndex(c => c.at > cursor)
  const active = i < 0 ? changes.length - 1 : i - 1
  const first = Math.max(0, Math.min(changes.length - 5, active - 2))
  return changes.slice(first, first + 5)
}
