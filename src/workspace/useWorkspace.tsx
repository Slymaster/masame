import type { Surface } from './CompareBoards'
import { MoveTrack } from '../Timeline'
import { VariationMap } from './VariationMap'
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import type { Game, Vertex } from '../game'
import type { Board3DState } from '../board3d/Board3D'
import type { Mark } from '../board/BoardView'
import { failureText, lang, pick, t } from '../i18n'
import { gtp } from '../katago'
import { ComparePanel, type Choices, type Preview } from './ComparePanel'
import { saveSgf } from '../sgf'
import { saveSgfFile } from '../files'
import { noDead } from '../scoring'
import { sameOrigin, snapshot, Study } from './document'
import { FirstSteps, instructions, progress, remember, STEPS } from './firstSteps'
import { compare, prepareComparison, type Ask, type Candidates, type Comparison } from './comparison'

type Mode = 'study' | 'compare' | 'guide'
const frEn = (a: string, b: string) => lang === 'fr' ? a : b
const label = (i: number) => i === 0 ? 'A' : 'B'
const labels = () => [frEn('Jouer', 'Play'), frEn('Étudier', 'Study'), frEn('Analyser', 'Analyze'), frEn('S’entraîner', 'Practice')]
const noop = () => {}
const unavailable = () => false
const same = (a: Vertex, b: Vertex) => a[0] === b[0] && a[1] === b[1]

