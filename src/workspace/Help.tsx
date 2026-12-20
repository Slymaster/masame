import { ui } from '../i18n/ui'
import { lang, t } from '../i18n'
import { isMac, shortcut } from '../platform'

const terms = [
  ['Liberté', 'Liberty', 'Intersection vide voisine, horizontalement ou verticalement.', 'An empty point directly above, below, left or right of a stone.',
    'Libertad', 'Liberdade', 'Punto vacío junto a una piedra, en horizontal o vertical.', 'Ponto vazio ao lado de uma pedra, na horizontal ou vertical.'],
  ['Atari', 'Atari', 'Un groupe n’a plus qu’une liberté.', 'A group has only one liberty left.',
    'Atari', 'Atari', 'Al grupo solo le queda una libertad.', 'O grupo tem uma única liberdade.'],
  ['Ko', 'Ko', 'Une reprise immédiate qui répète la position est interdite.', 'An immediate recapture repeating the position is forbidden.',
    'Ko', 'Ko', 'No puedes recapturar de inmediato si repites la posición.', 'Não se pode recapturar de imediato se a posição se repetir.'],
  ['Seki', 'Seki', 'Vie mutuelle. Une zone incertaine dans la carte du moteur ne suffit pas à le prouver.', 'Mutual life. Uncertain engine ownership is insufficient evidence.',
    'Seki', 'Seki', 'Vida mutua. Una estimación incierta del motor no basta para demostrarla.', 'Vida mútua. Uma estimativa incerta do motor não basta para comprová-la.'],
  ['Komi', 'Komi', 'Points de compensation accordés à Blanc.', 'Compensation points given to White.',
    'Komi', 'Komi', 'Puntos de compensación para Blanco.', 'Pontos de compensação para as brancas.'],
  ['Joseki', 'Joseki', 'Séquence locale de référence, à replacer dans la partie.', 'A local sequence to consider in the context of the whole board.',
    'Joseki', 'Joseki', 'Secuencia local que se evalúa en el contexto de toda la partida.', 'Sequência local a avaliar no contexto da partida inteira.'],
  ['Fuseki', 'Opening', 'Les choix de début de partie à l’échelle du goban.', 'Opening decisions across the entire board.',
    'Apertura', 'Abertura', 'Decisiones iniciales a escala de todo el tablero.', 'Decisões iniciais no tabuleiro inteiro.'],
  ['Yose', 'Endgame', 'La fin de partie, où se précisent les frontières.', 'The stage when territorial boundaries are settled.',
    'Final', 'Final', 'Etapa en que se definen los límites de los territorios.', 'Etapa em que se definem os limites dos territórios.'],
  ['Tsumego', 'Life and death', 'Problème de vie et de mort.', 'A problem about the survival of a group.',
    'Vida y muerte', 'Vida e morte', 'Problema sobre la supervivencia de un grupo.', 'Problema sobre a sobrevivência de um grupo.'],
  ['Tenuki', 'Tenuki', 'Quitter une séquence locale pour jouer ailleurs.', 'Leaving a local sequence to play elsewhere.',
    'Tenuki', 'Tenuki', 'Dejar una secuencia local y jugar en otra zona.', 'Sair de uma sequência local para jogar em outra região.'],
  ['Visites', 'Visits', 'Explorations du moteur. Elles ne garantissent pas la justesse du verdict.', 'Engine search visits. A larger count is no guarantee of correctness.',
    'Visitas', 'Visitas', 'Exploraciones del motor. Más visitas no garantizan una evaluación correcta.', 'Explorações do motor. Mais visitas não garantem uma avaliação correta.'],
]
export function Help() {
  return <section className="workspace-help">
    <details><summary>{ui('Utiliser Masame hors ligne', 'Using Masame offline', 'Usar Masame sin conexión', 'Usar o Masame offline')}</summary>
      <p className="quiet">{ui('Ouvre S’entraîner puis Premiers gestes pour découvrir les règles sans compte. Étudier conserve un brouillon local. Exporte son SGF avant de le remplacer.',
        'Open Practice, then First steps to learn without an account. Study stores one local draft. Export its SGF before replacing it.',
        'Abre Práctica y luego Primeros pasos para aprender sin cuenta. Estudio guarda un borrador local. Exporta su SGF antes de reemplazarlo.',
        'Abra Treino e depois Primeiros passos para aprender sem conta. Estudo guarda um rascunho local. Exporte o SGF antes de substituí-lo.')}</p>
      <p className="quiet">{ui('Dans Analyser, tu peux comparer deux coups sans moteur. Pour estimer le score et voir une réponse possible, ajoute un réseau dans Moteur et profil. Le jeu contre un adversaire simulé demande aussi le réseau humain.',
        'In Analyze, compare two moves without an engine. For score estimates and a possible reply, install a model in Engine and profile. Add the human model to play a simulated opponent.',
        'En Analizar puedes comparar dos jugadas sin motor. Para estimar el resultado y ver una posible respuesta, instala un modelo en Motor y perfil. Añade el modelo humano para jugar contra la IA.',
        'Em Analisar, compare duas jogadas sem motor. Para estimar o placar e ver uma possível resposta, instale um modelo em Motor e perfil. Adicione o modelo humano para jogar contra a IA.')}</p>
      <p className="quiet">{ui('Si le moteur ne démarre pas, vérifie les réseaux et répare ceux qui échouent. La comparaison est suspendue pendant une partie OGS.',
        'If the engine fails to start, verify installed networks and repair failed ones. Comparison is unavailable during OGS games.',
        'Si el motor no arranca, verifica las redes instaladas y repara las que fallen. La comparación se desactiva durante las partidas de OGS.',
        'Se o motor não iniciar, verifique as redes instaladas e repare as que falharem. A comparação fica indisponível durante partidas no OGS.')}</p>
    </details>
    <details><summary>{ui('Explorer la caméra et les variantes',
      'Explore the camera and variations',
      'Explorar la cámara y las variantes',
      'Explorar a câmera e as variantes')}</summary>
      <p className="quiet">{ui('En caméra libre, maintiens le bouton droit pour tourner et ajoute Maj pour déplacer le cadrage. Dans l’Atelier, le bouton gauche fonctionne aussi. Enregistre ta vue dans Mes ateliers.',
        'In Free camera, right-drag to turn and add Shift to pan. In the Workshop you can also left-drag. Save the view in My workshops.',
        'En Cámara libre, arrastra con el botón derecho para girar y mantén Mayús para desplazar. En el Taller también puedes usar el botón izquierdo. Guarda la vista en Mis talleres.',
        'Na Câmera livre, arraste com o botão direito para girar e use Shift para deslocar. No Ateliê, você também pode usar o botão esquerdo. Salve a vista em Meus ateliês.')}</p>
      <p className="quiet">{ui(`Avec ${shortcut('K')}, cherche un outil, un numéro de coup ou une intersection comme D5. Essaie aussi « prises », « notes », « repères » ou « passes ». Les flèches parcourent les aperçus de la branche ouverte.`,
        `Use ${shortcut('K')} to find a tool, move number or point such as D5. Try “captures”, “notes”, “markup” or “passes” too. Use the arrow keys to preview positions on this branch.`,
        `Usa ${shortcut('K')} para buscar una herramienta, jugada o punto como D5. Prueba también «capturas», «notas», «marcas» o «pases». Usa las flechas para recorrer esta rama.`,
        `Use ${shortcut('K')} para localizar uma ferramenta, jogada ou ponto como D5. Tente também “capturas”, “notas”, “marcas” ou “passes”. Use as setas para percorrer este ramo.`)}</p>
      <p className="quiet">{ui('Clique sur le numéro du coup pour t’y rendre. Dans l’arbre, les flèches parcourent les variantes et Entrée affiche la position.',
        'Click the move number to jump. In the tree, use the arrows to browse variations and Enter to show the position.',
        'Haz clic en el número de jugada para ir a ella. En el árbol, usa las flechas para recorrer las variantes e Intro para mostrar la posición.',
        'Clique no número da jogada para ir até ela. Na árvore, use as setas para percorrer as variantes e Enter para mostrar a posição.')}</p>
      <p className="quiet">{ui('Dans Étudier, clique sur une pierre ou utilise Entrée. Les losanges montrent le groupe, les points ses libertés. Choisis une colonne pour retrouver le coup où le groupe a changé. Échap arrête le suivi.',
        'In Study, click a stone or press Enter. Diamonds mark its group and dots mark its liberties. Pick a column to revisit a change. Escape stops following.',
        'En Estudio, haz clic en una piedra o pulsa Intro. Los rombos marcan el grupo y los puntos sus libertades. Elige una columna para revisar un cambio. Esc termina el seguimiento.',
        'Em Estudo, clique em uma pedra ou pressione Enter. Losangos marcam o grupo e pontos indicam as liberdades. Escolha uma coluna para rever uma mudança. Esc encerra o acompanhamento.')}</p>
      <p className="quiet">{ui('Dans Étudier, ouvre Repères pour marquer une pierre ou un point libre. Pour une flèche, choisis le départ puis l’arrivée. Terminer permet de rejouer. L’œil masque les repères sans les effacer.',
        'In Study, select Markup to mark a stone or an empty point. For an arrow, select the start and then the end. Choose Done to play again. The eye hides marks without deleting them.',
        'En Estudio, elige Marcas para marcar una piedra o un punto vacío. Para dibujar una flecha, elige el inicio y el final. Pulsa Listo para volver a jugar. El ojo oculta las marcas sin borrarlas.',
        'Em Estudo, escolha Marcas para marcar uma pedra ou um ponto vazio. Para traçar uma seta, escolha o início e o fim. Selecione Pronto para voltar a jogar. O olho oculta as marcas sem apagá-las.')}</p>
      <p className="quiet">{ui('Dans l’arbre, l’œil à côté du nombre de variantes ouvre deux gobans. Avance avec →. Choisis le livre sous un goban pour lire la note complète. Échap revient aux deux variantes.',
        'In the tree, the eye beside the variation count opens two boards. Step forward with →. Select the book under a board to read the full note. Esc returns to both variations.',
        'En el árbol, el ojo junto al número de variantes abre dos tableros. Avanza con →. El libro bajo cada tablero abre la nota completa. Esc vuelve a las dos variantes.',
        'Na árvore, o olho ao lado do número de variantes abre dois tabuleiros. Avance com →. O livro sob cada tabuleiro abre a nota completa. Esc volta às duas variantes.')}</p>
      <p className="quiet">{ui('À partir de trois variantes, clique sur le numéro au-dessus d’un goban pour en choisir une autre. Cherche un numéro, un coup comme D5 ou un mot de la note. Dans l’arbre, la loupe entre les flèches est disponible quand il y a plusieurs pages.',
        'With three or more variations, click the number above a board to choose a line. Search by number, a move like D5 or a word in a note. In a tree with several pages, use the search button between the page arrows.',
        'Si hay tres o más variantes, pulsa el número sobre un tablero para elegir una. Busca por número, jugada como D5 o palabra de una nota. Si hay varias páginas, usa el botón entre las flechas.',
        'Com três ou mais variantes, clique no número acima do tabuleiro para escolher uma. Busque por número, jogada como D5 ou palavra de uma nota. Se houver várias páginas, use o botão entre as setas.')}</p>
      <p className="quiet">{ui('Dans Analyser, les cercles marquent les différences entre deux coups. Survole une pierre pour repérer les libertés du groupe sur chaque goban.',
        'In Analyze, rings mark differences between two moves. Hover over a stone to find the group’s liberties on each board.',
        'En Analizar, los anillos indican diferencias entre las jugadas. Pasa el cursor sobre una piedra para ver las libertades del grupo en cada tablero.',
        'Em Analisar, anéis mostram as diferenças entre as jogadas. Passe o cursor sobre uma pedra para ver as liberdades do grupo em cada tabuleiro.')}</p>
    </details>
    <details><summary>{ui('Petit lexique du go', 'Go glossary', 'Glosario de go', 'Glossário de go')}</summary>
      <dl>{terms.map(([a, b, c, d, es, pt, defEs, defPt]) => <div key={a}><dt>{ui(a, b, es, pt)} · <i>{lang === 'en' ? a : b}</i></dt><dd>{ui(c, d, defEs, defPt)}</dd></div>)}</dl>
    </details>
  </section>
}

