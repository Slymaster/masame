import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { ui } from '../i18n/ui'
import { call, inTauri } from '../katago'
import type { Appearance } from '../workspace/presets'
import { BoardView } from '../board/BoardView'
import type { Vertex } from '../game'
import { findTables, lastStone, validSnapshot, type Snapshot, type Table } from './guest'
import './pandanet.css'

type Surface = Pick<Appearance, 'stones' | 'wood'> & { diagram?: import('../themes/surfaces').Surface }
type Stage = 'home' | 'loading' | 'list' | 'joining' | 'watch' | 'gone' | 'offline'
let serial = 0

function LiveBoard({ frame, last, surface }: { frame: Snapshot; last: Vertex | null; surface: Surface }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const board = useRef<BoardView | null>(null)
  useLayoutEffect(() => {
    const c = canvas.current!, box = c.parentElement!
    const view = board.current = new BoardView(c)
    const resize = () => view.resize(Math.min(box.clientWidth, box.clientHeight))
    const observer = new ResizeObserver(resize)
    observer.observe(box)
    resize()
    return () => { observer.disconnect(); view.destroy(); board.current = null }
  }, [])
  useLayoutEffect(() => {
    const view = board.current!
    view.setStones(surface.stones)
    view.setWood(surface.wood)
    view.update({ surface: surface.diagram, signMap: frame.rows, last, toPlay: 1, interactive: false, coords: true,
      sound: false, ownership: null, counting: null })
  }, [frame, last, surface.wood, surface.stones, surface.diagram])
  return <div className="igs-board"><canvas ref={canvas} role="img" aria-label={t.boardLabel(frame.rows.length)} /></div>
}

/** The public observation stream stays in this component. It cannot become
 * a study, be saved to the library or be submitted to the engine. */
