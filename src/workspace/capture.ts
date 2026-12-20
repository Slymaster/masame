import { Game, type Vertex } from '../game'
import type { Mark } from '../board/BoardView'

type Choice = { point: Vertex; value: number; reason: 'take' | 'save' | 'press' | 'space' }

/** A small, deliberately fallible opponent. It sees captures and nearby
 * liberties, but doesn't read ahead. The hint uses the same legal moves. */
export function choice(g: Game): Choice | null {
  const board = g.board, side = g.toPlay
  let best: Choice | null = null
  for (let y = 0; y < g.info.size; y++) for (let x = 0; x < g.info.size; x++) {
    const point: Vertex = [x, y]
    if (board.get(point) || !g.isLegal(point)) continue
    const after = board.makeMove(side, point)
    const take = after.getCaptures(side) > board.getCaptures(side)
    const liberties = after.getLiberties(point).length
    const neighbors = board.getNeighbors(point)
    const save = liberties > 1 && neighbors.some(v => board.get(v) === side && board.getLiberties(v).length === 1)
    const press = neighbors.filter(v => board.get(v) === -side)
    // White attacks nearby stones and sometimes leaves a group undefended.
    const danger = press.some(v => board.getLiberties(v).length === 2)
    const value = take ? 100 : (save ? side === 1 ? 30 : 4 : 0) + (danger ? 9 : 0) +
      (press.length ? 4 : 0) + Math.min(4, liberties) - (liberties === 1 ? 20 : 0)
    if (!best || value > best.value) best = { point, value, reason: take ? 'take' : save ? 'save' : press.length ? 'press' : 'space' }
  }
  return best
}

/** Separate record. No engine, ranking, library writes, timer or passes. */
export class Capture {
  game = new Game({ size: 5, komi: 0, rules: 'Capture Go' })
  hint = false
  refusal: 'occupied' | 'suicide' | null = null
  next = choice(this.game)
  get winner() {
    const b = this.game.board
    return b.getCaptures(1) ? 1 : b.getCaptures(-1) ? -1 : 0
  }
  get done() { return !!this.winner || !this.next }
  get marks(): Mark[] {
    return this.hint && this.next && !this.done ? [{ v: this.next.point, label: 'A', tone: 'best' }] : []
  }
  play(v: Vertex | null) {
    if (!v || this.done) return false
    const result = this.game.play(v)
    if (result !== 'ok') {
      this.refusal = result === 'occupied' ? 'occupied' : 'suicide'
      return false
    }
    this.hint = false
    this.refusal = null
    const reply = !this.winner && choice(this.game)
    if (reply) this.game.play(reply.point)
    this.next = reply && !this.winner ? choice(this.game) : null
    return true
  }
  undo() {
    if (!this.game.cursor) return
    if (this.game.lastMove?.sign === -1) this.game.undo()
    this.game.undo()
    this.next = choice(this.game)
    this.hint = false
    this.refusal = null
  }
}
