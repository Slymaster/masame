import { describe, expect, it, vi } from 'vitest'
import { boardSizes, filtered, paged } from '../GamesSheet'
import * as library from '../library'
import type { Entry } from '../library'
import { call } from '../katago'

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
