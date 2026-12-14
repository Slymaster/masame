import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadSettings } from './App'
import { portableStores } from './profile'
import { dims, FOV, HOME, orbitEye, qualityLadder, seatHeight } from './board3d/logic'

vi.mock('./platform', async importOriginal => ({
  ...await importOriginal<typeof import('./platform')>(), isMobile: true, isMac: false,
}))

describe('phone rendering preferences', () => {
  afterEach(() => vi.unstubAllGlobals())
  const load = (saved: object | null) => {
    vi.stubGlobal('localStorage', { getItem: () => saved && JSON.stringify(saved) })
    return loadSettings()
  }
  it('starts in 2D, including profiles that silently saved the desktop WebGL default', () => {
    expect(load(null).renderer).toBe('2d')
    const old = { lang: 'fr', langChosen: true, renderer: '3d', wood: 'katsura', camera: 'contemplation' }
    expect(load(old)).toMatchObject({ ...old, renderer: '2d' })
    expect(load({ ...old, mobileRendererChosen: 'true' }).renderer).toBe('2d')
  })
  it('honours an explicit choice on subsequent starts and rejects invalid values', () => {
    for (const renderer of ['2d', '3d']) {
      const saved = { mobileRendererChosen: true, renderer, decor: 'neige', coords: false }
      expect(load(load(saved))).toMatchObject(saved)
    }
    expect(load({ mobileRendererChosen: true, renderer: 'unknown' }).renderer).toBe('2d')
  })
})

describe('phone GPU budget and framing', () => {
  it('caps the first allocation and retains a static scene on both lower levels', () => {
    const q = qualityLadder(3, true)
    expect(q.map(l => [l.dpr, l.shadow, l.msaa, l.fx, l.post])).toEqual([
      [2, 2048, 2, 2, true], [1.5, 1024, 0, 1, false], [1, 512, 0, 1, false],
    ])
    expect(q.some(l => l.kaya4k)).toBe(false)
    expect(qualityLadder(1, true).every(l => l.dpr === 1)).toBe(true)
    expect(qualityLadder(3)[0]).toMatchObject({ dpr: 3, kaya4k: true, shadow: 4096 })
  })

  it.each([9, 13, 19])('keeps the entire %i× board top visible at the home angle, even on a short screen', n => {
    for (const coords of [true, false]) for (const aspect of [0.9, 1, 1.25, 1.6, 2]) {
      const { BW, BD } = dims(n, coords)
      const h = seatHeight(BW, BD, aspect, true)
      const { target, dist } = orbitEye(HOME, h)
      const c = Math.cos(HOME.tilt), s = Math.sin(HOME.tilt)
      const ratios = []
      for (const z of [-BD / 2, BD / 2]) {
        const dy = -target[1], dz = z - target[2]
        const halfHeight = (dist - c * dy - s * dz) * Math.tan(FOV * Math.PI / 360)
        ratios.push(BW / 2 / (aspect * halfHeight), Math.abs(s * dy - c * dz) / halfHeight)
      }
      expect(Math.max(...ratios)).toBeLessThan(1)
      expect(Math.max(...ratios)).toBeGreaterThan(0.85)
    }
  })
})

it('leaves the device-specific 3D choice out of a portable 1.0 archive', () => {
  const source = { renderer: '3d', mobileRendererChosen: true, lang: 'fr', camera: 'contemplation' }
  const stores = portableStores({ getItem: key => key === 'baduk.settings' ? JSON.stringify(source) : null })
  expect(JSON.parse(stores['baduk.settings'])).toEqual({ renderer: '3d', lang: 'fr', camera: 'contemplation' })
})
