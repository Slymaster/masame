import { describe, expect, it } from 'vitest'
import { Game, type Vertex } from './game'
import { localRules, gameRules, scoringMethod, validKomi } from './rules'
import { loadSgf, saveSgf } from './sgf'
import { positionQuery } from './katago'
import { score, noDead, toggleDead } from './scoring'
import { checkStores } from './profile'

describe('local rule selection', () => {
  it('keeps the game, SGF and engine in agreement, including custom komi', () => {
    for (const name of ['japanese', 'chinese', 'aga'] as const) {
      const normal = name === 'japanese' ? 6.5 : 7.5
      expect(gameRules(name, 0).komi).toBe(normal)
      expect(gameRules(name, 4).komi).toBe(.5)
      for (const komi of [normal, 0, -2.5]) {
        const g = new Game({ size: 9, ...gameRules(name, 0, komi) })
        const copy = loadSgf(saveSgf(g))
        expect(copy.info.rules).toBe(g.info.rules)
        expect(positionQuery(copy)).toMatchObject({ rules: name, komi })
      }
    }
    expect(localRules('constructor')).toBe('japanese')
    for (const k of [NaN, Infinity, 31, -.25, '6.5']) expect(validKomi(k)).toBe(false)
    const settings = (k: number) => ({ 'baduk.settings': JSON.stringify({ localRules: 'aga', localKomi: k }) })
    expect(() => checkStores(settings(5))).not.toThrow()
    expect(() => checkStores(settings(5.25))).toThrow()
  })
  it('uses live stones instead of prisoners and counts enclosed points in seki under area rules', () => {
    const m = new Game({ size: 5, setup: { black: [[1,0],[1,1],[1,2],[1,3],[1,4]],
      white: [[0,2],[3,0],[3,1],[3,2],[3,3],[3,4]] } }).board.signMap
    const dead = toggleDead(m, noDead(m), [0, 2])
    const tally = (rules: string, ha = 0, own?: number[]) => score(m, dead, { black: 2, white: 1 }, 0.5, own, scoringMethod(rules, ha))
    expect(tally('Japanese').lead).toBe(1.5)
    const area = tally('Chinese')
    expect(area.black).toMatchObject({ territory: 5, stones: 5, total: 10 })
    expect(area.white).toMatchObject({ territory: 5, stones: 5, total: 10.5 })
    expect(area.territory.every(row => !row[2])).toBe(true)
    expect(tally('Chinese', 0, Array(25).fill(0))).toEqual(area)
    expect(tally('Chinese', 4).lead).toBe(-4.5)
    expect(tally('AGA', 4).lead).toBe(-3.5)
    expect(tally('Japanese', 4).lead).toBe(1.5)
  })
  it('prevents a triple ko cycle only under AGA, including in a saved branch, and still allows passes', () => {
    const black: Vertex[] = [], white: Vertex[] = []
    for (const y of [1, 5, 9]) {
      const [a, b] = y === 5 ? [white, black] : [black, white]
      a.push([1, y - 1], [0, y], [1, y + 1])
      b.push([2, y - 1], [3, y], [2, y + 1], [1, y])
    }
    for (const rules of ['AGA', 'Japanese', 'Chinese']) {
      const g = new Game({ size: 13, rules, setup: { black, white } })
      for (const y of [1, 5, 9]) expect(g.play([2, y])).toBe('ok')
      for (const y of [1, 5]) expect(g.play([1, y])).toBe('ok')
      for (const line of [g, loadSgf(saveSgf(g)).branch(5)]) {
        expect(line.isLegal([1, 9])).toBe(rules !== 'AGA')
        expect(line.play([1, 9])).toBe(rules === 'AGA' ? 'superko' : 'ok')
        if (rules !== 'AGA') expect(line.board.signMap).toEqual(line.boards[0].signMap)
        expect(line.play(null)).toBe('ok')
        expect(line.play(null)).toBe('ok')
        expect(line.ended).toBe(true)
      }
    }
  })
})
