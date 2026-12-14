import type { Game, Vertex } from '../game'
import type { Analysis } from '../katago'
import { assistanceTicket } from '../ogsSafety'

export type Pair<T> = [T, T]
type Reading = { lead: number; visits: number; reply: Vertex | null | undefined }
type Candidate = { game: Game; move: Vertex; captures: number; liberties: number }
export type Candidates = { source: Game; at: number; ticket: number; lines: Pair<Candidate> }
export const VISITS = { probe: 100, deep: 400 } as const
type Caution = 'missing' | keyof typeof VISITS | 'close' | 'unstable'
export type Comparison = { probe: Pair<Reading>; deep: Pair<Reading>; delta: number; stable: boolean; caution: Caution | null }
export type Ask = (g: Game, q: Record<string, unknown>) => Promise<Analysis>

/** Only offer the reviewed pair at its exact turn. A pass or another branch must not supply a substitute. */
export function reviewChoices(game: Game, played: Vertex | null | undefined, alternative: Vertex | null | undefined): Pair<Vertex> | null {
  const next = game.moves[game.cursor]
  if (!played || !alternative || !next?.vertex || next.setup || next.sign !== game.toPlay || game.ended || game.info.size > 19) return null
  if (!played.every((x, i) => x === next.vertex![i]) || played.every((x, i) => x === alternative[i])) return null
  if (![played, alternative].every(v => v.every(x => Number.isInteger(x) && x >= 0 && x < game.info.size) && game.isLegal(v))) return null
  return [played, alternative]
}

export function evidence(probe: Pair<Reading>, deep: Pair<Reading>): Comparison {
  const a = probe[1].lead - probe[0].lead, b = deep[1].lead - deep[0].lead
  // A time-limited phone may report a large gap with only a few visits. Name the
  // shortfall instead of suggesting the two moves are close or that either wins.
  const caution = [...probe, ...deep].some(r => !Number.isFinite(r.lead) || !Number.isSafeInteger(r.visits) || r.visits < 1) ? 'missing'
    : deep.some(r => r.visits < VISITS.deep) ? 'deep'
    : probe.some(r => r.visits < VISITS.probe) ? 'probe'
    : Math.abs(b) < 1 ? 'close'
    : a * b <= 0 || Math.abs(b) < 2 * Math.abs(b - a) ? 'unstable' : null
  return { probe, deep, stable: caution === null, caution, delta: b }
}

/** The board alone tells us captures and liberties. This part works without a model, or while a read is pending. */
export function prepareComparison(g: Game, choices: Pair<Vertex>): Candidates {
  const ticket = assistanceTicket(g)
  if (choices[0].every((x, i) => x === choices[1][i]) || g.ended || choices.some(v => !g.isLegal(v))) throw Error('Invalid comparison')
  const sign = g.toPlay, before = g.board.getCaptures(sign)
  const force = (move: Vertex): Candidate => {
    const game = g.branch(g.cursor, [move])
    return { game, move, captures: game.board.getCaptures(sign) - before, liberties: game.board.getLiberties(move).length }
  }
  return { ticket, source: g, at: g.cursor, lines: [force(choices[0]), force(choices[1])] }
}

/** Both moves are forced from one immutable prefix. Estimated leads use the original player's perspective. */
export async function compare({ source, at, lines, ticket }: Candidates, ask: Ask, alive: () => boolean): Promise<Comparison> {
  const sign = source.toPlay
  const check = () => {
    if (!alive() || source.cursor !== at) throw Error('Cancelled')
    assistanceTicket(source, ticket)
  }
  const read = async (maxVisits: number, i: number): Promise<Reading> => {
    check()
    const { game } = lines[i]
    const r = await ask(game, { maxVisits, analysisPVLen: 4, overrideSettings: { maxTime: maxVisits === VISITS.probe ? 3 : 10 } })
    check()
    const reply = r.pv[0]
    return { lead: r.scoreLead * sign, visits: r.rootVisits ?? 0,
      reply: reply && !game.isLegal(reply) ? undefined : reply }
  }
  return evidence([await read(VISITS.probe, 0), await read(VISITS.probe, 1)], [await read(VISITS.deep, 0), await read(VISITS.deep, 1)])
}

/** Compare occupancy, not just the two played coordinates. A single move may capture many stones. */
export function differentPoints(a: Pick<Game, 'board'>, b: Pick<Game, 'board'>): Vertex[] {
  const map = b.board.signMap
  const points: Vertex[] = []
  a.board.signMap.forEach((row, y) => row.forEach((sign, x) => { if (sign !== map[y][x]) points.push([x, y]) }))
  return points
}
