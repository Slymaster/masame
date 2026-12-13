import { useLayoutEffect, useMemo, useState } from 'react'
import type { Vertex } from '../game'
import { useStudyChain } from './StudyChain'
import { Icon } from '../Icon'
import { gtp } from '../katago'
import { lang } from '../i18n'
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
  const fr = lang === 'fr', g = doc?.game, node = g?.nodes[g.cursor], size = g?.info.size ?? 0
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
  const visibility = hidden ? fr ? 'Afficher les repères' : 'Show markup' : fr ? 'Masquer les repères' : 'Hide markup'
  const title = fr ? 'Repères' : 'Markup', done = fr ? 'Terminer' : 'Done'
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
    ? anchor ? (fr ? `Depuis ${gtp(anchor, size)}, choisis l’arrivée.` : `From ${gtp(anchor, size)}, pick the end.`)
      : fr ? 'Choisis le départ, puis l’arrivée.' : 'Pick the start, then the end.'
    : tool === 'erase' ? (fr ? 'Efface les repères qui touchent ce point.' : 'Remove marks and lines that touch this point.')
    : tool === 'LB' ? (invalid ? (fr ? 'Utilise une à trois lettres ou chiffres.' : 'Use one to three letters or digits.')
      : fr ? 'Automatique ou au choix, trois caractères maximum.' : 'Auto or custom, up to three characters.')
    : fr ? 'Clique une seconde fois pour retirer le symbole.' : 'Click again to remove the symbol.'
  const heading = <div className="study-heading">
    <h2>{g.onMain ? fr ? 'Ligne principale' : 'Main line' : 'Variation'}</h2>
    <div className="markup-actions">
      {!drawing && count > 0 && <button type="button" className="markup-visibility" onClick={() => hide(!hidden)}
        aria-label={visibility} title={visibility}><Icon name={hidden ? 'eye-off' : 'eye'} /></button>}
      <button type="button" aria-expanded={drawing} className="markup-toggle" onClick={() => choose(drawing ? null : 'TR')}
        title={drawing ? (fr ? 'Reprendre la pose de pierres · Échap' : 'Return to playing stones · Esc') : (fr ? 'Annoter le goban' : 'Mark the board')}>
        {drawing ? glyph(tool) : !count && glyph('TR')}{drawing ? done : title}{!drawing && count > 0 && <span>{count}</span>}
      </button>
    </div>
  </div>
  const panel = <>{heading}
    {tool ? <div className="markup-tools">
      <div className="markup-options" role="group" aria-label={title}>
        {tools.map(id => <button type="button" key={id} title={markName(id, fr)} aria-label={markName(id, fr)}
          aria-pressed={id === tool} onClick={() => choose(id)}>{glyph(id)}</button>)}
      </div>
      <div className="markup-help">
        {tool === 'LB' && <input type="text" value={custom} placeholder={label} maxLength={6} autoComplete="off" spellCheck={false}
          aria-label={markName('LB', fr)} aria-invalid={invalid} onChange={e => setCustom(e.target.value)}
          onKeyDown={e => { if (!e.nativeEvent.isComposing && (e.key === 'Enter' || e.key === 'Escape')) e.currentTarget.blur() }} />}
        <p className="quiet" role="status"><b>{markName(tool, fr)}</b> · {step}</p>
      </div>
    </div> : chain?.panel ?? <p className="quiet">{fr
      ? g.ended ? 'Sélectionne une pierre pour voir ses libertés.' : 'Essaie une suite ou sélectionne une pierre pour suivre ses libertés.'
      : g.ended ? 'Select a stone to see its liberties.' : 'Try a line or select a stone to follow its liberties.'}</p>}
  </>
  return {
    panel, drawing: tool ?? undefined, apply, inspect: chain?.inspect,
    escape: tool ? () => anchor ? start(undefined) : choose(null) : chain?.release,
    ink: chain?.group || !hidden && (count || anchor)
      ? { ...(hidden ? { points: [], links: [] } : marks), anchor, group: chain?.group } : undefined,
    onLast: !hidden && markedAt(marks, last),
  }
}
