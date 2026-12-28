import { ui } from '../i18n/ui'
import type { Feedback } from './lesson'

export function stageName(step: number) {
  if (step < 2) return ui('Ouvrir', 'Opening', 'Apertura', 'Abertura', '布局')
  if (step < 5) return ui('Défendre', 'Defend', 'Defender', 'Defender', '防守')
  if (step < 9) return ui('Capturer', 'Capture', 'Capturar', 'Capturar', '提子')
  if (step < 13) return ui('Fermer le territoire', 'Enclose territory', 'Cerrar el territorio', 'Fechar o território', '围空')
  return ui('Passer et compter', 'Pass and count', 'Pasar y contar', 'Passar e contar', '停一手与点目')
}

export function prompt(step: number, choices: string[]) {
  switch (step) {
    case 0: return ui('Tu joues Noir. Choisis le centre E5 ou la troisième ligne E7. Blanc suivra la leçon.',
      'Play Black. Start at the centre E5 or on the third line at E7. White follows a teaching sequence.',
      'Juegas con negras. Empieza en el centro, E5, o en la tercera línea, E7. Blanco seguirá la lección.',
      'Jogue com as pretas. Comece no centro, E5, ou na terceira linha, E7. As brancas seguirão a lição.',
      '你执黑。第一手可以下在棋盘中央的 E5，也可以下在三线的 E7。白棋会按教学棋谱应对。')
    case 1: return ui(`Joue en ${choices[0]}. Laisse un espace entre tes deux pierres pour couvrir plus de terrain.`,
      `Play at ${choices[0]}. Leave a gap between your stones to reach farther.`,
      `Juega en ${choices[0]}. Deja un espacio entre tus piedras para cubrir más terreno.`,
      `Jogue em ${choices[0]}. Deixe um espaço entre as pedras para cobrir mais terreno.`,
      `下在 ${choices[0]}。两颗棋子之间隔一个空点，就能照顾到更大的范围。`)
    case 2: return ui('Blanc s’est glissé en D5. Bloque son chemin vers le haut, juste au-dessus de cette pierre.',
      'White slipped in at D5. Block the way up, just above this stone.',
      'Blanco entró en D5. Cierra el paso justo encima de esa piedra.',
      'As brancas entraram em D5. Bloqueie o caminho logo acima dessa pedra.',
      '白棋从 D5 进来了。在这颗白子的正上方挡住它。')
    case 3: return ui('Ta pierre E5 est en atari. Joue sur sa dernière liberté pour la relier à E7.',
      'E5 is in atari. Play its last liberty to connect it to E7.',
      'E5 está en atari. Juega en su última libertad para conectarla con E7.',
      'E5 está em atari. Jogue na última liberdade para ligar a pedra a E7.',
      'E5 的黑子被打吃了。下在它最后一口气的位置，把它和 E7 的黑子连起来。')
    case 4: return ui('Tes pierres sont reliées. Cherche le point vide que les deux pierres blanches D5 et E4 ont en commun.',
      'Your stones are connected. Find the empty point shared by the white stones D5 and E4.',
      'Tus piedras están conectadas. Busca el punto vacío que comparten las piedras blancas D5 y E4.',
      'Suas pedras estão ligadas. Encontre o ponto vazio em comum entre as pedras brancas D5 e E4.',
      '黑棋已经连上了。找一找，D5 和 E4 的两颗白子共用哪一口气？')
    case 5: return ui('Tu peux prendre D5 tout de suite, ou commencer par bloquer E4 par le bas. Essaie l’un des deux.',
      'Take D5 right away or first block E4 from below. Try either move.',
      'Captura D5 ahora o bloquea primero E4 por debajo. Prueba una de las dos opciones.',
      'Capture D5 agora ou bloqueie E4 por baixo primeiro. Tente uma das duas opções.',
      '你可以直接提掉 D5 的白子，也可以先从下方挡住 E4。任选一手试试。')
    case 6: return choices[0] === 'C5'
      ? ui('E4 est menacée. Prends maintenant la dernière liberté de D5.',
        'E4 is threatened. Now take the last liberty of D5.',
        'E4 está amenazada. Ocupa ahora la última libertad de D5.',
        'E4 está ameaçada. Ocupe agora a última liberdade de D5.',
        'E4 的白子已被打吃。现在填上 D5 的白子最后一口气。')
      : ui('Tu as pris D5. Bloque maintenant E4 par le bas pour la mettre en atari.',
        'You took D5. Block E4 from below to put it in atari.',
        'Capturaste D5. Bloquea E4 por debajo para ponerla en atari.',
        'Você capturou D5. Bloqueie E4 por baixo para colocá-la em atari.',
        '你提掉了 D5 的白子。现在从下方挡住 E4，打吃这颗白子。')
    case 7: return ui('Où est la dernière liberté de la pierre blanche E4 ? Prends-la.',
      'Where is the white stone’s last liberty at E4? Capture it.',
      '¿Dónde está la última libertad de la piedra blanca de E4? Captúrala.',
      'Onde está a última liberdade da pedra branca em E4? Capture-a.', 'E4 的白子最后一口气在哪里？把它提掉。')
    case 8: return ui('Tu as fait deux prises. Mais F4 est à son tour en atari. Relie-la à tes pierres.',
      'Two captures! Now F4 is in atari. Connect it to your stones.',
      'Ya tienes dos capturas. Ahora F4 está en atari. Conéctala con tus piedras.',
      'Você fez duas capturas. Agora F4 está em atari. Ligue essa pedra às suas.',
      '你已经提了两颗白子。现在轮到 F4 的黑子被打吃了。把它和自己的棋连起来。')
    case 9: return ui('À gauche, deux passages restent ouverts. Prolonge ton mur d’un point vers le haut ou le bas.',
      'Two gaps remain on the left. Extend your wall one step up or down.',
      'A la izquierda quedan dos aberturas. Alarga el muro un punto hacia arriba o abajo.',
      'Restam duas passagens à esquerda. Alongue a parede um ponto para cima ou para baixo.',
      '左边的空还有两个缺口。沿着这道黑墙，向上或向下再长一手。')
    case 10: case 12: return ui('Va jusqu’au bord dans la même direction pour fermer le passage.',
      'Continue to the edge in the same direction to close the gap.',
      'Sigue en la misma dirección hasta el borde para cerrar el paso.',
      'Siga na mesma direção até a borda para fechar a passagem.', '沿着同一方向一直下到棋盘边缘，封住缺口。')
    case 11: return ui('Il reste une ouverture à l’autre bout du mur. Avance d’un point de ce côté.',
      'One gap remains at the far end of the wall. Extend it one step there.',
      'Queda una abertura al otro extremo del muro. Avanza un punto por ese lado.',
      'Resta uma passagem na outra ponta da parede. Avance um ponto desse lado.',
      '黑墙的另一头还有一个缺口。往那边再长一手。')
    case 13: return ui('Les deux territoires sont fermés. Jouer chez toi te coûterait un point en règles japonaises. Passe pour proposer la fin.',
      'Both territories are closed. Playing inside yours costs a point under Japanese rules. Pass to propose ending the game.',
      'Ambos territorios están cerrados. Jugar en el tuyo cuesta un punto con reglas japonesas. Pasa para proponer el final.',
      'Os dois territórios estão fechados. Jogar no seu custa um ponto nas regras japonesas. Passe para propor o fim.',
      '双方的空都围好了。按日本规则，在自己的空里落子会少一目。停一手，提议结束对局吧。')
    default: return ui('Blanc a passé aussi. Toutes les pierres restantes sont vivantes. Combien de points vides Noir entoure-t-il ?',
      'White passed too. All remaining stones are alive. How many empty points does Black surround?',
      'Blanco también pasó. Todas las piedras restantes están vivas. ¿Cuántos puntos vacíos rodea Negro?',
      'As brancas também passaram. Todas as pedras restantes estão vivas. Quantos pontos vazios as pretas cercam?',
      '白棋也停了一手。盘上剩下的棋都是活棋。黑棋围住了多少个空点？')
  }
}

