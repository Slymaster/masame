import type { Move } from '../game'
import { phaseOf } from '../review'

export interface PhaseStop { phase: 0 | 1 | 2; at: number; move: number }

/** Use the first actual move in each phase. An SGF annotation advances the
 * timeline by one node but doesn't change the move number or start a phase. */
export function phaseStops(moves: Move[], size: number): PhaseStop[] {
  const starts: PhaseStop[] = []
  let move = 0
  for (const [i, m] of moves.entries()) {
    if (m.setup) continue
    const phase = phaseOf(++move, size)
    if (starts.at(-1)?.phase !== phase) starts.push({ phase, at: i + 1, move })
    if (phase === 2) break
  }
  return starts
}
