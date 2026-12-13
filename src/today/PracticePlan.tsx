import { useMemo, useState, type ReactNode } from 'react'
import { type Deck } from '../exercises/deck'
import { lang, t } from '../i18n'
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

const success: Record<Kind, [string, string]> = {
  exercise: ['Tu as trouvé un meilleur coup dans une de tes parties.', 'You found a better move in one of your games.'],
  tsumego: ['Tu as résolu un problème de vie et de mort.', 'You solved a life and death problem.'],
  yose: ['Tu as trouvé le meilleur yose proposé.', 'You found the best suggested endgame move.'],
  count: ['Tu as bien estimé le score d’une position.', 'You estimated a position’s score accurately.'],
  joseki: ['Tu as retrouvé une réponse de joseki.', 'You recalled a joseki response.'],
  fuseki: ['Tu as retrouvé un coup d’ouverture.', 'You recalled an opening move.'],
  classic: ['Tu as retrouvé un coup dans une partie classique.', 'You found a move in a classic game.'],
  memory: ['Tu as terminé une partie de mémoire.', 'You completed a game from memory.'],
  ritual: ['Tu as terminé ton rituel.', 'You completed your ritual.'],
}

export function PracticePlan({ blocked, canAnalyze, deck, launch, opening, count, guidedCount, game, ritual, children }: Props) {
  const [plan, setPlan] = useState(() => loadPlan())
  const update = (change: Partial<Plan>) => {
    const next = { ...plan, ...change }
    setPlan(next); savePlan(next)
  }
  const fr = lang === 'fr'
  const { days, success: win, recent } = useMemo(() => week(journal(), Date.now()), [deck])
  const other = useMemo(() => canAnalyze ? transfer(deck, recent, Date.now()) : null, [deck, recent, canAnalyze])
  const { keys, steps } = useMemo(() => session(plan.minutes, deck, Date.now(), canAnalyze, !!count, !!game),
    [plan.minutes, deck, canAnalyze, !!count, !!game]) // eslint-disable-line react-hooks/exhaustive-deps
  const activities: Record<Activity, [string, (() => void) | undefined]> = {
    cards: [fr ? `Revoir ${keys.length} position${keys.length > 1 ? 's' : ''}` : `Review ${keys.length} position${keys.length > 1 ? 's' : ''}`, () => launch(keys)],
    opening: [fr ? 'Étudier une ouverture' : 'Practise an opening', opening],
    count: [guidedCount ? t.learnHome.guided : fr ? 'Estimer le score' : 'Estimate the score', count],
    game: [fr ? 'Jouer sur 9 × 9' : 'Play on 9 × 9', game],
  }
  const time = fr ? 'Temps disponible' : 'Time available'
  const goal = fr ? 'Jours de pratique par semaine' : 'Practice days per week'
  const phase = other ? t.exPhases[(['opening', 'middle', 'endgame'] as const)[other.phase]] : ''
  return <>
    <section className="practice-time" aria-label={time}>
      <div className="lab"><span>{time}</span><span /></div>
      <Seg<Minutes> label={time} value={plan.minutes} set={minutes => update({ minutes })}
        options={[[0, fr ? 'Complet' : 'Full'], [3, '3 min'], [10, '10 min'], [25, '25 min']]} />
      {plan.minutes > 0 && <div className="opts">
        <p className="quiet">{fr ? 'Durée indicative. Tu peux t’arrêter après chaque étape.' : 'An estimate. You can stop after any step.'}</p>
        {steps.map((key, i) => <button key={key} className={i ? 'btn' : 'btn accent'} disabled={blocked}
          onClick={activities[key][1]}>{activities[key][0]}</button>)}
      </div>}
    </section>
    {!plan.minutes && ritual}
    {children}
    <section className="week-note" aria-label={fr ? 'Cette semaine' : 'This week'}>
      <div className="lab"><span>{fr ? 'Cette semaine' : 'This week'}</span>
        <span>{days}{plan.days > 0 ? ` / ${plan.days}` : ''} {fr ? (plan.days || days) === 1 ? 'jour' : 'jours' : (plan.days || days) === 1 ? 'day' : 'days'}</span>
      </div>
      {win && Object.hasOwn(success, win.k) && <p className="say">{success[win.k][fr ? 0 : 1]}</p>}
      {other && <div className="opts">
        <p className="quiet">{fr ? `${phase} · Applique ce que tu as trouvé sur une autre position.` : `${phase} · Apply what you found to another position.`}</p>
        <button className="link" disabled={blocked} onClick={() => launch([other.key])}>{other.life
          ? fr ? 'Résoudre un autre tsumego' : 'Solve another life and death problem'
          : fr ? 'Essayer une autre position' : 'Try another position'}</button>
      </div>}
      <details className="more">
        <summary>{fr ? 'Objectif hebdomadaire facultatif' : 'Optional weekly goal'}</summary>
        <div className="opts">
          <p className="quiet">{goal}</p>
          <Seg<number> label={goal} value={plan.days} set={days => update({ days })}
            options={[[0, fr ? 'Aucun' : 'Off'], ...[1, 2, 3, 4, 5, 6, 7].map(d => [d, String(d)] as [number, string])]} />
        </div>
      </details>
    </section>
  </>
}
