import { describe, expect, it } from 'vitest'
import { Game, type Vertex } from './game'
import { protectGame } from './ogsSafety'
import { loadSgf, saveSgf, sgfGameCount } from './sgf'
import { canSavePosition, positionSgf, type SharedPosition } from './sharedPosition'

function at(g: Game): SharedPosition {
  return { origin: g, stones: g.board.signMap, komi: g.info.komi, rules: g.info.rules, turn: g.toPlay, blocked: false }
}

describe('sharing a position as one SGF setup', () => {
  it('keeps only the stones at the cursor, the turn, the komi and recognized rules', () => {
    const game = loadSgf('(;SZ[9]KM[7.5]RU[Chinese Rules]PB[Sora]PW[Yuki]RE[W+R]PC[Club]DT[2025-01-04]GN[A title]X[secret]' +
      'AB[ff]AW[gg]PL[W];W[dd]C[notes]TR[dd](;B[bb])(;B[cc]))(;SZ[13]GN[Second game];B[aa])')
    game.goTo(1)
    const before = saveSgf(game), text = positionSgf(at(game))!
    const copy = loadSgf(text)
    expect(sgfGameCount(copy)).toBe(1)
    expect(copy.board.signMap).toEqual(game.board.signMap)
    expect(copy.toPlay).toBe(1)
    expect(copy.info).toMatchObject({ komi: 7.5, rules: 'chinese', playerBlack: '', playerWhite: '' })
    expect(copy.moves).toHaveLength(0)
    expect(text).not.toMatch(/notes|secret|Sora|Yuki|Club|2025|title|Second|TR\[|RE\[|[BW]\[bb\]/)
    expect(Object.keys(copy.root.data).sort()).toEqual(['AB', 'AP', 'AW', 'CA', 'FF', 'GM', 'KM', 'PL', 'RU', 'SZ'])
    expect(game.cursor).toBe(1)
    expect(saveSgf(game)).toBe(before)
    expect(sgfGameCount(game)).toBe(2)
  })

  it('preserves White to play after a capture without inventing prisoners, history or a ruleset', () => {
    const game = new Game({ size: 9, komi: -2.5, rules: 'Club address, private text' })
    const sequence: (Vertex | null)[] = [[0, 0], [1, 0], [2, 0], null, [1, 1]]
    for (const v of sequence) expect(game.play(v)).toBe('ok')
    expect(game.board.getCaptures(1)).toBe(1)
    const text = positionSgf(at(game))!
    const copy = loadSgf(text)
    expect(copy.board.signMap).toEqual(game.board.signMap)
    expect(copy.board.getCaptures(1)).toBe(0)
    expect(copy.toPlay).toBe(-1)
    expect(copy.info.komi).toBe(-2.5)
    expect(text).not.toMatch(/RU\[|Club|private/)
  })

  it('refuses a missing origin, an empty board, a blocked session or a later OGS protection', () => {
    const game = new Game({ size: 9 })
    expect(positionSgf(at(game))).toBeNull()
    game.play([0, 0])
    const data = at(game)
    expect(canSavePosition(data)).toBe(true)
    expect(positionSgf({ ...data, origin: null })).toBeNull()
    expect(positionSgf({ ...data, origin: 'example', blocked: true })).toBeNull()
    expect(positionSgf({ ...data, turn: 0 })).toBeNull()
    protectGame(game, 42)
    expect(positionSgf(data)).toBeNull()
    expect(saveSgf(game)).toContain('XMOGSLIVE[42]')
  })

  it.each(['XMOGSLIVE[?]', 'PC[OGS]', 'PC[https://online-go.com/game/44]'])('keeps the guard for %s', property => {
    const g = loadSgf(`(;SZ[9]${property};B[dd])`)
    g.goTo(1)
    expect(canSavePosition(at(g))).toBe(false)
    expect(positionSgf(at(g))).toBeNull()
  })
})
