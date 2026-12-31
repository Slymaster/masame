import { useLayoutEffect, useRef } from 'react'
import type { Game, Sign } from '../game'
import { t } from '../i18n'
import { ui } from '../i18n/ui'
import { gtp } from '../katago'
import { Icon } from '../Icon'
import { bowl, type Surface } from './surfaces'

export const themes = ['celadon', 'indigo', 'washi', 'laque', 'brume', 'prune'] as const
export type Theme = typeof themes[number] | 'auto'
const names = { celadon: 'Céladon', indigo: 'Indigo', washi: 'Washi', laque: 'Laque', brume: 'Brume', prune: 'Prune' }
const fonts = { celadon: 'Cormorant · Manrope', indigo: 'Barlow · IBM Plex Mono', washi: 'EB Garamond', laque: 'Marcellus · Source Sans 3', brume: 'Archivo', prune: 'Bricolage · Nunito Sans' }
export function readTheme(value: unknown): Theme {
  return themes.find(k => k === value) ?? 'auto'
}
export function surfaceOf(theme: Theme): Surface | undefined {
  return theme === 'auto' || theme === 'celadon' || theme === 'laque' ? undefined : theme
}
export const themeName = (theme: Theme) => theme === 'auto' ? ui('Automatique', 'Automatic', 'Automático', 'Automático', '自动') : names[theme]
export const themeLabel = () => ui('Thèmes', 'Themes', 'Temas', 'Temas', '主题')

export function ThemeGallery({ value, choose }: { value: Theme; choose: (theme: Theme) => void }) {
  return <div className="theme-gallery">
    <div className="theme-grid">{themes.map(key =>
      <button key={key} data-choice={key} aria-pressed={key === value} onClick={() => choose(key)}>
        <img src={'/assets/themes/miniatures/' + key + '.jpg'} width="480" height="300" alt="" />
        <span>{names[key]}</span><small>{fonts[key]}</small>
      </button>)}</div>
    <p>{ui('Chaque thème propose un goban 2D. L’Atelier permet ensuite de choisir la 3D, le bois et les pierres.',
      'Each theme comes with a 2D board. Choose 3D, wood and stones in the Studio.',
      'Cada tema incluye un tablero 2D. Elige 3D, madera y piedras en el Taller.',
      'Cada tema inclui um tabuleiro 2D. Escolha 3D, madeira e pedras no Ateliê.', '每个主题都有专属二维棋盘。可在工作室选择三维、木材和棋子。')}</p>
    <button className="theme-auto" data-choice="auto" aria-pressed={value === 'auto'} onClick={() => choose('auto')}>
      <Icon name="view" />{themeName('auto')} · {ui('selon le décor', 'follow the room', 'según el entorno', 'conforme o ambiente', '跟随场景')}
    </button>
  </div>
}

export function Bowl({ sign, count }: { sign: Sign; count: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => { if (canvas.current) bowl(canvas.current, -sign, count) }, [count, sign])
  return <canvas ref={canvas} aria-hidden="true" width={380} height={365} />
}

/** Use the very same cursor as the timeline, skipping setup nodes when listing recent moves. */
export function Readout({ game: g, theme, go }: { game: Game; theme: Theme; go?: (i: number) => void }) {
  if (theme === 'auto') return null
  const n = g.moveNumber(g.cursor), last = g.lastMove
  const coord = last ? last.vertex ? gtp(last.vertex, g.info.size) : t.passWord : ''
  const moves = []
  if (theme === 'indigo') for (let i = g.cursor; i > 0 && moves.length < 6; i--) {
    const m = g.moves[i - 1]
    if (!m.setup) moves.unshift(<button key={i} aria-current={i === g.cursor ? 'step' : undefined} disabled={!go} onClick={() => go?.(i)}>
      <span>{g.moveNumber(i)}</span><i className={m.sign === 1 ? 'b' : 'w'} />{m.vertex ? gtp(m.vertex, g.info.size) : t.passWord}
    </button>)
  }
  return <>
    {n > 0 && <div className="theme-move"><strong>{theme === 'brume' || theme === 'indigo' ? n : t.move(n)}</strong>
      {last && <span><i className={last.sign === 1 ? 'b' : 'w'} />{coord}</span>}
    </div>}
    {!!moves.length && <div className="theme-ledger" role="group" aria-label={t.history}>{moves}</div>}
  </>
}
