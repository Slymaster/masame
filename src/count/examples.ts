// Original settled diagrams. Each colour has one connected group with two separate eyes.
// Only the teaching choices are authored. The same scorer as in a real game supplies the answer.
import GoBoard, { type Sign, type SignMap, type Vertex } from '@sabaki/go-board'
import { noDead, score } from '../scoring'

const diagrams = [
  {
    rows: ['...X.O...', '...X.O...', '...X.O...', '...X.O...', 'XXXX.OOOO', '...X.O...', '...X.O...', '...X.O...', '...X.O...'],
    captures: { black: 0, white: 0 }, komi: 0, choices: [9, 0, -9],
  },
  {
    rows: ['...X.....', '...X.....', '...X.....', 'XXXXXXXXX', 'OOOOXXXXX', '...OOOOOO', '...O.....', '...O.....', '...O.....'],
    captures: { black: 5, white: 1 }, komi: 0, choices: [1, -3, 2],
  },
  {
    rows: ['....XO...', '....XO...', '....XO...', '....XO...', 'XXXXXOOOO', '...XXO...', '...XOO...', '...XOO...', '...XOO...'],
    captures: { black: 0, white: 1 }, komi: 6.5, choices: [3, -2.5, -3.5],
  },
]

export const EXAMPLES = diagrams.length
export function exampleAt(index: number) {
  const { rows, captures, komi, choices } = diagrams[index]
  const signMap: SignMap = rows.map(line => Array.from(line, c => c === 'X' ? 1 : c === 'O' ? -1 : 0))
  const board = new GoBoard(signMap)
  const dead = noDead(signMap)
  const result = score(signMap, dead, captures, komi)
  const areas: { owner: Sign; points: Vertex[] }[] = []
  const areaAt = signMap.map(row => row.map(() => -1))
  signMap.forEach((row, y) => row.forEach((stone, x) => {
    if (stone || areaAt[y][x] >= 0) return
    const points = board.getChain([x, y])
    for (const [a, b] of points) areaAt[b][a] = areas.length
    areas.push({ owner: result.territory[y][x], points })
  }))
  return { index, signMap, captures, komi, choices, dead, result, areas, areaAt }
}

export type Example = ReturnType<typeof exampleAt>
export type Attempt = { lesson: Example; seen: number[]; picked: number | null; hint: number | 'stone' | null }
export const startExample = (index = 0): Attempt => ({ lesson: exampleAt(index), seen: [], picked: null, hint: null })

/** A counted region is never added twice. The button walks the same regions without pointer input. */
export function reveal(a: Attempt, v?: Vertex): Attempt {
  if (a.picked !== null) return a
  const i = v ? a.lesson.areaAt[v[1]]?.[v[0]] : a.lesson.areas.findIndex((_, k) => !a.seen.includes(k))
  if (i == null || i < 0) return v ? { ...a, hint: 'stone' } : a
  return { ...a, seen: a.seen.includes(i) ? a.seen : [...a.seen, i], hint: i }
}

export function tally({ lesson, seen, picked }: Attempt) {
  const { areas, result, areaAt } = lesson
  const visible = (i: number) => picked !== null || seen.includes(i)
  const territory = result.territory.map((row, y) => row.map((s, x) => visible(areaAt[y][x]) ? s : 0))
  const side = (owner: Sign) => {
    const n = areas.reduce((sum, a, i) => sum + (visible(i) && a.owner === owner ? a.points.length : 0), 0)
    return { n, complete: n === (owner === 1 ? result.black : result.white).territory }
  }
  return { territory, black: side(1), white: side(-1), complete: picked !== null || seen.length === areas.length }
}
