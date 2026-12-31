import { describe, expect, it } from 'vitest'
import ear from '../../public/assets/classics/ear-reddening-1846.sgf?raw'
import { Game, type Vertex } from '../game'
import { protectGame } from '../ogsSafety'
import { loadSgf, saveSgf } from '../sgf'
import { adjacent, changes, detour, finished, localChanges, pin, readFinished, square } from './logic'
import { cornerFrame, corners, findShapes, nearest, pattern } from './shapes'
import { compareVoices } from './voices'

const record = (body: string) => loadSgf('(;GM[1]SZ[9]RE[B+R]' + body + ')')

describe('local reading and overlay', () => {
  it('finds the return to the Shūsaku fight after eight moves elsewhere', () => {
    const g = loadSgf(ear)
    g.goTo(g.positionOfMove(127))
    const indices = localChanges(g, square(19, 5, g.lastMove!.vertex!))
    const target = adjacent(indices, g.cursor, 1)!
    expect(g.moveNumber(target)).toBe(136)
    expect(adjacent(indices, target, -1)).toBe(g.cursor)
    expect(detour(g, target).map(i => g.moveNumber(i))).toEqual([128, 129, 130, 131, 132, 133, 134, 135, 136])
    expect(g.moveNumber()).toBe(127)
  })
  it('keeps the square on the grid, including a tiny board', () => {
    expect(square(9, 5, [0, 8])).toEqual([0, 4, 4, 8])
    expect(square(3, 7, [2, 2])).toEqual([0, 0, 2, 2])
    expect(square(19, 5, [10, 10])).toEqual([8, 8, 12, 12])
  })
  it('sees the capture of a chain even when the stone lands outside the square', () => {
    const g = record('AW[aa][ba][ca]AB[ab][bb][cb];B[da];W[];C[note];B[hh]')
    expect(localChanges(g, [0, 0, 2, 2])).toEqual([1])
    expect(adjacent([1], 1, 1)).toBeUndefined()
    expect(adjacent([1], 1, -1)).toBeUndefined()
    g.goTo(0)
    const ref = pin(g)
    g.goTo(4)
    expect(changes(ref.map, g.board.signMap)).toEqual({
      empty: [[0, 0], [1, 0], [2, 0]], occupied: [[3, 0], [7, 7]],
      differences: [[3, 0], [7, 7], [0, 0], [1, 0], [2, 0]],
    })
  })
  it('ignores annotation nodes for detours but counts a pass as a real move', () => {
    const g = record(';B[aa];C[comment];W[];B[bb]')
    g.goTo(1)
    expect(detour(g, 4)).toEqual([3, 4])
    expect(detour(g, undefined)).toEqual([])
    expect(localChanges(g, [0, 0, 2, 2])).toEqual([1, 4])
  })
  it('shows only endpoint differences and includes a change of colour', () => {
    const g = record('AB[aa];AW[aa][bb];AE[bb]')
    const ref = g.boards[0].signMap
    expect(changes(ref, g.board.signMap)).toEqual({ empty: [], occupied: [[0, 0]], differences: [[0, 0]] })
  })
})

