import { describe, expect, it } from 'vitest'
import { Game, type Vertex } from '../game'
import { saveSgf } from '../sgf'
import { chooseInitiationMove } from './opponent'

const column = (x: number): Vertex[] => Array.from({ length: 9 }, (_, y) => [x, y])

describe('9×9 initiation opponent', () => {
  it('saves a threatened stone even when the opponent passed', () => {
    const g = new Game({ size: 9, firstSign: -1, setup: { black: [[3, 3]], white: [[3, 2], [2, 3], [4, 3]] } })
    g.play(null)
    const before = saveSgf(g)
    const answer = chooseInitiationMove(g)
    expect(answer).toEqual([3, 4])
    expect(chooseInitiationMove(g)).toEqual(answer)
    expect(saveSgf(g)).toBe(before)
    expect(g.cursor).toBe(1)
    expect(g.branch(1, [answer]).board.getLiberties([3, 3])).toHaveLength(3)
  })

  it('closes the last opening and passes after the front is settled', () => {
    const g = new Game({ size: 9, firstSign: -1, setup: { black: column(4).filter(v => v[1] !== 4), white: column(5) } })
    g.play(null)
    const move = chooseInitiationMove(g)
    expect(move).toEqual([4, 4])
    expect(g.play(move)).toBe('ok')
    expect(g.play(null)).toBe('ok')
    expect(chooseInitiationMove(g)).toBeNull()
    expect(g.play(null)).toBe('ok')
    expect(g.ended).toBe(true)
  })

  it('does not invade secured regions or fill its own eyes', () => {
    for (const firstSign of [1, -1] as const) {
      const g = new Game({ size: 9, firstSign, setup: { black: column(4), white: column(5) } })
      expect(chooseInitiationMove(g)).toBeNull()
      g.play(null)
      expect(chooseInitiationMove(g)).toBeNull()
    }
  })

  it('takes an exposed stone and keeps playing after the capture', () => {
    const g = new Game({ size: 9, setup: { white: [[3, 3], [6, 6]], black: [[3, 2], [2, 3], [4, 3]] } })
    const move = chooseInitiationMove(g)
    expect(move).toEqual([3, 4])
    expect(g.play(move)).toBe('ok')
    expect(g.board.getCaptures(1)).toBe(1)
    expect(chooseInitiationMove(g)).not.toBeNull()
  })

  it('preserves a studied variation and respects the ko ban on the shown prefix', () => {
    const g = new Game({ size: 9, rules: 'AGA', setup: { black: [[1, 0], [0, 1], [1, 2]], white: [[2, 0], [3, 1], [2, 2], [1, 1]] } })
    g.play([2, 1])
    g.play([7, 7])
    g.goTo(1)
    g.play([8, 7])
    g.goTo(1)
    const before = saveSgf(g)
    expect(g.isLegal([1, 1])).toBe(false)
    const answer = chooseInitiationMove(g)
    expect(answer).not.toEqual([1, 1])
    expect(answer && g.isLegal(answer)).toBe(true)
    expect(saveSgf(g)).toBe(before)
    expect(g.cursor).toBe(1)
    expect(g.moves[1].vertex).toEqual([8, 7])
  })

  it('leaves the last recapture of a triple ko alone on a 9×9 AGA line', () => {
    const black: Vertex[] = [], white: Vertex[] = []
    for (const y of [1, 4, 7]) {
      const [a, b] = y === 4 ? [white, black] : [black, white]
      a.push([1, y - 1], [0, y], [1, y + 1])
      b.push([2, y - 1], [3, y], [2, y + 1], [1, y])
    }
    const g = new Game({ size: 9, rules: 'AGA', setup: { black, white } })
    for (const y of [1, 4, 7]) expect(g.play([2, y])).toBe('ok')
    for (const y of [1, 4]) expect(g.play([1, y])).toBe('ok')
    expect(g.play([1, 7])).toBe('superko')
    const chosen = chooseInitiationMove(g)
    expect(chosen).not.toEqual([1, 7])
    expect(g.play(chosen)).toBe('ok')
  })

  it.each(['Japanese', 'Chinese', 'AGA'])('finishes legal self-play under %s without a forced ending', rules => {
    const g = new Game({ size: 9, rules })
    while (!g.ended && g.cursor < 180) expect(g.play(chooseInitiationMove(g))).toBe('ok')
    expect(g.cursor).toBeGreaterThan(15)
    expect(g.ended).toBe(true)
    expect(g.moves.slice(-2).map(m => m.vertex)).toEqual([null, null])
    expect(g.board.isValid()).toBe(true)
    expect(chooseInitiationMove(g)).toBeNull()
  })
})
