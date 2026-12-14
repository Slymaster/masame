import { useRef, useState } from 'react'
import { CompareBoards, type Surface } from './CompareBoards'
import { lang, t } from '../i18n'
import { isMobile } from '../platform'
import type { Game, Vertex } from '../game'
import { gtp } from '../katago'
import { analysisRulesLabel } from '../rules'
import { VISITS, type Candidates, type Comparison, type Pair } from './comparison'

const indices = [0, 1] as const
type Index = typeof indices[number]
export type Choices = Pair<Vertex | null>
export type Preview = { game: Game; index: Index }
const label = (i: Index) => i === 0 ? 'A' : 'B'
const num = (n: number, digits = 1) => Number.isFinite(n)
  ? n.toLocaleString(lang, { maximumFractionDigits: digits, minimumFractionDigits: digits, signDisplay: 'exceptZero' }) : '—'

function cautionText(fr: boolean, proof: Comparison) {
  const why = proof.caution
  if (why === 'deep' || why === 'probe') {
    const target = VISITS[why], [a, b] = proof[why].map(r => r.visits)
    const phase = why === 'deep' ? fr ? 'approfondie' : 'Deep' : fr ? 'rapide' : 'Quick'
    return fr ? `Lecture ${phase} incomplète. A et B ont reçu ${a} et ${b} visites sur les ${target} visées par coup.`
      : `${phase} read incomplete. A received ${a} visits and B received ${b}. Each needs at least ${target}.`
  }
  if (why === 'close') return fr ? 'Moins d’un point d’écart après analyse. Les deux coups sont trop proches pour conclure.'
    : 'The deep estimates differ by less than a point. Too close to call.'
  if (why === 'unstable') return fr ? 'L’écart varie trop entre les deux lectures pour recommander un coup.'
    : 'The gap changes too much between the two reads to recommend a move.'
  return fr ? 'Données insuffisantes pour départager les coups.' : 'Not enough data to compare these moves.'
}

