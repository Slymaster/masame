import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { HOSHI } from '../board/BoardView'
import type { Game } from '../game'
import { t } from '../i18n'
import { Icon } from '../Icon'
import { gtp } from '../katago'
import * as library from '../library'
import { protectedSource } from '../ogsSafety'
import { loadSgf, MAX_SGF } from '../sgf'
import { canOpenAt, previewStops } from './preview'

type RecordView = { game: Game; stops: ReturnType<typeof previewStops> }
type State = RecordView | 'error' | 'blocked' | null

/** A flat kifu diagram. No animation, audio, engine, or secondary WebGL context. */
function Diagram({ record, index, label }: { record: RecordView; index: number; label: string }) {
  const { game, stops } = record, { cursor, move } = stops[index]
  const n = game.info.size, last = move?.vertex, board = game.boards[cursor].signMap
  const grid = Array.from({ length: n }, (_, i) => `M0 ${i}H${n - 1}M${i} 0V${n - 1}`).join('')
  return <svg className="lib-diagram" role="img" aria-label={t.boardLabel(n) + ' · ' + label}
    viewBox={`-0.85 -0.85 ${n + .7} ${n + .7}`}>
    <path d={grid} fill="none" stroke="#604424" strokeWidth={.055} />
    {HOSHI[n]?.map(([x, y]) => <circle key={x + '-' + y} cx={x} cy={y} r={.115} fill="#462f18" />)}
    {board.map((row, y) => row.map((s, x) => s ? <circle key={y * n + x} cx={x} cy={y} r={.47}
      data-point={gtp([x, y], n)} data-color={s} fill={s === 1 ? '#251e19' : '#fffaf2'} stroke="#291d15" strokeWidth={.055} /> : null))}
    {last && board[last[1]][last[0]] === move.sign && <circle cx={last[0]} cy={last[1]} r={.205}
      fill="none" stroke={move.sign === 1 ? '#fff9e9' : '#932f1e'} strokeWidth={.11} />}
  </svg>
}

// WebKit scrollIntoView can overshoot inside a CSS-zoomed sheet. Work in physical
// rectangles, then translate the smallest necessary scroll back to CSS pixels.
function reveal(box: HTMLDivElement, row: HTMLElement) {
  const sheet = row.closest<HTMLElement>('.sheet')
  const header = sheet?.querySelector('header')
  if (!sheet || !header || !sheet.offsetHeight) return
  const area = sheet.getBoundingClientRect(), scale = area.height / sheet.offsetHeight
  const top = header.getBoundingClientRect().bottom + 6, bottom = area.bottom - 6
  const full = row.getBoundingClientRect()
  const target = full.height <= bottom - top ? full : box.getBoundingClientRect()
  const shift = target.top < top ? target.top - top : Math.max(0, target.bottom - bottom)
  if (scale && shift) sheet.scrollTop += shift / scale
}

/** Mounted for a single explicit selection. All moves belong to this detached record. */
export function LibraryPreview({ entry, onOpen, disabled }: {
  entry: library.Entry; onOpen: (cursor?: number) => void; disabled: boolean
}) {
  const [value, setValue] = useState<State>(null), [index, setIndex] = useState(0)
  const [attempt, retry] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const id = entry.id, l = t.libraryPreview
  useEffect(() => {
    let closed = false
    const valid = library.guard(id)
    // StrictMode mounts twice in development. Do not start an abandoned read.
    void Promise.resolve().then(async () => {
      if (closed) return
      if (!valid()) return setValue('error')
      const text = await library.readQueued(id)
      if (closed) return
      if (!valid() || text.length > MAX_SGF) return setValue('error')
      const game = loadSgf(text)
      if (protectedSource(game) !== null) return setValue('blocked')
      const stops = previewStops(game)
      library.rememberTitle(id, game)
      setIndex(stops.length - 1)
      setValue({ game, stops })
    }).catch(() => { if (!closed) setValue('error') })
    return () => { closed = true }
  }, [id, attempt])
  useLayoutEffect(() => {
    const row = box.current?.closest('li')
    if (!row || !value || !row.contains(document.activeElement)) return
    if (row.querySelector('.lib-peek') === document.activeElement) {
      const control = box.current?.querySelector('input') ?? box.current?.querySelector<HTMLButtonElement>('.lib-jump, .lib-retry')
      control?.focus({ preventScroll: true })
    }
    if (box.current) reveal(box.current, row)
  }, [value])

  if (!value || typeof value === 'string') return <div className="lib-preview lib-wait" ref={box}>
    <span role="status">{!value ? t.gamesLoading : value === 'blocked' ? l.blocked : l.error}</span>
    {value === 'error' && <button type="button" className="lib-retry link" onClick={() => {
      box.current?.closest('li')?.querySelector<HTMLButtonElement>('.lib-peek')?.focus({ preventScroll: true })
      setValue(null); retry(a => a + 1)
    }}>{t.retry}</button>}
  </div>
  const { game, stops } = value, total = stops.length - 1, { cursor, move } = stops[index]
  const caption = move ? move.vertex ? l.move(move.sign, gtp(move.vertex, game.info.size)) : t.passes(move.sign)
    : total ? l.start : l.position
  const title = total ? `${t.move(index)} / ${total}` : t.boardLabel(game.info.size)
  const label = title + ' · ' + caption
  const jump = canOpenAt(entry)
  return <div className="lib-preview" role="group" aria-label={l.show} ref={box}>
    <Diagram record={value} index={index} label={label} />
    <div className="lib-details">
      <span className="lib-line">{l.main}</span>
      <strong>{title}</strong>
      <span aria-live="polite" aria-atomic="true">{caption}</span>
      {Number.isFinite(parseFloat(game.root.data.KM?.[0])) && <span className="lib-komi">{l.komi(game.info.komi)}</span>}
      <button type="button" className="lib-jump" disabled={disabled}
        onClick={() => onOpen(jump ? cursor : undefined)}>{jump ? l.jump : l.open}</button>
    </div>
    {total > 0 && <div className="tl" style={{ '--n': total } as CSSProperties}>
      <button type="button" className="chev" disabled={!index} onClick={() => setIndex(index - 1)} aria-label={t.prev}><Icon name="chevron-left" /></button>
      <input type="range" min={0} max={total} value={index} aria-label={l.main} aria-valuetext={label}
        onChange={e => setIndex(Number(e.target.value))} />
      <button type="button" className="chev" disabled={index === total} onClick={() => setIndex(index + 1)} aria-label={t.next}><Icon name="chevron-right" /></button>
    </div>}
  </div>
}
