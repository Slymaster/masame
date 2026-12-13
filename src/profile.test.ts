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
  it('never queues a refused replacement, even when a previous draft has a pending edit', async () => {
    const st = db()
    const set = st.setItem
    vi.stubGlobal('localStorage', st)
    try {
      const old = new Study(loadSgf('(;SZ[13];B[aa]C[Old])'))
      const next = new Study(loadSgf('(;SZ[9];B[cc]C[New])'))
      expect(old.persist()).toBe(true)
      const saved = st.getItem('masame.studyDraft')
      st.setItem = () => { throw new Error('quota') }
      expect(next.persist('replace')).toBe(false)
      expect(saveWarning()).toBeNull()
      expect(Study.resume()?.game.nodes[1].data.C).toEqual(['Old'])
      st.setItem = set
      await flushWrites()
      expect(st.getItem('masame.studyDraft')).toBe(saved)
      st.setItem = () => { throw new Error('quota') }
      old.annotate('Keep this later edit')
      expect(old.persist()).toBe(false)
      expect(next.persist('replace')).toBe(false)
      expect(saveWarning()).toBe('save')
      expect(Study.resume()?.game.nodes[1].data.C).toEqual(['Keep this later edit'])
      st.setItem = set
      await flushWrites()
      expect(Study.resume()?.game.nodes[1].data.C).toEqual(['Keep this later edit'])
      expect(next.persist('replace')).toBe(true)
      expect(Study.resume()?.game.info.size).toBe(9)
    } finally { vi.unstubAllGlobals() }
  })

  it('fits a large edited study into one local copy and transfers both independent trees in a v1 archive', () => {
    const key = 'masame.studyDraft', st = db()
    const limit = 240_000, set = st.setItem
    st.setItem = (k, raw) => { if (raw.length > limit) throw Error('quota'); set(k, raw) }
    vi.stubGlobal('localStorage', st)
    try {
      const text = 'Édition 雲'.repeat(12_000)
      const source = loadSgf('(;SZ[9]C[' + text + '];B[dd](;W[aa]C[🌓])(;W[aa]C[🌔]))(;SZ[13]XK[' + text + '])')
      source.switchVariation(1)
      const study = new Study(source, undefined, 1)
      study.game.goTo(2)
      expect(study.persist()).toBe(true)
      expect(JSON.parse(st.getItem(key)!).v).toBe(2)
      expect(Study.resume()?.origin).toEqual(snapshot(source))
      study.annotate('🌕 Ouverture ] variante')
      expect(study.persist()).toBe(true)
      const archive = portableStores(st)
      expect(archive[key].length).toBeGreaterThan(limit)
      expect(JSON.parse(archive[key])).toEqual({ v: 1, source: snapshot(source), work: snapshot(study.game), start: 1 })
      st.removeItem(key)
      replaceStores(st, archive)
      expect(st.getItem(key)!.length).toBeLessThan(limit)
      const again = Study.resume()!
      expect(again.origin).toEqual(snapshot(source))
      expect(snapshot(again.game)).toEqual(snapshot(study.game))
      expect(again.start).toBe(1)
      expect(again.game.nodes[2].data.C).toEqual(['🌕 Ouverture ] variante'])
      expect(portableStores(st)).toEqual(archive)
    } finally { vi.unstubAllGlobals() }
  })

  it('saves every cursor with the right tree after consecutive edits, a move, markup, undo and redo', () => {
    const st = db()
    vi.stubGlobal('localStorage', st)
    try {
      const doc = new Study(loadSgf('(;SZ[9];B[cc](;W[dd])(;W[aa]))'))
      const check = () => {
        expect(doc.persist()).toBe(true)
        expect(snapshot(Study.resume()!.game)).toEqual(snapshot(doc.game))
      }
      check()
      doc.game.switchVariation(1); check()
      doc.game.goTo(1); check()
      doc.annotate('A'); check()
      doc.annotate('AB', true); check()
      doc.mark({ tool: 'TR', at: [4, 4] }); check()
      expect(doc.play([4, 6])).toBe('ok'); check()
      doc.step(); check()
      doc.step(); check()
      doc.step(true); check()
      doc.step(true); check()
      doc.returnToStart(); check()
    } finally { vi.unstubAllGlobals() }
  })

  it('refuses a corrupt compact draft or an unknown version without replacing the stored value', () => {
    const s = snapshot(loadSgf('(;SZ[9];B[aa])')), key = 'masame.studyDraft'
    const st = db()
    vi.stubGlobal('localStorage', st)
    try {
      const doc = new Study(loadSgf('(;SZ[13])'))
      const bad = [[-1, '', 0], [1.5, '', 0], [1, [], 0], [0, 'a'], [s.sgf.length, '', 1], ['1', 'b', 0]]
      for (const shared of bad) {
        const raw = JSON.stringify({ v: 2, work: s, source: { cursor: 1, path: [0], shared } })
        st.setItem(key, raw)
        expect(Study.resume()).toBeNull()
        expect(doc.persist()).toBe(false)
        expect(() => portableStores(st)).toThrow()
        expect(st.getItem(key)).toBe(raw)
      }
      const future = JSON.stringify({ v: 3, work: s, source: s })
      st.setItem(key, future)
      expect(doc.persist()).toBe(false)
      expect(st.getItem(key)).toBe(future)
      expect(() => replaceStores(st, { [key]: JSON.stringify({ v: 2, work: s, source: s }) })).toThrow()
      expect(st.getItem(key)).toBe(future)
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
