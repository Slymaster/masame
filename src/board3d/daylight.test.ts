import { describe, expect, it } from 'vitest'
import { autoDecor } from './auto'
import { clockMinute, daylight, lightChanged, nextLightCheck, studioTime, validMinute, type Sky } from './daylight'
import { LOOKS, seasonTod, snowOn, sunOn, TOD } from './logic'

const july = new Date(2026, 6, 15, 14), january = new Date(2026, 0, 15, 14)
const live = { time: 'auto' } as const
const south = { hemisphere: 'south' } as const

describe('the workshop clock', () => {
  it('keeps earlier rooms and presets, even if a saved time is present', () => {
    expect(daylight(july, 'atelier', live)).toEqual(seasonTod(july, 'atelier'))
    for (const time of ['morning', 'afternoon', 'evening'] as const) {
      expect(daylight(july, 'washitsu', { time, ...south, sunMinute: 1439 })).toBe(TOD[time])
      expect(daylight(july, 'lanterne', { time })).toBe(LOOKS.lanterne.tod)
    }
    expect(daylight(july, 'lanterne', { time: 'manual', sunMinute: 720 })).toBe(LOOKS.lanterne.tod)
  })

  it('can study any minute in a day without changing the date or clocks', () => {
    const before = july.getTime()
    for (const sunMinute of [0, 1, 490, 760, 1439]) {
      expect(validMinute(sunMinute)).toBe(true)
      const at = studioTime(july, sunMinute)
      expect(clockMinute(at)).toBe(sunMinute)
      expect(at.getDate()).toBe(july.getDate())
      const m = daylight(july, 'washitsu', { time: 'manual', sunMinute, ...south })
      expect(m).toEqual(seasonTod(at, 'washitsu', 'south'))
    }
    for (const x of [-1, 1440, Infinity, NaN, 12.5, '42', false, undefined, null, {}]) expect(validMinute(x)).toBe(false)
    expect(july.getTime()).toBe(before)
  })

  it('reverses day length, snow and automatic seasons independently of local clock time', () => {
    for (const day of [july, january]) {
      const n = sunOn(day), s = sunOn(day, 'south')
      expect(n).toEqual(sunOn(day, 'north'))
      expect(n.hour).toBe(s.hour)
      expect(s.decl).toBe(-n.decl)
      expect(n.halfDay + s.halfDay).toBeCloseTo(12)
    }
    expect(snowOn(july, 'south')).toBeGreaterThan(.99)
    expect(snowOn(july)).toBe(0)
    expect(snowOn(january, 'south')).toBe(0)
    expect(snowOn(january)).toBeGreaterThan(.99)
    expect(autoDecor(july, 22, south)).toBe('neige')
    expect(autoDecor(january, 22, south)).toBe('atelier')
    expect(autoDecor(january, 14, south)).toBe('bambous')
    expect(autoDecor(new Date(2026, 8, 25), 12, south)).toBe('hanami')
    expect(autoDecor(july, 22, { ...south, classic: true })).toBe('honinbo')
  })

  it('suspends fixed scenes and wakes for changes that accumulate across several ticks', () => {
    const date = studioTime(january, 0), room = daylight(date, 'atelier', live)
    expect(nextLightCheck(date, 'lanterne', live, room)).toBeNull()
    for (const time of ['morning', 'afternoon', 'evening', 'manual'] as const) {
      expect(nextLightCheck(date, 'atelier', { time, sunMinute: 244 }, room)).toBeNull()
    }
    expect(nextLightCheck(date, 'atelier', live, room)).toBe(300_000)
    expect(lightChanged(room, daylight(studioTime(date, 3), 'atelier', live))).toBe(false)
    expect(lightChanged(room, { ...room, K: room.K + 1.5 })).toBe(false)
    expect(lightChanged(room, { ...room, K: room.K + 2.1 })).toBe(true)
  })

  it('never skips a material change on the old 15 s grid, including across midnight and twilight', () => {
    for (const start of [january, july]) for (const hemisphere of ['north', 'south'] as const) {
      const sky: Sky = { time: 'auto', hemisphere }
      const get = (d: Date) => daylight(d, 'washitsu', sky)
      let date = start, last = get(date), fast = 0, slow = 0
      const end = date.getTime() + 86_400_000
      while (date.getTime() < end) {
        const delay = nextLightCheck(date, 'washitsu', sky, last)!
        if (delay === 15_000) fast++
        if (delay === 300_000) slow++
        if (!delay || delay > 300_000 || delay % 15_000) throw new Error('invalid delay')
        for (let ms = 15_000; ms < delay; ms += 15_000) {
          if (lightChanged(last, get(new Date(date.getTime() + ms)))) throw new Error('missed light change')
        }
        date = new Date(date.getTime() + delay)
        const next = get(date)
        if (lightChanged(last, next)) last = next
      }
      expect(fast).toBeGreaterThan(100)
      expect(slow).toBeGreaterThan(50)
    }
  })
})
