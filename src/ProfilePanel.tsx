import { ui } from './i18n/ui'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { askFirst } from './files'
import { isMobile } from './platform'
import { Seal } from './Seal'
import './profile.css'
import { lang } from './i18n'
import { inTauri } from './katago'
import { flushWrites } from './library'
import { applyProfile, cancelPreview, exportProfile, inspectProfile, profileStatus, type Backups, type ProfileComparison, type ProfileSource } from './profile'
import { saveWarning, subscribeSave, warnSave } from './profileSave'

const copy = {
  fr: {
    beforeCoach: 'Avant la 1.2', title: 'Profil et sauvegardes', export: 'Exporter mon profil', import: 'Ouvrir une sauvegarde', daily: 'Copie du jour',
    previous: 'Profil précédent', restore: 'Restaurer', work: 'Vérification du profil…', ok: 'Profil exporté.',
    info: 'Parties, analyses, exercices, progression et réglages. Le fichier est lisible en clair. Identifiants OGS et réseaux KataGo exclus.',
    detail: 'Une copie locale est créée au démarrage, au plus une fois par 24 heures.',
    fail: 'Opération impossible. Vérifie le fichier, sa version et l’espace disponible.', big: 'Le profil dépasse la taille prise en charge (128 Mio).',
    question: 'Restaurer ce profil ?', file: 'Fichier .masame', current: 'Actuel', backupLabel: 'Sauvegarde',
    games: 'Parties', reviews: 'Analyses', draft: 'Brouillon d’étude', workshops: 'Ateliers', yes: 'Oui', no: 'Non',
    confirm: (date: string, n: number, r: number) => `Sauvegarde du ${date} · ${n} partie${n > 1 ? 's' : ''} · ${r} analyse${r > 1 ? 's' : ''}. Remplacer le profil actuel et rouvrir Masame ? Une copie du profil précédent sera conservée.`,
    missing: (n: number) => n === 1 ? 'Une partie locale est absente de cette sauvegarde.' : `${n.toLocaleString('fr')} parties locales sont absentes de cette sauvegarde.`,
    replace: 'La sauvegarde remplacera tout ton profil, y compris ta progression et tes réglages.',
    recover: 'Tu pourras revenir à l’état actuel avec « Profil précédent ».',
    cancel: 'Annuler', accept: 'Restaurer et rouvrir', applying: 'Restauration du profil…',
    online: 'Tu ne peux pas restaurer un profil pendant une partie en ligne ou une connexion en cours.',
    timed: 'Termine la partie chronométrée avant de restaurer un profil.',
    analysis: 'Attends la fin du calcul ou quitte l’analyse avant de restaurer un profil.',
    unsaved: 'Enregistre les derniers coups de la partie en SGF avant de restaurer un profil.',
    leave: 'Reviens à la partie et enregistre son SGF avant de restaurer un profil.',
    saveGame: 'Enregistrer la partie en SGF…', saving: 'Enregistrement de la partie…',
    sgfDone: 'Partie enregistrée. Tu peux maintenant ouvrir une sauvegarde.',
    sgfFail: 'Échec de l’enregistrement du SGF. Vérifie le dossier choisi et l’espace disponible.',
    save: 'Enregistrement non confirmé. Garde Masame ouvert et vérifie l’espace disponible.', retry: 'Réessayer',
    reverted: 'La restauration a échoué. Le profil précédent a été rétabli.', recovered: 'Profil restauré.',
    backup: 'La copie automatique du profil a échoué.', close: 'Fermer',
  },
  en: {
    beforeCoach: 'Before 1.2', title: 'Profile and backups', export: 'Export profile', import: 'Open a backup', daily: 'Daily backup',
    previous: 'Previous profile', restore: 'Restore', work: 'Checking your profile…', ok: 'Profile exported.',
    info: 'Games, analyses, exercises, progress and settings. The file is unencrypted. OGS credentials and KataGo networks are excluded.',
    detail: 'Masame makes a local copy on launch, at most once every 24 hours.',
    fail: 'Could not finish. Check the file, its version and free disk space.', big: 'The profile exceeds the supported size (128 MiB).',
    question: 'Restore this profile?', file: '.masame file', current: 'Current', backupLabel: 'Backup',
    games: 'Games', reviews: 'Reviews', draft: 'Study draft', workshops: 'Workshops', yes: 'Yes', no: 'No',
    confirm: (date: string, n: number, r: number) => `Backup from ${date} · ${n} game${n === 1 ? '' : 's'} · ${r} review${r === 1 ? '' : 's'}. Replace this profile and reopen Masame? A copy of your previous profile will be kept.`,
    missing: (n: number) => n === 1 ? 'One local game is missing from this backup.' : `${n.toLocaleString('en')} local games are missing from this backup.`,
    replace: 'The backup will replace your entire profile, including your progress and settings.',
    recover: 'Use “Previous profile” to return to the current state.',
    cancel: 'Cancel', accept: 'Restore and reopen', applying: 'Restoring profile…',
    online: 'You cannot restore a profile while playing online or connecting to a game.',
    timed: 'Finish the timed game before restoring a profile.',
    analysis: 'Wait for the engine or leave the analysis before restoring a profile.',
    unsaved: 'Save your latest moves as an SGF file before restoring a profile.',
    leave: 'Return to the game and save its SGF before restoring a profile.',
    saveGame: 'Save game as SGF…', saving: 'Saving your game…',
    sgfDone: 'Game saved. You can now open a backup.',
    sgfFail: 'Could not save the SGF. Check the selected folder and available disk space.',
    save: 'Could not confirm the save. Keep Masame open and check free disk space.', retry: 'Try again',
    reverted: 'Could not restore. Your previous profile was recovered.', recovered: 'Profile restored.',
    backup: 'The automatic profile backup failed.', close: 'Close',
  },
  zh: {
    beforeCoach: '升级到 1.2 前', title: '配置与备份', export: '导出配置', import: '打开备份', daily: '每日备份',
    previous: '上一份配置', restore: '恢复', work: '正在检查配置…', ok: '配置已导出。',
    info: '包含棋谱、复盘、练习、进度和设置。文件为明文格式，不包含 OGS 登录凭据和 KataGo 网络模型。',
    detail: 'Masame 会在启动时创建本地备份，每 24 小时最多一次。',
    fail: '操作失败。请检查文件、版本和可用磁盘空间。', big: '配置超过支持的大小上限（128 MiB）。',
    question: '确定恢复此配置吗？', file: '.masame 文件', current: '当前', backupLabel: '备份',
    games: '对局', reviews: '复盘', draft: '研究草稿', workshops: '专题', yes: '是', no: '否',
    confirm: (date: string, n: number, r: number) => `${date} 的备份 · ${n} 局对局 · ${r} 份复盘。是否替换当前配置并重新打开 Masame？系统会保留一份原配置的副本。`,
    missing: (n: number) => n === 1 ? '此备份中缺少 1 局本地对局。' : `此备份中缺少 ${n.toLocaleString('zh-CN')} 局本地对局。`,
    replace: '此备份将替换你的全部配置，包括进度和设置。',
    recover: '之后可通过“上一份配置”恢复到当前状态。',
    cancel: '取消', accept: '恢复并重新打开', applying: '正在恢复配置…',
    online: '正在线对弈或连接对局时无法恢复配置。',
    timed: '请先结束计时对局，再恢复配置。',
    analysis: '请等待引擎计算结束或退出分析模式后，再恢复配置。',
    unsaved: '请先将最新着法保存为 SGF 文件，再恢复配置。',
    leave: '请返回对局并保存其 SGF 文件后，再恢复配置。',
    saveGame: '将对局保存为 SGF…', saving: '正在保存对局…',
    sgfDone: '对局已保存。现在可以打开备份了。',
    sgfFail: '保存 SGF 失败。请检查所选文件夹和可用磁盘空间。',
    save: '无法确认保存结果。请保持 Masame 打开并检查可用磁盘空间。', retry: '重试',
    reverted: '恢复失败，已还原为上一份配置。', recovered: '配置已恢复。',
    backup: '自动备份配置失败。', close: '关闭',
  },
  es: {
    beforeCoach: 'Antes de la 1.2', title: 'Perfil y copias de seguridad', export: 'Exportar mi perfil', import: 'Abrir una copia', daily: 'Copia diaria',
    previous: 'Perfil anterior', restore: 'Restaurar', work: 'Verificando tu perfil…', ok: 'Perfil exportado.',
    info: 'Partidas, análisis, ejercicios, progreso y ajustes. El archivo no está cifrado. Se excluyen los datos de acceso a OGS y las redes de KataGo.',
    detail: 'Al iniciar, Masame guarda una copia local como máximo una vez cada 24 horas.',
    fail: 'No se pudo completar la operación. Revisa el archivo, su versión y el espacio libre en el disco.', big: 'El perfil supera el límite de 128 MiB.',
    question: '¿Restaurar este perfil?', file: 'Archivo .masame', current: 'Actual', backupLabel: 'Copia',
    games: 'Partidas', reviews: 'Revisiones', draft: 'Borrador de estudio', workshops: 'Talleres', yes: 'Sí', no: 'No',
    confirm: (date: string, n: number, r: number) => `Copia del ${date} · ${n} partida${n === 1 ? '' : 's'} · ${r} ${r === 1 ? 'revisión' : 'revisiones'}. ¿Reemplazar el perfil actual y volver a abrir Masame? Se conservará una copia del perfil anterior.`,
    missing: (n: number) => n === 1 ? 'Falta una partida local en esta copia.' : `Faltan ${n.toLocaleString('es-PY')} partidas locales en esta copia.`,
    replace: 'La copia reemplazará todo tu perfil, incluidos tu progreso y tus ajustes.',
    recover: 'Usa «Perfil anterior» para volver al estado actual.',
    cancel: 'Cancelar', accept: 'Restaurar y volver a abrir', applying: 'Restaurando el perfil…',
    online: 'No puedes restaurar un perfil mientras juegas en línea o te conectas a una partida.',
    timed: 'Termina la partida con reloj antes de restaurar un perfil.',
    analysis: 'Espera a que el motor termine o sal del análisis antes de restaurar un perfil.',
    unsaved: 'Guarda las últimas jugadas en un archivo SGF antes de restaurar un perfil.',
    leave: 'Vuelve a la partida y guarda su SGF antes de restaurar un perfil.',
    saveGame: 'Guardar la partida en SGF…', saving: 'Guardando tu partida…',
    sgfDone: 'Partida guardada. Ya puedes abrir una copia de seguridad.',
    sgfFail: 'No se pudo guardar el SGF. Revisa la carpeta elegida y el espacio libre en el disco.',
    save: 'No se pudo confirmar que se guardaran los datos. Mantén Masame abierto y revisa el espacio libre en el disco.', retry: 'Reintentar',
    reverted: 'Falló la restauración. Se recuperó el perfil anterior.', recovered: 'Perfil restaurado.',
    backup: 'Falló la copia de seguridad automática del perfil.', close: 'Cerrar',
  },
  pt: {
    beforeCoach: 'Antes da 1.2', title: 'Perfil e backups', export: 'Exportar meu perfil', import: 'Abrir um backup', daily: 'Backup diário',
    previous: 'Perfil anterior', restore: 'Restaurar', work: 'Verificando seu perfil…', ok: 'Perfil exportado.',
    info: 'Partidas, análises, exercícios, progresso e configurações. O arquivo não é criptografado. As credenciais do OGS e as redes do KataGo ficam de fora.',
    detail: 'Ao iniciar, o Masame cria uma cópia local no máximo uma vez a cada 24 horas.',
    fail: 'Não foi possível concluir a operação. Confira o arquivo, a versão e o espaço livre em disco.', big: 'O perfil ultrapassa o limite de 128 MiB.',
    question: 'Restaurar este perfil?', file: 'Arquivo .masame', current: 'Atual', backupLabel: 'Backup',
    games: 'Partidas', reviews: 'Revisões', draft: 'Rascunho de estudo', workshops: 'Ateliês', yes: 'Sim', no: 'Não',
    confirm: (date: string, n: number, r: number) => `Backup de ${date} · ${n} partida${n === 1 ? '' : 's'} · ${r} ${r === 1 ? 'revisão' : 'revisões'}. Substituir o perfil atual e reabrir o Masame? Uma cópia do perfil anterior será mantida.`,
    missing: (n: number) => n === 1 ? 'Falta uma partida local neste backup.' : `Faltam ${n.toLocaleString('pt-BR')} partidas locais neste backup.`,
    replace: 'O backup substituirá todo o seu perfil, incluindo seu progresso e suas configurações.',
    recover: 'Use “Perfil anterior” para voltar ao estado atual.',
    cancel: 'Cancelar', accept: 'Restaurar e reabrir', applying: 'Restaurando o perfil…',
    online: 'Não é possível restaurar um perfil enquanto você joga online ou se conecta a uma partida.',
    timed: 'Termine a partida com relógio antes de restaurar um perfil.',
    analysis: 'Aguarde o fim do cálculo ou saia da análise antes de restaurar um perfil.',
    unsaved: 'Salve as últimas jogadas em um arquivo SGF antes de restaurar um perfil.',
    leave: 'Volte à partida e salve o SGF antes de restaurar um perfil.',
    saveGame: 'Salvar partida em SGF…', saving: 'Salvando sua partida…',
    sgfDone: 'Partida salva. Agora você pode abrir um backup.',
    sgfFail: 'Não foi possível salvar o SGF. Confira a pasta escolhida e o espaço livre em disco.',
    save: 'Não foi possível confirmar se os dados foram salvos. Mantenha o Masame aberto e confira o espaço livre em disco.', retry: 'Tentar novamente',
    reverted: 'A restauração falhou. O perfil anterior foi recuperado.', recovered: 'Perfil restaurado.',
    backup: 'O backup automático do perfil falhou.', close: 'Fechar',
  },
}

