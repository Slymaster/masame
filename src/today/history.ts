import type { Event, Kind } from '../journal'

/** Local calendar dates, including weeks with a daylight saving transition. */
export const dayInWeek = (date: Date) => (date.getDay() + 6) % 7
export function monday(t: number) {
  const d = new Date(t)
  d.setDate(d.getDate() - dayInWeek(d))
  return d.setHours(0, 0, 0, 0)
}

export const subjects = ['exercise', 'tsumego', 'yose', 'joseki', 'fuseki', 'count', 'classic', 'memory'] as const
type Subject = Exclude<Kind, 'ritual'>
export function recorded(e: Event, now: number) {
  return e.t <= now && Number.isFinite(new Date(e.t).getTime()) &&
    (e.k === 'ritual' ? e.ok : subjects.includes(e.k))
}

export interface PracticeWeek { start: number; days: Map<number, Event[]> }

/** Only list weeks with recorded activities. Never fill gaps in an old or partial journal. */
export function practiceWeeks(events: Event[], now: number) {
  const weeks = new Map<number, PracticeWeek>()
  for (const e of events) {
    if (!recorded(e, now)) continue
    const start = monday(e.t)
    let week = weeks.get(start)
    if (!week) {
      week = { start, days: new Map() }
      weeks.set(start, week)
    }
    const day = dayInWeek(new Date(e.t))
    const rows = week.days.get(day)
    if (rows) rows.push(e)
    else week.days.set(day, [e])
  }
  return [...weeks.values()].sort((a, b) => b.start - a.start)
}

export function calendar(week: PracticeWeek) {
  return Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(week.start)
    date.setDate(date.getDate() + offset)
    return { date, active: week.days.has(offset) }
  })
}

/** A finished ritual is a day, never another correct answer. Each task keeps its own unit. */
export function results(week: PracticeWeek, day: number | null) {
  const byKind = new Map<Subject, { attempts: number; done: number }>()
  let rituals = 0
  for (const [index, rows] of week.days) {
    if (day !== null && index !== day) continue
    if (rows.some(e => e.k === 'ritual')) rituals++
    for (const e of rows) {
      if (e.k === 'ritual') continue
      const item = byKind.get(e.k) ?? { attempts: 0, done: 0 }
      item.attempts++
      if (e.ok) item.done++
      byKind.set(e.k, item)
    }
  }
  const entries = subjects.filter(k => byKind.has(k)).map(kind => ({ kind, ...byKind.get(kind)! }))
  return { rituals, entries }
}
