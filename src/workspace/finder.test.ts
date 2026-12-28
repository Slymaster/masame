import { describe, expect, it, vi } from 'vitest'
import { loadSgf } from '../sgf'
import { findDestinations, type Actions } from './finder'

describe('local destinations', () => {
  const actions: Actions = { free: vi.fn(), silent: vi.fn(), updates: vi.fn(), models: vi.fn(), studio: vi.fn(), fixed: vi.fn() }
  const ids = (q: string, fr = true) => findDestinations(q, actions, null, fr ? 'fr' : 'en').map(m => m.id)
  it('recalls both names for the camera across languages, accents, case and full-width text', () => {
    expect(ids('  CAMEra   libre ')).toEqual(['free'])
    expect(ids('caméra')[0]).toBe('free')
    expect(ids('ＣＯＮＴＥＭＰＬＡＴＩＯＮ')).toEqual(['free', 'silent'])
    expect(ids('free camera')).toEqual(['free'])
    expect(ids('caméra libre', false)).toEqual(['free'])
    expect(ids('mise a jour')).toEqual(['updates'])
    expect(ids('download offline')).toEqual(['models'])
    expect(ids('3D fixe')).toEqual(['fixed'])
  })
  it('finds the offline practice by name in every language', () => {
    const capture = vi.fn()
    for (const q of ['5x5', 'premiere capture', 'first capture', 'primera captura', 'primeira captura']) {
      expect(findDestinations(q, { capture }, null, 'pt')[0]).toMatchObject({ id: 'capture', title: 'Primeira captura' })
    }
    expect(findDestinations('吃子', { capture }, null, 'zh')[0]).toMatchObject({ id: 'capture', title: '初次提子' })
    expect(findDestinations('收藏', { games: vi.fn() }, null, 'zh')[0]).toMatchObject({ id: 'games', title: '我的棋谱' })
    expect(capture).not.toHaveBeenCalled()
  })
  it('locates Study from the group-reading vocabulary without starting a session', () => {
    const study = vi.fn()
    for (const q of ['libertés', 'liberties', 'atari']) {
      expect(findDestinations(q, { study }, null, 'fr').map(r => r.id)).toEqual(['study'])
    }
    expect(study).not.toHaveBeenCalled()
  })
  it('locates the sharing sheet for an isolated SGF in both languages', () => {
    const share = vi.fn()
    for (const query of ['position seule', 'sans noms', 'position only', 'without names']) {
      expect(findDestinations(query, { share }, null, 'fr').map(r => r.id)).toEqual(['share'])
    }
    expect(share).not.toHaveBeenCalled()
  })
  it('locates the panel on either side without changing any preference', () => {
    const layout = vi.fn()
    for (const query of ['panneau à gauche', 'côté droit', 'right panel', 'left side', 'disposition']) {
      expect(findDestinations(query, { layout }, null, 'en').map(m => m.id)).toEqual(['layout'])
    }
    expect(layout).not.toHaveBeenCalled()
  })
  it('does not reveal missing actions or run any command while filtering', () => {
    expect(ids('comparer')).toEqual([])
    expect(ids('26')).toEqual([])
    expect(ids('D5')).toEqual([])
    expect(ids('')).toHaveLength(6)
    Object.values(actions).forEach(action => expect(action).not.toHaveBeenCalled())
  })
})

describe('finding a move on the current line', () => {
  const make = () => {
    const game = loadSgf('(;SZ[9];B[ih];C[comment];W[];AE[ih]PL[B];B[cb];W[ih])')
    const go = vi.fn()
    const find = (q: string, fr = true) => findDestinations(q, {}, { game, go }, fr ? 'fr' : 'en')
    return { game, go, find }
  }
  it('uses move numbers as on the timeline, ignoring setup nodes but counting passes', () => {
    const { go, find } = make()
    expect(find('0')[0].title).toBe('Position initiale')
    find('0')[0].run()
    expect(go).toHaveBeenLastCalledWith(0)
    expect(find('coup 2')[0].section).toBe('Blanc · passe')
    find('#2')[0].run()
    expect(go).toHaveBeenLastCalledWith(3)
    expect(find('move 3', false)[0]).toMatchObject({ title: 'Move 3', section: 'Black · C8' })
    find('３')[0].run()
    expect(go).toHaveBeenLastCalledWith(5)
    expect(find('5')).toEqual([])
    expect(find('9'.repeat(85))).toEqual([])
  })
  it('keeps every occurrence of a point after removal, skips I and shows the right color', () => {
    const { game, go, find } = make()
    const cursor = game.cursor
    const rows = find(' j 2 ')
    expect(rows.map(r => [r.title, r.section, r.stone])).toEqual([['Coup 1', 'Noir · J2', 1], ['Coup 4', 'Blanc · J2', -1]])
    expect(find('I2')).toEqual([])
    expect(find('A0')).toEqual([])
    expect(game.cursor).toBe(cursor)
    expect(go).not.toHaveBeenCalled()
    rows[1].run()
    expect(go).toHaveBeenCalledExactlyOnceWith(6)
  })
  it('previews notes at their own SGF node and passes at their real move number', () => {
    const { go, find } = make()
    expect(find('notes')).toMatchObject([{ title: 'Coup 1', at: 2, section: 'Position' }])
    expect(find('passes', false)).toMatchObject([{ title: 'Move 2', at: 3, section: 'White · pass' }])
    expect(find('prises')).toEqual([]) // AE removes a stone without capturing it
    expect(go).not.toHaveBeenCalled()
    find('commentaires')[0].run()
    expect(go).toHaveBeenCalledExactlyOnceWith(2)
  })

  it('filters actual captures on the record, including multi-stone captures and root notes', () => {
    const game = loadSgf('(;SZ[9]AB[bc][cb][cd][db][dd]AW[cc][dc]C[Start];B[ec];W[aa];B[];W[])')
    const go = vi.fn()
    const find = (q: string) => findDestinations(q, {}, { game, go }, 'fr')
    expect(find('notes')[0].at).toBe(0)
    expect(find('prises')).toMatchObject([{ at: 1, stone: 1, section: 'Noir · E7 · 2 prises' }])
    expect(find('captures')).toHaveLength(1)
    expect(find('passes')).toHaveLength(2)
    expect(go).not.toHaveBeenCalled()
  })

  it('searches just the displayed variation, including moves after the cursor', () => {
    const game = loadSgf('(;SZ[9];B[ee](;W[cf])(;W[gg]))')
    const find = (q: string) => findDestinations(q, {}, { game, go: vi.fn() }, 'fr')
    expect(find('c4')).toHaveLength(1)
    expect(find('g3')).toHaveLength(0)
    game.switchVariation(1)
    game.goTo(0)
    expect(find('c4')).toHaveLength(0)
    expect(find('g3')).toHaveLength(1)
    expect(game.cursor).toBe(0)
  })
})
