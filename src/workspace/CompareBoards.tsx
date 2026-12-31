import { ui } from '../i18n/ui'
import { Seal } from '../Seal'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BoardView, type BoardState } from '../board/BoardView'
import type { Game, Vertex } from '../game'
import { gtp } from '../katago'
import { lang, t } from '../i18n'
import { Seg } from '../Seg'
import type { Appearance } from './presets'
import { differentPoints, type Candidates, type Comparison } from './comparison'
import { followGroup, groupToInspect } from './trackedGroup'
import './compareBoards.css'

export type Surface = Pick<Appearance, 'stones' | 'wood'>
type Step = 0 | 1 | 2
const names = ['A', 'B']
const same = (a: Vertex | null, b: Vertex | null) => a?.[0] === b?.[0] && a?.[1] === b?.[1]
const count = (n: number) => lang === 'ko' ? `${n}활로` : lang === 'ja' ? `呼吸点 ${n}`
  : lang === 'it' ? `${n} libertà` : lang === 'de' ? `${n} ${n === 1 ? 'Freiheit' : 'Freiheiten'}`
  : ui(`${n} liberté${n > 1 ? 's' : ''}`,
  `${n} ${n === 1 ? 'liberty' : 'liberties'}`,
  `${n} ${n === 1 ? 'libertad' : 'libertades'}`,
  `${n} liberdade${n === 1 ? '' : 's'}`, `${n} 气`)

function GroupReading({ reading }: { reading: ReturnType<typeof followGroup> }) {
  const { current, taken, change } = reading
  if (taken) return <span className="chain-reading">
    <strong>{ui('Groupe capturé', 'Group captured', 'Grupo capturado', 'Grupo capturado', '棋子已被提走')}</strong>
    {current && <span>{ui('Une autre pierre a pris sa place', 'A new stone occupies this point', 'Otra piedra ocupa este punto', 'Outra pedra ocupa este ponto', '此点已有新棋子占据')}</span>}
  </span>
  if (!current) return <span className="chain-reading">{ui('Intersection vide', 'Empty intersection', 'Intersección vacía', 'Interseção vazia', '空交叉点')}</span>
  const stones = current.stones.length, left = current.liberties.length
  return <span className="chain-reading">
    <span className="chain-stones">{t.color(current.sign)} · {t.stones(stones)}</span>
    <span className="chain-liberties">{count(left)}{change ? <strong title={ui('Écart avec le nombre initial de libertés',
      'Change from the initial liberty count',
      'Cambio en la cantidad inicial de libertades',
      'Variação no número inicial de liberdades', '与初始气数的变化')}> ({change > 0 ? '+' : '−'}{Math.abs(change)})</strong> : null}</span>
    {left === 1 && <strong title={ui('Une seule liberté. Si l’adversaire l’occupe par un coup légal, il capture le groupe.',
      'Just one liberty. If the opponent can legally play there, the group is captured.',
      'Solo queda una libertad. Si el rival puede jugar ahí, captura el grupo.',
      'Resta uma liberdade. Se o adversário puder jogar ali, captura o grupo.', '只剩一口气。如果对方合法落子于此，即可提走这组棋子。')}>Atari</strong>}
  </span>
}

/** Two passive 2D boards, allocated only while the dialog is open. No other WebGL contexts, audio or engine calls. */
export function Position({ game, name, surface, point, track, choose, mark, differences, chain, liberties, diagram }: {
  game: Pick<Game, 'board' | 'lastMove' | 'toPlay'>; name: string; surface: Surface; diagram?: BoardState['diagram']
  point?: Vertex | null; track?: (v: Vertex | null) => void; choose?: (v: Vertex | null) => void
  mark?: Vertex; differences?: Vertex[]; chain?: Vertex[]; liberties?: Vertex[]
}) {
  const canvas = useRef<HTMLCanvasElement>(null), view = useRef<BoardView | null>(null)
  useLayoutEffect(() => {
    const c = canvas.current!, box = c.parentElement!
    const b = view.current = new BoardView(c)
    const size = () => b.resize(Math.min(box.clientWidth, box.clientHeight))
    const ro = new ResizeObserver(size)
    size(); ro.observe(box)
    return () => { ro.disconnect(); b.destroy(); view.current = null }
  }, [])
  useLayoutEffect(() => {
    const b = view.current!
    b.setStones(surface.stones); b.setWood(surface.wood)
    b.update({ signMap: game.board.signMap, last: mark ? null : game.lastMove?.vertex ?? null, toPlay: game.toPlay,
      interactive: false, coords: true, sound: false, ownership: null, counting: null,
      differences, chain, liberties, diagram, marks: mark ? [{ v: mark, label: name, tone: 'ok' }] : null,
      frame: point ? [point[0], point[1], point[0], point[1]] : null })
  }, [game, name, mark, surface.stones, surface.wood, point, differences, chain, liberties, diagram])
  return <div className="parallel-canvas"><canvas ref={canvas} aria-label={name + ' · ' + t.boardLabel(game.board.signMap.length)}
    onClick={e => choose?.(view.current?.pointAt(e.nativeEvent) ?? null)}
    onPointerMove={e => { if (e.pointerType !== 'touch') track?.(view.current?.pointAt(e.nativeEvent) ?? null) }} onPointerLeave={() => track?.(null)} /></div>
}

