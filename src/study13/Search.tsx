import { useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '../Icon'
import { openSgfFile } from '../files'
import type { Game } from '../game'
import { t } from '../i18n'
import { ui } from '../i18n/ui'
import { gtp, inTauri } from '../katago'
import * as library from '../library'
import { assistanceGuard, settledResult } from '../ogsSafety'
import { invalidFile } from './controls'
import { finished, readFinished } from './logic'
import { corners, findShapes, type Corner, type Hit, type Pattern } from './shapes'

const names = () => [
  ui('Haut gauche', 'Top left', 'Arriba a la izquierda', 'Superior esquerdo', '左上'),
  ui('Haut droit', 'Top right', 'Arriba a la derecha', 'Superior direito', '右上'),
  ui('Bas gauche', 'Bottom left', 'Abajo a la izquierda', 'Inferior esquerdo', '左下'),
  ui('Bas droit', 'Bottom right', 'Abajo a la derecha', 'Inferior direito', '右下'),
]
const arrows = ['↖', '↗', '↙', '↘']
interface Result extends Hit { title: string }
interface Progress { done: number; total: number; skipped: number; hits: Result[] }
type Source = 'library' | 'file' | 'current'
const pageSize = 6

function Diagram({ stones }: { stones: string }) {
  const n = Math.sqrt(stones.length)
  return <svg className="s13-map" aria-hidden="true" viewBox={`-.58 -.58 ${n + .16} ${n + .16}`}>
    {Array.from({ length: n }, (_, i) =>
      <path key={i} d={`M0 ${i}H${n - 1} M${i} 0V${n - 1}`} fill="none" stroke="currentColor" opacity=".65" strokeWidth=".04" />)}
    {[...stones].map((s, i) => s !== '.' && <circle key={i} cx={i % n} cy={Math.floor(i / n)} r=".43"
      fill={s === 'x' ? '#212223' : '#fffdf8'} stroke="#32312d" strokeWidth=".05" />)}
  </svg>
}

function Occurrence({ result }: { result: Result }) {
  const [open, setOpen] = useState(false)
  const { title, ply, size, corner, next, stones } = result
  return <li>
    <button type="button" className="s13-hit" aria-expanded={open} onClick={() => setOpen(!open)}>
      <Diagram stones={stones} />
      <span><b dir="auto">{title}</b><small>{t.move(ply)} · {names()[corner]} · {size}×{size}</small>
        <span>{open ? ui('Masquer la suite', 'Hide continuation', 'Ocultar continuación', 'Ocultar sequência', '隐藏后续')
          : ui('Révéler la suite', 'Reveal continuation', 'Ver continuación', 'Ver sequência', '显示后续')}</span></span>
    </button>
    {open && <div className="s13-reveal" aria-live="polite">{next.length ? next.map(({ sign, vertex }, i) =>
      <span key={i}><b>{ply + i + 1}</b> {t.color(sign)} {vertex ? gtp(vertex, size) : t.pass}</span>)
      : ui('Fin de partie', 'End of game', 'Fin de la partida', 'Fim da partida', '对局结束')}</div>}
  </li>
}

export function Search({ game, query, corner, setCorner }: {
  game: Game; query?: Pattern; corner: Corner; setCorner: (k: Corner) => void
}) {
  const [progress, setProgress] = useState<Progress>()
  const [limit, setLimit] = useState(pageSize)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'library' | 'file'>()
  const generation = useRef(0)
  const cancel = () => { generation.current++; setBusy(false); setProgress(undefined); setError(undefined); setLimit(pageSize) }
  useLayoutEffect(() => {
    const unsubscribe = library.onDelete(() => cancel())
    return () => { generation.current++; unsubscribe() }
  }, [])
  const search = async (source: Source) => {
    if (!query) return
    cancel()
    const id = generation.current, allowed = assistanceGuard(game)
    const live = () => id === generation.current && allowed()
    setBusy(true)
    try {
      if (source !== 'library') {
        const text = source === 'file' ? await openSgfFile() : undefined
        if (!live() || text === null) return
        const target = text === undefined ? game : readFinished(text)
        if (!target || !finished(target)) { setError('file'); return }
        const title = library.gameTitle(target) || [target.info.playerBlack, target.info.playerWhite].filter(Boolean).join(' / ') || 'SGF'
        setProgress({ done: 1, total: 1, skipped: 0, hits: findShapes(target, query).map(hit => ({ ...hit, title })) })
        return
      }
      const entries = (await library.load()).filter(e => e.size >= query.side && !e.resume && settledResult(e.result) && !/^void$/i.test(e.result!.trim()))
      if (!live()) return
      const hits: Result[] = []
      let done = 0, skipped = 0
      const report = () => setProgress({ done, total: entries.length, skipped, hits: hits.slice() })
      report()
      // Deliberately read one SGF at a time. Retain small diagrams, never whole games.
      for (const entry of entries) {
        if (!live()) return
        const valid = library.guard(entry.id)
        try {
          const text = await library.readQueued(entry.id)
          if (!live()) return
          const target = valid() ? readFinished(text) : undefined
          if (target) {
            const title = library.displayTitle(entry) || [entry.black.name, entry.white.name].filter(Boolean).join(' / ') || 'SGF'
            for (const hit of findShapes(target, query)) hits.push({ ...hit, title })
          } else skipped++
        } catch { if (!live()) return; skipped++ }
        done++
        if (done % 5 === 0) {
          report()
          await new Promise(resolve => setTimeout(resolve, 0))
        }
      }
      if (live()) report()
    } catch { if (live()) setError(source === 'library' ? 'library' : 'file') }
    finally { if (live()) setBusy(false) }
  }
  return <>
    <p>{ui('Choisis un coin. Les quatre coins et leurs reflets sont comparés, couleurs et cases vides comprises.',
      'Pick a corner. All four corners and their reflections are matched, including colours and empty points.',
      'Elige una esquina. Se comparan las cuatro y sus reflejos, incluidos los colores y los puntos vacíos.',
      'Escolha um canto. Comparamos os quatro cantos e seus reflexos, incluindo cores e pontos vazios.', '选择一角。比较四角及其镜像，包含棋子颜色和空点。')}</p>
    <div className="s13-line s13-corners">{corners.map(k =>
      <button type="button" key={k} aria-pressed={k === corner} aria-label={names()[k]} title={names()[k]} onClick={() => setCorner(k)}>{arrows[k]}</button>)}</div>
    {!query ? <p role="status">{ui('Choisis une zone avec au moins une pierre.', 'Select an area with at least one stone.',
      'Selecciona una zona con al menos una piedra.', 'Selecione uma área com pelo menos uma pedra.', '请至少选中一颗棋子。')}</p> :
      <div className="s13-line">
        {busy ? <button type="button" onClick={cancel}>{t.cancel}</button> : <>
          {inTauri() && <button type="button" onClick={() => search('library')}><Icon name="library" />
            {ui('Mes parties terminées', 'My finished games', 'Mis partidas terminadas', 'Minhas partidas concluídas', '我的已结束对局')}</button>}
          {finished(game) && <button type="button" onClick={() => search('current')}>{ui('Cette ligne', 'This line', 'Esta línea', 'Esta linha', '当前手顺')}</button>}
          <button type="button" onClick={() => search('file')}><Icon name="search" />{ui('Dans un SGF', 'In an SGF', 'En un SGF', 'Em um SGF', '搜索 SGF')}</button>
        </>}
      </div>}
    {error && <p role="alert">{error === 'file' ? invalidFile() : ui('Bibliothèque indisponible.', 'Library unavailable.', 'Biblioteca no disponible.', 'Biblioteca indisponível.', '无法打开棋库。')}</p>}
    {progress && <p role="status">
      {ui('Parties', 'Games', 'Partidas', 'Partidas', '对局')} {progress.done}/{progress.total} · {ui('Occurrences', 'Matches', 'Coincidencias', 'Ocorrências', '匹配')} {progress.hits.length}
      {progress.skipped > 0 && <> · {ui('Ignorées', 'Skipped', 'Omitidas', 'Ignoradas', '跳过')} {progress.skipped}</>}
    </p>}
    {progress && !busy && !!progress.hits.length && <>
      <ul className="s13-results">{progress.hits.slice(0, limit).map((hit, i) => <Occurrence key={generation.current + '-' + i} result={hit} />)}</ul>
      {limit < progress.hits.length && <button type="button" onClick={() => setLimit(limit + pageSize)}>
        {ui('Voir plus', 'Show more', 'Ver más', 'Ver mais', '查看更多')}</button>}
    </>}
  </>
}
