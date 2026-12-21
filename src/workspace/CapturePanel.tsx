import { t } from '../i18n'
import { ui } from '../i18n/ui'
import { isMobile } from '../platform'
import { tapHint } from './firstSteps'
import { gtp } from '../katago'
import type { Capture } from './capture'

export const captureName = () => ui('Première capture', 'First capture', 'Primera captura', 'Primeira captura', '初次提子')
export const captureGoal = () => ui('Joue Noir sur 5 × 5. La première capture gagne.', 'Play Black on 5 × 5. The first capture wins.',
  'Juega con negras en 5 × 5. Gana quien capture primero.', 'Jogue com as pretas em 5 × 5. Quem capturar primeiro vence.', '执黑在 5 × 5 棋盘对弈，先提子者胜。')

function guidance(c: Capture) {
  if (c.winner === 1) return ui('Tu as pris la dernière liberté de Blanc. Tu gagnes !',
    'You took White’s last liberty. You win!', '¡Ocupaste la última libertad de Blanco y ganaste!', 'Você tirou a última liberdade das brancas. Você venceu!', '你堵住了白棋的最后一口气，你赢了！')
  if (c.winner === -1) return ui('Blanc a fermé la dernière liberté de ton groupe. Reprends ton coup pour le sauver.',
    'White filled your group’s last liberty. Take back your move and try to save it.',
    'Blanco ocupó la última libertad de tu grupo. Deshaz tu jugada e intenta salvarlo.',
    'As brancas ocuparam a última liberdade do seu grupo. Desfaça sua jogada e tente salvá-lo.', '白棋堵住了你棋块的最后一口气。悔棋试着救回它吧。')
  if (!c.next) return ui('Aucun coup possible. Égalité.', 'No legal moves. Draw.', 'No hay jugadas legales. Empate.', 'Sem jogadas válidas. Empate.', '无合法着法，平局。')
  if (c.refusal === 'occupied') return ui('Ce point est occupé. Choisis un croisement vide.', 'That point is occupied. Pick an empty intersection.',
    'Ese punto está ocupado. Elige un cruce vacío.', 'Esse ponto está ocupado. Escolha um cruzamento vazio.', '该点已有棋子，请选择一个空交叉点。')
  if (c.refusal) return ui('Ce coup laisserait ta pierre sans liberté et ne ferait aucune prise.',
    'Your stone would have no liberties and capture nothing.', 'Tu piedra quedaría sin libertades y no capturaría nada.',
    'Sua pedra ficaria sem liberdades e não capturaria nada.', '落在此处会使你的棋子没有气且无法提子。')
  if (c.hint) {
    const point = 'A · ' + gtp(c.next.point, 5) + ' — '
    switch (c.next.reason) {
      case 'take': return point + ui('Ferme la dernière liberté de Blanc.', 'Fill White’s last liberty.', 'Ocupa la última libertad de Blanco.', 'Ocupe a última liberdade das brancas.', '堵住白棋的最后一口气。')
      case 'save': return point + ui('Donne de nouvelles libertés à ton groupe.', 'Give your group more liberties.', 'Dale más libertades a tu grupo.', 'Dê mais liberdades ao seu grupo.', '为你的棋块增加更多气。')
      case 'press': return point + ui('Retire une liberté à Blanc.', 'Take a liberty from White.', 'Quítale una libertad a Blanco.', 'Tire uma liberdade das brancas.', '紧掉白棋的一口气。')
      case 'space': return point + ui('Observe les libertés de ta nouvelle pierre.', 'Look at the liberties of your new stone.', 'Observa las libertades de tu piedra.', 'Veja as liberdades da sua pedra.', '观察这颗新落棋子的气。')
    }
  }
  if (c.next.reason === 'take') return ui('Blanc est en atari. Où est sa dernière liberté ?',
    'White is in atari. Where is its last liberty?', 'Blanco está en atari. ¿Dónde está su última libertad?', 'As brancas estão em atari. Onde está a última liberdade?', '白棋处于打吃状态。它的最后一口气在哪里？')
  if (c.next.reason === 'save') return ui('Un de tes groupes n’a qu’une liberté. Peux-tu le sauver ?',
    'One of your groups has just one liberty. Can you save it?', 'A uno de tus grupos le queda una libertad. ¿Puedes salvarlo?', 'Um dos seus grupos só tem uma liberdade. Você consegue salvá-lo?', '你有一块棋只剩一口气了，你能救回它吗？')
  return c.game.cursor ? ui('Entoure les pierres blanches le long des lignes. Garde des libertés pour les tiennes.',
    'Surround White along the grid lines. Keep liberties for your own stones.',
    'Rodea las piedras blancas siguiendo las líneas. Conserva libertades para las tuyas.',
    'Cerque as pedras brancas ao longo das linhas. Mantenha liberdades para as suas.', '沿着棋盘线包围白棋，同时为自己的棋子留出气。')
    : isMobile ? tapHint() : ui('Pose une pierre sur un croisement. Blanc répondra tout seul.', 'Place a stone on an intersection. White will reply automatically.',
      'Coloca una piedra en un cruce. Blanco responderá automáticamente.', 'Coloque uma pedra em um cruzamento. As brancas responderão automaticamente.', '在交叉点落子，白棋会自动应手。')
}

export function CapturePanel({ round, redraw, restart, lessons, start }: {
  round: Capture; redraw: () => void; restart: () => void; lessons: () => void; start: () => void
}) {
  const last = round.game.lastMove?.vertex
  return <section className="folio first-steps capture-lesson" aria-label={captureName()}>
    <h2>{captureName()}</h2>
    {!round.game.cursor && <p>{captureGoal()}</p>}
    <div className="lesson-text" role="status" aria-atomic="true">
      {last && <div className="lesson-group">
        <span><i className={round.game.lastMove!.sign === 1 ? 'black' : 'white'} aria-hidden="true" />
          {t.color(round.game.lastMove!.sign)} · {gtp(last, 5)}</span>
        <b>{round.done ? t.captures(round.winner ? round.game.board.getCaptures(round.winner) : 0) : t.yourMove}</b>
      </div>}
      <p className="lesson-feedback">{guidance(round)}</p>
    </div>
    <div className="folio-row">
      {!round.done && <button aria-pressed={round.hint} onClick={() => {
        round.refusal = null; round.hint = !round.hint; redraw()
      }}>{round.hint ? ui('Masquer l’indice', 'Hide hint', 'Ocultar pista', 'Ocultar dica', '隐藏提示') : ui('Voir un indice', 'Show a hint', 'Ver una pista', 'Ver dica', '显示提示')}</button>}
      {!!round.game.cursor && <button onClick={() => { round.undo(); redraw() }}>{t.undo}</button>}
    </div>
    {round.done && <button className="ink-action" onClick={restart}>{ui('Rejouer', 'Play again', 'Volver a jugar', 'Jogar de novo', '再来一局')}</button>}
    <div className="lesson-nav">
      <button className="link" onClick={lessons}>← {ui('Premiers gestes', 'First steps', 'Primeros pasos', 'Primeiros passos', '入门指引')}</button>
      {round.done ? <button className="link" onClick={start}>{ui('Jouer en 9 × 9', 'Play on 9 × 9', 'Jugar en 9 × 9', 'Jogar em 9 × 9', '开始 9 × 9 对弈')}</button>
        : !!round.game.cursor && <button className="link" onClick={restart}>{ui('Recommencer', 'Restart', 'Reiniciar', 'Recomeçar', '重新开始')}</button>}
    </div>
  </section>
}
