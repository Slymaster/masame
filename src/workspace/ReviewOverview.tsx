import { useMemo, useRef } from 'react'
import type { MoveNumberMode, MoveNumberNote } from '../board/moveNumbers'
import { CatIcon } from '../CatIcon'
import { CATS, type Cat } from '../classify'
import type { Game } from '../game'
import { Icon } from '../Icon'
import { t } from '../i18n'
import { gtp } from '../katago'
import type { Moment } from '../review'
import { MoveTrack, PhaseNav, Timeline, type TimelineProps } from '../Timeline'
import { height, reviewCourse, type Course, type Lead } from './reviewCourse'
import './reviewCourse.css'

interface Summary {
  scores: { acc: number | null; n: Record<Cat, number> }[]
  current?: Cat
  next: (c: Cat) => void
}

export function CategoryTable({ scores, current, next }: Summary) {
  return <div className="rv-report">
    <ul className="phases">
      <li className="rv-head"><span /><b>{t.black}</b><b>{t.white}</b></li>
      <li className="rv-acc"><span>{t.accuracy}</span>{scores.map((x, i) => <b key={i}>{t.accuracyOf(x.acc)}</b>)}</li>
      {CATS.map(c => <li key={c}><button className="rv-row" disabled={!scores[0].n[c] && !scores[1].n[c]} onClick={() => next(c)}
        aria-current={current === c || undefined} title={t.reportNext(t.cats[c])}>
        <CatIcon cat={c} size={20} /><span>{t.cats[c]}</span>{scores.map((x, i) => <b key={i} className={x.n[c] ? undefined : 'z'}>{x.n[c]}</b>)}
      </button></li>)}
    </ul>
  </div>
}

function estimate(value: Lead) {
  const l = t.reviewCourse
  return value === undefined ? l.missing : Math.abs(value) < .05 ? l.even : l.lead(value)
}
function moveName(game: Game, i: number) {
  const m = game.moves[i - 1]
  if (!m || m.setup) return i ? t.libraryPreview.position : t.reviewCourse.start
  return m.vertex ? t.libraryPreview.move(m.sign, gtp(m.vertex, game.info.size)) : t.color(m.sign) + ' ' + t.passed
}

/** The native timeline is still the one slider. Align the artwork with both 6 px thumb margins. */
function Graph({ course, at, moments }: { course: Course; at: number; moments: Moment[] }) {
  const { leads, scale, line, area } = course
  const left = (index: number) => 100 * index / Math.max(1, leads.length - 1) + '%'
  const dot = (index: number) => ({ left: left(index), top: height(leads[index]!, scale) + '%' })
  return <span className="lead-graph" aria-hidden="true">
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none" fill="none">
      <path d="M0 6H1000M0 94H1000" stroke="var(--rule)" vectorEffect="non-scaling-stroke" />
      <path d="M0 50H1000" stroke="var(--muted)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
      <path d={area} fill="var(--accent)" opacity=".14" />
      <path d={line} stroke="var(--accent)" strokeWidth="1.8" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
    <span className="lead-axis"><span>{scale}</span><span>0</span><span>{scale}</span></span>
    {leads.map((sample, j) => sample !== undefined && leads[j - 1] === undefined && leads[j + 1] === undefined &&
      <span key={j} className="lead-sample" style={dot(j)} />)}
    {moments.map(m => leads[m.at + 1] !== undefined && <span key={m.at} className="lead-pin" style={dot(m.at + 1)} />)}
    <span className="lead-rule" style={{ left: left(at) }} />
    {leads[at] !== undefined && <span className="lead-dot" style={dot(at)} />}
  </span>
}

interface ReplayProps { g: Game; go: (at: number) => void; samples?: Lead[] }
const empty: Lead[] = []

/** A separate replay only moves the supplied cursor. No analysis request,
 * review mark, exercises or variations are created while browsing. */
export function TouchReplay({ g, go, samples = empty }: ReplayProps) {
  const chart = useMemo(() => reviewCourse(g.moves, g.info.size, samples), [g.moves, g.info.size, samples])
  return <div className="review-course touch-replay">
    <CourseNavigation history={{ g, go }} chart={chart} moments={[]} />
  </div>
}

