import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLang } from '../i18n'
import { KEY, type Event } from '../journal'
import { calendar, monday, practiceWeeks, results } from './history'
import { week } from './plan'
import { PracticeLog } from './PracticeLog'

const mondayAt = new Date(2024, 11, 30).getTime()
const now = new Date(2025, 0, 5, 23, 59, 59).getTime()
const answer = (t: number, k: Event['k'] = 'tsumego', ok = true): Event => ({ k, ok, t })

afterEach(() => { vi.unstubAllGlobals(); setLang('en') })

describe('practice journal', () => {
  it('uses the same Monday and active days as Today, even across years and unsorted imports', () => {
    const events = [answer(now, 'count'), answer(mondayAt - 1), answer(mondayAt, 'yose', false),
      answer(now + 1), answer(mondayAt), answer(now - 1, 'ritual')]
    const original = structuredClone(events)
    const [latest, prior] = practiceWeeks(events, now)
    expect(latest.start).toBe(mondayAt)
    expect(latest.days.size).toBe(week(events, now).days)
    expect(calendar(latest).map(({ date, active }) => [date.getDate(), active])).toEqual([
      [30, true], [31, false], [1, false], [2, false], [3, false], [4, false], [5, true],
    ])
    expect(prior.days.get(6)).toEqual([events[1]])
    expect(events).toEqual(original)
  })
  it('keeps subjects and days independent and de-duplicates ritual days without scoring them', () => {
    const events = [answer(mondayAt), answer(mondayAt + 1, 'tsumego', false), answer(now, 'exercise'),
      answer(now, 'ritual'), answer(now, 'ritual'), answer(mondayAt, 'ritual')]
    const [w] = practiceWeeks(events, now)
    expect(results(w, null)).toEqual({ rituals: 2, entries: [
      { kind: 'exercise', done: 1, attempts: 1 }, { kind: 'tsumego', done: 1, attempts: 2 },
    ] })
    expect(results(w, 0)).toEqual({ rituals: 1, entries: [{ kind: 'tsumego', done: 1, attempts: 2 }] })
    expect(results(w, 4)).toEqual({ rituals: 0, entries: [] })
    expect(results(practiceWeeks([answer(now, 'ritual')], now)[0], null)).toEqual({ rituals: 1, entries: [] })
  })
  it('skips impossible dates, future entries and unsupported activity types in both views', () => {
    const unknown = { t: now, k: 'later-version', ok: true } as unknown as Event
    const events = [answer(-1e20), answer(NaN), answer(now + 1), unknown, answer(now, 'ritual', false)]
    expect(practiceWeeks(events, now)).toEqual([])
    expect(week(events, now)).toEqual({ days: 0, recent: [], success: undefined })
  })
  it('builds seven local dates around spring and autumn clock changes', () => {
    for (const [month, date] of [[2, 10], [2, 31], [9, 6], [9, 27], [10, 3]]) {
      const t = new Date(2024, month, date, 23, 59).getTime()
      const [w] = practiceWeeks([answer(t)], t)
      expect(calendar(w).map(d => d.date.getDay())).toEqual([1, 2, 3, 4, 5, 6, 0])
      expect(monday(t)).toBe(new Date(2024, month, date - 6).getTime())
      expect(calendar(w)[6].date.getDate()).toBe(date)
    }
  })
  it('reads old events in both languages without displaying private identifiers or writing', () => {
    const raw = JSON.stringify([{ ...answer(now), id: 'private-game-name' }, answer(mondayAt, 'memory', false)])
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', { getItem: (k: string) => k === KEY ? raw : null, setItem })
    setLang('fr')
    const fr = renderToStaticMarkup(<PracticeLog />)
    expect(fr).toContain('Vie et mort')
    expect(fr).toContain('Parties terminées de mémoire')
    expect(fr).not.toContain('private-game-name')
    setLang('en')
    const en = renderToStaticMarkup(<PracticeLog />)
    expect(en).toContain('Life and death')
    expect(en).toContain('Memory games completed')
    expect(en).not.toContain('private-game-name')
    expect(setItem).not.toHaveBeenCalled()
  })
  it('leaves the existing progress page intact for empty or newer journals', () => {
    for (const raw of [null, '[]', JSON.stringify({ v: 2, events: [answer(now)] })]) {
      const setItem = vi.fn()
      vi.stubGlobal('localStorage', { getItem: (k: string) => k === KEY ? raw : null, setItem })
      expect(renderToStaticMarkup(<PracticeLog />)).toBe('')
      expect(setItem).not.toHaveBeenCalled()
    }
  })
})
