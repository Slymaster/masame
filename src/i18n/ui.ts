import { lang, type Lang } from './index'
import { inlineText } from './inline'

const columns = { ko: 0, ja: 1, de: 2, it: 3 } as const
const escapeLiteral = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Existing callers pass interpolated strings. Only recognise the complete, known UI
// sentences. Values such as workshop names and player names are copied verbatim.
const patterns = Object.entries(inlineText).filter(([source]) => source.includes('{1}')).map(([source, row]) => ({
  regex: new RegExp('^' + source.split(/\{\d+\}/).map(escapeLiteral).join('([\\s\\S]*?)') + '$'),
  row,
}))

export function localizeInline(english: string, locale: Lang) {
  if (!Object.hasOwn(columns, locale)) return english
  const i = columns[locale as keyof typeof columns]
  const key = english.trim()
  if (Object.hasOwn(inlineText, key)) return english.replace(key, () => inlineText[key][i])
  if (key === '1 move elsewhere') return ['다른 곳 1수', '他の場所に1手', '1 Zug anderswo', '1 mossa altrove'][i]
  if (key === '1 day') return ['1일', '1日', '1 Tag', '1 giorno'][i]
  if (key === 'Review 1 position') return ['국면 1개 복습', '1局面を復習', '1 Stellung wiederholen', 'Ripassa 1 posizione'][i]
  for (const { regex, row } of patterns) {
    const match = regex.exec(key)
    if (!match) continue
    return row[i].replace(/\{(\d+)\}/g, (_, n) => match[Number(n)] ?? '')
  }
  return english
}

/** Original five translations plus the extended catalogue. A locale may be passed explicitly for previews. */
export function ui(fr: string, en: string, es: string, pt: string, zh: string, locale: Lang = lang) {
  return locale === 'fr' ? fr : locale === 'es' ? es : locale === 'pt' ? pt : locale === 'zh' ? zh : localizeInline(en, locale)
}
