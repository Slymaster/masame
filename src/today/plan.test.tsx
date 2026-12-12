import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { emptyDeck, type Exercise } from '../exercises/deck'
import { setLang } from '../i18n'
import { KEY, type Event } from '../journal'
import { DAY, review } from '../joseki/fsrs'
import { NEW_PER_DAY, today } from '../joseki/store'
import { PracticePlan } from './PracticePlan'
import { loadPlan, PLAN_KEY, savePlan, session, transfer, week } from './plan'

const now = new Date(2026, 9, 14, 15).getTime()
const mem = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } }
}
const item = (moves: string, change: Partial<Exercise> = {}): Exercise => ({
  t: now - 2 * DAY, vs: '', size: 19, komi: 6.5, b: '', w: '', moves, sign: 1,
  played: 'pp', loss: 5, best: 3, better: 'qq', punish: 'rr', ...change,
})
const deck = () => ({
  ...emptyDeck(), day: today(now),
  items: Object.fromEntries(['aa', 'ba', 'ca', 'da', 'ea', 'fa', 'ga'].map(code => [code, item(code)])),
})
const success: Event = { t: now, k: 'exercise', id: 'aa', ok: true }

afterEach(() => { setLang('en'); vi.unstubAllGlobals(); vi.useRealTimers() })

describe('practice plan', () => {
  it('keeps the complete ritual by default, remembers a choice and protects newer stores', () => {
    const st = mem(), full = { v: 1, minutes: 0, days: 0 }
    expect(loadPlan(st)).toEqual(full)
    const choice = { v: 1, minutes: 10, days: 3 } as const
    savePlan(choice, st)
    expect(loadPlan(st)).toEqual(choice)
    for (const invalid of [{ minutes: 5 }, { days: 1.5 }, { days: 8 }, { days: -1 }]) {
      const raw = JSON.stringify({ ...choice, ...invalid })
      st.setItem(PLAN_KEY, raw)
      expect(loadPlan(st)).toEqual(full)
      expect(st.getItem(PLAN_KEY + '.bad')).toBe(raw)
    }
    st.setItem(PLAN_KEY, '{"v":2}')
    expect(loadPlan(st)).toEqual(full)
    savePlan(choice, st)
    expect(st.getItem(PLAN_KEY)).toBe('{"v":2}')
  })
  it('draws a finite hand by duration and weak phase, respecting availability and FSRS', () => {
    const d = deck()
    d.items.ga.n = 115
    d.games.push({ k: 'g', t: now, loss: [0, 5, 1] })
    expect(session(0, d, now, true, true, true)).toEqual({ steps: [], keys: [] })
    expect(session(3, d, now, true, true, true)).toEqual({ steps: ['cards'], keys: ['ga'] })
    expect(session(10, d, now, true, true, true)).toEqual({ steps: ['cards', 'opening', 'count'], keys: ['ga', 'aa', 'ba'] })
    expect(session(25, d, now, true, false, true)).toEqual({ steps: ['cards', 'opening', 'game'], keys: ['ga', 'aa', 'ba', 'ca', 'da', 'ea'] })
    expect(session(25, d, now, false, true, false)).toEqual({ steps: ['opening', 'count'], keys: [] })
    d.fresh = NEW_PER_DAY
    expect(session(3, d, now, true, true, true)).toEqual({ steps: ['opening'], keys: [] })
    d.cards.ga = review(undefined, 3, now)
    d.cards.ea = review(undefined, 1, now - DAY)
    expect(session(3, d, now, true, true, true).keys).toEqual(['ea'])
  })
  it('counts distinct local days since Monday, includes attempts and reports only genuine successes', () => {
    const monday = new Date(2026, 9, 12).getTime()
    const attempt = { ...success, ok: false, t: monday }
    const es = [{ ...success, t: monday - 1 }, attempt, { ...attempt, t: monday + 1 }, { ...success, t: now + 1 }]
    expect(week(es, now)).toMatchObject({ days: 1, success: undefined })
    expect(week([...es, success], now)).toMatchObject({ days: 2, success })
    expect(week([success], new Date(2026, 9, 19).getTime()).days).toBe(0)
  })
  it('transfers only a confirmed success to a different, available position of the same type, size and phase', () => {
    const d = deck()
    d.items.ba = item('aa') // duplicate position under an older key
    d.items.ca.n = 220
    d.items.da.size = 9
    d.items.ea.kind = 'ld'
    d.cards.fa = review(undefined, 3, now)
    expect(transfer(d, [success], now)).toEqual({ key: 'ga', phase: 0, life: false, from: 'aa' })
    expect(transfer(d, [{ ...success, ok: false }], now)).toBeNull()
    expect(transfer(d, [success, { ...success, id: 'ga', ok: false }], now)).toBeNull()
    d.items.ga.t = now
    expect(transfer(d, [success], now)).toBeNull()
  })
  it('skips life and death cards with an incomplete past and unrelated journal IDs', () => {
    const d = deck(), win: Event = { ...success, k: 'tsumego' }
    d.items.aa.kind = d.items.ba.kind = 'ld'
    d.items.aa.history = { b: '', w: '', moves: 'aa' }
    expect(transfer(d, [win], now)).toBeNull()
    d.items.ba.history = { b: '', w: '', moves: 'ba' }
    expect(transfer(d, [win], now)).toMatchObject({ key: 'ba', life: true })
    expect(transfer(d, [success, { ...win, k: 'count' }], now)).toBeNull()
  })
  it('renders the old ritual by default, then the selected session and weekly goal in both languages, disabled in a live game', () => {
    vi.useFakeTimers(); vi.setSystemTime(now)
    const st = mem()
    vi.stubGlobal('localStorage', st)
    const render = (blocked = false) => renderToStaticMarkup(<PracticePlan blocked={blocked} canAnalyze deck={deck()}
      launch={vi.fn()} opening={vi.fn()} ritual={<b>original ritual</b>} />)
    expect(render()).toContain('original ritual')
    expect(st.getItem(PLAN_KEY)).toBeNull()
    savePlan({ v: 1, minutes: 3, days: 2 }, st)
    st.setItem(KEY, JSON.stringify([success]))
    const en = render(true)
    expect(en).not.toContain('original ritual')
    expect(en).toContain('1 / 2 days')
    expect(en).toMatch(/disabled="">Review 1 position/)
    expect(en).toMatch(/disabled="">Try another position/)
    setLang('fr')
    expect(render()).toContain('Essayer une autre position')
    expect(render()).toContain('1 / 2 jours')
  })
})
