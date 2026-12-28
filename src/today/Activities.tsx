import type { ReactNode, RefObject } from 'react'
import { t } from '../i18n'
import { Icon } from '../Icon'
import type { DeckRow } from '../LearnSheet'
import './activities.css'

// Tiny original vignettes, drawn as stones on the paper of the sheet. Each field is a crop.
const plates = {
  capture: ['.....', '.X.O.', '.OX..', '.X.O.', '.....'],
  guide: ['.....', '.....', '.XOX.', '..X..', '.....'],
  local: ['.....', '.X.O.', '.....', '.O.X.', '.....'],
  opponent: ['.....', '...X.', '..XO.', '..O..', '.....'],
  compare: ['.....', '...X.', '.XO..', '..O..', '.....'],
  count: ['.X.O.', '.X.O.', 'XX.OO', '.X.O.', '.X.O.'],
  joseki: ['.....', '.....', '...O.', '..X..', '.....'],
  fuseki: ['.....', '.O.X.', '.....', '.X...', '.....'],
  classics: ['.....', '.XO..', '.XOX.', '..O..', '.....'],
  exercises: ['.....', '..OX.', '.XXO.', '...O.', '.....'],
  tsumego: ['.....', '.XXX.', 'XOOOX', 'XO.OX', '.OOO.'],
}

export function Plate({ name }: { name: string }) {
  const rows = Object.hasOwn(plates, name) ? plates[name as keyof typeof plates] : plates.guide
  return <svg aria-hidden="true" className="exercise-print" viewBox="0 0 60 60">
    <path d="M6 6h48v48H6zM6 18h48M6 30h48M6 42h48M18 6v48M30 6v48M42 6v48" />
    {rows.map((line, y) => Array.from(line, (s, x) => s === '.' ? null :
      <circle key={x} cx={6 + x * 12} cy={6 + y * 12} r="5.75" className={s === 'X' ? 'black' : 'white'} />))}
    {name === 'compare' && <><circle className="point" cx="30" cy="18" r="3" /><circle className="point" cx="42" cy="30" r="3" /></>}
    {name === 'guide' && <circle className="point" cx="30" cy="18" r="3" />}
  </svg>
}

function availability(d: DeckRow) {
  const c = t.learnHome
  if (d.off) return d.off
  if (!d.counts) return d.phrase
  const { due, fresh } = d.counts
  if (due || fresh) return [due && c.due(due), fresh && c.fresh(fresh)].filter(Boolean).join(' · ')
  return d.hasHistory === false ? c.fromGames : c.ready
}

export function Activities({ decks, blocked, shelf, offline }: { offline?: ReactNode; decks: DeckRow[]; blocked: boolean; shelf: RefObject<HTMLElement | null> }) {
  const c = t.learnHome
  const row = (d: DeckRow) => {
    const caption = availability(d)
    return <li key={d.key}>
      <button className="deck-row" onClick={d.open} disabled={blocked || d.disabled}>
        <Plate name={d.key} />
        <span>
          <b>{d.name}</b>
          <small>{caption}</small>
        </span>
        <Icon name="chevron-right" />
      </button>
    </li>
  }
  const personal = (d: DeckRow) => d.key === 'exercises' || d.key === 'tsumego'
  const collection = decks.filter(d => !personal(d))
  return <section className="decks activity-list" ref={shelf} aria-label={c.library}>
    <div className="lab"><span>{c.library}</span></div>
    {blocked && <p className="say">{t.learnBlocked}</p>}
    <ul className="collection">{(offline ? collection.slice(0, 2) : collection).map(row)}</ul>
    {offline}
    {offline && <ul className="collection">{collection.slice(2).map(row)}</ul>}
    <div className="lab"><span>{c.personal}</span></div>
    <ul>{decks.filter(personal).map(row)}</ul>
  </section>
}
