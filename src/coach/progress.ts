import { Game, type Vertex } from '../game'
import { fits, historyAt, keyOf, lineOf, positionOf, type Deck, type Position } from '../exercises/deck'
import { review, type Card } from '../joseki/fsrs'
import { isCard } from '../joseki/store'
import { readV1, writeV1 } from '../store'
import { protectedSource } from '../ogsSafety'
import { defenses, threats, type Highlight } from './tactics'

export const modes = ['beginner', 'intermediate', 'advanced', 'off'] as const
export type Mode = typeof modes[number]
export interface Puzzle extends Position {
  anchor: Vertex
  source?: string
  card?: Card
}
interface Try { key: string; assisted: boolean; success: boolean; session: number }
export interface Progress { v: 1; mode: Mode; positions: Puzzle[]; attempts: Try[]; quiet: number }
export const coachKey = 'masame.coach'
export const fresh = (): Progress => ({ v: 1, mode: 'beginner', positions: [], attempts: [], quiet: 0 })

function validPuzzle(p: Puzzle) {
  return p && Number.isInteger(p.size) && p.size >= 2 && p.size <= 19 && Number.isFinite(p.komi)
    && (p.sign === 1 || p.sign === -1) && (p.rules === undefined || typeof p.rules === 'string' && p.rules.length <= 64)
    && Array.isArray(p.anchor) && p.anchor.length === 2 && p.anchor.every(x => Number.isInteger(x) && x >= 0 && x < p.size)
    && [p.b, p.w, p.moves].every(s => typeof s === 'string' && s.length <= 1400 && fits(s, p.size))
    && [p.b, p.w].every(s => !lineOf(s).includes(null)) && (p.source === undefined || typeof p.source === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(p.source))
    && (p.card === undefined || isCard(p.card))
}
export function validCoach(data: unknown): data is Progress {
  const p = data as Progress
  return !!p && p.v === 1 && modes.includes(p.mode) && Number.isSafeInteger(p.quiet) && p.quiet >= 0
    && Array.isArray(p.positions) && p.positions.length <= 100 && p.positions.every(validPuzzle)
    && Array.isArray(p.attempts) && p.attempts.length <= 40 && p.attempts.every(a => a && typeof a.key === 'string'
      && /^[0-9a-z]{1,13}$/.test(a.key) && typeof a.assisted === 'boolean' && typeof a.success === 'boolean' && Number.isSafeInteger(a.session))
}
export const loadCoach = () => readV1<Progress>(coachKey, validCoach, localStorage) ?? fresh()
export const saveCoach = (data: Progress) => writeV1(coachKey, data, localStorage)

/** Use the same history and key as a future engine card. No synthetic score, SGF comments or player names. */
export function puzzle(game: Game, h: Highlight, source?: string): Puzzle | null {
  if (protectedSource(game) !== null) return null
  const history = historyAt(game, h.at)
  if (!history) return null
  const { size, komi, rules } = game.info
  const p = { ...history, size, komi, rules, sign: h.sign, anchor: h.group.anchor, source }
  return validPuzzle(p) ? p : null
}

export function remember(data: Progress, incoming: Puzzle[]) {
  const seen = new Set(data.positions.map(keyOf)), positions = [...data.positions]
  for (const p of incoming) {
    const key = keyOf(p)
    if (!seen.has(key) && positions.length < 100) { positions.push(p); seen.add(key) }
  }
  return positions.length === data.positions.length ? data : { ...data, positions }
}

export function prepare(p: Puzzle) {
  const game = positionOf(p), group = threats(game).find(g => g.stones.some(v => String(v) === String(p.anchor)))
  if (!group) return null
  const answer = defenses(game, group)[0]
  return answer ? { game, group, answer } : null
}

// Vary the location and colour of the stone to rescue. No stored progress is needed for a first session.
export function examples(): Puzzle[] {
  return [[2, 2], [1, 4], [3, 3], [5, 6], [6, 2], [4, 5]].map(([x, y], i) => {
    const anchor: Vertex = [x, y], sign = i % 2 ? 1 : -1
    const other: Vertex[] = [[x - 1, y], [x, y - 1], i % 3 ? [x + 1, y] : [x, y + 1]]
    const game = new Game({ size: 9, setup: { black: sign === 1 ? [anchor] : other, white: sign === 1 ? other : [anchor] }, firstSign: sign })
    return { ...historyAt(game, 0)!, size: 9, komi: game.info.komi, anchor, sign } as Puzzle
  })
}

export function due(data: Progress, deck: Deck, now: number) {
  const available = data.positions.filter(p => {
    const card = deck.cards[keyOf(p)] ?? p.card
    return !card || card.due <= now
  })
  const known = new Set(data.positions.map(keyOf))
  const ready: Puzzle[] = []
  for (const p of [...available, ...examples().filter(p => !known.has(keyOf(p)))]) {
    if (prepare(p)) ready.push(p)
    if (ready.length === 6) break
  }
  return ready
}

export function grade(data: Progress, p: Puzzle, success: boolean, assisted: boolean, session: number, now: number, prior?: Card) {
  const key = keyOf(p), existing = data.positions.find(x => keyOf(x) === key)
  const card = review(prior ?? existing?.card, !success ? 1 : assisted ? 2 : 3, now)
  const positions = [{ ...p, card }, ...data.positions.filter(x => keyOf(x) !== key)].slice(0, 100)
  return { ...data, positions, attempts: [...data.attempts, { key, assisted, success, session }].slice(-40), quiet: Math.max(0, data.quiet - 1) }
}

/** Declining or changing the setting gives the player a full window of new attempts. */
export function suggestion(data: Progress): Mode | undefined {
  if (data.mode === 'off' || data.quiet) return
  const distinct = new Map<string, Try>()
  for (const a of [...data.attempts].reverse()) {
    if (!distinct.has(a.key)) distinct.set(a.key, a)
    if (distinct.size === 5) break
  }
  const recent = [...distinct.values()], level = modes.indexOf(data.mode)
  if (recent.length === 5 && new Set(recent.map(x => x.session)).size >= 2 &&
    recent.filter(x => x.success && !x.assisted).length >= 4 && level < 2) return modes[level + 1]
  if (level && recent.length >= 3 && recent.slice(0, 3).every(a => !a.success)) return modes[level - 1]
}

/** On enrichment, keep the newer schedule even across an interrupted profile write. */
export function enrich(deck: Deck, data: Progress) {
  const cards = { ...deck.cards }
  for (const p of data.positions) {
    const k = keyOf(p)
    if (p.card && deck.items[k] && (!cards[k] || cards[k].last < p.card.last)) cards[k] = p.card
  }
  return { ...deck, cards }
}
