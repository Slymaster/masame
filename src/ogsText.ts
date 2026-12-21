import { lang } from './i18n'

const copy = {
  fr: {
    pending: 'Coup envoyé, confirmation OGS en attente…',
    syncing: 'Synchronisation du goban et des pendules…',
    unconfirmed: 'OGS n’a pas confirmé le coup. La position du serveur a été rétablie.',
    copy: 'Copie d’une partie OGS. Aides suspendues jusqu’à confirmation de la fin.',
    check: 'Vérifier sur OGS',
    active: 'Cette partie est toujours en cours sur OGS.',
    done: 'Fin de partie confirmée par OGS. L’analyse est disponible.',
    refresh: 'Actualiser',
  },
  en: {
    pending: 'Move sent, waiting for OGS to confirm…',
    syncing: 'Updating board and clocks…',
    unconfirmed: 'OGS did not confirm the move. The server position has been restored.',
    copy: 'OGS game copy. Assistance is paused until the game is confirmed over.',
    check: 'Check with OGS',
    active: 'This game is still in progress on OGS.',
    done: 'OGS confirmed the game is over. Analysis is available.',
    refresh: 'Refresh',
  },
  es: {
    pending: 'Jugada enviada. Esperando confirmación de OGS…',
    syncing: 'Sincronizando el tablero y los relojes…',
    unconfirmed: 'OGS no confirmó la jugada. Se restauró la posición del servidor.',
    copy: 'Copia de una partida de OGS. Las ayudas se suspenden hasta que se confirme el fin de la partida.',
    check: 'Verificar en OGS',
    active: 'Esta partida sigue en curso en OGS.',
    done: 'OGS confirmó que la partida terminó. Ya puedes analizarla.',
    refresh: 'Actualizar',
  },
  pt: {
    pending: 'Jogada enviada. Aguardando confirmação do OGS…',
    syncing: 'Sincronizando o tabuleiro e os relógios…',
    unconfirmed: 'O OGS não confirmou a jogada. A posição do servidor foi restaurada.',
    copy: 'Cópia de uma partida do OGS. As ajudas ficam suspensas até a confirmação do fim da partida.',
    check: 'Verificar no OGS',
    active: 'Esta partida ainda está em andamento no OGS.',
    done: 'O OGS confirmou o fim da partida. A análise está disponível.',
    refresh: 'Atualizar',
  },
  zh: {
    pending: '落子已发送，正在等待 OGS 确认…',
    syncing: '正在同步棋盘与计时…',
    unconfirmed: 'OGS 未能确认这手棋，已恢复为服务器局面。',
    copy: 'OGS 对局副本。确认终局前已暂停辅助功能。',
    check: '在 OGS 上确认',
    active: '这盘棋在 OGS 上仍在进行中。',
    done: 'OGS 已确认终局，现在可以开始复盘分析。',
    refresh: '刷新',
  },
}

export const ogsText = () => copy[lang]
