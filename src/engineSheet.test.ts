// The Engine sheet (Settings › Engine › Settings…): the remote engine first, then the networks under their own title.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Networks } from './Networks'
import { dicts, setLang } from './i18n'
import type { NetState } from './katago'
import type { RemoteLink, RemoteState } from './remoteEngine'

const url = 'wss://example.invalid/analysis'
const server = { model: 'kata1-b18', version: '1.18.2', backend: 'CUDA FP16', human: true }
const local: NetState = { active: 'main', activeKey: null, human: 'human', installed: [{ name: 'human', bytes: 1, complete: true }], downloading: [] }
const sheet = (state: RemoteState | null, nets: NetState | null = local) => renderToStaticMarkup(createElement(Networks, {
  nets, progress: {}, onClose() {}, onChanged() {}, opener: null,
  remote: state, damaged: new Set<string>(), checkedModel() {}, scanError: null,
}))
const text = (html: string) => html.replace(/<[^>]+>/g, '\n').split('\n').map(s => s.trim()).filter(Boolean)

describe('the Engine sheet', () => {
  beforeEach(() => vi.stubGlobal('window', {}))
  afterEach(() => { vi.unstubAllGlobals(); setLang('en') })

  describe.each(['en', 'fr'] as const)('%s', lang => {
    const d = dicts[lang]
    const connected = lang === 'en' ? 'Connected' : 'Connecté'
    const details = 'kata1-b18 · KataGo 1.18.2 · CUDA FP16'
    const states: [string, RemoteLink, string | null][] = [
      ['off', { state: 'off' }, null],
      ['connecting', { state: 'connecting', url }, lang === 'en' ? 'Connecting…' : 'Connexion…'],
      ['connected', { state: 'connected', url, server }, `${connected} · ${details}`],
      ['connected without human SL', { state: 'connected', url, server: { ...server, human: false } }, `${connected} · ${details} · ${d.remoteNoHuman}`],
      ['fallback', { state: 'fallback', url, error: { code: 'remote_lost' } }, lang === 'en'
        ? 'Using this device’s engine. The connection to the remote engine was lost.'
        : 'Le moteur de cet appareil prend le relais. La connexion au moteur distant a été perdue.'],
    ]
    it('offers local networks for offline use when only the remote can answer', () => {
      setLang(lang)
      const empty = { ...local, active: null, installed: [] }
      const connected = text(sheet({ enabled: true, url, link: { state: 'connected', url, server: { ...server, human: false } } }, empty))
      expect(connected).toContain(d.localNetworksHelp)
      expect(connected.some(l => l.endsWith(d.remoteNoHumanModel))).toBe(true)
      const fallback = text(sheet({ enabled: true, url, link: { state: 'fallback', url, error: { code: 'remote_lost' } } }, empty))
      expect(fallback).toContain(d.failures.remote_lost)
      expect(fallback).toContain(d.localNetworksHelp)
      expect(fallback).not.toContain(d.networksLocalOnly)
    })
    it.each(states)('shows each remote detail once when %s', (_name, link, status) => {
      setLang(lang)
      const html = sheet({ enabled: link.state !== 'off', url, link })
      expect(html).toContain(`value="${url}"`)
      expect(html.split('example.invalid')).toHaveLength(2)
      const lines = text(html)
      const note = lang === 'en' ? 'These networks are for the engine on this device.' : 'Ces réseaux sont ceux du moteur de cet appareil.'
      expect(lines.slice(0, lines.indexOf(d.loading) + 1)).toEqual([
        d.engine, '×', d.remoteEngine, d.remoteSave, ...(status ? [status] : []), d.networks, ...(status ? [note] : []), d.loading,
      ])
    })
    it.each(states)('puts the install guidance directly under Networks with no local networks when %s', (_name, link) => {
      setLang(lang)
      const enabled = link.state !== 'off'
      const lines = text(sheet({ enabled, url, link }, { ...local, active: null, installed: [] }))
      expect(lines.slice(lines.indexOf(d.networks), lines.indexOf(d.loading) + 1)).toEqual([
        d.networks, ...(enabled ? [d.localNetworksHelp] : []), d.loading,
      ])
      expect(lines).not.toContain(d.networksLocalOnly)
    })
  })

  it('still shows the networks outside the app, without the remote engine', () => {
    setLang('fr')
    const lines = text(sheet(null))
    expect(lines.slice(0, 3)).toEqual(['Moteur', '×', 'Réseaux'])
    expect(lines).toContain(dicts.fr.loading)
    expect(lines.some(l => l.startsWith('Moteur distant'))).toBe(false)
  })

  it('is opened from Settings › Engine by “Settings…”', () => {
    expect([dicts.en.networksBtn, dicts.fr.networksBtn]).toEqual(['Settings…', 'Réglages…'])
  })

  it('keeps first-game setup focused on the local models', () => {
    const html = renderToStaticMarkup(createElement(Networks, {
      nets: local, progress: {}, onClose() {}, onChanged() {}, opener: null, damaged: new Set<string>(), checkedModel() {}, scanError: null,
      game: { size: 9, configure() {} }, remote: { enabled: true, url, link: { state: 'connected', url, server } },
    }))
    expect(text(html)[0]).toBe('Play against AI')
    expect(html).not.toContain(dicts.en.remoteEngine)
  })
})
