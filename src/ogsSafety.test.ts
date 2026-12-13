import { beforeAll, afterEach, describe, expect, it, vi } from 'vitest'
import { Game } from './game'
import { loadSgf, saveSgf } from './sgf'
import { analyze, blockAssistance, parseAnalysis, positionQuery } from './katago'
import { assistanceTicket, confirmFinished, protectedSource, protectGame, setAssistanceBlocked } from './ogsSafety'
import { eligible, enqueue, loadQueue, newAuto, runJob, type Job } from './exercises/autoReview'
import { restore } from './current'
import { apply, prepareProtocol } from './ogs'
import fixture from './ogs.fixture.json'

beforeAll(async () => { await prepareProtocol() })

const invoke = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke }))
afterEach(() => { setAssistanceBlocked(false); invoke.mockReset(); vi.unstubAllGlobals() })

describe('fair play', () => {
  it('retains the source across branches, SGF, edited results and a saved review queue', async () => {
    const live = apply(null, ['gamedata', fixture.live.gamedata], 1002)!
    const branch = live.game.branch(34)
    branch.info.result = 'B+R'
    const copy = loadSgf(saveSgf(branch))
    for (const g of [live.game, branch, copy]) {
      expect(protectedSource(g)).toBe(1)
      expect(positionQuery(g)).toMatchObject({ _masameLive: true })
      expect(eligible(g, 1)).toBe(false)
      await expect(analyze(g, { _masameLive: false })).rejects.toThrow()
    }
    expect(loadQueue({ getItem: () => JSON.stringify([{ sgf: saveSgf(copy), k: 'k', side: 1, t: 1 }]), setItem() {} })).toEqual([])
    expect(confirmFinished(copy, 2)).toBe(false)
    expect(confirmFinished(copy, 1)).toBe(true)
    expect(protectedSource(copy)).toBeNull()
    expect(protectedSource(branch)).toBe(1)
    expect(invoke).not.toHaveBeenCalled()
  })
  it('waits for a terminal snapshot, including spectators, pauses and stone removal', () => {
    const s = apply(null, ['gamedata', fixture.live.gamedata])!
    expect(s.me).toBe(0)
    for (const phase of ['stone removal', 'play', 'finished']) {
      expect(protectedSource(apply(s, ['phase', phase])!.game)).toBe(1)
    }
    expect(protectedSource(apply(null, ['gamedata', fixture.finished])!.game)).toBeNull()
    expect(protectedSource(apply(s, ['removed_stones_accepted', { phase: 'finished', stones: '', winner: 1001, outcome: '1.5 points' }])!.game)).toBeNull()
  })
  it('fails closed for malformed provenance and old unfinished OGS SGF without affecting independent studies', () => {
    for (const tag of ['XMOGSLIVE[?]', 'XMOGSLIVE[1][2]', 'XMOGSLIVE[-1]', 'PC[OGS]']) {
      const g = loadSgf('(;SZ[9]' + tag + ';B[cc])')
      expect(protectedSource(g)).toBe(0)
      expect(confirmFinished(g, 0)).toBe(false)
      expect(() => assistanceTicket(g)).toThrow()
    }
    expect(protectedSource(loadSgf('(;PC[OGS: https://online-go.com/game/144];B[aa])'))).toBe(144)
    expect(protectedSource(loadSgf(fixture.finishedSgf))).toBeNull()
    expect(protectedSource(loadSgf('(;SZ[9]PC[Tokyo];B[aa])'))).toBeNull()
  })
  it('keeps a restored current game and an unfinished legacy OGS job out of the cache', async () => {
    const live = apply(null, ['gamedata', fixture.live.gamedata], 1002)!
    const reopened = restore({ id: 'two-test', cursor: 12, bot: null, handicap: 0, clock: null }, saveSgf(live.game))
    expect(protectedSource(reopened.game)).toBe(1)
    expect(() => assistanceTicket(reopened.game.branch(8))).toThrow()
    const local = loadSgf(saveSgf(live.game).replace('XMOGSLIVE[1]', ''))
    expect(protectedSource(local)).toBeNull() // older client, just the id in the library
    const j: Job = { k: 'same-position', id: 'ogs-1', side: 1, t: 1, sgf: saveSgf(local) }
    const a = newAuto([j]), ask = vi.fn(), add = vi.fn(), rank = vi.fn()
    a.read.set(j.k, { moments: [], facts: [] })
    expect(loadQueue({ getItem: () => JSON.stringify([j]), setItem() {} })).toEqual([])
    expect(enqueue(newAuto([]), local, 1, 1, { id: j.id })).toEqual([])
    expect(await runJob(a, j, ask, () => true, vi.fn(), add, rank)).toBe('paused')
    expect(a.queue).toHaveLength(0)
    expect(ask).not.toHaveBeenCalled(); expect(add).not.toHaveBeenCalled(); expect(rank).not.toHaveBeenCalled()
    for (const re of ['?', 'B+?', 'W+unknown']) {
      expect(protectedSource(loadSgf('(;PC[OGS]RE[' + re + '];B[aa])'))).toBe(0)
    }
  })
  it('pauses a fully cached review without credit or failure while assistance is locked', async () => {
    const j: Job = { k: 'local', side: 1, t: 1, sgf: '(;SZ[9]RE[B+R];B[aa])' }
    const a = newAuto([j]), ask = vi.fn(), add = vi.fn()
    a.read.set(j.k, { moments: [], facts: [] })
    setAssistanceBlocked(true)
    expect(await runJob(a, j, ask, () => true, vi.fn(), add)).toBe('paused')
    expect(a.queue).toEqual([j]); expect(a.fails.size).toBe(0)
    setAssistanceBlocked(false)
    await expect(runJob(a, j, ask, () => true, vi.fn(), add)).resolves.toEqual({ moments: [], facts: [] })
    expect(ask).not.toHaveBeenCalled(); expect(add).not.toHaveBeenCalled()
  })
  it('initialises the native guard again on a webview reload and awaits it before analyzing', async () => {
    vi.stubGlobal('window', { __TAURI_INTERNALS__: {} })
    vi.resetModules()
    const app = await import('./katago')
    let release!: () => void
    invoke.mockImplementation((name: string) => name === 'ogs_assistance' ? new Promise<void>(r => { release = r }) :
      { rootInfo: { winrate: 0.5, scoreLead: 2 } })
    app.blockAssistance(false)
    app.blockAssistance(false) // StrictMode
    const pending = app.analyze(new Game({ size: 9 }), {})
    await vi.waitFor(() => expect(release).toBeDefined())
    expect(invoke.mock.calls).toEqual([['ogs_assistance', { blocked: false }]])
    release()
    await expect(pending).resolves.toMatchObject({ scoreLead: 2 })
    expect(invoke.mock.calls.map(c => c[0])).toEqual(['ogs_assistance', 'engine_analyze'])
  })
  it('retries a failed native unlock before sending any engine command', async () => {
    vi.stubGlobal('window', { __TAURI_INTERNALS__: {} })
    let failure = true
    invoke.mockImplementation(async (cmd: string, args: { blocked?: boolean }) => {
      if (cmd === 'ogs_assistance' && !args.blocked && failure) { failure = false; throw new Error('ipc interrupted') }
      return { rootInfo: { winrate: 0.5, scoreLead: -1 } }
    })
    blockAssistance(true); blockAssistance(false)
    await expect(analyze(new Game({ size: 9 }), {})).resolves.toMatchObject({ scoreLead: -1 })
    expect(invoke.mock.calls.map(c => c[0])).toEqual(['ogs_assistance', 'ogs_assistance', 'ogs_assistance', 'engine_analyze'])
  })
  it('invalidates replies already in flight, even after reopening an unrelated local game', async () => {
    vi.stubGlobal('window', { __TAURI_INTERNALS__: {} })
    let finish!: (raw: object) => void
    invoke.mockImplementation((name: string) => name === 'engine_analyze' ? new Promise(resolve => { finish = resolve }) : undefined)
    const g = new Game({ size: 9 })
    const work = analyze(g, {})
    await vi.waitFor(() => expect(finish).toBeDefined())
    blockAssistance(true)
    await expect(analyze(g, {})).rejects.toThrow()
    blockAssistance(false)
    finish({ rootInfo: { winrate: 0.5, scoreLead: -3 } })
    await expect(work).rejects.toThrow()
    await vi.waitFor(() => expect(invoke.mock.calls.filter(x => x[0] === 'ogs_assistance').map(x => x[1])).toEqual([{ blocked: true }, { blocked: false }]))
    expect(invoke.mock.calls.filter(x => x[0] === 'engine_analyze')).toHaveLength(1)
    protectGame(g)
    expect(() => assistanceTicket(g)).toThrow()
  })
  it('reports root visits directly and omits invalid counts', () => {
    const read = (visits: unknown) => parseAnalysis({ rootInfo: { winrate: 0.5, scoreLead: 0, visits } }, 9).rootVisits
    expect(read(60)).toBe(60)
    for (const v of [null, undefined, '60', -1, 1.5, Infinity]) expect(read(v)).toBeUndefined()
  })
})
