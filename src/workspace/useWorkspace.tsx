import { ui } from '../i18n/ui'
import type { Surface } from './CompareBoards'
import { MoveTrack } from '../Timeline'
import { Icon } from '../Icon'
import { isMobile } from '../platform'
import { useStudyTools } from './StudyTools'
import { VariationMap } from './VariationMap'
import { lazy, Suspense, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import type { Game, Vertex } from '../game'
import type { Board3DState } from '../board3d/Board3D'
import type { Mark } from '../board/BoardView'
import { failureText, lang, pick, t } from '../i18n'
import { gtp } from '../katago'
import { ComparePanel, type Choices, type Preview } from './ComparePanel'
import { saveSgf } from '../sgf'
import { onlyPendingSave } from '../profileSave'
import { DRAFT } from './draftStorage'
import { askFirst, saveSgfFile } from '../files'
import { noDead } from '../scoring'
import { sameOrigin, snapshot, Study } from './document'
import { FirstSteps, progress, remember, retryHint, STEPS } from './firstSteps'
import { Capture } from './capture'
import { CapturePanel } from './CapturePanel'
import { FirstStepsPanel, LessonAction } from './FirstStepsPanel'
import { compare, prepareComparison, reviewChoices, type Ask, type Candidates, type Comparison } from './comparison'

const DraftPreview = lazy(() => import('./DraftPreview'))

type ReviewLink = {
  at: number; played?: Vertex | null; alternative?: Vertex | null; lesson: boolean; back: () => void
}
type Mode = 'study' | 'compare' | 'guide'
const label = (i: number) => i === 0 ? 'A' : 'B'
const labels = () => [ui('Jouer', 'Play', 'Jugar', 'Jogar', '对弈'), ui('Étudier', 'Study', 'Estudiar', 'Estudar', '研究'), ui('Analyser', 'Analyze', 'Analizar', 'Analisar', '分析'), ui('S’entraîner', 'Practice', 'Práctica', 'Treino', '练习')]
const noop = () => {}
const unavailable = () => false
const same = (a: Vertex, b: Vertex) => a[0] === b[0] && a[1] === b[1]

export function useWorkspace({ source, surface, mode, blocked, network, enter, ask, openNetworks, onStart }: {
  source: Game; surface: Surface; mode: Mode | null; blocked: boolean; network: string | null
  enter: (mode: Mode | null) => void; ask: Ask; openNetworks: () => void; onStart: () => void
}) {
  const [doc, setDoc] = useState<Study | null>(null)
  const [lesson, setGuide] = useState<FirstSteps | Capture | null>(null)
  const guide = lesson instanceof FirstSteps ? lesson : null
  const round = mode === 'guide' && lesson instanceof Capture ? lesson : null
  const [review, setReview] = useState<ReviewLink | null>(null)
  const [pending, setPending] = useState<Study | null>(null)
  const [moves, setMoves] = useState<Choices>([null, null])
  const [failed, fail] = useState('')
  const [candidates, setCandidates] = useState<Candidates | null>(null)
  const [proof, setProof] = useState<Comparison | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [msg, say] = useState('')
  const [busy, setBusy] = useState(false)
  const [, draw] = useReducer(x => x + 1, 0)
  const folio = useRef<HTMLElement>(null), editing = useRef<object | null>(null)
  const generation = useRef(0), bound = useRef<Game | null>(null)
  const clearReading = () => {
    generation.current++; setBusy(false); setProof(null); setPreview(null); say(''); fail('')
  }
  const cancel = () => {
    clearReading(); setCandidates(null); setMoves([null, null])
  }
  useLayoutEffect(() => { cancel(); if (mode && blocked) enter(null); return () => { generation.current++ } }, [mode, blocked, source])
  // Keep a phone's two proposed moves when a model arrives, but never attribute a prior reading to it.
  useLayoutEffect(() => { if (isMobile) clearReading(); else cancel() }, [network])
  // The study owns its position. A replacement game must never inherit the previous document.
  useEffect(() => { setDoc(null); bound.current = null; setPending(null) }, [source])
  // Leaving Compare by another route (including a lock or game switch) discards the return path.
  useLayoutEffect(() => {
    if (mode !== 'compare' || blocked || bound.current !== source) setReview(null)
  }, [mode, blocked, source])
  useLayoutEffect(() => {
    const panel = folio.current?.closest('.body')
    if (panel) panel.scrollTop = 0
    if (mode === 'compare' && review) folio.current?.querySelector<HTMLButtonElement>('.review-pair')?.focus({ preventScroll: true })
  }, [mode, review])
  const returning = mode === 'compare' && !blocked && bound.current === source ? review : null
  const close = () => { cancel(); enter(null); returning?.back() }
  const start = (target: Mode, fromReview?: ReviewLink) => {
    if (blocked) return
    cancel()
    setReview(fromReview ?? null)
    const at = fromReview?.at
    if (target === 'guide') setGuide(new FirstSteps(progress()))
    // Mobile A/B is an ephemeral preview of the exact position on screen.
    // An imported desktop study may have its own cursor. Never load or edit it here.
    else if (isMobile && target === 'compare') {
      setDoc(new Study(source, undefined, at))
      setPending(null)
      bound.current = source
    } else if (!doc || !mode && (bound.current !== source || !sameOrigin(doc.origin, snapshot(source))) || at !== undefined) {
      const draft = Study.resume()
      const fresh = new Study(source, undefined, at)
      const matching = draft && sameOrigin(draft.origin, fresh.origin) && at === undefined
      setDoc(matching ? draft : fresh)
      setPending(matching ? null : draft)
      bound.current = source
    }
    enter(target)
  }
  const practice = () => {
    if (blocked) return
    cancel(); setReview(null); setGuide(new Capture()); enter('guide')
  }
  const isGuide = mode === 'guide', comparing = mode === 'compare'
  const open = !!mode && !blocked && (isGuide ? !!lesson : !!doc)
  const g = isGuide ? lesson?.game : doc?.game
  // Comparing on a new board is transient. Only entering Study asks who owns the single draft.
  const choosing = mode === 'study' && !!pending
  const persist = () => {
    if (!doc || pending) return
    if (!doc.persist() && !onlyPendingSave(DRAFT)) say(ui('Copie non enregistrée. Exporte le SGF avant de fermer.',
      'Draft not saved. Export SGF before closing.',
      'Borrador sin guardar. Exporta el SGF antes de cerrar.',
      'Rascunho não salvo. Exporte o SGF antes de fechar.', '草稿未保存。关闭前请先导出 SGF 棋谱。'))
  }
  const edit = (f: (s: Study) => void) => {
    if (!doc || choosing) return
    cancel(); f(doc); persist(); draw()
  }
  const tools = useStudyTools(open && mode === 'study' && !pending ? doc : null, edit)
  const browse = (d: number) => {
    if (!doc) return
    const at = Math.min(doc.game.moves.length, Math.max(0, doc.game.cursor + d))
    if (at !== doc.game.cursor) edit(s => s.game.goTo(at))
  }
  const variation = (d: number) => { if (doc?.game.fork) edit(s => s.game.switchVariation(d)) }
  const step = (redo = false) => edit(s => s.step(redo))
  const target = choosing ? pending.game : g
  const save = async () => {
    if (!open || !target) return
    const id = generation.current
    const name = choosing ? 'Masame-draft.sgf' : round ? 'Masame-5x5.sgf' : isGuide ? 'Masame-9x9.sgf' : 'Masame-study.sgf'
    try { if (await saveSgfFile(saveSgf(target), name) && generation.current === id) say(t.saved) }
    catch (e) { if (generation.current === id) say(t.saveFailed(failureText(e))) }
  }
  const replace = async () => {
    if (!choosing || !doc) return
    const id = generation.current
    const warning = ui('Les notes et les variantes du brouillon actuel seront perdues. Le remplacer par cette position ?',
      'The current draft’s notes and variations will be lost. Replace it with this position?',
      'Se perderán las notas y variantes del borrador actual. ¿Reemplazarlo con esta posición?',
      'As notas e variantes do rascunho atual serão perdidas. Substituir por esta posição?', '当前草稿的注释和变化将会丢失。是否用当前局面替换？')
    try {
      if (!await askFirst(warning, ui('Remplacer le brouillon', 'Replace draft', 'Reemplazar borrador', 'Substituir rascunho', '替换草稿')) || generation.current !== id) return
      if (doc.persist('replace')) { setPending(null); cancel(); return }
    } catch { /* A failed confirmation must never discard a draft. */ }
    if (generation.current === id) say(ui('Brouillon conservé. Remplacement impossible.',
      'Your draft was kept. Unable to replace it.',
      'Se conservó tu borrador. No fue posible reemplazarlo.',
      'Seu rascunho foi mantido. Não foi possível substituí-lo.', '已保留原草稿，无法替换。'))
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
  const choose = (next: Choices) => {
    if (!g || !comparing || blocked || busy) return
    say('')
    if (next[0] && next[1]) {
      try {
        const pair = prepareComparison(g, [next[0], next[1]])
        setCandidates(pair)
        if (network) void run(pair)
      } catch (error) { say(failureText(error)); return }
    }
    setMoves(next)
  }
  const play = (v: Vertex | null) => {
    if (!open || !g || busy || choosing) return false
    say('')
    if (tools?.drawing) {
      if (v) tools.apply(v)
      return false
    }
    if (v && tools?.inspect && g.board.signMap[v[1]][v[0]]) {
      tools.inspect(v)
      return false
    }
    if (round) { const ok = round.play(v); draw(); return ok }
    if (isGuide && guide) {
      const ok = guide.try(v)
      if (!ok) say(retryHint(lang, guide, v))
      guideProgress()
      return ok && guide.step !== 1 && guide.step !== 4
    }
    if (comparing) {
      if (!v || blocked || g.info.size > 19 || moves.every(Boolean) || g.ended) return false
      if (!g.isLegal(v) || moves.some(x => x && same(v, x))) {
        say(ui('Choisis une autre intersection libre et légale.',
          'Pick another legal empty intersection.',
          'Elige otra intersección vacía y legal.',
          'Escolha outra interseção vazia e válida.', '请选择其他合法的空交叉点。')); return false
      }
      choose(moves[0] ? [moves[0], v] : [v, moves[1]])
      return false
    }
    let ok = false
    edit(s => { const r = s.play(v); ok = r === 'ok'; if (!ok) say(pick(t.refused, r) ?? '') })
    return ok
  }
  const none = { open: false, navigable: false, document: null, archive: null, displayed: null, choosing: false, start, practice, capturing: false, close, play: unavailable, step, save, browse, busy: false,
    board: null, keys: null, info: null, note: null, body: null, acts: null, links: [] as [string, string, () => void][] }
  if (!open || !g) return none
  const displayed = round ? round.game : isGuide ? guide!.displayed : preview?.game ?? g
  const board: Partial<Board3DState> = {
    signMap: displayed.board.signMap, last: tools?.onLast ? null : displayed.lastMove?.vertex ?? null, coords: true, toPlay: displayed.toPlay, pending: null,
    diagram: tools?.ink, drawing: tools?.drawing, inspectable: tools?.inspect ? tools.escape ? 'follow' : 'select' : undefined,
    interactive: !!tools?.drawing || (round ? !round.done : isGuide ? !guide!.done && guide!.step !== 5 : !choosing && !g.ended && (!comparing || g.info.size <= 19 && !blocked && !moves.every(Boolean))),
    captures: { black: displayed.board.getCaptures(1), white: displayed.board.getCaptures(-1) },
    ownership: null, counting: isGuide && guide?.correction ? { dead: noDead(g.board.signMap), territory: guide.total.territory } : null,
    marks: round ? round.marks : isGuide ? guide!.marks : (preview ? [] : moves).flatMap((v, i): Mark[] => v ? [{ v, label: label(i), tone: 'ok' }] : []),
  }
  const keys: Record<string, (() => void) | undefined> = { escape: tools?.escape ?? close, p: isGuide || comparing || tools?.drawing ? noop : () => play(null),
    arrowleft: isGuide ? noop : () => browse(-1), arrowright: isGuide ? noop : () => browse(1),
    arrowup: isGuide ? noop : () => variation(-1), arrowdown: isGuide ? noop : () => variation(1),
    home: isGuide ? noop : () => browse(-g.cursor), end: isGuide ? noop : () => browse(g.moves.length), ' ': undefined }
  const common = { ...none, open: true, navigable: !choosing && !busy, document: g, archive: target, displayed, choosing, play, busy, board, info: g.info, keys, note: msg }
  const back = <button className="act" onClick={close}>{returning
    ? returning.lesson ? ui('Retour à la leçon', 'Back to the lesson', 'Volver a la lección', 'Voltar à lição', '返回课程') : t.toReport
    : t.backToGame}</button>
  if (round) {
    const body = <CapturePanel round={round} redraw={draw} restart={practice} lessons={() => start('guide')} start={onStart} />
    return { ...common, capturing: true, note: null, body, acts: back }
  }
  if (isGuide && guide) {
    const controls = {
      guide, practice, pass: () => play(null), start: onStart,
      jump: (i: number) => { say(''); setGuide(new FirstSteps(i)) }, redraw: () => { say(''); guideProgress() },
    }
    const body = <FirstStepsPanel {...controls} feedback={msg} />
    return { ...common, note: null, body, acts: isMobile ? <>{back}<LessonAction {...controls} /></> : back }
  }
  if (!doc) return none
  const pos = g.nodes[g.cursor], comment = pos.data.C?.[0] ?? ''
  const show = (index: 0 | 1 | null) => {
    if (index === null) { setPreview(null); return }
    const reply = proof?.deep[index].reply
    const v = moves[index]
    if (v) setPreview({ index, game: g.branch(g.cursor, reply === undefined ? [v] : [v, reply]) })
  }
  const startTitle = ui('Revenir au point de départ', 'Return to the starting position', 'Volver a la posición de partida', 'Voltar à posição de partida', '返回起始局面') + ' · ' + t.move(doc.startNumber)
  const returnToStart = () => {
    edit(s => {
      if (!s.returnToStart()) say(ui('Position de départ introuvable.',
        'Starting position unavailable.',
        'Posición de partida no disponible.',
        'Posição de partida indisponível.', '无法找到起始局面。'))
    })
    folio.current?.querySelector<HTMLInputElement>('.tl input[type=range]')?.focus({ preventScroll: true })
  }
  const suggested = returning && doc.atStart && !moves.some(Boolean)
    ? reviewChoices(g, returning.played, returning.alternative) : null
  const body = <section className="folio" ref={folio}>
    {!isMobile && <div className="study-turn"><i aria-hidden="true" className={g.toPlay === 1 ? 'black' : 'white'} />
      {ui(`${t.color(g.toPlay)} au trait`, `${t.color(g.toPlay)} to play`, `Juega ${t.color(g.toPlay)}`, `Vez de ${t.color(g.toPlay)}`, `${t.color(g.toPlay)}行棋`)}
      {!choosing && !doc.atStart && <button className="to-start" title={startTitle} aria-label={startTitle} onClick={returnToStart}>
        <Icon name="arrow-back-up" />{ui('Départ', 'Start', 'Inicio', 'Início', '起点')} · {doc.startNumber}
      </button>}
      {g.lastMove && <span>{t.color(g.lastMove.sign)} · {g.lastMove.vertex ? gtp(g.lastMove.vertex, g.info.size) : t.pass}</span>}
    </div>}
    {choosing ? <>
      <Suspense fallback={<p role="status">{ui('Lecture du brouillon…', 'Reading draft…', 'Leyendo borrador…', 'Lendo rascunho…', '正在读取草稿…')}</p>}>
        <DraftPreview game={pending.game} />
      </Suspense>
      <button className="ink-action" onClick={() => { setDoc(pending); setPending(null); cancel() }}>{ui('Reprendre le brouillon', 'Resume draft', 'Reanudar borrador', 'Retomar rascunho', '继续草稿')}</button>
      <button className="link change-study" onClick={replace}>{ui('Remplacer le brouillon par cette position…',
        'Replace draft with this position…',
        'Reemplazar borrador con esta posición…',
        'Substituir rascunho por esta posição…', '用当前局面替换草稿…')}</button>
    </> : <>
      {!isMobile && <MoveTrack label={ui('Position étudiée', 'Study position', 'Estudiar posición', 'Estudar posição', '研究局面')} g={g} go={i => browse(i - g.cursor)} />}
      {isMobile && comparing && msg && <p role="status" className="compare-feedback">{msg}</p>}
      {!comparing ? <>
        {tools?.panel}
        <VariationMap game={g} surface={surface} navigate={op => edit(s => op(s.game))} />
        <label>{ui('Note de position', 'Position note', 'Nota de la posición', 'Nota da posição', '局面注释')}
          <textarea value={comment} rows={3} maxLength={16000}
            onChange={e => { const value = e.currentTarget.value; edit(s => s.annotate(value, editing.current === pos)); editing.current = pos }}
            onBlur={() => { editing.current = null }}
            onKeyDown={e => { if (e.key === 'Escape' || (e.metaKey || e.ctrlKey) && e.key === 'Enter') e.currentTarget.blur() }} />
        </label>
        <div className="folio-row"><button disabled={!doc.canUndo} onClick={() => step()}>{t.undo}</button>
          <button disabled={!doc.canRedo} onClick={() => step(true)}>{ui('Rétablir', 'Redo', 'Rehacer', 'Refazer', '重做')}</button>
          <button disabled={g.ended || !!tools?.drawing} onClick={() => play(null)}>{t.pass}</button></div>
      </> : <ComparePanel game={g} surface={surface} network={network} openNetworks={openNetworks} busy={busy} failed={failed}
          moves={moves} suggested={suggested} choose={choose} candidates={candidates} proof={proof} preview={preview} show={show} run={run} cancel={cancel}
          chooseAgain={i => { cancel(); setMoves(i ? [moves[0], null] : [null, moves[1]]) }}
          explore={v => { edit(s => s.play(v)); enter('study') }} />}
      {comparing && pending && !candidates && <p className="quiet draft-kept">{ui('Ton brouillon reste intact dans Étudier.',
        'Your draft is safe in Study.',
        'Tu borrador está a salvo en Estudio.',
        'Seu rascunho está salvo em Estudo.', '你的草稿仍安全保留在“研究”中。')}</p>}
    </>}
  </section>
  if (isMobile && comparing) return { ...common, note: null, body, acts: back }
  return { ...common, body, acts: <>{back}<button className="act" onClick={save}>
    {choosing ? ui('Exporter le brouillon', 'Export draft', 'Exportar borrador', 'Exportar rascunho', '导出草稿') : ui('Exporter le SGF', 'Export SGF', 'Exportar SGF', 'Exportar SGF', '导出 SGF')}</button></> }
}

export function WorkspaceBar({ active, locked, pick }: { active: number; locked: boolean; pick: (i: number) => void }) {
  return <nav className="workspaces" aria-label={ui('Activités', 'Activities', 'Actividades', 'Atividades', '工作区')}>
    {labels().map((s, i) => <button key={i} aria-label={ui('Activité ', 'Workspace ', 'Espacio de trabajo ', 'Área de trabalho', '工作区 ') + s} title={s + ' · Alt+' + (i + 1)} aria-current={i === active ? 'page' : undefined}
      disabled={locked && i > 0} onClick={() => pick(i)}>{s}</button>)}
  </nav>
}
