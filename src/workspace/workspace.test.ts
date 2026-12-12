import { describe, expect, it, vi } from 'vitest'
import { Game, type Vertex } from '../game'
import { loadSgf, saveSgf } from '../sgf'
import { type Analysis, positionQuery } from '../katago'
import { protectGame, setAssistanceBlocked } from '../ogsSafety'
import { Study, snapshot, restore, sameOrigin } from './document'
import { compare, prepareComparison } from './comparison'
import { FirstSteps } from './firstSteps'

describe('independent study', () => {
  it('preserves the starting variation, annotations, unknown properties, result and collection on undo/redo', () => {
    const g = loadSgf('(;SZ[9]RE[W+R]XA[ok];B[aa](;W[bb])(;W[cc]C[word];B[dd]))(;SZ[13])')
    g.switchVariation(1)
    const original = saveSgf(g), s = new Study(g)
    expect(s.game.fork?.k).toBe(2)
    s.annotate('étude ] 星'); s.play([6, 7])
    const restored = restore(snapshot(s.game))
    expect(restored.nodes[2].data.C).toEqual(['étude ] 星'])
    expect(restored.lastMove?.vertex).toEqual([6, 7])
    expect(saveSgf(restored)).toContain('XA[ok]')
    expect(saveSgf(restored)).toContain('SZ[13]')
    s.step(); s.step()
    expect(saveSgf(s.game)).toBe(original)
    s.step(true); expect(s.game.nodes[2].data.C).toEqual(['étude ] 星'])
    expect(saveSgf(g)).toBe(original)
    s.play(null); expect(s.canRedo).toBe(false)
  })
  it('distinguishes sibling variations even at the same move in the same file', () => {
    const g = loadSgf('(;SZ[9];B[aa](;W[bb])(;W[cc]))')
    const origin = snapshot(g)
    expect(sameOrigin(origin, snapshot(restore(origin)))).toBe(true)
    g.switchVariation(1)
    expect(g.cursor).toBe(origin.cursor)
    expect(sameOrigin(origin, snapshot(g))).toBe(false)
  })
  it('refuses malformed drafts and protected origins', () => {
    const g = new Game({ size: 9 })
    expect(() => restore({ ...snapshot(g), path: [-1] })).toThrow()
    protectGame(g, 22)
    expect(() => new Study(g)).toThrow()
  })
})

describe('local comparison', () => {
  const moves: [Vertex, Vertex] = [[3, 4], [4, 3]]
  const source = () => loadSgf('(;SZ[9]RU[Chinese];B[cf];W[df];B[dg];W[gg];B[ef];W[fc])')
  const read = (scores: number[], visits = 400) => async () => ({ rootVisits: visits, scoreLead: scores.shift(), pv: [[1, 1]] } as Analysis)
  it('replays the same history and rules for A and B and records the immediate capture', async () => {
    const g = source(), calls: number[] = []
    const candidates = prepareComparison(g, moves)
    const r = await compare(candidates, async (b, q) => {
      expect(positionQuery(b).moves).toHaveLength(7)
      expect(positionQuery(b).rules).toBe('chinese')
      calls.push(q.maxVisits as number)
      return read([b.lastMove?.vertex?.[0] === 3 ? -1 : 2])()
    }, () => true)
    expect(calls).toEqual([100, 100, 400, 400])
    expect(r).toMatchObject({ stable: true, delta: 3 })
    expect(candidates.lines[0].captures).toBe(1)
    expect(g.cursor).toBe(6)
  })
  it('can inspect both groups before analysis and discards a read after a move or an OGS lock', async () => {
    const g = source(), candidates = prepareComparison(g, moves)
    expect(candidates.lines.map(({ captures, liberties }) => [captures, liberties])).toEqual([[1, 4], [0, 4]])
    expect(candidates.lines[0].game.board.signMap[5][3]).toBe(0)
    expect(candidates.lines[1].game.board.signMap[5][3]).toBe(-1)
    expect(g.board.signMap[5][3]).toBe(-1)
    expect(() => prepareComparison(g, [moves[0], moves[0]])).toThrow()
    const ask = vi.fn(read([1, 2, 3, 4]))
    g.goTo(4)
    await expect(compare(candidates, ask, () => true)).rejects.toThrow()
    g.goTo(6)
    try {
      setAssistanceBlocked(true)
      expect(() => prepareComparison(g, moves)).toThrow()
    } finally { setAssistanceBlocked(false) }
    await expect(compare(candidates, ask, () => true)).rejects.toThrow()
    expect(ask).not.toHaveBeenCalled()
  })
  it('abstains on reversals, small gaps, unstable estimates, missing visits and cancelled or online requests', async () => {
    for (const scores of [[0, 2, 1, 0], [0, .5, 0, .4], [0, 4, 0, 2]]) expect((await compare(prepareComparison(source(), moves), read(scores), () => true)).stable).toBe(false)
    expect((await compare(prepareComparison(source(), moves), read([1, 4, 1, 4], 98), () => true)).stable).toBe(false)
    await expect(compare(prepareComparison(source(), moves), read([]), () => false)).rejects.toThrow()
    try {
      await expect(compare(prepareComparison(source(), moves), async () => { setAssistanceBlocked(true); return read([3])() }, () => true)).rejects.toThrow()
    } finally { setAssistanceBlocked(false) }
  })
})

it('teaches six gestures, corrects counting and ends the guided line with a real capture', () => {
  for (let i = 0; i < 7; i++) {
    const step = new FirstSteps(i)
    expect(step.try([0, 0])).toBe(false)
    if (i === 1) { step.try([3, 4]); expect(step.try([3, 4])).toBe(false); step.try([3, 6]) }
    else if (i === 5) { step.try(null); step.count(27); expect(step.done).toBe(false); step.count(18); expect(step.total.lead).toBe(-6.5) }
    else for (let k = 0; k < 4 && !step.done; k++) step.try(step.hints[0])
    expect(step.done).toBe(true)
    if (i === 2 || i === 6) expect(step.game.board.getCaptures(1)).toBe(1)
    if (i === 3) expect(step.game.board.getLiberties([3, 4])).toHaveLength(3)
    if (i === 4) expect(step.game.cursor).toBe(1)
  }
})
