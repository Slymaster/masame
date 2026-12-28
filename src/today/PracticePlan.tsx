import { ui } from '../i18n/ui'
import { useMemo, useState, type ReactNode } from 'react'
import { type Deck } from '../exercises/deck'
import { t } from '../i18n'
import { load as journal, type Kind } from '../journal'
import { Seg } from '../Seg'
import { loadPlan, savePlan, session, transfer, week, type Activity, type Minutes, type Plan } from './plan'

interface Props {
  blocked: boolean
  canAnalyze: boolean
  deck: Deck
  launch: (keys: string[]) => void
  opening: () => void
  count?: () => void
  guidedCount?: boolean
  children?: ReactNode
  game?: () => void
  ritual: ReactNode
}

const success: Record<Kind, [string, string, string, string, string]> = {
  exercise: ['Tu as trouvé un meilleur coup dans une de tes parties.', 'You found a better move in one of your games.', 'Encontraste una jugada mejor en una de tus partidas.', 'Você encontrou uma jogada melhor em uma partida sua.', '你在自己的对局中找到了更佳着法。'],
  tsumego: ['Tu as résolu un problème de vie et de mort.', 'You solved a life and death problem.', 'Resolviste un problema de vida y muerte.', 'Você resolveu um problema de vida e morte.', '你解开了一道死活题。'],
  yose: ['Tu as trouvé le meilleur yose proposé.', 'You found the best suggested endgame move.', 'Encontraste el mejor final propuesto.', 'Você encontrou a melhor jogada de final sugerida.', '你找到了最佳官子着法。'],
  count: ['Tu as bien estimé le score d’une position.', 'You estimated a position’s score accurately.', 'Estimaste bien el resultado de una posición.', 'Você estimou bem o placar de uma posição.', '你准确估算了局面目数。'],
  joseki: ['Tu as retrouvé une réponse de joseki.', 'You recalled a joseki response.', 'Recordaste una respuesta de joseki.', 'Você lembrou uma resposta de joseki.', '你答对了定式应手。'],
  fuseki: ['Tu as retrouvé un coup d’ouverture.', 'You recalled an opening move.', 'Recordaste una jugada de apertura.', 'Você lembrou uma jogada de abertura.', '你答对了布局着法。'],
  classic: ['Tu as retrouvé un coup dans une partie classique.', 'You found a move in a classic game.', 'Encontraste una jugada en una partida clásica.', 'Você encontrou uma jogada de uma partida clássica.', '你找到了名局中的正解。'],
  memory: ['Tu as terminé une partie de mémoire.', 'You completed a game from memory.', 'Completaste una partida de memoria.', 'Você concluiu uma partida de memória.', '你完成了整局打谱默写。'],
  ritual: ['Tu as terminé ton rituel.', 'You completed your ritual.', 'Completaste tu ritual.', 'Você concluiu seu ritual.', '你完成了今日功课。'],
}

