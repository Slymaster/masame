import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import type { Game, Vertex } from '../game'
import type { Board3DState } from '../board3d/Board3D'
import type { Mark } from '../board/BoardView'
import { failureText, lang, pick, t } from '../i18n'
import { gtp } from '../katago'
import { analysisRulesLabel } from '../rules'
import { saveSgf } from '../sgf'
import { saveSgfFile } from '../files'
import { noDead } from '../scoring'
import { sameOrigin, snapshot, Study } from './document'
import { FirstSteps, instructions, progress, remember, STEPS } from './firstSteps'
import { compare, type Ask, type Comparison, type Pair } from './comparison'

type Mode = 'study' | 'compare' | 'guide'
const frEn = (a: string, b: string) => lang === 'fr' ? a : b
const label = (i: number) => i === 0 ? 'A' : 'B'
const labels = () => [frEn('Jouer', 'Play'), frEn('Étudier', 'Study'), frEn('Analyser', 'Analyze'), frEn('S’entraîner', 'Practice')]
const noop = () => {}
const unavailable = () => false
const same = (a: Vertex, b: Vertex) => a[0] === b[0] && a[1] === b[1]

export function useWorkspace({ source, mode, blocked, network, enter, ask, openNetworks, onStart }: {
  source: Game; mode: Mode | null; blocked: boolean; network: string | null
  enter: (mode: Mode | null) => void; ask: Ask; openNetworks: () => void; onStart: () => void
}) {
  const [doc, setDoc] = useState<Study | null>(null)
  const [guide, setGuide] = useState<FirstSteps | null>(null)
  const [pending, setPending] = useState<Study | null>(null)
  const [moves, setMoves] = useState<Vertex[]>([])
  const [proof, setProof] = useState<Comparison | null>(null)
  const [preview, setPreview] = useState<Game | null>(null)
  const [msg, say] = useState('')
  const [busy, setBusy] = useState(false)
  const [, draw] = useReducer(x => x + 1, 0)
  const editing = useRef<object | null>(null)
  const generation = useRef(0), bound = useRef<Game | null>(null)
  const cancel = () => {
    generation.current++; setBusy(false); setProof(null); setPreview(null); setMoves([]); say('')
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
  const browse = (d: number) => edit(s => s.game.goTo(s.game.cursor + d))
  const variation = (d: number) => edit(s => s.game.switchVariation(d))
  const step = (redo = false) => edit(s => s.step(redo))
  const save = async () => {
    if (!open || !g) return
    try { if (await saveSgfFile(saveSgf(g), isGuide ? 'Masame-9x9.sgf' : 'Masame-study.sgf')) say(t.saved) }
    catch (e) { say(t.saveFailed(failureText(e))) }
  }
  const run = async (pair: Pair<Vertex>) => {
    if (!g || !network || blocked) return
    const id = ++generation.current
    const live = () => generation.current === id
    setBusy(true)
    try { const r = await compare(g, pair, ask, live); if (live()) setProof(r) }
    catch (e) { if (live()) say(failureText(e)) }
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
      if (!v || !network || g.info.size > 19 || moves.length === 2 || g.ended) return false
      if (!g.isLegal(v) || moves.some(x => same(v, x))) {
        say(frEn('Choisissez une autre intersection libre et légale.', 'Pick another legal empty intersection.')); return false
      }
      setMoves([...moves, v])
      if (moves.length === 1) void run([moves[0], v])
      return false
    }
    let ok = false
    edit(s => { const r = s.play(v); ok = r === 'ok'; if (!ok) say(pick(t.refused, r) ?? '') })
    return ok
  }
  const none = { open: false, document: null, start, close, play: unavailable, step, save, browse, busy: false,
    board: null, keys: null, info: null, note: null, body: null, acts: null, links: [] as [string, string, () => void][] }
  if (!open || !g) return none
  const displayed = preview ?? g
  const board: Partial<Board3DState> = {
    signMap: displayed.board.signMap, last: displayed.lastMove?.vertex ?? null, coords: true, toPlay: displayed.toPlay, pending: null,
    interactive: isGuide ? !guide!.done && guide!.step !== 5 : !pending && !g.ended && (!comparing || g.info.size <= 19 && !!network && moves.length < 2),
    captures: { black: displayed.board.getCaptures(1), white: displayed.board.getCaptures(-1) },
    ownership: null, counting: isGuide && guide?.correction ? { dead: noDead(g.board.signMap), territory: guide.total.territory } : null,
    marks: (isGuide ? guide!.hints : preview ? [] : moves).map((v, i): Mark => ({ v, label: label(i), tone: 'ok' })),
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
  const move = (v: Vertex | null | undefined) => v === undefined ? '—' : v ? gtp(v, g.info.size) : t.pass
  const num = (n: number) => n.toLocaleString(lang, { maximumFractionDigits: 1, minimumFractionDigits: 1, signDisplay: 'exceptZero' })
  const show = (i: number) => {
    const v = proof?.deep[i].reply
    setPreview(g.branch(g.cursor, v === undefined ? [moves[i]] : [moves[i], v]))
  }
  const body = <section className="folio">
    <div className="lab"><span>{t.color(g.toPlay)}</span><span>{g.moveNumber()} / {g.moveNumber(g.moves.length)}</span></div>
    {pending ? <>
      <p>{frEn('Une autre étude occupe le brouillon local.', 'A different study occupies the local draft.')}</p>
      <button className="ink-action" onClick={() => { setDoc(pending); setPending(null); cancel() }}>{frEn('Reprendre le brouillon', 'Resume draft')}</button>
      <button className="link" onClick={() => { if (doc.persist()) setPending(null); else say(frEn('Stockage indisponible', 'Storage unavailable')) }}>{frEn('Remplacer le brouillon par cette partie', 'Replace draft with this game')}</button>
    </> : <>
      <div className="folio-row">
        <button disabled={!g.cursor} aria-label={frEn('Coup précédent', 'Previous move')} onClick={() => browse(-1)}>←</button>
        <input aria-label={frEn('Position étudiée', 'Study position')} type="range" min="0" max={g.moves.length} value={g.cursor} onChange={e => browse(e.target.valueAsNumber - g.cursor)} />
        <button disabled={g.cursor === g.moves.length} aria-label={frEn('Coup suivant', 'Next move')} onClick={() => browse(1)}>→</button>
      </div>
      {!comparing ? <>
        <h2>{g.onMain ? frEn('Ligne principale', 'Main line') : frEn('Variation', 'Variation')}</h2>
        <p className="quiet">{frEn('Copie indépendante. Jouez pour explorer une autre suite.', 'Independent copy. Play to explore another continuation.')}</p>
        {g.fork && <div className="folio-row"><button onClick={() => variation(1)}>{frEn('Branche', 'Branch')} {g.fork.k} / {g.fork.n} ↻</button>
          {!g.onMain && <button onClick={() => edit(s => s.game.mainLine())}>{frEn('Bifurcation', 'Back to fork')}</button>}</div>}
        {pos.children.length > 0 && <div className="folio-row">{pos.children.map((n, i) =>
          <button key={i} onClick={() => edit(({ game }) => { game.goTo(game.cursor + 1); if (pos.children.length > 1) game.switchVariation(i - pos.children.indexOf(game.nodes[game.cursor])) })}>
            {i + 1} · {n.move?.setup ? '…' : move(n.move?.vertex)}</button>)}</div>}
        <label>{frEn('Note de position', 'Position note')}
          <textarea value={comment} rows={3} maxLength={16000}
            onChange={e => { const value = e.currentTarget.value; edit(s => s.annotate(value, editing.current === pos)); editing.current = pos }}
            onBlur={() => { editing.current = null }}
            onKeyDown={e => { if (e.key === 'Escape' || (e.metaKey || e.ctrlKey) && e.key === 'Enter') e.currentTarget.blur() }} />
        </label>
        <div className="folio-row"><button disabled={!doc.canUndo} onClick={() => step()}>{t.undo}</button>
          <button disabled={!doc.canRedo} onClick={() => step(true)}>{frEn('Rétablir', 'Redo')}</button>
          <button disabled={g.ended} onClick={() => play(null)}>{t.pass}</button></div>
      </> : <>
        <h2>{frEn('Deux possibilités', 'Two choices')}</h2>
        {g.info.size > 19 ? <p>{frEn('La comparaison prend en charge les gobans jusqu’à 19 × 19. Vous pouvez explorer cette partie dans Étudier.', 'Comparison supports sizes up to 19 × 19. Explore this game in Study.')}</p>
          : !network ? <><p>{frEn('Installez un réseau KataGo pour comparer deux coups. Le calcul se fera ensuite hors ligne.', 'Install a KataGo network to compare two moves. Analysis then runs offline.')}</p>
            <button className="ink-action" onClick={openNetworks}>{frEn('Choisir un réseau', 'Choose a network')}</button></> : g.ended ? <p>{frEn('Revenez avant les deux passes.', 'Go back before both passes.')}</p>
          : busy ? <p role="status">{frEn('KataGo compare les deux suites…', 'KataGo is reading both lines…')}</p>
          : !proof ? <p>{moves.length ? frEn('Choisissez maintenant B.', 'Now choose B.') : frEn('Essayez deux coups sur cette position. Choisissez A sur le goban.', 'Try two moves from here. Choose A on the board.')}</p>
          : <>
            <p role="status">{proof.stable
              ? frEn(`KataGo préfère ${proof.delta > 0 ? 'B' : 'A'} d’environ ${num(Math.abs(proof.delta)).replace('+', '')} points.`, `KataGo favours ${proof.delta > 0 ? 'B' : 'A'} by about ${num(Math.abs(proof.delta)).replace('+', '')} points.`)
              : frEn('Lecture trop proche, instable ou incomplète. Aucun coup départagé.', 'Too close, unstable or incomplete. No preference.')}</p>
            {proof.deep.map((r, i) => <div className="choice" key={i}>
              <button onClick={() => show(i)}>{label(i)} · {move(moves[i])} → {move(r.reply)}</button>
              <p className="quiet">{r.captures} {frEn('prise(s)', 'captured')} · {r.liberties} {frEn('liberté(s)', 'liberties')}</p>
              <button className="link" onClick={() => { edit(s => s.play(moves[i])); enter('study') }}>{frEn('Explorer', 'Explore')} {label(i)}</button>
            </div>)}
            <details><summary>{frEn('Vérifier la lecture', 'Inspect evidence')}</summary>
              <p className="quiet">{network} · {analysisRulesLabel(g.info.rules, t)} · {g.info.komi}</p>
              {[proof.probe, proof.deep].map((pair, j) => <p key={j}>{pair.map((r, i) => label(i) + ' ' + num(r.lead) + ' (' + r.visits + ')').join(' · ')}</p>)}
              <p className="quiet">{frEn('Avance estimée du joueur au trait. Visites réelles entre parenthèses, cibles de 100 puis 400. Les prises et libertés sont comptées juste après le coup. La réponse reste une hypothèse.', 'Estimated lead for the player to move. Actual visits in parentheses, targets 100 then 400. Captures and liberties are counted immediately after the move. The reply is hypothetical.')}</p>
            </details>
          </>}
        {moves.length > 0 && <div className="folio-row">{preview && <button onClick={() => setPreview(null)}>{frEn('Position initiale', 'Initial position')}</button>}
          <button onClick={cancel}>{busy ? t.cancel : frEn('Autres coups', 'Other moves')}</button></div>}
      </>}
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
