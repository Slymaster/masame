import { describe, expect, it } from 'vitest'
import { loadSgf } from '../sgf'
import { advance, begin, nextFrame, rotate } from './branchReading'
import { differentPoints } from './comparison'
import { snapshot } from './document'
import { nearestFork, visitSample } from './variations'

describe('side-by-side reading of an SGF fork', () => {
  it('sees the capture and the extension without choosing a path or caching an unseen position', () => {
    const g = loadSgf('(;SZ[9];B[cf];W[df];B[dg];W[gg];B[ef];W[fc](;B[de])(;B[ed];W[de]))')
    const fork = nearestFork(g)!, before = snapshot(g)
    const one = begin(fork, g.info.firstSign), two = advance(one)
    expect(one.depth).toBe(1)
    expect(one.previous!.frames[0].board).toBe(g.boards[6])
    expect(differentPoints(...one.frames)).toEqual([[4, 3], [3, 4], [3, 5]])
    expect(one.frames[0].board.getCaptures(1)).toBe(1)
    expect(two.frames.map(x => x.captures)).toEqual([1, 0])
    expect(two.frames.map(x => [x.at, x.number, x.toPlay])).toEqual([[7, 7, -1], [8, 8, 1]])
    expect(two.frames[0]).toBe(one.frames[0])
    expect(two.frames[1].board.getLiberties([3, 5])).toHaveLength(3)
    expect(two.previous).toBe(one)
    expect(advance(two)).toBe(two)
    expect(snapshot(g)).toEqual(before)
    expect(fork.node.children[1].board).toBeUndefined()
    expect(fork.node.children[1].children[0].board).toBeUndefined()
    visitSample(g, fork, 1, two.frames[1])
    expect(g.board.signMap).toEqual(two.frames[1].board.signMap)
    expect(g.cursor).toBe(8)
    expect(snapshot(g).sgf).toBe(before.sgf)
  })

  it('keeps equal moves distinct, counts passes but not SGF placements or comments and stops before a nested fork', () => {
    const g = loadSgf('(;SZ[9]AB[dd]PL[W](;W[]N[A];B[aa])(;W[]N[B];C[second];AE[dd]AB[cc]PL[W](;W[hh])(;W[ff])))')
    const fork = nearestFork(g)!, one = begin(fork, g.info.firstSign)
    expect(one.previous!.frames[1].toPlay).toBe(-1)
    expect(one.frames.map(f => f.node.data.N?.[0])).toEqual(['A', 'B'])
    expect(differentPoints(...one.frames)).toEqual([])
    expect(one.frames[0].lastMove).toEqual({ sign: -1, vertex: null })
    const two = advance(one), three = advance(two)
    expect(two.frames.map(f => f.number)).toEqual([2, 1])
    expect(two.frames[1].lastMove).toBeNull()
    expect(three.frames[1].toPlay).toBe(-1)
    expect(three.frames[1].board.signMap[3][3]).toBe(0)
    expect(three.frames[1].board.signMap[2][2]).toBe(1)
    expect(g.boards[0].signMap[3][3]).toBe(1)
    expect(nextFrame(three, 1)).toBeUndefined()
    expect(advance(three)).toBe(three)
    visitSample(g, fork, 1, three.frames[1])
    expect(nearestFork(g)!.node).toBe(three.frames[1].node)
    expect(g.toPlay).toBe(-1)
    expect(g.moveNumber()).toBe(1)
  })

  it('opens only two nodes in a wide fork and skips the other panel while browsing', () => {
    const g = loadSgf('(;SZ[19];B[dc]' + '(;W[ee];B[gc];W[gg])'.repeat(300) + ')')
    g.switchVariation(299)
    const fork = nearestFork(g)!, one = begin(fork, g.info.firstSign)
    expect(one.indices).toEqual([0, 299])
    expect(rotate(one.indices, 300, 0, -1)).toEqual([298, 299])
    expect(rotate(one.indices, 300, 1, 1)).toEqual([0, 1])
    expect(rotate([1, 2], 3, 0, 1)).toEqual([0, 2])
    const other = begin(fork, g.info.firstSign, [87, 289])
    expect(other.frames[0].node).toBe(fork.node.children[87])
    expect(other.frames[1].node).toBe(fork.node.children[289])
    expect(fork.node.children.slice(1, -1).every(n => !n.board && !n.children[0].board)).toBe(true)
  })
})
