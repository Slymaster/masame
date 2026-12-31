import type { Sign, Vertex } from '../game'

export interface Table {
  id: number
  blackRank: string
  whiteRank: string
  moves: number
  size: 9 | 13 | 19
}
export type Snapshot = { rows: (Sign | 0)[][] }

export function validSnapshot(frame: Snapshot, size: number) {
  return [9, 13, 19].includes(size) && frame?.rows?.length === size &&
    frame.rows.every(row => row.length === size && row.every(c => c === 1 || c === -1 || c === 0))
}

/** A single new stone can be marked even when other stones were captured.
 * A missed update or a pass must never produce a made-up last-move marker. */
export function lastStone(before: Snapshot | null, after: Snapshot): Vertex | null {
  if (!before || before.rows.length !== after.rows.length) return null
  let added: Vertex | null = null
  for (const [y, row] of after.rows.entries()) {
    for (const [x, stone] of row.entries()) {
      if (stone === 0 || before.rows[y][x] === stone) continue
      if (added || before.rows[y][x] !== 0) return null
      added = [x, y]
    }
  }
  return added
}

export const findTables = (tables: Table[], query: string) => {
  const q = query.trim().toLowerCase()
  if (!q) return tables
  return tables.filter(t => String(t.id).startsWith(q) || [t.blackRank, t.whiteRank].some(r => r.toLowerCase() === q))
}
