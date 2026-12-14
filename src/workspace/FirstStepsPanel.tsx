import { useLayoutEffect, useRef } from 'react'
import { lang, t } from '../i18n'
import { gtp } from '../katago'
import { isMobile } from '../platform'
import { Seg } from '../Seg'
import { type FirstSteps, instructions, lessonTitles, progress, STEPS } from './firstSteps'
import './firstSteps.css'

type LessonControls = {
  guide: FirstSteps; jump: (i: number) => void; redraw: () => void; pass: () => void; start: () => void
}

/** On phones the action lives beside Back, outside the scrolling explanation. */
export function LessonAction({ guide, jump, redraw, pass, start }: LessonControls) {
  const fr = lang === 'fr', { step, done, game } = guide
  if (done) return <button className="ink-action" onClick={() => step === STEPS ? start() : jump(step + 1)}>
    {step === STEPS ? fr ? 'Jouer en 9 × 9' : 'Play on 9 × 9' : fr ? 'Continuer' : 'Continue'}</button>
  if (step !== 5) return null
  if (!game.ended) return <button className="ink-action" onClick={pass}>{t.pass}</button>
  return <div className="folio-row lesson-count" role="group" aria-label={fr ? 'Points de Noir' : 'Black’s points'}>
    {[9, 18, 27].map(n => <button key={n} onClick={() => { guide.count(n); redraw() }}>{n}</button>)}
  </div>
}

export function FirstStepsPanel(props: LessonControls & { feedback: string }) {
  const { guide, feedback, jump, redraw } = props
  const fr = lang === 'fr', { step, done, game, group } = guide
  const { title, text } = instructions(fr, guide)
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
        <span>{fr ? 'Premiers gestes' : 'First steps'}</span>
        <span>{step < STEPS ? (step + 1) + ' / ' + STEPS : '9 × 9'}</span>
        <svg aria-hidden="true" viewBox="0 0 16 16"><path d="m3 6 5 5 5-5" /></svg>
      </summary>
      <ol>{lessonTitles(fr).map((name, i) => <li key={i}>
        <button disabled={i > reached || i === step} aria-current={i === step ? 'step' : undefined} onClick={() => go(i)}>
          <span>{i < STEPS ? i + 1 : '9×9'}</span>{name}
          {i < reached && <span aria-label={fr ? 'Terminé' : 'Completed'}>✓</span>}
        </button>
      </li>)}</ol>
    </details>
    <div className="lesson-path" aria-hidden="true">
      {Array.from({ length: STEPS }, (_, i) => <i key={i} data-state={i < reached ? 'complete' : i === step ? 'active' : undefined} />)}
    </div>
    <h2>{title}</h2>
    {guide.canCompare && <Seg<number> label={fr ? 'Revoir le coup' : 'Replay the move'} value={guide.before ? 0 : 1}
      options={[[0, fr ? 'Avant le coup' : 'Before the move'], [1, fr ? 'Après le coup' : 'After the move']]}
      set={v => { guide.compareBefore(v === 0); redraw() }} />}
    <div role="status" aria-atomic="true" className="lesson-text">
      <p>{isMobile && step === 0 && !done
        ? (fr ? 'Noir commence. Touche deux fois le croisement A.' : 'Black goes first. Tap the intersection marked A twice.')
        : text}</p>
      {feedback && <p className="lesson-feedback">{feedback}</p>}
      {step === 1 && !done && <p className="quiet">
        {fr ? `Libertés repérées · ${guide.found.length} / 2` : `Liberties found · ${guide.found.length} / 2`}
      </p>}
      {group && (guide.reveal || step === STEPS) && <div className="lesson-group">
        <span><i className={group.sign === 1 ? 'black' : 'white'} aria-hidden="true" />
          {t.color(group.sign)} · {gtp(group.point, game.info.size)}</span>
        <b>{count} {fr ? count === 1 ? 'liberté' : 'libertés' : count === 1 ? 'liberty' : 'liberties'}</b>
        {guide.reveal && <ol>{group.liberties.map((v, i) => <li key={i}><span>{i + 1}</span>{gtp(v, game.info.size)}</li>)}</ol>}
      </div>}
    </div>
    {hintable && <button className="link lesson-hint" aria-pressed={guide.assisted}
      onClick={() => { guide.assisted = !guide.assisted; redraw() }}>
      {guide.assisted ? fr ? 'Masquer l’indice' : 'Hide hint' : fr ? 'Voir un indice' : 'Show a hint'}
    </button>}
    {!isMobile && <LessonAction {...props} jump={go} />}
    {step === 5 && !done && guide.correction &&
      <p role="status">{fr ? 'Compte les deux colonnes marquées, neuf points chacune.' : 'Count the two marked columns, nine points each.'}</p>}
    <div className="lesson-nav">
      {step > 0 && <button className="link" onClick={() => go(step - 1)}>← {fr ? 'Précédent' : 'Previous'}</button>}
      <button className="link" onClick={() => go(step)}>{fr ? 'Recommencer' : 'Try again'}</button>
    </div>
  </section>
}