type Check = ProfileComparison & { source: ProfileSource }

function Inventory({ check }: { check: Check }) {
  const d = copy[lang] ?? copy.en, { current, backup, created, source } = check
  if (!current) return null
  const yes = (value: boolean) => value ? d.yes : d.no
  const rows = [
    [d.games, current.games.toLocaleString(lang), backup.games.toLocaleString(lang)],
    [d.reviews, current.reviews.toLocaleString(lang), backup.reviews.toLocaleString(lang)],
    [d.workshops, current.workshops, backup.workshops],
    [d.draft, yes(current.draft), yes(backup.draft)],
  ]
  return <>
    <h2><Seal /> {d.question}</h2>
    <p className="profile-date">{d[source]} · {new Date(created).toLocaleString(lang, { dateStyle: 'long', timeStyle: 'short' })}</p>
    {current.missing > 0 && <p id="profile-absent" className="profile-missing">{d.missing(current.missing)}</p>}
    <table aria-label={d.title}>
      <thead><tr><td /><th scope="col">{d.current}</th><th scope="col">{d.backupLabel}</th></tr></thead>
      <tbody>{rows.map(([label, here, there]) =>
        <tr key={label}><th scope="row">{label}</th><td>{here}</td><td>{there}</td></tr>)}</tbody>
    </table>
    <p id="profile-consequence">{d.replace} {d.recover}</p>
  </>
}

