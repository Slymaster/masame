import type { Game, GameNode, Move } from '../game'
import type { SignMap } from '@sabaki/go-board'
import { gtp } from '../katago'
import { diagram } from '../workspace/markup'
import { finished } from './logic'

export interface Note {
  text: string[]
  symbols: string[]
}
interface Moment {
  at: number
  ply: number
  board: SignMap
  turn: number
  play?: Move
  note: Note
}
const judgments = { TE: '!', BM: '?', DO: '?!', IT: '!?', GB: '●+', GW: '○+', DM: '=', UC: '≈', HO: '☆' }
const glyphs = { TR: '△', SQ: '□', CR: '○', MA: '×', SL: '•' }

function annotate(note: Note, data: GameNode['data'], n: number) {
  for (const key of ['N', 'C']) for (const raw of data[key] ?? []) {
    const text = raw.normalize().replace(/\r\n?/g, '\n').trim()
    if (text) note.text.push(text)
  }
  for (const [key, label] of Object.entries(judgments)) {
    if (data[key]) note.symbols.push(data[key][0] === '2' ? label + label : label)
  }
  const { points, links } = diagram(data, n)
  for (const p of points) {
    const where = gtp(p.at, n)
    if (p.shape) note.symbols.push(glyphs[p.shape] + ' ' + where)
    if (p.label) note.symbols.push(where + ' «' + p.label.normalize() + '»')
  }
  for (const l of links) {
    const ends = [gtp(l.from, n), gtp(l.to, n)]
    if (l.kind === 'LN') ends.sort()
    note.symbols.push(ends.join(l.kind === 'LN' ? '–' : '→'))
  }
}

/** A comment-only node between plays must not offset every subsequent comparison.
 * A setup that changes the board, on the other hand, is a distinct position. */
function equalMap(a: SignMap, b: SignMap) {
  return a === b || a.every((row, y) => row.every((sign, x) => sign === b[y][x]))
}

function line(g: Game) {
  const moments: Moment[] = []
  let ply = 0
  for (const [at, node] of g.nodes.entries()) {
    const move = node.move
    const play = move && !move.setup ? move : undefined
    if (play) ply++
    const prev = moments[moments.length - 1]
    const board = g.boards[at].signMap, turn = move ? -move.sign : g.info.firstSign
    if (!prev || play || prev.turn !== turn || node.stones && !equalMap(prev.board, board)) {
      moments.push({ at, ply, board, turn, play, note: { text: [], symbols: [] } })
    }
    annotate(moments[moments.length - 1].note, node.data, g.info.size)
  }
  for (const m of moments) m.note.symbols.sort()
  return moments
}

function samePosition(a: Moment, b: Moment) {
  const p = a.play, q = b.play
  return a.turn === b.turn && p?.sign === q?.sign &&
    p?.vertex?.[0] === q?.vertex?.[0] && p?.vertex?.[1] === q?.vertex?.[1] && equalMap(a.board, b.board)
}

export interface Disagreement { at: number; ply: number; a: Note; b: Note }
export function compareVoices(a: Game, b: Game) {
  if (!finished(a) || !finished(b)) return { error: 'unfinished' } as const
  if (a.info.size !== b.info.size) return { error: 'line' } as const
  const left = line(a), right = line(b)
  if (left.length !== right.length) return { error: 'line' } as const
  const rows: Disagreement[] = []
  for (let i = 0; i < left.length; i++) {
    const x = left[i], y = right[i]
    if (!samePosition(x, y)) return { error: 'line' } as const
    if (JSON.stringify(x.note) !== JSON.stringify(y.note)) rows.push({ at: x.at, ply: x.ply, a: x.note, b: y.note })
  }
  return { rows } as const
}
