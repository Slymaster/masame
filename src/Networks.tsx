import { useEffect, useState } from 'react'
import { call, inTauri, type NetEntry, type NetState, type Progress } from './katago'
import { failureText, lang, pick, t } from './i18n'
import { isMobile } from './platform'
import { Sheet } from './Sheet'

interface Props { nets: NetState | null; progress: Record<string, Progress>; onClose: () => void; onChanged: () => void; opener: HTMLElement | null }

const link = (which: string) => (e: React.MouseEvent) => { e.preventDefault(); void call('open_link', { which }) }

export function preparation(entries: NetEntry[], nets: NetState) {
  const human = entries.find(e => e.name === nets.human), standard = entries.find(e => e.key === 'balanced')
  return [!nets.active ? standard : undefined, human].filter((e): e is NetEntry =>
    !!e && !nets.installed.some(i => i.name === e.name && i.complete))
}

export function Networks({ nets, progress, onClose, onChanged, opener }: Props) {
  const [entries, setEntries] = useState<NetEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!inTauri()) return setError(t.managerInAppOnly)
    void call<NetEntry[]>('networks_presets').then(list => setEntries(current => current ?? list), () => {})
    call<{ entries: NetEntry[]; error: unknown }>('networks_catalog')
      .then(r => { setEntries(r.entries); setError(r.error ? failureText(r.error) : null) }, e => setError(failureText(e)))
  }, [])
  const [preparing, setPreparing] = useState(false)
  const needed = !isMobile && entries && nets ? preparation(entries, nets) : []
  const busy = needed.some(e => nets?.downloading.includes(e.name) || ['downloading', 'verifying'].includes(progress[e.name]?.state))
  const prepare = async () => {
    setPreparing(true)
    try { for (const e of needed) await call('network_download', { name: e.name }) }
    catch (e) { setError(failureText(e)) }
    finally { onChanged(); setPreparing(false) }
  }
  const top = Math.max(0, ...(entries ?? []).map(e => e.elo ?? 0))

  return (
    <Sheet title={t.networks} onClose={onClose} opener={opener}>
      <p className="quiet">{t.humanRequired}</p>
      {needed.length > 0 && <div className="opts">
        <button className="btn accent" disabled={busy || preparing} onClick={prepare}>
          {lang === 'fr' ? 'Préparer le jeu hors ligne' : 'Prepare offline play'} · {t.mb(needed.reduce((n, e) => n + e.bytes, 0))}
        </button>
        <p className="quiet">{needed.map(e => pick(t.labels, e.key) ?? e.name).join(' + ')}</p>
      </div>}
      {error && <p className="note">{error}</p>}
      {!entries && !error && <p className="quiet">{t.loading}</p>}
      {entries && (['recommended', 'current'] as const).map(id => {
        const list = entries.filter(e => e.section === id)
        return list.length > 0 && (
          <section key={id}>
            <div className="lab"><span>{t.sections[id]}</span><span /></div>
            {list.map(e => <Row key={e.key} e={e} top={top} nets={nets} p={progress[e.name]} onChanged={onChanged} />)}
          </section>
        )
      })}
      <footer className="foot credits">
        <a href="#" onClick={link('katago')}>{t.creditsKataGo}</a> {t.creditsMid} <a href="#" onClick={link('license')}>{t.creditsLicense}</a>
      </footer>
    </Sheet>
  )
}

function Row({ e, top, nets, p, onChanged }: { e: NetEntry; top: number; nets: NetState | null; p?: Progress; onChanged: () => void }) {
  const [err, setErr] = useState<string | null>(null)
  const [check, setCheck] = useState<'idle' | 'checking' | 'valid' | 'invalid'>('idle')
  const fr = lang === 'fr'
  const verify = async () => {
    setCheck('checking'); setErr(null)
    try { await call('network_verify', { name: e.name }); setCheck('valid') }
    catch (e) { setCheck('invalid'); setErr(failureText(e)) }
  }
  useEffect(() => { setCheck('idle'); setErr(null) }, [e.name, p?.state])
  const inst = nets?.installed.find(i => i.name === e.name)
  const human = e.name === nets?.human
  const busy = p ? p.state === 'downloading' || p.state === 'verifying' : !!nets?.downloading.includes(e.name)
  const act = (cmd: string) => { setErr(null); call(cmd, { name: e.name }).then(onChanged, x => setErr(failureText(x))) }
  const pct = (n: number, d: number) => Math.floor((100 * n) / Math.max(1, d))
  const rating = e.elo == null || e.evaluating ? null : Math.round(e.elo) // a fresh net's Elo is noise until it has rating games
  const strength = rating == null ? 0 : Math.max(0.06, Math.min(1, (rating - (top - 1000)) / 1000))

  let status: string
  if (p?.state === 'verifying') status = t.verifying
  else if (busy && p) status = t.progress(pct(p.received, p.total), t.mb(p.received), t.mb(p.total))
  else if (busy) status = t.downloadingNow
  else if (check === 'checking') status = t.verifying
  else if (check === 'valid') status = fr ? 'Intégrité vérifiée' : 'Integrity verified'
  else if (inst?.complete) status = t.installed
  else if (inst) status = t.interruptedAt(pct(inst.bytes, e.bytes))
  else status = '' // the size is on the details line
  const message = err ?? (p?.state === 'error' && p.error ? failureText(p.error) : null)

  return (
    <div className={`net${inst?.complete ? ' on' : ''}`}>
      <div className="net-head">
        <span className="net-name">{pick(t.labels, e.key) ?? e.key}</span>
        <span role="status" className={`net-status${message ? ' err' : ''}`}>{message ? t.error : status}</span>
      </div>
      <div className="net-tech" title={e.name}>{e.name}</div>
      {pick(t.notes, e.key) && <div className="net-meta">{pick(t.notes, e.key)}</div>}
      <div className="net-meta">
        {human ? <span>{t.imitates}</span> : (
          <>
            <span className="meter" title={rating == null ? t.notRatedYet : t.elo(rating)}><i style={{ width: `${strength * 100}%` }} /></span>
            <span>{e.evaluating ? t.evaluating : rating == null ? t.unrated : t.elo(rating)}{e.games != null && ` · ${t.games(e.games)}`}</span>
          </>
        )}
        <span className="dim">{t.mb(e.bytes)} · {t.month(e.createdAt)}</span>
      </div>
      {busy && p && <div className="bar" role="progressbar" aria-valuenow={pct(p.received, p.total)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct(p.received, p.total)}%` }} /></div>}
      {message && <p className="net-err">{message}</p>}
      <div className="net-acts">
        {busy ? <button className="link" onClick={() => act('network_cancel')} disabled={p?.state === 'verifying'}>{t.cancel}</button>
          : inst?.complete ? <>
            {!human && (
              <label className="use">
                <input type="radio" name="active-net" checked={nets?.active === e.name} onChange={() => act('network_set_active')} />
                {t.useForAnalysis}
              </label>
            )}
            {check === 'invalid'
              ? <button className="link accent" onClick={() => act('network_download')}>{fr ? 'Réparer' : 'Repair'} · {t.mb(e.bytes)}</button>
              : <button className="link" disabled={check === 'checking'} onClick={verify}>{fr ? 'Vérifier' : 'Verify'}</button>}
            <button className="link" disabled={check === 'checking'} onClick={() => act('network_delete')}>{t.remove}</button>
          </>
          : <button className="link accent" onClick={() => act('network_download')}>{inst ? (fr ? 'Reprendre ou réparer' : 'Resume or repair') : t.download}</button>}
      </div>
    </div>
  )
}
