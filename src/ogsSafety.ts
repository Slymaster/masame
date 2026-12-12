// Private FF[4] root property. Game.branch shares the root properties and saveSgf/loadSgf
// round-trip unknown properties. A result typed into a copy is never proof that play ended.
import type { Game } from './game'
import { LocalizedError } from './i18n'

const LIVE = 'XMOGSLIVE'
const gameId = (id: number) => Number.isSafeInteger(id) && id > 0

// Legacy OGS exports have no private marker. A missing or ambiguous result is
// insufficient to treat their position as available for analysis.
export const settledResult = (result?: string) =>
  /^(?:[BW]\+(?:\d+(?:\.\d+)?|R(?:esign(?:ation)?)?|T(?:ime)?|F(?:orfeit)?)|0|draw|jigo|void)$/i.test(result?.trim() ?? '')

/** 0 means protected but the source is unknown. Invalid markers fail closed, even offline. */
export function protectedSource(game: Game): number | null {
  const marker = game.root.data[LIVE]
  if (marker === undefined) return null
  const value = marker.length === 1 ? marker[0] : ''
  return /^[1-9]\d*$/.test(value) && gameId(+value) ? +value : 0
}

export function protectGame(game: Game, id?: number) {
  game.root.data[LIVE] = [id && gameId(id) ? String(id) : '?']
}

/** Only a terminal server snapshot of this precise game can release its managed copies. */
export function confirmFinished(game: Game, id: number) {
  if (!gameId(id) || protectedSource(game) !== id) return false
  delete game.root.data[LIVE]
  return true
}

// The displayed document gates all engine work, including already queued background jobs.
// A second gate on each query's own provenance survives a switch to a different board.
let blocked = false, revision = 0
export function setAssistanceBlocked(value: boolean) {
  if (value === blocked) return false
  blocked = value
  revision++
  return true
}
/** Cached jobs must observe the same transition as live engine queries. */
export function assistanceGuard(game: Game) {
  const expected = revision
  return () => !blocked && expected === revision && protectedSource(game) === null
}
export function assistanceTicket(game: Game, expected = revision) {
  if (blocked || expected !== revision || protectedSource(game) !== null) throw new LocalizedError(d => d.ogsUnavailable)
  return revision
}