function CourseNavigation({ history, chart, moments, compareHere, moveNumberMode = 'off', moveNumberNotes, onCycleMoveNumbers }: {
  history: TimelineProps | Pick<TimelineProps, 'g' | 'go'>; chart: Course; moments: Moment[]; compareHere?: (at: number) => void
  moveNumberMode?: MoveNumberMode; moveNumberNotes?: MoveNumberNote[]; onCycleMoveNumbers?: () => void
}) {
  const l = t.reviewCourse, { g, go } = history
  const top = useRef<HTMLDivElement>(null)
  const visit = (at: number) => {
    go(at)
    // Keep the estimate and all phase controls together in a short or zoomed sidebar.
    const title = top.current, pane = title?.closest('.body')
    if (title && pane && title.getBoundingClientRect().top < pane.getBoundingClientRect().top) {
      title.scrollIntoView({ block: 'start', inline: 'nearest' })
    }
  }
  const i = g.cursor, current = chart.leads[i], before = chart.leads[i - 1]
  const compare = !!g.lastMove && current !== undefined && before !== undefined
  const where = [i ? t.move(chart.numbers[i]) : '', moveName(g, i)].filter(Boolean).join(' · ')
  const valueText = [where, compare && l.before + ' ' + estimate(before), compare ? l.after + ' ' + estimate(current) : estimate(current)].filter(Boolean).join(' · ')
  const compareTitle = l.compareBefore(chart.numbers[i])
  const compareBtn = compare && compareHere ? <button type="button" className="link course-compare"
    onClick={() => compareHere(i - 1)} title={compareTitle} aria-label={compareTitle}>{l.compare}</button> : null
  const moveNumLabel = moveNumberMode === 'last10'
    ? l.moveNumsLast10
    : moveNumberMode === 'all'
      ? l.moveNumsAll
      : l.moveNumsOff
  const moveNumBtn = onCycleMoveNumbers ? <button type="button"
    className={`mv-num-toggle${moveNumberMode !== 'off' ? ' on' : ''}`}
    aria-pressed={moveNumberMode !== 'off'}
    aria-label={l.moveNumsTitle(moveNumberMode)}
    title={l.moveNumsTitle(moveNumberMode)}
    onClick={e => { onCycleMoveNumbers(); if (e.detail > 0) e.currentTarget.blur() }}>{moveNumLabel}</button> : null
  const action = (compareBtn || moveNumBtn) ? <span className="tl-actions">{compareBtn}{moveNumBtn}</span> : null
  const plot = chart.line ? { name: l.history, valueText, action, graphic: <Graph course={chart} at={i} moments={moments} /> } : undefined
  return <>
    {plot && <>
      <div className="lead-title" ref={top}><span>{l.title}</span><span>{where}</span></div>
      <div className="lead-numbers" title={valueText}>
        {compare && <><span>{estimate(before)}</span><span aria-hidden="true">→</span></>}
        <b>{estimate(current)}</b>
      </div>
    </>}
    {'relocate' in history ? <Timeline {...history} go={go} plot={plot} /> : <>
      <MoveTrack g={g} go={go} plot={plot} />
      <PhaseNav g={g} go={visit} />
    </>}
    {moveNumberNotes && moveNumberNotes.length > 0 && (
      <div className="mv-num-legend">
        {moveNumberNotes.map((n, idx) => (
          <span key={idx} className="mv-num-legend-item">
            <span className={`mv-num-stone ${n.moveSign === 1 ? 'b' : 'w'}`}>{n.move}</span>
            <span>{l.samePoint}</span>
            <span className={`mv-num-stone ${n.targetSign === 1 ? 'b' : 'w'}`}>{n.target}</span>
          </span>
        ))}
      </div>
    )}
    {chart.swings.length > 0 && <div className="course-peaks">
      <p>{chart.swings.length > 1 ? l.changes : l.single}</p>
      <div>{chart.swings.map(s => <button key={s.phase} type="button" aria-current={s.at === i || undefined}
        onClick={() => visit(s.at)} title={l.jump(s.move)}>
        <span>{l.phases[s.phase]}</span><b>{t.move(s.move)}</b>
      </button>)}</div>
    </div>}
  </>
}

export function ReviewOverview({ history, samples, moments, study, why, compareHere, moveNumberMode, moveNumberNotes, onCycleMoveNumbers, ...summary }: Summary & {
  history: TimelineProps; samples: Lead[]; moments: Moment[]; why?: string; compareHere?: (at: number) => void; study: (k: number) => void
  moveNumberMode?: MoveNumberMode; moveNumberNotes?: MoveNumberNote[]; onCycleMoveNumbers?: () => void
}) {
  const l = t.reviewCourse, { g } = history
  const chart = useMemo(() => reviewCourse(g.moves, g.info.size, samples), [g.moves, g.info.size, samples])
  return <div className="review-course">
    <CourseNavigation history={history} chart={chart} moments={moments} compareHere={compareHere}
      moveNumberMode={moveNumberMode} moveNumberNotes={moveNumberNotes} onCycleMoveNumbers={onCycleMoveNumbers} />
    {why && <p className="say rv-why">{why}</p>}
    {moments.length ? <div className="course-lessons">
      <p>{t.keyMoments} · {l.deeper}</p>
      {moments.map((m, k) => <button key={m.at} type="button" onClick={() => study(k)}
        title={l.try(chart.numbers[m.at + 1])}
        aria-label={[l.try(chart.numbers[m.at + 1]), moveName(g, m.at + 1), l.loss(m.loss)].join(' · ')}>
        <span className={m.sign === 1 ? 'course-stone' : 'course-stone white'} />
        <b>{t.move(chart.numbers[m.at + 1])}</b><span>{moveName(g, m.at + 1)}</span>
        <span className="course-loss">{l.loss(m.loss)}</span><Icon name="chevron-right" />
      </button>)}
    </div> : <p className="quiet course-none">{l.none}</p>}
    <details className="course-breakdown">
      <summary title={l.detail}>
        <span>{t.accuracy}</span>{summary.scores.map((x, j) => <b key={j}>
          <span className={j ? 'course-stone white' : 'course-stone'} role="img" aria-label={j ? t.white : t.black} />
          {t.accuracyOf(x.acc)}
        </b>)}<Icon name="chevron-right" />
      </summary>
      <CategoryTable {...summary} />
    </details>
    {chart.line && <details className="course-key">
      <summary>{l.why}<Icon name="chevron-right" /></summary>
      <p>{l.guide}</p><p>{l.limits}</p>
    </details>}
  </div>
}
