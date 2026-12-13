import { useLayoutEffect, useRef, useState } from 'react'
import { ProgressBar } from './ProgressBar'
import { failureText, t } from './i18n'
import { call } from './katago'
import { Switch } from './Switch'
import type { UpdateInfo, UpdatePhase, UpdateStatus } from './update'
import './update.css'

/** Settings on desktop. Only an explicitly labelled manual action can open a browser. */
export function UpdatePanel({ version, status, check, install, automatic, toggle }: {
  version: string; status: UpdateStatus; check: () => void; install: (info: UpdateInfo) => void
  automatic: boolean; toggle: () => void
}) {
  const app = version ? `Masame ${version}` : 'Masame'
  const info = status.s === 'available' ? status : status.s === 'error' ? status.retry : undefined
  const cancelled = status.s === 'error' && (status.error as { code?: string })?.code === 'update_cancelled'
  const manual = info && (!info.install || (status.s === 'error' && !cancelled))
  const line = status.s === 'checking' ? t.checking
    : status.s === 'latest' ? t.upToDate(app)
    : status.s === 'error' ? failureText(status.error) : ''
  const retry = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (status.s === 'error') retry.current?.focus()
  }, [status.s])
  return (
    <section className="update-panel" tabIndex={-1} aria-label={t.updates}>
      <div className="lab"><span>{t.updates}</span><span>{app}</span></div>
      <div className="opts">
        <div aria-live="polite" aria-atomic="true">
          {info && <h3>{t.updateAvailable(info.version)}</h3>}
          {line && <p className={status.s === 'error' && !cancelled ? 'engine err' : 'engine'}>{line}</p>}
          {info && <p className="quiet">{!info.install ? t.updateUnsupported
            : info.systemPackage ? t.updatePackage(info.systemPackage) : t.updateReady}</p>}
        </div>
        {info?.install && <button className="btn accent" ref={retry} onClick={() => install(info)}>{t.install}</button>}
        {(status.s === 'idle' || status.s === 'latest' || status.s === 'error' || (info && !info.install)) &&
          <button className="link" onClick={check}>{status.s === 'error' && !info ? t.retry : t.checkUpdates}</button>}
        {manual && <button className="link" onClick={() => call('open_link', { which: 'releases' }).catch(() => {})}>{t.manualUpdate}</button>}
      </div>
      <Switch label={t.autoUpdate} on={automatic} toggle={toggle} />
      <p className="quiet">{automatic ? t.updateDaily : t.updateManual}</p>
    </section>
  )
}

/** Keep the game and the settings inert while a restart is pending, even if the sheet changes. */
export function UpdateProgress({ phase }: { phase: UpdatePhase }) {
  const modal = useRef<HTMLDialogElement>(null)
  const [stopping, setStopping] = useState<'idle' | 'pending' | 'failed'>('idle')
  useLayoutEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  const step = phase.s === 'downloading' ? 0 : phase.s === 'verifying' ? 1 : 2
  const armed = phase.s === 'downloading' && phase.received !== undefined
  const cancel = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (armed && stopping !== 'pending') cancel.current?.focus({ preventScroll: true })
    else modal.current?.focus({ preventScroll: true })
  }, [armed, stopping])
  const stop = async () => {
    if (!armed || stopping === 'pending') return
    setStopping('pending')
    // Only update_install can confirm the outcome. A late request must not dismiss the installer.
    if (!await call<boolean>('update_cancel').catch(() => false)) setStopping('failed')
  }
  const message = phase.s === 'verifying' ? t.updateVerify : phase.s === 'installing' ? t.updateInstalling
    : stopping === 'pending' ? t.updateStopping : t.updateDownloading(null)
  return (
    <dialog className="update-modal" aria-label={t.updateTitle} ref={modal}
      onCancel={e => { e.preventDefault(); void stop() }}
      onKeyDown={e => {
        e.stopPropagation()
        if (e.key === 'Escape') { e.preventDefault(); if (!e.repeat) void stop() }
      }}>
      <h2><span className="seal" aria-hidden="true">柾</span> Masame {phase.version}</h2>
      <ol>{t.updateSteps.map((title, i) => (
        <li key={i} aria-current={i === step ? 'step' : undefined} className={i < step ? 'done' : undefined}>
          <span aria-hidden="true">{i < step ? '✓' : i + 1}</span>{title}
        </li>
      ))}</ol>
      <div className="update-current">
        <p role="status">{message}</p>
        {phase.s === 'downloading' && phase.pct !== null && <strong>{t.percent(phase.pct)}</strong>}
      </div>
      {phase.s === 'downloading' && <>
        <ProgressBar label={t.updateDownloading(null)} value={phase.pct} />
        <div className="update-size">{phase.received !== undefined && phase.received >= 1e6 && <>
          {t.mb(phase.received)}{phase.total ? ' / ' + t.mb(phase.total) : ''}
        </>}</div>
      </>}
      <p className="quiet">{phase.s === 'downloading' ? t.updateRestart : t.updateKeepOpen}</p>
      {phase.s === 'downloading' && <>
        {stopping === 'failed' && <p role="alert">{t.updateStopFailed}</p>}
        <button className="btn" ref={cancel} onClick={stop} disabled={!armed || stopping === 'pending'}>{t.updateStop}</button>
      </>}
    </dialog>
  )
}
