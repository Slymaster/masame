import GoBoard from '@sabaki/go-board'
import { describe, expect, it } from 'vitest'
import { EXAMPLES, exampleAt, reveal, startExample, tally } from './examples'

describe('Guided counts on completed positions', () => {
  it.each([
    [0, 24, 24, 9, 0],
    [1, 24, 27, 0, 1],
    [2, 28, 24, 0, -3.5],
  ])('checks the territories, dame and balance of example %i', (index, black, white, neutral, lead) => {
    const { signMap, result, choices, areas, captures } = exampleAt(index)
    expect(signMap).toHaveLength(9)
    expect(signMap.every(row => row.length === 9)).toBe(true)
    expect(result.black.territory).toBe(black)
    expect(result.white.territory).toBe(white)
    expect(areas.filter(a => !a.owner).flatMap(a => a.points)).toHaveLength(neutral)
    expect(result.lead).toBe(lead)
    expect(new Set(choices).size).toBe(choices.length)
    expect(choices).toContain(lead)
    const board = new GoBoard(signMap)
    for (const sign of [1, -1] as const) {
      const y = signMap.findIndex(row => row.includes(sign))
      const x = signMap[y].indexOf(sign)
      expect(board.getChain([x, y])).toHaveLength(signMap.flat().filter(v => v === sign).length)
      expect(areas.filter(a => a.owner === sign)).toHaveLength(2)
    }
    expect(signMap.flat().filter(x => x === 1).length + captures.white)
      .toBe(signMap.flat().filter(x => x === -1).length + captures.black)
  })

  it('reveals one contiguous area, does not count again at a neighbour or add stones or dame', () => {
    const a = startExample()
    const once = reveal(a, [0, 0]), twice = reveal(once, [1, 1])
    expect(once.seen).toHaveLength(1)
    expect(tally(twice).black).toEqual({ n: 12, complete: false })
    expect(tally(twice).white.n).toBe(0)
    const stone = reveal(twice, [3, 0])
    expect(stone.hint).toBe('stone')
    const neutral = reveal(stone, [4, 0])
    expect(tally(neutral).territory).toEqual(tally(once).territory)
    expect(neutral.seen).toHaveLength(2)
    expect(tally(a).black.n).toBe(0)
  })

  it('offers the same solution by keyboard or by answering, even with no hint', () => {
    for (let i = 0; i < EXAMPLES; i++) {
      let a = startExample(i)
      const answer = { ...a, picked: 0 }
      for (const _ of a.lesson.areas) a = reveal(a)
      expect(tally(a)).toEqual(tally(answer))
      expect(tally(a).territory).toEqual(a.lesson.result.territory)
      expect(tally(a).complete).toBe(true)
      expect(reveal(a)).toBe(a)
      expect(reveal(answer, [3, 3])).toBe(answer)
    }
  })
})
