// The remote KataGo engine (src-tauri/src/remote.rs): its setting (saved by Rust in settings.json, beside the engine's
// other settings) and which engine answers. Analysis queries need nothing from here: engine_analyze picks the engine.
import { useEffect, useEffectEvent, useState } from 'react'
import { call, inTauri, on, type Failure, type NetState } from './katago'
import type { Dict } from './i18n'

/** An example address, shown in the empty field (there is no default server). */
export const REMOTE_URL_PLACEHOLDER = 'ws://katago-server.local:8050'

/** What the server runs, as far as it says (its /health page, or KataGo's query_models): the server picks its networks.
 *  human: a human SL model is loaded (the AI opponent and the rank estimate need it); absent while unknown. */
export interface RemoteServer { version?: string; model?: string; backend?: string; human?: boolean }
/** off: local only · connecting · connected: the remote answers · fallback: the local engine answers (`error` says why). */
export type RemoteLink = { state: 'off' } | { state: 'connecting'; url: string } | { state: 'connected'; url: string; server?: RemoteServer }
  | { state: 'fallback'; url: string; error: Failure }
export interface RemoteState { enabled: boolean; url: string; link: RemoteLink; recent?: Extract<RemoteLink, { state: 'connected' }> }

export const loadRemote = () => call<RemoteState>('engine_remote')
/** Rust refuses (with a Failure) a URL it cannot open when enabling; nothing is saved then. */
export const saveRemote = (enabled: boolean, url: string) => call<void>('engine_remote_set', { enabled, url: url.trim() })

/** The server's host:port for display, or the text as typed when it isn't a URL. */
export function remoteHost(url: string): string {
  try { return new URL(url.trim()).host || url.trim() } catch { return url.trim() }
}

/** The same checks as the Rust client (ws:// or wss:// with a host), for feedback at once: a Failure code, or null. */
export function urlProblem(url: string): 'remote_url_invalid' | null {
  const u = url.trim()
  if (!/^wss?:\/\//i.test(u)) return 'remote_url_invalid'
  try {
    const parsed = new URL(u)
    if (parsed.hostname && !parsed.username && !parsed.password && !u.includes('#')) return null
  } catch { /* invalid address */ }
  return 'remote_url_invalid'
}

/** Settings' engine line gets this short addition only while a remote engine is enabled with an address. */
export function remoteSuffix(s: RemoteState | null, d: Dict): string | null {
  if (!s?.enabled || !s.url.trim() || s.link.state === 'off') return null
  return d.remoteShort[s.link.state]
}

export function settingsEngineLine(local: string, remote: RemoteState | null, noLocal: boolean | null, d: Dict) {
  const suffix = remoteSuffix(remote, d)
  if (!suffix || !remote) return local
  if (noLocal === null) return remote.link.state === 'fallback' ? d.remoteDown : suffix
  if (noLocal && remote.link.state === 'connected') return `${d.remoteOnly} · ${suffix}`
  if (noLocal && remote.link.state === 'fallback') return `${d.noAnalysisNet} · ${d.remoteDown}`
  return `${noLocal ? d.noAnalysisNet : local} · ${suffix}`
}

/** Keep failed model checks out of engine selection while the manager still lists those files for repair. */
export function usableNetworks(nets: NetState | null, damaged: ReadonlySet<string>): NetState | null {
  if (!nets || !damaged.size) return nets
  return { ...nets, active: nets.active && !damaged.has(nets.active) ? nets.active : null,
    installed: nets.installed.filter(i => !damaged.has(i.name)) }
}

/** Compare runs several queries. With local fallback, either engine may have answered them. */
export function comparisonNetwork(nets: NetState | null, remote: RemoteState | null, d: Dict) {
  const local = nets?.active
  if (remote?.link.state !== 'connected') return local ?? null
  const model = remote.link.server?.model
  return [model ? `${d.remoteEngine} (${model})` : d.remoteEngine, local].filter(Boolean).join(' / ')
}

/** Each query needs a suitable model on one engine. A remote with unknown human support is tried once. */
export function engineAvailability(nets: NetState | null, remote: RemoteState | null) {
  const link = remote?.link
  const available = link?.state === 'connected' ? link : remote?.recent
  const local = !!nets?.active
  return {
    canAnalyze: !!available || local,
    canPlayAI: (!!available && available.server?.human !== false) || (local && nets.installed.some(i => i.complete && i.name === nets.human)),
  }
}

export type Notice = 'fallback' | 'reconnected'
/** Settled = the last state other than connecting. A notice when the answering engine changes: the remote is lost or
 *  could not be reached (once, not at each background retry), or it is back after a fallback. */
export function linkNotice(settled: RemoteLink['state'] | null, next: RemoteLink): Notice | null {
  if (next.state === 'fallback') return settled === 'fallback' ? null : 'fallback'
  if (next.state === 'connected') return settled === 'fallback' ? 'reconnected' : null
  return null
}

/** Subscribe before reading. A complete event can initialize the sheet even if the initial read is still pending. */
export function observeRemote(update: (state: RemoteState) => void, notice: (n: Notice, host: string) => void) {
  let live = true, received = false
  let settled: RemoteLink['state'] | null = null
  let recent: RemoteState['recent']
  let latest: RemoteState
  let timer: ReturnType<typeof setTimeout> | undefined
  const accept = (state: RemoteState) => {
    if (!live) return
    const link = state.link
    const n = linkNotice(settled, link)
    if (link.state !== 'connecting') settled = link.state
    latest = state
    if (link.state === 'connected' || !state.enabled || recent?.url !== state.url) {
      clearTimeout(timer)
      timer = undefined
      recent = link.state === 'connected' ? link : undefined
    } else if (recent && timer === undefined) {
      // One grace period from the drop, long enough for the first retry. Failed handshakes never extend it.
      timer = setTimeout(() => { recent = undefined; timer = undefined; update(latest) }, 30_000)
    }
    update(recent && link.state !== 'connected' ? { ...state, recent } : state)
    if (n && link.state !== 'off') notice(n, remoteHost(link.url))
  }
  const off = on<RemoteState>('engine-remote', state => { received = true; accept(state) })
  off.then(async () => {
    if (!live || received) return
    const initial = await loadRemote()
    if (!received) accept(initial)
  }).catch(() => {})
  return () => { live = false; clearTimeout(timer); off.then(unlisten => unlisten(), () => {}) }
}

export function useRemoteEngine(notice: (n: Notice, host: string) => void) {
  const [state, setState] = useState<RemoteState | null>(null)
  const notify = useEffectEvent(notice)
  useEffect(() => { if (inTauri()) return observeRemote(setState, notify) }, [])
  return state
}
