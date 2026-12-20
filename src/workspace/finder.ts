import type { Lang } from '../i18n'
import { ui } from '../i18n/ui'
import type { Game } from '../game'
import type { IconName } from '../Icon'
import { gtp } from '../katago'
import { hasMarkup } from './markup'
import { searchText } from '../searchText'

// Destinations only. No move, undo, resignation, matchmaking, transfer or destructive operation.
const translated: Record<Destination, [string, string, string?]> = {
  games: ['Mis partidas', 'Minhas partidas', 'biblioteca favoritos'],
  study: ['Estudiar la posición', 'Estudar a posição', 'grupo libertades liberdades marcas'],
  compare: ['Comparar dos jugadas', 'Comparar duas jogadas', 'análisis análise'],
  today: ['Práctica de hoy', 'Treino de hoje', 'ejercicios exercícios'],
  free: ['Cámara libre', 'Câmera livre'], studio: ['Taller', 'Ateliê', 'luz piedras pedras'],
  game: ['Preparar partida', 'Preparar partida', 'jugar jogar reglas regras'],
  guide: ['Primeros pasos', 'Primeiros passos', 'principiante iniciante aprender captura'],
  capture: ['Primera captura', 'Primeira captura', 'aprender principiante iniciante'],
  journal: ['Mi progreso', 'Meu progresso'], share: ['Compartir partida', 'Compartilhar partida', 'exportar'],
  flat: ['Tablero 2D', 'Tabuleiro 2D'], fixed: ['3D fija', '3D fixa'], reset: ['Centrar cámara', 'Centralizar câmera'],
  silent: ['Ocultar controles', 'Ocultar controles'], settings: ['Ajustes generales', 'Configurações gerais', 'idioma'],
  layout: ['Posición del panel', 'Posição do painel'], models: ['Modelos de KataGo', 'Modelos do KataGo'],
  profile: ['Motor y perfil', 'Motor e perfil'], updates: ['Actualizaciones', 'Atualizações'],
  help: ['Ayuda y atajos', 'Ajuda e atalhos', 'glosario glossário'],
}
const sections = {
  play: ['Partie', 'Game', 'Partida', 'Partida'], study: ['Étude', 'Study', 'Estudio', 'Estudo'], learn: ['Entraînement', 'Practice', 'Práctica', 'Treino'],
  view: ['Goban', 'Board', 'Tablero', 'Tabuleiro'], preferences: ['Réglages', 'Settings', 'Ajustes', 'Configurações'],
} as const
type Entry = [string, keyof typeof sections, IconName, string, string, string, string?]
const index = [
  ['games', 'play', 'library', 'Mes parties', 'My games', 'bibliothèque favoris import sgf library favourites favorites', 'B'],
  ['study', 'study', 'book', 'Étudier la position', 'Study the position', 'sgf éditeur arbre commentaire variantes symboles flèche triangle groupe libertés atari editor tree variations notes symbols arrow draw group liberties', 'Alt+2'],
  ['compare', 'study', 'target', 'Comparer deux coups', 'Compare two moves', 'analyser variantes groupes libertés analyse side by side analysis analyze liberties groups', 'Alt+3'],
  ['today', 'learn', 'calendar', 'Séance du jour', 'Today’s practice', 's’entraîner exercices rituel tsumego joseki fuseki comptage révisions daily exercises count', 'D'],
  ['free', 'view', 'cube', 'Caméra libre', 'Free camera', '3d contemplation tourner bouger angle zoom rotate move orbit cadrage'],
  ['studio', 'view', 'view', 'Atelier', 'Workshop', 'décor heure éclairage lumière ambiance bois pierres bols vue presets light wood stones scene time'],
  ['game', 'play', 'plus', 'Préparer une partie', 'Set up a game', 'nouvelle jouer deux adversaire ia ogs handicap new play ai opponent online taille komi'],
  ['guide', 'learn', 'book', 'Premiers gestes', 'First steps', 'règles apprendre débutant leçons initiation capture rules tutorial beginner lessons 9x9'],
  ['capture', 'learn', 'book', 'Première capture', 'First capture', 'débutant apprendre beginner practice 5x5 5×5'],
  ['journal', 'learn', 'calendar', 'Mes progrès', 'My progress', 'journal niveau bilan mois statistiques progression statistics month rank'],
  ['share', 'play', 'share', 'Partager la partie', 'Share the game', 'exporter sauvegarder enregistrer kifu imprimer carte postale position seule sans noms export print pdf sgf image png save position only without names'],
  ['flat', 'view', 'square', 'Goban 2D', '2D board', 'vue dessus top plat flat léger'],
  ['fixed', 'view', 'cube', '3D fixe', 'Fixed 3D', 'caméra étude camera study immobiliser lock'],
  ['reset', 'view', 'target', 'Recentrer la caméra', 'Recentre the camera', 'cadrage position recentrer reset center recentre view', 'R'],
  ['silent', 'view', 'eye-off', 'Sans interface', 'Hide controls', 'mode contemplation silence concentration masquer focus zen immersion', 'Q'],
  ['settings', 'preferences', 'adjustments', 'Réglages généraux', 'General settings', 'préférences coordonnées son échelle contraste animations langue preferences contrast scale language coords sound'],
  ['layout', 'preferences', 'adjustments', 'Position du panneau', 'Panel position', 'à gauche à droite côté commandes disposition déplacer gaucher left right layout side controls'],
  ['models', 'preferences', 'cube', 'Réseaux KataGo', 'KataGo models', 'moteur hors ligne vérifier réparer téléchargement ia analysis networks offline engine download repair'],
  ['profile', 'preferences', 'library', 'Moteur et profil', 'Engine and profile', 'sauvegarde restaurer importer exporter données backup restore import export data'],
  ['updates', 'preferences', 'review', 'Mises à jour', 'Updates', 'mise à jour version installer redémarrer maj install restart upgrade'],
  ['help', 'preferences', 'book', 'Aide et raccourcis', 'Help and shortcuts', 'clavier lexique glossaire ko seki atari keyboard glossary keys'],
] as const satisfies readonly Entry[]

