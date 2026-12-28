import { ui } from '../i18n/ui'
import { t } from '../i18n'
import { Seg } from '../Seg'
import { isMobile } from '../platform'
import { Icon } from '../Icon'
import type { Appearance } from './presets'

type Props = {
  look: Pick<Appearance, 'renderer' | 'camera'>
  apply: (patch: Partial<Appearance>) => void
  reset: () => void
  open?: (e: React.MouseEvent<HTMLButtonElement>) => void
}

/** The same direct choices on the game and in the live preview. */
export function Camera({ look, apply, reset, open }: Props) {
  const current = look.renderer === '2d' ? '2d' : look.camera
  const free = current === 'contemplation'
  const hint = isMobile ? t.touchCameraHint : open
    ? ui('Glisse avec le bouton droit pour tourner. Molette pour zoomer.',
      'Right-drag to rotate. Scroll to zoom.',
      'Arrastra con el botón derecho para girar. Usa la rueda para acercar o alejar.',
      'Arraste com o botão direito para girar. Role para ajustar o zoom.', '右键拖动旋转，滚轮缩放。')
    : ui('Glisse pour tourner, avec Maj pour déplacer. Molette ou pincement pour zoomer.',
      'Drag to rotate, Shift-drag to pan. Scroll or pinch to zoom.',
      'Arrastra para girar, con Mayús para desplazar. Usa la rueda o pellizca para ajustar el zoom.',
      'Arraste para girar ou use Shift ao arrastar para deslocar. Role ou pince para ajustar o zoom.', '拖动旋转，按住 Shift 拖动平移，滚轮或双指缩放。')
  return <div className={open ? 'camera-tools' : 'camera-tools preview-tools'}>
    <div className="camera-line">
      <Seg label={ui('Vue du goban', 'Board view', 'Vista del tablero', 'Vista do tabuleiro', '棋盘视角')} value={current}
        options={[['2d', '2D', t.render2d], ['study', ui('3D fixe', 'Fixed 3D', '3D fija', '3D fixa', '固定 3D'), isMobile ? t.study : t.study + ' · V'],
          ['contemplation', ui('Caméra libre', 'Free camera', 'Cámara libre', 'Câmera livre', '自由视角'), isMobile ? t.touchCameraHint : t.contemplation + ' · V — ' + t.contemplationHint]]}
        set={v => apply(v === '2d' ? { renderer: '2d' } : { renderer: '3d', camera: v })} />
      {open && <button className="open-atelier" onClick={open} title={t.atelier}><Icon name="view" />{t.atelier}</button>}
    </div>
    {isMobile && current === 'study' && <p className="touch-hint">{t.tapHint}</p>}
    {free && <div className="camera-hint">
      <span title={isMobile ? undefined : t.contemplationHint}>{hint}</span>
      <button className="link" onClick={reset} title={isMobile ? t.recentreCamera : t.footer.recentre + ' · R'}>{ui('Recentrer', 'Recentre', 'Centrar', 'Centralizar', '重置视角')}</button>
    </div>}
  </div>
}
