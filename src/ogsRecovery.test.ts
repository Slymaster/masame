import { beforeEach, describe, expect, it, vi } from 'vitest'
import { recoverFinished, recoverPage } from './ogsRecovery'
import * as ogs from './ogs'
import * as library from './library'
import { call } from './katago'

const state = vi.hoisted(() => ({ deleted: false, valid: true, existing: false }))
vi.mock('./katago', () => ({ call: vi.fn(async () => !state.deleted) }))
vi.mock('./ogs', () => ({
  sgf: vi.fn(async () => '(;SZ[9]PB[Me]PW[Black]RE[B+R];B[ca])'),
  gameInfo: vi.fn(async () => ({ id: 9, ended: true, mine: true })),
  me: { id: 42, username: 'Me' },
}))
vi.mock('./library', () => ({
  guard: () => () => state.valid,
  active: () => state.valid,
  load: async () => state.existing ? [{ id: 'ogs-9' }] : [],
  get: () => [],
  keep: vi.fn(async () => 'ogs-9'),
}))

const now = Date.UTC(2026, 11, 13, 12)
const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, m }
}
const row = (id: number, age: number, result = 'B+R'): ogs.GameRow => ({
  id, date: now - age, size: 9, result, color: 1, opponent: { username: 'Black', id: 6, rank: '' },
})

describe('OGS catch-up', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.deleted = state.existing = false
    state.valid = true
  })
  it('recovers more than one page, including a shared timestamp and games missed for over ten minutes', async () => {
    const st = memory(), done: number[] = []
    const sync = () => recoverPage(42, () => true, async g => { done.push(g.id) }, st, async page => page === 1
      ? { rows: [row(5, 60_000), row(4, 60_000), row(4, 60_000), row(3, 100_000, 'Void')], more: true }
      : { rows: [row(2, 2 * 3600_000), row(1, 48 * 3600_000)], more: true }, now)
    expect(await sync()).toBe(true)
    expect(await sync()).toBe(false)
    expect(done).toEqual([5, 4, 2])
    const cursor = JSON.parse([...st.m.values()][0])
    expect(cursor).toMatchObject({ since: now - 60_000, page: 1 })
    expect(await recoverPage(42, () => true, async g => { done.push(g.id) }, st,
      async () => ({ rows: [row(7, 60_000), row(6, 80_000)], more: true }), now)).toBe(false)
    expect(done).toEqual([5, 4, 2, 7])
  })
  it('preserves its cursor on I/O failure or account switch and isolates players', async () => {
    const st = memory(), page = async () => ({ rows: [row(3, 50)], more: true })
    await expect(recoverPage(42, () => true, async () => { throw new Error() }, st, page, now)).rejects.toThrow()
    expect(st.m.size).toBe(0)
    let active = true
    await recoverPage(42, () => active, async () => { active = false }, st, page, now)
    expect(st.m.size).toBe(0)
    for (const player of [42, 222]) await recoverPage(player, () => true, async () => {}, st, page, now)
    expect(st.m.size).toBe(2)
  })
  it('merges a socket notice and a history row and never asks to restore a tombstone', async () => {
    const saved = vi.fn()
    await Promise.all([recoverFinished(42, 9, saved), recoverFinished(42, 9, saved, 1)])
    expect(ogs.sgf).toHaveBeenCalledTimes(1)
    expect(library.keep).toHaveBeenCalledWith(expect.anything(), 'ogs', 1, { ogsId: 9 }, false)
    expect(saved).toHaveBeenCalledTimes(1)
    state.deleted = true
    await recoverFinished(42, 9, saved, 1)
    expect(call).toHaveBeenLastCalledWith('library_admit', { id: 'ogs-9', reimport: false })
    expect(ogs.sgf).toHaveBeenCalledTimes(1)
    expect(saved).toHaveBeenCalledTimes(1)
  })
  it('skips the local copy, an ongoing game, a managed live SGF and a deletion during transfer', async () => {
    const saved = vi.fn()
    state.existing = true
    await recoverFinished(42, 9, saved, 1)
    state.existing = false
    vi.mocked(ogs.gameInfo).mockResolvedValueOnce({ id: 9, ended: false, mine: true })
    await recoverFinished(42, 9, saved)
    expect(ogs.sgf).not.toHaveBeenCalled()
    vi.mocked(ogs.sgf).mockResolvedValueOnce('(;SZ[9]XMOGSLIVE[9];B[cc])')
    await recoverFinished(42, 9, saved, 1)
    vi.mocked(ogs.sgf).mockImplementationOnce(async () => { state.valid = false; return '(;SZ[9]RE[B+R];B[cc])' })
    await recoverFinished(42, 9, saved, 1)
    expect(library.keep).not.toHaveBeenCalled()
    expect(saved).not.toHaveBeenCalled()
  })
})
