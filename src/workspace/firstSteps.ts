import { readPortable, writePortable } from '../profileSave'
import { Game, type Vertex } from '../game'
import { noDead, score } from '../scoring'

export const STEPS = 6
const key = 'masame.firstSteps'
export const progress = () => {
  try { const n = Number(readPortable(localStorage, key)); return Number.isInteger(n) && n >= 0 && n <= STEPS ? n : 0 }
  catch { return 0 }
}
export function remember(step: number) {
  try { writePortable(localStorage, key, String(Math.max(progress(), step))) } catch { /* optional bookmark */ }
}

const column = (x: number): Vertex[] => Array.from({ length: 9 }, (_, y) => [x, y])
const adjacent: Vertex[] = [[2, 5], [4, 5], [3, 6]]
const target: Vertex = [3, 5]
const sequence: Vertex[] = [[2, 5], [3, 5], [3, 6], [6, 6], [4, 5], [5, 2], [3, 4]]
export function lessonBoard(step: number): Game {
  const board = (black: Vertex[], white: Vertex[]) => new Game({ size: 9, setup: { black, white }, rules: 'Japanese' })
  if (step === 1) return board(adjacent.slice(0, 2), [target])
  if (step === 2) return board(adjacent, [target])
  if (step === 3) return board([target], adjacent)
  if (step === 4) {
    const g = board([[1, 0], [0, 1], [1, 2]], [[2, 0], [3, 1], [2, 2], [1, 1]])
    g.play([2, 1])
    return g
  }
  if (step === 5) return board(column(2), column(6))
  return board([], [])
}

const same = (a: Vertex | null, b: Vertex) => !!a && a[0] === b[0] && a[1] === b[1]
export class FirstSteps {
  game: Game
  found: Vertex[] = []
  done = false
  correction = false
  constructor(public step: number) { this.game = lessonBoard(step) }
  get total() {
    const map = this.game.board.signMap
    return score(map, noDead(map), { black: 0, white: 0 }, this.game.info.komi)
  }
  get hints(): Vertex[] {
    if (this.done || this.step === 5) return []
    if (this.step === STEPS) return [sequence[this.game.cursor]]
    return this.step === 0 ? [target] : this.step === 1 ? this.found : this.step === 4 ? [[1, 1]] : [[3, 4]]
  }
  try(v: Vertex | null) {
    if (this.done) return false
    const g = this.game
    switch (this.step) {
      case 1:
        if (!v || this.found.some(p => same(v, p)) || !g.board.getLiberties(target).some(p => same(v, p))) return false
        this.found.push(v)
        this.done = this.found.length === 2
        return true
      case 4:
        // The refusal, not an illegal recapture, completes this gesture.
        this.done = same(v, [1, 1]) && g.play(v) === 'ko'
        return this.done
      case 5:
        if (v || g.ended) return false
        g.play(null); g.play(null)
        return true
      case STEPS:
        if (!same(v, sequence[g.cursor]) || g.play(v) !== 'ok') return false
        if (g.cursor < sequence.length) g.play(sequence[g.cursor])
        this.done = g.cursor === sequence.length
        return true
      default:
        this.done = same(v, this.hints[0]) && g.play(v) === 'ok'
        return this.done
    }
  }
  count(n: number) {
    if (this.step !== 5 || !this.game.ended) return
    this.correction = true
    this.done = n === this.total.black.territory
  }
}

export function instructions(fr: boolean, g: FirstSteps) {
  const lesson = (fr ? [
    ['La première pierre', 'Noir commence. Posez une pierre sur le point A, au croisement de deux lignes.', 'La pierre reste sur cette intersection. C’est à Blanc de jouer.'],
    ['Les libertés', 'Touchez les deux points vides voisins de la pierre blanche en D4. Les diagonales ne comptent pas.', 'D5 et D3 sont ses deux libertés. Des pierres reliées partagent leurs libertés.'],
    ['Capturer', 'Blanc n’a plus qu’une liberté en D5. Fermez-la.', 'La pierre blanche est retirée du goban. Noir a fait un prisonnier.'],
    ['Sortir de l’atari', 'Noir en D4 va être pris. Prolongez en D5 pour sortir de l’atari.', 'Les deux pierres noires ont maintenant trois libertés.'],
    ['Le ko', 'Noir vient de capturer en C8. Essayez de reprendre tout de suite en B8 avec Blanc.', 'Reprise interdite. Elle rétablirait la position précédente. Blanc doit jouer ailleurs avant de pouvoir reprendre.'],
    ['Passer et compter', 'Dans cet exemple, les deux murs sont vivants. Passez. Blanc passera aussi.', 'Chaque côté entoure 18 points. Les 27 intersections du milieu restent neutres. Avec 6,5 de komi, Blanc gagne de 6,5 points.'],
    ['Une partie guidée', 'Jouez les noirs aux points indiqués. Blanc répond. Observez les libertés de D4.', 'D5 capture D4. Vous pouvez maintenant commencer votre propre partie sur un petit goban.'],
  ] : [
    ['Your first stone', 'Black starts. Place a stone at A, where two lines meet.', 'The stone stays here. Now it is White’s turn.'],
    ['Liberties', 'Select both empty points next to the white stone at D4. Diagonals do not count.', 'D5 and D3 are its two liberties. Connected stones share their liberties.'],
    ['Capture', 'White has just one liberty, D5. Fill it.', 'The white stone leaves the board. Black has one prisoner.'],
    ['Escape atari', 'Black at D4 is about to be captured. Extend to D5 to escape atari.', 'The two black stones now share three liberties.'],
    ['Ko', 'Black just captured at C8. Try to recapture immediately at B8 as White.', 'Recapture is forbidden. It would repeat the previous position. White must play elsewhere first.'],
    ['Pass and count', 'Assume both walls are alive. Pass. White will pass too.', 'Each side surrounds 18 points. The middle 27 points are neutral. White wins by 6.5 with komi.'],
    ['A guided game', 'Play Black on the marked points. White replies. Watch the liberties of D4.', 'D5 captures D4. You can now start a small-board game of your own.'],
  ])[g.step]
  return { title: lesson[0], text: g.done ? lesson[2] : g.step === 5 && g.game.ended
    ? fr ? 'Combien de points vides Noir entoure-t-il à gauche ?' : 'How many empty points does Black enclose on the left?' : lesson[1] }
}
