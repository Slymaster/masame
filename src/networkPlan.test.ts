import { it, expect } from 'vitest'
import { preparation, modelStatus, setupStatus } from './networkPlan'
import type { NetEntry, NetState, Progress } from './katago'
it('only prepares missing models and respects a custom analysis network', () => {
  const entries = ['human', 'balanced', 'maximum'].map(key => ({ name: key, key }) as NetEntry)
  const nets: NetState = { installed: [], active: null, activeKey: null, downloading: [], human: 'human' }
  expect(preparation(entries, nets).map(x => x.key)).toEqual(['balanced', 'human'])
  nets.active = 'maximum'
  expect(preparation(entries, nets)).toEqual([entries[0]])
  nets.installed = [{ name: 'human', bytes: 2, complete: false }]
  expect(preparation(entries, nets)).toEqual([entries[0]])
  nets.installed[0].complete = true
  expect(preparation(entries, nets)).toEqual([])
})

const balanced = { key: 'balanced', name: 'analysis', bytes: 94_281_753 } as NetEntry
const opponent = { key: 'human', name: 'opponent', bytes: 99_066_230 } as NetEntry
const entries = [opponent, balanced]
function empty(): NetState {
  return { installed: [], active: null, activeKey: null, downloading: [], human: opponent.name }
}
const transfer = (state: Progress['state'], received: number): Progress =>
  ({ name: balanced.name, state, received, total: balanced.bytes, error: null })

it('counts only real partial files and never assumes a damaged preset can resume', () => {
  const nets = empty()
  nets.installed.push({ name: 'analysis', bytes: 12_000_000, complete: false, partial: false })
  expect(setupStatus(entries, nets, {})).toMatchObject({ remaining: 193_347_983, ready: false, resume: false })
  nets.installed.push({ name: 'analysis', bytes: 50_000_000, complete: false, partial: true })
  expect(setupStatus(entries, nets, {})).toMatchObject({ remaining: 143_347_983, resume: true })
  nets.installed[1].bytes = balanced.bytes + 1
  expect(setupStatus(entries, nets, {})).toMatchObject({ remaining: 193_347_983, resume: false })
})

it('uses the current transfer even when a server restarts from byte zero', () => {
  const nets = empty()
  nets.installed.push({ name: 'analysis', bytes: 20, complete: false, partial: true })
  expect(modelStatus(balanced, nets, transfer('downloading', 0))).toMatchObject({ busy: true, received: 0, percent: 0 })
  expect(modelStatus(balanced, nets, transfer('verifying', balanced.bytes))).toMatchObject({ busy: true, verifying: true, percent: 100 })
  expect(modelStatus(balanced, nets, transfer('cancelled', 0))).toMatchObject({ busy: false, received: 20 })
  nets.downloading.push(balanced.name)
  expect(modelStatus(balanced, nets, transfer('error', 0)).busy).toBe(true)
})

it('does not confuse a progress event with an installed pair or overwrite an unlisted model', () => {
  const nets = empty()
  nets.active = 'custom'
  const done = { opponent: { ...transfer('done', opponent.bytes), name: opponent.name } }
  expect(setupStatus(entries, nets, done)).toMatchObject({ analysis: 'custom', remaining: opponent.bytes, ready: false })
  nets.installed.push({ name: opponent.name, bytes: opponent.bytes, complete: true })
  expect(setupStatus(entries, nets, done)).toMatchObject({ analysis: 'custom', needed: [], ready: true, remaining: 0 })
})

it('offers to repair the selected model after a failed manual hash check even when its size is correct', () => {
  const nets = empty()
  nets.active = 'light'
  const light = { key: 'light', name: 'light', bytes: 38_245_507 } as NetEntry
  const list = [...entries, light]
  nets.installed = [opponent, light].map(e => ({ name: e.name, bytes: e.bytes, complete: true }))
  expect(setupStatus(list, nets, {}, new Set(['light']))).toMatchObject({
    analysis: 'light', ready: false, repair: true, remaining: light.bytes, needed: [light],
  })
  expect(setupStatus(list, nets, {}, new Set(['analysis'])).ready).toBe(true)
})

it.each([['compact', 14_466_254], ['fast', 97_898_094]] as const)('uses the offline %s phone preset and preserves alternate models', (key, bytes) => {
  const fast = { ...balanced, name: 'default', key, bytes }
  const light = { ...balanced, name: 'alternative', key: 'light' }
  const catalog = [opponent, light, fast]
  const nets = empty()
  expect(setupStatus(catalog, nets, {})).toMatchObject({
    analysis: fast.name, needed: [fast, opponent], remaining: bytes + opponent.bytes,
  })
  nets.installed.push({ name: fast.name, bytes: 10_000_000, partial: true, complete: false })
  expect(setupStatus(catalog, nets, {})).toMatchObject({ resume: true, remaining: bytes + opponent.bytes - 10_000_000 })
  nets.active = light.name
  expect(setupStatus(catalog, nets, {})).toMatchObject({ analysis: light.name, needed: [opponent] })
})
