import { useRef, useState, type ReactNode } from 'react'
import { Icon } from '../Icon'
import { lang } from '../i18n'
import { load, type Kind } from '../journal'
import { calendar, practiceWeeks, results, type PracticeWeek } from './history'
import './practiceLog.css'

const labels: Record<Exclude<Kind, 'ritual'>, [string, string]> = {
  exercise: ['Coups de tes parties', 'Moves from your games'],
  tsumego: ['Vie et mort', 'Life and death'],
  yose: ['Yose', 'Endgame'],
  joseki: ['Joseki', 'Joseki'],
  fuseki: ['Fuseki', 'Fuseki'],
  count: ['Comptage', 'Counting'],
  classic: ['Coups de maîtres', 'Classic game moves'],
  memory: ['Parties terminées de mémoire', 'Memory games completed'],
}

/** A read-only view of the training journal. A week is the default, a day is a reversible filter. */
export function PracticeLog({ empty = null }: { empty?: ReactNode }) {
  const [weeks] = useState(() => practiceWeeks(load(), Date.now()))
  return weeks.length ? <WeekReader weeks={weeks} /> : empty
}

export function WeekReader({ weeks }: { weeks: PracticeWeek[] }) {
  const [index, setIndex] = useState(0)
  const [day, select] = useState<number | null>(null)
  const selected = useRef<HTMLButtonElement>(null)
  const fr = lang === 'fr', locale = fr ? 'fr-FR' : 'en-GB'
  const week = weeks[index], dates = calendar(week)
  const { entries, rituals } = results(week, day)
  const range = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' })
  const full = new Intl.DateTimeFormat(locale, { dateStyle: 'full' })
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' })
  const caption = range.formatRange?.(dates[0].date, dates[6].date) ?? `${range.format(dates[0].date)} – ${range.format(dates[6].date)}`
  const days = (n: number) => fr ? `${n} jour${n > 1 ? 's' : ''}` : `${n} day${n > 1 ? 's' : ''}`
  const arrow = (step: 1 | -1) => {
    const label = step === 1
      ? fr ? 'Semaine de pratique précédente' : 'Previous practice week'
      : fr ? 'Semaine de pratique suivante' : 'Next practice week'
    const target = index + step
    return <button type="button" title={label} aria-label={label} aria-disabled={!weeks[target]}
      onClick={() => { if (weeks[target]) { select(null); setIndex(target) } }}>
      <Icon name={step === 1 ? 'chevron-left' : 'chevron-right'} />
    </button>
  }
  const title = fr ? 'Journal de pratique' : 'Practice journal'
  return <section className="progress practice-log" aria-label={title}>
    <div className="lab"><span>{title}</span><span>{days(week.days.size)}</span></div>
    <div className="week-range">
      {weeks.length > 1 && arrow(1)}
      <h3 aria-live="polite">{caption}</h3>
      {weeks.length > 1 && arrow(-1)}
    </div>
    <div className="week-days" role="group" aria-label={fr ? 'Filtrer par jour de pratique' : 'Filter by practice day'}>
      {dates.map(({ date, active }, i) => {
        const inner = <><span>{weekday.format(date).replace(/\.$/, '')}</span><b>{date.getDate()}</b></>
        return active
          ? <button type="button" ref={day === i ? selected : null} key={i} aria-label={full.format(date)} title={full.format(date)}
            aria-pressed={day === i} onClick={() => select(day === i ? null : i)}>{inner}</button>
          : <span key={i} aria-hidden="true">{inner}</span>
      })}
    </div>
    <div className="week-heading">
      <span>{day === null ? fr ? 'Choisis une pierre pour revoir la journée.' : 'Choose a stone to see that day.' : full.format(dates[day].date)}</span>
      {day !== null && <button className="link" onClick={() => { selected.current?.focus(); select(null) }}>{fr ? 'Toute la semaine' : 'Full week'}</button>}
    </div>
    <div className="week-summary" aria-live="polite" aria-atomic="true">
      {entries.length > 0 && <table>
        <thead><tr><th scope="col">{fr ? 'Exercice' : 'Activity'}</th>
          <th scope="col">{fr ? 'Réussites / essais' : 'Successes / attempts'}</th></tr></thead>
        <tbody>{entries.map(({ kind, done, attempts }) =>
          <tr key={kind}><th scope="row">{labels[kind][fr ? 0 : 1]}</th>
            <td>{done} {fr ? 'sur' : 'of'} {attempts}</td></tr>)}</tbody>
      </table>}
      {rituals > 0 && <p>{fr ? 'Rituel terminé' : 'Ritual completed'}{day === null && ` · ${days(rituals)}`}</p>}
    </div>
  </section>
}
