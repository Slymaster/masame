import { ui } from '../i18n/ui'
import { useLayoutEffect, useMemo, useState } from 'react'
import type { Vertex } from '../game'
import { useStudyChain } from './StudyChain'
import { Icon } from '../Icon'
import { gtp } from '../katago'
import type { Study } from './document'
import { diagram, markedAt, markName, nextLabel, type Stroke } from './markup'
import './studyTools.css'

const paths = {
  TR: 'M12 3.7L21.1 19.6H2.9Z', CR: 'M12 3.7a8.3 8.3 0 1 0 0 16.6a8.3 8.3 0 1 0 0-16.6',
  SQ: 'M4.5 4.5h15v15h-15z', MA: 'M5 5l14 14M5 19L19 5',
  LB: 'M4.5 20l7.5-16 7.5 16M7.4 14.1h9.2', AR: 'M4 20L20 4m-10 0h10v10',
  LN: 'M4.5 19.5l15-15', erase: 'M10 20l-7-7L13 3l8 8-9 9H10Zm-3-11 8 8m-4 3h10',
}
const tools = Object.keys(paths) as (keyof typeof paths)[]
const same = (v: Vertex, p: Vertex) => v[0] === p[0] && v[1] === p[1]
const glyph = (tool: keyof typeof paths) => <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[tool]} /></svg>

