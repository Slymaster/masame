// "Le rituel du jour": a hand of exercises (leaning toward your weakest phase), the due joseki and a 9×9 at your level, chained once a day. The steps come from
// the decks (never stored); only the streak and the ritual game's day are kept, in localStorage like the decks.
import type { Card } from '../joseki/fsrs'
import type { Book } from '../joseki/db'
import { today } from '../joseki/store'
import { readV1, writeV1 } from '../store'

// cards that make a day's step: the joseki (or fuseki) step's CAP, the exercises step's HAND
export const KEY = 'masame.today', CAP = 5, HAND = 6
// counting positions in the exercises hand, when your reviewed games give some: the hand is HAND − COUNTS exercises, then them
export const COUNTS = 2
/** streak: days in a row ending on `last` (the last day done, '' never); game: the day a ritual game last reached a result. */
export interface Ritual { v: 1; streak: number; last: string; game: string }
/** A step today: done, and how many are left (null while unknown); null when unavailable (counted as done). */
export type Step = { done: boolean; left: number | null; empty?: true } | null
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>

const midnight = (now: number) => new Date(now).setHours(0, 0, 0, 0)
/** A deck's step: `cap` cards reviewed today, or nothing left today. */
export function deckStep(cards: Record<string, Card>, left: number, now: number, cap = CAP): Step {
  const start = midnight(now)
  const seen = Object.values(cards).filter(c => c.last >= start && c.last <= now).length
  // Up to date, but no practice today. Skip it in the route without awarding a completed step.
  if (left === 0 && !seen) return { done: true, left: 0, empty: true }
  return { done: seen >= cap || left === 0, left: seen >= cap ? 0 : Math.min(left, cap - seen) }
}
/** The counting part of the hand: COUNTS positions counted today. */
export const countStep = (counted: number): Step => ({ done: counted >= COUNTS, left: Math.max(0, COUNTS - counted) })
/** The exercises step: its exercise cards, then its counting positions (null: that part is unavailable). */
export function handStep(ex: Step, count: Step): Step {
  if (!ex || !count) return ex ?? count
  return { done: ex.done && count.done, left: ex.left === null || count.left === null ? null : ex.left + count.left }
}
/** The second step's book: the fuseki when the opening is your weakest phase (deck.ts weakest()), else the joseki. */
export const openingBook = (weak: 0 | 1 | 2 | null): Book => weak === 0 ? 'fuseki' : 'joseki'
export const gameStep = (r: Ritual, now: number): Step => ({ done: r.game === today(now), left: r.game === today(now) ? 0 : 1 })
/** Every available step done, with at least one available. */
export const allDone = (steps: Step[]) => steps.some(s => s && !s.empty) && steps.every(s => !s || s.done)

/** The day before, by the calendar (a DST day is 23 or 25 hours). */
export const yesterday = (now: number) => { const d = new Date(now); d.setDate(d.getDate() - 1); return today(d.getTime()) }
/** Today done: the streak goes on from yesterday, or starts again; once a day. */
export const complete = (r: Ritual, now: number): Ritual =>
  r.last === today(now) ? r : { ...r, streak: (r.last === yesterday(now) ? r.streak : 0) + 1, last: today(now) }
/** The streak shown: still alive until today ends without the ritual. */
export const streakOf = (r: Ritual, now: number) => (r.last === today(now) || r.last === yesterday(now) ? r.streak : 0)

export const fresh = (): Ritual => ({ v: 1, streak: 0, last: '', game: '' })
export function load(st: Storage = localStorage): Ritual {
  const j = readV1<Ritual>(KEY, j => Number.isInteger(j.streak) && (j.streak as number) >= 0 && typeof j.last === 'string' && typeof j.game === 'string', st)
  return j ? { v: 1, streak: j.streak, last: j.last, game: j.game } : fresh()
}
export const save = (r: Ritual, st: Storage = localStorage) => writeV1(KEY, r, st)
