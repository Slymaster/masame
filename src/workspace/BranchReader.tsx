import { ui } from '../i18n/ui'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Game, GameNode, Vertex } from '../game'
import { t } from '../i18n'
import { Icon } from '../Icon'
import { ChooseVariation } from './ChooseVariation'
import { gtp } from '../katago'
import { Seal } from '../Seal'
import { begin, nextFrame, rotate, stepReading, type Frame } from './branchReading'
import { Position, type Surface } from './CompareBoards'
import { differentPoints } from './comparison'
import { diagram, hasMarkup, markedAt } from './markup'
import { visitSample, type Fork } from './variations'
import './branchReader.css'

const sides = [0, 1] as const

function caption(node: GameNode, size: number) {
  const m = node.move
  if (!m || m.setup) return node.stones ? ui('Placement', 'Setup', 'Posición preparada', 'Posição montada', '摆子') : (node.data.C || node.data.N) ? ui('Note', 'Note', 'Nota', 'Nota', '注释') : t.libraryPreview.position
  return m.vertex ? t.libraryPreview.move(m.sign, gtp(m.vertex, size)) : t.color(m.sign) + ' ' + t.passed
}

function annotation(node: GameNode) {
  const { N, C } = node.data
  return [N?.[0]?.trim(), C?.[0]?.trim()].filter(Boolean)
}

/** Prefer the SGF author's words. Otherwise describe the actual string at the last move. */
function detail(frame: Frame) {
  const text = annotation(frame.node).join(' · ')
  if (text) {
    const part = Array.from(text.slice(0, 500)).slice(0, 240).join('')
    return part.length < text.length ? part + '…' : text
  }
  return groupDetail(frame)
}

function groupDetail({ board, lastMove, captures }: Frame) {
  const at = lastMove?.vertex
  if (!at || board.signMap[at[1]][at[0]] !== lastMove.sign) return ''
  const stones = board.getChain(at).length, left = board.getLiberties(at).length
  const capture = captures > 0 ? t.captures(captures) : ''
  const group = stones + (stones === 1 ? ui(' pierre', ' stone', ' piedra', ' pedra', ' 子') : ui(' pierres', ' stones', ' piedras', ' pedras', ' 子'))
  const liberty = left + (left === 1 ? ui(' liberté', ' liberty', ' libertad', ' liberdade', ' 气') : ui(' libertés', ' liberties', ' libertades', ' liberdades', ' 气'))
  return [capture, group, liberty].filter(Boolean).join(' · ')
}

/** Replace the opposite diagram with a page. Keep the stone under the reader’s eye
 * in place and never copy an entire SGF comment into the live announcement. */
function NotePage({ frame, label, close }: { frame: Frame; label: string; close: () => void }) {
  const body = useRef<HTMLDivElement>(null)
  const { C, N } = frame.node.data
  const title = N?.[0]?.trim(), text = C?.[0]?.trim()
  useLayoutEffect(() => { body.current?.focus({ preventScroll: true }) }, [])
  useLayoutEffect(() => { if (body.current) body.current.scrollTop = 0 }, [frame.node])
  return <section className="br-page" aria-label={label}>
    <div className="br-byline"><Icon name="book" />{label}</div>
    <div className="br-text" ref={body} tabIndex={0} role="region" aria-label={ui('Note de position', 'Position note', 'Nota de la posición', 'Nota da posição', '局面注释')}>
      {title && <h3 dir="auto">{title}</h3>}
      {text ? <p dir="auto">{text}</p> : !title && <p className="br-empty">{ui('Aucune note à cette position.', 'No note at this position.', 'No hay notas en esta posición.', 'Não há nota nesta posição.', '此局面暂无注释。')}</p>}
    </div>
    <button className="follow-action" onClick={close}>{ui('Revoir les deux gobans', 'Show both boards', 'Mostrar ambos tableros', 'Mostrar os dois tabuleiros', '显示双棋盘')}</button>
  </section>
}

