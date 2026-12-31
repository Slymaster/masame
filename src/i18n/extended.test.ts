import { afterEach, describe, expect, it } from 'vitest'
import { isLang, setLang, storedLang, t } from '.'
import { ui, localizeInline } from './ui'
import { inlineText } from './inline'
import { findDestinations } from '../workspace/finder'
import { FirstSteps, instructions } from '../workspace/firstSteps'

const cases = [
  ['ko', '언어', '부분 수순', '내 기보', '21수'],
  ['ja', '言語', '局所の手順', 'マイ棋譜', '21手目'],
  ['de', 'Sprache', 'Lokale Zugfolge', 'Meine Partien', 'Zug 21'],
  ['it', 'Lingua', 'Mosse locali', 'Le mie partite', 'Mossa 21'],
] as const

describe('extended languages', () => {
  afterEach(() => setLang('en'))
  it.each(cases)('switches both dictionaries, lessons and finder in %s', (locale, label, local, games, move) => {
    expect(isLang(locale)).toBe(true)
    expect(storedLang({ lang: locale, langChosen: true })).toBe(locale)
    setLang(locale)
    expect(t.language).toBe(label)
    expect(t.move(21)).toBe(move)
    expect(ui('', 'Local moves', '', '', '')).toBe(local)
    expect(findDestinations(games, { games: () => {} }, null, locale)[0].title).toBe(games)
    expect(instructions(locale, new FirstSteps(0)).text).not.toContain('In Go, aim')
    expect(localizeInline('Table 123', locale)).toContain('123')
    expect(localizeInline('Applied “$& {2}”', locale)).toContain('$& {2}')
    expect(localizeInline('1 move elsewhere', locale)).not.toContain('elsewhere')
    expect(localizeInline('en-GB', locale)).toMatch(new RegExp('^' + locale + '-'))
    expect(localizeInline('My custom note', locale)).toBe('My custom note')
    expect(localizeInline('constructor', locale)).toBe('constructor')
  })
  it('keeps every inline translation nonempty', () => {
    for (const row of Object.values(inlineText)) expect(row.every(s => s.trim().length > 0)).toBe(true)
  })
})
