import type { Lang } from '../i18n'
import { localizeInline, ui } from '../i18n/ui'
import { readPortable, writePortable } from '../profileSave'
import { Game, type Vertex } from '../game'
import type { Mark } from '../board/BoardView'
import { noDead, score } from '../scoring'

export const tapHint = () => ui('Touche deux fois le même point pour jouer.', 'Tap the same point twice to play.',
  'Toca dos veces el mismo punto para jugar.', 'Toque duas vezes no mesmo ponto para jogar.', '轻点同一交叉点两次以落子。')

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

const titles = {
  fr: ['La première pierre', 'Les libertés', 'Capturer', 'Sortir de l’atari', 'Le ko', 'Passer et compter', 'Une partie guidée'],
  en: ['Your first stone', 'Liberties', 'Capture', 'Escape atari', 'Ko', 'Pass and count', 'A guided game'],
  ko: ['첫 돌', '활로', '돌 따내기', '단수에서 벗어나기', '패', '한 수 쉬고 계가하기', '안내 대국'],
  ja: ['初めての一手', '呼吸点', '石を取る', 'アタリから逃げる', 'コウ', 'パスと目数の計算', 'ガイド対局'],
  de: ['Dein erster Stein', 'Freiheiten', 'Steine fangen', 'Atari entkommen', 'Ko', 'Passen und zählen', 'Geführte Partie'],
  it: ['La tua prima pietra', 'Libertà', 'Catturare', 'Sfuggi all’atari', 'Ko', 'Passa e conta', 'Partita guidata'],
  es: ['Tu primera piedra', 'Libertades', 'Capturar', 'Escapar del atari', 'Ko', 'Pasar y contar', 'Una partida guiada'],
  pt: ['Sua primeira pedra', 'Liberdades', 'Capturar', 'Escapar do atari', 'Ko', 'Passar e contar', 'Uma partida guiada'],
  zh: ['第一颗棋子', '气', '提子', '逃出打吃', '打劫', '停一手与点数', '引导对局'],
}
export const lessonTitles = (locale: Lang) => titles[locale]

export function retryHint(locale: Lang, g: FirstSteps, v: Vertex | null) {
  if (v && g.game.board.signMap[v[1]][v[0]]) return ui('Cette intersection est déjà occupée. Cherche un point vide.',
    'That point is occupied. Look for an empty one.',
    'Ese punto está ocupado. Busca uno vacío.',
    'Esse ponto está ocupado. Procure um vazio.', '这个交叉点已有棋子。请找一个空点。', locale)
  if (g.step === 1 && g.found.some(p => same(v, p))) return ui('Tu as déjà trouvé cette liberté. Cherche-en une autre.',
    'You already found this liberty. Find the other one.',
    'Ya encontraste esa libertad. Busca la otra.',
    'Você já encontrou essa liberdade. Procure a outra.', '你已经找到了这口气。请找另一口气。', locale)
  if (g.step >= 1 && g.step <= 3 && v && Math.abs(v[0] - target[0]) === 1 && Math.abs(v[1] - target[1]) === 1)
    return ui('Ce point est en diagonale. Suis une ligne à partir de D4, sur un seul intervalle.',
      'That point is diagonal. Follow one grid line one step from D4.',
      'Ese punto está en diagonal. Desde D4 avanza un solo paso por una línea.',
      'Esse ponto fica na diagonal. Partindo de D4, avance um passo por uma linha.', '这个点在斜角上。请沿棋盘线从 D4 移动一格。', locale)
  switch (g.step) {
    case 1: return ui('Cherche les points vides qui touchent directement D4.',
      'Find empty points touching D4 along a line.',
      'Busca los puntos vacíos junto a D4 siguiendo las líneas.',
      'Procure os pontos vazios vizinhos a D4 ao longo das linhas.', '寻找沿棋盘线直接与 D4 相邻的空点。', locale)
    case 2: return ui('Blanc est déjà entouré sur trois côtés. Ferme le dernier côté.',
      'White is surrounded on three sides. Close the last one.',
      'Las blancas ya están rodeadas por tres lados. Cierra el último.',
      'A pedra branca já está cercada de três lados. Feche o último.', '白棋三面已被包围。请堵住最后一面。', locale)
    case 3: return ui('Relie une pierre noire à D4 en jouant sur sa dernière liberté.',
      'Connect to D4 by playing on its last liberty.',
      'Conecta con D4 jugando en su última libertad.',
      'Conecte-se a D4 jogando na última liberdade da pedra.', '下在 D4 的最后一口气上，将黑棋连接起来。', locale)
    case 4: return ui('Essaie de reprendre en B8, là où la pierre blanche vient de disparaître.',
      'Try B8, where the white stone just disappeared.',
      'Prueba en B8, donde acaba de desaparecer la piedra blanca.',
      'Tente B8, onde a pedra branca acabou de desaparecer.', '试着下在 B8，也就是白棋刚被提走的位置。', locale)
    default: return ui('Pour cet exercice, joue sur le repère A.',
      'For this exercise, play at A.',
      'Para este ejercicio, juega en A.',
      'Neste exercício, jogue em A.', '本练习请下在标记 A 处。', locale)
  }
}

