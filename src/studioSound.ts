import { readV1, writeV1 } from './store'

export type Channel = 'stones' | 'ambient'
export interface Mixer { v: 1; stones: number; ambient: number }
const key = 'masame.studio'
const defaults: Mixer = { v: 1, stones: 100, ambient: 100 }
const clamp = (x: unknown) => typeof x === 'number' && Number.isFinite(x) ? Math.round(Math.max(0, Math.min(100, x))) : 100
type Port = Pick<Storage, 'getItem' | 'setItem'>
export function loadMixer(st: Port): Mixer {
  const v = readV1<Mixer>(key, x => Number.isFinite(x.stones) && Number.isFinite(x.ambient), st)
  return v ? { v: 1, stones: clamp(v.stones), ambient: clamp(v.ambient) } : defaults
}
const listeners = new Set<() => void>()
let mixer: Mixer | undefined
export function readMixer() {
  if (!mixer) try { mixer = loadMixer(localStorage) } catch { mixer = defaults }
  return mixer
}
export const volume = (channel: Channel) => readMixer()[channel] / 100
export const onMixerChange = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export function setVolume(channel: Channel, value: number) {
  const previous = readMixer()
  const next = clamp(value)
  if (next === previous[channel]) return
  mixer = { ...previous, [channel]: next }
  try { writeV1(key, mixer, localStorage) } catch { /* unsupported storage, keep this session */ }
  listeners.forEach(f => f())
}
