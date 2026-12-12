import { ProgressBar } from './ProgressBar'
import { failureText, t } from './i18n'
import { call } from './katago'
import { Switch } from './Switch'
import type { UpdateInfo, UpdateStatus } from './update'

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
    : status.s === 'available' ? t.updateAvailable(status.version)
    : status.s === 'downloading' ? t.updateDownloading(status.pct)
    : status.s === 'installing' ? t.updateInstalling
    : status.s === 'error' ? failureText(status.error) : ''
  return (
    <section aria-label={t.updates}>
      <div className="lab"><span>{t.updates}</span><span>{app}</span></div>
      <div className="opts">
        <div aria-live="polite" aria-atomic="true">
          {line && <p className={status.s === 'error' && !cancelled ? 'engine err' : 'engine'}>{line}</p>}
          {info && !info.install && <p className="quiet">{t.updateUnsupported}</p>}
          {info?.install && info.systemPackage && <p className="quiet">{t.updatePackage(info.systemPackage)}</p>}
        </div>
        {status.s === 'downloading' && (
          <ProgressBar label={t.updateDownloading(null)} value={status.pct} />
        )}
        {info?.install && <button className="btn accent" onClick={() => install(info)}>{t.install}</button>}
        {(status.s === 'idle' || status.s === 'latest' || status.s === 'error' || (info && !info.install)) &&
          <button className="link" onClick={check}>{status.s === 'error' && !info ? t.retry : t.checkUpdates}</button>}
        {manual && <button className="link" onClick={() => call('open_link', { which: 'releases' }).catch(() => {})}>{t.manualUpdate}</button>}
      </div>
      <Switch label={t.autoUpdate} on={automatic} toggle={toggle} />
    </section>
  )
}
