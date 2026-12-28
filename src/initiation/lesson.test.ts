import { describe, expect, it } from 'vitest'
import { saveSgf } from '../sgf'
import { attempt, choices, lessonScore, passStep, startLesson } from './lesson'

describe('guided 9×9 game', () => {
  it('reaches the same count through every opening, capture and closing order', () => {
    const paths = new Set<string>()
    for (let mask = 0; mask < 8; mask++) {
      let game = startLesson(), branch = 0
      expect(game.board.isEmpty()).toBe(true)
      for (let i = 0; i < passStep; i++) {
        expect(game.toPlay).toBe(1)
        const points = choices(game)
        const wanted = points[points.length === 1 ? 0 : (mask >> branch++) & 1]
        const next = attempt(game, game.board.parseVertex(wanted))
        expect(next.feedback).toBeUndefined()
        expect(next.game.cursor).toBe(game.cursor + 2)
        expect(next.game.board.isValid()).toBe(true)
        game = next.game
      }
      expect(branch).toBe(3)
      paths.add(saveSgf(game))
      expect(choices(game)).toEqual([])
      expect(attempt(game, [0,0]).feedback).toBe('settled')
      game = attempt(game, null).game
      expect(game.ended).toBe(true)
      const total = lessonScore(game)
      expect(total.black).toEqual({ territory: 33, prisoners: 2, total: 35 })
      expect(total.white).toEqual({ territory: 24, prisoners: 0, total: 30.5 })
      expect(total.lead).toBe(4.5)
      expect(attempt(game, null).game).toBe(game)
      expect(attempt(game.branch(game.cursor - 2), null).game.ended).toBe(true)
    }
    expect(paths.size).toBe(8)
  })

  it('demonstrates both immediate captures on a copy, then accepts a successful retry', () => {
    let game = startLesson()
    for (let i = 0; i < passStep; i++) {
      const original = saveSgf(game), failed = attempt(game, [0,0])
      if (i === 3 || i === 8) {
        const threatened = game.board.parseVertex(i === 3 ? 'E5' : 'F4')
        expect(game.board.getLiberties(threatened)).toHaveLength(1)
        expect(failed.feedback).toBe(i === 3 ? 'lostE5' : 'lostF4')
        expect(failed.preview?.board.get(threatened)).toBe(0)
        expect(failed.game).toBe(game)
      } else {
        expect(failed.feedback).toBe('elsewhere')
      }
      if (i) expect(attempt(game, game.board.parseVertex('E5')).feedback).toBe('occupied')
      expect(attempt(game, null).feedback).toBe('early')
      const next = attempt(game, game.board.parseVertex(choices(game)[0]))
      expect(saveSgf(game)).toBe(original)
      game = next.game
    }
  })
})
