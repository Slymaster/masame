import { Game, type Sign, type Vertex } from '../game'
import { protectedSource } from '../ogsSafety'
import { preset } from '../rules'
import { reviewEnd } from '../review'

export interface Threat { anchor: Vertex; liberty: Vertex; stones: Vertex[] }
export interface Highlight {
  at: number
  sign: Sign
  group: Threat
  after: number
  kind: 'saved' | 'exposed'
  answer: Vertex
}

const supported = (g: Game) => g.info.size <= 19 && protectedSource(g) === null &&
  (!g.info.rules?.trim() || ['japanese', 'chinese', 'aga'].includes(preset(g.info.rules) ?? ''))

/** Inspect the stones present before a move. Count each connected group once. */
export function threats(g: Game) {
  const groups: Threat[] = [], seen = new Set<number>(), n = g.info.size, b = g.board
  if (!supported(g) || g.ended) return groups
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (b.signMap[y][x] !== g.toPlay || seen.has(y * n + x)) continue
    const anchor: Vertex = [x, y], stones = b.getChain(anchor)
    for (const [i, j] of stones) seen.add(j * n + i)
    const libs = b.getLiberties(anchor)
    if (libs.length === 1) groups.push({ anchor, stones, liberty: libs[0] })
  }
  return groups.sort((a, b) => b.stones.length - a.stones.length)
}

/** At most one point can capture this string on the next move. Play it under the exact ko history. */
export function riposte(after: Game, anchor: Vertex): Vertex | null {
  if (after.ended || after.board.get(anchor) !== -after.toPlay) return null
  const libs = after.board.getLiberties(anchor)
  if (libs.length !== 1) return null
  const copy = after.branch(after.cursor)
  return copy.play(libs[0]) === 'ok' && !copy.board.get(anchor) ? libs[0] : null
}

export function attempt(before: Game, anchor: Vertex, v: Vertex | null) {
  if (!supported(before) || before.board.get(anchor) !== before.toPlay) return null
  const line = before.branch(before.cursor)
  if (line.play(v) !== 'ok' || line.ended || line.board.get(anchor) !== before.toPlay) return null
  return { line, reply: riposte(line, anchor), liberties: line.board.getLiberties(anchor) }
}

/** Candidate generation is for hints only. Any legal move passing attempt() is accepted. */
export function defenses(before: Game, group: Threat) {
  const b = before.board, options = new Map<string, Vertex>()
  options.set(String(group.liberty), group.liberty)
  for (const stone of group.stones) for (const v of b.getNeighbors(stone)) {
    if (b.get(v) !== -before.toPlay) continue
    const libs = b.getLiberties(v)
    if (libs.length === 1) options.set(String(libs[0]), libs[0])
  }
  return [...options.values()].filter(v => attempt(before, group.anchor, v)?.reply === null)
}

export function highlight(g: Game, at: number, group: Threat): Highlight | undefined {
  const move = g.moves[at]
  if (!move || move.setup || g.nodes[at + 1].stones) return
  const before = g.branch(at)
  if (move.sign !== before.toPlay) return
  const a = attempt(before, group.anchor, move.vertex)
  if (!a) return
  const sign = move.sign, after = a.liberties.length
  if (!a.reply && after > 1 && move.vertex) return { at, sign, group, after, kind: 'saved', answer: move.vertex }
  if (a.reply) {
    const answer = defenses(before, group)[0]
    if (answer) return { at, sign, group, after, kind: 'exposed', answer }
  }
}

/** Include a success and a training opportunity when both occur. Never grade a diagram edit. */
export function highlights(game: Game, side: Sign | 0) {
  if (!supported(game)) return []
  const end = Math.min(reviewEnd(game), 700), copy = game.branch(end)
  const found: Highlight[] = []
  for (let i = 0; i < end; i++) {
    const m = copy.moves[i]
    copy.goTo(i)
    if (m.setup) continue
    if (copy.toPlay !== m.sign || copy.ended || (m.vertex && !copy.isLegal(m.vertex))) break
    if (side && m.sign !== side) continue
    for (const group of threats(copy)) {
      const h = highlight(copy, i, group)
      if (h) { found.push(h); break }
    }
    if (found.filter(h => h.kind === 'saved').length >= 3 && found.filter(h => h.kind === 'exposed').length >= 3) break
  }
  const first = found.find(h => h.kind === 'saved'), missed = found.find(h => h.kind === 'exposed')
  return [...new Set([first, missed, ...found].filter((h): h is Highlight => !!h))].slice(0, 3).sort((a, b) => a.at - b.at)
}
