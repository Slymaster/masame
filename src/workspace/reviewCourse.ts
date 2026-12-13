import { judgeable } from '../classify'
import type { Move } from '../game'
import { phaseOf } from '../review'

export type Lead = number | undefined
export type Swing = { at: number; move: number; phase: 0 | 1 | 2; change: number }
export interface Course {
  leads: Lead[]
  numbers: number[]
  scale: number
  line: string
  area: string
  swings: Swing[]
}

// The range in Timeline uses raw SGF node indices. Its labels and the three
// phase boundaries use played moves (passes included), never annotations.
export function reviewCourse(moves: Move[], size: number, samples: Lead[]): Course {
  const total = moves.length, eligible = judgeable(moves)
  const leads: Lead[] = [], numbers: number[] = [], peaks: (Swing | undefined)[] = []
  let count = 0, max = 0
  for (let at = 0; at <= total; at++) {
    const move = moves[at - 1]
    if (move && !move.setup) count++
    numbers.push(count)
    const lead = samples[at]
    if (lead === undefined || !Number.isFinite(lead)) { leads.push(undefined); continue }
    leads.push(lead)
    max = Math.max(max, Math.abs(lead))
    const prev = leads[at - 1]
    if (prev === undefined || !eligible[at - 1]) continue
    const change = Math.abs(lead - prev)
    const phase = phaseOf(count, size)
    // No winner or blame inferred. Even a good move can shift an estimate.
    if (Number.isFinite(change) && change >= .05 && change > (peaks[phase]?.change ?? 0)) {
      peaks[phase] = { phase, move: count, at, change }
    }
  }
  const scale = Math.max(5, Math.ceil(max / 5) * 5)
  let line = '', area = '', path = '', start = 0, end = 0
  const finish = () => {
    if (!path) return
    line += path
    area += path + `L${end} 50H${start}Z`
    path = ''
  }
  for (let i = 0; i < leads.length; i++) {
    const lead = leads[i]
    if (lead === undefined) { finish(); continue } // no invented continuation, even in a partial review
    end = Math.round(i * 100000 / Math.max(1, total)) / 100
    if (!path) start = end
    path += (path ? 'L' : 'M') + end + ' ' + Math.round(height(lead, scale) * 100) / 100
  }
  finish()
  return { leads, numbers, scale, line, area, swings: peaks.filter((s): s is Swing => !!s) }
}

export function height(lead: number, scale: number) {
  return 50 - lead / scale * 44
}