/** A and B keep their identity when replacing one choice. Only compare two forced moves at the same turn. */
export function ComparePanel({ game, surface, network, openNetworks, moves, suggested, choose, chooseAgain, busy, failed, run, cancel, candidates, proof, preview, show, explore }: {
  game: Game; surface: Surface; network: string | null; openNetworks: () => void
  suggested: Pair<Vertex> | null; choose: (moves: Choices) => void
  moves: Choices; chooseAgain: (i: Index) => void; busy: boolean; failed: string
  run: (pair: Candidates) => void; cancel: () => void; candidates: Candidates | null; proof: Comparison | null
  preview: Preview | null; show: (i: Index | null) => void; explore: (v: Vertex) => void
}) {
  const [together, pair] = useState<Candidates | null>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const leavePair = () => { pair(null); requestAnimationFrame(() => opener.current?.focus({ preventScroll: true })) }
  const fr = lang === 'fr'
  const move = (v: Vertex | null | undefined) => v === undefined ? '—' : v ? gtp(v, game.info.size) : t.pass
  const change = (i: Index) => (fr ? 'Changer ' : 'Change ') + label(i)
  const next = moves[0] ? 'B' : 'A'
  const favoured = proof?.stable ? (proof.delta > 0 ? 1 : 0) : null
  const delta = proof && num(Math.abs(proof.delta)).replace('+', '')
  const reason = game.info.size > 19
    ? fr ? 'La comparaison accepte les gobans jusqu’à 19 × 19. Cette partie reste accessible dans Étudier.' : 'Comparison supports boards up to 19 × 19. Open Study to explore this game.'
    : game.ended ? fr ? 'Reviens avant les deux passes pour proposer un coup.' : 'Return to a position before both passes.' : null

  const previews = !busy && <div className="compare-previews">
    {!isMobile && <span>{fr ? 'Aperçu' : 'Preview'}</span>}
    <button aria-pressed={!preview} onClick={() => show(null)}>{fr ? 'Position initiale' : 'Initial position'}</button>
    {indices.map(i => <button key={i} aria-pressed={preview?.index === i} onClick={() => show(i)}
      aria-label={fr ? `Voir la suite ${label(i)}` : `Preview line ${label(i)}`}>{label(i)}</button>)}
  </div>

  return <>
    <h2>{suggested
      ? fr ? `Avant le coup ${game.moveNumber() + 1}` : `Before move ${game.moveNumber() + 1}`
      : fr ? 'Comparer deux coups' : 'Compare two moves'}</h2>
    {reason ? <p>{reason}</p> : <>
      {suggested ? <button className="review-pair" onClick={() => choose(suggested)}>
        <span>{fr ? 'Comparer les coups du bilan' : 'Compare moves from the report'}</span>
        <span>A · {fr ? 'Partie' : 'Played'} <b>{move(suggested[0])}</b></span>
        <span>B · {fr ? 'Suggestion' : 'Suggested'} <b>{move(suggested[1])}</b></span>
      </button> : <div className="candidate-pair">
        {indices.map(i => {
          const v = moves[i]
          return <div key={i} className="candidate" data-ready={!!v || undefined} data-next={!v && label(i) === next || undefined}>
            <b>{label(i)}</b>
            <span>{v ? move(v) : '—'}</span>
            {v && !busy && <button className="link" title={change(i)} aria-label={change(i)} onClick={() => chooseAgain(i)}>{fr ? 'Changer' : 'Change'}</button>}
          </div>
        })}
      </div>}
      {!candidates ? <p role="status">{suggested
          ? fr ? 'Ou choisis A puis B sur le goban.' : 'Or choose A, then B on the board.'
          : isMobile ? fr ? `Touche deux fois une intersection pour choisir ${next}.` : `Tap an intersection twice to choose ${next}.`
          : fr ? `Choisis ${next} sur le goban.${!moves[0] && !moves[1] ? ' Les deux coups partent de cette position.' : ''}`
        : `Choose ${next} on the board.${!moves[0] && !moves[1] ? ' Both moves start from this position.' : ''}`}</p> : <>
        {isMobile && previews}
        {isMobile && network && !busy && !proof && !failed && <button className="ink-action" onClick={() => run(candidates)}>
          {fr ? 'Comparer avec KataGo' : 'Compare with KataGo'}
        </button>}
        {busy && <p role="status">{fr ? 'KataGo compare les deux suites…' : 'KataGo is reading both lines…'}</p>}
        {failed && <div className="read-error">
          <p role="alert">{failed}</p>
          <button className="link" onClick={() => run(candidates)}>{t.retry}</button>
        </div>}
        {proof && <p role="status" className="verdict">{favoured !== null
          ? fr ? `KataGo préfère ${label(favoured)} d’environ ${delta} ${Math.abs(proof.delta) < 2 ? 'point' : 'points'}.`
            : `KataGo favours ${label(favoured)} by about ${delta} ${Math.abs(proof.delta) === 1 ? 'point' : 'points'}.`
          : cautionText(fr, proof)}</p>}
        <table className="compare-values">
          <thead><tr><th scope="col">{fr ? 'Après le coup' : 'After the move'}</th>
            {indices.map(i => <th scope="col" key={i}>{label(i)} · {move(moves[i])}</th>)}</tr></thead>
          <tbody>
            <tr><th scope="row">{fr ? 'Prises' : 'Captured'}</th>{candidates.lines.map((r, i) => <td key={i}>{r.captures}</td>)}</tr>
            <tr><th scope="row">{fr ? 'Libertés du groupe' : 'Group liberties'}</th>{candidates.lines.map((r, i) => <td key={i}>{r.liberties}</td>)}</tr>
            {proof && <tr><th scope="row">{fr ? 'Réponse possible' : 'Possible reply'}</th>{proof.deep.map((r, i) => <td key={i}>{move(r.reply)}</td>)}</tr>}
          </tbody>
        </table>
        {!isMobile && <>
          {previews}
          <button ref={opener} className="ink-action compare-together" onClick={() => pair(candidates)}>{fr ? 'Voir côte à côte' : 'View side by side'}</button>
          {together === candidates && <CompareBoards candidates={candidates} surface={surface} proof={proof} close={leavePair} />}
          <div className="folio-row explore-actions">
            {indices.map(i => <button key={i} onClick={() => { if (moves[i]) explore(moves[i]) }}>{fr ? 'Explorer' : 'Explore'} {label(i)}</button>)}
          </div>
        </>}
        {proof && <details>
          <summary>{fr ? 'Vérifier la lecture' : 'Inspect evidence'}</summary>
          <p className="quiet">{network} · {analysisRulesLabel(game.info.rules, t)} · {game.info.komi.toLocaleString(lang)}</p>
          <table className="compare-values">
            <thead><tr><th scope="col">{fr ? 'Avance estimée' : 'Estimated lead'}</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
            <tbody>{[proof.probe, proof.deep].map((pair, j) => <tr key={j}>
              <th scope="row">{j ? fr ? 'Approfondie' : 'Deep' : fr ? 'Rapide' : 'Quick'}</th>
              {pair.map((r, i) => <td key={i}>{num(r.lead, 2)}<small>({r.visits})</small></td>)}</tr>)}</tbody>
            <tfoot><tr><th scope="row">{fr ? 'Écart B − A' : 'Gap B − A'}</th><td colSpan={2}>{num(proof.delta, 2)}</td></tr></tfoot>
          </table>
          <p className="quiet">{fr ? `Avance en points pour ${t.color(game.toPlay)}. Écart calculé avant arrondi sur la lecture approfondie. Visites entre parenthèses, objectifs de ${VISITS.probe} puis ${VISITS.deep}. La réponse est une hypothèse.`
            : `Lead in points for ${t.color(game.toPlay)}. The gap uses the unrounded deep estimates. Visits in parentheses, targets ${VISITS.probe} then ${VISITS.deep}. The reply is a hypothesis.`}</p>
        </details>}
      </>}
      {!network && <div className="local-comparison">
        <p className="quiet">{fr ? 'Les prises et les libertés sont calculées sur le goban. Pour une estimation du score et une réponse possible, ajoute un réseau KataGo.' :
          'Captures and liberties come from the board. Add a KataGo model for a score estimate and a possible reply.'}</p>
        <button className="link" onClick={openNetworks}>{fr ? 'Choisir un réseau' : 'Choose a network'}</button>
      </div>}
      {moves.some(Boolean) && <button className="link cancel-compare" onClick={cancel}>{busy ? t.cancel : fr ? 'Autres coups' : 'Other moves'}</button>}
    </>}
  </>
}
