import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Board3DState } from '../board3d/Board3D'
import type { Game, Sign, Vertex } from '../game'
import { keyOf, reviewKey, type Deck } from '../exercises/deck'
import { pick, t } from '../i18n'
import { ui } from '../i18n/ui'
import { note as journal } from '../journal'
import { Icon } from '../Icon'
import { gtp } from '../katago'
import * as library from '../library'
import { assistanceGuard, protectedSource } from '../ogsSafety'
import { loadSgf, readResult } from '../sgf'
import { TouchReplay } from '../workspace/ReviewOverview'
import { recorded, type Recorded } from './analysis'
import { CoachOptions, report } from './Controls'
import { grade, prepare, puzzle, remember, type Progress, type Puzzle } from './progress'
import { attempt, highlights, type Highlight } from './tactics'

interface Props {
  analyze?: (side: Sign | 0) => void
  game: Game; speed: number; open: boolean; blocked: boolean; toggle: (open: boolean) => void
  data: Progress; update: (p: Progress) => void; deck: Deck; sync: (p: Progress) => void
}
interface Session {
  source: Game; record: Game; side: Sign | 0; end?: string; moments: Highlight[]; id?: string
  exercises?: Puzzle[]; started: number
}
interface Display {
  at: number; pauseAt?: number; line?: Game; hint?: boolean; assisted?: boolean; graded?: boolean
  reply?: Vertex | null; played?: boolean; engine?: boolean; error?: string
}
type Link = [string, string, () => void]
function exercise(game: Game, ps: Puzzle[], started: number): Session | null {
  const p = ps[0], x = p && prepare(p)
  if (!x) return null
  return { source: game, record: x.game, started, side: p.sign, exercises: ps,
    moments: [{ at: x.game.cursor, sign: p.sign, group: x.group, after: 1, kind: 'exposed', answer: x.answer }] }
}

