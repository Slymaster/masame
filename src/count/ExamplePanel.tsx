import { useLayoutEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { t } from '../i18n'
import { Icon } from '../Icon'
import { isMobile } from '../platform'
import { EXAMPLES, reveal, startExample, type Attempt, type tally } from './examples'
import './examples.css'

interface Props {
  attempt: Attempt; totals: ReturnType<typeof tally>
  change: Dispatch<SetStateAction<Attempt | null>>
}

/** The mobile caption stays next to the territory, even when the score table scrolls. */
export function touchHint({ lesson, hint, picked }: Attempt) {
  const c = t.countExamples
  if (picked !== null) return (picked === lesson.result.lead ? c.right + ' · ' : '') + c.result(lesson.result.lead)
  if (hint === 'stone') return c.touchStone
  if (hint === null) return c.touchStart
  const area = lesson.areas[hint]
  return area.owner ? c.area(area.owner, area.points.length) : c.touchNeutral(area.points.length)
}

/** Stay alongside Back, even when a magnified lesson has to scroll. */
export function CountAction({ attempt, totals, change }: Props) {
  const { index } = attempt.lesson, c = t.countExamples
  if (attempt.picked !== null) {
    const next = (index + 1) % EXAMPLES
    return <button className="act accent count-action" onClick={() => change(startExample(next))}>
      <Icon name={next ? 'chevron-right' : 'book'} />{next ? c.next : c.restart}
    </button>
  }
  return <button className="act accent count-action" onClick={() => change(a => a && (totals.complete ? startExample(index) : reveal(a)))}>
    <Icon name={totals.complete ? 'eye-off' : 'target'} />{totals.complete ? c.reset : c.reveal}
  </button>
}

export function ExamplePanel({ attempt, totals, change, resume }: Props & { resume: boolean }) {
  const c = t.countExamples
  const { lesson, hint, picked } = attempt
  const { index, result, captures, komi, areas } = lesson
  const solved = picked !== null
  const correct = picked === result.lead
  const area = typeof hint === 'number' ? areas[hint] : null
  const partial = (s: typeof totals.black) => s.complete ? c.number(s.n) : s.n ? c.number(s.n) + '…' : '–'
  const heading = useRef<HTMLHeadingElement>(null)
  // Only hand focus over when the current keyboard controls have been replaced.
  const previous = useRef(attempt)
  useLayoutEffect(() => {
    if (previous.current.picked !== picked || previous.current.lesson.index !== index) heading.current?.focus()
    previous.current = attempt
  }, [attempt, picked, index])

  return <section className="rv count-example" aria-label={c.title}>
    <div className="lab"><span>{c.title}</span><span>{index + 1} / {EXAMPLES}</span></div>
    <h2 tabIndex={-1} ref={heading}>{solved && !isMobile
      ? (correct ? c.right + ' · ' : '') + c.result(result.lead)
      : c.ideas[index]}</h2>
    <table aria-label={c.ideas[index]}>
      <thead><tr><td>{isMobile && t.rules.japanese}</td><th scope="col"><i className="black" />{t.black}</th><th scope="col"><i />{t.white}</th></tr></thead>
      <tbody>
        <tr><th scope="row">{c.territory}</th><td>{partial(totals.black)}</td><td>{partial(totals.white)}</td></tr>
        <tr><th scope="row">{c.prisoners}</th><td>{captures.black}</td><td>{captures.white}</td></tr>
        {komi > 0 && <tr><th scope="row">{c.komi}</th><td>–</td><td>{c.number(komi)}</td></tr>}
      </tbody>
      {solved && <tfoot><tr><th scope="row">{c.total}</th><td>{c.number(result.black.total)}</td><td>{c.number(result.white.total)}</td></tr></tfoot>}
    </table>
    {solved ? <>
      <p role="status">{!correct && c.picked(c.result(picked)) + ' '}{c.why[index]}</p>
      {index + 1 === EXAMPLES && !resume && !isMobile && <p className="more">{c.more}</p>}
    </> : <>
      {!isMobile && <div className="count-aid">
        <p role="status">{hint === 'stone' ? c.stone : area ? c.area(area.owner, area.points.length) : c.start}</p>
      </div>}
      <div className="count-choices" role="group" aria-label={c.question}>
        <p>{c.question}</p>
        {lesson.choices.map(lead => <button key={lead} onClick={() => change({ ...attempt, picked: lead })}>{c.result(lead)}</button>)}
      </div>
    </>}
    {resume && <button className="link" onClick={() => change(null)}>{c.games}</button>}
  </section>
}
