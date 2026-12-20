import { ui } from '../i18n/ui'
import { useRef, useState } from 'react'
import { CompareBoards, type Surface } from './CompareBoards'
import { lang, t } from '../i18n'
import type { Game, Vertex } from '../game'
import { gtp } from '../katago'
import { analysisRulesLabel } from '../rules'
import type { Candidates, Comparison, Pair } from './comparison'

const indices = [0, 1] as const
type Index = typeof indices[number]
export type Choices = Pair<Vertex | null>
export type Preview = { game: Game; index: Index }
const label = (i: Index) => i === 0 ? 'A' : 'B'
const num = (n: number, digits = 1) => Number.isFinite(n)
  ? n.toLocaleString(lang, { maximumFractionDigits: digits, minimumFractionDigits: digits, signDisplay: 'exceptZero' }) : '—'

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
  const move = (v: Vertex | null | undefined) => v === undefined ? '—' : v ? gtp(v, game.info.size) : t.pass
  const change = (i: Index) => (ui('Changer ', 'Change ', 'Cambio ', 'Mudança ')) + label(i)
  const next = moves[0] ? 'B' : 'A'
  const favoured = proof?.stable ? (proof.delta > 0 ? 1 : 0) : null
  const delta = proof && num(Math.abs(proof.delta)).replace('+', '')
  const reason = game.info.size > 19
    ? ui('La comparaison accepte les gobans jusqu’à 19 × 19. Cette partie reste accessible dans Étudier.',
      'Comparison supports boards up to 19 × 19. Open Study to explore this game.',
      'Puedes comparar en tableros de hasta 19 × 19. Abre Estudio para explorar esta partida.',
      'Compare em tabuleiros de até 19 × 19. Abra Estudo para explorar esta partida.')
    : game.ended ? ui('Reviens avant les deux passes pour proposer un coup.',
      'Return to a position before both passes.',
      'Vuelve a una posición anterior a los dos pases.',
      'Volte a uma posição anterior aos dois passes.') : null

  return <>
    <h2>{suggested
      ? ui(`Avant le coup ${game.moveNumber() + 1}`,
        `Before move ${game.moveNumber() + 1}`,
        `Antes de la jugada ${game.moveNumber() + 1}`,
        `Antes da jogada ${game.moveNumber() + 1}`)
      : ui('Comparer deux coups', 'Compare two moves', 'Comparar dos jugadas', 'Comparar duas jogadas')}</h2>
    {reason ? <p>{reason}</p> : <>
      {suggested ? <button className="review-pair" onClick={() => choose(suggested)}>
        <span>{ui('Comparer les coups du bilan', 'Compare moves from the report', 'Comparar jugadas del informe', 'Comparar jogadas do relatório')}</span>
        <span>A · {ui('Partie', 'Played', 'Jugada', 'Jogada')} <b>{move(suggested[0])}</b></span>
        <span>B · {ui('Suggestion', 'Suggested', 'Sugerida', 'Sugerida')} <b>{move(suggested[1])}</b></span>
      </button> : <div className="candidate-pair">
        {indices.map(i => {
          const v = moves[i]
          return <div key={i} className="candidate" data-ready={!!v || undefined} data-next={!v && label(i) === next || undefined}>
            <b>{label(i)}</b>
            <span>{v ? move(v) : '—'}</span>
            {v && !busy && <button className="link" title={change(i)} aria-label={change(i)} onClick={() => chooseAgain(i)}>{ui('Changer', 'Change', 'Cambiar', 'Mudar')}</button>}
          </div>
        })}
      </div>}
      {!candidates ? <p role="status">{suggested
          ? ui('Ou choisis A puis B sur le goban.',
            'Or choose A, then B on the board.',
            'O elige A y luego B en el tablero.',
            'Ou escolha A e depois B no tabuleiro.')
          : ui(`Choisis ${next} sur le goban.${!moves[0] && !moves[1] ? ' Les deux coups partent de cette position.' : ''}`,
            `Choose ${next} on the board.${!moves[0] && !moves[1] ? ' Both moves start from this position.' : ''}`,
            `Elige ${next} en el tablero.${!moves[0] && !moves[1] ? ' Ambas jugadas parten de esta posición.' : ''}`,
            `Escolha ${next} no tabuleiro.${!moves[0] && !moves[1] ? ' As duas jogadas partem desta posição.' : ''}`)}</p> : <>
        {busy && <p role="status">{ui('KataGo compare les deux suites…',
          'KataGo is reading both lines…',
          'KataGo está leyendo ambas líneas…',
          'O KataGo está lendo as duas linhas…')}</p>}
        {failed && <div className="read-error">
          <p role="alert">{failed}</p>
          <button className="link" onClick={() => run(candidates)}>{t.retry}</button>
        </div>}
        {proof && <p role="status" className="verdict">{favoured !== null
          ? ui(`KataGo préfère ${label(favoured)} d’environ ${delta} ${Math.abs(proof.delta) < 2 ? 'point' : 'points'}.`,
            `KataGo favours ${label(favoured)} by about ${delta} ${Math.abs(proof.delta) === 1 ? 'point' : 'points'}.`,
            `KataGo prefiere ${label(favoured)} por unos ${delta} ${Math.abs(proof.delta) === 1 ? 'punto' : 'puntos'}.`,
            `O KataGo prefere ${label(favoured)} por cerca de ${delta} ponto${Math.abs(proof.delta) === 1 ? '' : 's'}.`)
          : ui('Résultats trop proches, instables ou incomplets pour départager les coups.',
            'Too close, unstable or incomplete to favour either move.',
            'Diferencia muy pequeña, inestable o incompleta para elegir una jugada.',
            'Diferença pequena, instável ou incompleta demais para escolher uma jogada.')}</p>}
        <table className="compare-values">
          <thead><tr><th scope="col">{ui('Après le coup', 'After the move', 'Después de la jugada', 'Depois da jogada')}</th>
            {indices.map(i => <th scope="col" key={i}>{label(i)} · {move(moves[i])}</th>)}</tr></thead>
          <tbody>
            <tr><th scope="row">{ui('Prises', 'Captured', 'Capturas', 'Capturas')}</th>{candidates.lines.map((r, i) => <td key={i}>{r.captures}</td>)}</tr>
            <tr><th scope="row">{ui('Libertés du groupe', 'Group liberties', 'Libertades del grupo', 'Liberdades do grupo')}</th>{candidates.lines.map((r, i) => <td key={i}>{r.liberties}</td>)}</tr>
            {proof && <tr><th scope="row">{ui('Réponse possible', 'Possible reply', 'Posible respuesta', 'Possível resposta')}</th>{proof.deep.map((r, i) => <td key={i}>{move(r.reply)}</td>)}</tr>}
          </tbody>
        </table>
        {!busy && <div className="compare-previews">
          <span>{ui('Aperçu', 'Preview', 'Vista previa', 'Prévia')}</span>
          <button aria-pressed={!preview} onClick={() => show(null)}>{ui('Position initiale', 'Initial position', 'Posición inicial', 'Posição inicial')}</button>
          {indices.map(i => <button key={i} aria-pressed={preview?.index === i} onClick={() => show(i)}
            aria-label={ui(`Voir la suite ${label(i)}`, `Preview line ${label(i)}`, `Ver línea ${label(i)}`, `Ver linha ${label(i)}`)}>{label(i)}</button>)}
        </div>}
        <button ref={opener} className="ink-action compare-together" onClick={() => pair(candidates)}>{ui('Voir côte à côte', 'View side by side', 'Ver en paralelo', 'Ver lado a lado')}</button>
        {together === candidates && <CompareBoards candidates={candidates} surface={surface} proof={proof} close={leavePair} />}
        <div className="folio-row explore-actions">
          {indices.map(i => <button key={i} onClick={() => { if (moves[i]) explore(moves[i]) }}>{ui('Explorer', 'Explore', 'Explorar', 'Explorar')} {label(i)}</button>)}
        </div>
        {proof && <details>
          <summary>{ui('Vérifier la lecture', 'Inspect evidence', 'Ver detalles', 'Ver detalhes')}</summary>
          <p className="quiet">{network} · {analysisRulesLabel(game.info.rules, t)} · {game.info.komi.toLocaleString(lang)}</p>
          <table className="compare-values">
            <thead><tr><th scope="col">{ui('Avance estimée', 'Estimated lead', 'Ventaja estimada', 'Vantagem estimada')}</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
            <tbody>{[proof.probe, proof.deep].map((pair, j) => <tr key={j}>
              <th scope="row">{j ? ui('Approfondie', 'Deep', 'Profunda', 'Profunda') : ui('Rapide', 'Quick', 'Rápida', 'Rápida')}</th>
              {pair.map((r, i) => <td key={i}>{num(r.lead, 2)}<small>({r.visits})</small></td>)}</tr>)}</tbody>
            <tfoot><tr><th scope="row">{ui('Écart B − A', 'Gap B − A', 'Diferencia B − A', 'Diferença B − A')}</th><td colSpan={2}>{num(proof.delta, 2)}</td></tr></tfoot>
          </table>
          <p className="quiet">{ui(`Avance en points pour ${t.color(game.toPlay)}. Écart calculé avant arrondi sur la lecture approfondie. Visites entre parenthèses, objectifs de 100 puis 400. La réponse est une hypothèse.`,
            `Lead in points for ${t.color(game.toPlay)}. The gap uses the unrounded deep estimates. Visits in parentheses, targets 100 then 400. The reply is a hypothesis.`,
            `Ventaja en puntos para ${t.color(game.toPlay)}. Diferencia calculada con estimaciones profundas sin redondear. Visitas entre paréntesis, objetivos de 100 y 400. La respuesta es una hipótesis.`,
            `Vantagem em pontos para ${t.color(game.toPlay)}. A diferença usa estimativas profundas sem arredondar. Visitas entre parênteses, metas de 100 e 400. A resposta é uma hipótese.`)}</p>
        </details>}
      </>}
      {!network && <div className="local-comparison">
        <p className="quiet">{ui('Les prises et les libertés sont calculées sur le goban. Pour une estimation du score et une réponse possible, ajoute un réseau KataGo.',
          'Captures and liberties come from the board. Add a KataGo model for a score estimate and a possible reply.',
          'El tablero muestra las capturas y libertades. Instala un modelo de KataGo para estimar el resultado y ver una posible respuesta.',
          'O tabuleiro mostra as capturas e liberdades. Instale um modelo do KataGo para estimar o placar e ver uma possível resposta.')}</p>
        <button className="link" onClick={openNetworks}>{ui('Choisir un réseau', 'Choose a network', 'Elegir una red', 'Escolher uma rede')}</button>
      </div>}
      {moves.some(Boolean) && <button className="link cancel-compare" onClick={cancel}>{busy ? t.cancel : ui('Autres coups', 'Other moves', 'Otras jugadas', 'Outras jogadas')}</button>}
    </>}
  </>
}
