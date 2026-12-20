import { ui } from '../i18n/ui'
import { useLayoutEffect, useRef } from 'react'
import { lang, t } from '../i18n'
import { isMobile } from '../platform'
import { gtp } from '../katago'
import { Seg } from '../Seg'
import { type FirstSteps, instructions, lessonTitles, progress, STEPS, tapHint } from './firstSteps'
import { captureName } from './CapturePanel'
import './firstSteps.css'

type LessonControls = {
  guide: FirstSteps; jump: (i: number) => void; redraw: () => void; pass: () => void; start: () => void; practice: () => void
}

/** On phones the action lives beside Back, outside the scrolling explanation. */
export function LessonAction({ guide, jump, redraw, pass, start }: LessonControls) {
  const { step, done, game } = guide
  if (done) return <button className="ink-action" onClick={() => step === STEPS ? start() : jump(step + 1)}>
    {step === STEPS ? ui('Jouer en 9 × 9', 'Play on 9 × 9', 'Jugar en 9 × 9', 'Jogar em 9 × 9') : ui('Continuer', 'Continue', 'Continuar', 'Continuar')}</button>
  if (step !== 5) return null
  if (!game.ended) return <button className="ink-action" onClick={pass}>{t.pass}</button>
  return <div className="folio-row lesson-count" role="group" aria-label={ui('Points de Noir', 'Black’s points', 'Puntos de Negro', 'Pontos das pretas')}>
    {[9, 18, 27].map(n => <button key={n} onClick={() => { guide.count(n); redraw() }}>{n}</button>)}
  </div>
}

export function FirstStepsPanel(props: LessonControls & { feedback: string }) {
  const { guide, feedback, jump, redraw } = props
  const { step, done, game, group } = guide
  const { title, text } = instructions(lang, guide)
  const reached = Math.max(progress(), step + Number(done))
  const menu = useRef<HTMLDetailsElement>(null)
  // A fresh lesson should start with the prompt even if the previous one was scrolled.
  useLayoutEffect(() => {
    if (!isMobile || !menu.current) return
    menu.current.open = false
    const panel = menu.current.closest('.body')
    if (panel) panel.scrollTop = 0
  }, [guide])
  const go = (index: number) => {
    if (menu.current?.open) {
      menu.current.open = false
      menu.current.querySelector('summary')?.focus()
    }
    jump(index)
  }
  const count = group?.liberties.length ?? 0
  const hintable = step >= 1 && step <= 3 && !done
  return <section className="folio first-steps" aria-label={title}>
    <details className="lesson-index" ref={menu}>
      <summary>
        <span>{ui('Premiers gestes', 'First steps', 'Primeros pasos', 'Primeiros passos')}</span>
        <span>{step < STEPS ? (step + 1) + ' / ' + STEPS : '9 × 9'}</span>
        <svg aria-hidden="true" viewBox="0 0 16 16"><path d="m3 6 5 5 5-5" /></svg>
      </summary>
      <ol>{lessonTitles(lang).map((name, i) => <li key={i}>
        <button disabled={i > reached || i === step} aria-current={i === step ? 'step' : undefined} onClick={() => go(i)}>
          <span>{i < STEPS ? i + 1 : '9×9'}</span>{name}
          {i < reached && <span aria-label={ui('Terminé', 'Completed', 'Completado', 'Concluído')}>✓</span>}
        </button>
      </li>)}</ol>
    </details>
    <div className="lesson-path" aria-hidden="true">
      {Array.from({ length: STEPS }, (_, i) => <i key={i} data-state={i < reached ? 'complete' : i === step ? 'active' : undefined} />)}
    </div>
    <h2>{title}</h2>
    {guide.canCompare && <Seg<number> label={ui('Revoir le coup', 'Replay the move', 'Revisar la jugada', 'Rever a jogada')} value={guide.before ? 0 : 1}
      options={[[0, ui('Avant le coup', 'Before the move', 'Antes de la jugada', 'Antes da jogada')], [1, ui('Après le coup', 'After the move', 'Después de la jugada', 'Depois da jogada')]]}
      set={v => { guide.compareBefore(v === 0); redraw() }} />}
    <div role="status" aria-atomic="true" className="lesson-text">
      <p>{text}{isMobile && step === 0 && !done && ' ' + tapHint()}</p>
      {feedback && <p className="lesson-feedback">{feedback}</p>}
      {step === 1 && !done && <p className="quiet">
        {ui(`Libertés repérées · ${guide.found.length} / 2`,
          `Liberties found · ${guide.found.length} / 2`,
          `Libertades encontradas · ${guide.found.length} / 2`,
          `Liberdades encontradas · ${guide.found.length} / 2`)}
      </p>}
      {group && (guide.reveal || step === STEPS) && <div className="lesson-group">
        <span><i className={group.sign === 1 ? 'black' : 'white'} aria-hidden="true" />
          {t.color(group.sign)} · {gtp(group.point, game.info.size)}</span>
        <b>{count} {count === 1 ? ui('liberté', 'liberty', 'libertad', 'liberdade') : ui('libertés', 'liberties', 'libertades', 'liberdades')}</b>
        {guide.reveal && <ol>{group.liberties.map((v, i) => <li key={i}><span>{i + 1}</span>{gtp(v, game.info.size)}</li>)}</ol>}
      </div>}
    </div>
    {hintable && <button className="link lesson-hint" aria-pressed={guide.assisted}
      onClick={() => { guide.assisted = !guide.assisted; redraw() }}>
      {guide.assisted ? ui('Masquer l’indice', 'Hide hint', 'Ocultar pista', 'Ocultar dica') : ui('Voir un indice', 'Show a hint', 'Ver una pista', 'Ver dica')}
    </button>}
    {step === STEPS && done && <button className="ink-action" onClick={props.practice}>{captureName()} · 5 × 5</button>}
    {!isMobile && <LessonAction {...props} jump={go} />}
    {step === 5 && !done && guide.correction &&
      <p role="status">{ui('Compte les deux colonnes marquées, neuf points chacune.',
        'Count the two marked columns, nine points each.',
        'Cuenta las dos columnas marcadas, con nueve puntos cada una.',
        'Conte as duas colunas marcadas, com nove pontos em cada uma.')}</p>}
    <div className="lesson-nav">
      {step > 0 && <button className="link" onClick={() => go(step - 1)}>← {ui('Précédent', 'Previous', 'Anterior', 'Anterior')}</button>}
      <button className="link" onClick={() => go(step)}>{ui('Recommencer', 'Try again', 'Reintentar', 'Tentar de novo')}</button>
    </div>
  </section>
}
