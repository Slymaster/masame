import { describe, expect, it, vi } from 'vitest'
import { checkStores, finishPending, inspectProfile, portableStores, replaceStores } from './profile'
import { checkpoint, flushWrites, get, profileAction, registerFlush, setCurrent } from './library'
import { saveWarning, writePortable } from './profileSave'
import type { Entry } from './library'
import { call } from './katago'
import { note, load as activity } from './journal'
import { snapshot, Study } from './workspace/document'
import { loadSgf } from './sgf'

vi.mock('./katago', () => ({ call: vi.fn(), inTauri: () => true }))
const db = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init))
  return { getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => { m.delete(k) }, setItem: (k: string, v: string) => { m.set(k,v) }, m }
}
const original = { 'baduk.settings': '{"lang":"fr"}', 'masame.journal': '[]' }
const next = { 'baduk.settings': '{"lang":"en"}', 'masame.firstSteps': '2' }

describe('portable profile', () => {
  // Synthetic shapes from the release sources. Never copy user data into the suite.
  it.each([5, 6, 7, 8, 9])('round-trips the portable fields used in the 0.%i line', minor => {
    const date = '2026-10-18', when = 1792281600000
    const event = { k: 'count', ok: true, t: when, id: 'sample' }
    const book = JSON.stringify({ v: 1, cards: {}, day: date, fresh: 0 })
    const sample = {
      'baduk.settings': JSON.stringify({ lang: 'fr', myRank: '12k', clock: 'off', style: 'era', mentor: true,
        ...minor >= 6 && { goban: 'table', wood: 'kaya', decor: 'atelier' },
        ...minor >= 7 && { opponentHand: false },
        ...minor >= 8 && { coords: false },
        ...minor >= 9 && { botResign: true, botResignMigrated: true } }),
      'masame.exercises': JSON.stringify({ v: 1, items: {}, cards: {}, day: date, fresh: 0, games: [] }),
      'masame.classics': JSON.stringify({ v: 1, best: {} }),
      'masame.counting': JSON.stringify({ v: 1, errs: [{ t: when, err: 2 }] }),
      'masame.rank': JSON.stringify({ v: 1, games: [] }),
      'masame.today': JSON.stringify({ v: 1, last: date, game: date, streak: 1 }),
      'masame.tsumego': JSON.stringify({ v: 1, done: [], day: date, made: 0, wait: [] }),
      'masame.journal': JSON.stringify(minor === 5 ? [event] : { v: 1, events: [event] }),
      'masame.joseki': book, 'masame.fuseki': book, 'masame.learn.tab': 'progress',
      'masame.reviewQueue': JSON.stringify([{ k: 'sample', sgf: '(;GM[1]SZ[9];B[cf];W[df])', side: 1, t: when }]),
      ...minor >= 6 && { 'masame.stones': JSON.stringify({ v: 1, renewedAt: 4, said: ['lune'] }) },
      ...minor >= 9 && { 'masame.firstLesson.joseki': '1', 'masame.firstLesson.fuseki': '1' },
    }
    const dest = db(next)
    replaceStores(dest, portableStores(db(sample)))
    expect(portableStores(dest)).toEqual(sample)
    expect(activity(dest)).toEqual([event])
    expect(dest.getItem('masame.firstSteps')).toBeNull()
  })
  it('reads only portable stores and whitelisted settings, preserving every other key on replacement', () => {
    const st = db({ ...original, 'baduk.settings':'{"lang":"fr","password":"never"}', 'masame.ogs.device':'device', 'masame.unlockAll':'1' })
    expect(portableStores(st)).toEqual(original)
    replaceStores(st, next)
    expect(st.getItem('masame.ogs.device')).toBe('device')
    expect(st.getItem('masame.unlockAll')).toBe('1')
    expect(st.getItem('masame.journal')).toBe(null)
    expect(portableStores(st)).toEqual(next)
  })
  it('rejects future schemas, invalid study drafts, malformed archives and unexpected stores before writing', async () => {
    const st = db(original)
    const cases: Record<string,string>[] = [{ 'masame.rank':'{"v":2,"games":[]}' }, { 'masame.ogs.device':'{}' }, { 'masame.studyDraft':'{"work":{"sgf":"(;SZ[99])"}}' }]
    for (const input of cases) {
      expect(() => replaceStores(st, input)).toThrow()
      expect(portableStores(st)).toEqual(original)
    }
    vi.mocked(call).mockResolvedValueOnce({ stores: original, games: ['(;GM[1]SZ[9])', '(;SZ[42])'] })
    await expect(inspectProfile('file','open')).rejects.toThrow()
    expect(vi.mocked(call)).toHaveBeenLastCalledWith('profile_cancel')
    expect(() => checkStores({ 'masame.journal':'[]' })).not.toThrow()
  })
  it('compares the verified backup with the local counts without exposing the SGFs or changing any store', async () => {
    const snap = snapshot(loadSgf('(;SZ[9];B[db])'))
    const current = db({ ...original, 'masame.studyDraft': JSON.stringify({ v: 1, source: snap, work: snap }) })
    const before = Array.from(current.m)
    vi.stubGlobal('localStorage', current)
    try {
      const stores = { 'masame.workspace': JSON.stringify({ v: 1, zoom: 110, contrast: true, still: false, presets: [] }) }
      vi.mocked(call).mockResolvedValueOnce({
        digest: 'sample', created: 1, stores, games: ['(;SZ[9]PB[local player];B[dd])'], reviews: 1,
        current: { games: 1, reviews: 0, missing: 1 },
      })
      expect(await inspectProfile('daily', 'open')).toEqual({
        digest: 'sample', created: 1,
        current: { games: 1, reviews: 0, missing: 1, workshops: 0, draft: true },
        backup: { games: 1, reviews: 1, workshops: 0, draft: false },
      })
      expect(Array.from(current.m)).toEqual(before)
      vi.mocked(call).mockResolvedValueOnce({ digest: 'mobile', created: 1, stores, games: [], reviews: 0 })
      expect((await inspectProfile('file', 'open'))?.current).toBeUndefined()
    } finally { vi.unstubAllGlobals() }
  })
  it('recovers a native journal after a partial WebView copy and rolls back if the new stores exceed quota', async () => {
    const st = db({ 'masame.journal': '[]' })
    const finish = vi.fn(async (_: boolean) => {})
    expect(await finishPending({ stores: next, previous: original }, st, finish)).toBe(true)
    expect(portableStores(st)).toEqual(next)
    const set = st.setItem
    st.setItem = (k,v) => { if (k === 'masame.firstSteps') throw new Error('quota'); set(k,v) }
    expect(await finishPending({ stores: next, previous: original }, st, finish)).toBe(false)
    expect(portableStores(st)).toEqual(original)
    expect(finish.mock.calls).toEqual([[true], [false]])
  })
  it('keeps a quota failure visible and retries the latest portable value', async () => {
    const st = db()
    const set = st.setItem
    st.setItem = () => { throw new Error('quota') }
    writePortable(st, 'masame.firstSteps', '2')
    expect(saveWarning()).toBe('save')
    await expect(flushWrites()).rejects.toThrow()
    st.setItem = set
    await flushWrites()
    expect(saveWarning()).toBeNull()
    expect(st.getItem('masame.firstSteps')).toBe('2')
  })
  it('keeps sequential journal entries and a study edit in memory until quota is available', async () => {
    const st = db()
    const set = st.setItem
    st.setItem = () => { throw new Error('quota') }
    vi.stubGlobal('localStorage', st)
    try {
      note('count', true, 'one', 1, st)
      note('joseki', false, 'two', 2, st)
      expect(activity(st).map(e => e.id)).toEqual(['one', 'two'])
      const study = new Study(loadSgf('(;SZ[9];B[aa])'))
      study.annotate('Premier essai')
      expect(study.persist()).toBe(false)
      study.annotate('Position à reprendre')
      expect(study.persist()).toBe(false)
      const restore = vi.fn(async () => {})
      await expect(profileAction(restore, true)).rejects.toThrow()
      expect(restore).not.toHaveBeenCalled()
      st.setItem = set
      await flushWrites()
      expect(saveWarning()).toBeNull()
      expect(JSON.parse(st.getItem('masame.journal')!).events).toHaveLength(2)
      expect(JSON.parse(portableStores(st)['masame.studyDraft']).work).toEqual(snapshot(study.game))
    } finally { vi.unstubAllGlobals() }
  })
  it('round trips the panel position and rejects a malformed preference without touching the profile', () => {
    const st = db(original)
    const saved = (panelLeft?: unknown) => ({
      'masame.workspace': JSON.stringify({ v: 1, zoom: 110, contrast: false, still: true, panelLeft }),
    })
    for (const value of [undefined, false, true]) {
      replaceStores(st, saved(value))
      expect(portableStores(st)).toEqual(saved(value))
    }
    for (const invalid of ['false', 'left', 1, null, {}]) {
      expect(() => replaceStores(st, saved(invalid))).toThrow()
      expect(portableStores(st)).toEqual(saved(true))
    }
  })
  it('validates both study trees, workspace, training and mixer before replacing a previous profile', () => {
    const st = db(original), snap = snapshot(loadSgf('(;SZ[9];B[aa])'))
    const all = {
      'masame.studyDraft': JSON.stringify({ v: 1, source: snap, work: snap }),
      'masame.practicePlan': JSON.stringify({ v: 1, minutes: 10, days: 5 }),
      'masame.studio': JSON.stringify({ v: 1, stones: 35, ambient: 12 }),
      'masame.workspace': JSON.stringify({ v: 1, zoom: 125, contrast: false, still: true }),
    }
    replaceStores(st, all)
    expect(portableStores(st)).toEqual(all)
    for (const start of [-1, 0.5, 2, '1']) {
      const bad = JSON.stringify({ v: 1, source: snap, work: snap, start })
      expect(() => replaceStores(st, { 'masame.studyDraft': bad })).toThrow()
    }
    for (const key of ['source', 'work']) {
      const bad = JSON.stringify({ v: 1, source: snap, work: snap, [key]: { ...snap, path: [50] } })
      expect(() => replaceStores(st, { 'masame.studyDraft': bad })).toThrow()
    }
    for (const key of Object.keys(all)) expect(() => replaceStores(st, { [key]: '{"v":2}' })).toThrow()
    expect(portableStores(st)).toEqual(all)
  })
  it('recovers a failed game without rolling the launch pointer back after a newer position', async () => {
    const entry = { id: 'ai-old', date: 1 } as Entry, sgf = '(;SZ[9];B[aa])'
    vi.mocked(call).mockReset().mockResolvedValue(undefined).mockRejectedValueOnce(new Error('disk'))
    await expect(checkpoint(sgf, entry, null)).rejects.toThrow()
    await setCurrent(null)
    await flushWrites()
    expect(vi.mocked(call)).toHaveBeenLastCalledWith('library_write', { id: entry.id, sgf, entry })
    expect(saveWarning()).toBeNull()
    vi.mocked(call).mockRejectedValueOnce(new Error('disk'))
    await expect(setCurrent(null)).rejects.toThrow()
    expect(saveWarning()).toBe('save')
    await flushWrites()
    expect(vi.mocked(call)).toHaveBeenLastCalledWith('library_current_write', { json: null })
    expect(saveWarning()).toBeNull()
  })
  it('does not acknowledge a slow checkpoint early or lose a failed game behind a subsequent success', async () => {
    const entry = { id: 'ai-last', date: 1 } as Entry
    let release!: () => void
    const io = new Promise<void>(r => { release = r })
    vi.mocked(call).mockReset().mockResolvedValue(undefined).mockReturnValueOnce(io)
    const unbind = registerFlush(() => { void checkpoint('(;SZ[9])', entry, null) })
    let done = false
    const p = profileAction(async () => { done = true })
    await Promise.resolve()
    expect(done).toBe(false)
    release(); await p; unbind()
    expect(done).toBe(true)
    expect(call).toHaveBeenCalledWith('library_checkpoint', { sgf: '(;SZ[9])', entry, current: null })
    vi.mocked(call).mockRejectedValueOnce(new Error('disk'))
    await expect(checkpoint('(;SZ[9];B[aa])', entry, null)).rejects.toThrow()
    expect(saveWarning()).toBe('save')
    await flushWrites()
    expect(saveWarning()).toBeNull()
    expect(vi.mocked(call)).toHaveBeenLastCalledWith('library_checkpoint', { sgf:'(;SZ[9];B[aa])', entry, current:null })
    expect(get()).toBeNull()
  })
})
