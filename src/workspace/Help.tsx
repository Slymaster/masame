import { lang } from '../i18n'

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
      <p className="quiet">{fr ? 'Ouvrez S’entraîner puis Premiers gestes pour découvrir les règles sans compte. Étudier conserve un brouillon local. Exportez son SGF avant de le remplacer.' : 'Open Practice, then First steps to learn without an account. Study stores one local draft. Export its SGF before replacing it.'}</p>
      <p className="quiet">{fr ? 'Pour Analyser, installez un réseau dans Réglages. Pour affronter un joueur simulé, ajoutez le réseau humain. Les lectures suivantes se font sur votre ordinateur.' : 'For Analyze, install an analysis model in Settings. Add the human model to play a simulated opponent. Later readings run on your computer.'}</p>
      <p className="quiet">{fr ? 'Si le moteur ne démarre pas, vérifiez les réseaux et réparez ceux qui échouent. La comparaison est suspendue pendant une partie OGS.' : 'If the engine fails to start, verify installed networks and repair failed ones. Comparison is unavailable during OGS games.'}</p>
    </details>
    <details><summary>{fr ? 'Petit lexique du go' : 'Go glossary'}</summary>
      <dl>{terms.map(([a, b, c, d]) => <div key={a}><dt>{fr ? a : b} · <i>{fr ? b : a}</i></dt><dd>{fr ? c : d}</dd></div>)}</dl>
    </details>
  </section>
}