export function PracticePlan({ blocked, canAnalyze, deck, launch, opening, count, guidedCount, game, ritual, children }: Props) {
  const [plan, setPlan] = useState(() => loadPlan())
  const update = (change: Partial<Plan>) => {
    const next = { ...plan, ...change }
    setPlan(next); savePlan(next)
  }
  const { days, success: win, recent } = useMemo(() => week(journal(), Date.now()), [deck])
  const other = useMemo(() => canAnalyze ? transfer(deck, recent, Date.now()) : null, [deck, recent, canAnalyze])
  const { keys, steps } = useMemo(() => session(plan.minutes, deck, Date.now(), canAnalyze, !!count, !!game),
    [plan.minutes, deck, canAnalyze, !!count, !!game]) // eslint-disable-line react-hooks/exhaustive-deps
  const activities: Record<Activity, [string, (() => void) | undefined]> = {
    cards: [ui(`Revoir ${keys.length} position${keys.length > 1 ? 's' : ''}`,
      `Review ${keys.length} position${keys.length > 1 ? 's' : ''}`,
      `Repasar ${keys.length} ${keys.length === 1 ? 'posición' : 'posiciones'}`,
      `Revisar ${keys.length} ${keys.length === 1 ? 'posição' : 'posições'}`, `复习 ${keys.length} 个局面`), () => launch(keys)],
    opening: [ui('Étudier une ouverture', 'Practise an opening', 'Practicar una apertura', 'Praticar uma abertura', '练习布局'), opening],
    count: [guidedCount ? t.learnHome.guided : ui('Estimer le score', 'Estimate the score', 'Estimar el resultado', 'Estimar o placar', '估算目数'), count],
    game: [ui('Jouer sur 9 × 9', 'Play on 9 × 9', 'Jugar en 9 × 9', 'Jogar em 9 × 9', '下 9×9 对局'), game],
  }
  const time = ui('Temps disponible', 'Time available', 'Tiempo disponible', 'Tempo disponível', '可用时间')
  const goal = ui('Jours de pratique par semaine', 'Practice days per week', 'Días de práctica por semana', 'Dias de treino por semana', '每周练习天数')
  const phase = other ? t.exPhases[(['opening', 'middle', 'endgame'] as const)[other.phase]] : ''
  return <>
    <section className="practice-time" aria-label={time}>
      <div className="lab"><span>{time}</span><span /></div>
      <Seg<Minutes> label={time} value={plan.minutes} set={minutes => update({ minutes })}
        options={[[0, ui('Complet', 'Full', 'Completa', 'Completo', '完整')], [3, '3 min'], [10, '10 min'], [25, '25 min']]} />
      {plan.minutes > 0 && <div className="opts">
        <p className="quiet">{ui('Durée indicative. Tu peux t’arrêter après chaque étape.',
          'An estimate. You can stop after any step.',
          'Es una estimación. Puedes parar después de cada paso.',
          'É uma estimativa. Você pode parar após qualquer etapa.', '仅供参考，可在任意步骤后暂停。')}</p>
        {steps.map((key, i) => <button key={key} className={i ? 'btn' : 'btn accent'} disabled={blocked}
          onClick={activities[key][1]}>{activities[key][0]}</button>)}
      </div>}
    </section>
    {!plan.minutes && ritual}
    {children}
    <section className="week-note" aria-label={ui('Cette semaine', 'This week', 'Esta semana', 'Esta semana', '本周')}>
      <div className="lab"><span>{ui('Cette semaine', 'This week', 'Esta semana', 'Esta semana', '本周')}</span>
        <span>{days}{plan.days > 0 ? ` / ${plan.days}` : ''} {(plan.days || days) === 1 ? ui('jour', 'day', 'día', 'dia', '天') : ui('jours', 'days', 'días', 'dias', '天')}</span>
      </div>
      {win && Object.hasOwn(success, win.k) && <p className="say">{ui(...success[win.k])}</p>}
      {other && <div className="opts">
        <p className="quiet">{ui(`${phase} · Applique ce que tu as trouvé sur une autre position.`,
          `${phase} · Apply what you found to another position.`,
          `${phase} · Aplica lo aprendido a otra posición.`,
          `${phase} · Aplique o que aprendeu em outra posição.`, `${phase} · 在另一个局面中运用刚学到的思路。`)}</p>
        <button className="link" disabled={blocked} onClick={() => launch([other.key])}>{other.life
          ? ui('Résoudre un autre tsumego',
            'Solve another life and death problem',
            'Resolver otro problema de vida y muerte',
            'Resolver outro problema de vida e morte', '再做一道死活题')
          : ui('Essayer une autre position', 'Try another position', 'Probar otra posición', 'Tentar outra posição', '再试一个局面')}</button>
      </div>}
      <details className="more">
        <summary>{ui('Objectif hebdomadaire facultatif', 'Optional weekly goal', 'Meta semanal opcional', 'Meta semanal opcional', '可选每周目标')}</summary>
        <div className="opts">
          <p className="quiet">{goal}</p>
          <Seg<number> label={goal} value={plan.days} set={days => update({ days })}
            options={[[0, ui('Aucun', 'Off', 'Sin meta', 'Sem meta', '关闭')], ...[1, 2, 3, 4, 5, 6, 7].map(d => [d, String(d)] as [number, string])]} />
        </div>
      </details>
    </section>
  </>
}
