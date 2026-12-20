// Named presets understood by the bundled KataGo. SGF RU is free text; keep the original
// label on the game even when the engine has to use Masame's default.
import type { Dict } from './i18n'

const presets = {
  japanese: 'japanese', korean: 'korean', chinese: 'chinese',
  chineseogs: 'chinese-ogs', chinesekgs: 'chinese-ogs',
  aga: 'aga', bga: 'aga', french: 'aga', agabutton: 'aga-button',
  nz: 'nz', newzealand: 'nz', ing: 'ing', goe: 'ing', tromptaylor: 'tromp-taylor',
  stonescoring: 'stone-scoring', ancientarea: 'stone-scoring', ancientterritory: 'ancient-territory',
} as const

export function preset(raw?: string) {
  const key = raw?.trim().toLowerCase().replace(/\s+rules$/, '').replace(/[ _-]/g, '') ?? ''
  return Object.hasOwn(presets, key) ? presets[key as keyof typeof presets] : undefined
}

export const analysisRules = (raw?: string) => preset(raw) ?? 'japanese'

// Only offer a local count for supported presets. Never guess the scoring method of an unfamiliar SGF.
export function canCountLocally(raw?: string): boolean {
  if (!raw?.trim()) return true
  const rules = preset(raw)
  return rules === 'japanese' || rules === 'korean' || scoringMethod(raw).area
}

/** Preserve the keys of positions already analysed under Japanese rules in previous versions. */
export function rulesKey(raw?: string): string {
  const rules = analysisRules(raw)
  return rules === 'japanese' ? '' : `|rules=${rules}`
}

export function analysisRulesLabel(raw: string | undefined, d: Dict): string {
  const name = preset(raw)
  return raw?.trim() && !name ? d.rulesFallback(raw) : d.rules[name ?? 'japanese']
}

export type LocalRules = 'japanese' | 'chinese' | 'aga'
export function localRules(value: unknown): LocalRules {
  return value === 'chinese' || value === 'aga' ? value : 'japanese'
}
export const validKomi = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value * 2) && Math.abs(value) <= 30

/** Keep handicap compensation separate from KM. KataGo applies it to White itself. */
export function gameRules(rules: LocalRules, handicap: number, komi?: number) {
  return { rules: { japanese: 'Japanese', chinese: 'Chinese', aga: 'AGA' }[rules],
    komi: validKomi(komi) ? komi : handicap ? 0.5 : rules === 'japanese' ? 6.5 : 7.5 }
}

export function scoringMethod(raw?: string, handicap = 0) {
  const name = preset(raw)
  const area = name === 'chinese' || name === 'aga'
  const stones = Number.isInteger(handicap) && handicap >= 2 ? handicap : 0
  return { area, bonus: area && stones ? stones - Number(name === 'aga') : 0 }
}
