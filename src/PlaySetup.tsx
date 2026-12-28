import { ui } from './i18n/ui'
import type { MouseEventHandler } from 'react'
import { t } from './i18n'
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
  const active = Object.values(progress).filter(p => p.state === 'downloading' || p.state === 'verifying')
  const total = active.reduce((n, p) => n + p.total, 0), received = active.reduce((n, p) => n + p.received, 0)
  const busy = !!active.length || !!nets?.downloading?.length
  const problem = Object.values(progress).some(p => p.state === 'error' && !nets?.installed.some(i => i.name === p.name && i.complete))
  const hint = ready ? (ui('Prêt · choisir le niveau et la couleur', 'Ready · choose level and colour', 'Listo · elige nivel y color', 'Pronto · escolha nível e cor', '已就绪 · 选择棋力与黑白'))
    : active.length && active.every(p => p.state === 'verifying') ? t.verifying
    : total ? t.downloadingNow + ' ' + t.mb(received) + ' / ' + t.mb(total)
    : busy ? t.downloadingNow
    : problem ? (ui('Téléchargement interrompu · réessayer',
      'Download interrupted · try again',
      'Descarga interrumpida · reintentar',
      'Download interrompido · tentar de novo', '下载已中断 · 重试'))
    : first ? (ui('Préparer un adversaire hors ligne', 'Set up an offline opponent', 'Preparar un rival sin conexión', 'Preparar um adversário offline', '准备离线对手'))
    : ui('Après le téléchargement, tu pourras choisir le niveau de ton adversaire et jouer hors ligne.',
      'After setup, you can choose your opponent’s level and play offline.',
      'Después de la instalación podrás elegir el nivel de tu rival y jugar sin conexión.',
      'Após a instalação, você poderá escolher o nível do adversário e jogar offline.', '下载完成后，即可选择对手棋力并离线对弈。')
  if (!first) return <div className="cta setup-next">
    <button className="btn accent" data-setup onClick={open}>{busy ? (ui('Voir la progression', 'View progress', 'Ver progreso', 'Ver progresso', '查看进度'))
      : (ui('Préparer l’IA', 'Set up the AI', 'Preparar la IA', 'Preparar a IA', '准备 AI'))}</button>
    <p className="quiet">{hint}</p>
  </div>
  if (isMobile) return <div className="cta phone-start">
    <button className="first-route" onClick={first.learn}>
      <Icon name="book" /><span><b>{ui('Premiers gestes', 'First steps', 'Primeros pasos', 'Primeiros passos', '入门指引')}</b>
        <small>{first.lesson ? t.learnHome.resume(first.lesson) : ui('9 × 9 · hors ligne', '9 × 9 · offline', '9 × 9 · sin conexión', '9 × 9 · offline', '9 × 9 · 离线')}</small></span>
      <Icon name="chevron-right" />
    </button>
    <button className="first-route choose-models" data-setup onClick={open}>
      <Icon name={ready ? 'play' : 'download'} /><span><b>{ui('Jouer contre l’IA', 'Play against AI', 'Jugar contra la IA', 'Jogar contra a IA', '与 AI 对弈')}</b>
        <small>{ready || busy || problem ? hint : first.phoneBytes ? t.openNetworks + ' · ' + t.mb(first.phoneBytes) : t.openNetworks}</small></span>
      <Icon name="chevron-right" />
    </button>
  </div>
  return <div className="cta play-setup">
    <button className="first-route" onClick={first.learn}>
      <Plate name="guide" /><span><b>{ui('Premiers gestes', 'First steps', 'Primeros pasos', 'Primeiros passos', '入门第一步')}</b>
        <small>{first.lesson ? t.learnHome.resume(first.lesson)
          : ui('Apprendre sur un 9 × 9 hors ligne',
            'Learn offline on a 9 × 9 board',
            'Aprende sin conexión en un tablero de 9 × 9',
            'Aprenda offline em um tabuleiro de 9 × 9', '在 9×9 棋盘上离线学习')}</small></span><Icon name="chevron-right" />
    </button>
    <button onClick={first.local}>
      <Plate name="local" /><span><b>{ui('Jouer à deux', 'Play together', 'Jugar de a dos', 'Jogar a dois', '双人对弈')}</b>
        <small>{ui('Sur ce goban, sans téléchargement',
          'Share this board, no download',
          'Compartan el tablero sin descargar nada',
          'Compartilhe o tabuleiro sem baixar nada', '共享此棋盘，无需下载')}</small></span><Icon name="chevron-right" />
    </button>
    <button data-setup onClick={open}>
      <Plate name="opponent" /><span><b>{ui('Jouer contre l’IA', 'Play against AI', 'Jugar contra la IA', 'Jogar contra a IA', '对弈 AI')}</b>
        <small>{hint}</small></span><Icon name="chevron-right" />
    </button>
  </div>
}
