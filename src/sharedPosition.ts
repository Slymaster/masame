import type { SignMap } from '@sabaki/go-board'
import { Game, type Sign, type Vertex } from './game'
import { protectedSource } from './ogsSafety'
import { preset } from './rules'
import { saveSgf } from './sgf'

/** The position and the full SGF need not come from the same game. Unknown
 *  origins can be photographed but must not produce an unmarked game record. */
export interface SharedPosition {
  stones: SignMap
  turn: Sign
  komi: number
  rules?: string
  origin: Game | 'example' | null
  blocked: boolean
}

export function canSavePosition({ stones, turn, komi, origin, blocked }: SharedPosition) {
  return !blocked && !!origin && (origin === 'example' || protectedSource(origin) === null)
    && (turn === 1 || turn === -1) && Number.isFinite(komi)
    && stones.length >= 2 && stones.length <= 25 && stones.every(row => row.length === stones.length)
    && stones.some(row => row.some(Boolean))
}

/** Build a single setup node from an allowlist, never by trimming a player's SGF.
 *  In particular RU is free text. Only a known rules identifier is safe to retain. */
export function positionSgf(position: SharedPosition): string | null {
  if (!canSavePosition(position)) return null
  const { stones, komi, rules, turn } = position
  const black: Vertex[] = [], white: Vertex[] = []
  stones.forEach((row, y) => row.forEach((s, x) => {
    if (s) (s === 1 ? black : white).push([x, y])
  }))
  return saveSgf(new Game({ size: stones.length, firstSign: turn, setup: { black, white }, komi, rules: preset(rules) }))
}
