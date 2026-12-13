import { describe, expect, it, vi } from 'vitest'
import { boardSizes, filtered, paged } from '../GamesSheet'
import * as library from '../library'
import type { Entry } from '../library'
import { call } from '../katago'
import { loadSgf } from '../sgf'
import { canPreview, previewStops, canOpenAt } from './preview'

vi.mock('../katago', async original => ({ ...await original<typeof import('../katago')>(), call: vi.fn() }))

const entry = (id: string, fields: Partial<Entry> = {}): Entry => ({
  id, source: 'file', date: 1, size: 19, handicap: 0, komi: 6.5, me: 0,
  black: { name: 'Camille', rank: '' }, white: { name: 'Ren', rank: '' }, ...fields,
})
const reviewed = { moments: 0 }
const games = [
  entry('a', { source: 'ogs', favorite: true, size: 13, me: 1, review: reviewed }),
  entry('b', { source: 'position', favorite: true, size: 13, review: reviewed }),
  entry('c', { source: 'file', favorite: false, size: 13, review: reviewed, result: '0' }),
  entry('d', { source: 'file', favorite: true, review: reviewed, result: 'B+R' }),
  entry('e', { source: 'two', size: 9 }),
]

describe('desktop game library', () => {
  it('intersects all criteria, including an imported position and a review with no key moments', () => {
    expect(filtered(games, 'file', '  caM ', { favorite: true, size: 13, status: 'reviewed' })).toEqual([games[1]])
    expect(filtered(games, 'ogs', 'cam', { favorite: true })).toEqual([]) // searches the opponent, not the player
    expect(filtered(games, 'ogs', 'REN', { favorite: true, status: 'unfinished' })).toEqual([games[0]])
  })

  it('keeps missing and false bookmarks out of favorites, and draws out of unfinished games', () => {
    expect(filtered(games, 'all', '', { favorite: true }).map(x => x.id)).toEqual(['a', 'b', 'd'])
    expect(filtered(games, 'all', '', { status: 'unfinished' }).map(x => x.id)).toEqual(['a', 'b', 'e'])
    expect(filtered(games, 'all', '', {})).toEqual(games)
  })

  it('finds a title or an opponent across accents without merging distinct Japanese syllables', () => {
    const xs = [entry('a', { title: 'Étude du kō', black: { name: 'Hélène', rank: '' } }),
      entry('b', { title: '囲碁のゼミ' }), entry('c', { title: 'ＡＢＣ１２３' })]
    expect(filtered(xs, 'file', '  ETUDE  DU ko  ')).toEqual([xs[0]])
    expect(filtered(xs, 'file', 'HeleNe')).toEqual([xs[0]])
    expect(filtered(xs, 'all', 'ゼミ')).toEqual([xs[1]])
    expect(filtered(xs, 'all', 'セミ')).toEqual([])
    expect(filtered(xs, 'file', 'abc123')).toEqual([xs[2]])
    expect(filtered(xs, 'file', 'étude', { favorite: true })).toEqual([])
  })

  it('counts passes and folds comments and placements into real moves on the principal variation', () => {
    const g = loadSgf('(;SZ[9]AB[dd];C[Start];B[ab];C[Move];W[](;B[ed];C[End])(;B[fg]))')
    const stops = previewStops(g)
    expect(stops.map(s => s.cursor)).toEqual([1, 3, 4, 6])
    expect(stops.map(s => s.move?.vertex)).toEqual([undefined, [0, 1], null, [4, 3]])
    expect(g.boards[stops[0].cursor].get([3, 3])).toBe(1)
    expect(previewStops(loadSgf('(;SZ[13];AB[ab];AW[gh])'))).toEqual([{ cursor: 2, move: null }])
  })

  it('does not preview an active or uncertain OGS record, or turn a resumable game into a review', () => {
    const online = entry('a', { source: 'ogs', ogsId: 12 })
    expect(canPreview(online, [])).toBe(false)
    expect(canPreview({ ...online, result: '?' }, [])).toBe(false)
    expect(canPreview({ ...online, result: 'B+R' }, [{ id: 12 }])).toBe(false)
    expect(canPreview({ ...online, result: 'B+R' }, [])).toBe(true)
    expect(canPreview(entry('x', { ogsId: 12, result: 'B+R' }), [{ id: 12 }])).toBe(false)
    expect(canOpenAt(entry('x', { source: 'two' }))).toBe(false)
    expect(canOpenAt(entry('x', { source: 'ai' }))).toBe(false)
    expect(canOpenAt(entry('x'))).toBe(true)
    expect(canOpenAt(entry('x', { source: 'two', result: '0' }))).toBe(true)
  })

  it('offers distinct numeric sizes, even imported ones and a selected size after its last game was removed', () => {
    expect(boardSizes([...games, entry('f', { size: 11 })], 7)).toEqual([7, 9, 11, 13, 19])
    expect(boardSizes([])).toEqual([])
  })

  it('filters the full index before paging without changing its order', () => {
    const xs = Array.from({ length: 2 * library.PAGE + 1 }, (_, i) => entry(String(i), { favorite: i % 2 === 0 }))
    const favorites = filtered(xs, 'all', '', { favorite: true })
    expect(paged(favorites, 1).more).toBe(true)
    expect(paged(favorites, 2).rows.at(-1)).toBe(xs.at(-1))
    expect(filtered(xs, 'all', '')).toEqual(xs)
  })

  it('uses index-only writes, rolls back a failed bookmark and retains other fields on retry', async () => {
    const old = entry('x', { review: reviewed, counted: 2 })
    const mock = vi.mocked(call).mockResolvedValueOnce([old]).mockRejectedValueOnce(new Error('library_io')).mockResolvedValue(undefined)
    await library.load()
    const write = library.patch(old.id, { favorite: true })
    expect(library.get()?.[0].favorite).toBe(true)
    await expect(write).rejects.toThrow('library_io')
    expect(library.get()).toEqual([old])
    await library.patch(old.id, { favorite: true })
    await library.patch(old.id, { favorite: false })
    expect(mock.mock.calls.map(([cmd]) => cmd)).toEqual(['library_list', 'library_write', 'library_write', 'library_write'])
    expect(mock).toHaveBeenLastCalledWith('library_write', { id: old.id, sgf: null, entry: { ...old, favorite: false } })
  })
})
