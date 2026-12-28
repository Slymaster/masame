import { useMemo, useState } from 'react'
import { ui } from '../i18n/ui'
import { gtp } from '../katago'
import { type Game } from '../game'
import { type Deck } from '../exercises/deck'
import { due, loadCoach, modes, saveCoach, suggestion, type Mode, type Progress, type Puzzle } from './progress'
import { defenses, highlight, threats } from './tactics'
import { ArchiveCards } from './ArchiveCards'
import './coach.css'

export const initiation = () => ui('Initiation', 'Starter', 'Iniciación', 'Iniciação')
export const guided = () => ui('Partie guidée 9×9', 'Guided 9×9 game', 'Partida guiada 9×9', 'Partida guiada 9×9')
export const report = () => ui('Bilan interactif', 'Interactive recap', 'Resumen interactivo', 'Resumo interativo')
const labels = () => ({
  beginner: ui('Débutant · avant le coup', 'Beginner · before playing', 'Principiante · antes de jugar', 'Iniciante · antes da jogada'),
  intermediate: ui('Intermédiaire · après l’essai', 'Intermediate · after trying', 'Intermedio · tras el intento', 'Intermediário · depois de tentar'),
  advanced: ui('Avancé · au bilan', 'Advanced · at the end', 'Avanzado · al final', 'Avançado · no final'),
  off: ui('Désactivé', 'Off', 'Desactivado', 'Desativado'),
})
export function CoachOptions({ data, update }: { data: Progress; update: (p: Progress) => void }) {
  const offer = suggestion(data)
  const set = (mode: Mode) => update({ ...data, mode, quiet: 5 })
  return <div className="coach-options">
    <label>Coach<select value={data.mode} onChange={e => set(e.target.value as Mode)}>
      {modes.map(mode => <option key={mode} value={mode}>{labels()[mode]}</option>)}
    </select></label>
    {offer && <div className="coach-offer">
      {ui('Essayer ce niveau d’aide ?', 'Try this level of help?', '¿Probar este nivel de ayuda?', 'Experimentar este nível de ajuda?')}
      <button className="link" onClick={() => set(offer)}>{labels()[offer]}</button>
      <button className="link" onClick={() => set(data.mode)}>{ui('Garder mon choix', 'Keep my choice', 'Mantener mi elección', 'Manter minha escolha')}</button>
    </div>}
  </div>
}

export function OfflineRoutes({ data, update, deck, blocked, learn, start, train }: {
  data: Progress; update: (p: Progress) => void; deck: Deck; blocked: boolean
  learn?: () => void; start: () => void; train?: (p: Puzzle[]) => void
}) {
  const ready = useMemo(() => train && !blocked ? due(data, deck, Date.now()) : [], [data, deck, blocked, !!train])
  return <section className="offline-routes">
    <div className="lab"><span>{ui('Jouer sans modèle', 'Play without a model', 'Jugar sin modelo', 'Jogar sem modelo')}</span><span>9×9</span></div>
    <div className="offline-actions">
      {learn && <button className="btn guided-open" onClick={learn} disabled={blocked}>{guided()}</button>}
      <button className="btn initiation-start" onClick={start} disabled={blocked}>
        {ui('Jeu libre · Initiation', 'Free play · Starter', 'Partida libre · Iniciación', 'Jogo livre · Iniciação')}
      </button>
    </div>
    {!blocked && <CoachOptions data={data} update={update} />}
    {train && ready.length > 0 && <button className="link coach-train" onClick={() => train(ready)}>
      {ready[0].source ? ui('Revoir une de mes positions', 'Practise one of my positions', 'Repasar una de mis posiciones', 'Rever uma das minhas posições')
        : ui('Exercice · Sauver un groupe', 'Exercise · Save a group', 'Ejercicio · Salvar un grupo', 'Exercício · Salvar um grupo')}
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
    `Seu grupo em ${name} tem uma liberdade. Como protegê-lo?`)
    : stop ? ui(`Le groupe en ${name} peut être capturé au prochain coup.`, `The group at ${name} can be captured next move.`,
      `El grupo en ${name} se puede capturar en la próxima jugada.`, `O grupo em ${name} pode ser capturado na próxima jogada.`) : null
  return { data, update, warning, group, stop, keep: () => ignore(current) }
}
