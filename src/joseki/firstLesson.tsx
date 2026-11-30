// An ungraded first move from each opening book. Use the same coordinates and
// accepted moves as the explorer so the lesson can hand its position back to it.
import { useEffect, useMemo, useState } from 'react'
import type { Board3DState } from '../board3d/Board3D'
import type { Vertex, Sign } from '../game'
import { t } from '../i18n'
import { gtp } from '../katago'
import type { Book, JosekiDb } from './db'
import { accepted, contextOf, exploreOf, focus, isFuseki, isTenuki, node, position, shown, shownAt, walk, type Path } from './practice'
import { N } from './sym'

function opening(db: JosekiDb) {
  const fuseki = isFuseki(db)
  const root = db.roots.findIndex(r => r.name === '4-4')
  if (root < 0) return null
  // Joseki starts just after White invades at 3-3. Fuseki starts with Black's first stone.
  const invasion = db.nodes[db.roots[root].node].e.findIndex(e => e[0] === 'qc')
  if (!fuseki && invasion < 0) return null
  const path: Path = { root, picks: fuseki ? [] : [invasion] }
  const w = walk(db, path), n = node(w), o = exploreOf(db)
  const choices = accepted(db, n).flatMap(i => {
    const move = db.nodes[n].e[i][0]
    return isTenuki(db, move) ? [] : [{ i, v: shownAt(w, o, move) }]
  })
  if (!choices.length) return null
  const moves = shown(w.moves, o, contextOf(db))
  return { path, choices, moves, focus: focus(db, o) }
}

type Attempt = { hint: boolean; played: number | null }

export function useFirstLesson(book: Book, db: JosekiDb | null, open: boolean) {
  const key = `masame.firstLesson.${book}`
  const [seen, setSeen] = useState(() => {
    try { return localStorage.getItem(key) === '1' } catch { return false }
  })
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const example = useMemo(() => open && db ? opening(db) : null, [db, open])
  useEffect(() => { if (!open) setAttempt(null) }, [open])
  const leave = () => setAttempt(null)
  const remember = () => {
    setSeen(true)
    try { localStorage.setItem(key, '1') } catch { /* remember for this session */ }
  }
  const start = () => { remember(); setAttempt({ hint: false, played: null }) }
  const copy = t.firstLesson[book]
  const invitation = !example ? null : seen
    ? <button className="link" onClick={start}>{t.firstLesson.open}</button>
    : <div className="first-lesson-offer">
        <p>{copy.intro}</p>
        <div><button className="btn" onClick={start}>{t.firstLesson.start}</button>
          <button className="link" onClick={remember}>{t.firstLesson.skip}</button></div>
      </div>
  if (!attempt || !example) return { invitation, leave, lesson: null }

  const { moves, choices, path } = example
  const last = moves[moves.length - 1]
  const learner = -last.sign as Sign
  const played = attempt.played === null ? null : choices[attempt.played]
  const stones = position(played ? [...moves, { sign: learner, vertex: played.v }] : moves)
  const hint = choices[0].v
  const coord = gtp(hint, N)
  const showHint = () => setAttempt({ hint: true, played: null })
  const play = (v: Vertex | null) => {
    if (!v || played || stones.get(v)) return false
    const index = choices.findIndex(choice => choice.v[0] === v[0] && choice.v[1] === v[1])
    if (index < 0) { showHint(); return false }
    setAttempt({ hint: false, played: index })
    return true
  }
  const board: Partial<Board3DState> = {
    signMap: stones.signMap, toPlay: played ? last.sign : learner, last: played?.v ?? last.vertex,
    focus: example.focus, interactive: !played, ownership: null, counting: null, pending: null, lastCat: null,
    captures: { black: stones.getCaptures(1), white: stones.getCaptures(-1) },
    marks: !played && attempt.hint ? [{ v: hint, label: 'A', tone: 'best' }] : [],
  }
  const body = (explore: (path: Path) => void) => (
    <section className="rv jt" aria-label={t.firstLesson.open}>
      <div className="lab"><span>{t[book]}</span><span>{t.firstLesson.open}</span></div>
      <p className="say">{played ? copy.result : copy.task}</p>
      {played
        ? <button className="btn" onClick={() => { leave(); explore({ root: path.root, picks: [...path.picks, played.i] }) }}>{t.firstLesson.explore}</button>
        : <>
            {attempt.hint
              ? <button className="btn" onClick={() => play(hint)}>{t.firstLesson.playHint(coord)}</button>
              : <button className="link" onClick={showHint}>{t.firstLesson.hint}</button>}
            <button className="link" onClick={leave}>{t.firstLesson.exit}</button>
          </>}
    </section>
  )
  const note = played ? t.firstLesson.complete : attempt.hint ? t.firstLesson.tryAt(coord) : t.jAsk(learner)
  return { invitation, leave, lesson: { board, body, note, play } }
}
