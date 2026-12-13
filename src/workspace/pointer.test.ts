import { afterEach, describe, expect, it, vi } from 'vitest'
import { controlFraction } from './pointer'

function rail(left: number, width: number, offsetWidth: number, zoom?: number) {
  vi.stubGlobal('getComputedStyle', () => ({ zoom: String(zoom) }))
  return {
    getBoundingClientRect: () => ({ left, width }),
    offsetWidth,
    closest: () => zoom ? {} : null,
  } as unknown as HTMLElement
}

describe('pointer coordinates in a scaled card or sheet', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('maps the same point with either DOMRect convention at 150%', () => {
    const modern = rail(840, 554, 369, 1.5)
    const legacy = rail(560, 554 / 1.5, 369, 1.5)
    for (const x of [0, .24, .51, .76, 1]) {
      const client = 840 + x * 554
      expect(controlFraction(modern, client)).toBeCloseTo(x)
      expect(controlFraction(legacy, client)).toBeCloseTo(x)
    }
  })

  it('uses the card scale when smaller windows cap the requested zoom', () => {
    expect(controlFraction(rail(22, 128, 128, 1.25), 67.5)).toBeCloseTo(.25)
    expect(controlFraction(rail(22, 128, 128, 1.1), 129.8)).toBeCloseTo(.75)
  })

  it('leaves clamping outside the rail to the caller and handles hidden rails', () => {
    expect(controlFraction(rail(22, 100, 100), 12)).toBeCloseTo(-.1)
    expect(controlFraction(rail(22, 100, 100, 1), 132)).toBeCloseTo(1.1)
    expect(controlFraction(rail(22, 0, 0), 66)).toBe(0)
  })
})
