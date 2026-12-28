import type { Game, Sign, Vertex } from '../game'
import { reviewKey } from '../exercises/deck'
import type { ReviewSidecar } from '../library'
import { protectedSource } from '../ogsSafety'
import { reviewEnd } from '../review'
import { analysisRules } from '../rules'

export interface Recorded {
  leads: (number | undefined)[]
  lines: { at: number; better: (Vertex | null)[]; loss: number }[]
  partial: boolean
}

/** Keyless archives can only describe a verified main line with the historical Japanese default.
 * Keep gaps visible. Older archives did not say which side supplied their lesson choices. */
export function recorded(game: Game, side: Sign | 0, raw: ReviewSidecar | null, original = false): Recorded | undefined {
  if (!raw || protectedSource(game) !== null || !Array.isArray(raw.leads)) return
  const legacy = raw.key === undefined && raw.v === undefined
  if (legacy ? !original || analysisRules(game.info.rules) !== 'japanese' : raw.key !== reviewKey(game)) return
  const limit = reviewEnd(game), n = game.info.size
  const leads = Array.from({ length: game.moves.length + 1 }, (_, i) => i <= limit && Number.isFinite(raw.leads[i]) ? raw.leads[i]! : undefined)
  const lines: Recorded['lines'] = []
  if (!legacy && Array.isArray(raw.moments)) for (const m of raw.moments.slice(0, 20)) {
    if (!m || !Number.isInteger(m.at) || m.at < 0 || m.at >= limit || game.moves[m.at].setup ||
      m.sign !== game.moves[m.at].sign || (side && side !== m.sign) || (raw.side && raw.side !== m.sign) ||
      !Number.isFinite(m.loss) || !Array.isArray(m.better) || !m.better.length) continue
    const line = game.branch(m.at)
    for (const v of m.better.slice(0, 20)) {
      if (v !== null && (!Array.isArray(v) || v.length !== 2 || v.some(x => !Number.isInteger(x) || x < 0 || x >= n))) break
      if (line.play(v) !== 'ok') break
    }
    if (line.cursor > m.at) lines.push({ at: m.at, better: m.better.slice(0, line.cursor - m.at), loss: m.loss })
  }
  return { leads, lines, partial: legacy || leads.some(v => v === undefined) }
}
