import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { t } from './i18n'
import { isMobile } from './platform'
import { ui } from './i18n/ui'
import { PandanetSection } from './pandanet/PandanetSection'
import { KgsRoom } from './kgs/KgsRoom'
import { kgsText } from './kgs/labels'
import type { boardMaterials } from './themes/appearance'
import { themes, themeLabel, themeName, type Theme } from './themes/themes'

export type Server = 'KGS' | 'Pandanet'
export function Servers({ locked, enter }: { locked: boolean; enter: (server: Server) => void }) {
  return <section className="server-choices">
    <div className="lab"><span>{ui('Jeu en ligne', 'Online play', 'Juego en línea', 'Jogo online', '在线对弈')}</span></div>
    <div>{(['KGS', 'Pandanet'] as const).map(server => <button key={server} disabled={locked} onClick={() => enter(server)}>
      <b>{server}<small>{server === 'KGS' ? t.ogsTabs.play : kgsText('watch')}</small></b><span aria-hidden="true">›</span>
    </button>)}</div>
    {locked && <p className="quiet">{ui('Termine la partie ou la recherche en cours pour changer de serveur.', 'Finish the current game or search before switching servers.', 'Termina la partida o la búsqueda antes de cambiar de servidor.', 'Termine a partida ou a busca antes de trocar de servidor.', '请先结束当前对局或匹配。')}</p>}
  </section>
}

interface Props {
  server: Server; close: () => void; surface: ReturnType<typeof boardMaterials>
  panelLeft: boolean; theme: Theme; chooseTheme: (choice: Theme) => void
}
export function OnlineRoom({ server, close, surface, panelLeft, theme, chooseTheme }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [confirm, setConfirm] = useState(false)
  useLayoutEffect(() => {
    const node = dialog.current!
    // An implicitly focused select opens the native iOS picker on entry.
    // Start on the heading so the goban or sign-in form remains visible.
    if (isMobile) node.querySelector('header strong')?.setAttribute('autofocus', '')
    node.showModal()
    return () => node.close()
  }, [])
  useEffect(() => {
    const back = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target instanceof HTMLSelectElement)) {
        e.preventDefault()
        setConfirm(c => !c)
      }
    }
    window.addEventListener('keydown', back, true)
    return () => window.removeEventListener('keydown', back, true)
  }, [])
  return <dialog ref={dialog} className="online-room" data-panel-left={panelLeft || undefined} aria-label={server}
    onCancel={e => { e.preventDefault(); setConfirm(true) }}>
    <header inert={confirm}>
      <strong tabIndex={isMobile ? -1 : undefined}>{server}</strong>
      <select aria-label={themeLabel()} value={theme} onChange={e=>chooseTheme(e.target.value as Theme)}>
        {[...themes,'auto' as const].map(key=><option key={key} value={key}>{themeName(key)}</option>)}
      </select>
      <button onClick={() => setConfirm(true)}>{t.close}</button>
    </header>
    {confirm && <div className="room-confirm" role="alertdialog" aria-label={t.close}>
      <p>{server === 'KGS' ? ui('Quitter cette vue peut interrompre la partie en cours.', 'Leaving this view may interrupt the game.', 'Salir puede interrumpir la partida.', 'Sair pode interromper a partida.', '离开可能中断正在进行的对局。') : 'Pandanet'}</p>
      <button autoFocus onClick={() => setConfirm(false)}>{t.cancel}</button>
      <button onClick={close}>{t.close}</button>
    </div>}
    <div className="server-host" inert={confirm}>
      {server === 'KGS' ? <KgsRoom surface={surface} /> : <PandanetSection surface={surface} />}
    </div>
  </dialog>
}
