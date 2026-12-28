import { useMemo, useState } from 'react'
import { isItem, lineOf, mv, positionOf, type Deck, type Exercise } from '../exercises/deck'
import { t } from '../i18n'
import { ui } from '../i18n/ui'
import { gtp } from '../katago'
import { canCountLocally } from '../rules'
import { Seg } from '../Seg'
import { StoneDiagram } from '../workspace/PositionDiagram'
import './ArchiveCards.css'

/** Read only the saved record. positionOf tolerates irregular SGFs, so check
 * the actual history before replaying a saved variation or quoting a gap. */
export function archiveData(x: Exercise) {
  if (!isItem(x)) return
  const base = positionOf(x)
  const start = base.cursor
  for (let i = 0; i < start; i++) {
    base.goTo(i)
    const v = base.moves[i].vertex
    if (base.ended || (v && !base.isLegal(v))) return
  }
  base.goTo(start)
  const ld = x.kind === 'ld'
  // Older life-and-death cards have only a diagram. Their “played” pass
  // is a placeholder, and their loss compares two different sides to move.
  if (ld && x.history) {
    const diagram = positionOf({ ...x, history: undefined })
    if (diagram.board.diff(base.board)?.length) return
  }
  const usable = !base.ended && canCountLocally(x.rules) && (!ld || !!x.history)
  const playedLine = usable && !ld ? lineOf(x.played + x.punish) : []
  const betterLine = usable ? lineOf(x.better) : []
  const played = base.branch(start, playedLine), better = base.branch(start, betterLine)
  const partial = !usable || !betterLine.length ||
    played.cursor !== start + playedLine.length || better.cursor !== start + betterLine.length
  const gap = !partial && !ld && x.loss >= 0 && x.played !== x.better.slice(0, 2) ? x.loss : undefined
  return { base, start, played, better, partial, gap }
}

const title = () => ui('Cartes KataGo enregistrées', 'Saved KataGo cards', 'Tarjetas guardadas de KataGo', 'Cartões salvos do KataGo',
  '已保存的 KataGo 练习卡')
const previous = () => ui('Carte précédente', 'Previous card', 'Tarjeta anterior', 'Cartão anterior', '上一张')
const next = () => ui('Carte suivante', 'Next card', 'Tarjeta siguiente', 'Próximo cartão', '下一张')

function CardReader({ item }: { item: Exercise }) {
  const data = useMemo(() => archiveData(item), [item])
  const [line, select] = useState<'played' | 'better'>(data && data.played.cursor > data.start ? 'played' : 'better')
  const [step, jump] = useState(1)
  if (!data) return <p className="quiet">{t.libraryPreview.error}</p>
  const { start, played, better, partial, gap } = data
  const game = data[line], count = game.cursor - start
  const offset = Math.min(step, count)
  const move = offset ? game.moves[start + offset - 1] : null
  const label = !move ? t.libraryPreview.start : move.vertex
    ? t.libraryPreview.move(move.sign, gtp(move.vertex, item.size)) : t.passes(move.sign)
  const actual = ui('Coup joué', 'Played move', 'Jugada realizada', 'Jogada feita', '实战着法')
  const alternative = ui('Variante KataGo', 'KataGo line', 'Variante de KataGo', 'Variante do KataGo', 'KataGo 变化图')
  return <>
    <div className="archive-info">{t.move(mv(item))} · {t.sharing.turn(item.sign)} · {item.size}×{item.size}</div>
    {played.cursor > start && better.cursor > start
      ? <Seg label={t.history} value={line} options={[['played', actual], ['better', alternative]]}
        set={v => { select(v); jump(1) }} />
      : !!count && <b>{line === 'played' ? actual : alternative}</b>}
    <StoneDiagram board={game.boards[start + offset].signMap} label={label}>
      {move?.vertex && <circle cx={move.vertex[0]} cy={move.vertex[1]} r=".23" fill="none"
        stroke={move.sign === 1 ? '#fff9e9' : '#932f1e'} strokeWidth=".1" />}
    </StoneDiagram>
    {!!count && <div className="archive-controls">
      <button type="button" aria-label={t.prev} disabled={!offset} onClick={() => jump(offset - 1)}>‹</button>
      <span role="status">{line === 'played' && offset > 1 ? 'KataGo · ' : ''}{label} · {offset}/{count}</span>
      <button type="button" aria-label={t.next} disabled={offset === count} onClick={() => jump(offset + 1)}>›</button>
    </div>}
    {gap !== undefined && <p>{ui('Écart estimé par KataGo', 'KataGo’s estimated difference',
      'Diferencia estimada por KataGo', 'Diferença estimada pelo KataGo', 'KataGo 估算的目数差')} · {t.points(Math.round(gap * 10) / 10)}</p>}
    {partial && <p className="quiet">{ui('Archive incomplète. Seuls les coups vérifiables sont affichés.',
      'Incomplete archive. Only verified moves are shown.', 'Archivo incompleto. Solo se muestran las jugadas verificables.',
      'Arquivo incompleto. Apenas as jogadas verificáveis são exibidas.', '记录不完整，只显示能核实的着法。')}</p>}
  </>
}

/** An ungraded viewer. It never opens the exercise trainer or writes to FSRS. */
export function ArchiveCards({ deck }: { deck: Deck }) {
  const [open, setOpen] = useState(false)
  const [index, go] = useState(0)
  const entries = useMemo(() => Object.entries(deck.items).sort(([, a], [, b]) => b.t - a.t), [deck.items])
  if (!entries.length) return null
  const i = Math.min(index, entries.length - 1), [key, item] = entries[i]
  return <details className="archive-cards" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{title()} · {entries.length}</summary>
    {open && <div className="archive-reader">
      <p className="quiet">{ui('Lecture seule. Les échéances restent inchangées.',
        'Read only. Review dates stay the same.', 'Solo lectura. Las fechas de repaso no cambian.',
        'Somente leitura. As datas de revisão não mudam.', '仅供查看，不会改变复习时间。')}</p>
      {entries.length > 1 && <div className="archive-controls">
        <button type="button" aria-label={previous()} disabled={!i} onClick={() => go(i - 1)}>←</button>
        <span aria-live="polite">{i + 1} / {entries.length}</span>
        <button type="button" aria-label={next()} disabled={i + 1 === entries.length} onClick={() => go(i + 1)}>→</button>
      </div>}
      <CardReader key={key} item={item} />
    </div>}
  </details>
}
