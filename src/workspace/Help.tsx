import { lang, t } from '../i18n'
import { isMac, shortcut } from '../platform'

const terms = [
  ['Liberté', 'Liberty', 'Intersection vide voisine, horizontalement ou verticalement.', 'An empty point directly above, below, left or right of a stone.'],
  ['Atari', 'Atari', 'Un groupe n’a plus qu’une liberté.', 'A group has only one liberty left.'],
  ['Ko', 'Ko', 'Une reprise immédiate qui répète la position est interdite.', 'An immediate recapture repeating the position is forbidden.'],
  ['Seki', 'Seki', 'Vie mutuelle. Une zone incertaine dans la carte du moteur ne suffit pas à le prouver.', 'Mutual life. Uncertain engine ownership is insufficient evidence.'],
  ['Komi', 'Komi', 'Points de compensation accordés à Blanc.', 'Compensation points given to White.'],
  ['Joseki', 'Joseki', 'Séquence locale de référence, à replacer dans la partie.', 'A local sequence to consider in the context of the whole board.'],
  ['Fuseki', 'Opening', 'Les choix de début de partie à l’échelle du goban.', 'Opening decisions across the entire board.'],
  ['Yose', 'Endgame', 'La fin de partie, où se précisent les frontières.', 'The stage when territorial boundaries are settled.'],
  ['Tsumego', 'Life and death', 'Problème de vie et de mort.', 'A problem about the survival of a group.'],
  ['Tenuki', 'Tenuki', 'Quitter une séquence locale pour jouer ailleurs.', 'Leaving a local sequence to play elsewhere.'],
  ['Visites', 'Visits', 'Explorations du moteur. Elles ne garantissent pas la justesse du verdict.', 'Engine search visits. A larger count is no guarantee of correctness.'],
]
export function Help() {
  const fr = lang === 'fr'
  return <section className="workspace-help">
    <details><summary>{fr ? 'Utiliser Masame hors ligne' : 'Using Masame offline'}</summary>
      <p className="quiet">{fr ? 'Ouvre S’entraîner puis Premiers gestes pour découvrir les règles sans compte. Étudier conserve un brouillon local. Exporte son SGF avant de le remplacer.' : 'Open Practice, then First steps to learn without an account. Study stores one local draft. Export its SGF before replacing it.'}</p>
      <p className="quiet">{fr ? 'Dans Analyser, tu peux comparer deux coups sans moteur. Pour estimer le score et voir une réponse possible, ajoute un réseau dans Moteur et profil. Le jeu contre un adversaire simulé demande aussi le réseau humain.' : 'In Analyze, compare two moves without an engine. For score estimates and a possible reply, install a model in Engine and profile. Add the human model to play a simulated opponent.'}</p>
      <p className="quiet">{fr ? 'Si le moteur ne démarre pas, vérifie les réseaux et répare ceux qui échouent. La comparaison est suspendue pendant une partie OGS.' : 'If the engine fails to start, verify installed networks and repair failed ones. Comparison is unavailable during OGS games.'}</p>
    </details>
    <details><summary>{fr ? 'Explorer la caméra et les variantes' : 'Explore the camera and variations'}</summary>
      <p className="quiet">{fr ? 'En caméra libre, maintiens le bouton droit pour tourner et ajoute Maj pour déplacer le cadrage. Dans l’Atelier, le bouton gauche fonctionne aussi. Enregistre ta vue dans Mes ateliers.' :
        'In Free camera, right-drag to turn and add Shift to pan. In the Workshop you can also left-drag. Save the view in My workshops.'}</p>
      <p className="quiet">{fr ? `Avec ${shortcut('K')}, cherche un outil, un numéro de coup ou une intersection comme D5. Essaie aussi « prises », « notes », « repères » ou « passes ». Les flèches parcourent les aperçus de la branche ouverte.` :
        `Use ${shortcut('K')} to find a tool, move number or point such as D5. Try “captures”, “notes”, “markup” or “passes” too. Use the arrow keys to preview positions on this branch.`}</p>
      <p className="quiet">{fr ? 'Clique sur le numéro du coup pour t’y rendre. Dans l’arbre, les flèches parcourent les variantes et Entrée affiche la position.' :
        'Click the move number to jump. In the tree, use the arrows to browse variations and Enter to show the position.'}</p>
      <p className="quiet">{fr ? 'Dans Étudier, clique sur une pierre ou utilise Entrée. Les losanges montrent le groupe, les points ses libertés. Choisis une colonne pour retrouver le coup où le groupe a changé. Échap arrête le suivi.' :
        'In Study, click a stone or press Enter. Diamonds mark its group and dots mark its liberties. Pick a column to revisit a change. Escape stops following.'}</p>
      <p className="quiet">{fr ? 'Dans Étudier, ouvre Repères pour marquer une pierre ou un point libre. Pour une flèche, choisis le départ puis l’arrivée. Terminer permet de rejouer. L’œil masque les repères sans les effacer.' :
        'In Study, select Markup to mark a stone or an empty point. For an arrow, select the start and then the end. Choose Done to play again. The eye hides marks without deleting them.'}</p>
      <p className="quiet">{fr ? 'Dans l’arbre, l’œil à côté du nombre de variantes ouvre deux gobans. Avance avec →. Choisis le livre sous un goban pour lire la note complète. Échap revient aux deux variantes.' :
        'In the tree, the eye beside the variation count opens two boards. Step forward with →. Select the book under a board to read the full note. Esc returns to both variations.'}</p>
      <p className="quiet">{fr ? 'À partir de trois variantes, clique sur le numéro au-dessus d’un goban pour en choisir une autre. Cherche un numéro, un coup comme D5 ou un mot de la note. Dans l’arbre, la loupe entre les flèches est disponible quand il y a plusieurs pages.' :
        'With three or more variations, click the number above a board to choose a line. Search by number, a move like D5 or a word in a note. In a tree with several pages, use the search button between the page arrows.'}</p>
      <p className="quiet">{fr ? 'Dans Analyser, les cercles marquent les différences entre deux coups. Survole une pierre pour repérer les libertés du groupe sur chaque goban.' :
        'In Analyze, rings mark differences between two moves. Hover over a stone to find the group’s liberties on each board.'}</p>
    </details>
    <details><summary>{fr ? 'Petit lexique du go' : 'Go glossary'}</summary>
      <dl>{terms.map(([a, b, c, d]) => <div key={a}><dt>{fr ? a : b} · <i>{fr ? b : a}</i></dt><dd>{fr ? c : d}</dd></div>)}</dl>
    </details>
  </section>
}

