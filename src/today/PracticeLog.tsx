import { ui } from '../i18n/ui'
import { useRef, useState, type ReactNode } from 'react'
import { Icon } from '../Icon'
import { load, type Kind } from '../journal'
import { calendar, practiceWeeks, results, type PracticeWeek } from './history'
import './practiceLog.css'

const labels: Record<Exclude<Kind, 'ritual'>, [string, string, string, string, string]> = {
  exercise: ['Coups de tes parties', 'Moves from your games', 'Jugadas de tus partidas', 'Jogadas das suas partidas', '你对局中的着法'],
  tsumego: ['Vie et mort', 'Life and death', 'Vida y muerte', 'Vida e morte', '死活'],
  yose: ['Yose', 'Endgame', 'Final', 'Final', '官子'],
  joseki: ['Joseki', 'Joseki', 'Joseki', 'Joseki', '定式'],
  fuseki: ['Fuseki', 'Fuseki', 'Fuseki', 'Fuseki', '布局'],
  count: ['Comptage', 'Counting', 'Conteo', 'Contagem', '数目'],
  classic: ['Coups de maîtres', 'Classic game moves', 'Jugadas de maestros', 'Jogadas dos mestres', '名局选点'],
  memory: ['Parties terminées de mémoire', 'Memory games completed', 'Partidas de memoria completadas', 'Partidas de memória concluídas', '打谱默写完成'],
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
  const locale = ui('fr-FR', 'en-GB', 'es-419', 'pt-BR', 'zh-CN')
  const week = weeks[index], dates = calendar(week)
  const { entries, rituals } = results(week, day)
  const range = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' })
  const full = new Intl.DateTimeFormat(locale, { dateStyle: 'full' })
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' })
  const caption = range.formatRange?.(dates[0].date, dates[6].date) ?? `${range.format(dates[0].date)} – ${range.format(dates[6].date)}`
  const days = (n: number) => ui(`${n} jour${n > 1 ? 's' : ''}`, `${n} day${n > 1 ? 's' : ''}`, `${n} día${n === 1 ? '' : 's'}`, `${n} dia${n === 1 ? '' : 's'}`, `${n} 天`)
  const arrow = (step: 1 | -1) => {
    const label = step === 1
      ? ui('Semaine de pratique précédente', 'Previous practice week', 'Semana de práctica anterior', 'Semana de treino anterior', '上一周练习')
      : ui('Semaine de pratique suivante', 'Next practice week', 'Semana de práctica siguiente', 'Próxima semana de treino', '下一周练习')
    const target = index + step
    return <button type="button" title={label} aria-label={label} aria-disabled={!weeks[target]}
      onClick={() => { if (weeks[target]) { select(null); setIndex(target) } }}>
      <Icon name={step === 1 ? 'chevron-left' : 'chevron-right'} />
    </button>
  }
  const title = ui('Journal de pratique', 'Practice journal', 'Diario de práctica', 'Diário de treino', '练习日志')
  return <section className="progress practice-log" aria-label={title}>
    <div className="lab"><span>{title}</span><span>{days(week.days.size)}</span></div>
    <div className="week-range">
      {weeks.length > 1 && arrow(1)}
      <h3 aria-live="polite">{caption}</h3>
      {weeks.length > 1 && arrow(-1)}
    </div>
    <div className="week-days" role="group" aria-label={ui('Filtrer par jour de pratique', 'Filter by practice day', 'Filtrar por día de práctica', 'Filtrar por dia de treino', '按练习日期筛选')}>
      {dates.map(({ date, active }, i) => {
        const inner = <><span>{weekday.format(date).replace(/\.$/, '')}</span><b>{date.getDate()}</b></>
        return active
          ? <button type="button" ref={day === i ? selected : null} key={i} aria-label={full.format(date)} title={full.format(date)}
            aria-pressed={day === i} onClick={() => select(day === i ? null : i)}>{inner}</button>
          : <span key={i} aria-hidden="true">{inner}</span>
      })}
    </div>
    <div className="week-heading">
      <span>{day === null ? ui('Choisis une pierre pour revoir la journée.',
        'Choose a stone to see that day.',
        'Elige una piedra para ver ese día.',
        'Escolha uma pedra para ver o dia.', '选择一颗棋子查看当天练习。') : full.format(dates[day].date)}</span>
      {day !== null && <button className="link" onClick={() => { selected.current?.focus(); select(null) }}>{ui('Toute la semaine', 'Full week', 'Semana completa', 'Semana inteira', '整周')}</button>}
    </div>
    <div className="week-summary" aria-live="polite" aria-atomic="true">
      {entries.length > 0 && <table>
        <thead><tr><th scope="col">{ui('Exercice', 'Activity', 'Actividad', 'Atividade', '练习项目')}</th>
          <th scope="col">{ui('Réussites / essais', 'Successes / attempts', 'Aciertos / intentos', 'Acertos / tentativas', '成功 / 尝试')}</th></tr></thead>
        <tbody>{entries.map(({ kind, done, attempts }) =>
          <tr key={kind}><th scope="row">{ui(...labels[kind])}</th>
            <td>{done} {ui('sur', 'of', 'de', 'de', '/')} {attempts}</td></tr>)}</tbody>
      </table>}
      {rituals > 0 && <p>{ui('Rituel terminé', 'Ritual completed', 'Ritual completado', 'Ritual concluído', '已完成每日功课')}{day === null && ` · ${days(rituals)}`}</p>}
    </div>
  </section>
}