export type Destination = typeof index[number][0]
export type Actions = Partial<Record<Destination, () => void>>
export interface Line { game: Game; go: (i: number) => void }
export interface Match {
  id: string; title: string; section: string; icon: IconName; hotkey?: string; at?: number; stone?: 1 | -1; run: () => void
}

function findMoves(q: string, { game, go }: Line, locale: Lang): Match[] | null {
  const number = q.match(/^(?:#|n°|coup|move|jugada|jogada)?\s*(\d+)$/u)
  const coordinate = q.match(/^([a-z])\s*([0-9]{1,2})$/u)
  const captures = /^(?:prises?|captures?|capturas?)$/.test(q)
  const passes = /^(?:pass(?:es|e)?|pases?)$/.test(q)
  const notes = /^(?:notes?|notas?|comentarios?|commentaires?|comments?)$/.test(q)
  const ink = /^(?:reperes?|marcas?|annotations?|marques?|marks?|markup)$/.test(q)
  if (!number && !coordinate && !captures && !passes && !notes && !ink) return null
  const rows: Match[] = []
  const { moves, info: { size } } = game
  const add = (n: number, at: number, taken = 0) => {
    const move = moves[at - 1]?.setup ? null : moves[at - 1]
    const title = n === 0 ? ui('Position initiale', 'Starting position', 'Posición inicial', 'Posição inicial', locale) : (ui('Coup ', 'Move ', 'Jugada ', 'Jogada ', locale)) + n
    const color = move?.sign === 1 ? ui('Noir', 'Black', 'Negro', 'Preto', locale) : ui('Blanc', 'White', 'Blanco', 'Branco', locale)
    const point = move?.vertex ? gtp(move.vertex, size) : ui('passe', 'pass', 'pase', 'passe', locale)
    let section = move ? color + ' · ' + point : ui('Position', 'Position', 'Posición', 'Posição', locale)
    if (ink) section += ui(' · Repères', ' · Markup', ' · Marcas', ' · Marcas', locale)
    if (taken) section += ' · ' + taken + (ui(' prise', ' capture', ' captura', ' captura', locale)) + (taken > 1 ? 's' : '')
    rows.push({ id: 'at-' + at, title, section, icon: 'target', at, stone: move?.sign || undefined, run: () => go(at) })
  }
  if (number) {
    const n = Number(number[1])
    if (n <= game.moveNumber(moves.length)) add(n, game.positionOfMove(n))
    return rows
  }
  const point = coordinate && coordinate[1].toUpperCase() + Number(coordinate[2])
  // All occurrences in the selected branch, including later plays on a captured point.
  // Count actual moves just once. A setup can change the map but is never a capture or a pass.
  let n = 0
  const selected = (i: number) => notes && game.nodes[i].data.C?.[0]?.trim() || ink && hasMarkup(game.nodes[i].data)
  if (selected(0)) add(0, 0)
  moves.forEach((m, i) => {
    if (!m.setup) n++
    if (selected(i + 1)) add(n, i + 1)
    if (m.setup) return
    if (captures && m.vertex) {
      const taken = game.boards[i + 1].getCaptures(m.sign) - game.boards[i].getCaptures(m.sign)
      if (taken > 0) add(n, i + 1, taken)
    }
    if (passes && !m.vertex || point && m.vertex && gtp(m.vertex, size) === point) add(n, i + 1)
  })
  return rows
}

export function findDestinations(query: string, actions: Actions, line: Line | null, locale: Lang): Match[] {
  const q = searchText(query)
  if (q && line) {
    const moves = findMoves(q, line, locale)
    if (moves) return moves
  }
  const words = q.split(/[\s’'-]+/u).filter(Boolean)
  const rows: { rank: number; item: Match }[] = []
  for (const [id, group, icon, french, english, tags, hotkey] of index) {
    const run = actions[id]
    if (!run) continue
    const [es, pt, more] = translated[id]
    const title = ui(french, english, es, pt, locale)
    const section = sections[group][{ fr: 0, en: 1, es: 2, pt: 3 }[locale]]
    const label = searchText(title)
    const haystack = searchText([french, english, es, pt, more, tags, section].join(' '))
    if (!words.every(word => haystack.includes(word))) continue
    const rank = !q || label === q ? 0 : label.startsWith(q) ? 1 : words.every(word => label.includes(word)) ? 2 : 3
    rows.push({ rank, item: { id, title, section, icon, hotkey, run } })
  }
  return rows.sort((a, b) => a.rank - b.rank).map(r => r.item)
}