export function useStudyTools(doc: Study | null, edit: (f: (s: Study) => void) => void) {
  const g = doc?.game, node = g?.nodes[g.cursor], size = g?.info.size ?? 0
  const [tool, select] = useState<keyof typeof paths | null>(null)
  const chain = useStudyChain(tool ? undefined : g, i => edit(s => s.game.goTo(i)))
  const [anchor, start] = useState<Vertex>()
  const [custom, setCustom] = useState('')
  const [hidden, hide] = useState(false)
  const marks = useMemo(() => node ? diagram(node.data, size) : undefined, [node, node?.data, size])
  const choose = (next: typeof tool) => { select(next); start(undefined); setCustom(''); hide(false) }
  useLayoutEffect(() => { start(undefined) }, [node])
  useLayoutEffect(() => { choose(null) }, [doc])
  if (!doc || !g || !marks) return null

  const count = marks.points.reduce((n, m) => n + (m.shape && m.label ? 2 : 1), marks.links.length)
  const last = g.lastMove?.vertex
  const visibility = hidden ? ui('Afficher les repères', 'Show markup', 'Mostrar marcas', 'Mostrar marcas', '显示标记') : ui('Masquer les repères', 'Hide markup', 'Ocultar marcas', 'Ocultar marcas', '隐藏标记')
  const title = ui('Repères', 'Markup', 'Marcas', 'Marcas', '标记'), done = ui('Terminer', 'Done', 'Listo', 'Pronto', '完成')
  const drawing = !!tool, label = nextLabel(marks.points)
  const invalid = !!custom && !/^[\p{L}\p{N}]{1,3}$/u.test(custom)
  const apply = (at: Vertex) => {
    if (!tool) return
    let stroke: Stroke
    if (tool === 'AR' || tool === 'LN') {
      if (!anchor) { start(at); return }
      start(undefined)
      if (same(anchor, at)) return
      stroke = { tool, at: anchor, to: at }
    } else if (tool === 'LB') {
      if (invalid) return
      stroke = { tool, at, label: custom || label }
      setCustom('')
    } else stroke = { tool, at }
    edit(s => s.mark(stroke))
  }
  const step = tool === 'AR' || tool === 'LN'
    ? anchor ? (ui(`Depuis ${gtp(anchor, size)}, choisis l’arrivée.`,
      `From ${gtp(anchor, size)}, pick the end.`,
      `Desde ${gtp(anchor, size)}, elige el final.`,
      `A partir de ${gtp(anchor, size)}, escolha o fim.`, `从 ${gtp(anchor, size)} 出发，选择终点。`))
      : ui('Choisis le départ, puis l’arrivée.',
        'Pick the start, then the end.',
        'Elige el inicio y luego el final.',
        'Escolha o início e depois o fim.', '先选择起点，再选择终点。')
    : tool === 'erase' ? (ui('Efface les repères qui touchent ce point.',
      'Remove marks and lines that touch this point.',
      'Quitar las marcas y líneas que tocan este punto.',
      'Remova as marcas e linhas que tocam este ponto.', '清除与此点相连的标记和线条。'))
    : tool === 'LB' ? (invalid ? (ui('Utilise une à trois lettres ou chiffres.',
      'Use one to three letters or digits.',
      'Usa de una a tres letras o dígitos.',
      'Use de uma a três letras ou dígitos.', '请输入 1 至 3 个字母或数字。'))
      : ui('Automatique ou au choix, trois caractères maximum.',
        'Auto or custom, up to three characters.',
        'Automático o personalizado, hasta tres caracteres.',
        'Automático ou personalizado, até três caracteres.', '自动编号或自定义，最多三个字符。'))
    : ui('Clique une seconde fois pour retirer le symbole.',
      'Click again to remove the symbol.',
      'Haz clic de nuevo para quitar el símbolo.',
      'Clique de novo para remover o símbolo.', '再次点击可移除该符号。')
  const heading = <div className="study-heading">
    <h2>{g.onMain ? ui('Ligne principale', 'Main line', 'Línea principal', 'Linha principal', '主线') : 'Variation'}</h2>
    <div className="markup-actions">
      {!drawing && count > 0 && <button type="button" className="markup-visibility" onClick={() => hide(!hidden)}
        aria-label={visibility} title={visibility}><Icon name={hidden ? 'eye-off' : 'eye'} /></button>}
      <button type="button" aria-expanded={drawing} className="markup-toggle" onClick={() => choose(drawing ? null : 'TR')}
        title={drawing ? (ui('Reprendre la pose de pierres · Échap', 'Return to playing stones · Esc', 'Volver a jugar piedras · Esc', 'Voltar a jogar pedras · Esc', '恢复落子 · Esc')) : (ui('Annoter le goban', 'Mark the board', 'Marcar el tablero', 'Marcar o tabuleiro', '在棋盘上添加标记'))}>
        {drawing ? glyph(tool) : !count && glyph('TR')}{drawing ? done : title}{!drawing && count > 0 && <span>{count}</span>}
      </button>
    </div>
  </div>
  const panel = <>{heading}
    {tool ? <div className="markup-tools">
      <div className="markup-options" role="group" aria-label={title}>
        {tools.map(id => <button type="button" key={id} title={markName(id)} aria-label={markName(id)}
          aria-pressed={id === tool} onClick={() => choose(id)}>{glyph(id)}</button>)}
      </div>
      <div className="markup-help">
        {tool === 'LB' && <input type="text" value={custom} placeholder={label} maxLength={6} autoComplete="off" spellCheck={false}
          aria-label={markName('LB')} aria-invalid={invalid} onChange={e => setCustom(e.target.value)}
          onKeyDown={e => { if (!e.nativeEvent.isComposing && (e.key === 'Enter' || e.key === 'Escape')) e.currentTarget.blur() }} />}
        <p className="quiet" role="status"><b>{markName(tool)}</b> · {step}</p>
      </div>
    </div> : chain?.panel ?? <p className="quiet">{g.ended
      ? ui('Sélectionne une pierre pour voir ses libertés.', 'Select a stone to see its liberties.', 'Elige una piedra para ver sus libertades.', 'Escolha uma pedra para ver suas liberdades.', '选择一颗棋子以查看其气。')
      : ui('Essaie une suite ou sélectionne une pierre pour suivre ses libertés.', 'Try a line or select a stone to follow its liberties.',
        'Prueba una secuencia o elige una piedra para seguir sus libertades.', 'Tente uma sequência ou escolha uma pedra para acompanhar suas liberdades.', '试下一段变化，或选择一颗棋子跟踪其气。')}</p>}
  </>
  return {
    panel, drawing: tool ?? undefined, apply, inspect: chain?.inspect,
    escape: tool ? () => anchor ? start(undefined) : choose(null) : chain?.release,
    ink: chain?.group || !hidden && (count || anchor)
      ? { ...(hidden ? { points: [], links: [] } : marks), anchor, group: chain?.group } : undefined,
    onLast: !hidden && markedAt(marks, last),
  }
}
