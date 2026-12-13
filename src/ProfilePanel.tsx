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
    title: 'Profil et sauvegardes', export: 'Exporter mon profil', import: 'Ouvrir une sauvegarde', daily: 'Copie du jour',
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
    title: 'Profile and backups', export: 'Export profile', import: 'Open a backup', daily: 'Daily backup',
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
  const fr = lang === 'fr'
  const title = failed ? fr ? 'Échec de la nouvelle tentative' : 'Could not save the draft'
    : fr ? 'Brouillon non enregistré' : 'Draft not saved'
  return <div className="draft-warning" role="alert">
    <div><strong>{title}</strong>{fr ? 'Exporte le SGF avant de fermer.' : 'Export the SGF before closing.'}</div>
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