/** Like the memory trainer, borrow the current renderer. Neither a scrub nor a try touches the source game. */
export function useRecap({ game, analyze, speed, open, blocked, toggle, data, update, deck, sync }: Props) {
  const [session, setSession] = useState<Session | null>(null)
  const [display, show] = useState<Display>({ at: 0 })
  const [saved, setSaved] = useState<Recorded>()
  const once = useRef(false), pane = useRef<HTMLElement>(null)
  const active = open && !blocked && session?.source === game && protectedSource(game) === null
  useLayoutEffect(() => {
    if (!active) return
    const body = pane.current?.closest('.body')
    if (body) body.scrollTop = 0
    pane.current?.focus({ preventScroll: true })
  }, [active, session?.started])
  const close = () => { toggle(false); setSession(null); setSaved(undefined) }
  useEffect(() => { if (open && !active) close() }, [open, active])
  useEffect(() => {
    if (!active || !session?.id || session.exercises) return
    const { id, record, side } = session
    const allowed = assistanceGuard(game), current = library.guard(id)
    let live = true
    void library.sidecar<library.ReviewSidecar>(id, 'review').then(async raw => {
      const same = raw && !raw.key && game.onMain && reviewKey(loadSgf(await library.readQueued(id))) === reviewKey(record)
      if (live && allowed() && current()) setSaved(recorded(record, side, raw, !!same))
    }).catch(() => { /* A missing sidecar never blocks local replay. */ })
    return () => { live = false }
  }, [active, session, game])

  const enter = (next: Session) => {
    if (blocked || protectedSource(game) !== null) return
    once.current = false
    setSession(next); setSaved(undefined); show({ at: next.moments[0]?.at ?? next.record.moves.length }); toggle(true)
  }
  const [finished, setFinished] = useState<{ leaf: Game['leaf']; first: Highlight }>()
  const collect = (side: Sign | 0) => {
    if (blocked || protectedSource(game) !== null) return
    const record = game.branch(game.moves.length), id = library.idOf(game)
    const moments = highlights(record, side)
    if (side) {
      const items = moments.filter(h => h.kind === 'exposed').map(h => puzzle(record, h, id)).filter((p): p is Puzzle => !!p)
      const next = remember(data, items)
      if (next !== data) update(next)
    }
    return { source: game, record, moments, side, id, started: Date.now() }
  }
  const start = (side: Sign | 0, end?: string) => {
    const next = collect(side)
    if (next) enter({ ...next, end })
  }
  const finish = (side: Sign) => {
    if (data.mode === 'off') return
    const first = collect(side)?.moments[0]
    if (first) setFinished({ leaf: game.leaf, first })
  }
  const focus = !blocked && data.mode !== 'off' && finished?.leaf === game.leaf ? finished.first : undefined
  const where = focus && gtp(focus.group.anchor, game.info.size)
  const comment = !focus ? null : focus.kind === 'saved'
    ? ui(`Tu as défendu le groupe en ${where}.`, `You defended the group at ${where}.`, `Defendiste el grupo en ${where}.`, `Você defendeu o grupo em ${where}.`,
      `你救下了 ${where} 这块棋。`)
    : ui(`Le groupe en ${where} pouvait être capturé.`, `The group at ${where} could be captured.`, `Se podía capturar el grupo de ${where}.`, `Era possível capturar o grupo em ${where}.`,
      `${where} 这块棋当时可能被提掉。`)
  const train = (ps: Puzzle[], started = Date.now()) => {
    if (blocked || protectedSource(game) !== null) return
    const x = exercise(game, ps, started)
    if (x) enter(x)
  }
  // A short, explicitly requested lead-in stops immediately before the decision.
  // A scrub, a change of camp or a closed panel cancels any outstanding tick.
  useEffect(() => {
    const { at, pauseAt } = display
    if (!active || pauseAt === undefined || at >= pauseAt) return
    const timer = setTimeout(() => show({ at: at + 1, pauseAt: at + 1 < pauseAt ? pauseAt : undefined }), speed * 1000)
    return () => clearTimeout(timer)
  }, [active, display, speed])
  const rec = useMemo(() => {
    if (!session || !active) return null
    const g = session.record.branch(session.record.moves.length)
    g.goTo(display.at)
    return g
  }, [session, active, display.at])
  const none = { start, train, finish, comment, reviewing: false, open: false, info: null, board: null, note: null, links: [] as Link[],
    play: (_: Vertex | null) => false, body: null, acts: null, keys: null, close, toggle: close }
  if (!active || !session || !rec) return none

  const { moments, exercises, end, side } = session
  const { at, line, hint, graded, reply } = display
  const selected = moments.find(h => h.at === at), p = exercises?.[0]
  const pos = line ?? rec, b = pos.board, n = pos.info.size
  const anchor = selected?.group.anchor, intact = anchor && b.get(anchor) === selected?.sign
  const libs = anchor && intact ? b.getLiberties(anchor) : []
  const liberty = libs.length === 1 ? libs[0] : null
  const canTry = display.pauseAt === undefined && !line && !rec.ended && (!p || !!selected)
  const board: Partial<Board3DState> = {
    signMap: b.signMap, toPlay: pos.toPlay, interactive: canTry, last: pos.lastMove?.vertex ?? null,
    ownership: null, counting: null, focus: null, pending: null, diagram: undefined,
    captures: { black: b.getCaptures(1), white: b.getCaptures(-1) },
    chain: intact && anchor ? b.getChain(anchor) : [], liberties: line ? libs : [],
    marks: selected && hint && !line ? [{ v: selected.answer, tone: 'best', label: 'A' }] : null,
  }
  const go = (i: number) => { if (!p) show({ at: Math.max(0, Math.min(rec.moves.length, i)) }) }
  const again = () => show({ at, graded, assisted: display.assisted })
  const play = (v: Vertex | null) => {
    if (!canTry || !v || blocked || protectedSource(game) !== null) return false
    const trial = rec.branch(at), r = trial.play(v)
    if (r !== 'ok') { show({ ...display, error: pick(t.refused, r) }); return false }
    const check = anchor ? attempt(rec, anchor, v) : null
    if (p && check && !graded && !once.current) {
      once.current = true
      const next = grade(data, p, !check.reply, !!display.assisted, session.started, Date.now(), deck.cards[keyOf(p)])
      update(next)
      if (p.source) journal('exercise', !check.reply, keyOf(p))
      if (deck.items[keyOf(p)]) sync(next)
    }
    show({ at, line: trial, reply: check?.reply, graded: graded || !!(p && check), assisted: display.assisted })
    return true
  }
  const result = end && readResult(end)
  const coord = (v: Vertex) => gtp(v, n)
  const danger = ui('À défendre', 'At risk', 'En peligro', 'Em risco', '需要防守')
  const savedLabel = ui('Groupe sauvé', 'Group saved', 'Grupo salvado', 'Grupo salvo', '已救出')
  const title = p ? ui('Sauver un groupe', 'Save a group', 'Salvar un grupo', 'Salvar um grupo', '救棋') : report()
  const lead = !line && saved?.leads[at]
  const note = display.error || (selected && !line
    ? ui(`${t.color(selected.sign)} · Protège le groupe en ${coord(selected.group.anchor)}.`, `${t.color(selected.sign)} · Protect the group at ${coord(selected.group.anchor)}.`,
      `${t.color(selected.sign)} · Protege el grupo en ${coord(selected.group.anchor)}.`, `${t.color(selected.sign)} · Proteja o grupo em ${coord(selected.group.anchor)}.`,
      `${t.color(selected.sign)} · 救出 ${coord(selected.group.anchor)} 这块棋。`)
    : line && selected && !display.engine ? !intact ? ui('Groupe capturé.', 'Group captured.', 'Grupo capturado.', 'Grupo capturado.',
      '这块棋被提掉了。')
      : reply || display.played && selected.kind === 'exposed' && liberty ? ui('La prise reste possible.', 'Capture is still possible.', 'La captura sigue siendo posible.', 'A captura continua possível.',
        '对方仍能提掉这块棋。')
      : ui('Pas de prise immédiate.', 'No immediate capture.', 'Sin captura inmediata.', 'Sem captura imediata.', '对方下一手提不掉这块棋。')
    : line ? ui('Variante', 'Variation', 'Variante', 'Variante', '变化') : title)
  const response = reply ?? (display.played && selected?.kind === 'exposed' ? liberty : null)
  const preview = (moves: (Vertex | null)[], engine = false) => show({ at, line: rec.branch(at, moves), engine, assisted: true })
  const scheduled = !p && !!side && moments.some(h => {
    if (h.kind !== 'exposed') return false
    const item = puzzle(rec, h, session.id)
    return item && data.positions.some(x => keyOf(item) === keyOf(x))
  })
  const body = <section className="coach-review" ref={pane} tabIndex={-1} aria-label={title}>
    <div className="lab"><span>{title}</span><span>{p ? t.color(p.sign) : ''}</span></div>
    {result && <h2 className="coach-outcome">{t.ended(result.winner, result.how, result.points)} {t.endedHow(result.how, result.points)}</h2>}
    {!p && <>
      <div className="coach-steps">
        {([1, -1, 0] as const).map(c => <button key={c} aria-pressed={side === c} onClick={() => start(c, end)}>
          {c ? t.color(c) : ui('Les deux', 'Both', 'Ambos', 'Ambos', '双方')}</button>)}
      </div>
      {!!moments.length && <div className="coach-steps">{moments.map(h => <button key={h.at} aria-pressed={at === h.at} onClick={() => go(h.at)}>
        {rec.moveNumber(h.at) + 1} · {h.kind === 'saved' ? savedLabel : danger}</button>)}</div>}
      {!selected && !line && <p>{ui('Choisis un coup ou joue une variante sur le goban.', 'Choose a move or try a variation on the board.',
        'Elige una jugada o prueba una variante en el tablero.', 'Escolha uma jogada ou teste uma variante no tabuleiro.', '选一手棋，或在棋盘上试下其他变化。')}</p>}
    </>}
    {selected && <div className="coach-detail" aria-live="polite">
      <p>{note}</p>
      {line && intact && <p>{ui('Libertés', 'Liberties', 'Libertades', 'Liberdades', '气')} · 1 → {libs.length} · {libs.map(coord).join(', ')}</p>}
      {!line && !p && <p className="coach-sub">{selected.kind === 'saved'
        ? ui(`Dans la partie, le groupe passe de 1 à ${selected.after} libertés.`, `In the game, the group went from 1 to ${selected.after} liberties.`,
          `En la partida, el grupo pasó de 1 a ${selected.after} libertades.`, `Na partida, o grupo passou de 1 para ${selected.after} liberdades.`,
          `实战中，这块棋从 1 口气增加到 ${selected.after} 口气。`)
        : ui('Une prise était possible. Un sacrifice peut être volontaire.', 'A capture was possible. A sacrifice can be intentional.',
          'Era posible capturar. Un sacrificio puede ser intencionado.', 'A captura era possível. Um sacrifício pode ser intencional.',
          '对方当时可以提子。这里也可能是有意弃子。')}</p>}
    </div>}
    <div className="coach-steps">
      {!line && selected && <button aria-pressed={!!hint} onClick={() => show({ ...display, hint: !hint, assisted: true })}>
        {hint ? ui('Masquer l’indice', 'Hide hint', 'Ocultar pista', 'Ocultar dica', '隐藏提示') : ui('Indice', 'Hint', 'Pista', 'Dica', '提示')}</button>}
      {!p && selected && <button onClick={() => show({ at, line: rec.branch(at + 1), played: true })}>
        {ui('Coup joué', 'Played move', 'Jugada original', 'Jogada original', '实战着法')}</button>}
      {selected && (!p || graded) && <button onClick={() => preview([selected.answer])}>
        {ui('Voir une défense', 'Show a defence', 'Ver una defensa', 'Ver uma defesa', '查看防守方法')}</button>}
      {line && response && <button onClick={() => show({ ...display, line: line.branch(line.cursor, [response]), played: false, reply: undefined })}>
        {ui('Voir la prise', 'Show capture', 'Ver captura', 'Ver captura', '查看提子方法')} · {coord(response)}</button>}
      {line && <button onClick={again}>{t.retry}</button>}
    </div>
    {!p && <TouchReplay g={rec} go={go} samples={saved?.leads} />}
    {!p && saved && <>
      <p className="coach-sub">KataGo · {typeof lead === 'number' ? t.estimate(lead) : ui('Estimation absente', 'No estimate', 'Sin estimación', 'Sem estimativa',
        '暂无估算')}
        {saved.partial && ' · ' + ui('Analyse partielle', 'Partial analysis', 'Análisis parcial', 'Análise parcial', '部分分析')}</p>
      <div className="coach-steps">{saved.lines.map(m => <button key={m.at} onClick={() => show({ at: m.at, line: rec.branch(m.at, m.better), engine: true })}>
        {rec.moveNumber(m.at) + 1} · KataGo · {t.points(Math.round(m.loss * 10) / 10)}</button>)}</div>
      {display.engine && line && <p>{line.moves.slice(at).map(m => m.vertex ? coord(m.vertex) : t.passWord).join(' → ')}</p>}
    </>}
    {!p && analyze && <button className="link" onClick={() => { close(); analyze(side) }}>
      {ui('Approfondir avec KataGo', 'Explore with KataGo', 'Profundizar con KataGo', 'Aprofundar com KataGo', '用 KataGo 深入分析')}</button>}
    {scheduled && <p className="coach-sub">{ui('Exercice disponible dans Aujourd’hui à sa prochaine échéance.', 'Review in Today when due.',
      'Repasa en Hoy cuando corresponda.', 'Revise em Hoje na próxima data.', '到复习时间后，这道题会出现在“今日”里。')}</p>}
    {p && graded && <CoachOptions data={data} update={update} />}
  </section>
  const acts = <>
    {exercises && graded && exercises.length > 1 && <button className="act accent" onClick={() => train(exercises.slice(1), session.started)}>
      <Icon name="book" />{ui('Autre position', 'Next position', 'Otra posición', 'Outra posição', '下一题')}</button>}
    {!p && (at > 0 || display.pauseAt !== undefined) && <button className="act" onClick={() => display.pauseAt === undefined
      ? show({ at: Math.max(0, at - 4), pauseAt: at }) : go(display.pauseAt)}>
      <Icon name="play" />{display.pauseAt === undefined ? ui('Rejouer la séquence', 'Replay sequence', 'Repetir secuencia', 'Repetir sequência',
        '回放这段棋')
        : ui('Aller au choix', 'Jump to decision', 'Ir a la decisión', 'Ir para a decisão', '跳到关键手')}</button>}
    {!p && <button className="act" onClick={() => go(rec.moves.length)}><Icon name="review" />{ui('Résultat', 'Result', 'Resultado', 'Resultado',
      '结果')}</button>}
    <button className="act" onClick={close}><Icon name="arrow-back-up" />{t.backToGame}</button>
  </>
  return { ...none, open: true, reviewing: !p, board, body, acts, info: rec.info, play, note,
    keys: { escape: close, arrowleft: () => go(at - 1), arrowright: () => go(at + 1), home: () => go(0),
      end: () => go(rec.moves.length), arrowup: undefined, arrowdown: undefined, ' ': undefined, p: undefined } }
}
