import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Game, Vertex } from '../game'
import { Icon, type IconName } from '../Icon'
import { t } from '../i18n'
import { ui } from '../i18n/ui'
import { gtp } from '../katago'
import { assistanceGuard, protectedSource } from '../ogsSafety'
import { Steps } from './controls'
import { adjacent, changes, detour, localChanges, pin, square, type Direction, type Frame } from './logic'
import { cornerFrame, nearest, pattern, type Corner } from './shapes'
import { compareVoices } from './voices'
import { Search } from './Search'
import { Voices } from './VoicePanel'
import './study.css'

type Mode = 'local' | 'layer' | 'shape' | 'voices'
const modes: [Mode, IconName, () => string][] = [
  ['local', 'recentre', () => ui('Fil local', 'Local moves', 'Secuencia local', 'Jogadas locais', '局部手顺')],
  ['layer', 'square', () => ui('Calque', 'Overlay', 'Capa', 'Camada', '叠图')],
  ['shape', 'search', () => ui('Retrouver une forme', 'Find a shape', 'Buscar una forma', 'Buscar uma forma', '查找棋形')],
  ['voices', 'book', () => ui('Leçon à deux voix', 'Two voices', 'Lección a dos voces', 'Lição a duas vozes', '双人复盘')],
]

interface Session { game: Game; mode: Mode; point: Vertex; width: number; ref?: ReturnType<typeof pin>; other?: Game }
interface Replay { path: number[]; expected: number; nodes: Game['nodes'] }
interface Tools {
  panel: React.ReactNode
  active: boolean
  close: () => void
  inspect?: (v: Vertex) => void
  shift?: (dx: number, dy: number) => void
  frame?: Frame
  differences?: Vertex[]
  browse?: (direction: Direction) => void
}

/** Only the host navigates. These tools never play, save, change the SGF or start a bot.
 * Pass undefined when the document is hidden or locked, including every live session. */
