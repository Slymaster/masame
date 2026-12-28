import { describe, expect, it } from 'vitest'
import { Game, type Vertex } from '../game'
import { loadSgf, saveSgf } from '../sgf'
import { protectGame } from '../ogsSafety'
import { addReview, emptyDeck, keyOf, reviewKey } from '../exercises/deck'
import { type Moment } from '../review'
import { recorded } from './analysis'
import { attempt, defenses, highlights, threats } from './tactics'
import { due, enrich, examples, fresh, grade, prepare, puzzle, remember, suggestion, validCoach } from './progress'
import { checkStores, replaceStores } from '../profile'
import { local, restore, resumeEntry, snapshot } from '../current'

const sample = '(;SZ[9]RU[Japanese]KM[6.5]AB[cc]AW[bc][cb][cd]PL[B]RE[W+6.5];B[hh]C[original](;W[dc])(;W[eg]))'
const moment: Moment = { at: 0, sign: 1, loss: 4, lead: -5, better: [[3, 2]], punish: [[3, 2]], kept: null, lost: null }

describe('local coaching', () => {
  it('shows a defence and a legal reply without changing the SGF, its branches, text or result', () => {
    const g = loadSgf(sample), before = saveSgf(g)
    const [h] = highlights(g, 1)
    expect(h).toMatchObject({ at: 0, sign: 1, kind: 'exposed', answer: [3, 2] })
    const a = g.branch(h.at)
    expect(attempt(a, h.group.anchor, [7, 7])?.reply).toEqual([3, 2])
    expect(attempt(a, h.group.anchor, [3, 2])?.liberties).toHaveLength(3)
    expect(attempt(a, h.group.anchor, [2, 2])).toBeNull()
    expect(highlights(g.branch(0, [[3, 2]]), 1)[0].kind).toBe('saved')
    expect(highlights(g, -1)).toEqual([])
    expect(g.cursor).toBe(2)
    expect(saveSgf(g)).toBe(before)
  })

  it('accepts an extension and a counter-capture of a neighbouring chain', () => {
    const g = new Game({ size: 9, setup: { black: [[2, 2], [0, 2], [1, 1]], white: [[2, 1], [1, 2], [2, 3]] } })
    const [target] = threats(g)
    expect(defenses(g, target)).toEqual(expect.arrayContaining([[3, 2], [1, 3]]))
    expect(attempt(g, [2, 2], [1, 3])?.reply).toBeNull()
  })

  it('does not recommend an illegal ko recapture or suicide', () => {
    const g = new Game({ size: 9, setup: { black: [[0, 1], [1, 0], [2, 1]], white: [[1, 1], [0, 2], [2, 2], [1, 3]] } })
    expect(g.play([1, 2])).toBe('ok')
    expect(attempt(g, [0, 2], [1, 1])).toBeNull()
    const suicide = loadSgf('(;SZ[9]AB[cc]AW[bc][cb][cd][ab][ba])')
    expect(attempt(suicide, [2, 2], [0, 0])).toBeNull()
  })

  it('skips protected copies, edits, and rules the local validator does not know', () => {
    const g = loadSgf(sample), [h] = highlights(g, 1)
    protectGame(g, 42)
    expect(highlights(g, 1)).toEqual([])
    expect(puzzle(g, h)).toBeNull()
    expect(recorded(g, 1, { leads: [2], key: reviewKey(g), moments: [moment] })).toBeUndefined()
    expect(highlights(loadSgf(sample.replace('Japanese', 'Custom')), 1)).toEqual([])
    expect(highlights(loadSgf(sample.replace(';B[hh]', ';AE[cc];B[hh]')), 1)).toEqual([])
  })

  it('retains a single identity across later engine analysis with its prior schedule and distinct rules', () => {
    const g = loadSgf(sample), p = puzzle(g, highlights(g, 1)[0], 'ai-one')!
    const key = keyOf(p)
    let data = remember(fresh(), [p, p])
    data = grade(data, p, true, true, 1, 2000)
    const d = addReview(emptyDeck(), g, [moment], [], 0, 3000)
    const next = enrich(d, data)
    expect(Object.keys(next.items)).toEqual([key])
    expect(next.cards[key]).toEqual(data.positions[0].card)
    expect(remember(data, [p])).toBe(data)
    expect(due(data, next, 3001).map(keyOf)).not.toContain(key)
    expect(prepare(p)?.game.board.signMap).toEqual(g.boards[0].signMap)
    expect(keyOf({ ...p, rules: 'AGA' })).not.toBe(key)
    expect(data.attempts[0].assisted).toBe(true)
    expect(data.positions[0].source).toBe('ai-one')
  })

  it('suggests, never forces, less help after independent first tries in two sessions', () => {
    const ps = examples()
    expect(ps.every(x => prepare(x))).toBe(true)
    let d = fresh()
    for (let i = 0; i < 5; i++) d = grade(d, ps[i], true, i === 3, 1, i)
    expect(suggestion(d)).toBeUndefined()
    d = grade(d, ps[5], true, false, 2, 500)
    expect(suggestion(d)).toBe('intermediate')
    expect(d.mode).toBe('beginner')
    expect(suggestion({ ...d, quiet: 5 })).toBeUndefined()
    expect(suggestion({ ...d, mode: 'off' })).toBeUndefined()
    for (let i = 0; i < 3; i++) d = grade(d, ps[i], false, false, 3, 999)
    expect(suggestion({ ...d, mode: 'advanced' })).toBe('intermediate')
  })

  it('keeps gaps, matches the exact line, validates saved continuations and separates camps', () => {
    const g = loadSgf(sample)
    const raw = { leads: [-1, null, 2.5], moments: [moment], key: reviewKey(g), v: 2 as const, side: 1 as const }
    const r = recorded(g, 1, raw)!
    expect(r.leads).toEqual([-1, undefined, 2.5])
    expect(r.lines[0].better).toEqual([[3, 2]])
    expect(r.partial).toBe(true)
    expect(recorded(g, 1, { ...raw, key: 'wrong' })).toBeUndefined()
    expect(recorded(g, -1, raw)?.lines).toEqual([])
    expect(recorded(g, 1, { ...raw, moments: [{ ...moment, better: [[9, 9]] }] })?.lines).toEqual([])
    expect(recorded(g, 1, { leads: [-1], moments: [] })).toBeUndefined()
    expect(recorded(g, 1, { leads: [-1], moments: [] }, true)?.partial).toBe(true)
  })

  it('validates portable profiles and drops coach data when restoring a 1.1 archive', () => {
    const d = grade(fresh(), examples()[0], true, false, 1, 1000)
    expect(validCoach(d)).toBe(true)
    const m = new Map<string, string>()
    const st = { setItem: (k: string, v: string) => { m.set(k, v) }, getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => { m.delete(k) } }
    replaceStores(st, { 'masame.coach': JSON.stringify(d) })
    expect(JSON.parse(m.get('masame.coach')!)).toEqual(d)
    expect(() => checkStores({ 'masame.coach': JSON.stringify({ ...d, positions: [{ ...d.positions[0], anchor: [0, 99] }] }) })).toThrow()
    replaceStores(st, { 'masame.journal': '[]' })
    expect(m.has('masame.coach')).toBe(false)
  })

  it('preserves the starter through a checkpoint and a library reopen, without assigning ranks or clocks', () => {
    const game = local(new Game({ size: 9, playerWhite: 'Initiation' }))
    game.play([4, 4] as Vertex)
    const bot = { sign: -1 as const, rank: '', initiation: true as const }
    const { entry, current, sgf } = snapshot('ai-one', { game, bot, myRank: '8k', clock: null }, 100)
    expect(entry.initiation).toBe(true)
    expect([entry.black.rank, entry.white.rank]).toEqual(['', ''])
    expect(restore(current!, sgf)).toMatchObject({ bot, clock: null })
    expect(resumeEntry(entry, loadSgf(sgf))?.bot).toEqual(bot)
    expect(resumeEntry({ ...entry, resume: undefined }, loadSgf(sgf))?.bot).toEqual(bot)
    expect(restore({ ...current!, bot: { sign: -1, rank: '5k' } }, sgf).bot).toEqual({ sign: -1, rank: '5k' })
  })
})
