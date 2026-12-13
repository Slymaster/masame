import { describe, expect, it } from 'vitest'
import { checkDue, DAY, inUpdate, updateProgress, updateSettings, type UpdateStatus } from './update'

describe('update settings', () => {
  it('check automatically unless turned off, with a finite last check time', () => {
    expect(updateSettings({})).toEqual({ autoUpdate: true, updateChecked: 0 })
    expect(updateSettings({ autoUpdate: false, updateChecked: 1234 })).toEqual({ autoUpdate: false, updateChecked: 1234 })
    expect(updateSettings({ autoUpdate: 'no', updateChecked: '1234' })).toEqual({ autoUpdate: true, updateChecked: 0 })
    expect(updateSettings({ autoUpdate: null, updateChecked: NaN }).updateChecked).toBe(0)
    expect(updateSettings({ updateChecked: Infinity }).updateChecked).toBe(0)
  })
})

describe('launch check', () => {
  const now = 1_800_000_000_000
  it('runs at most once a day', () => {
    expect(checkDue(now, 0)).toBe(true)
    expect(checkDue(now, now)).toBe(false)
    expect(checkDue(now, now - DAY + 1)).toBe(false)
    expect(checkDue(now, now - DAY)).toBe(true)
  })
  it('runs again if the clock went back a day', () => {
    expect(checkDue(now, now + DAY)).toBe(true)
    expect(checkDue(now, now + 1000)).toBe(false)
  })
})

describe('native update progress', () => {
  const info = { version: '1.1.0', install: true }
  const initial: UpdateStatus = { s: 'downloading', ...info, pct: null }

  it('waits for an armed download and a known byte count before showing a percentage', () => {
    expect(inUpdate(initial)).toBe(true)
    const armed = updateProgress(initial, { received: 0, total: null })
    expect(armed).toMatchObject({ pct: null, received: 0 })
    const stream = updateProgress(armed, { received: 3, total: 0 })
    expect(stream).toMatchObject({ pct: null, received: 3 })
    const known = updateProgress(stream, { received: 5, total: 9 })
    expect(known).toMatchObject({ pct: 55, received: 5, total: 9 })
    expect(updateProgress(known, { received: 6, total: null })).toMatchObject({ pct: 66 })
  })

  it('ignores broken byte counts, old packets and later changes to the total', () => {
    const half = updateProgress(initial, { received: 6, total: 12 })
    for (const received of [5, -1, 6.2, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(updateProgress(half, { received, total: 12 })).toBe(half)
    }
    expect(updateProgress(half, { received: 7, total: 22 })).toMatchObject({ pct: 58, total: 12 })
  })

  it('never treats a full download as proof of signature or installation', () => {
    const full = updateProgress(initial, { received: 12, total: 11 })
    expect(full).toMatchObject({ s: 'downloading', pct: 100 })
    const checking = updateProgress(full, 'verifying')
    expect(checking).toMatchObject({ s: 'verifying', ...info })
    expect(updateProgress(checking, { received: 15, total: 15 })).toBe(checking)
    const installing = updateProgress(checking, 'installing')
    expect(installing).toMatchObject({ s: 'installing', ...info })
    expect(updateProgress(installing, 'verifying')).toBe(installing)
    expect(updateProgress(initial, 'installing')).toMatchObject({ s: 'installing' })
  })

  it('cannot re-open a cancelled, failed or unsupported update with late events', () => {
    const inactive: UpdateStatus[] = [
      { s: 'idle' }, { s: 'latest' }, { s: 'checking' }, { s: 'available', ...info, install: false },
      { s: 'error', error: { code: 'update_cancelled' }, retry: info }, { s: 'error', error: { code: 'update_failed' } },
    ]
    for (const state of inactive) {
      expect(inUpdate(state)).toBe(false)
      expect(updateProgress(state, { received: 100, total: 100 })).toBe(state)
      expect(updateProgress(state, 'verifying')).toBe(state)
      expect(updateProgress(state, 'installing')).toBe(state)
    }
  })
})
