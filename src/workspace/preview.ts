import type { Game, Move } from '../game'
import type { Entry } from '../library'
import { settledResult } from '../ogsSafety'

/** A slider step per real move. Passes count. Keep any following setup edits or notes with their position. */
export function previewStops(game: Game) {
  const stops: { cursor: number; move: Move | null }[] = [{ cursor: 0, move: null }]
  game.moves.forEach((move, i) => {
    if (move.setup) stops[stops.length - 1].cursor = i + 1
    else stops.push({ cursor: i + 1, move })
  })
  return stops
}

export function canPreview(e: Entry, active: readonly { id: number }[] | null) {
  if (e.source !== 'ogs' && e.ogsId === undefined) return true
  return settledResult(e.result) && !active?.some(g => g.id === e.ogsId)
}

/** A playing clock and the side to play belong to a resumable game, never to a timeline. */
export const canOpenAt = (e: Entry) => !e.resume && (e.source === 'file' || e.source === 'position' || settledResult(e.result))