export function PandanetSection({ surface = { wood: 'kaya', stones: 'japonaise' } }: { surface?: Surface }) {
  const [stage, setStage] = useState<Stage>('home')
  const [tables, setTables] = useState<Table[]>([])
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(24)
  const [selected, setSelected] = useState<Table | null>(null)
  const [frame, setFrame] = useState<Snapshot | null>(null)
  const [last, setLast] = useState<Vertex | null>(null)
  const owner = useRef(0)
  const focus = useRef<HTMLHeadingElement>(null)

  const close = () => {
    const previous = owner.current
    owner.current = 0
    if (previous) void call('pandanet_close', { owner: previous }).catch(() => {})
  }
  const reset = () => {
    close()
    setTables([]); setSelected(null); setFrame(null); setLast(null)
    setFilter(''); setLimit(24); setStage('home')
  }
  useEffect(() => {
    const hidden = () => { if (document.hidden && owner.current) reset() }
    document.addEventListener('visibilitychange', hidden)
    return () => { document.removeEventListener('visibilitychange', hidden); close() }
  }, [])
  useEffect(() => {
    if (stage !== 'home') focus.current?.focus({ preventScroll: false })
  }, [stage])
  const list = async () => {
    reset()
    const id = owner.current = ++serial
    setStage('loading')
    try {
      const rows = await call<Table[]>('pandanet_list', { owner: id })
      if (owner.current !== id) return
      setTables(rows); setStage('list')
    } catch {
      if (owner.current === id) { close(); setStage('offline') }
    }
  }
  const watch = async (table: Table) => {
    const id = owner.current
    if (!id || stage !== 'list') return
    setSelected(table); setStage('joining')
    try {
      let current = await call<Snapshot>('pandanet_watch', { owner: id, id: table.id })
      if (owner.current !== id) return
      if (!validSnapshot(current, table.size)) throw new Error()
      setFrame(current); setStage('watch')
      while (owner.current === id) {
        const next = await call<Snapshot | null>('pandanet_next', { owner: id })
        if (owner.current !== id) break
        if (next) {
          if (!validSnapshot(next, table.size)) throw new Error()
          setLast(lastStone(current, next)); setFrame(next)
          current = next
        }
        // Rust waits on the socket. Throttle immediate returns as well.
        await new Promise<void>(resolve => window.setTimeout(resolve, 180))
      }
    } catch (error) {
      if (owner.current !== id) return
      close()
      setStage((error as { code?: string })?.code === 'pandanet_gone' ? 'gone' : 'offline')
    }
  }
  const byId = ui('Nº de table ou niveau', 'Table number or rank', 'Número de mesa o nivel', 'Número da mesa ou nível', '桌号或段级位')
  const back = ui('Retour au salon', 'Back to lobby', 'Volver a la sala', 'Voltar ao salão', '返回大厅')
  const games = ui('Parties en direct', 'Live games', 'Partidas en directo', 'Partidas ao vivo', '正在对弈')
  const rows = findTables(tables, filter)
  const number = (id: number) => ui(`Table ${id}`, `Table ${id}`, `Mesa ${id}`, `Mesa ${id}`, `第 ${id} 桌`)

  return <section className="igs-panel" data-stage={stage}>
    {stage === 'home' ? <div className="igs-intro">
      <h2>{ui('Observer une partie', 'Watch a game', 'Ver una partida', 'Assistir a uma partida', '观看对局')}</h2>
      <p className="quiet">{ui(
        'Suis une table publique sur ton goban. La connexion à IGS est en clair. Masame reste en mode invité et n’envoie aucun identifiant.',
        'Watch a public game on your board. The IGS connection is unencrypted. Masame uses guest access only and sends no credentials.',
        'Sigue una mesa pública en tu tablero. La conexión a IGS no está cifrada. Masame solo permite observar como invitado y no envía credenciales.',
        'Acompanhe uma mesa pública no seu tabuleiro. A conexão com o IGS não é criptografada. O Masame usa apenas o modo visitante e não envia credenciais.',
        '在棋盘上观看公开对局。IGS 连接未加密，Masame 仅允许访客观战，不发送登录凭据。')}</p>
      {inTauri() ? <button className="btn accent" onClick={() => void list()}>{games}</button>
        : <p className="quiet">{ui('Disponible dans l’application Masame.', 'Available in the Masame app.', 'Disponible en la aplicación Masame.', 'Disponível no aplicativo Masame.', '请在 Masame 应用中打开。')}</p>}
    </div> : <>
      <div className="igs-toolbar">
        <h2 tabIndex={-1} ref={focus}>{selected ? number(selected.id) : games}</h2>
        <button className="link" onClick={reset}>{back}</button>
      </div>
      {stage === 'loading' || stage === 'joining' ? <p className="quiet" role="status">{t.ogsLoading}</p>
        : stage === 'list' ? <>
          <div className="igs-filter">
            <input type="search" className="ogs-input" autoComplete="off" spellCheck={false} placeholder={byId} aria-label={byId}
              value={filter} onChange={e => { setFilter(e.target.value); setLimit(24) }} />
            <button className="link" onClick={() => void list()}>{t.ogsRefresh}</button>
          </div>
          <div className="igs-list">
            {rows.slice(0, limit).map(table => <button key={table.id} className="igs-table" onClick={() => void watch(table)}>
              <span>{number(table.id)}</span>
              <span className="igs-ranks"><span className="igs-b" aria-label={t.color(1)} />{table.blackRank || '–'}<span className="igs-w" aria-label={t.color(-1)} />{table.whiteRank || '–'}</span>
              <span>{table.size}×{table.size}</span><span>{t.ogsMoveN(table.moves)}</span>
            </button>)}
            {!rows.length && <p className="quiet" role="status">{t.none}</p>}
            {rows.length > limit && <button className="link" onClick={() => setLimit(n => n + 24)}>
              {ui('Voir plus de tables', 'More tables', 'Ver más mesas', 'Ver mais mesas', '查看更多棋桌')}</button>}
          </div>
        </> : <>
          {frame && <LiveBoard surface={surface} frame={frame} last={last} />}
          {stage === 'watch' ? <div className="igs-toolbar">
            <span className="quiet" role="status">{t.ogsLiveNow}</span>
            <button className="btn" onClick={() => void list()}>{ui('Changer de table', 'Switch tables', 'Cambiar de mesa', 'Trocar de mesa', '更换棋桌')}</button>
          </div> : <div className="igs-toolbar">
            <p className="quiet" role="status">{stage === 'gone'
              ? ui('La table n’est plus disponible.', 'This table is no longer available.', 'La mesa ya no está disponible.', 'A mesa não está mais disponível.', '该棋桌已不可用。')
              : ui('Connexion à IGS interrompue. Recharge la liste des parties.', 'IGS disconnected. Reload the game list.', 'Se perdió la conexión con IGS. Vuelve a cargar la lista.', 'A conexão com o IGS foi interrompida. Recarregue a lista.', 'IGS 连接已断开，请刷新对局列表。')}</p>
            <button className="btn" onClick={() => void list()}>{t.retry}</button>
          </div>}
        </>}
    </>}
  </section>
}