export function Shortcuts() {
  const fr = lang === 'fr', f = t.footer
  const groups: [string, [string, string][]][] = [
    [fr ? 'Goban' : 'Board', [
      ['Tab', fr ? 'Placer le curseur sur le goban' : 'Focus the board'],
      ['← ↑ ↓ →', fr ? 'Déplacer le curseur' : 'Move the cursor'],
      [fr ? 'Entrée' : 'Enter', fr ? 'Jouer une pierre' : 'Place a stone'],
      [fr ? 'Échap' : 'Esc', fr ? 'Quitter le goban' : 'Leave the board'],
      ['C', f.coords], ['M', f.sound], ['V', f.view], ['R', f.recentre], ['L', f.light],
      ['Q', fr ? 'Contempler sans interface' : 'Hide all controls'],
    ]],
    [fr ? 'Partie et relecture' : 'Game and replay', [
      ['← →', f.browse], ['↑ ↓', f.variations], [t.space, f.autoplay], ['P', f.pass], ['T', f.territory], ['A', f.candidates],
      [shortcut('Z'), f.undo], [shortcut('N'), f.newGame], [shortcut('O'), f.open], [shortcut('S'), f.save],
    ]],
    [fr ? 'Navigation' : 'Navigation', [
      [shortcut('K'), fr ? 'Aller à un outil, un coup ou une intersection' : 'Go to a tool, move or point'],
      ['Alt + 1…4', fr ? 'Changer d’activité' : 'Switch activity'], ['H', f.panel], [shortcut('\\'), f.panel],
      ['J', f.joseki], ['E', f.exercises], ['D', f.today], ['B', f.games],
    ]],
  ]
  if (!isMac) groups[2][1].push(['F11', f.fullscreen])
  return <section className="shortcut-list">
    <div className="lab"><span>{t.keyboard}</span><span /></div>
    {groups.map(([title, rows], i) => <details key={title} open={i === 0}>
      <summary>{title}</summary>
      <dl>{rows.map(([key, action]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{action}</dd></div>)}</dl>
    </details>)}
  </section>
}
