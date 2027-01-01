import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Game, type Move } from '../game'
import { loadSgf } from '../sgf'
import { reviewCourse } from '../workspace/reviewCourse'
import { ReviewOverview, TouchReplay } from '../workspace/ReviewOverview'
import { phaseStops } from './phases'

const moves = (n: number): Move[] => Array.from({ length: n }, (_, i) =>
  ({ sign: i % 2 === 0 ? 1 : -1, vertex: [i % 9, Math.floor(i / 9)] }))

const emptyCounts = () => ({ brilliant: 0, great: 0, best: 0, excellent: 0, good: 0, book: 0, inaccuracy: 0, mistake: 0, miss: 0, blunder: 0 })

describe('Replay shortcuts', () => {
  it('distinguishes the start of a phase from its largest estimated change', () => {
    const played = moves(40)
    const samples = Array.from({ length: 41 }, (_, i) => i < 20 ? 1 : -5)
    expect(phaseStops(played, 9)).toEqual([
      { phase: 0, at: 1, move: 1 }, { phase: 1, at: 12, move: 12 }, { phase: 2, at: 35, move: 35 },
    ])
    expect(reviewCourse(played, 9, samples).swings).toEqual([{ at: 20, move: 20, phase: 1, change: 6 }])
    expect(phaseStops(played, 19)).toHaveLength(1)
    expect(phaseStops(played.slice(0, 34), 9)).toHaveLength(2)
    expect(phaseStops(played.slice(0, 11), 9)).toHaveLength(1)
  })

  it('counts passes but skips notes and setup nodes on the selected line', () => {
    const g = loadSgf('(;SZ[9];AB[bb];C[start];B[aa];W[];C[note];B[ab];W[ba];B[ac];W[ca];B[ad];W[da];B[ae];W[ea];B[af];C[skip](;W[fa])(;W[ga]))')
    expect(phaseStops(g.moves, 9)).toEqual([{ phase: 0, at: 3, move: 1 }, { phase: 1, at: 16, move: 12 }])
    expect(phaseStops(g.moves.slice(0, 2), 9)).toEqual([])
  })

  it('only draws available data, including isolated samples, and never changes the game', () => {
    const g = new Game({ size: 9 })
    for (const m of moves(10)) g.play(m.vertex)
    const render = (samples?: (number | undefined)[]) => renderToStaticMarkup(
      <TouchReplay g={g} samples={samples} go={() => { throw new Error('unexpected navigation') }} />)
    const before = render()
    expect(before).toContain('phase-nav')
    expect(before).not.toContain('lead-graph')
    expect(before).not.toContain('(Home)')
    expect(before).not.toContain('(End)')
    expect(render([NaN, Infinity, undefined])).toBe(before)
    const partial = render([1, 0, undefined, 2, undefined, 3, 4])
    expect(partial).toContain('lead-graph')
    expect(partial).toContain('(Home)')
    expect(partial).toContain('(End)')
    expect(partial).toContain('lead-sample')
    expect(partial).not.toContain('lead-dot')
    expect(partial).not.toContain('NaN')
    expect(g.cursor).toBe(10)
    expect(g.moves).toHaveLength(10)
  })

  it('renders move-number toggle and recapture legend only when enabled', () => {
    const g = new Game({ size: 9 })
    for (const m of moves(10)) g.play(m.vertex)
    const scores = [{ acc: 85, n: emptyCounts() }, { acc: 82, n: emptyCounts() }]
    const samples = Array.from({ length: 11 }, (_, i) => i * 0.5)
    const history = { g, floor: 0, go: () => {}, auto: false, toggleAuto: () => {}, live: false, relocate: () => {} }
    const withoutToggle = renderToStaticMarkup(
      <ReviewOverview history={history} samples={samples} moments={[]} scores={scores} next={() => {}} study={() => {}} />)
    expect(withoutToggle).not.toContain('mv-num-toggle')
    expect(withoutToggle).not.toContain('mv-num-legend')
    const withToggle = renderToStaticMarkup(
      <ReviewOverview history={history} samples={samples} moments={[]} scores={scores} next={() => {}} study={() => {}}
        moveNumberMode="all" moveNumberNotes={[{ kind: 'same', move: 15, moveSign: 1, target: 9, targetSign: -1 }]} onCycleMoveNumbers={() => {}} />)
    expect(withToggle).toContain('mv-num-toggle on')
    expect(withToggle).toContain('mv-num-legend')
    expect(withToggle).toContain('>15<')
    expect(withToggle).toContain('>9<')
  })
})
