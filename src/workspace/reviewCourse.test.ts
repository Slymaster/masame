import { describe, expect, it } from 'vitest'
import type { Move } from '../game'
import { reviewEnd } from '../review'
import { loadSgf } from '../sgf'
import { height, reviewCourse } from './reviewCourse'

const series = (n: number): Move[] => Array.from({ length: n }, (_, i) => ({ sign: i % 2 === 0 ? 1 : -1, vertex: [i % 9, Math.floor(i / 9)] }))

describe('desktop review course', () => {
  it('aligns with raw SGF positions while labels and phases count only played moves', () => {
    const g = loadSgf('(;SZ[9];C[start];B[aa];C[still];W[];B[bb];W[cc])')
    const course = reviewCourse(g.moves, 9, [0, 0, -2, -2, 3, -8, 1])
    expect(course.numbers).toEqual([0, 0, 1, 1, 2, 3, 4])
    expect(course.swings).toEqual([{ at: 5, move: 3, phase: 0, change: 11 }])
    expect(course.scale).toBe(10)
    expect(height(0, 10)).toBe(50)
    expect(height(8, 10)).toBeLessThan(50)
    expect(height(-8, 10)).toBeGreaterThan(50)
  })
  it('selects the largest absolute change in each phase, using size-specific boundaries and the first tie', () => {
    const moves = series(40)
    const values = moves.map((_, i) => i < 11 ? 2 : i < 20 ? -1 : i < 35 ? 5 : -4)
    values.push(5)
    expect(reviewCourse(moves, 9, values).swings).toEqual([
      { at: 11, move: 11, phase: 0, change: 3 },
      { at: 20, move: 20, phase: 1, change: 6 },
      { at: 35, move: 35, phase: 2, change: 9 },
    ])
    expect(reviewCourse(moves, 19, values).swings).toEqual([{ at: 35, move: 35, phase: 0, change: 9 }])
  })
  it('does not bridge a missing sample, draw past the reviewed prefix or rate a setup node', () => {
    const g = loadSgf('(;SZ[9];B[aa];W[bb];B[cc];W[dd];AB[ee];B[ff])')
    const end = reviewEnd(g)
    expect(end).toBe(4)
    const course = reviewCourse(g.moves, 9, [1, .9, NaN, -10, -8])
    expect(course.leads).toEqual([1, .9, undefined, -10, -8, undefined, undefined])
    expect(course.line.split('M')).toHaveLength(3)
    expect(course.area.split('Z')).toHaveLength(3)
    expect(course.line).not.toMatch(/NaN|Infinity|1000 /)
    expect(course.swings[0]).toEqual({ at: 4, move: 4, phase: 0, change: 2 })
    expect(reviewCourse(g.moves, 9, [undefined, Infinity, -Infinity]).line).toBe('')
  })
  it('does not turn tiny noise, the closing pass or play after two passes into a turning point', () => {
    const g = loadSgf('(;SZ[9];B[aa];W[];C[pass];B[];W[bb])')
    expect(reviewCourse(g.moves, 9, [1, 1.01, 1, 1, -33, 100]).swings).toEqual([])
    const course = reviewCourse([], 19, [undefined])
    expect(course).toMatchObject({ area: '', line: '', swings: [], numbers: [0], scale: 5 })
  })
})