export function useWorkspace({ source, surface, mode, blocked, network, enter, ask, openNetworks, onStart }: {
  source: Game; surface: Surface; mode: Mode | null; blocked: boolean; network: string | null
  enter: (mode: Mode | null) => void; ask: Ask; openNetworks: () => void; onStart: () => void
}) {
  const [doc, setDoc] = useState<Study | null>(null)
  const [guide, setGuide] = useState<FirstSteps | null>(null)
  const [pending, setPending] = useState<Study | null>(null)
  const [moves, setMoves] = useState<Choices>([null, null])
  const [failed, fail] = useState('')
  const [candidates, setCandidates] = useState<Candidates | null>(null)
  const [proof, setProof] = useState<Comparison | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [msg, say] = useState('')
  const [busy, setBusy] = useState(false)
  const [, draw] = useReducer(x => x + 1, 0)
  const editing = useRef<object | null>(null)
  const generation = useRef(0), bound = useRef<Game | null>(null)
  const cancel = () => {
    generation.current++; setBusy(false); setCandidates(null); setProof(null); setPreview(null); setMoves([null, null]); say(''); fail('')
  }
  useLayoutEffect(() => { cancel(); if (mode && blocked) enter(null); return () => { generation.current++ } }, [mode, blocked, network, source])
  // The study owns its position. A replacement game must never inherit the previous document.
  useEffect(() => { setDoc(null); bound.current = null; setPending(null) }, [source])
  const close = () => { cancel(); enter(null) }
  const start = (target: Mode, at?: number) => {
    if (blocked) return
    cancel()
    if (target === 'guide') setGuide(new FirstSteps(progress()))
    else if (!doc || !mode && (bound.current !== source || !sameOrigin(doc.origin, snapshot(source))) || at !== undefined) {
      const draft = Study.resume()
      const fresh = new Study(source)
      if (at !== undefined) fresh.game.goTo(at)
      const matching = draft && sameOrigin(draft.origin, fresh.origin) && at === undefined
      setDoc(matching ? draft : fresh)
      setPending(matching ? null : draft)
      bound.current = source
    }
    enter(target)
  }
  const isGuide = mode === 'guide', comparing = mode === 'compare'
  const open = !!mode && !blocked && (isGuide ? !!guide : !!doc)
  const g = isGuide ? guide?.game : doc?.game
  const persist = () => {
    if (!doc || pending) return
    if (!doc.persist()) say(frEn('Copie non enregistrée. Exportez le SGF avant de fermer.', 'Draft not saved. Export SGF before closing.'))
  }
  const edit = (f: (s: Study) => void) => {
    if (!doc || pending) return
    cancel(); f(doc); persist(); draw()
  }
  const browse = (d: number) => {
    if (!doc) return
    const at = Math.min(doc.game.moves.length, Math.max(0, doc.game.cursor + d))
    if (at !== doc.game.cursor) edit(s => s.game.goTo(at))
  }
  const variation = (d: number) => { if (doc?.game.fork) edit(s => s.game.switchVariation(d)) }
  const step = (redo = false) => edit(s => s.step(redo))
  const save = async () => {
    if (!open || !g) return
    try { if (await saveSgfFile(saveSgf(g), isGuide ? 'Masame-9x9.sgf' : 'Masame-study.sgf')) say(t.saved) }
    catch (e) { say(t.saveFailed(failureText(e))) }
  }
  const run = async (pair: Candidates) => {
    if (!g || !network || blocked) return
    const id = ++generation.current
    const live = () => generation.current === id
    fail(''); setPreview(null); setBusy(true)
    try { const r = await compare(pair, ask, live); if (live()) setProof(r) }
    catch (e) { if (live()) fail(failureText(e)) }
    finally { if (live()) setBusy(false) }
  }
  const guideProgress = () => { if (guide?.done) remember(Math.min(STEPS, guide.step + 1)); draw() }
  const play = (v: Vertex | null) => {
    if (!open || !g || busy || !isGuide && pending) return false
    say('')
    if (isGuide && guide) {
      const ok = guide.try(v)
      if (!ok) say(frEn('Observez les intersections voisines et réessayez.', 'Look at the neighbouring intersections and try again.'))
      guideProgress()
      return ok && guide.step !== 1 && guide.step !== 4
    }
    if (comparing) {
      if (!v || blocked || g.info.size > 19 || moves.every(Boolean) || g.ended) return false
      if (!g.isLegal(v) || moves.some(x => x && same(v, x))) {
        say(frEn('Choisissez une autre intersection libre et légale.', 'Pick another legal empty intersection.')); return false
      }
      const next: Choices = moves[0] ? [moves[0], v] : [v, moves[1]]
      if (next[0] && next[1]) {
        try {
          const pair = prepareComparison(g, [next[0], next[1]])
          setCandidates(pair)
          if (network) void run(pair)
        } catch (error) { say(failureText(error)); return false }
      }
      setMoves(next)
      return false
    }
    let ok = false
    edit(s => { const r = s.play(v); ok = r === 'ok'; if (!ok) say(pick(t.refused, r) ?? '') })
    return ok
  }
  const none = { open: false, document: null, start, close, play: unavailable, step, save, browse, busy: false,
    board: null, keys: null, info: null, note: null, body: null, acts: null, links: [] as [string, string, () => void][] }
  if (!open || !g) return none
  const displayed = preview?.game ?? g
  const board: Partial<Board3DState> = {
    signMap: displayed.board.signMap, last: displayed.lastMove?.vertex ?? null, coords: true, toPlay: displayed.toPlay, pending: null,
    interactive: isGuide ? !guide!.done && guide!.step !== 5 : !pending && !g.ended && (!comparing || g.info.size <= 19 && !blocked && !moves.every(Boolean)),
    captures: { black: displayed.board.getCaptures(1), white: displayed.board.getCaptures(-1) },
    ownership: null, counting: isGuide && guide?.correction ? { dead: noDead(g.board.signMap), territory: guide.total.territory } : null,
    marks: (isGuide ? guide!.hints : preview ? [] : moves).flatMap((v, i): Mark[] => v ? [{ v, label: label(i), tone: 'ok' }] : []),
  }
  const keys: Record<string, (() => void) | undefined> = { escape: close, p: isGuide || comparing ? noop : () => play(null),
    arrowleft: isGuide ? noop : () => browse(-1), arrowright: isGuide ? noop : () => browse(1),
    arrowup: isGuide ? noop : () => variation(-1), arrowdown: isGuide ? noop : () => variation(1),
    home: isGuide ? noop : () => browse(-g.cursor), end: isGuide ? noop : () => browse(g.moves.length), ' ': undefined }
  const common = { ...none, open: true, document: g, play, busy, board, info: g.info, keys, note: msg }
  const back = <button className="act" onClick={close}>{t.backToGame}</button>
  if (isGuide && guide) {
    const { title, text } = instructions(lang === 'fr', guide)
    const jump = (i: number) => { say(''); setGuide(new FirstSteps(i)) }
    const body = <section className="folio" aria-label={title}>
      <div className="lab"><span>{frEn('Premiers gestes', 'First steps')}</span><span>{guide.step < STEPS ? (guide.step + 1) + ' / 6' : '9 × 9'}</span></div>
      <h2>{title}</h2><p role="status">{text}</p>
      {guide.step === 1 && !guide.done && <p className="quiet">{guide.found.length} / 2</p>}
      {guide.step === 5 && !guide.done && (!g.ended ? <button className="ink-action" onClick={() => play(null)}>{t.pass}</button>
        : <><div className="folio-row">{[9, 18, 27].map(n => <button key={n} onClick={() => { guide.count(n); guideProgress() }}>{n}</button>)}</div>
          {guide.correction && <p>{frEn('Comptez les deux colonnes marquées, neuf points chacune.', 'Count the two marked columns, nine points each.')}</p>}</>)}
      {guide.done && <button className="ink-action" onClick={() => guide.step === STEPS ? onStart() : jump(guide.step + 1)}>
        {guide.step === STEPS ? frEn('Jouer en 9 × 9', 'Play on 9 × 9') : frEn('Continuer', 'Continue')}</button>}
      <div className="folio-row">
        {guide.step > 0 && <button onClick={() => jump(guide.step - 1)}>← {frEn('Précédent', 'Previous')}</button>}
        <button onClick={() => jump(guide.step)}>{frEn('Recommencer', 'Try again')}</button>
      </div>
    </section>
    return { ...common, body, acts: back }
  }
  if (!doc) return none
  const pos = g.nodes[g.cursor], comment = pos.data.C?.[0] ?? ''
  const show = (index: 0 | 1 | null) => {
    if (index === null) { setPreview(null); return }
    const reply = proof?.deep[index].reply
    const v = moves[index]
    if (v) setPreview({ index, game: g.branch(g.cursor, reply === undefined ? [v] : [v, reply]) })
  }
  const body = <section className="folio">
    <div className="study-turn"><i aria-hidden="true" className={g.toPlay === 1 ? 'black' : 'white'} />
      {frEn(`${t.color(g.toPlay)} au trait`, `${t.color(g.toPlay)} to play`)}
      {g.lastMove && <span>{t.color(g.lastMove.sign)} · {g.lastMove.vertex ? gtp(g.lastMove.vertex, g.info.size) : t.pass}</span>}
    </div>
    {pending ? <>
      <p>{frEn('Une autre étude occupe le brouillon local.', 'A different study occupies the local draft.')}</p>
      <button className="ink-action" onClick={() => { setDoc(pending); setPending(null); cancel() }}>{frEn('Reprendre le brouillon', 'Resume draft')}</button>
      <button className="link" onClick={() => { if (doc.persist()) setPending(null); else say(frEn('Stockage indisponible', 'Storage unavailable')) }}>{frEn('Remplacer le brouillon par cette partie', 'Replace draft with this game')}</button>
    </> : <>
      <MoveTrack label={frEn('Position étudiée', 'Study position')} g={g} go={i => browse(i - g.cursor)} />
      {!comparing ? <>
        <h2>{g.onMain ? frEn('Ligne principale', 'Main line') : frEn('Variation', 'Variation')}</h2>
        <p className="quiet">{frEn('Joue une autre suite sur cette copie.', 'Try a different line on this copy.')}</p>
        <VariationMap game={g} navigate={op => edit(s => op(s.game))} />
        <label>{frEn('Note de position', 'Position note')}
          <textarea value={comment} rows={3} maxLength={16000}
            onChange={e => { const value = e.currentTarget.value; edit(s => s.annotate(value, editing.current === pos)); editing.current = pos }}
            onBlur={() => { editing.current = null }}
            onKeyDown={e => { if (e.key === 'Escape' || (e.metaKey || e.ctrlKey) && e.key === 'Enter') e.currentTarget.blur() }} />
        </label>
        <div className="folio-row"><button disabled={!doc.canUndo} onClick={() => step()}>{t.undo}</button>
          <button disabled={!doc.canRedo} onClick={() => step(true)}>{frEn('Rétablir', 'Redo')}</button>
          <button disabled={g.ended} onClick={() => play(null)}>{t.pass}</button></div>
      </> : <ComparePanel game={g} surface={surface} network={network} openNetworks={openNetworks} busy={busy} failed={failed}
          moves={moves} candidates={candidates} proof={proof} preview={preview} show={show} run={run} cancel={cancel}
          chooseAgain={i => { cancel(); setMoves(i ? [moves[0], null] : [null, moves[1]]) }}
          explore={v => { edit(s => s.play(v)); enter('study') }} />}
    </>}
  </section>
  return { ...common, body, acts: <>{back}<button className="act" disabled={!!pending} onClick={save}>{frEn('Exporter le SGF', 'Export SGF')}</button></> }
}

export function WorkspaceBar({ active, locked, pick }: { active: number; locked: boolean; pick: (i: number) => void }) {
  return <nav className="workspaces" aria-label={frEn('Activités', 'Activities')}>
    {labels().map((s, i) => <button key={i} aria-label={frEn('Activité ', 'Workspace ') + s} title={s + ' · Alt+' + (i + 1)} aria-current={i === active ? 'page' : undefined}
      disabled={locked && i > 0} onClick={() => pick(i)}>{s}</button>)}
  </nav>
}