interface ProfilePanelProps {
  expanded?: boolean
  blockedBy?: 'online' | 'timed' | 'analysis'
  unsaved: boolean
  saveGame?: () => Promise<boolean>
}

export function ProfilePanel({ blockedBy, unsaved, saveGame, expanded = false }: ProfilePanelProps) {
  const d = copy[lang] ?? copy.en
  const disabled = !!blockedBy || unsaved
  const reason = blockedBy ? d[blockedBy] : saveGame ? d.unsaved : d.leave
  const [backups, setBackups] = useState<Backups>({ daily: false, previous: false })
  const [status, setStatus] = useState('')
  const [task, setTask] = useState<'export' | 'sgf' | ProfileSource | null>(null)
  const busy = !!task
  const [check, setCheck] = useState<Check | null>(null), [applying, setApplying] = useState(false)
  const modal = useRef<HTMLDialogElement>(null), cancel = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLButtonElement | null>(null), openFile = useRef<HTMLButtonElement>(null)
  const blocked = useRef(disabled)
  blocked.current = disabled
  const response = useRef<((restore: boolean) => void) | null>(null)
  const decide = (restore: boolean) => {
    response.current?.(restore)
    response.current = null
  }
  useEffect(() => {
    if (inTauri()) profileStatus().then(setBackups, () => {})
    return () => { response.current?.(false) }
  }, [])
  useLayoutEffect(() => {
    if (check) {
      modal.current?.scrollTo(0, 0)
      cancel.current?.focus({ preventScroll: true })
    }
    if (!busy && opener.current) {
      const button = opener.current.isConnected ? opener.current : openFile.current
      button?.focus({ preventScroll: true })
      opener.current = null
    }
  }, [check, busy])
  if (!inTauri()) return null
  const run = async (source: NonNullable<typeof task>, button: HTMLButtonElement) => {
    if (busy) return
    if (source === 'sgf') {
      if (blockedBy || !unsaved || !saveGame) return
    } else if (source !== 'export' && disabled) return
    opener.current = button
    setTask(source); setStatus('')
    modal.current?.showModal()
    try {
      if (source === 'sgf') {
        if (await saveGame?.()) setStatus(d.sgfDone)
      } else if (source === 'export') {
        if (await exportProfile(d.export)) setStatus(d.ok)
      } else {
        await flushWrites()
        const p = await inspectProfile(source, d.import)
        if (!p) return
        let applied = false
        try {
          if (!modal.current?.open) return
          const accepted = isMobile
            ? await askFirst(d.confirm(new Date(p.created).toLocaleString(lang), p.backup.games, p.backup.reviews), d.restore)
            : await new Promise<boolean>(resolve => {
                if (!p.current) throw new Error('profile_inventory_missing')
                response.current = resolve
                setCheck({ ...p, source })
              })
          if (!accepted || blocked.current || !modal.current?.open) return
          setCheck(null); setApplying(true)
          await applyProfile(p.digest)
          applied = true
        } finally {
          // Native apply consumes the preview. Release it here as well if the
          // player cancelled, the sheet was unmounted or flushing writes failed.
          if (!applied) await cancelPreview()
        }
      }
    } catch (e) {
      setStatus(source === 'sgf' ? d.sgfFail : (e as { code?: string })?.code === 'library_too_big' ? d.big : d.fail)
    }
    finally { modal.current?.close(); setCheck(null); setApplying(false); setTask(null) }
  }
  return <details className="profile-panel" open={expanded || undefined} onToggle={e => {
    if (e.currentTarget.open) profileStatus().then(setBackups, () => {})
  }}>
    <summary>{d.title}</summary>
    <p className="quiet">{d.info}</p>
    <div className="profile-actions">
      <button className="btn" disabled={busy} onClick={e => run('export', e.currentTarget)}>{d.export}</button>
      <button className="btn" ref={openFile} disabled={busy || disabled} onClick={e => run('file', e.currentTarget)}>{d.import}</button>
      {backups.daily && <button className="btn" disabled={busy || disabled} onClick={e => run('daily', e.currentTarget)}>{d.daily}</button>}
      {backups.beforeCoach && <button className="btn" disabled={busy || disabled} onClick={e => run('beforeCoach', e.currentTarget)}>
        {d.beforeCoach}</button>}
      {backups.previous && <button className="btn" disabled={busy || disabled} onClick={e => run('previous', e.currentTarget)}>{d.previous}</button>}
    </div>
    <p className="quiet">{disabled ? reason : d.detail}</p>
    {unsaved && !blockedBy && saveGame && <button className="link profile-save" disabled={busy}
      onClick={e => run('sgf', e.currentTarget)}>{d.saveGame}</button>}
    {status && <p className="say" role="status">{status}</p>}
    {/* Outside the zoomed side sheet so the viewport and text scale apply exactly once. */}
    {createPortal(<dialog ref={modal} className="profile-modal" aria-label={check ? d.question : d.title}
      aria-describedby={check?.current?.missing ? 'profile-absent profile-consequence' : check ? 'profile-consequence' : undefined}
      onCancel={e => { e.preventDefault(); decide(false) }} onKeyDown={e => {
        e.stopPropagation()
        if (e.key === 'Escape') { e.preventDefault(); if (!e.repeat) decide(false) }
        // WebKit can skip every button on Tab. Only the two explicit choices
        // belong in the focus loop (just Cancel if restoring is blocked).
        if (e.key === 'Tab' && check) {
          e.preventDefault()
          const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled')
          const index = Array.from(buttons).findIndex(b => b === document.activeElement)
          buttons[index === 0 && buttons.length > 1 ? 1 : 0]?.focus()
        }
      }}>
      {check ? <>
        <Inventory check={check} />
        {disabled && <p className="profile-missing">{reason}</p>}
        <div className="profile-confirm">
          <button className="btn" ref={cancel} onClick={() => decide(false)}>{d.cancel}</button>
          <button className="btn" disabled={disabled} onClick={() => decide(true)}>{d.accept}</button>
        </div>
      </> : <span role="status">{applying ? d.applying : task === 'sgf' ? d.saving : d.work}</span>}
    </dialog>, document.body)}
  </details>
}

