import type { Decor } from './decors'
import { LOOKS, seasonTod, TOD, type Hemisphere, type TimeName, type Tod } from './logic'

export type TimeMode = TimeName | 'auto' | 'manual'
export type Sky = { time: TimeMode; hemisphere?: Hemisphere; sunMinute?: number }
export const validMinute = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 1440
export const validHemisphere = (x: unknown): x is Hemisphere => x === 'north' || x === 'south'
export const clockMinute = (d: Date) => d.getHours() * 60 + d.getMinutes()

/** Use the same seasonal sky when scrubbing and in live mode. Never change the system clock or a player's clock. */
export function studioTime(day: Date, minute: number) {
  const d = new Date(day)
  d.setHours(Math.floor(minute / 60), minute % 60, 0, 0)
  return d
}
export function daylight(day: Date, decor: Decor, sky: Sky): Tod {
  const fixed = LOOKS[decor].tod
  if (fixed) return fixed
  if (sky.time !== 'auto' && sky.time !== 'manual') return TOD[sky.time]
  const date = sky.time === 'manual' && validMinute(sky.sunMinute) ? studioTime(day, sky.sunMinute) : day
  return seasonTod(date, decor, sky.hemisphere)
}

// Small, cumulative tolerances relative to the last light actually applied, not the previous timer tick.
// Preserve the 15 s cadence at dawn and dusk, and don't keep the GPU awake on the long night plateau.
export function lightChanged(a: Tod, b: Tod) {
  return Math.abs(a.az - b.az) >= .02 || Math.abs(a.el - b.el) >= .02 || Math.abs(a.K - b.K) >= 2
    || Math.abs(a.I - b.I) >= .002 || Math.abs(a.env - b.env) >= .0005
    || Math.abs(a.exp - b.exp) >= .0005 || Math.abs(a.room - b.room) >= .0005
}

export function nextLightCheck(day: Date, decor: Decor, sky: Sky, last: Tod): number | null {
  if (sky.time !== 'auto' || LOOKS[decor].tod) return null
  // At most five minutes until a clock correction is noticed. Sample in advance to catch a sunrise within that window.
  for (let delay = 15_000; delay < 300_000; delay += 15_000) {
    if (lightChanged(last, daylight(new Date(day.getTime() + delay), decor, sky))) return delay
  }
  return 300_000
}
