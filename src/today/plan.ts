import { hand, keyOf, mv, weakest, type Deck, type Exercise } from '../exercises/deck'
import type { Event } from '../journal'
import { today } from '../joseki/store'
import { phaseOf } from '../review'
import { readV1, writeV1 } from '../store'

export const PLAN_KEY = 'masame.practicePlan'
export type Minutes = 0 | 3 | 10 | 25 // 0 keeps the original complete ritual
export interface Plan { v: 1; minutes: Minutes; days: number }
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>

export function loadPlan(st: Storage = localStorage): Plan {
  return readV1<Plan>(PLAN_KEY, p => [0, 3, 10, 25].includes(p.minutes as number) &&
    typeof p.days === 'number' && Number.isInteger(p.days) && p.days >= 0 && p.days <= 7, st)
    ?? { v: 1, minutes: 0, days: 0 }
}
export const savePlan = (plan: Plan, st: Storage = localStorage) => writeV1(PLAN_KEY, plan, st)

// Count calendar days, including honest attempts. A missed day never erases another.
// The journal contains no entry for an uncertain reading, so it cannot become a success.
export function week(events: Event[], now: number) {
  const start = new Date(now)
  start.setDate(start.getDate() - (start.getDay() + 6) % 7)
  start.setHours(0, 0, 0, 0)
  const recent = events.filter(e => e.t >= start.getTime() && e.t <= now).sort((a, b) => b.t - a.t)
  const days = new Set(recent.map(e => today(e.t))).size
  const success = recent.find(e => e.ok && e.k !== 'ritual') ?? recent.find(e => e.ok)
  return { recent, days, success }
}

const phase = (x: Exercise) => phaseOf(mv(x), x.size)
const usable = (x: Exercise) => x.kind !== 'ld' || !!x.history
const groupOf = (x: Exercise) => [x.kind, phase(x), x.size].join('/')

/** A different eligible position from the same kind of exercise, board size and game phase.
 * Avoid rehearsing an answer just seen this week. Never force an early FSRS review. */
export function transfer(deck: Deck, recent: Event[], now: number) {
  const attempts = recent.filter(e => e.id && (e.k === 'exercise' || e.k === 'tsumego'))
  if (!attempts.some(e => e.ok)) return null
  const attempted = new Set(attempts.map(e => e.id))
  const groups = new Map<string, string[]>()
  for (const k of hand(deck, now, Infinity)) {
    const x = deck.items[k]
    if (attempted.has(k) || !usable(x)) continue
    const group = groupOf(x), list = groups.get(group)
    if (list) list.push(k)
    else groups.set(group, [k])
  }
  for (const e of attempts) {
    if (!e.ok || !e.id || !Object.hasOwn(deck.items, e.id)) continue
    const source = deck.items[e.id]
    if (!usable(source) || (source.kind === 'ld') !== (e.k === 'tsumego')) continue
    const other = groups.get(groupOf(source))
    if (!other) continue
    const seen = keyOf(source)
    const key = other.find(k => keyOf(deck.items[k]) !== seen)
    if (key) return { key, phase: phase(source), life: source.kind === 'ld', from: e.id }
  }
  return null
}

export type Activity = 'cards' | 'opening' | 'count' | 'game'
/** Time estimates only. The actual finite hand changes, as do the available follow-ups.
 * If no personal deck exists yet, the local opening book always offers a way in. */
export function session(minutes: Minutes, deck: Deck, now: number, canAnalyze: boolean, canCount: boolean, canPlay: boolean) {
  const cap = minutes === 3 ? 1 : minutes === 10 ? 3 : minutes === 25 ? 6 : 0
  const keys = canAnalyze && cap ? hand(deck, now, Infinity, weakest(deck.games)).filter(k => usable(deck.items[k])).slice(0, cap) : []
  const steps: Activity[] = []
  if (keys.length) steps.push('cards')
  if (minutes && (!keys.length || minutes >= 10)) steps.push('opening')
  if (canCount && minutes >= 10) steps.push('count')
  if (canPlay && minutes === 25) steps.push('game')
  return { keys, steps }
}
