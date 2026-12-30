// Settings › App › Engine: the remote KataGo switch, its server address and which engine answers.
import { useEffect, useState } from 'react'
import { failureText, t, type Msg } from './i18n'
import type { NetState } from './katago'
import { Switch } from './Switch'
import { REMOTE_URL_PLACEHOLDER, saveRemote, urlProblem, type RemoteLink, type RemoteState } from './remoteEngine'

/** The status line: null when the remote engine is off. */
export function remoteLine(link: RemoteLink, d = t, nets: NetState | null = null): string | null {
  switch (link.state) {
    case 'off': return null
    case 'connecting': return d.remoteConnecting
    case 'connected': {
      const server = link.server
      return [d.remoteConnected, server?.model, server?.version && `KataGo ${server.version}`, server?.backend, server?.human === false && (nets?.active && nets.installed.some(n => n.name === nets.human && n.complete) ? d.remoteNoHuman : d.remoteNoHumanModel)]
        .filter(Boolean).join(' · ')
    }
    case 'fallback': return nets?.active ? d.remoteFallback(failureText(link.error, d)) : failureText(link.error, d)
  }
}

export function RemoteEngineRows({ state, nets }: { state: RemoteState; nets: NetState | null }) {
  const [url, setUrl] = useState(state.url)
  const [err, setErr] = useState<Msg | null>(null)
  useEffect(() => setUrl(state.url), [state.url])
  const apply = (enabled: boolean) => {
    const bad = enabled ? urlProblem(url) : null
    if (bad) { setErr(() => (d: typeof t) => failureText({ code: bad }, d)); return }
    setErr(null)
    saveRemote(enabled, url).catch(e => setErr(() => (d: typeof t) => failureText(e, d)))
  }
  const line = remoteLine(state.link, t, nets)
  return <section className="remote-engine">
    <Switch label={t.remoteEngine} title={t.remoteEngineHint} on={state.enabled} toggle={() => apply(!state.enabled)} />
    <form className="row remote-url" style={{ cursor: 'default' }} onSubmit={e => { e.preventDefault(); apply(state.enabled) }}>
      <input className="ogs-input" type="text" value={url} onChange={e => { setUrl(e.target.value); setErr(null) }} placeholder={REMOTE_URL_PLACEHOLDER}
        aria-label={t.remoteUrl} aria-invalid={!!err} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
      <button className="link" type="submit" disabled={url.trim() === state.url && state.link.state !== 'fallback'}>{t.remoteSave}</button>
    </form>
    {(err || line) && <p className={`engine${err || state.link.state === 'fallback' ? ' err' : ''}`} aria-live="polite">{err ? err(t) : line}</p>}
  </section>
}
