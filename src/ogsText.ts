import { lang } from './i18n'

export const ogsText = () => lang === 'fr' ? {
  pending: 'Coup envoyé, confirmation OGS en attente…',
  syncing: 'Synchronisation du goban et des pendules…',
  unconfirmed: 'OGS n’a pas confirmé le coup. La position du serveur a été rétablie.',
  copy: 'Copie d’une partie OGS. Aides suspendues jusqu’à confirmation de la fin.',
  check: 'Vérifier sur OGS',
  active: 'Cette partie est toujours en cours sur OGS.',
  done: 'Fin de partie confirmée par OGS. L’analyse est disponible.',
  refresh: 'Actualiser',
} : {
  pending: 'Move sent, waiting for OGS to confirm…',
  syncing: 'Updating board and clocks…',
  unconfirmed: 'OGS did not confirm the move. The server position has been restored.',
  copy: 'OGS game copy. Assistance is paused until the game is confirmed over.',
  check: 'Check with OGS',
  active: 'This game is still in progress on OGS.',
  done: 'OGS confirmed the game is over. Analysis is available.',
  refresh: 'Refresh',
}
