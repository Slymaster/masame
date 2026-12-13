import { useEffect, useRef, useState } from 'react'
import { saveSgfFile } from './files'
import type { Game } from './game'
import { failureText, t } from './i18n'
import { Icon } from './Icon'
import { isMac, isMobile, shortcut } from './platform'
import { sgfGameCount } from './sgf'
import { canSavePosition, positionSgf, type SharedPosition } from './sharedPosition'
import { Sheet } from './Sheet'
import { PositionDiagram, StoneDiagram } from './workspace/PositionDiagram'
import './share.css'

interface Props {
  onClose: () => void
  opener: HTMLElement | null
  onSave: () => void
  onPostcard: () => void
  onKifu: () => void
  ogsId?: number
  position: SharedPosition
  record: Game
  kind: 'file' | 'study' | 'draft' | 'background' | 'lesson'
}

function Download() {
  return <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" /></svg>
}

/** Training, previewing a line and resolving a draft can all put different
 *  stones on screen than the game that Cmd/Ctrl+S will write. */
export default function ShareSheet({ onClose, opener, onSave, onPostcard, onKifu, ogsId, position, record, kind }: Props) {
  const c = t.sharing, n = position.stones.length, { size } = record.info
  const count = sgfGameCount(record), moves = record.moveNumber(record.moves.length)
  const [said, setSaid] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const saving = useRef(false)
  const url = ogsId === undefined ? '' : `https://online-go.com/game/${ogsId}`
  // written within the click: WebKit refuses a clipboard write made later
  const copy = () => navigator.clipboard.writeText(url).then(() => setSaid(t.shareCopied(url)), () => setSaid(t.shareCopyFailed))
  const savePosition = async () => {
    if (saving.current) return
    saving.current = true
    setFeedback(null)
    try {
      const text = positionSgf(position)
      if (text && await saveSgfFile(text, `Masame-position-${n}x${n}.sgf`, 'sgf', c.setupTitle)) setFeedback(c.saved)
    } catch (e) {
      setFeedback(t.saveFailed(failureText(e)))
    } finally { saving.current = false }
  }
  const setup = canSavePosition(position)
  const saveTitle = kind === 'draft' ? c.saveDraft : t.shareSave
  const full = count > 1 ? c.collection(count) : c.contents
  useEffect(() => {
    if (isMobile) return
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || e.altKey || e.shiftKey || !(isMac ? e.metaKey : e.ctrlKey) || e.key.toLowerCase() !== 's') return
      e.preventDefault()
      if (!e.repeat && !saving.current) onSave()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onSave])
  return <Sheet title={t.share} onClose={onClose} opener={opener}>
    <section className="share-list share-board" aria-labelledby="share-board">
      <div className="share-source">
        <StoneDiagram board={position.stones} label={c.board} />
        <div>
          <h3 id="share-board">{c.board}</h3>
          <p>{n}×{n}{setup && <> · {c.turn(position.turn)}</>}</p>
        </div>
      </div>
      <button className="share-row share-photo" onClick={onPostcard} aria-label={t.sharePostcard} aria-describedby="share-photo" title={t.postcardHint}>
        <span>{t.sharePostcard}<small id="share-photo">{c.photo}</small></span>
        <Download />
      </button>
      {setup && <button className="share-row" onClick={savePosition} aria-label={c.setup} aria-describedby="share-setup">
        <span>{c.setup}<small id="share-setup">{c.plain}</small></span>
        <Download />
      </button>}
      {feedback && <p className="say" role="status">{feedback}</p>}
    </section>
    <section className="share-list share-record" aria-labelledby="share-record">
      <div className="share-source">
        {kind === 'draft' && <PositionDiagram game={record} cursor={record.cursor} move={record.lastMove} label={c.draft} />}
        <div>
          <h3 id="share-record">{c[kind]}</h3>
          <p>{size}×{size} · {c.moves(moves)}</p>
        </div>
      </div>
      <button className="share-row" onClick={onSave} aria-label={saveTitle} aria-describedby="share-sgf" aria-keyshortcuts={isMobile ? undefined : isMac ? 'Meta+S' : 'Control+S'}>
        <span>{saveTitle}<small id="share-sgf">{full}{position.blocked && <> {c.protected}</>}</small></span>
        {!isMobile && <kbd>{shortcut('S')}</kbd>}
        <Download />
      </button>
      <button className="share-row" onClick={onKifu} aria-label={isMobile ? t.kifuTitle : t.shareKifu} aria-describedby="share-kifu">
        <span>{isMobile ? t.kifuTitle : t.shareKifu}<small id="share-kifu">{c.kifu}</small></span>
        <Icon name="chevron-right" />
      </button>
      {url && <button className="share-row" onClick={copy}><span>{t.shareLink}</span><Icon name="share" /></button>}
      {said && <p className="say" role="status">{said}</p>}
    </section>
  </Sheet>
}
