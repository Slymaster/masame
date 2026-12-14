import { describe, expect, it, vi } from 'vitest'
import { Game, type Vertex } from '../game'
import { loadSgf, saveSgf } from '../sgf'
import { type Analysis, positionQuery } from '../katago'
import { protectGame, setAssistanceBlocked } from '../ogsSafety'
import { Study, snapshot, restore, sameOrigin } from './document'
import { compare, prepareComparison, reviewChoices } from './comparison'
import { FirstSteps, instructions, retryHint, STEPS } from './firstSteps'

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
  it('returns to the selected sibling across identical passes without changing comments or the edit stacks', () => {
    const g = loadSgf('(;SZ[9];B[aa](;W[]C[left];B[bb])(;W[]C[right](;B[cc])(;B[dd])))')
    g.goTo(2); g.switchVariation(1); g.goTo(3); g.switchVariation(1); g.goTo(2)
    const origin = snapshot(g), doc = new Study(g)
    expect(doc.atStart).toBe(true)
    doc.game.switchVariation(1)
    expect(doc.atStart).toBe(false)
    doc.annotate('Left »')
    doc.game.goTo(3)
    doc.annotate('New')
    doc.step()
    const draft = saveSgf(doc.game)
    expect(doc.returnToStart()).toBe(true)
    expect(doc.atStart).toBe(true)
    expect(doc.game.nodes[2].data.C).toEqual(['right'])
    expect(doc.game.nodes[3].move?.vertex).toEqual([3, 3])
    expect(saveSgf(doc.game)).toBe(draft)
    expect(doc.canUndo && doc.canRedo).toBe(true)
    doc.step(true)
    expect(doc.game.nodes[3].data.C).toEqual(['New'])
    expect(snapshot(g)).toEqual(origin)
  })
  it('counts moves separately from setup nodes and follows an extended draft without losing the continuation', () => {
    const source = loadSgf('(;SZ[9];B[aa];C[read];W[bc];B[dd])')
    const doc = new Study(source, undefined, 3)
    expect(doc.startNumber).toBe(2)
    expect(doc.atStart).toBe(true)
    doc.game.goTo(4)
    expect(doc.play([7, 6])).toBe('ok')
    expect(doc.returnToStart()).toBe(true)
    expect(doc.game.cursor).toBe(3)
    expect(doc.game.nodes[5].move?.vertex).toEqual([7, 6])
    expect(source.cursor).toBe(4)
  })
  it('resumes a review decision even when the source cursor was elsewhere and opens older drafts', () => {
    const data = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
    })
    try {
      const source = loadSgf('(;SZ[9];B[ab];W[bc];B[cd])')
      const doc = new Study(source, undefined, 1)
      doc.play([4, 4])
      expect(doc.persist()).toBe(true)
      const resumed = Study.resume()!
      expect(resumed.start).toBe(1)
      expect(resumed.game.cursor).toBe(2)
      expect(resumed.returnToStart()).toBe(true)
      expect(resumed.game.cursor).toBe(1)
      const old = JSON.stringify({ v: 1, source: snapshot(source), work: snapshot(doc.game) })
      data.set('masame.studyDraft', old)
      expect(Study.resume()?.start).toBe(3)
    } finally { vi.unstubAllGlobals() }
  })
  it('rejects an invalid path atomically, including malformed cursors', () => {
    const g = loadSgf('(;SZ[9];B[aa](;W[bb])(;W[cc]))'), before = snapshot(g)
    for (const path of [[0, 1, 3], [0, -1], [0, 0.2], [1]]) expect(g.goToPath(path, 1)).toBe(false)
    for (const cursor of [-1, NaN, 1.2, 3]) expect(g.goToPath([0, 1], cursor)).toBe(false)
    expect(snapshot(g)).toEqual(before)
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
  it('offers the recorded move and the reviewed alternative only at the matching legal turn', () => {
    const g = source(), [d5, e6] = moves
    g.play(d5)
    g.goTo(6)
    expect(reviewChoices(g, d5, e6)).toEqual([d5, e6])
    for (const v of [undefined, null, d5, [3, 5], [0, 9], [-1, 0]] as const) {
      expect(reviewChoices(g, d5, v ? [v[0], v[1]] : v)).toBeNull()
    }
    expect(reviewChoices(g, e6, d5)).toBeNull()
    g.goTo(7)
    expect(reviewChoices(g, d5, e6)).toBeNull()
  })
  it('never fabricates a comparison for a pass, setup or wrong player', () => {
    for (const node of ['B[]', 'AB[de]', 'W[de]']) {
      const g = loadSgf(`(;SZ[9]PL[B];${node})`)
      g.goTo(0)
      expect(reviewChoices(g, ...moves)).toBeNull()
    }
  })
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
  it('distinguishes low visits from a narrow gap or an unstable score without relaxing the thresholds', async () => {
    const why = async (scores: number[], counts: number[]) => {
      const result = await compare(prepareComparison(source(), moves), () => read([scores.shift()!], counts.shift()!)(), () => true)
      expect(result.stable).toBe(result.caution === null)
      return result.caution
    }
    expect(await why([4.63, -4.78, 4.77, -4.72], [17, 19, 79, 82])).toBe('deep')
    expect(await why([0, 4, 0, 4], [100, 99, 400, 401])).toBe('probe')
    expect(await why([0, 4, 0, 4], [100, 100, 400, 0])).toBe('missing')
    expect(await why([0, 4, 0, .96], [100, 100, 400, 400])).toBe('close')
    expect(await why([0, -4, 0, 4], [100, 100, 400, 400])).toBe('unstable')
    expect(await why([0, 4, 0, 4], [100, 100, 400, 400])).toBeNull()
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

describe('reading an example on the actual lesson board', () => {
  it('numbers real liberties, distinguishes diagonals and keeps a found point stable when toggling help', () => {
    const first = new FirstSteps(0)
    first.try([3, 5])
    expect(first.marks.map(m => m.v)).toEqual([[3, 4], [2, 5], [4, 5], [3, 6]])
    const g = new FirstSteps(1)
    expect(g.marks).toEqual([])
    expect(retryHint(true, g, [2, 4])).toContain('diagonale')
    expect(retryHint(false, g, [2, 5])).toContain('occupied')
    expect(g.try([3, 6])).toBe(true)
    expect(g.try([3, 6])).toBe(false)
    expect(retryHint(false, g, [3, 6])).toContain('already found')
    expect(g.marks).toEqual([{ v: [3, 6], label: '2', tone: 'best' }])
    g.assisted = true
    expect(g.marks.map(m => m.label)).toEqual(['1', '2'])
    expect(g.done).toBe(false)
    expect(g.found).toHaveLength(1)
    expect(g.game.cursor).toBe(0)
  })

  it('reviews the previous position without writing to the example, even for the ko refusal', () => {
    for (const i of [2, 3, 4, STEPS]) {
      const g = new FirstSteps(i)
      g.compareBefore(true)
      expect(g.before).toBeNull()
      if (i === 2 || i === 3) {
        expect(g.marks).toHaveLength(0)
        g.assisted = true
        expect(g.marks.map(m => m.v)).toEqual([[3, 4]])
      }
      if (i === STEPS) for (const n of [3, 2, 1]) {
        expect(g.try(g.hints[0])).toBe(true)
        expect(g.group?.liberties).toHaveLength(n)
      }
      g.try(g.hints[0])
      expect(g.canCompare).toBe(true)
      const sgf = saveSgf(g.game), at = g.game.cursor
      expect(g.marks).toHaveLength(i === 3 ? 3 : i === 4 ? 1 : 0)
      for (let k = 0; k < 2; ++k) {
        g.compareBefore(true)
        expect(g.displayed.cursor).toBe(at - 1)
        expect(g.marks.map(m => m.v)).toEqual([i === 4 ? [2, 1] : [3, 4]])
        expect(g.group?.sign).toBe(i === 3 ? 1 : -1)
        expect(instructions(true, g).text).toContain(i === 4 ? 'C8' : 'D5')
        expect(g.try([0, 0])).toBe(false)
        if (i === 4) expect(g.displayed.board.signMap[1].slice(1, 3)).toEqual([-1, 0])
        g.compareBefore(false)
        expect(g.displayed).toBe(g.game)
        if (i === 4) expect(g.displayed.board.signMap[1].slice(1, 3)).toEqual([0, 1])
        expect(g.game.cursor).toBe(at)
        expect(saveSgf(g.game)).toBe(sgf)
      }
    }
  })
})
