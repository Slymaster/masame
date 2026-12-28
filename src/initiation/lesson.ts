import { Game, type Vertex } from '../game'
import { gtp } from '../katago'
import { noDead, score } from '../scoring'

// A composed lesson. Black may choose the order of the opening, the two
// threats and the two ends of the wall. White's replies are scripted. Every
// position is reached by ordinary moves, including the two captured stones.
const route = [
  [['E5', 'E7'], 'F5'], [['E5', 'E7'], 'D5'],
  [['D6'], 'E4'], [['E6'], 'F7'], [['D4'], 'F3'],
  [['C5', 'E3'], 'F8'], [['C5', 'E3'], 'F2'],
  [['F4'], 'G4'], [['E4'], 'F6'],
  [['E8', 'E2'], 'G3'], [['E9', 'E1'], 'F9'],
  [['E8', 'E2'], 'G5'], [['E9', 'E1'], 'F1'],
] as const

export const passStep = route.length
export const startLesson = () => new Game({ size: 9, komi: 6.5, rules: 'Japanese' })

/** Answers lead to the next teaching position. A different move may be legal
 * and useful in a free game. Never grade it as a mistake from this book. */
export function choices(game: Game): string[] {
  const turn = game.cursor / 2
  if (turn >= passStep) return []
  const [points] = route[turn]
  return points.filter(p => !game.board.get(game.board.parseVertex(p)) &&
    (turn !== 10 || !!game.board.get(game.board.parseVertex(p === 'E9' ? 'E8' : 'E2'))))
}

export type Feedback = 'occupied' | 'suicide' | 'elsewhere' | 'early' | 'settled' | 'lostE5' | 'lostF4'
export interface Attempt {
  game: Game
  feedback?: Feedback
  preview?: Game
}

/** A wrong turn never writes into the teaching line. For the atari examples,
 * show the actual capture on a separate branch before offering a retry. */
export function attempt(game: Game, point: Vertex | null): Attempt {
  if (game.ended) return { game }
  const step = game.cursor / 2
  if (point === null && step < passStep) return { game, feedback: 'early' }
  const trial = game.branch(game.cursor)
  const played = trial.play(point)
  if (played !== 'ok') return { game, feedback: played === 'occupied' ? 'occupied' : 'suicide' }
  if (point && step === passStep) return { game, feedback: 'settled' }
  if (point && !choices(game).includes(gtp(point, 9))) {
    const save = step === 3 ? ['E5', 'E6'] : step === 8 ? ['F4', 'E4'] : null
    if (save && trial.play(game.board.parseVertex(save[1])) === 'ok' && !trial.board.get(game.board.parseVertex(save[0]))) {
      return { game, preview: trial, feedback: step === 3 ? 'lostE5' : 'lostF4' }
    }
    return { game, feedback: 'elsewhere' }
  }
  const reply = point ? game.board.parseVertex(route[step][1]) : null
  if (trial.play(reply) !== 'ok') throw new Error('Invalid 9×9 lesson reply')
  return { game: trial }
}

/** Only on the final position of this lesson, where all remaining stones live. */
export function lessonScore(game: Game) {
  const { board } = game
  return score(board.signMap, noDead(board.signMap), {
    black: board.getCaptures(1), white: board.getCaptures(-1),
  }, game.info.komi)
}