export function instructions(locale: Lang, g: FirstSteps) {
  const title = lessonTitles(locale)[g.step]
  if (g.before) {
    if (g.step === 4) return { title, text: ui('Avant la prise, Blanc n’a qu’une liberté en C8. Une reprise immédiate en B8 recréerait exactement cette position.',
      'Before the capture, White has only one liberty at C8. Recapturing immediately at B8 would recreate this position.',
      'Antes de la captura, la piedra blanca solo tiene una libertad en C8. Recapturar de inmediato en B8 repetiría esta posición.',
      'Antes da captura, a pedra branca só tem uma liberdade em C8. Recapturar logo em B8 repetiria esta posição.', '提子前，白棋只在 C8 有一口气。如果立即在 B8 反提，就会完全重现这一局面。', locale) }
    if (g.step === 3) return { title, text: ui('Noir en D4 n’a plus qu’une liberté. Si Blanc joue en D5, la pierre est prise.',
      'Black at D4 has one liberty left. White could capture by playing D5.',
      'A la piedra negra de D4 solo le queda una libertad. Las blancas pueden capturarla en D5.',
      'A pedra preta em D4 só tem uma liberdade. As brancas podem capturá-la em D5.', 'D4 的黑子只剩一口气。如果白棋下在 D5，这颗黑子就会被提走。', locale) }
    return { title, text: ui('La dernière liberté de Blanc en D4 est D5. Noir peut la fermer.',
      'White at D4 has just one liberty at D5. Black can fill it.',
      'La última libertad de la piedra blanca de D4 está en D5. Las negras pueden ocuparla.',
      'A última liberdade da pedra branca em D4 é D5. As pretas podem ocupá-la.', 'D4 白子的最后一口气在 D5，黑棋可以填满它。', locale) }
  }
  if (g.step === 5 && !g.done && g.game.ended)
    return { title, text: ui('Combien de points vides Noir entoure-t-il à gauche ?',
      'How many empty points does Black enclose on the left?',
      '¿Cuántos puntos vacíos rodean las negras a la izquierda?',
      'Quantos pontos vazios as pretas cercam à esquerda?', '黑棋在左侧围住了多少个空点？', locale) }
  if (g.step === STEPS && !g.done && g.game.cursor) {
    const left = g.group?.liberties.length
    if (left === 1) return { title, text: ui('Blanc n’a plus qu’une liberté en D5. Termine la capture.',
      'White has just one liberty at D5. Finish the capture.',
      'A las blancas solo les queda una libertad en D5. Completa la captura.',
      'As brancas só têm uma liberdade em D5. Complete a captura.', '白棋只在 D5 剩下一口气。完成提子吧。', locale) }
    return { title, text: ui('Joue en A pour retirer une liberté à la pierre blanche en D4. Blanc répondra ailleurs.',
      'Play at A to take a liberty from White at D4. White will reply elsewhere.',
      'Juega en A para quitarle una libertad a la piedra blanca de D4. Las blancas responderán en otra zona.',
      'Jogue em A para tirar uma liberdade da pedra branca em D4. As brancas responderão em outro lugar.', '下在 A 处减少 D4 白子的一口气。白棋会应在他处。', locale) }
  }
  const lines = (locale === 'zh' ? [
    ['黑棋先手。在两条线的交叉点 A 处落下一颗棋子。', '带编号的四个空点就是这颗棋子的气。现在轮到白棋。'],
    ['找出 D4 白子的两口气。沿棋盘线选择相邻的空点。', 'D5 和 D3 是它的两口气。相连的棋子共享彼此的气。'],
    ['D4 白子只剩下一口气。用黑棋将它提走。', '黑棋堵住了最后一口气 D5。白子离开棋盘，黑棋提得一子。'],
    ['只剩一口气的棋子处于打吃状态。用黑棋救出 D4。', '下在 D5 连接了两颗黑子。这组棋子现在共享三口气。'],
    ['黑棋刚在 C8 提子。执白试着立即在 B8 反提。', '禁止立即反提，因为那会重复上一个局面。白棋必须先别处落子。'],
    ['假设左右两道墙都是活棋。停一手，白棋也会停一手。', '双方各围得 18 目实空，中间 27 个交叉点为单官。白棋凭借 6.5 目的贴目获胜。'],
    ['执黑下在 A 处。白棋会在 D4 应对。观察它气的变化。', 'D5 提走了 D4 的白子。现在你可以在小棋盘上开始自己的对局了。'],
  ] : locale === 'es' ? [
    ['En el go, intenta rodear más territorio que tu rival. Empieza Negro. Coloca una piedra en A, donde se cruzan dos líneas.', 'Los cuatro puntos vacíos numerados son las libertades de tu piedra. Ahora juega Blanco.'],
    ['Busca las dos libertades de la piedra blanca de D4. Elige los puntos vacíos vecinos siguiendo las líneas.', 'D5 y D3 son sus dos libertades. Las piedras conectadas comparten libertades.'],
    ['A la piedra blanca de D4 le queda una sola libertad. Juega con negras para capturarla.', 'Negro ocupó la última libertad en D5. La piedra blanca sale del tablero y cuenta como prisionera.'],
    ['Una piedra con una sola libertad está en atari. Juega con negras para salvar D4.', 'Al jugar en D5 conectas dos piedras negras. El grupo comparte ahora tres libertades.'],
    ['Negro acaba de capturar en C8. Con blancas intenta recapturar de inmediato en B8.', 'La recaptura inmediata está prohibida porque repetiría la posición anterior. Blanco debe jugar primero en otro lugar.'],
    ['En este ejemplo ambas paredes están vivas. Pasa tu turno. Blanco también pasará.', 'Cada lado rodea 18 puntos. Los 27 puntos centrales son neutrales. Blanco gana por los 6,5 puntos de compensación llamados komi.'],
    ['Juega con negras en A. Blanco responderá en D4. Observa cómo cambian sus libertades.', 'D5 captura la piedra de D4. Ya puedes probar tu propia partida en un tablero pequeño.'],
  ] : locale === 'pt' ? [
    ['No go, tente cercar mais território do que seu oponente. As pretas começam. Coloque uma pedra em A, no cruzamento de duas linhas.', 'Os quatro pontos vazios numerados são as liberdades da sua pedra. Agora é a vez das brancas.'],
    ['Encontre as duas liberdades da pedra branca em D4. Escolha os pontos vazios vizinhos ao longo das linhas.', 'D5 e D3 são as duas liberdades. Pedras conectadas compartilham liberdades.'],
    ['A pedra branca em D4 tem uma única liberdade. Jogue com as pretas para capturá-la.', 'As pretas ocuparam a última liberdade em D5. A pedra branca sai do tabuleiro e conta como prisioneira.'],
    ['Uma pedra com uma única liberdade está em atari. Jogue com as pretas para salvar D4.', 'Ao jogar em D5, você conecta duas pedras pretas. Agora o grupo compartilha três liberdades.'],
    ['As pretas acabaram de capturar em C8. Com as brancas, tente recapturar logo em B8.', 'A recaptura imediata é proibida porque repetiria a posição anterior. As brancas devem jogar primeiro em outro lugar.'],
    ['Neste exemplo, os dois muros estão vivos. Passe a vez. As brancas também vão passar.', 'Cada lado cerca 18 pontos. Os 27 pontos centrais são neutros. As brancas vencem pelos 6,5 pontos de compensação, o komi.'],
    ['Jogue com as pretas em A. As brancas responderão em D4. Observe as liberdades da pedra branca.', 'D5 captura a pedra de D4. Agora você pode começar sua própria partida em um tabuleiro pequeno.'],
  ] : locale === 'fr' ? [
    ['Au go, cherche à entourer plus de terrain que ton adversaire. Noir commence. Pose une pierre en A, au croisement de deux lignes.', 'Les quatre points vides numérotés sont les libertés de ta pierre. C’est à Blanc de jouer.'],
    ['Repère les deux libertés de la pierre blanche en D4. Choisis les points vides voisins, le long des lignes.', 'D5 et D3 sont ses deux libertés. Des pierres reliées partagent leurs libertés.'],
    ['Il reste une seule liberté à la pierre blanche en D4. Joue Noir pour la capturer.', 'Noir a fermé la dernière liberté en D5. La pierre blanche quitte le goban. Noir a fait un prisonnier.'],
    ['Une pierre qui n’a plus qu’une liberté est en atari. Joue Noir pour sauver D4.', 'En jouant en D5, Noir relie deux pierres. Le groupe partage maintenant trois libertés.'],
    ['Noir vient de capturer en C8. Avec Blanc, essaie de reprendre tout de suite en B8.', 'La reprise immédiate est interdite. Elle rétablirait la position précédente. Blanc doit d’abord jouer ailleurs.'],
    ['Dans cet exemple, les deux murs sont vivants. Passe ton tour. Blanc passera aussi.', 'Chaque côté entoure 18 points. Les 27 intersections du milieu sont neutres. Blanc gagne grâce aux 6,5 points de compensation, le komi.'],
    ['Joue Noir en A. Blanc répondra en D4. Observe ses libertés au fil des coups.', 'D5 capture la pierre en D4. Tu peux maintenant commencer ta propre partie sur un petit goban.'],
  ] : [
    ['In Go, aim to surround more territory than your opponent. Black starts. Place a stone at A, where two lines meet.', 'The four numbered empty points are your stone’s liberties. Now it is White’s turn.'],
    ['Find both liberties of the white stone at D4. Select the neighbouring empty points along the lines.', 'D5 and D3 are its two liberties. Connected stones share their liberties.'],
    ['White at D4 has just one liberty. Play Black to capture it.', 'Black filled the last liberty at D5. The white stone leaves the board. Black has one prisoner.'],
    ['A stone with only one liberty left is in atari. Play Black to save D4.', 'Playing D5 connects two black stones. The group now shares three liberties.'],
    ['Black just captured at C8. Try to recapture immediately at B8 as White.', 'Immediate recapture is forbidden. It would repeat the previous position. White must play elsewhere first.'],
    ['Assume both walls are alive. Pass. White will pass too.', 'Each side surrounds 18 points. The middle 27 points are neutral. White wins thanks to the 6.5 points of compensation called komi.'],
    ['Play Black at A. White will reply at D4. Watch its liberties change.', 'D5 captures D4. You can now start a small-board game of your own.'],
  ])[g.step]
  return { title, text: localizeInline(lines[g.done ? 1 : 0], locale) }
}
