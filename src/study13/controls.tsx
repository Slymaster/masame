import { Icon } from '../Icon'
import { t } from '../i18n'
import { ui } from '../i18n/ui'
import type { Direction } from './logic'

export function Steps({ prev, next, onGo, label }: {
  prev?: number; next?: number; onGo: (direction: Direction) => void; label: string
}) {
  const back = ui('Précédent', 'Previous', 'Anterior', 'Anterior', '上一个')
  const ahead = ui('Suivant', 'Next', 'Siguiente', 'Próximo', '下一个')
  return <div className="s13-steps">
    <button type="button" disabled={prev === undefined} onClick={() => onGo(-1)} aria-label={back + (prev === undefined ? '' : ' · ' + t.move(prev))}>
      <Icon name="chevron-left" />{prev ?? '–'}
    </button>
    <span role="status">{label}</span>
    <button type="button" disabled={next === undefined} onClick={() => onGo(1)} aria-label={ahead + (next === undefined ? '' : ' · ' + t.move(next))}>
      {next ?? '–'}<Icon name="chevron-right" />
    </button>
  </div>
}

export const invalidFile = () => ui('Choisis un seul SGF de go lisible, avec une partie terminée et son résultat.',
  'Choose a single readable Go SGF with a completed game and its result.',
  'Elige un único SGF de go válido con una partida terminada y su resultado.',
  'Escolha um único SGF de go válido com uma partida terminada e seu resultado.', '请选择只包含一盘已结束且有结果的有效 SGF 围棋棋谱。')