export function useStudy13(input: Game | null | undefined, go: (i: number) => void): Tools {
  const game = input && protectedSource(input) === null ? input : undefined
  const [session, setSession] = useState<Session>()
  const [replay, setReplay] = useState<Replay>()
  const current = session && session.game === game ? session : undefined
  const mode = current?.mode
  const close = () => { setSession(undefined); setReplay(undefined) }
  const navigate = useRef(go)
  useLayoutEffect(() => { navigate.current = go })
  useLayoutEffect(() => { close() }, [game])
  const n = game?.info.size ?? 0
  const center = Math.floor(n / 2)
  const point: Vertex = current?.point ?? [center, center]
  const width = current?.width ?? (n >= 5 ? 5 : Math.min(3, n))
  const corner = nearest(n, point)
  const frame = mode === 'local' ? square(n, width, point) : mode === 'shape' ? cornerFrame(n, width, corner) : undefined
  // Game is mutable. The nodes array changes on edits and forks, never on a plain cursor move.
  const indices = useMemo(() => game && mode === 'local' && frame ? localChanges(game, frame) : [],
    [game?.nodes, mode, frame?.join()])
  const running = !!game && !!replay && replay.nodes === game.nodes && mode === 'local' && replay.expected === game.cursor
  useLayoutEffect(() => {
    if (!replay) return
    if (!game || !running) { setReplay(undefined); return }
    const allowed = assistanceGuard(game)
    const timer = setTimeout(() => {
      if (!allowed() || game.nodes !== replay.nodes || game.cursor !== replay.expected) { setReplay(undefined); return }
      const [at, ...path] = replay.path
      setReplay(path.length ? { path, expected: at, nodes: game.nodes } : undefined)
      navigate.current(at)
    }, 650)
    return () => clearTimeout(timer)
  }, [game, running, replay])
  if (!game) return { panel: null, active: false, close }
  const choose = (next: Mode) => {
    if (next === mode) { close(); return }
    setReplay(undefined)
    setSession({ game, mode: next, point: current?.point ?? game.lastMove?.vertex ?? [center, center], width,
      ref: next === 'layer' ? pin(game) : undefined })
  }
  const update = (patch: Partial<Session>) => { setReplay(undefined); if (current) setSession({ ...current, ...patch }) }
  const inspect = frame ? (v: Vertex) => update({ point: v }) : undefined
  const anchor = (k: Corner): Vertex => [k & 1 ? n - 1 : 0, k & 2 ? n - 1 : 0]
  const shift = frame ? (dx: number, dy: number) => {
    if (mode === 'shape') {
      const [x, y] = anchor(corner)
      inspect?.([dx ? dx > 0 ? n - 1 : 0 : x, dy ? dy > 0 ? n - 1 : 0 : y])
    } else {
      const move = (start: number, d: number) => Math.min(n - 1, Math.max(0, start + Math.floor(width / 2) + d))
      inspect?.([move(frame[0], dx), move(frame[1], dy)])
    }
  } : undefined
  const at = game.cursor, ref = current?.ref
  const diff = ref ? changes(ref.map, game.board.signMap) : undefined
  const query = mode === 'shape' ? pattern(game.board.signMap, width, corner) : undefined
  const compared = current?.other ? compareVoices(game, current.other) : undefined
  const stops = compared?.rows?.map(r => r.at) ?? indices
  const prev = adjacent(stops, at, -1), next = adjacent(stops, at, 1)
  const jump = (i?: number) => { setReplay(undefined); if (i !== undefined) go(i) }
  const browse = (d: Direction) => jump(d === -1 ? prev : next)
  const path = mode === 'local' ? detour(game, next) : []
  const away = path.length - 1
  const local = ui('Rejouer', 'Replay', 'Reproducir', 'Rever', '回放')
  const title = ui('Outils d’étude', 'Study tools', 'Herramientas de estudio', 'Ferramentas de estudo', '研究工具')
  const panel = <section className="study13" aria-label={title}>
    <div className="s13-modes" role="group" aria-label={title}>
      {modes.map(([key, icon, label]) => <button key={key} type="button" aria-pressed={mode === key} data-study13={key} onClick={() => choose(key)}>
        <Icon name={icon} /><span>{label()}</span></button>)}
    </div>
    {current && <div className="s13-detail">
      {frame && <div className="s13-line s13-size">
        <span>{gtp([frame[0], frame[1]], n)}–{gtp([frame[2], frame[3]], n)}</span>
        {[3, 5, 7, 9].filter(w => w <= n).map(w => <button key={w} type="button" aria-pressed={width === w}
          onClick={() => update({ width: w })}>{w}×{w}</button>)}
      </div>}
      {mode === 'local' && <>
        <p>{ui('Touche le goban pour déplacer la zone. Les prises depuis l’extérieur comptent aussi.',
          'Tap the board to move the area. Captures made from outside count too.',
          'Toca el tablero para mover la zona. También cuentan las capturas desde fuera.',
          'Toque no tabuleiro para mover a área. Capturas de fora também contam.', '轻触棋盘移动区域。区域外落子造成的提子也会计入。')}</p>
        <Steps prev={prev === undefined ? undefined : game.moveNumber(prev)} next={next === undefined ? undefined : game.moveNumber(next)}
          label={t.move(game.moveNumber())} onGo={browse} />
        {running ? <button type="button" onClick={() => setReplay(undefined)}><Icon name="pause" />{ui('Pause', 'Pause', 'Pausa', 'Pausa', '暂停')}</button>
          : away > 0 && <button type="button" className="s13-detour" onClick={() => setReplay({ path, expected: at, nodes: game.nodes })}>
            <Icon name="play" />{local} · {ui(`${away} coup${away === 1 ? '' : 's'} ailleurs`, `${away} move${away === 1 ? '' : 's'} elsewhere`,
              `${away} jugada${away === 1 ? '' : 's'} fuera`, `${away} jogada${away === 1 ? '' : 's'} fora`, `他处 ${away} 手`)}</button>}
      </>}
      {mode === 'layer' && ref && diff && <>
        <div className="s13-line">
          <button type="button" onClick={() => update({ ref: pin(game) })}><Icon name="target" />
            {ui('Fixer ici', 'Pin here', 'Fijar aquí', 'Fixar aqui', '固定当前位置')}</button>
          <button type="button" disabled={game.nodes[ref.at] !== ref.node || ref.at === at} onClick={() => jump(ref.at)}>
            <Icon name="arrow-back-up" />{t.move(ref.ply)}</button>
        </div>
        <Steps prev={at > 0 ? game.moveNumber(at - 1) : undefined} next={at < game.moves.length ? game.moveNumber(at + 1) : undefined}
          onGo={d => jump(at + d)} label={t.move(game.moveNumber())} />
        <div role="status" className="s13-key"><span><i />{ui('Occupées', 'Occupied', 'Ocupadas', 'Ocupadas', '有子')} {diff.occupied.length}</span>
          <span><i />{ui('Libérées', 'Vacated', 'Liberadas', 'Liberadas', '已空')} {diff.empty.length}</span></div>
        <p>{ui('Seules les intersections différentes du coup fixé sont marquées.',
          'Only points that differ from the pinned position are marked.',
          'Solo se marcan los puntos distintos de la posición fijada.',
          'Só os pontos diferentes da posição fixada são marcados.', '只标出与固定局面不同的交叉点。')}</p>
      </>}
      {mode === 'shape' && <Search key={[width, corner, query?.direct].join('/')} game={game} query={query} corner={corner}
        setCorner={k => inspect?.(anchor(k))} />}
      {mode === 'voices' && <>
        {compared?.error && <p role="alert">{ui('La ligne a changé. Rouvre le SGF sur sa ligne d’origine.',
          'The line changed. Reopen the SGF on its original line.', 'La línea cambió. Vuelve a la línea original.',
          'A linha mudou. Volte à linha original.', '手顺已更改。请回到原手顺。')}</p>}
        <Voices game={game} rows={compared?.rows} setOther={other => update({ other })} go={jump} browse={browse} />
      </>}
      <button className="s13-done" type="button" onClick={close}>{ui('Terminer', 'Done', 'Listo', 'Pronto', '完成')}</button>
    </div>}
  </section>
  return { panel, active: !!current, close, inspect, shift, frame, differences: diff?.differences,
    browse: mode === 'local' || !!compared?.rows?.length ? browse : undefined }
}
