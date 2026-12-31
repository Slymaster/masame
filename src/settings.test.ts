import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadSettings } from './App'

const saved = (s: object | null) => vi.stubGlobal('localStorage', { getItem: () => s && JSON.stringify(s), setItem() {} })

describe('the bot resignation setting', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it('defaults to off in a fresh profile', () => {
    saved(null)
    expect(loadSettings().botResign).toBe(false)
  })
  it.each([{}, { botResign: true }, { botResign: false }])('migrates older profiles once: %j', old => {
    const otherSettings = { lang: 'fr', langChosen: true, renderer: '2d', coords: false }
    saved({ ...otherSettings, ...old })
    const migrated = loadSettings()
    expect(migrated).toMatchObject({ ...otherSettings, botResign: false })

    saved({ ...migrated, botResign: true })
    const restarted = loadSettings()
    expect(restarted.botResign).toBe(true)
    saved(restarted)
    expect(loadSettings()).toMatchObject({ ...otherSettings, botResign: true })

    saved({ ...restarted, botResign: false })
    expect(loadSettings().botResign).toBe(false)
  })
})

describe('the board coordinates setting', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it('defaults to visible in a new or existing profile without the preference', () => {
    for (const s of [null, { camera: 'contemplation', lang: 'fr' }]) {
      saved(s); expect(loadSettings().coords).toBe(true)
    }
  })
  it('restores either saved choice without changing the other preferences', () => {
    for (const coords of [false, true]) {
      saved({ coords, renderer: '2d', lang: 'fr', langChosen: true, camera: 'contemplation' })
      expect(loadSettings()).toMatchObject({ coords, renderer: '2d', lang: 'fr', camera: 'contemplation' })
    }
  })
  it('ignores malformed coordinate values', () => {
    for (const coords of [null, 0, 1, 'false', [], {}]) {
      saved({ coords }); expect(loadSettings().coords).toBe(true)
    }
  })
  it('keeps the default when storage is corrupt or unavailable', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{' })
    expect(loadSettings().coords).toBe(true)
    vi.stubGlobal('localStorage', { getItem() { throw new Error('unavailable') } })
    expect(loadSettings().coords).toBe(true)
  })
})

describe('the opponent’s hand setting', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it('is on in a fresh profile', () => { saved(null); expect(loadSettings().opponentHand).toBe(true) })
  it('is on for settings saved before the option existed', () => { saved({ camera: 'contemplation' }); expect(loadSettings().opponentHand).toBe(true) })
  it('stays off once switched off, on once switched on', () => {
    saved({ opponentHand: false }); expect(loadSettings().opponentHand).toBe(false)
    saved({ opponentHand: true }); expect(loadSettings().opponentHand).toBe(true)
  })
})

describe('themes and the studio', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it.each([null, {}])('opens the original 2D kaya board for two local players on first launch (%j)', empty => {
    saved(empty)
    expect(loadSettings()).toMatchObject({
      theme: 'auto', themeBoard: false, renderer: '2d', wood: 'kaya', stones: 'japonaise',
      opponent: 'human', clock: 'off', panelHidden: false, coords: true,
    })
  })

  it('preserves the original scene selection for older profiles', () => {
    saved({ renderer: '3d', lang: 'fr' })
    expect(loadSettings()).toMatchObject({ theme: 'auto', themeBoard: false, renderer: '3d' })
  })

  it.each(['human', 'ai', 'ogs'])('keeps the saved opponent %s, board and language', opponent => {
    const old = { opponent, theme: 'celadon', themeBoard: true, renderer: '3d', lang: 'fr', langChosen: true, coords: false }
    saved(old)
    expect(loadSettings()).toMatchObject(old)
  })

  it.each(['celadon', 'indigo', 'washi', 'laque', 'brume', 'prune'])('round-trips %s through a portable profile', async theme => {
    const { portableStores } = await import('./profile')
    for (const themeBoard of [true, false]) {
      const prefs = { theme, themeBoard, renderer: '3d', coords: false }
      const backup = portableStores({ getItem: key => key === 'baduk.settings' ? JSON.stringify(prefs) : null })
      saved(JSON.parse(backup['baduk.settings']))
      expect(loadSettings()).toMatchObject(prefs)
    }
  })

  it('avoids forcing a board when a theme or a flag is invalid', () => {
    for (const theme of ['auto', 'invalid', 42, ['indigo'], {}]) {
      saved({ theme, themeBoard: true })
      expect(loadSettings()).toMatchObject({ theme: 'auto', themeBoard: false })
    }
    saved({ theme: 'prune', themeBoard: 'false' })
    expect(loadSettings()).toMatchObject({ theme: 'prune', themeBoard: false })
  })
})
