import type { MouseEventHandler } from 'react'
import { lang, t } from './i18n'
import { isMobile } from './platform'
import { Icon } from './Icon'
import { Plate } from './today/Activities'
import type { NetState, Progress } from './katago'
import './playSetup.css'

interface Props {
  nets: NetState | null; progress: Record<string, Progress>; ready: boolean
  open: MouseEventHandler<HTMLButtonElement>
  first?: { phoneBytes?: number; lesson: string | null; learn: () => void; local: MouseEventHandler<HTMLButtonElement> }
}

/** The sheet and the empty board share a single entry point. Nothing starts on its own. */
export function PlaySetup({ nets, progress, ready, open, first }: Props) {
  const fr = lang === 'fr'
  const active = Object.values(progress).filter(p => p.state === 'downloading' || p.state === 'verifying')
  const total = active.reduce((n, p) => n + p.total, 0), received = active.reduce((n, p) => n + p.received, 0)
  const busy = !!active.length || !!nets?.downloading?.length
  const problem = Object.values(progress).some(p => p.state === 'error' && !nets?.installed.some(i => i.name === p.name && i.complete))
  const hint = ready ? (fr ? 'Prêt · choisir le niveau et la couleur' : 'Ready · choose level and colour')
    : active.length && active.every(p => p.state === 'verifying') ? t.verifying
    : total ? t.downloadingNow + ' ' + t.mb(received) + ' / ' + t.mb(total)
    : busy ? t.downloadingNow
    : problem ? (fr ? 'Téléchargement interrompu · réessayer' : 'Download interrupted · try again')
    : first ? (fr ? 'Préparer un adversaire hors ligne' : 'Set up an offline opponent')
    : fr ? 'Après le téléchargement, tu pourras choisir le niveau de ton adversaire et jouer hors ligne.' : 'After setup, you can choose your opponent’s level and play offline.'
  if (!first) return <div className="cta setup-next">
    <button className="btn accent" data-setup onClick={open}>{busy ? (fr ? 'Voir la progression' : 'View progress')
      : (fr ? 'Préparer l’IA' : 'Set up the AI')}</button>
    <p className="quiet">{hint}</p>
  </div>
  if (isMobile) return <div className="cta phone-start">
    <button className="first-route" onClick={first.learn}>
      <Icon name="book" /><span><b>{fr ? 'Premiers gestes' : 'First steps'}</b>
        <small>{first.lesson ? t.learnHome.resume(first.lesson) : fr ? '9 × 9 · hors ligne' : '9 × 9 · offline'}</small></span>
      <Icon name="chevron-right" />
    </button>
    <button className="first-route choose-models" data-setup onClick={open}>
      <Icon name={ready ? 'play' : 'download'} /><span><b>{fr ? 'Jouer contre l’IA' : 'Play against AI'}</b>
        <small>{ready || busy || problem ? hint : first.phoneBytes ? t.openNetworks + ' · ' + t.mb(first.phoneBytes) : t.openNetworks}</small></span>
      <Icon name="chevron-right" />
    </button>
  </div>
  return <div className="cta play-setup">
    <button className="first-route" onClick={first.learn}>
      <Plate name="guide" /><span><b>{fr ? 'Premiers gestes' : 'First steps'}</b>
        <small>{first.lesson ? t.learnHome.resume(first.lesson)
          : fr ? 'Apprendre sur un 9 × 9 hors ligne' : 'Learn offline on a 9 × 9 board'}</small></span><Icon name="chevron-right" />
    </button>
    <button onClick={first.local}>
      <Plate name="local" /><span><b>{fr ? 'Jouer à deux' : 'Play together'}</b>
        <small>{fr ? 'Sur ce goban, sans téléchargement' : 'Share this board, no download'}</small></span><Icon name="chevron-right" />
    </button>
    <button data-setup onClick={open}>
      <Plate name="opponent" /><span><b>{fr ? 'Jouer contre l’IA' : 'Play against AI'}</b>
        <small>{hint}</small></span><Icon name="chevron-right" />
    </button>
  </div>
}