export function DraftWarning() {
  const [failed, setFailed] = useState(false)
  useLayoutEffect(() => {
    // The new row shortens the scrollable area. Keep the editor and its caret in view.
    const focused = document.activeElement
    if (focused?.closest('.folio')) focused.scrollIntoView({ block: 'nearest' })
  }, [])
  const title = failed ? ui('Échec de la nouvelle tentative', 'Could not save the draft', 'No se pudo guardar el borrador', 'Não foi possível salvar o rascunho', '草稿保存失败')
    : ui('Brouillon non enregistré', 'Draft not saved', 'Borrador sin guardar', 'Rascunho não salvo', '草稿尚未保存')
  return <div className="draft-warning" role="alert">
    <div><strong>{title}</strong>{ui('Exporte le SGF avant de fermer.', 'Export the SGF before closing.', 'Exporta el SGF antes de cerrar.', 'Exporte o SGF antes de fechar.', '请在关闭前导出 SGF。')}</div>
    <button type="button" onClick={e => {
      const button = e.currentTarget
      const next = button.closest('.card-in')?.querySelector<HTMLButtonElement>('.acts .act:last-child')
      const keyboard = e.detail === 0
      void flushWrites().then(() => {
        if (keyboard && document.activeElement === document.body) next?.focus({ preventScroll: true })
      }, () => setFailed(true))
    }}>{copy[lang].retry}</button>
  </div>
}

export function SaveWarning() {
  const warning = useSyncExternalStore(subscribeSave, saveWarning)
  if (!warning) return null
  const d = copy[lang] ?? copy.en
  return <div role="alert" style={{ position: 'fixed', zIndex: 300, bottom: 16, left: '50%', transform: 'translateX(-50%)',
    maxWidth: '85vw', padding: '12px 16px', borderRadius: 8, background: '#38291f', color: '#fff6df', fontSize: 14, lineHeight: 1.5 }}>
    {d[warning]}{' '}
    <button className="link" style={{ color: 'inherit' }} onClick={() => {
      if (warning === 'save') void flushWrites().then(() => warnSave(null), () => warnSave('save'))
      else warnSave(null)
    }}>{warning === 'save' ? d.retry : d.close}</button>
  </div>
}