describe('shape search', () => {
  const original = record(';B[ba];W[cc]')
  const query = pattern(original.board.signMap, 3, 0)!
  it('finds all eight orientations of an asymmetric shape in all four corners, even across board sizes', () => {
    for (const k of corners) for (const reflect of [false, true]) {
      const orient = ([x, y]: Vertex): Vertex => {
        const a = reflect ? y : x, b = reflect ? x : y
        return [k & 1 ? 12 - a : a, k & 2 ? 12 - b : b]
      }
      const other = Game.fromRecord({ size: 13, result: 'W+5.5' }, [
        { sign: 1, vertex: orient([1, 0]) }, { sign: -1, vertex: orient([2, 2]) },
      ])
      expect(nearest(13, orient([1, 0]))).toBe(k)
      expect(findShapes(other, query).map(h => [h.ply, h.corner])).toEqual([[2, k]])
    }
    expect(cornerFrame(13, 3, 1)).toEqual([10, 0, 12, 2])
  })
  it('requires exact empty points and colours, and refuses an empty query', () => {
    expect(findShapes(record(';B[bb];W[cc];B[ba]'), query)).toHaveLength(0)
    expect(findShapes(record(';W[ba];B[cc]'), query)).toHaveLength(0)
    expect(pattern(original.boards[0].signMap, 3, 0)).toBeUndefined()
  })
  it('only counts a lasting pattern once, skips notes, returns up to three moves and detects a recurrence', () => {
    const g = record(';B[ba];W[cc];C[here];B[ii];W[];B[hi];W[ig];B[bb];AE[bb]')
    const hits = findShapes(g, query)
    expect(hits.map(h => h.ply)).toEqual([2, 7])
    expect(hits[0].next.map(m => m.vertex)).toEqual([[8, 8], null, [7, 8]])
    expect(hits[1].next).toEqual([])
  })
  it('deduplicates symmetric full-board patterns', () => {
    const g = record(';B[ee];W[];B[]')
    expect(findShapes(g, pattern(g.board.signMap, 9, 0)!)).toHaveLength(1)
  })
})

describe('two voices', () => {
  it('aligns by play and includes comments, markup and assessments, without editing either file', () => {
    const a = record('C[first];B[aa]C[Same]TR[cc][dd];W[bb]BM[1];B[ff]C[attack]')
    const b = record('C[second];B[aa]TR[dd][cc];C[ Same ];W[bb]TE[1];B[ff]C[defend]SQ[bb]')
    const before = [saveSgf(a), saveSgf(b)]
    const rows = compareVoices(a, b).rows!
    expect(rows.map(r => r.at)).toEqual([0, 2, 3])
    expect(rows[1].a.symbols).toEqual(['?'])
    expect(rows[1].b.symbols).toEqual(['!'])
    expect(rows[2].b).toEqual({ text: ['defend'], symbols: ['□ B8'] })
    expect([saveSgf(a), saveSgf(b)]).toEqual(before)
  })
  it('refuses different moves, colours, passes, setup stones or sizes', () => {
    const g = record(';B[aa];W[bb]')
    for (const body of [';B[aa];W[bc]', ';B[aa];B[bb]', ';B[aa];W[]', 'AB[cc];B[aa];W[bb]', ';B[aa]']) {
      expect(compareVoices(g, record(body)).error).toBe('line')
    }
    expect(compareVoices(g, loadSgf('(;SZ[13]RE[B+R];B[aa];W[bb])')).error).toBe('line')
  })
  it('accepts an equivalent explicit player on a handicap position, but not a different turn', () => {
    const a = record('AB[cc][gg];W[aa]')
    expect(compareVoices(a, record('AB[gg][cc]PL[W];W[aa]')).rows).toEqual([])
    expect(compareVoices(a, record('AB[gg][cc]PL[B];W[aa]')).error).toBe('line')
  })
  it('treats a note after the move as the same annotation and distinguishes absence', () => {
    expect(compareVoices(record(';B[aa]C[help]'), record(';B[aa];C[help]')).rows).toHaveLength(0)
    expect(compareVoices(record(';B[aa]C[help]'), record(';B[aa]')).rows?.[0].b.text).toEqual([])
  })
})

describe('offline provenance', () => {
  it('rejects live copies even with a typed result and rejects unfinished, void or multi-game files', () => {
    const g = record(';B[aa]'), allowed = record(';B[aa]')
    protectGame(g, 42)
    expect(finished(g)).toBe(false)
    expect(compareVoices(allowed, g).error).toBe('unfinished')
    expect(findShapes(g, pattern(allowed.board.signMap, 3, 0)!)).toHaveLength(0)
    for (const input of [saveSgf(g), '(;SZ[9];B[aa])', '(;RE[Void];B[aa])', '(;RE[?];B[aa])', '(;RE[0])', 'broken', saveSgf(allowed).repeat(2)]) {
      expect(readFinished(input)).toBeUndefined()
    }
    expect(readFinished(saveSgf(allowed))?.info.result).toBe('B+R')
  })
})
