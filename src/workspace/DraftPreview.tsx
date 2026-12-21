import { ui } from '../i18n/ui'
import type { Game } from '../game'
import { t } from '../i18n'
import { PositionDiagram } from './PositionDiagram'
import './draft.css'

/** The large goban is the new position, the small one belongs to the previous draft. */
export default function DraftPreview({ game }: { game: Game }) {
  const n = game.info.size, move = t.move(game.moveNumber())
  const note = game.nodes[game.cursor].data.C?.[0]?.trim()
  const name = game.nodes[0].data.GN?.[0]?.trim() || game.nodes[0].data.EV?.[0]?.trim()
    || [game.info.playerBlack, game.info.playerWhite].filter(Boolean).join(' · ')
  return <div className="saved-study">
    <h2>{ui('Brouillon en cours', 'Study in progress', 'Estudio en curso', 'Estudo em andamento', '进行中的研究')}</h2>
    <div className="draft-position">
      <PositionDiagram game={game} cursor={game.cursor} move={game.lastMove} label={move} />
      <div>
        <strong>{n}×{n} · {move}</strong>
        {name && <p dir="auto">{name}</p>}
        {note && <p className="quiet" dir="auto">{note}</p>}
      </div>
    </div>
  </div>
}
