import type { Game, Vertex } from '../game'
import type { Analysis } from '../katago'
import { assistanceTicket } from '../ogsSafety'

export type Pair<T> = [T, T]
type Reading = { lead: number; visits: number; reply: Vertex | null | undefined; captures: number; liberties: number }
export type Comparison = { probe: Pair<Reading>; deep: Pair<Reading>; delta: number; stable: boolean }
export type Ask = (g: Game, q: Record<string, unknown>) => Promise<Analysis>

export function evidence(probe: Pair<Reading>, deep: Pair<Reading>): Comparison {
  const a = probe[1].lead - probe[0].lead, b = deep[1].lead - deep[0].lead
  const stable = [probe, deep].every((pair, i) => pair.every(r => Number.isFinite(r.lead) && r.visits >= (i ? 400 : 100)))
    && a * b > 0 && Math.abs(b) >= 1 && Math.abs(b) >= 2 * Math.abs(b - a)
  return { probe, deep, stable, delta: b }
}

/** Both moves are forced from one immutable prefix. Estimated leads use the original player's perspective. */
export async function compare(g: Game, choices: Pair<Vertex>, ask: Ask, alive: () => boolean): Promise<Comparison> {
  const ticket = assistanceTicket(g)
  if (choices[0].every((x, i) => x === choices[1][i]) || g.ended || choices.some(v => !g.isLegal(v))) throw Error('Invalid comparison')
  const sign = g.toPlay, before = g.board.getCaptures(sign)
  const branches = choices.map(v => g.branch(g.cursor, [v]))
  const check = () => { if (!alive()) throw Error('Cancelled'); assistanceTicket(g, ticket) }
  const read = async (maxVisits: number, i: number): Promise<Reading> => {
    check()
    const game = branches[i]
    const r = await ask(game, { maxVisits, analysisPVLen: 4, overrideSettings: { maxTime: maxVisits === 100 ? 3 : 10 } })
    check()
    const reply = r.pv[0]
    return { lead: r.scoreLead * sign, visits: r.rootVisits ?? 0,
      reply: reply && !game.isLegal(reply) ? undefined : reply,
      captures: game.board.getCaptures(sign) - before, liberties: game.board.getLiberties(choices[i]).length }
  }
  return evidence([await read(100, 0), await read(100, 1)], [await read(400, 0), await read(400, 1)])
}
