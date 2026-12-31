import { describe, it, expect } from 'vitest'
import { changeAppearance, boardMaterials } from './appearance'
import { themes } from './themes'

describe('board design and camera are independent', () => {
  it.each(themes)('restores %s after visiting a different 3D collection', theme => {
    const start = { theme, themeBoard: true, renderer: '2d', stones: 'japonaise', wood: 'kaya' } as const
    const camera = changeAppearance(start, { renderer: '3d' }, '2d', true)
    expect(camera).toMatchObject({ themeBoard: true, mobileRendererChosen: true })
    const studio = changeAppearance(camera, { wood: 'hiba', stones: 'jade' }, '3d', true)
    expect(boardMaterials(studio)).toEqual(boardMaterials(start))
    const flat = changeAppearance(studio, { renderer: '2d' }, '3d', true)
    expect(flat).toMatchObject({ theme, themeBoard: true, renderer: '2d', wood: 'hiba', stones: 'jade' })
    expect(boardMaterials(flat)).toEqual(boardMaterials(start))
  })

  it('only a deliberate 2D material change replaces themed artwork', () => {
    const start = { theme: 'laque', themeBoard: true, renderer: '2d', wood: 'kaya', stones: 'jade' } as const
    const tuned = changeAppearance(start, { wood: 'icho' }, '2d', false)
    expect(tuned).toMatchObject({ theme: 'laque', themeBoard: false })
    expect(boardMaterials(tuned)).toEqual({ wood: 'icho', stones: 'yunzi', diagram: undefined })
  })
})
