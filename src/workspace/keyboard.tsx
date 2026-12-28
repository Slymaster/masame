import { ui } from '../i18n/ui'
import { useLayoutEffect, useState, type KeyboardEvent } from 'react'
import { t } from '../i18n'
import type { Vertex } from '../game'
import type { Board3DState } from '../board3d/Board3D'
import { gtp } from '../katago'
import { markName } from './markup'
import { isMobile } from '../platform'

export function useKeyboardBoard(state: Board3DState, place: (v: Vertex) => void) {
  const [cursor, setCursor] = useState<Vertex | null>(null)
  useLayoutEffect(() => {
    if (!state.frameOnly) return
    if (document.activeElement instanceof HTMLCanvasElement) document.activeElement.blur()
    setCursor(null)
  }, [state.frameOnly])
  const n = state.signMap.length, mid = Math.floor((n - 1) / 2)
  const [x, y] = cursor && cursor.every(i => i < n) ? cursor : [mid, mid]
  const onKeyDown = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if (e.altKey || e.metaKey || e.ctrlKey || (state.drawing || state.inspectable === 'follow') && e.key === 'Escape') return
    const d: Record<string, Vertex> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const dir = d[e.key]
    if (!dir && !['Enter', ' ', 'Escape', 'Home', 'End'].includes(e.key)) return
    e.preventDefault(); e.stopPropagation()
    const clamp = (i: number) => Math.min(n - 1, Math.max(0, i))
    if (dir) setCursor([clamp(x + dir[0]), clamp(y + dir[1])])
    else if (e.key === 'Home' || e.key === 'End') setCursor([e.key === 'Home' ? 0 : n - 1, y])
    else if (e.key === 'Escape') e.currentTarget.blur()
    else if (!e.repeat && (state.interactive || state.inspectable && stone)) place([x, y])
  }
  const stone = state.signMap[y][x]
  const label = stone ? t.color(stone) : ui('vide', 'empty', 'vacío', 'vazio', '空')
  const here = ([i, j]: Vertex) => i === x && j === y
  const mark = state.diagram?.points.find(p => here(p.at))
  const lines = state.diagram?.links.filter(l => here(l.from) || here(l.to)).map(l =>
    [markName(l.kind), gtp(l.from, n), gtp(l.to, n)].join(' ')).join(', ')
  const a11y = isMobile ? {} : {
    tabIndex: 0, role: 'application', onKeyDown,
    'aria-description': state.drawing
      ? ui('Flèches pour parcourir, Entrée pour annoter, Échap pour arrêter.',
        'Arrows to explore, Enter to mark, Escape to stop.',
        'Flechas para explorar, Intro para marcar, Esc para terminar.',
        'Setas para explorar, Enter para marcar, Esc para parar.', '方向键浏览，回车添加标记，Esc 停止。')
      : state.inspectable ? ui('Flèches pour parcourir, Entrée sur une pierre pour suivre son groupe.',
        'Arrows to explore, Enter on a stone to follow its group.',
        'Flechas para explorar, Intro sobre una piedra para seguir su grupo.',
        'Setas para explorar, Enter em uma pedra para acompanhar o grupo.', '方向键浏览，在棋子上按回车跟踪棋块。')
      : ui('Flèches pour parcourir, Entrée pour jouer, Échap pour quitter le goban.',
        'Arrows to explore, Enter to play, Escape to leave the board.',
        'Flechas para explorar, Intro para jugar, Esc para salir del tablero.',
        'Setas para explorar, Enter para jogar, Esc para sair do tabuleiro.', '方向键浏览，回车落子，Esc 离开棋盘。'),
    onFocus: (e: React.FocusEvent<HTMLCanvasElement>) => { if (e.currentTarget.matches(':focus-visible')) setCursor([x, y]) },
    onBlur: () => setCursor(null),
    // A pointing device should keep the history shortcuts available after a move.
    onMouseDown: (e: React.MouseEvent<HTMLCanvasElement>) => e.preventDefault(),
    onPointerDown: (e: React.PointerEvent<HTMLCanvasElement>) => { e.currentTarget.blur(); setCursor(null) },
  }
  const visible = !!cursor && !isMobile && !state.frameOnly
  return { a11y, state: visible ? { ...state, frame: [x, y, x, y] as [number, number, number, number] } : state,
    announcement: !isMobile && <output className="board-cursor" aria-live="polite" aria-atomic="true" hidden={!visible}>
      {visible && [gtp([x, y], n), label, mark?.shape && markName(mark.shape), mark?.label, lines,
        state.diagram?.group?.liberties.some(here) && (ui('Liberté', 'Liberty', 'Libertad', 'Liberdade', '气')),
        state.diagram?.group?.stones.some(here) && (ui('Groupe suivi', 'Selected group', 'Grupo seleccionado', 'Grupo selecionado', '当前跟踪的棋块')),
        state.drawing ? markName(state.drawing)
          : state.inspectable === 'follow' && stone ? (ui('Échap pour arrêter le suivi', 'Escape to stop following', 'Esc para dejar de seguir', 'Esc para parar de acompanhar', '按 Esc 停止跟踪'))
          : state.inspectable && stone ? (ui('Entrée pour suivre', 'Enter to follow', 'Intro para seguir', 'Enter para acompanhar', '按回车跟踪'))
          : state.interactive && t.color(state.toPlay)].filter(Boolean).join(' · ')}
    </output> }
}
