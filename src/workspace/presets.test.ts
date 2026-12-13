import { describe, expect, it } from 'vitest'
import { checkStores, portableStores, replaceStores } from '../profile'
import { clampOrbit, dims, HOME, seatHeight, WIDE_ZOOM } from '../board3d/logic'
import { loadSgf, saveSgf } from '../sgf'
import { differentPoints } from './comparison'
import { appearance, MAX_NAME, MAX_PRESETS, presetName, sameName, validPresets, type Preset } from './presets'

const preset: Preset = {
  name: 'Étude au jardin',
  look: {
    renderer: '3d', camera: 'contemplation', light: 'afternoon', decor: 'auto', stones: 'japonaise', goban: 'table',
    wood: 'kaya', ambientSound: false, depthOfField: true, highContrast: false, opponentHand: false,
  },
  pose: { ...HOME, yaw: .22, zoom: WIDE_ZOOM, tx: 12 },
}
const stores = (presets?: unknown) => ({
  'masame.workspace': JSON.stringify({ v: 1, zoom: 110, contrast: true, still: false, presets }),
})

describe('named workshops', () => {
  it('projects appearance only, excluding game, engine and interface preferences', () => {
    const full = { ...preset.look, autoUpdate: true, clock: 'off', opponent: 'ai', lang: 'fr', handicap: 4 }
    expect(appearance(full)).toEqual(preset.look)
    expect(validPresets([{ ...preset, look: full }])).toBe(false)
    expect(validPresets([{ ...preset, look: { ...preset.look, renderer: '2d' } }])).toBe(true)
    expect(validPresets([{ ...preset, look: { ...preset.look, wood: 'unknown' } }])).toBe(false)
    expect(validPresets([{ ...preset, look: { ...preset.look, ambientSound: 1 } }])).toBe(false)
  })
  it('validates manual time and seasons in both saved workshops and personal settings', () => {
    const sky = { light: 'manual', sunMinute: 0, hemisphere: 'south' } as const
    const settings = (s: unknown) => ({ 'baduk.settings': JSON.stringify(s) })
    const look = appearance({ ...preset.look, ...sky })
    expect(look).toMatchObject(sky)
    expect(validPresets([{ ...preset, look }])).toBe(true)
    expect(appearance({ ...preset.look, hemisphere: 'north' })).toEqual(preset.look)
    for (const invalid of [{ light: 'manual' }, { sunMinute: '42' }, { sunMinute: -1 }, { sunMinute: 1440 }, { hemisphere: 'other' }]) {
      expect(validPresets([{ ...preset, look: { ...preset.look, ...invalid } }])).toBe(false)
      expect(() => checkStores(settings(invalid))).toThrow('profile_invalid')
    }
    const db = new Map<string, string>()
    const local = { getItem: (k: string) => db.get(k) ?? null, setItem: (k: string, v: string) => db.set(k, v), removeItem: (k: string) => db.delete(k) }
    const x = { ...stores([{ ...preset, look }]), ...settings(sky) }
    replaceStores(local, x)
    expect(portableStores(local)).toEqual(x)
  })
  it('bounds and normalises names and avoids invisible control characters and collisions', () => {
    expect(presetName('  E\u0301tude\u202e \n')).toBe('Étude')
    expect(sameName('E\u0301tude', 'ÉTUDE')).toBe(true)
    expect(validPresets([preset, { ...preset, name: preset.name.toUpperCase() }])).toBe(false)
    for (const name of ['', '  ', ' a ', '\u2066', 'x'.repeat(MAX_NAME + 1)]) expect(validPresets([{ ...preset, name }])).toBe(false)
    const many = Array.from({ length: MAX_PRESETS }, (_, i) => ({ ...preset, name: '碁 ' + i }))
    expect(validPresets(many)).toBe(true)
    expect(validPresets([...many, preset])).toBe(false)
  })
  it('rejects damaged camera transforms and invalid data before replacing a profile', () => {
    for (const patch of [{ yaw: 1000 }, { tilt: -1 }, { zoom: 0 }, { zoom: WIDE_ZOOM + .1 }, { tx: '0' }, { tz: NaN }, { other: {} }]) {
      const pose = { ...preset.pose, ...patch }
      expect(validPresets([{ ...preset, pose }])).toBe(false)
      expect(() => checkStores(stores([{ ...preset, pose }]))).toThrow('profile_invalid')
    }
    for (const bad of [null, {}, [null], [1], [{ ...preset, settings: {} }]]) expect(() => checkStores(stores(bad))).toThrow('profile_invalid')
  })
  it('round-trips v1 profiles with or without optional presets through the portable storage path', () => {
    const values = new Map<string, string>()
    const db = { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => values.set(k, v), removeItem: (k: string) => values.delete(k) }
    for (const x of [stores(), stores([preset]), stores([])]) {
      replaceStores(db, x)
      expect(portableStores(db)).toEqual(x)
    }
  })
  it('uses a bounded wide shot without changing the original distance or escaping a smaller board', () => {
    for (const n of [9, 13, 19]) {
      const { BW, BD } = dims(n, true)
      const h = seatHeight(BW, BD, 1.25)
      expect(clampOrbit(HOME, h, BW, BD)).toEqual(HOME)
      const p = clampOrbit({ ...preset.pose, zoom: 5, tx: 200, tz: 200 }, h, BW, BD, .35)
      expect(p).toMatchObject({ zoom: WIDE_ZOOM, tx: BW / 4, tz: HOME.tz + BD / 4, tilt: .35 })
    }
  })
})

describe('comparison and move navigation', () => {
  it('compares actual stones including a capture, and keeps the original game intact', () => {
    const g = loadSgf('(;SZ[9]RU[Chinese];B[cf];W[df];B[dg];W[gg];B[ef];W[fc])')
    const source = saveSgf(g)
    const a = g.branch(g.cursor, [[3, 4]]), b = g.branch(g.cursor, [[4, 3]])
    expect(differentPoints(g, g)).toEqual([])
    expect(differentPoints(a, b)).toEqual([[4, 3], [3, 4], [3, 5]])
    expect(differentPoints(a, a.branch(a.cursor, [null]))).toEqual([])
    expect(saveSgf(g)).toBe(source)
  })
  it('counts passes and skips comment and setup nodes on the selected branch only', () => {
    const g = loadSgf('(;SZ[9];AB[aa];W[];C[position](;B[bb];W[cc])(;B[dd];AB[ff];W[ee]))')
    expect([0, 1, 2, 3, 4].map(n => g.positionOfMove(n))).toEqual([0, 2, 4, 5, 5])
    g.switchVariation(1)
    expect(g.positionOfMove(3)).toBe(6)
    expect(g.positionOfMove(0, 3)).toBe(3)
    expect(g.positionOfMove(1, 3)).toBe(3)
    expect(g.positionOfMove(2, 3)).toBe(4)
    expect(g.positionOfMove(3, 3)).toBe(6)
    expect(g.cursor).toBe(4)
  })
})
