import { describe, expect, it } from 'vitest'
import { Game, type Vertex } from '../game'
import { loadSgf, saveSgf } from '../sgf'
import { chainHistory, nearbyChanges, selectStone } from './chainHistory'

const d4: Vertex = [3, 5]
const example = '(;SZ[9];B[cf];W[df];B[dg];W[gg];B[ef];W[fc](;B[de])(;B[ed];W[de]))'

describe('liberties of a selected stone in Study', () => {
  it('jumps between actual changes and follows the displayed variation without editing it', () => {
    const g = loadSgf(example)
    const original = saveSgf(g)
    g.goTo(6)
    const pin = selectStone(g, d4)!
    expect(pin.start).toBe(2)
    const trail = () => chainHistory(g, pin)!
    expect(trail().changes.map(c => [c.number, c.left])).toEqual([[2, 3], [3, 2], [5, 1], [7, null]])
    expect(trail().end).toEqual({ at: 7, number: 7, taken: true })
    expect(g.cursor).toBe(6)
    g.goTo(7); g.switchVariation(1)
    expect(trail().changes.map(c => [c.number, c.left])).toEqual([[2, 3], [3, 2], [5, 1], [8, 3]])
    expect(trail().end).toBeNull()
    expect(g.cursor).toBe(7)
    expect(saveSgf(g)).toBe(original)
  })

  it('ignores empty intersections and unrelated identical siblings', () => {
    const g = loadSgf('(;SZ[9](;W[df]C[one])(;W[df]C[two]))')
    expect(selectStone(g, [4, 4])).toBeNull()
    const pin = selectStone(g, d4)!
    g.switchVariation(1)
    expect(chainHistory(g, pin)).toBeNull()
    expect(chainHistory(loadSgf(example), pin)).toBeNull()
  })

  it('never joins the two white stones at A1 across a snapback', () => {
    const a1: Vertex = [0, 8], g = loadSgf('(;SZ[9]AB[ah][ci]AW[ai][bh][ch][di]PL[B];B[bi];W[ai])')
    g.goTo(0)
    const old = selectStone(g, a1)!
    g.goTo(2)
    const fresh = selectStone(g, a1)!
    expect(old.start).toBe(0)
    expect(fresh.start).toBe(2)
    expect(chainHistory(g, old)?.end).toEqual({ at: 1, number: 1, taken: true })
    expect(chainHistory(g, fresh)?.changes.map(c => c.number)).toEqual([2])
  })

  it('distinguishes SGF editing from a capture and never counts comments as moves', () => {
    const g = loadSgf('(;SZ[9]AB[aa];C[A];AW[ab];W[];C[B];AE[aa];AB[aa];B[ba])')
    g.goTo(0)
    const pin = selectStone(g, [0, 0])!
    expect(chainHistory(g, pin)).toMatchObject({
      changes: [{ at: 0, number: 0, left: 2 }, { at: 2, number: 0, left: 1, setup: true }, { at: 5, number: 1, left: null }],
      end: { at: 5, number: 1, taken: false },
    })
    g.goTo(7)
    expect(selectStone(g, [0, 0])?.start).toBe(6)
    const placed = loadSgf('(;SZ[9]AB[aa];AE[aa]AB[aa])')
    expect(selectStone(placed, [0, 0])?.start).toBe(1)
  })

  it('keeps changes in the shape even when consecutive liberty totals agree', () => {
    const g = loadSgf('(;SZ[9]AB[aa]AW[ab];AE[ab]AW[ba])')
    expect(chainHistory(g, selectStone(g, [0, 0])!)?.changes.map(c => [c.at, c.left])).toEqual([[0, 1], [1, 1]])
  })

  it('finds a new liberty when a stone further away captures a neighbour', () => {
    // The white stone at b1 is removed by Black at c1. c1 was never a liberty of a1.
    const g = loadSgf('(;SZ[9]AB[ai][bh]AW[bi]PL[B];B[ci])')
    const pin = selectStone(g, [0, 8])!
    expect(chainHistory(g, pin)?.changes.map(c => c.left)).toEqual([1, 2])
  })

  it('offers a finite window around every change, including both ends of long lines', () => {
    const steps = Array.from({ length: 50 }, (_, i) => ({ at: i * 2 + 2, number: i + 1, left: 2, setup: false }))
    for (const cursor of [0, 1, 2, 5]) expect(nearbyChanges(steps, cursor)).toEqual(steps.slice(0, 5))
    expect(nearbyChanges(steps, 51)).toEqual(steps.slice(22, 27))
    expect(nearbyChanges(steps, 105)).toEqual(steps.slice(-5))
    expect(nearbyChanges(steps.slice(0, 2), 1)).toEqual(steps.slice(0, 2))
  })

  it('agrees with a full board walk on a legal sequence, including connections and captures', () => {
    const g = new Game({ size: 9 })
    let seed = 814
    const next = () => (seed = (seed * 16807) % 2147483647)
    for (let i = 0; i < 110 && !g.ended; i++) {
      const legal = g.board.signMap.flatMap((row, y) => row.flatMap((_, x) => g.isLegal([x, y]) ? [[x, y] as Vertex] : []))
      g.play(legal[next() % legal.length] ?? null)
    }
    expect(g.moves).toHaveLength(110)
    for (let i = 0; i < g.moves.length; i += 4) {
      const v = g.moves[i].vertex
      if (!v) continue
      g.goTo(i + 1)
      const pin = selectStone(g, v)!
      const actual = chainHistory(g, pin)!.changes
      const expected = []
      let last = ''
      for (let at = i + 1; at < g.boards.length; at++) {
        const b = g.boards[at]
        if (b.get(v) !== pin.sign) { expected.push([at, null]); break }
        const liberties = b.getLiberties(v)
        const key = JSON.stringify([b.getChain(v).sort(), liberties.sort()])
        if (key !== last) expected.push([at, liberties.length])
        last = key
      }
      expect(actual.map(c => [c.at, c.left])).toEqual(expected)
    }
  })
})
