import { describe, expect, it } from 'vitest'
import { findTables, lastStone, validSnapshot, type Table, type Snapshot } from './guest'

function blank(n = 9): Snapshot {
  return { rows: Array.from({ length: n }, () => Array.from({ length: n }, () => 0 as const)) }
}

describe('Pandanet public observation', () => {
  it('accepts complete supported sizes only', () => {
    for (const n of [9, 13, 19]) expect(validSnapshot(blank(n), n)).toBe(true)
    expect(validSnapshot(blank(17), 17)).toBe(false)
    expect(validSnapshot(blank(9), 19)).toBe(false)
    const bad = blank()
    bad.rows[0].pop()
    expect(validSnapshot(bad, 9)).toBe(false)
    expect(validSnapshot({ rows: Array(9).fill(Array(9).fill(2)) }, 9)).toBe(false)
  })
  it('marks only a single clear addition, including a capture', () => {
    const before = blank(), after = blank()
    before.rows[4][2] = -1
    before.rows[4][3] = -1
    after.rows[4][4] = 1
    expect(lastStone(before, after)).toEqual([4, 4])
    expect(lastStone(null, after)).toBeNull()
    expect(lastStone(after, after)).toBeNull()
    after.rows[6][3] = -1
    expect(lastStone(before, after)).toBeNull()
  })
  it('filters table numbers and either rank without retaining player names', () => {
    const tables: Table[] = [
      { id: 123, whiteRank: '1k', blackRank: '2k', size: 19, moves: 24 },
      { id: 134, whiteRank: '1d', blackRank: '', size: 9, moves: 85 },
    ]
    expect(findTables(tables, '1')).toEqual(tables)
    expect(findTables(tables, ' 2K ')).toEqual([tables[0]])
    expect(findTables(tables, '1d')).toEqual([tables[1]])
    expect(findTables(tables, 'x')).toEqual([])
  })
})
