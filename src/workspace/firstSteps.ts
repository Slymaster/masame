import { readPortable, writePortable } from '../profileSave'
import { Game, type Vertex } from '../game'
import type { Mark } from '../board/BoardView'
import { noDead, score } from '../scoring'

export const STEPS = 6
const key = 'masame.firstSteps'
export const progress = () => {
  try { const n = Number(readPortable(localStorage, key)); return Number.isInteger(n) && n >= 0 && n <= STEPS ? n : 0 }
  catch { return 0 }
}
export function remember(step: number) {
  try { if (step > progress() && step <= STEPS) writePortable(localStorage, key, String(step)) } catch { /* optional bookmark */ }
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
  assisted = false
  before: Game | null = null
  get canCompare() { return this.done && [2, 3, 4, STEPS].includes(this.step) }
  get displayed() { return this.before ?? this.game }

  /** In ko the move being inspected is Black’s capture. White’s attempted recapture never entered the record. */
  compareBefore(on: boolean) {
    this.before = on && this.canCompare ? this.game.branch(this.game.cursor - 1) : null
  }
  get group() {
    if (this.step === 5) return null
    const point: Vertex = this.step !== 4 ? target : this.before ? [1, 1] : [2, 1]
    const board = this.displayed.board, sign = board.signMap[point[1]][point[0]]
    return sign ? { point, sign, liberties: board.getLiberties(point).sort(([x, y], [a, b]) => y - b || x - a) } : null
  }
  get reveal() { return this.done || this.assisted }
  get marks(): Mark[] {
    if (this.reveal || this.step === 1) return (this.group?.liberties ?? []).map((v, i): Mark => ({
      v, label: String(i + 1), tone: this.found.some(f => same(f, v)) ? 'best' : 'ok',
    })).filter(mark => this.reveal || mark.tone === 'best')
    if (this.step === 2 || this.step === 3) return [] // first try without giving away D5
    return this.hints.map(v => ({ v, label: 'A', tone: 'ok' }))
  }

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

const titles = [
  ['La première pierre', 'Les libertés', 'Capturer', 'Sortir de l’atari', 'Le ko', 'Passer et compter', 'Une partie guidée'],
  ['Your first stone', 'Liberties', 'Capture', 'Escape atari', 'Ko', 'Pass and count', 'A guided game'],
]
export const lessonTitles = (fr: boolean) => titles[fr ? 0 : 1]

export function retryHint(fr: boolean, g: FirstSteps, v: Vertex | null) {
  const say = (a: string, b: string) => fr ? a : b
  if (v && g.game.board.signMap[v[1]][v[0]]) return say('Cette intersection est déjà occupée. Cherche un point vide.', 'That point is occupied. Look for an empty one.')
  if (g.step === 1 && g.found.some(p => same(v, p))) return say('Tu as déjà trouvé cette liberté. Cherche-en une autre.', 'You already found this liberty. Find the other one.')
  if (g.step >= 1 && g.step <= 3 && v && Math.abs(v[0] - target[0]) === 1 && Math.abs(v[1] - target[1]) === 1)
    return say('Ce point est en diagonale. Suis une ligne à partir de D4, sur un seul intervalle.', 'That point is diagonal. Follow one grid line one step from D4.')
  switch (g.step) {
    case 1: return say('Cherche les points vides qui touchent directement D4.', 'Find empty points touching D4 along a line.')
    case 2: return say('Blanc est déjà entouré sur trois côtés. Ferme le dernier côté.', 'White is surrounded on three sides. Close the last one.')
    case 3: return say('Relie une pierre noire à D4 en jouant sur sa dernière liberté.', 'Connect to D4 by playing on its last liberty.')
    case 4: return say('Essaie de reprendre en B8, là où la pierre blanche vient de disparaître.', 'Try B8, where the white stone just disappeared.')
    default: return say('Pour cet exercice, joue sur le repère A.', 'For this exercise, play at A.')
  }
}

export function instructions(fr: boolean, g: FirstSteps) {
  const title = lessonTitles(fr)[g.step]
  const text = (a: string, b: string) => ({ title, text: fr ? a : b })
  if (g.before) {
    if (g.step === 4) return text('Avant la prise, Blanc n’a qu’une liberté en C8. Une reprise immédiate en B8 recréerait exactement cette position.',
      'Before the capture, White has only one liberty at C8. Recapturing immediately at B8 would recreate this position.')
    if (g.step === 3) return text('Noir en D4 n’a plus qu’une liberté. Si Blanc joue en D5, la pierre est prise.',
      'Black at D4 has one liberty left. White could capture by playing D5.')
    return text('La dernière liberté de Blanc en D4 est D5. Noir peut la fermer.', 'White at D4 has just one liberty at D5. Black can fill it.')
  }
  if (g.step === 5 && !g.done && g.game.ended)
    return text('Combien de points vides Noir entoure-t-il à gauche ?', 'How many empty points does Black enclose on the left?')
  if (g.step === STEPS && !g.done && g.game.cursor) {
    const left = g.group?.liberties.length
    if (left === 1) return text('Blanc n’a plus qu’une liberté en D5. Termine la capture.', 'White has just one liberty at D5. Finish the capture.')
    return text('Joue en A pour retirer une liberté à la pierre blanche en D4. Blanc répondra ailleurs.', 'Play at A to take a liberty from White at D4. White will reply elsewhere.')
  }
  const lines = (fr ? [
    ['Noir commence. Pose une pierre en A, au croisement de deux lignes.', 'Les quatre points vides numérotés sont les libertés de ta pierre. C’est à Blanc de jouer.'],
    ['Repère les deux libertés de la pierre blanche en D4. Choisis les points vides voisins, le long des lignes.', 'D5 et D3 sont ses deux libertés. Des pierres reliées partagent leurs libertés.'],
    ['Il reste une seule liberté à la pierre blanche en D4. Joue Noir pour la capturer.', 'Noir a fermé la dernière liberté en D5. La pierre blanche quitte le goban. Noir a fait un prisonnier.'],
    ['Une pierre qui n’a plus qu’une liberté est en atari. Joue Noir pour sauver D4.', 'En jouant en D5, Noir relie deux pierres. Le groupe partage maintenant trois libertés.'],
    ['Noir vient de capturer en C8. Avec Blanc, essaie de reprendre tout de suite en B8.', 'La reprise immédiate est interdite. Elle rétablirait la position précédente. Blanc doit d’abord jouer ailleurs.'],
    ['Dans cet exemple, les deux murs sont vivants. Passe ton tour. Blanc passera aussi.', 'Chaque côté entoure 18 points. Les 27 intersections du milieu sont neutres. Blanc gagne grâce aux 6,5 points de compensation, le komi.'],
    ['Joue Noir en A. Blanc répondra en D4. Observe ses libertés au fil des coups.', 'D5 capture la pierre en D4. Tu peux maintenant commencer ta propre partie sur un petit goban.'],
  ] : [
    ['Black starts. Place a stone at A, where two lines meet.', 'The four numbered empty points are your stone’s liberties. Now it is White’s turn.'],
    ['Find both liberties of the white stone at D4. Select the neighbouring empty points along the lines.', 'D5 and D3 are its two liberties. Connected stones share their liberties.'],
    ['White at D4 has just one liberty. Play Black to capture it.', 'Black filled the last liberty at D5. The white stone leaves the board. Black has one prisoner.'],
    ['A stone with only one liberty left is in atari. Play Black to save D4.', 'Playing D5 connects two black stones. The group now shares three liberties.'],
    ['Black just captured at C8. Try to recapture immediately at B8 as White.', 'Immediate recapture is forbidden. It would repeat the previous position. White must play elsewhere first.'],
    ['Assume both walls are alive. Pass. White will pass too.', 'Each side surrounds 18 points. The middle 27 points are neutral. White wins thanks to the 6.5 points of compensation called komi.'],
    ['Play Black at A. White will reply at D4. Watch its liberties change.', 'D5 captures D4. You can now start a small-board game of your own.'],
  ])[g.step]
  return { title, text: lines[g.done ? 1 : 0] }
}
