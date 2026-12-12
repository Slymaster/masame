import { it, expect } from 'vitest'
import { preparation } from './Networks'
import type { NetEntry, NetState } from './katago'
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
