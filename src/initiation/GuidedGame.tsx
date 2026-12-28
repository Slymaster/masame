import { useState, type KeyboardEvent } from 'react'
import { t } from '../i18n'
import { ui } from '../i18n/ui'
import type { Game, Vertex } from '../game'
import { gtp } from '../katago'
import { StoneDiagram } from '../workspace/PositionDiagram'
import { attempt, choices, lessonScore, passStep, startLesson, type Attempt } from './lesson'
import { feedbackText, prompt, stageName } from './copy'
import './guided.css'

const points = Array.from({ length: 81 }, (_, i): Vertex => [i % 9, Math.floor(i / 9)])
const letters = Array.from('ABCDEFGHJ')

function LessonBoard({ game, hints, play }: {
  game: Game; hints: string[]; play?: (v: Vertex) => void
}) {
  const [focus, setFocus] = useState(40)
  const last = game.lastMove?.vertex
  const territory = game.ended ? lessonScore(game).territory : null
  const navigate = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 }[e.key]
    if (!offset) return
    e.preventDefault()
    const next = i + offset
    if (!points[next] || (Math.abs(offset) === 1 && points[i][1] !== points[next][1])) return
    const button = e.currentTarget.parentElement?.children[next] as HTMLButtonElement
    button.focus({ preventScroll: true })
  }
  return <div className="guided-board">
    <StoneDiagram board={game.board.signMap} label={game.ended ? t.countExamples.territory : t.move(game.cursor)}>
      <g fontSize=".31" textAnchor="middle" fill="#503315">
        {letters.map((letter, i) => <text key={letter} x={i} y={8.73}>{letter}</text>)}
        {letters.map((letter, i) => <text key={letter + 'row'} x={-.63} y={i + .11}>{9 - i}</text>)}
      </g>
      {last && <circle cx={last[0]} cy={last[1]} r=".2" fill="none" stroke="#933220" strokeWidth=".095" />}
      {hints.map(name => {
        const [x, y] = game.board.parseVertex(name)
        return <circle key={name} cx={x} cy={y} r=".32" stroke="#fff7e5" strokeWidth=".075" fill="#933220" />
      })}
      {territory?.map((row, y) => row.map((s, x) => s ?
        <rect key={y * 9 + x} x={x - .17} y={y - .17} width=".34" height=".34" fill={s === 1 ? '#251e19' : '#fff9ed'}
          stroke="#584635" strokeWidth=".035" /> : null))}
    </StoneDiagram>
    {play && <div className="guided-points" role="group" aria-label={t.boardLabel(9)}>
      {points.map((point, i) => {
        const name = gtp(point, 9), side = game.board.get(point)
        return <button key={name} data-guide-point={name} tabIndex={i === focus ? 0 : -1}
          aria-label={side ? name + ' · ' + t.color(side) : name}
          onFocus={() => setFocus(i)} onKeyDown={e => navigate(e, i)} onClick={() => play(point)} />
      })}
    </div>}
  </div>
}

function Scorecard({ game }: { game: Game }) {
  const total = lessonScore(game)
  const number = t.countExamples.number
  return <div className="guided-score" role="status">
    <strong>{t.score(total.lead)}</strong>
    {[total.black, total.white].map((side, i) => <div key={i}>
      <span>{t.color(i ? -1 : 1)} · {t.tally(side.territory, side.prisoners, i ? game.info.komi : undefined)}</span>
      <b>{number(side.total)}</b>
    </div>)}
    <p>{ui('Chaque prise vaut un point. Le komi compense le fait que Blanc joue en second.',
      'Each capture adds one point. Komi compensates White for playing second.',
      'Cada captura vale un punto. El komi compensa a Blanco por jugar en segundo lugar.',
      'Cada captura vale um ponto. O komi compensa as brancas por jogarem em segundo lugar.',
      '每提一子得一目。白棋后下，贴目是对后手的补偿。')}</p>
  </div>
}

