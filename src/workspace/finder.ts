import { dicts, type Lang } from '../i18n'
import { ui } from '../i18n/ui'
import type { Game } from '../game'
import type { IconName } from '../Icon'
import { gtp } from '../katago'
import { hasMarkup } from './markup'
import { searchText } from '../searchText'

// Destinations only. No move, undo, resignation, matchmaking, transfer or destructive operation.
const translated: Record<Destination, [string, string, string, string?]> = {
  games: ['Mis partidas', 'Minhas partidas', '我的棋谱', 'biblioteca favoritos 棋谱库 收藏'],
  study: ['Estudiar la posición', 'Estudar a posição', '研究局面', 'grupo libertades liberdades marcas 标记 气'],
  compare: ['Comparar dos jugadas', 'Comparar duas jogadas', '对比两手棋', 'análisis análise 分析'],
  today: ['Práctica de hoy', 'Treino de hoje', '今日练习', 'ejercicios exercícios 练习 死活 定式 布局'],
  free: ['Cámara libre', 'Câmera livre', '自由视角', '3d 视角 旋转'], studio: ['Taller', 'Ateliê', '工坊', 'luz piedras pedras 灯光 棋子 棋盘'],
  game: ['Preparar partida', 'Preparar partida', '新对局', 'jugar jogar reglas regras 开始 规则'],
  guide: ['Primeros pasos', 'Primeiros passos', '入门指引', 'principiante iniciante aprender captura 新手 学习'],
  capture: ['Primera captura', 'Primeira captura', '初次提子', 'aprender principiante iniciante 提子 吃子 新手'],
  journal: ['Mi progreso', 'Meu progresso', '我的进度', '统计 档案 月报'], share: ['Compartir partida', 'Compartilhar partida', '分享棋谱', 'exportar 导出'],
  flat: ['Tablero 2D', 'Tabuleiro 2D', '2D 棋盘', '平面'], fixed: ['3D fija', '3D fixa', '固定 3D', '视角'], reset: ['Centrar cámara', 'Centralizar câmera', '复位视角', '重置'],
  silent: ['Ocultar controles', 'Ocultar controles', '隐藏界面', '沉浸'], settings: ['Ajustes generales', 'Configurações gerais', '常规设置', 'idioma 语言'],
  layout: ['Posición del panel', 'Posição do painel', '面板位置', '布局 左右'], models: ['Modelos de KataGo', 'Modelos do KataGo', 'KataGo 模型', '引擎 权重 下载'],
  profile: ['Motor y perfil', 'Motor e perfil', '引擎与档案', '备份 恢复'], updates: ['Actualizaciones', 'Atualizações', '检查更新', '版本'],
  help: ['Ayuda y atajos', 'Ajuda e atalhos', '帮助与快捷键', 'glosario glossário 术语表'],
}
const sections = {
  play: ['Partie', 'Game', 'Partida', 'Partida', '对局'], study: ['Étude', 'Study', 'Estudio', 'Estudo', '研究'], learn: ['Entraînement', 'Practice', 'Práctica', 'Treino', '练习'],
  view: ['Goban', 'Board', 'Tablero', 'Tabuleiro', '棋盘'], preferences: ['Réglages', 'Settings', 'Ajustes', 'Configurações', '设置'],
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
  const number = q.match(/^(?:#|n°|coup|move|jugada|jogada|zug|mossa|手|수)?\s*(\d+)$/u)
  const coordinate = q.match(/^([a-z])\s*([0-9]{1,2})$/u)
  const captures = /^(?:prises?|captures?|capturas?|catture|cattura|gefangene|잡은 돌|따낸 돌|アゲハマ|取り)$/.test(q)
  const passes = /^(?:pass(?:es|e|en|i|a)?|pases?|패스|한 수 쉼|パス)$/.test(q)
  const notes = /^(?:notes?|notas?|notizen|notiz|주석|메모|注釈|コメント|comentarios?|commentaires?|comments?)$/.test(q)
  const ink = /^(?:reperes?|marcas?|annotations?|marques?|marks?|markup|markierungen?|segni|표시|印)$/.test(q)
  if (!number && !coordinate && !captures && !passes && !notes && !ink) return null
  const rows: Match[] = []
  const { moves, info: { size } } = game
  const add = (n: number, at: number, taken = 0) => {
    const move = moves[at - 1]?.setup ? null : moves[at - 1]
    const title = n === 0 ? ui('Position initiale', 'Starting position', 'Posición inicial', 'Posição inicial', '初始局面', locale) : dicts[locale].move(n)
    const color = move?.sign === 1 ? ui('Noir', 'Black', 'Negro', 'Preto', '黑', locale) : ui('Blanc', 'White', 'Blanco', 'Branco', '白', locale)
    const point = move?.vertex ? gtp(move.vertex, size) : ui('passe', 'pass', 'pase', 'passe', '停一手', locale)
    let section = move ? color + ' · ' + point : ui('Position', 'Position', 'Posición', 'Posição', '局面', locale)
    if (ink) section += ui(' · Repères', ' · Markup', ' · Marcas', ' · Marcas', ' · 标记', locale)
    if (taken) section += ' · ' + dicts[locale].captures(taken)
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
    const [es, pt, zh, more] = translated[id]
    const title = ui(french, english, es, pt, zh, locale)
    const [frSection, enSection, esSection, ptSection, zhSection] = sections[group]
    const section = ui(frSection, enSection, esSection, ptSection, zhSection, locale)
    const label = searchText(title)
    const haystack = searchText([french, english, es, pt, zh, more, tags, section, title].join(' '))
    if (!words.every(word => haystack.includes(word))) continue
    const rank = !q || label === q ? 0 : label.startsWith(q) ? 1 : words.every(word => label.includes(word)) ? 2 : 3
    rows.push({ rank, item: { id, title, section, icon, hotkey, run } })
  }
  return rows.sort((a, b) => a.rank - b.rank).map(r => r.item)
}
