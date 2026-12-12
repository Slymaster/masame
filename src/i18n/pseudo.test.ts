import { expect, it } from 'vitest'
import { en } from './en'
import { pseudoDictionary } from './pseudo'
it('expands static and dynamic captions without changing keys, coordinates or the source language', () => {
  const copy = pseudoDictionary(en)
  expect(copy.doors.play).toMatch(/碁바둑棋/)
  expect(copy.variation(1, 3)).toContain('1/3')
  expect(Object.keys(copy.rules)).toEqual(Object.keys(en.rules))
  expect(en.doors.play).toBe('Play')
})
