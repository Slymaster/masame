import type { Board3DOptions, TimeMode } from '../board3d/Board3D'
import { validHemisphere, validMinute } from '../board3d/daylight'
import type { Decor } from '../board3d/decors'
import { readyShapes, readyWoods, type GobanShape, type Wood } from '../board3d/gobans'
import { readyDecors, WIDE_ZOOM, type Orbit } from '../board3d/logic'
import { readySets, type StoneSet } from '../board3d/stoneSets'

export const LIGHTS: TimeMode[] = ['auto', 'morning', 'afternoon', 'evening']
export const MAX_PRESETS = 8
export const MAX_NAME = 32
export interface Appearance {
  renderer: '2d' | '3d'
  camera: Board3DOptions['camera']
  light: TimeMode
  hemisphere?: Board3DOptions['hemisphere']
  sunMinute?: number
  decor: Decor | 'auto'
  stones: StoneSet
  wood: Wood
  goban: GobanShape
  highContrast: boolean
  ambientSound: boolean
  depthOfField: boolean
  opponentHand: boolean
}
export interface Preset { name: string; look: Appearance; pose: Orbit }

// Only presentation settings may travel in a preset, even when passed the full settings object.
export function appearance({ renderer, camera, light, decor, stones, wood, goban, highContrast, ambientSound, depthOfField, opponentHand, hemisphere, sunMinute }: Appearance): Appearance {
  return { renderer, camera, light, decor, stones, wood, goban, highContrast, ambientSound, depthOfField, opponentHand,
    ...(hemisphere === 'south' && { hemisphere }), ...(validMinute(sunMinute) && { sunMinute }) }
}

export function presetName(value: string) {
  return value.normalize('NFC').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim()
}
export function sameName(a: string, b: string) { return presetName(a).toLowerCase() === presetName(b).toLowerCase() }

const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const contains = (values: readonly unknown[], value: unknown) => values.includes(value)
function validLook(x: unknown): x is Appearance {
  return record(x) && Object.keys(x).length === 11 + Number('hemisphere' in x) + Number('sunMinute' in x) &&
    (!('hemisphere' in x) || validHemisphere(x.hemisphere)) &&
    (('sunMinute' in x || x.light === 'manual') ? validMinute(x.sunMinute) : true) &&
    contains(['2d', '3d'], x.renderer) && contains(['study', 'contemplation'], x.camera) && (contains(LIGHTS, x.light) || x.light === 'manual') &&
    (x.decor === 'auto' || contains(readyDecors(), x.decor)) && contains(readySets(), x.stones) &&
    contains(readyWoods(), x.wood) && contains(readyShapes(), x.goban) &&
    [x.highContrast, x.ambientSound, x.depthOfField, x.opponentHand].every(v => typeof v === 'boolean')
}

// These are format bounds. The renderer further limits pan and zoom for the actual board size and décor.
function validPose(o: unknown): o is Orbit {
  return record(o) && Object.keys(o).length === 5 &&
    [o.yaw, o.tilt, o.zoom, o.tx, o.tz].every(Number.isFinite) &&
    Math.abs(Number(o.yaw)) <= Math.PI && Number(o.tilt) > 0 && Number(o.tilt) <= Math.PI / 2 &&
    Number(o.zoom) > 0 && Number(o.zoom) <= WIDE_ZOOM && Math.abs(Number(o.tx)) <= 500 && Math.abs(Number(o.tz)) <= 500
}

export function validPresets(value: unknown): value is Preset[] {
  if (!Array.isArray(value) || value.length > MAX_PRESETS) return false
  const names = new Set<string>()
  for (const p of value) {
    if (!record(p) || Object.keys(p).length !== 3 || typeof p.name !== 'string' || !p.name ||
        p.name.length > MAX_NAME || presetName(p.name) !== p.name || names.has(p.name.toLowerCase()) ||
        !validLook(p.look) || !validPose(p.pose)) return false
    names.add(p.name.toLowerCase())
  }
  return true
}
