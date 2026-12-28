import { useMemo, useState } from 'react'
import { ui } from '../i18n/ui'
import { gtp } from '../katago'
import { type Game } from '../game'
import { type Deck } from '../exercises/deck'
import { due, loadCoach, modes, saveCoach, suggestion, type Mode, type Progress, type Puzzle } from './progress'
import { defenses, highlight, threats } from './tactics'
import { ArchiveCards } from './ArchiveCards'
import './coach.css'

export const initiation = () => ui('Initiation', 'Starter', 'Iniciación', 'Iniciação', '入门对手')
export const guided = () => ui('Partie guidée 9×9', 'Guided 9×9 game', 'Partida guiada 9×9', 'Partida guiada 9×9', '9×9 引导对局')
export const report = () => ui('Bilan interactif', 'Interactive recap', 'Resumen interactivo', 'Resumo interativo', '互动复盘')
const labels = () => ({
  beginner: ui('Débutant · avant le coup', 'Beginner · before playing', 'Principiante · antes de jugar', 'Iniciante · antes da jogada',
    '初级 · 落子前提示'),
  intermediate: ui('Intermédiaire · après l’essai', 'Intermediate · after trying', 'Intermedio · tras el intento', 'Intermediário · depois de tentar',
    '中级 · 试下后提示'),
  advanced: ui('Avancé · au bilan', 'Advanced · at the end', 'Avanzado · al final', 'Avançado · no final', '高级 · 终局后复盘'),
  off: ui('Désactivé', 'Off', 'Desactivado', 'Desativado', '关闭'),
})
export function CoachOptions({ data, update }: { data: Progress; update: (p: Progress) => void }) {
  const offer = suggestion(data)
  const set = (mode: Mode) => update({ ...data, mode, quiet: 5 })
  return <div className="coach-options">
    <label>{ui('Coach', 'Coach', 'Coach', 'Coach', '教练')}<select value={data.mode} onChange={e => set(e.target.value as Mode)}>
      {modes.map(mode => <option key={mode} value={mode}>{labels()[mode]}</option>)}
    </select></label>
    {offer && <div className="coach-offer">
      {ui('Essayer ce niveau d’aide ?', 'Try this level of help?', '¿Probar este nivel de ayuda?', 'Experimentar este nível de ajuda?',
        '试试这种提示方式？')}
      <button className="link" onClick={() => set(offer)}>{labels()[offer]}</button>
      <button className="link" onClick={() => set(data.mode)}>{ui('Garder mon choix', 'Keep my choice', 'Mantener mi elección', 'Manter minha escolha',
        '保留当前设置')}</button>
    </div>}
  </div>
}

export function OfflineRoutes({ data, update, deck, blocked, learn, start, train }: {
  data: Progress; update: (p: Progress) => void; deck: Deck; blocked: boolean
  learn?: () => void; start: () => void; train?: (p: Puzzle[]) => void
}) {
  const ready = useMemo(() => train && !blocked ? due(data, deck, Date.now()) : [], [data, deck, blocked, !!train])
  return <section className="offline-routes">
    <div className="lab"><span>{ui('Jouer sans modèle', 'Play without a model', 'Jugar sin modelo', 'Jogar sem modelo', '无需下载模型')}</span><span>9×9</span></div>
    <div className="offline-actions">
      {learn && <button className="btn guided-open" onClick={learn} disabled={blocked}>{guided()}</button>}
      <button className="btn initiation-start" onClick={start} disabled={blocked}>
        {ui('Jeu libre · Initiation', 'Free play · Starter', 'Partida libre · Iniciación', 'Jogo livre · Iniciação', '自由对弈 · 入门对手')}
      </button>
    </div>
    {!blocked && <CoachOptions data={data} update={update} />}
    {train && ready.length > 0 && <button className="link coach-train" onClick={() => train(ready)}>
      {ready[0].source ? ui('Revoir une de mes positions', 'Practise one of my positions', 'Repasar una de mis posiciones', 'Rever uma das minhas posições',
        '用我的实战局面练习')
        : ui('Exercice · Sauver un groupe', 'Exercise · Save a group', 'Ejercicio · Salvar un grupo', 'Exercício · Salvar um grupo',
          '练习 · 救棋')}
      {' →'}</button>}
    {learn && !blocked && <ArchiveCards deck={deck} />}
  </section>
}

export function useCoach(game: Game, active: boolean, human: boolean) {
  const [data, setData] = useState(loadCoach)
  const update = (p: Progress) => { saveCoach(p); setData(p) }
  const [ignored, ignore] = useState<Game['leaf'] | null>(null)
  const current = game.nodes[game.cursor]
  const before = useMemo(() => {
    if (active && human && data.mode === 'beginner') return threats(game).find(g => defenses(game, g).length)
  }, [active, human, data.mode, current, game])
  const stop = useMemo(() => {
    if (!active || human || data.mode !== 'intermediate' || !game.cursor || current === ignored) return
    const at = game.cursor - 1, previous = game.branch(at)
    for (const group of threats(previous)) {
      const h = highlight(game, at, group)
      if (h?.kind === 'exposed') return h
    }
  }, [active, human, data.mode, current, ignored, game])
  const group = before ?? stop?.group
  const name = group && gtp(group.anchor, game.info.size)
  const warning = before ? ui(`En ${name}, ton groupe n’a qu’une liberté. Comment le défendre ?`,
    `Your group at ${name} has one liberty. How could you defend it?`, `Tu grupo en ${name} tiene una libertad. ¿Cómo protegerlo?`,
    `Seu grupo em ${name} tem uma liberdade. Como protegê-lo?`,
    `${name} 这块棋只剩一口气了。你打算怎么救？`)
    : stop ? ui(`Le groupe en ${name} peut être capturé au prochain coup.`, `The group at ${name} can be captured next move.`,
      `El grupo en ${name} se puede capturar en la próxima jugada.`, `O grupo em ${name} pode ser capturado na próxima jogada.`,
      `对方下一手就能提掉 ${name} 这块棋。`) : null
  return { data, update, warning, group, stop, keep: () => ignore(current) }
}
