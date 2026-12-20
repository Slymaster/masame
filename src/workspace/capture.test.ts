import { describe, expect, it } from 'vitest'
import { saveSgf, loadSgf } from '../sgf'
import { Capture } from './capture'
import { FirstSteps, instructions, lessonTitles, STEPS } from './firstSteps'

describe('first capture', () => {
  it('lets the learner win with hints, without playing for them or lending the lesson board to a game', () => {
    const round = new Capture()
    expect(round.game.info.size).toBe(5)
    expect(round.game.info.komi).toBe(0)
    expect(round.play(null)).toBe(false)
    const turns = []
    while (!round.done && turns.length < 14) {
      turns.push(saveSgf(round.game))
      expect(round.game.toPlay).toBe(1)
      expect(round.marks).toHaveLength(0)
      round.hint = true
      expect(round.marks).toHaveLength(1)
      const v = round.marks[0].v
      expect(saveSgf(round.game)).toBe(turns.at(-1))
      expect(round.play(v)).toBe(true)
    }
    expect(round.winner).toBe(1)
    expect(round.game.lastMove?.sign).toBe(1)
    expect(round.play([4,4])).toBe(false)
    expect(loadSgf(saveSgf(round.game)).info.rules).toBe('Capture Go')
    while (turns.length) {
      round.undo()
      expect(saveSgf(round.game)).toBe(turns.pop())
      expect(round.done).toBe(false)
    }
  })
  it('explains occupied points without consuming a turn and can take back a loss', () => {
    const round = new Capture()
    expect(round.play([0,0])).toBe(true)
    expect(round.play([0,0])).toBe(false)
    expect(round.refusal).toBe('occupied')
    expect(round.game.cursor).toBe(2)
    expect(round.play([4,4])).toBe(true)
    expect(round.winner).toBe(-1)
    round.undo()
    expect(round.game.cursor).toBe(2)
    expect(round.winner).toBe(0)
    expect(round.game.board.get([0,0])).toBe(1)
  })
  it('has all lessons in both new languages', () => {
    for (const l of ['es', 'pt'] as const) for (let i = 0; i <= STEPS; i++) {
      const guide = new FirstSteps(i)
      expect(lessonTitles(l)[i]).toBeTruthy()
      for (const done of [true, false]) {
        guide.done = done
        expect(instructions(l, guide).text).not.toEqual(instructions('en', guide).text)
      }
    }
  })
})
