import { validPresets, type Preset } from './presets'
import { readPortable, writePortable } from '../profileSave'
import { isMobile } from '../platform'

const KEY = 'masame.workspace'
export type Comfort = { v: 1; zoom: number; contrast: boolean; still: boolean; panelLeft?: boolean; presets?: Preset[] }
const defaults: Comfort = { v: 1, zoom: 100, contrast: false, still: false }
export function preferences(): Comfort {
  if (isMobile) return defaults
  try {
    const v = JSON.parse(readPortable(localStorage, KEY) ?? 'null')
    if (v?.v === 1) return { v: 1, zoom: [100, 110, 125, 150].includes(v.zoom) ? v.zoom : 100, contrast: v.contrast === true, still: v.still === true,
      ...(v.panelLeft === true && { panelLeft: true }),
      ...(validPresets(v.presets) && { presets: v.presets }) }
  } catch { /* optional preferences */ }
  return defaults
}
export function applyComfort(value: Comfort) {
  if (isMobile) return
  const html = document.documentElement
  html.toggleAttribute('data-still', value.still)
  html.toggleAttribute('data-contrast', value.contrast)
  html.style.setProperty('--ui-scale', String(value.zoom / 100))
  try {
    const prior = readPortable(localStorage, KEY)
    if (!prior || JSON.parse(prior)?.v === 1) writePortable(localStorage, KEY, JSON.stringify(value))
  } catch { /* private browsing */ }
}
export function reducedMotion(media: MediaQueryList) {
  return media.matches || document.documentElement.hasAttribute('data-still')
}