export function feedbackText(reason: Feedback) {
  switch (reason) {
    case 'occupied': return ui('Ce point est occupé. Cherche un point vide.', 'Occupied. Find an empty point.',
      'Ese punto está ocupado. Busca uno vacío.', 'Ponto ocupado. Procure um ponto vazio.', '这里已经有棋子了。找一个空点试试。')
    case 'suicide': return ui('Ta pierre n’aurait aucune liberté et ne ferait aucune prise.',
      'Your stone would have no liberty and capture nothing.',
      'Tu piedra no tendría libertades ni capturaría nada.', 'Sua pedra ficaria sem liberdades e não capturaria nada.',
      '下在这里，自己的棋没有气，也提不掉对方的棋。')
    case 'elsewhere': return ui('Ce coup est légal. Pour suivre la leçon, essaie un autre point.',
      'That move is legal. Try another point for this lesson.',
      'La jugada es legal. Para seguir la lección, prueba otro punto.',
      'A jogada é válida. Para seguir a lição, tente outro ponto.',
      '这手棋可以下。为了跟上这节课的思路，换个位置试试。')
    case 'early': return ui('Tu peux passer, mais la frontière est encore ouverte.',
      'You can pass, but the boundary is still open.',
      'Puedes pasar, pero la frontera sigue abierta.', 'Você pode passar, mas a fronteira ainda está aberta.', '现在可以停一手，但空还没围好。')
    case 'settled': return ui('Les frontières sont déjà fermées. Passe pour compter.',
      'The boundaries are already closed. Pass to count.',
      'Las fronteras ya están cerradas. Pasa para contar.', 'As fronteiras já estão fechadas. Passe para contar.', '双方的空都围好了。停一手，开始点目吧。')
    case 'lostE5': return ui('Blanc répond en E6 et prend E5. Reviens un coup en arrière pour protéger E5.',
      'White answers at E6 and captures E5. Go back and protect E5.',
      'Blanco responde en E6 y captura E5. Vuelve atrás y protege E5.',
      'As brancas respondem em E6 e capturam E5. Volte e proteja E5.',
      '白棋下在 E6，提掉了 E5 的黑子。退回一步，试着救出 E5 的黑子。')
    case 'lostF4': return ui('Blanc reprend ta pierre F4 en jouant E4. Reviens la relier à ton groupe.',
      'White takes F4 by playing E4. Go back and connect your stone.',
      'Blanco captura F4 jugando en E4. Vuelve atrás y conecta tu piedra.',
      'As brancas capturam F4 jogando em E4. Volte e ligue a pedra ao grupo.',
      '白棋下在 E4，提掉了 F4 的黑子。退回一步，把它和自己的棋连起来。')
  }
}
