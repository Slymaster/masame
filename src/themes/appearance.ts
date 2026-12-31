import type { Appearance } from '../workspace/presets'
import type { Theme } from './themes'
import { surfaceOf } from './themes'

type Look = Pick<Appearance, 'renderer' | 'stones' | 'wood'> & { theme: Theme; themeBoard: boolean }

/** 2D artwork lives independently of the camera. 3D collections cannot replace a diagram. */
export function changeAppearance<T extends Look>(s: T, patch: Partial<Appearance>, effective: Look['renderer'], mobile: boolean) {
  const mode = patch.renderer ?? effective
  const custom2d = mode === '2d' && (patch.wood !== undefined || patch.stones !== undefined)
  const materials = boardMaterials(s)
  return {
    ...s,
    ...(custom2d && s.themeBoard ? { themeBoard: false, wood: materials.wood, stones: materials.stones } : {}),
    ...patch,
    ...(mobile && patch.renderer ? { mobileRendererChosen: true } : {}),
  }
}

export function boardMaterials(s: Look) {
  if (!s.themeBoard || s.theme === 'auto') return { stones: s.stones, wood: s.wood, diagram: undefined }
  return {
    stones: s.theme === 'laque' ? 'yunzi' as const : 'japonaise' as const,
    wood: s.theme === 'laque' ? 'katsura' as const : 'kaya' as const,
    diagram: surfaceOf(s.theme),
  }
}