/** Compare identical stages. A missing answer is different from a pass. */
export function CompareBoards({ candidates, surface, proof, close }: {
  candidates: Candidates; surface: Surface; proof: Comparison | null; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [step, setStep] = useState<Step>(1)
  const [highlight, highlightChanges] = useState(true)
  const boards = useRef<HTMLDivElement>(null)
  const [cursor, setCursor] = useState<Vertex | null>(null)
  const [pin, setPin] = useState<Vertex | null>(null)
  const point = pin ?? cursor
  const track = (v: Vertex | null) => { if (!pin) setCursor(p => same(p, v) ? p : v) }
  const { source: game, lines } = candidates
  const size = game.info.size
  const branches = useMemo(() => lines.map(({ game: line }, i) => {
    const reply = proof?.deep[i].reply
    return step === 0 ? game : step === 2 && reply !== undefined ? line.branch(line.cursor, [reply]) : line
  }), [game, lines, proof, step])
  const suggested = useMemo(() => groupToInspect(candidates), [candidates])
  const reading = useMemo(() => pin && branches.map(g => followGroup(game, g, pin)), [branches, game, pin])
  const original = reading?.[0].first
  const liberties = useMemo(() => branches.map((g, i) => {
    const r = reading?.[i]
    if (r) return r.taken ? undefined : r.current?.liberties
    return point && g.board.signMap[point[1]][point[0]] ? g.board.getLiberties(point) : undefined
  }), [branches, point, reading])
  const release = () => {
    setCursor(pin); setPin(null)
    boards.current?.focus({ preventScroll: true })
  }
  const choose = (v: Vertex | null) => {
    if (!v || same(v, pin)) { if (pin) release(); return }
    const [x, y] = v
    // A point in one line can be empty in the other. Let either canvas select the common anchor.
    const occupied = game.board.signMap[y][x] || branches.some(g => g.board.signMap[y][x])
    setPin(occupied ? v : null); setCursor(v)
  }
  const diff = useMemo(() => differentPoints(branches[0], branches[1]), [branches])
  const stages: [Step, string][] = [[0, ui('Départ', 'Start', 'Inicio', 'Início', '起点')], [1, ui('Coup proposé', 'Candidate move', 'Jugada candidata', 'Jogada candidata', '候选着')]]
  if (proof?.deep.every(r => r.reply !== undefined)) stages.push([2, ui('Réponse possible', 'Possible reply', 'Posible respuesta', 'Possível resposta', '可能应手')])
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    el.querySelector<HTMLButtonElement>('[aria-checked=true]')?.focus()
    return () => el.close()
  }, [])
  const inspect = (e: React.KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if ((e.key === 'Enter' || e.key === ' ') && point) {
      e.preventDefault()
      if (!e.repeat) choose(point)
      return
    }
    const dir = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Vertex>)[e.key]
    if (!dir) return
    e.preventDefault()
    const mid = Math.floor(size / 2), [x, y] = point ?? [mid, mid]
    const clamp = (v: number) => Math.max(0, Math.min(size - 1, v))
    setPin(null); setCursor([clamp(x + dir[0]), clamp(y + dir[1])])
  }
  const hint = ui('Clic ou Entrée sur une pierre pour suivre son groupe.',
    'Click a stone or press Enter to follow its group.',
    'Haz clic en una piedra o pulsa Intro para seguir su grupo.',
    'Clique em uma pedra ou pressione Enter para acompanhar o grupo.', '点击棋子或按 Enter 追踪其棋块。')
  const instructions = ui('Flèches pour choisir une pierre. Entrée pour suivre le groupe. Échap pour quitter le suivi.',
    'Choose a stone with the arrows. Enter follows the group. Escape stops following.',
    'Elige una piedra con las flechas. Intro para seguir el grupo y Esc para terminar.',
    'Escolha uma pedra com as setas. Enter acompanha o grupo e Esc encerra o acompanhamento.', '用方向键选择棋子，Enter 追踪棋块，Esc 退出追踪。')
  const title = ui('Deux suites côte à côte', 'Two lines side by side', 'Dos líneas en paralelo', 'Duas linhas lado a lado', '双变化并排对比')
  const empty = ui('vide', 'empty', 'vacío', 'vazio', '空')
  return createPortal(<dialog ref={dialog} className="parallel" aria-label={title}
    onCancel={e => { e.preventDefault(); if (pin) release(); else close() }} onKeyDown={e => { if (e.key !== 'F11') e.stopPropagation() }}>
    <div className="parallel-layout">
      <header>
        <Seal />
        <div><h2>{title}</h2>
          <p>{t.move(game.moveNumber())} · {ui(`${t.color(game.toPlay)} au trait`, `${t.color(game.toPlay)} to play`, `Juega ${t.color(game.toPlay)}`, `Vez de ${t.color(game.toPlay)}`, `轮到${t.color(game.toPlay)}`)}</p>
        </div>
        <Seg label={ui('Étape de la comparaison', 'Comparison stage', 'Etapa de comparación', 'Etapa da comparação', '对比阶段')} value={step} options={stages} set={setStep} />
        <button onClick={close} aria-label={t.close} title={t.closeHint}>×</button>
      </header>
      <div className="parallel-boards" data-following={pin ? '' : undefined} ref={boards} tabIndex={0} role="application" aria-label={instructions} onKeyDown={inspect}
        onFocus={() => track(point ?? [Math.floor(size / 2), Math.floor(size / 2)])} onBlur={() => track(null)}>
        {branches.map((g, i) => {
          const r = lines[i], answer = proof?.deep[i].reply
          const coord = gtp(r.move, size)
          const reply = answer ? gtp(answer, size) : answer === null ? t.pass : '—'
          const color = step === 2 ? r.game.toPlay : game.toPlay
          const move = step === 2 ? answer : r.move
          const taken = step === 2 ? g.board.getCaptures(color) - r.game.board.getCaptures(color) : r.captures
          return <figure key={i}>
            <figcaption>
              <b>{names[i]}</b><strong>{coord}{step === 2 && ' → ' + reply}</strong>
              <span>{t.color(color)}</span>
            </figcaption>
            <Position game={g} surface={surface} name={names[i]} point={point} track={track} choose={choose} liberties={liberties[i]}
              chain={reading && !reading[i].taken ? reading[i].current?.stones : undefined}
              differences={highlight ? diff : undefined} mark={step ? undefined : r.move} />
            {reading ? <GroupReading reading={reading[i]} /> : <span className="chain-reading">
              {step === 0 ? (ui('Avant le coup ', 'Before move ', 'Antes de la jugada ', 'Antes da jogada ', '落子前 ')) + names[i]
                : move ? (ui(`${taken} prise${taken > 1 ? 's' : ''}`, `${taken} captured`, `Capturas · ${taken}`, `Capturas · ${taken}`, `提子 ${taken}`)) + ' · ' + count(step === 1 ? r.liberties : g.board.getLiberties(move).length)
                  : t.pass}
            </span>}
          </figure>
        })}
      </div>
      <footer>
        <label><input type="checkbox" disabled={!diff.length} checked={highlight && !!diff.length} onChange={e => highlightChanges(e.target.checked)} />
          {ui('Différences', 'Differences', 'Diferencias', 'Diferenças', '差异')} ({diff.length})</label>
        <output aria-live="polite" aria-atomic="true">
          {pin ? <><strong>{gtp(pin, size)}</strong>
            <span>{ui('Au départ', 'At the start', 'Al inicio', 'No início', '初始')} · {original ? t.color(original.sign) + ' · ' + count(original.liberties.length) : empty}</span>
            <span className="group-spoken">{reading?.map((r, i) => <span key={i}>{names[i]} <GroupReading reading={r} /></span>)}</span>
          </> : point ? <><strong>{gtp(point, size)}</strong>{branches.map((g, i) => {
            const stone = g.board.signMap[point[1]][point[0]]
            const group = liberties[i]
            return <span key={i}>{names[i]} · {stone ? t.color(stone) : empty}{group && ` · ${count(group.length)}`}</span>
          })}</> : hint}
        </output>
        {pin ? <button className="follow-action" onClick={release}>
          {ui('Quitter le suivi', 'Stop following', 'Dejar de seguir', 'Parar de acompanhar', '停止追踪')} <kbd>{ui('Échap', 'Esc', 'Esc', 'Esc', 'Esc')}</kbd>
        </button> : suggested && <button className="follow-action" onClick={() => choose(suggested)}>
          {ui('Suivre', 'Follow', 'Seguir', 'Acompanhar', '追踪')} {gtp(suggested, size)}
        </button>}
      </footer>
    </div>
  </dialog>, document.body)
}
