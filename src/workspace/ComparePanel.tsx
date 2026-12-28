import { ui } from '../i18n/ui'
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

function cautionText(proof: Comparison) {
  const why = proof.caution
  if (why === 'deep' || why === 'probe') {
    const target = VISITS[why], [a, b] = proof[why].map(r => r.visits)
    const phase = why === 'deep' ? ui('approfondie', 'Deep', 'profundo', 'profunda', '深算') : ui('rapide', 'Quick', 'rápido', 'rápida', '速算')
    return ui(`Lecture ${phase} incomplète. A et B ont reçu ${a} et ${b} visites sur les ${target} visées par coup.`,
      `${phase} read incomplete. A received ${a} visits and B received ${b}. Each needs at least ${target}.`,
      `Análisis ${phase} incompleto. A recibió ${a} visitas y B recibió ${b}. Cada jugada necesita al menos ${target}.`,
      `Leitura ${phase} incompleta. A recebeu ${a} visitas e B recebeu ${b}. Cada jogada precisa de pelo menos ${target}.`,
      `${phase}计算未完成。A 与 B 分别访问了 ${a} 与 ${b} 次，每手至少需要 ${target} 次。`)
  }
  if (why === 'close') return ui('Moins d’un point d’écart après analyse. Les deux coups sont trop proches pour conclure.',
    'The deep estimates differ by less than a point. Too close to call.',
    'La diferencia es menor a un punto en el análisis profundo. Las jugadas están muy parejas.',
    'A diferença na análise profunda é de menos de um ponto. As jogadas estão muito próximas.',
    '深算差距不足 1 目，两手棋过于接近，难以断定优劣。')
  if (why === 'unstable') return ui('L’écart varie trop entre les deux lectures pour recommander un coup.',
    'The gap changes too much between the two reads to recommend a move.',
    'La diferencia varía demasiado entre los dos análisis para recomendar una jugada.',
    'A diferença varia demais entre as duas leituras para recomendar uma jogada.',
    '两次计算的差距波动过大，无法给出推荐着法。')
  return ui('Données insuffisantes pour départager les coups.',
    'Not enough data to compare these moves.',
    'Faltan datos para comparar estas jugadas.',
    'Não há dados suficientes para comparar essas jogadas.',
    '数据不足，无法比较这两手棋。')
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
  const move = (v: Vertex | null | undefined) => v === undefined ? '—' : v ? gtp(v, game.info.size) : t.pass
  const change = (i: Index) => (ui('Changer ', 'Change ', 'Cambio ', 'Mudança ', '更换 ')) + label(i)
  const next = moves[0] ? 'B' : 'A'
  const favoured = proof?.stable ? (proof.delta > 0 ? 1 : 0) : null
  const delta = proof && num(Math.abs(proof.delta)).replace('+', '')
  const reason = game.info.size > 19
    ? ui('La comparaison accepte les gobans jusqu’à 19 × 19. Cette partie reste accessible dans Étudier.',
      'Comparison supports boards up to 19 × 19. Open Study to explore this game.',
      'Puedes comparar en tableros de hasta 19 × 19. Abre Estudio para explorar esta partida.',
      'Compare em tabuleiros de até 19 × 19. Abra Estudo para explorar esta partida.', '对比功能支持最大 19 × 19 棋盘。此棋谱仍可在“研究”中打开。')
    : game.ended ? ui('Reviens avant les deux passes pour proposer un coup.',
      'Return to a position before both passes.',
      'Vuelve a una posición anterior a los dos pases.',
      'Volte a uma posição anterior aos dois passes.', '请回到双方停一手之前的局面。') : null

  const previews = !busy && <div className="compare-previews">
    {!isMobile && <span>{ui('Aperçu', 'Preview', 'Vista previa', 'Prévia', '预览')}</span>}
    <button aria-pressed={!preview} onClick={() => show(null)}>{ui('Position initiale', 'Initial position', 'Posición inicial', 'Posição inicial', '初始局面')}</button>
    {indices.map(i => <button key={i} aria-pressed={preview?.index === i} onClick={() => show(i)}
      aria-label={ui(`Voir la suite ${label(i)}`, `Preview line ${label(i)}`, `Ver línea ${label(i)}`, `Ver linha ${label(i)}`, `预览变化 ${label(i)}`)}>{label(i)}</button>)}
  </div>

  return <>
    <h2>{suggested
      ? ui(`Avant le coup ${game.moveNumber() + 1}`,
        `Before move ${game.moveNumber() + 1}`,
        `Antes de la jugada ${game.moveNumber() + 1}`,
        `Antes da jogada ${game.moveNumber() + 1}`, `第 ${game.moveNumber() + 1} 手前`)
      : ui('Comparer deux coups', 'Compare two moves', 'Comparar dos jugadas', 'Comparar duas jogadas', '对比两手棋')}</h2>
    {reason ? <p>{reason}</p> : <>
      {suggested ? <button className="review-pair" onClick={() => choose(suggested)}>
        <span>{ui('Comparer les coups du bilan', 'Compare moves from the report', 'Comparar jugadas del informe', 'Comparar jogadas do relatório', '对比复盘报告中的着法')}</span>
        <span>A · {ui('Partie', 'Played', 'Jugada', 'Jogada', '实战')} <b>{move(suggested[0])}</b></span>
        <span>B · {ui('Suggestion', 'Suggested', 'Sugerida', 'Sugerida', '推荐')} <b>{move(suggested[1])}</b></span>
      </button> : <div className="candidate-pair">
        {indices.map(i => {
          const v = moves[i]
          return <div key={i} className="candidate" data-ready={!!v || undefined} data-next={!v && label(i) === next || undefined}>
            <b>{label(i)}</b>
            <span>{v ? move(v) : '—'}</span>
            {v && !busy && <button className="link" title={change(i)} aria-label={change(i)} onClick={() => chooseAgain(i)}>{ui('Changer', 'Change', 'Cambiar', 'Mudar', '更换')}</button>}
          </div>
        })}
      </div>}
      {!candidates ? <p role="status">{suggested
          ? ui('Ou choisis A puis B sur le goban.',
            'Or choose A, then B on the board.',
            'O elige A y luego B en el tablero.',
            'Ou escolha A e depois B no tabuleiro.', '或在棋盘上依次选择 A 和 B。')
          : isMobile ? ui(`Touche deux fois une intersection pour choisir ${next}.`,
            `Tap an intersection twice to choose ${next}.`,
            `Toca dos veces un cruce para elegir ${next}.`,
            `Toque duas vezes em um cruzamento para escolher ${next}.`,
            `轻点同一交叉点两次以选择 ${next}。`)
          : ui(`Choisis ${next} sur le goban.${!moves[0] && !moves[1] ? ' Les deux coups partent de cette position.' : ''}`,
            `Choose ${next} on the board.${!moves[0] && !moves[1] ? ' Both moves start from this position.' : ''}`,
            `Elige ${next} en el tablero.${!moves[0] && !moves[1] ? ' Ambas jugadas parten de esta posición.' : ''}`,
            `Escolha ${next} no tabuleiro.${!moves[0] && !moves[1] ? ' As duas jogadas partem desta posição.' : ''}`, `在棋盘上选择 ${next}。${!moves[0] && !moves[1] ? '两手棋均从此局面出发。' : ''}`)}</p> : <>
        {isMobile && previews}
        {isMobile && network && !busy && !proof && !failed && <button className="ink-action" onClick={() => run(candidates)}>
          {ui('Comparer avec KataGo', 'Compare with KataGo', 'Comparar con KataGo', 'Comparar com o KataGo', '用 KataGo 对比')}
        </button>}
        {busy && <p role="status">{ui('KataGo compare les deux suites…',
          'KataGo is reading both lines…',
          'KataGo está leyendo ambas líneas…',
          'O KataGo está lendo as duas linhas…', 'KataGo 正在计算两条变化…')}</p>}
        {failed && <div className="read-error">
          <p role="alert">{failed}</p>
          <button className="link" onClick={() => run(candidates)}>{t.retry}</button>
        </div>}
        {proof && <p role="status" className="verdict">{favoured !== null
          ? ui(`KataGo préfère ${label(favoured)} d’environ ${delta} ${Math.abs(proof.delta) < 2 ? 'point' : 'points'}.`,
            `KataGo favours ${label(favoured)} by about ${delta} ${Math.abs(proof.delta) === 1 ? 'point' : 'points'}.`,
            `KataGo prefiere ${label(favoured)} por unos ${delta} ${Math.abs(proof.delta) === 1 ? 'punto' : 'puntos'}.`,
            `O KataGo prefere ${label(favoured)} por cerca de ${delta} ponto${Math.abs(proof.delta) === 1 ? '' : 's'}.`, `KataGo 更看好 ${label(favoured)}，约领先 ${delta} 目。`)
          : cautionText(proof)}</p>}
        <table className="compare-values">
          <thead><tr><th scope="col">{ui('Après le coup', 'After the move', 'Después de la jugada', 'Depois da jogada', '落子后')}</th>
            {indices.map(i => <th scope="col" key={i}>{label(i)} · {move(moves[i])}</th>)}</tr></thead>
          <tbody>
            <tr><th scope="row">{ui('Prises', 'Captured', 'Capturas', 'Capturas', '提子')}</th>{candidates.lines.map((r, i) => <td key={i}>{r.captures}</td>)}</tr>
            <tr><th scope="row">{ui('Libertés du groupe', 'Group liberties', 'Libertades del grupo', 'Liberdades do grupo', '棋块气数')}</th>{candidates.lines.map((r, i) => <td key={i}>{r.liberties}</td>)}</tr>
            {proof && <tr><th scope="row">{ui('Réponse possible', 'Possible reply', 'Posible respuesta', 'Possível resposta', '可能应手')}</th>{proof.deep.map((r, i) => <td key={i}>{move(r.reply)}</td>)}</tr>}
          </tbody>
        </table>
        {!isMobile && <>
          {previews}
          <button ref={opener} className="ink-action compare-together" onClick={() => pair(candidates)}>{ui('Voir côte à côte', 'View side by side', 'Ver en paralelo', 'Ver lado a lado', '并排查看')}</button>
          {together === candidates && <CompareBoards candidates={candidates} surface={surface} proof={proof} close={leavePair} />}
          <div className="folio-row explore-actions">
            {indices.map(i => <button key={i} onClick={() => { if (moves[i]) explore(moves[i]) }}>{ui('Explorer', 'Explore', 'Explorar', 'Explorar', '探索')} {label(i)}</button>)}
          </div>
        </>}
        {proof && <details>
          <summary>{ui('Vérifier la lecture', 'Inspect evidence', 'Ver detalles', 'Ver detalhes', '查看计算详情')}</summary>
          <p className="quiet">{network} · {analysisRulesLabel(game.info.rules, t)} · {game.info.komi.toLocaleString(lang)}</p>
          <table className="compare-values">
            <thead><tr><th scope="col">{ui('Avance estimée', 'Estimated lead', 'Ventaja estimada', 'Vantagem estimada', '预计领先')}</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
            <tbody>{[proof.probe, proof.deep].map((pair, j) => <tr key={j}>
              <th scope="row">{j ? ui('Approfondie', 'Deep', 'Profunda', 'Profunda', '深算') : ui('Rapide', 'Quick', 'Rápida', 'Rápida', '速算')}</th>
              {pair.map((r, i) => <td key={i}>{num(r.lead, 2)}<small>({r.visits})</small></td>)}</tr>)}</tbody>
            <tfoot><tr><th scope="row">{ui('Écart B − A', 'Gap B − A', 'Diferencia B − A', 'Diferença B − A', '差值 B − A')}</th><td colSpan={2}>{num(proof.delta, 2)}</td></tr></tfoot>
          </table>
          <p className="quiet">{ui(`Avance en points pour ${t.color(game.toPlay)}. Écart calculé avant arrondi sur la lecture approfondie. Visites entre parenthèses, objectifs de ${VISITS.probe} puis ${VISITS.deep}. La réponse est une hypothèse.`,
            `Lead in points for ${t.color(game.toPlay)}. The gap uses the unrounded deep estimates. Visits in parentheses, targets ${VISITS.probe} then ${VISITS.deep}. The reply is a hypothesis.`,
            `Ventaja en puntos para ${t.color(game.toPlay)}. Diferencia calculada con estimaciones profundas sin redondear. Visitas entre paréntesis, con objetivos de ${VISITS.probe} y ${VISITS.deep}. La respuesta es una hipótesis.`,
            `Vantagem em pontos para ${t.color(game.toPlay)}. A diferença usa estimativas profundas sem arredondar. Visitas entre parénteses, metas de ${VISITS.probe} e ${VISITS.deep}. A resposta é uma hipótese.`,
            `按 ${t.color(game.toPlay)} 视角的预计领先目数。差值基于未四舍五入的深算结果。括号内为访问次数，目标分别为 ${VISITS.probe} 与 ${VISITS.deep}。参考应手仅为假设。`)}</p>
        </details>}
      </>}
      {!network && <div className="local-comparison">
        <p className="quiet">{ui('Les prises et les libertés sont calculées sur le goban. Pour une estimation du score et une réponse possible, ajoute un réseau KataGo.',
          'Captures and liberties come from the board. Add a KataGo model for a score estimate and a possible reply.',
          'El tablero muestra las capturas y libertades. Instala un modelo de KataGo para estimar el resultado y ver una posible respuesta.',
          'O tabuleiro mostra as capturas e liberdades. Instale um modelo do KataGo para estimar o placar e ver uma possível resposta.', '提子和气数由棋盘直接计算。如需目数估计和可能应手，请添加 KataGo 模型。')}</p>
        <button className="link" onClick={openNetworks}>{ui('Choisir un réseau', 'Choose a network', 'Elegir una red', 'Escolher uma rede', '选择网络')}</button>
      </div>}
      {moves.some(Boolean) && <button className="link cancel-compare" onClick={cancel}>{busy ? t.cancel : ui('Autres coups', 'Other moves', 'Otras jugadas', 'Outras jogadas', '其他着法')}</button>}
    </>}
  </>
}
