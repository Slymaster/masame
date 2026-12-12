import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { askFirst } from './files'
import { lang } from './i18n'
import { inTauri } from './katago'
import { flushWrites } from './library'
import { applyProfile, cancelPreview, exportProfile, inspectProfile, profileStatus, type Backups, type ProfileSource } from './profile'
import { saveWarning, subscribeSave, warnSave } from './profileSave'

const copy = {
  fr: {
    title: 'Profil et sauvegardes', export: 'Exporter mon profil', import: 'Ouvrir une sauvegarde', daily: 'Copie du jour',
    previous: 'Profil précédent', restore: 'Restaurer', work: 'Vérification du profil…', ok: 'Profil exporté.',
    info: 'Parties, analyses, exercices, progression et réglages. Le fichier est lisible en clair. Identifiants OGS et réseaux KataGo exclus.',
    detail: 'Une copie locale est créée au démarrage, au plus une fois par 24 heures.',
    fail: 'Opération impossible. Vérifie le fichier, sa version et l’espace disponible.', big: 'Le profil dépasse la taille prise en charge (128 Mio).',
    confirm: (date: string, n: number, r: number) => `Sauvegarde du ${date} · ${n} partie(s) · ${r} analyse(s). Remplacer le profil actuel et rouvrir Masame ? Une copie du profil précédent sera conservée.`,
    blocked: 'Termine la partie en ligne ou l’analyse et enregistre les changements avant de restaurer un profil.',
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
    confirm: (date: string, n: number, r: number) => `Backup from ${date} · ${n} game(s) · ${r} review(s). Replace this profile and reopen Masame? A copy of your previous profile will be kept.`,
    blocked: 'Finish online play or analysis and save pending changes before restoring a profile.',
    save: 'Could not confirm the save. Keep Masame open and check free disk space.', retry: 'Try again',
    reverted: 'Could not restore. Your previous profile was recovered.', recovered: 'Profile restored.',
    backup: 'The automatic profile backup failed.', close: 'Close',
  },
}

export function ProfilePanel({ disabled = false }: { disabled?: boolean }) {
  const d = copy[lang] ?? copy.en
  const [backups, setBackups] = useState<Backups>({ daily: false, previous: false })
  const [status, setStatus] = useState(''), [busy, setBusy] = useState(false)
  const modal = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (inTauri()) profileStatus().then(setBackups, () => {}) }, [])
  if (!inTauri()) return null
  const run = async (source: 'export' | ProfileSource) => {
    if (busy || (source !== 'export' && disabled)) return
    setBusy(true); setStatus('')
    modal.current?.showModal()
    try {
      if (source === 'export') {
        if (await exportProfile(d.export)) setStatus(d.ok)
      } else {
        const p = await inspectProfile(source, d.import)
        if (!p) return
        const date = new Date(p.created).toLocaleString(lang)
        if (await askFirst(d.confirm(date, p.games, p.reviews), d.restore)) await applyProfile(p.digest)
        else await cancelPreview()
      }
    } catch (e) { setStatus((e as { code?: string })?.code === 'library_too_big' ? d.big : d.fail) }
    finally { modal.current?.close(); setBusy(false) }
  }
  return <details onToggle={e => { if (e.currentTarget.open) profileStatus().then(setBackups, () => {}) }}>
    <summary style={{ cursor: 'pointer' }}>{d.title}</summary>
    <p className="quiet">{d.info}</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      <button className="btn" disabled={busy} onClick={() => run('export')}>{d.export}</button>
      <button className="btn" disabled={busy || disabled} onClick={() => run('file')}>{d.import}</button>
      {backups.daily && <button className="btn" disabled={busy || disabled} onClick={() => run('daily')}>{d.daily}</button>}
      {backups.previous && <button className="btn" disabled={busy || disabled} onClick={() => run('previous')}>{d.previous}</button>}
    </div>
    <p className="quiet">{disabled ? d.blocked : d.detail}</p>
    {status && <p className="say" role="status">{status}</p>}
    <dialog ref={modal} onCancel={e => e.preventDefault()} onKeyDown={e => e.stopPropagation()}
      style={{ padding: 24, border: 'none', borderRadius: 12, color: 'var(--ink)', background: 'var(--sheet)', margin: 'auto' }}>
      <span role="status">{d.work}</span>
    </dialog>
  </details>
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
