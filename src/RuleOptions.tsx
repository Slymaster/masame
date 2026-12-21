import { t } from './i18n'
import { ui } from './i18n/ui'
import { gameRules, scoringMethod, type LocalRules } from './rules'
import { Seg } from './Seg'
import type { Side } from './scoring'

const stones = (n: number) => n === 1 ? ui('1 pierre', '1 stone', '1 piedra', '1 pedra', '1 子')
  : n + ' ' + ui('pierres', 'stones', 'piedras', 'pedras', '子')
const bonusText = (n: number) => ui('Handicap', 'Handicap', 'Hándicap', 'Handicap', '让子') + ' +' + n

export function areaTally(side: Side, komi?: number, bonus = 0) {
  return [t.countExamples.territory + ' ' + side.territory, stones(side.stones!),
    komi && 'komi ' + t.countExamples.number(komi), bonus && bonusText(bonus)].filter(Boolean).join(' · ')
}

export function RuleOptions({ rules, handicap, komi, select, adjust }: {
  rules: LocalRules; handicap: number; komi?: number
  select: (r: LocalRules) => void; adjust: (n?: number) => void
}) {
  const label = ui('Règles', 'Rules', 'Reglas', 'Regras', '规则')
  const current = gameRules(rules, handicap, komi).komi
  const { bonus } = scoringMethod(rules, handicap)
  return <div className="field rule-options">
    <span>{label}</span>
    <Seg<LocalRules> label={label} value={rules} set={select} options={[
      ['japanese', ui('Japonaises', 'Japanese', 'Japonesas', 'Japonesas', '日本规则')],
      ['chinese', ui('Chinoises', 'Chinese', 'Chinas', 'Chinesas', '中国规则')], ['aga', 'AGA'],
    ]} />
    <p className="quiet" aria-live="polite">{rules === 'japanese'
      ? ui('Territoire et prisonniers. Ko simple.', 'Territory and prisoners. Simple ko.', 'Territorio y prisioneros. Ko simple.', 'Território e prisioneiros. Ko simples.', '数空与提子，单劫规则。')
      : rules === 'chinese' ? ui('Territoire et pierres vivantes. Ko simple.', 'Territory and living stones. Simple ko.', 'Territorio y piedras vivas. Ko simple.', 'Território e pedras vivas. Ko simples.', '数子（空与活子），单劫规则。')
      : ui('Territoire et pierres vivantes. Interdit de répéter une position avec le même joueur au trait.',
        'Territory and living stones. No repeating a position with the same player to move.',
        'Territorio y piedras vivas. No se puede repetir una posición con el mismo jugador al turno.',
        'Território e pedras vivas. Não se pode repetir a posição com o mesmo jogador na vez.',
        '数空与活子，禁止在轮到同一方落子时重复局面。')}
      {bonus > 0 && ' ' + t.white + ' · ' + bonusText(bonus)}</p>
    <div className="row stepper">
      <span>Komi · {t.white}</span>
      <button className="link" disabled={komi == null} onClick={() => adjust()}>Auto</button>
      <span className="step">
        <button disabled={current <= -30} onClick={() => adjust(current - .5)}
          aria-label={ui('Réduire le komi', 'Decrease komi', 'Reducir el komi', 'Diminuir o komi', '减少贴目')}>−</button>
        <output aria-live="polite">{t.countExamples.number(current)}</output>
        <button disabled={current >= 30} onClick={() => adjust(current + .5)}
          aria-label={ui('Augmenter le komi', 'Increase komi', 'Aumentar el komi', 'Aumentar o komi', '增加贴目')}>+</button>
      </span>
    </div>
  </div>
}
