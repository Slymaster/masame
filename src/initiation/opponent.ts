import type { Game, Sign, Vertex } from '../game'

/** An empty region bordered by just one colour needs no routine move from
 * either side. This is a stopping heuristic, not life and death adjudication.
 * Don't award the whole board to the first stone in the opening. */
function owners(game: Game) {
  const { board, toPlay } = game
  const hasStone = board.signMap.some(row => row.includes(toPlay))
  const seen = board.signMap.map(row => row.map(() => false))
  const owner = board.signMap.map(row => [...row])
  board.signMap.forEach((row, y) => row.forEach((s, x) => {
    if (s || seen[y][x]) return
    const region = board.getChain([x, y])
    let black = false, white = false
    for (const v of region) {
      seen[v[1]][v[0]] = true
      for (const n of board.getNeighbors(v)) {
        const side = board.get(n)
        if (side === 1) black = true
        if (side === -1) white = true
      }
    }
    if (black === white || (!hasStone && region.length > game.info.size * 2)) return
    for (const [i, j] of region) owner[j][i] = black ? 1 : -1
  }))
  return owner
}

/** Only inspect newly separated pockets, not territory already secured.
 * The board boundary is a wall. Limit the bonus to the size of one corner. */
function enclosed(after: Game['board'], neighbors: Vertex[], side: Sign) {
  const visited = new Set<number>()
  let points = 0
  for (const [x, y] of neighbors) {
    if (after.get([x, y]) || visited.has(y * after.width + x)) continue
    const region = after.getChain([x, y])
    for (const [a, b] of region) visited.add(b * after.width + a)
    if (!region.some(v => after.getNeighbors(v).some(n => after.get(n) === -side))) points += region.length
  }
  return Math.min(points, 9)
}

/** Local, one-ply 9×9 opponent. A pass competes with at most 81 candidates.
 * Every trial goes through Game.play on a detached prefix, including ko and
 * superko. Never add variations to the player's game or consult an engine. */
export function chooseInitiationMove(game: Game): Vertex | null {
  if (game.ended || game.info.result || game.info.size !== 9) return null
  const { board, toPlay: side } = game
  const own = owners(game)
  const trial = game.branch(game.cursor)
  let best: Vertex | null = null, value = 0
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
    if (board.signMap[y][x]) continue
    const point: Vertex = [x, y]
    const neighbors = board.getNeighbors(point)
    const friends = neighbors.filter(v => board.get(v) === side)
    const enemies = neighbors.filter(v => board.get(v) === -side)
    const defend = friends.some(v => board.getLiberties(v).length === 1)
    if (own[y][x] && !defend && !enemies.some(v => board.getLiberties(v).length === 1)) continue
    if (trial.play(point) !== 'ok') continue
    const after = trial.board
    trial.undo()
    const taken = after.getCaptures(side) - board.getCaptures(side)
    const liberties = after.getLiberties(point).length
    if (!taken && liberties < 2) continue // no self-atari for a routine move
    // Avoid voluntary cycles even in rulesets that permit a longer repetition.
    if (taken && trial.boards.some(b => b.signMap.every((row, j) => row.every((s, i) => s === after.signMap[j][i])))) continue
    const saved = defend && liberties > 1
    const atari = enemies.some(v => after.get(v) && after.getLiberties(v).length === 1)
    const closed = !own[y][x] && friends.length + (4 - neighbors.length) >= 2
      ? enclosed(after, neighbors, side) : 0
    const edge = Math.min(x, y, 8 - x, 8 - y)
    const star = (x === 2 || x === 6) && (y === 2 || y === 6)
    const weight = (taken ? 100 + 14 * taken : 0) + (saved ? 105 : 0)
      + (closed ? 35 + 2 * closed : 0) + (atari ? 24 : 0)
      + Math.min(5, liberties) + (star ? 5 : 0) + Math.min(2, edge)
      + (friends.length && enemies.length ? 4 : 0)
    if (weight > value) { value = weight; best = point }
  }
  return best
}
