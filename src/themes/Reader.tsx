import { useEffect, useState, type ReactNode } from 'react'
import { type Classic, loadIndex } from '../classics/classics'
import { t, lang } from '../i18n'
import { ui } from '../i18n/ui'
import { Icon } from '../Icon'
import { Seal } from '../Seal'
import { MoveTrack, type TimelineProps } from '../Timeline'
import { Readout, Bowl, themeLabel, themeName, type Theme } from './themes'
import { isMobile } from '../platform'

function useClassicsIndex() {
  const [items, setItems] = useState<Classic[]>([])
  useEffect(() => { let active = true
    loadIndex().then(rows => { if (active) setItems(rows) }, () => {})
    return () => { active = false }
  }, [])
  return items
}

export function BookPicker({ read }: { read: (c: Classic) => void }) {
  const items = useClassicsIndex()
  if (!items.length) return null
  return <label className="reader-books"><Icon name="book" />
    <select aria-label={t.classics} value="" onChange={e => {
      const chosen = items.find(it => it.id === e.target.value)
      if (chosen) read(chosen)
    }}>
      <option value="" disabled>{t.classics}</option>
      {items.map(it => <option value={it.id} key={it.id}>{it.title[lang] ?? it.title.en}</option>)}
    </select>
  </label>
}

export const readingLabel = () => ui('Lecture', 'Reader', 'Lectura', 'Leitura', '阅读')
export const fullLabel = () => ui('Vue complète', 'Full view', 'Vista completa', 'Vista completa', '完整视图')

/** Reader layout shares the live game, timeline and canvas with the main window.
 * No second SGF model, copied position or remote assets. */
export function Reader({ theme, timeline, tools, nav, expand, gallery, read, open, coords, toggle, active, browse, inert }: {
  theme: Theme; timeline: TimelineProps; tools: ReactNode; nav: ReactNode; expand: () => void
  gallery: React.MouseEventHandler<HTMLButtonElement>; read: (c: Classic) => void; open: () => void
  coords: boolean; toggle: () => void; active: boolean; browse?: (d: -1 | 1) => void; inert: boolean
}) {
  const g = timeline.g, data = g.root.data, items = useClassicsIndex()
  const date = data.DT?.[0], players = [g.info.playerBlack, g.info.playerWhite]
  const classic = items.find(c => c.date === date && c.moves === g.moves.length && c.result === g.info.result &&
    c.black === players[0] && c.white === players[1])
  const heading = classic?.title[lang] || classic?.title.en || data.GN?.[0] || data.EV?.[0] || players.filter(Boolean).join(' · ') || t.history
  const comment = g.nodes[g.cursor].data.C?.[0]
  const when = date && /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date))
    ? new Date(date).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : date
  return <>
    <header className="reader-head">
      <div className="reading-logo"><Seal />Masame</div>
      <div className="reader-links" inert={inert}>
        {!isMobile && <BookPicker read={read} />}
        <button onClick={open} aria-label={t.openTitle}><Icon name="library" />SGF</button>
        <button className="theme-open" onClick={gallery} aria-label={themeLabel()}><Icon name="view" />{themeName(theme)}</button>
        <button aria-pressed={coords} title={t.coords} aria-label={t.coords} onClick={toggle}><Icon name="recentre" /></button>
        <button onClick={expand} className="reader-full">{fullLabel()}</button>
      </div>
      {nav}
    </header>
    <div className="reader-page" inert={inert}>
      <section className="reader-intro">
        <h1>{heading}</h1>
        <p>{[when, g.info.size + ' × ' + g.info.size].filter(Boolean).join('　·　')}</p>
      </section>
      <div className="reader-players">
        {([1, -1] as const).map((sign, i) => <div className={'reader-player ' + (i ? 'white' : 'black')} key={sign}>
          {!isMobile && theme === 'laque' && <Bowl sign={sign} count={g.board.getCaptures(sign)} />}
          <i aria-label={t.color(sign)} /><strong>{players[i] || t.color(sign)}</strong>
          <small>{t.captures(g.board.getCaptures(sign))}</small>
        </div>)}
      </div>
      <div className="reader-nav">
        <Readout theme={theme} game={g} go={timeline.go} />
        <MoveTrack {...timeline} step={browse} />
        {g.fork && <button className="link" onClick={() => timeline.relocate(x => x.switchVariation(1))}>{t.variation(g.fork.k,g.fork.n)}</button>}
        {!g.onMain && <button className="link" onClick={() => timeline.relocate(x => x.mainLine())}>{t.mainLine}</button>}
      </div>
      <div className="reader-study">
        {tools}
        {comment && !active && <p className="reader-comment">{comment}</p>}
      </div>
    </div>
  </>
}
