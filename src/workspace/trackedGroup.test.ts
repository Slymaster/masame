import { describe, expect, it } from 'vitest'
import { Game, type Vertex } from '../game'
import { loadSgf, saveSgf } from '../sgf'
import { prepareComparison } from './comparison'
import { chainAt, followGroup, groupToInspect } from './trackedGroup'

describe('follow a group through two lines', () => {
  const d4: Vertex = [3, 5], d5: Vertex = [3, 4], e6: Vertex = [4, 3]
  const start = () => loadSgf('(;SZ[9]RU[Chinese];B[cf];W[df];B[dg];W[gg];B[ef];W[fc])')

  it('recognises a group taken in only one line, without assigning it zero liberties', () => {
    const g = start(), text = saveSgf(g)
    const pair = prepareComparison(g, [d5, e6])
    expect(groupToInspect(pair)).toEqual(d4)
    expect(groupToInspect(prepareComparison(g, [e6, d5]))).toEqual(d4)
    const [a, b] = pair.lines
    expect(followGroup(g, a.game, d4)).toMatchObject({ taken: true, current: null, change: null })
    expect(followGroup(g, b.game, d4)).toMatchObject({ taken: false, current: { sign: -1, stones: [d4], liberties: [d5] }, change: 0 })
    expect(saveSgf(g)).toBe(text)
  })

  it('tracks the entire connected group and deduplicates common liberties after an extension', () => {
    const g = start().branch(6, [e6])
    const next = g.branch(g.cursor, [d5])
    const chain = followGroup(g, next, d4)
    expect(chain.current?.stones).toHaveLength(2)
    expect(chain.current?.liberties).toHaveLength(3)
    expect(chain.change).toBe(2)
    const corner = loadSgf('(;SZ[9]AB[aa][ab][ba][cc])')
    expect(chainAt(corner, [0, 0])?.stones).toHaveLength(3)
    expect(chainAt(corner, [0, 0])?.liberties).toHaveLength(3)
  })

  it('can show a stone added to an initially empty point without implying a gain from zero', () => {
    const g = start()
    expect(followGroup(g, g.branch(g.cursor, [d5]), d5)).toMatchObject({ first: null, taken: false, change: null, current: { sign: 1 } })
    expect(followGroup(g, g.branch(g.cursor, [e6, null]), d5)).toMatchObject({ first: null, taken: false, change: null, current: null })
  })

  it('suggests an atari without suggesting unrelated groups', () => {
    const g = loadSgf('(;SZ[9]AB[cf][dg]AW[df]PL[B])')
    expect(groupToInspect(prepareComparison(g, [d5, e6]))).toEqual(d4)
    expect(groupToInspect(prepareComparison(new Game({ size: 19 }), [d5, e6]))).toBeUndefined()
  })

  it('suggests a group connected in one line, without confusing a simple extension with a connection', () => {
    const g = loadSgf('(;SZ[9]AW[gf][he][hd][hc][hb]AB[gd][gg]PL[W])')
    const [f5, g5, g4]: Vertex[] = [[5, 4], [6, 4], [6, 5]]
    const pair = prepareComparison(g, [f5, g5])
    expect(groupToInspect(pair)).toEqual(g4)
    expect(groupToInspect(prepareComparison(g, [g5, f5]))).toEqual(g4)
    expect(followGroup(g, pair.lines[1].game, g4).current?.stones).toHaveLength(6)
    const single = loadSgf('(;SZ[9]AW[gf]PL[W])')
    expect(groupToInspect(prepareComparison(single, [f5, g5]))).toBeUndefined()
  })

  it('does not claim continuity after a snapback even when the same colour occupies the same point', () => {
    const g = loadSgf('(;SZ[9]AB[ah][ci]AW[ai][bh][ch][di]PL[B])')
    const reply = g.branch(0, [[1, 8], [0, 8]])
    expect(reply.cursor).toBe(2)
    expect(reply.board.getCaptures(-1)).toBe(2)
    expect(followGroup(g, reply, [1, 8])).toMatchObject({ first: null, taken: true, current: null, change: null })
    expect(followGroup(g, reply, [0, 8])).toMatchObject({ taken: true, current: { sign: -1 }, change: null })
  })
})
