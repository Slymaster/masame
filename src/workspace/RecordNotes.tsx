import { useMemo, useState } from 'react'
import type { Game } from '../game'
import { t } from '../i18n'
import { Icon } from '../Icon'
import { gameTitle } from '../library'

/** Read only the notes of the currently shown SGF line. Preserve comment-only nodes at the same move number. */
export function RecordNotes({ game, go }: { game: Game; go: (i: number) => void }) {
  const { nodes, cursor } = game, l = t.libraryPreview
  const title = useMemo(() => gameTitle(game), [game])
  const notes = useMemo(() => {
    let move = 0
    return nodes.flatMap((node, i) => {
      if (node.move && !node.move.setup) move++
      if (!node.data.C?.[0]?.trim() && !node.data.N?.[0]?.trim()) return []
      return [{ i, move }]
    })
  }, [nodes])
  if (!notes.length && !title) return null
  const { N, C } = nodes[cursor].data
  const found = notes.findIndex(n => n.i >= cursor)
  const index = notes[found]?.i === cursor ? found : -1
  const prev = notes[(found < 0 ? notes.length : found) - 1]
  const next = notes[index < 0 ? found : index + 1]
  const jump = (direction: -1 | 1) => {
    const target = direction === -1 ? prev : next
    const hint = (direction === -1 ? l.before : l.after) + (target ? ' · ' + t.move(target.move) : '')
    return <button type="button" className="chev" aria-label={hint} title={hint} aria-disabled={!target}
      onClick={() => { if (target) go(target.i) }}>
      <Icon name={direction === -1 ? 'chevron-left' : 'chevron-right'} />
    </button>
  }
  return <section className="record-notes" aria-label={l.notes}>
    <div className="record-byline">
      {title && <bdi className="lib-title" title={title}>{title}</bdi>}
      {!!notes.length && <div className="record-steps" onKeyDown={e => {
        if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
        e.stopPropagation(); e.preventDefault()
        const target = e.key === 'ArrowLeft' ? prev : next
        if (target) go(target.i)
      }}>
        {jump(-1)}
        <span aria-live="polite" aria-atomic="true">{l.at(index + 1, notes.length)}</span>
        {jump(1)}
      </div>}
    </div>
    {index >= 0 && <Reading key={cursor} name={N?.[0]?.trim()} text={C?.[0]?.trim()} />}
  </section>
}

function Reading({ name, text }: { name?: string; text?: string }) {
  const [all, setAll] = useState(false)
  const excerpt = text && Array.from(text.slice(0, 480).split('\n', 5).join('\n')).slice(0, 240).join('').trimEnd()
  const long = excerpt !== text
  return <div className="record-text">
    {name && <strong dir="auto">{name}</strong>}
    {text && <p className="cmt" dir="auto">{long && !all ? excerpt + '…' : text}</p>}
    {long && <button type="button" className="link" aria-expanded={all} onClick={() => setAll(!all)}>
      {all ? t.libraryPreview.less : t.libraryPreview.more}
    </button>}
  </div>
}
