import { beforeEach, describe, expect, it, vi } from 'vitest'

const bridge = vi.hoisted(() => ({ calls: [] as [string, unknown][], reply: null as unknown, listener: null as ((s: RemoteState) => void) | null }))
vi.mock('./katago', () => ({
  inTauri: () => true,
  on: async (_event: string, cb: (s: RemoteState) => void) => { bridge.listener = cb; return () => { bridge.listener = null } },
  call: async (cmd: string, args?: unknown) => { bridge.calls.push([cmd, args]); return bridge.reply },
}))

import { REMOTE_URL_PLACEHOLDER, comparisonNetwork, engineAvailability, usableNetworks, settingsEngineLine, remoteSuffix, linkNotice, loadRemote, observeRemote, remoteHost, saveRemote, urlProblem, type RemoteLink, type RemoteState } from './remoteEngine'
import { remoteLine } from './RemoteEngineRows'
import { dicts } from './i18n'
import { countingMethod } from './scoring'

describe('the remote engine setting', () => {
  beforeEach(() => { bridge.calls = [] })

  it('allows remote comparisons with damaged local models and keeps the repair inventory intact', () => {
    const inventory = { active: 'main', activeKey: null, human: 'human', installed: [{ name: 'human', complete: true, bytes: 1 }], downloading: [] }
    const remote: RemoteState = { enabled: true, url: '', link: { state: 'connected', url: '', server: { model: 'server-model', human: false } } }
    const usable = usableNetworks(inventory, new Set(['main', 'human']))
    expect(engineAvailability(usable, remote)).toEqual({ canAnalyze: true, canPlayAI: false })
    expect(comparisonNetwork(usable, null, dicts.en)).toBeNull()
    expect(comparisonNetwork(usable, remote, dicts.en)).toBe(`${dicts.en.remoteEngine} (server-model)`)
    expect(comparisonNetwork(inventory, remote, dicts.en)).toContain(' / main')
    expect(inventory.installed).toHaveLength(1)
  })

  it('is read from and saved to the Rust side, the address trimmed', async () => {
    bridge.reply = { enabled: false, url: '', link: { state: 'off' } }
    expect(await loadRemote()).toEqual(bridge.reply)
    await saveRemote(true, '  wss://katago.example.org ')
    expect(bridge.calls).toEqual([['engine_remote', undefined], ['engine_remote_set', { enabled: true, url: 'wss://katago.example.org' }]])
  })

  it('keeps an event received during the initial read, and ignores events after cleanup', async () => {
    let finish!: (s: RemoteState) => void
    bridge.reply = new Promise<RemoteState>(resolve => { finish = resolve })
    const update = vi.fn(), notice = vi.fn()
    const stop = observeRemote(update, notice)
    await vi.waitFor(() => expect(bridge.calls).toHaveLength(1))
    const state: RemoteState = { enabled: true, url: 'ws://host', link: { state: 'fallback', url: 'ws://host', error: { code: 'remote_lost' } } }
    bridge.listener!(state)
    finish({ enabled: false, url: '', link: { state: 'off' } })
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(update.mock.calls).toEqual([[state]])
    expect(notice.mock.calls).toEqual([['fallback', 'host']])
    stop()
    bridge.listener?.(state)
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('has no default server, only an example address that would be valid', () => {
    expect(REMOTE_URL_PLACEHOLDER).toBe('ws://katago-server.local:8050')
    expect(urlProblem(REMOTE_URL_PLACEHOLDER)).toBeNull()
  })

  it('checks addresses like Rust does', () => {
    for (const ok of ['ws://192.0.2.10:8050', 'WS://host', ' ws://[::1]:8050/ ', 'wss://katago.example.org', 'WSS://host:8443/ws']) expect(urlProblem(ok), ok).toBeNull()
    for (const bad of ['', 'http://host', 'https://host', 'host:8050', 'ws://', 'wss://', 'ééé', 'ws://host:65536', 'ws://host/#section', 'ws://user:pass@host']) expect(urlProblem(bad), bad).toBe('remote_url_invalid')
  })

  it('shows the host, or the text as typed', () => {
    expect(remoteHost('ws://katago-server.local:8050')).toBe('katago-server.local:8050')
    expect(remoteHost(' ws://h ')).toBe('h')
    expect(remoteHost('not a url')).toBe('not a url')
  })
})

describe('which engine answers', () => {
  const url = 'ws://gpu.local:8050'
  const connecting: RemoteLink = { state: 'connecting', url }, connected: RemoteLink = { state: 'connected', url }
  const fallback: RemoteLink = { state: 'fallback', url, error: { code: 'remote_lost', detail: 'closed' } }

  it('says so once when the remote goes, and when it comes back', () => {
    // [link, notice] in order: a first attempt that works, a drop, background retries that fail, a retry that works
    const seq: [RemoteLink, string | null][] = [[connecting, null], [connected, null], [fallback, 'fallback'], [connecting, null], [fallback, null],
      [connecting, null], [connected, 'reconnected'], [{ state: 'off' }, null], [connecting, null], [fallback, 'fallback']]
    let settled: RemoteLink['state'] | null = null
    for (const [link, want] of seq) {
      expect(linkNotice(settled, link)).toBe(want)
      if (link.state !== 'connecting') settled = link.state
    }
  })

  it('an unreachable server at launch is a fallback notice too', () => {
    expect(linkNotice(null, { ...fallback, error: { code: 'remote_unreachable' } })).toBe('fallback')
  })

  it('says what to do about an untrusted certificate, in both languages', () => {
    const tls: RemoteLink = { state: 'fallback', url: 'wss://katago.example.org', error: { code: 'remote_tls_cert', detail: 'invalid peer certificate: UnknownIssuer' } }
    expect(remoteLine(tls, dicts.en)).toContain('certificate isn’t trusted by this device. Give the server a certificate from a trusted authority')
    expect(remoteLine(tls, dicts.en)).toContain('TLS proxy')
    expect(remoteLine(tls, dicts.fr)).toContain('certificat d’une autorité reconnue')
  })

  it('uses the available metadata even when the server only reports one field', () => {
    expect(remoteLine(connected, dicts.en)).toBe('Connected')
    expect(remoteLine({ ...connected, server: { version: '1.18.2' } }, dicts.en)).toBe('Connected · KataGo 1.18.2')
    expect(remoteLine({ ...connected, server: { backend: 'CUDA FP16' } }, dicts.fr)).toBe('Connecté · CUDA FP16')
  })
})

describe('engine availability', () => {
  const url = 'ws://host'
  const connected = (human?: boolean): RemoteState => ({ enabled: true, url, link: { state: 'connected', url, server: { human } } })
  const local = { active: 'main', activeKey: null, human: 'human', installed: [{ name: 'human', bytes: 1, complete: true }], downloading: [] }

  it('offers analysis and human play with only a remote, according to its advertised models', () => {
    expect(engineAvailability(null, connected(true))).toEqual({ canAnalyze: true, canPlayAI: true })
    expect(engineAvailability(null, connected())).toEqual({ canAnalyze: true, canPlayAI: true })
    expect(engineAvailability(null, connected(false))).toEqual({ canAnalyze: true, canPlayAI: false })
    expect(engineAvailability(null, { enabled: true, url, link: { state: 'fallback', url, error: { code: 'remote_lost' } } }))
      .toEqual({ canAnalyze: false, canPlayAI: false })
  })

  it('keeps confirmed capabilities through brief reconnects and expires them once per outage', () => {
    vi.useFakeTimers()
    const update = vi.fn<(s: RemoteState) => void>()
    const stop = observeRemote(update, () => {})
    const emit = (s: RemoteState) => bridge.listener!(s)
    const current = () => engineAvailability(null, update.mock.lastCall![0])
    const down: RemoteState = { enabled: true, url, link: { state: 'fallback', url, error: { code: 'remote_lost' } } }
    try {
      emit(connected(false))
      emit(down)
      expect(current()).toEqual({ canAnalyze: true, canPlayAI: false })
      vi.advanceTimersByTime(20_000)
      emit({ ...down, link: { state: 'connecting', url } })
      emit(down)
      vi.advanceTimersByTime(10_000)
      expect(current()).toEqual({ canAnalyze: false, canPlayAI: false })
      emit(connected(true))
      emit(down)
      expect(current().canPlayAI).toBe(true)
      emit({ ...down, url: 'wss://another.invalid', link: { state: 'connecting', url: 'wss://another.invalid' } })
      expect(current().canPlayAI).toBe(false)
      emit(connected(true))
      emit(down)
      emit(connected(true))
      vi.advanceTimersByTime(30_000)
      expect(current().canPlayAI).toBe(true)
    } finally { stop(); vi.useRealTimers() }
  })

  it('allows a manual count after two passes once the remote-only grace period expires', () => {
    vi.useFakeTimers()
    const count = vi.fn()
    const stop = observeRemote(state => {
      const { canAnalyze } = engineAvailability(null, state)
      count(countingMethod(canAnalyze, state.link.state !== 'connected'))
    }, () => {})
    const down: RemoteState = { enabled: true, url, link: { state: 'fallback', url, error: { code: 'remote_lost' } } }
    try {
      bridge.listener!(down)
      expect(count).toHaveBeenLastCalledWith('manual') // offline at launch
      bridge.listener!(connected(true))
      expect(count).toHaveBeenLastCalledWith('estimate')
      bridge.listener!(down)
      expect(count).toHaveBeenLastCalledWith('wait')
      vi.advanceTimersByTime(30_000)
      expect(count).toHaveBeenLastCalledWith('manual')
    } finally { stop(); vi.useRealTimers() }
  })

  it('keeps local human fallback available only with both local models', () => {
    expect(engineAvailability(local, connected(false)).canPlayAI).toBe(true)
    expect(engineAvailability({ ...local, active: null }, connected(false)).canPlayAI).toBe(false)
    expect(engineAvailability(local, null)).toEqual({ canAnalyze: true, canPlayAI: true })
  })
})

describe('Settings’ engine line', () => {
  const url = 'ws://katago-server.local:8050'
  const line = (state: RemoteState | null, d = dicts.en) => ['Engine ready · Balanced', remoteSuffix(state, d)].filter(Boolean).join(' · ')

  it('stays as it was without a remote engine enabled with an address', () => {
    expect(line(null)).toBe('Engine ready · Balanced')
    expect(line({ enabled: false, url, link: { state: 'off' } })).toBe('Engine ready · Balanced')
    expect(line({ enabled: true, url: '  ', link: { state: 'off' } })).toBe('Engine ready · Balanced')
  })

  it.each(['en', 'fr'] as const)('describes a remote-only engine and shows the local network hint on loss (%s)', lang => {
    const d = dicts[lang]
    const up: RemoteState = { enabled: true, url, link: { state: 'connected', url } }
    const down: RemoteState = { ...up, link: { state: 'fallback', url, error: { code: 'remote_lost' } } }
    expect(settingsEngineLine(d.noAnalysisNet, up, null, d)).toBe(d.remoteShort.connected)
    expect(settingsEngineLine(d.noAnalysisNet, up, true, d)).toBe(`${d.remoteOnly} · ${d.remoteShort.connected}`)
    expect(settingsEngineLine(d.noAnalysisNet, down, true, d)).toBe(`${d.noAnalysisNet} · ${d.remoteDown}`)
    expect(settingsEngineLine(d.engineReady, down, false, d)).toBe(`${d.engineReady} · ${d.remoteShort.fallback}`)
  })

  it('says briefly how the remote engine is doing, without the model', () => {
    const server = { model: 'kata1-b18c384nbt', version: '1.18.2' }
    expect(line({ enabled: true, url, link: { state: 'connected', url, server } })).toBe('Engine ready · Balanced · Remote: connected')
    expect(line({ enabled: true, url, link: { state: 'connecting', url } })).toBe('Engine ready · Balanced · Remote: connecting…')
    const down: RemoteState = { enabled: true, url, link: { state: 'fallback', url, error: { code: 'remote_unreachable' } } }
    expect(line(down)).toBe('Engine ready · Balanced · Remote: not connected, using this device')
    expect(line(down, dicts.fr)).toBe('Engine ready · Balanced · Distant : non connecté, moteur de cet appareil')
  })
})