function Diagram({ frame, surface, label, changes, point, number }: {
  frame: Frame; surface: Surface; label: string; changes?: Vertex[]; point?: Vertex | null; number: number
}) {
  const data = frame.node.data
  const ink = useMemo(() => {
    const map = frame.board.signMap
    const marks = hasMarkup(data) ? diagram(data, map.length) : undefined
    // At the common position, identify the next move without covering SGF marks.
    if (!point || map[point[1]][point[0]] || markedAt(marks, point) || number > 999) return marks
    return { links: marks?.links ?? [], points: [...(marks?.points ?? []), { at: point, label: String(number) }] }
  }, [frame, data, point, number])
  const view = markedAt(ink, frame.lastMove?.vertex) ? { ...frame, lastMove: null } : frame
  return <Position game={view} name={label} surface={surface} differences={changes} diagram={ink} />
}

/** Browse an existing fork, without changing the selected path or computing any engine lines. */
export default function BranchReader({ game, fork, surface, other, close, open }: {
  game: Game; fork: Fork; surface: Surface; other: number; close: () => void; open: (op: (game: Game) => void) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [reading, set] = useState(() => begin(fork, game.info.firstSign, [0, other || 1]))
  const [rings, show] = useState(true)
  const [page, read] = useState<0 | 1 | null>(null)
  const returning = useRef<0 | 1 | null>(null)
  const fold = () => { returning.current = page; read(null) }
  useLayoutEffect(() => {
    if (returning.current === null || page !== null) return
    const opener = dialog.current?.querySelectorAll('figure')[returning.current]?.querySelector<HTMLButtonElement>('.br-read')
    const target = opener ?? dialog.current?.querySelector<HTMLButtonElement>('.br-back')
    returning.current = null
    target?.focus({ preventScroll: true })
  }, [page])
  const { frames, depth, indices } = reading
  const visible = page === null ? sides : [page]
  const stage = page === null ? depth : frames[page].at - fork.at
  const count = fork.node.children.length
  const changes = useMemo(() => differentPoints(frames[0], frames[1]), [frames])
  const title = page === null ? ui('Deux variantes', 'Two variations', 'Dos variantes', 'Duas variantes', '两个变化') : ui('Note de position', 'Position note', 'Nota de la posición', 'Nota da posição', '局面注释')
  const start = fork.number ? t.move(fork.number) : ui('Début', 'Start', 'Inicio', 'Início', '开始')
  const name = (side: 0 | 1) => t.variation(indices[side] + 1, count)
  const descriptions = sides.map(i => {
    const frame = frames[i], n = frame.node.children.length
    if (!depth) return frame.number ? t.move(frame.number) + ' · ' + caption(frame.node, game.info.size) : t.libraryPreview.start
    const stop = n === 1 ? '' : n ? n + ui(' suites', ' branches', ' ramas', ' ramificações', ' 分支') : ui('Fin', 'End', 'Final', 'Fim', '结束')
    return [t.move(frame.number), caption(frame.node, game.info.size), stop].filter(Boolean).join(' · ')
  })
  const notes = useMemo(() => depth ? frames.map(detail) : sides.map(i =>
    ui('Suite', 'Next', 'Siguiente', 'Avançar', '后续') + ' · ' + caption(fork.node.children[indices[i]], game.info.size)), [depth, frames, fork.node, indices, game.info.size])
  const step = (d: -1 | 1, distance = 1) => set(r => stepReading(r, d, distance, page))
  const choose = (side: 0 | 1, d: -1 | 1) => set(r =>
    begin(fork, game.info.firstSign, rotate(r.indices, count, side, d)))
  const jump = (side: 0 | 1) => open(g => {
    // At depth zero select the continuation, keeping the goban at the common position.
    visitSample(g, fork, indices[side], frames[side])
  })
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    el.querySelector<HTMLButtonElement>('.br-back')?.focus({ preventScroll: true })
    return () => el.close()
  }, [])
  const before = ui('Étape précédente', 'Previous step', 'Paso anterior', 'Etapa anterior', '上一步'), after = ui('Étape suivante', 'Next step', 'Paso siguiente', 'Próxima etapa', '下一步')
  const skip = ui(' · Maj pour dix étapes', ' · Shift for ten steps', ' · Mayús para avanzar diez pasos', ' · Shift para dez etapas', ' · Shift 跳转十步')
  return createPortal(<dialog className="parallel branch-reader" ref={dialog} aria-label={title}
    onCancel={e => { e.preventDefault(); if (page !== null && e.cancelable) fold(); else close() }}
    onKeyDown={e => {
      if (e.key !== 'F11') e.stopPropagation()
      if (e.altKey || e.metaKey || e.ctrlKey) return
      // Repeated native dialog cancels can become non-cancelable in WebKit.
      if (e.key === 'Escape' && (page !== null || e.repeat)) {
        e.preventDefault()
        if (!e.repeat) fold()
        return
      }
      const home = e.key === 'Home' && !(e.target as Element).closest('.br-text')
      if (home || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        const forward = e.key === 'ArrowRight'
        // A note link can disappear at the next step. Keep arrow navigation in the dialog.
        if ((e.target as Element).closest('.br-read')) {
          dialog.current?.querySelector<HTMLButtonElement>(forward ? '.br-next' : '.br-back')?.focus({ preventScroll: true })
        }
        step(forward ? 1 : -1, home ? depth : e.shiftKey ? 10 : 1)
      }
    }}>
    <div className="parallel-layout">
      <header>
        <Seal />
        <div><h2>{title}</h2><p>{ui('Bifurcation', 'Fork', 'Bifurcación', 'Bifurcação', '分叉')} · {start}{count > 2 && ' · ' + count + ui(' variantes', ' variations', ' variantes', ' variantes', ' 个变化')}</p></div>
        <div className="br-step">
          <button className="br-back" aria-label={before} title={before + ' (←)' + skip} aria-disabled={!depth} onClick={e => step(-1, e.shiftKey ? 10 : 1)}>
            <Icon name="chevron-left" />
          </button>
          <output aria-live="polite" aria-atomic="true">{stage ? ui('Étape ', 'Step ', 'Paso ', 'Etapa ', '第 ') + stage : ui('Départ', 'Start', 'Inicio', 'Início', '起点')}
            <span className="group-spoken">{visible.map(i => ' · ' + [name(i), descriptions[i], notes[i]].filter(Boolean).join(' · '))}</span>
          </output>
          <button className="br-next" aria-label={after} title={after + ' (→)' + skip}
            aria-disabled={!visible.some(i => nextFrame(reading, i))} onClick={e => step(1, e.shiftKey ? 10 : 1)}><Icon name="chevron-right" /></button>
        </div>
        <button onClick={page === null ? close : fold} aria-label={page === null ? t.close : ui('Fermer la note', 'Close note', 'Cerrar nota', 'Fechar nota', '关闭注释')}
          title={t.closeHint}>×</button>
      </header>
      <div className="parallel-boards">
        {sides.map(i => {
          const frame = frames[i], branch = name(i)
          const point = frame.lastMove?.vertex
          const note = page === i && depth
            ? [point && gtp(point, game.info.size), groupDetail(frame)].filter(Boolean).join(' · ')
            : notes[i]
          const canRead = page === null && depth > 0 && annotation(frame.node).length > 0
          const readLabel = ui('Lire la note', 'Read note', 'Leer nota', 'Ler nota', '阅读注释') + ' · ' + branch
          const opposite = page !== null && page !== i
          const turn = (d: -1 | 1) => {
            const label = (d === 1 ? ui('Variante suivante', 'Next variation', 'Variante siguiente', 'Próxima variante', '下一个变化') : ui('Variante précédente', 'Previous variation', 'Variante anterior', 'Variante anterior', '上一个变化')) +
              ' · ' + (i ? ui('à droite', 'right', 'derecha', 'direita', '右侧') : ui('à gauche', 'left', 'izquierda', 'esquerda', '左侧'))
            return count > 2 && <button title={label} aria-label={label} onClick={() => choose(i, d)}>
              <Icon name={d === 1 ? 'chevron-right' : 'chevron-left'} /></button>
          }
          return <figure key={i} data-turned={opposite || undefined} role={opposite ? 'presentation' : undefined}>
            <figcaption>
              <div className="br-switch">{turn(-1)}
                {count > 2 ? <ChooseVariation fork={fork} size={game.info.size} surface={surface} current={indices[i]}
                  initialStep={frame.at - fork.at - 1} side={i} except={indices[1 - i]}
                  label={ui('Choisir une variante', 'Choose a variation', 'Elegir una variante', 'Escolher uma variante', '选择变化') + ' · ' + (i ? ui('à droite', 'right', 'derecha', 'direita', '右侧') : ui('à gauche', 'left', 'izquierda', 'esquerda', '左侧')) + ' · ' + branch}
                  onChoose={({ index, hit }) => {
                    const pair = begin(fork, game.info.firstSign, i ? [indices[0], index] : [index, indices[1]])
                    set(stepReading(pair, 1, hit, null))
                  }}>
                  <b>{indices[i] + 1}</b><Icon name="chevron-right" />
                </ChooseVariation> : <b aria-label={branch}>{indices[i] + 1}</b>}
                {turn(1)}
              </div>
              <strong>{descriptions[i]}</strong>
            </figcaption>
            <Diagram frame={frame} label={branch + ' · ' + descriptions[i]} surface={surface} changes={rings && page === null ? changes : undefined}
              point={!depth ? fork.node.children[indices[i]].move?.vertex : undefined} number={indices[i] + 1} />
            <div className="br-foot">
              <p dir="auto" title={canRead ? undefined : note || undefined}>{canRead ? <button className="br-read" title={readLabel} aria-label={readLabel} onClick={() => read(i)}>
                <Icon name="book" /><span>{note}</span>
              </button> : note}</p>
              <button className="follow-action" onClick={() => jump(i)} aria-label={ui('Ouvrir', 'Open', 'Abrir', 'Abrir', '打开') + ' · ' + branch + ' · ' + descriptions[i]}>
                {ui('Ouvrir la variante ', 'Open variation ', 'Abrir variante ', 'Abrir variante ', '打开变化 ') + (indices[i] + 1)}
                <Icon name="chevron-right" />
              </button>
            </div>
            {opposite && <NotePage frame={frames[page]} label={name(page) + ' · ' + t.move(frames[page].number)} close={fold} />}
          </figure>
        })}
      </div>
      <footer>
        {/* A disabled native checkbox drops keyboard focus in Chromium when the two boards become identical. */}
        <label data-hidden={page !== null || undefined}><input type="checkbox" aria-disabled={!changes.length} checked={rings && !!changes.length}
          onChange={e => { if (changes.length) show(e.target.checked) }} />
          {ui('Différences', 'Differences', 'Diferencias', 'Diferenças', '差异')} ({changes.length})</label>
        <p>{page !== null
          ? ui('← → pour lire la suite. Échap pour comparer.',
            '← → to read on. Esc to compare.',
            '← → para avanzar. Esc para comparar.',
            '← → para avançar. Esc para comparar.', '← → 继续阅读。Esc 返回对比。')
          : ui('← → pour feuilleter les deux suites. Échap pour revenir.',
            '← → to browse both lines. Esc to return.',
            '← → para recorrer ambas líneas. Esc para volver.',
            '← → para percorrer as linhas. Esc para voltar.', '← → 浏览两条变化。Esc 返回。')}</p>
      </footer>
    </div>
  </dialog>, document.body)
}
