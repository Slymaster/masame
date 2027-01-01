import { describe, expect, it } from 'vitest'
import { Game } from '../game'
import { loadSgf } from '../sgf'
import { markedAt } from '../workspace/markup'
import { boardMoveNumbers, boardMoveNumbersWithNotes, nextMoveNumberMode } from './moveNumbers'

describe('boardMoveNumbers', () => {
  it('cycles modes off -> last10 -> all -> off', () => {
    expect(nextMoveNumberMode('off')).toBe('last10')
    expect(nextMoveNumberMode('last10')).toBe('all')
    expect(nextMoveNumberMode('all')).toBe('off')
  })

  it('returns empty for off or cursor 0', () => {
    const g = new Game({ size: 9 })
    g.play([2, 2])
    expect(boardMoveNumbers(g, g.board, g.cursor, 'off')).toEqual([])
    expect(boardMoveNumbers(g, g.boards[0], 0, 'all')).toEqual([])
    expect(boardMoveNumbers(g, g.boards[0], 0, 'last10')).toEqual([])
  })

  it('numbers moves and marks only the latest move with last: true', () => {
    const g = new Game({ size: 9 })
    const pts: [number, number][] = [[0, 0], [2, 0], [4, 0], [6, 0], [8, 0], [0, 2], [2, 2], [4, 2], [6, 2], [8, 2], [0, 4], [2, 4]]
    for (const p of pts) g.play(p)

    const all = boardMoveNumbers(g, g.board, g.cursor, 'all')
    expect(all).toHaveLength(12)
    expect(all.find(m => m.n === 1)).toEqual({ at: [0, 0], n: 1 })
    expect(all.find(m => m.n === 12)).toEqual({ at: [2, 4], n: 12, last: true })
    expect(all.filter(m => m.last)).toHaveLength(1)

    const last10 = boardMoveNumbers(g, g.board, g.cursor, 'last10')
    expect(last10.map(m => m.n).sort((a, b) => a - b)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    expect(last10.find(m => m.n === 12)?.last).toBe(true)
  })

  it('clears a captured number when an imported node combines placement with a move', () => {
    // positionAfter accepts such SGFs and applies AB before B on the same node.
    const g = loadSgf('(;SZ[9];B[aa];W[ba];B[ee];W[ab];AB[aa]B[ff])')
    expect(g.board.get([0, 0])).toBe(1)
    const { marks, notes } = boardMoveNumbersWithNotes(g, g.board, g.cursor, 'all')
    expect(marks.map(m => m.n)).toEqual([2, 3, 4, 5])
    expect(marks.at(-1)).toEqual({ at: [5, 5], n: 5, last: true })
    expect(notes).toEqual([])
  })

  it('skips setup nodes and counts passes without drawing them', () => {
    const g = new Game({ size: 9 })
    g.play([2, 2]) // move 1
    // Insert a setup node manually (matches SGF comment/setup node shape)
    const cur = g.nodes[g.cursor]
    const setupNode = { data: {}, children: [], move: { sign: -1 as const, vertex: null, setup: true as const }, board: g.board }
    cur.children.push(setupNode)
    g.nodes.push(setupNode)
    g.moves.push(setupNode.move)
    g.boards.push(g.board)
    g.cursor++
    g.play(null) // move 2 (pass)
    g.play([3, 3]) // move 3

    const nums = boardMoveNumbers(g, g.board, g.cursor, 'all')
    expect(nums).toEqual([
      { at: [2, 2], n: 1 },
      { at: [3, 3], n: 3, last: true },
    ])
  })

  it('omits captured stones and keeps the latest move number on replayed intersections', () => {
    const g = new Game({ size: 9 })
    // Capture Black stone at [0, 0]: W plays [1, 0] and [0, 1]
    g.play([0, 0]) // 1 B
    g.play([1, 0]) // 2 W
    g.play([5, 5]) // 3 B
    g.play([0, 1]) // 4 W captures B at [0, 0]
    g.play([6, 6]) // 5 B
    const beforeReplay = boardMoveNumbers(g, g.board, g.cursor, 'all')
    expect(beforeReplay.find(m => m.at[0] === 0 && m.at[1] === 0)).toBeUndefined()

    // White plays into [0, 0] (move 6 W), overwriting the old Black move 1
    g.play([0, 0]) // 6 W
    const afterReplay = boardMoveNumbersWithNotes(g, g.board, g.cursor, 'all')
    expect(afterReplay.marks.filter(m => m.at[0] === 0 && m.at[1] === 0)).toEqual([
      { at: [0, 0], n: 6, last: true },
    ])
    expect(afterReplay.notes).toEqual([
      { kind: 'same', move: 6, moveSign: -1, target: 1, targetSign: 1 },
    ])
  })

  it('scopes ko/recapture notes to the active window (#10 omits ancient replays, #All includes them)', () => {
    const g = new Game({ size: 9 })
    g.play([0, 0]) // 1 B
    g.play([1, 0]) // 2 W
    g.play([5, 5]) // 3 B
    g.play([0, 1]) // 4 W captures B at [0, 0]
    // Play 11 unrelated moves so move 1 falls outside last10 window and it is White's turn
    const fillers: [number, number][] = [
      [4, 4], [4, 5], [5, 4], [6, 4], [6, 5],
      [7, 4], [7, 5], [8, 4], [8, 5], [3, 4], [3, 5],
    ]
    for (const p of fillers) g.play(p) // moves 5..15
    g.play([0, 0]) // 16 W legally replays move 1 at [0, 0]

    const last10 = boardMoveNumbersWithNotes(g, g.board, g.cursor, 'last10')
    expect(last10.notes).toEqual([])

    const all = boardMoveNumbersWithNotes(g, g.board, g.cursor, 'all')
    expect(all.notes).toEqual([
      { kind: 'same', move: 16, moveSign: -1, target: 1, targetSign: 1 },
    ])
  })

  it('clears stale move numbers when a setup stone overwrites a captured intersection', () => {
    const g = new Game({ size: 9 })
    g.play([0, 0]) // 1 B
    g.play([1, 0]) // 2 W
    g.play([5, 5]) // 3 B
    g.play([0, 1]) // 4 W captures B at [0, 0]
    // Node 5 is a setup node placing a Black stone back on [0, 0]
    const cur = g.nodes[g.cursor]
    const setupBoard = g.board.set([0, 0], 1)
    const setupNode = {
      data: { AB: ['aa'] },
      children: [],
      move: { sign: -1 as const, vertex: null, setup: true as const },
      stones: [[[0, 0] as [number, number], 1 as const]] as [[number, number], 1 | -1][],
      board: setupBoard,
    }
    cur.children.push(setupNode)
    g.nodes.push(setupNode)
    g.moves.push(setupNode.move)
    g.boards.push(setupBoard)
    g.cursor++

    const nums = boardMoveNumbers(g, g.board, g.cursor, 'all')
    expect(nums.find(m => m.at[0] === 0 && m.at[1] === 0)).toBeUndefined()
  })

  it('markedAt checks point marks only so lastCat badge stays visible on numbered last move', () => {
    const d = { points: [], links: [], numbers: [{ at: [3, 3] as [number, number], n: 5, last: true }] }
    expect(markedAt(d, [3, 3])).toBe(false)
    const withPoint = { points: [{ at: [3, 3] as [number, number], shape: 'TR' as const }], links: [] }
    expect(markedAt(withPoint, [3, 3])).toBe(true)
  })
})