export function Shortcuts() {
  const f = t.footer
  const groups: [string, [string, string][]][] = [
    [ui('Goban', 'Board', 'Tablero', 'Tabuleiro'), [
      ['Tab', ui('Placer le curseur sur le goban', 'Focus the board', 'Enfocar el tablero', 'Focar o tabuleiro')],
      ['← ↑ ↓ →', ui('Déplacer le curseur', 'Move the cursor', 'Mover el cursor', 'Mover o cursor')],
      [ui('Entrée', 'Enter', 'Intro', 'Enter'), ui('Jouer une pierre', 'Place a stone', 'Colocar una piedra', 'Colocar uma pedra')],
      [ui('Échap', 'Esc', 'Esc', 'Esc'), ui('Quitter le goban', 'Leave the board', 'Salir del tablero', 'Sair do tabuleiro')],
      ['C', f.coords], ['M', f.sound], ['V', f.view], ['R', f.recentre], ['L', f.light],
      ['Q', ui('Contempler sans interface', 'Hide all controls', 'Ocultar todos los controles', 'Ocultar todos os controles')],
    ]],
    [ui('Partie et relecture', 'Game and replay', 'Partida y reproducción', 'Partida e reprodução'), [
      ['← →', f.browse], ['↑ ↓', f.variations], [t.space, f.autoplay], ['P', f.pass], ['T', f.territory], ['A', f.candidates],
      [shortcut('Z'), f.undo], [shortcut('N'), f.newGame], [shortcut('O'), f.open], [shortcut('S'), f.save],
    ]],
    [ui('Navigation', 'Navigation', 'Navegación', 'Navegação'), [
      [shortcut('K'), ui('Aller à un outil, un coup ou une intersection',
        'Go to a tool, move or point',
        'Ir a una herramienta, jugada o punto',
        'Ir para uma ferramenta, jogada ou ponto')],
      ['Alt + 1…4', ui('Changer d’activité', 'Switch activity', 'Cambiar de actividad', 'Trocar de atividade')], ['H', f.panel], [shortcut('\\'), f.panel],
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