/** Runs entirely inside a sheet. No connection to the live board, autosave,
 * review data, engine, ranking or clock. */
export function GuidedGame({ onFreePlay }: { onFreePlay: () => void }) {
  const [{ game, feedback, preview }, setAttempt] = useState<Attempt>(() => ({ game: startLesson() }))
  const [hint, setHint] = useState(true)
  const [guess, setGuess] = useState<number>()
  const step = game.cursor / 2, targets = choices(game)
  const total = game.ended ? lessonScore(game) : undefined
  const done = total && guess === total.black.territory
  const show = (next: Attempt) => { setAttempt(next); setHint(!next.game.cursor); setGuess(undefined) }
  const play = (point: Vertex | null) => show(attempt(game, point))
  const hints = !preview && hint ? targets : []
  const last = (preview ?? game).lastMove?.vertex
  return <section className="guided-nine" aria-label={t.boardLabel(9)}>
    <div className="guided-head">
      <b>{stageName(step)}</b>
      <span>{Math.min(step + 1, passStep + 2)} / {passStep + 2}</span>
    </div>
    <LessonBoard game={preview ?? game} hints={hints} play={preview || game.ended ? undefined : play} />
    {!done && <div className="guided-instructions" role="status" aria-atomic="true">
      {last && <small>{t.white} · {gtp(last, 9)}{!preview && '   /   ' + t.black + ' · ' + t.captures(game.board.getCaptures(1))}</small>}
      {!preview && <p>{prompt(step, targets)}</p>}
      {feedback && <p className="guided-feedback">{feedbackText(feedback)}</p>}
      {hint && step > 0 && <p className="guided-feedback">{hints.join(' · ')}</p>}
      {guess !== undefined && <p className="guided-feedback">{ui('Compte les carrés noirs. À gauche, trois pierres occupent des points des quatre colonnes.',
        'Count the black squares. Three stones occupy points in the four left columns.',
        'Cuenta los cuadrados negros. Tres piedras ocupan puntos de las cuatro columnas de la izquierda.',
        'Conte os quadrados pretos. Três pedras ocupam pontos nas quatro colunas à esquerda.',
        '数一数黑色小方块。左边四列里有三个交叉点已被棋子占据。')}</p>}
    </div>}
    {done && <Scorecard game={game} />}
    <div className="guided-actions">
      {done ? <button className="btn guided-main" onClick={onFreePlay}>
        {ui('Jouer librement en 9 × 9', 'Play a free 9 × 9 game', 'Jugar una partida libre en 9 × 9', 'Jogar livremente em 9 × 9', '9×9 自由对弈')}
      </button> : total ? [total.white.territory, total.black.territory, 36].map(n =>
        <button className="btn" key={n} onClick={() => setGuess(n)} aria-pressed={guess === n}>{n}</button>)
        : preview ? <button className="btn guided-main" onClick={() => show({ game })}>
          {ui('Réessayer', 'Try again', 'Reintentar', 'Tentar de novo', '再试一次')}</button> : <>
          {step < passStep && <button className="btn" aria-pressed={hint} onClick={() => { setAttempt({ game }); setHint(!hint) }}>
            {hint ? ui('Masquer l’indice', 'Hide hint', 'Ocultar pista', 'Ocultar dica', '隐藏提示')
              : ui('Voir un indice', 'Show a hint', 'Ver una pista', 'Ver dica', '显示提示')}</button>}
          <button className={step === passStep ? 'btn guided-main' : 'btn'} onClick={() => play(null)}>{t.pass}</button>
        </>}
    </div>
    <div className="guided-nav">
      {!!step && !preview && <button className="link" onClick={() => show({ game: game.branch(game.cursor - 2) })}>← {t.prev}</button>}
      <button className="link" onClick={() => show({ game: startLesson() })}>{t.countExamples.restart}</button>
    </div>
  </section>
}
