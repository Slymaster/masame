import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { emptyDeck, type Exercise } from '../exercises/deck'
import { setLang } from '../i18n'
import { review } from '../joseki/fsrs'
import { ArchiveCards, archiveData } from './ArchiveCards'

const card = (overrides: Partial<Exercise> = {}): Exercise => ({
  t: 1, vs: '', size: 9, komi: 6.5, b: '', w: '', moves: 'aa', sign: -1,
  played: 'ge', loss: 3.5, best: 1, better: 'ectt', punish: 'dd', ...overrides,
})

afterEach(() => { setLang('en'); vi.unstubAllGlobals() })

describe('offline KataGo archive', () => {
  it('keeps the player, the played branch, the alternative and its pass distinct', () => {
    const data = archiveData(card())!
    expect(data.base.toPlay).toBe(-1)
    expect(data.base.cursor).toBe(1)
    expect(data.played.board.get([6, 4])).toBe(-1)
    expect(data.played.board.get([3, 3])).toBe(1)
    expect(data.better.board.get([4, 2])).toBe(-1)
    expect(data.better.lastMove?.vertex).toBeNull()
    expect(data.gap).toBe(3.5)
    expect(data.partial).toBe(false)
  })
  it('stops at an illegal move and never reports a gap on incomplete or identical lines', () => {
    const data = archiveData(card({ better: 'ecaaee' }))!
    expect(data.partial).toBe(true)
    expect(data.better.cursor).toBe(data.start + 1)
    expect(data.better.board.get([4, 4])).toBe(0)
    expect(data.gap).toBeUndefined()
    expect(archiveData(card({ better: '' }))?.gap).toBeUndefined()
    expect(archiveData(card({ better: 'ge' }))?.gap).toBeUndefined()
    expect(archiveData(card({ moves: 'aaaa' }))).toBeUndefined()
  })
  it('checks ko in the original history and skips unsupported rules', () => {
    const ko = card({ b: 'baabbc', w: 'cadbccbb', moves: 'cb', better: 'bb', rules: 'AGA' })
    const data = archiveData(ko)!
    expect(data.better.cursor).toBe(data.start)
    expect(data.partial).toBe(true)
    expect(data.gap).toBeUndefined()
    expect(archiveData(card({ rules: 'Unknown' }))?.partial).toBe(true)
  })
  it('does not present a life-and-death placeholder pass as a real move or its swing as a loss', () => {
    const problem = card({ kind: 'ld', chain: 'aa', b: 'aa', n: 2, moves: '', played: 'tt', punish: '' })
    const old = archiveData(problem)!
    expect(old.played.cursor).toBe(old.start)
    expect(old.better.cursor).toBe(old.start)
    expect(old.gap).toBeUndefined()
    const history = { b: '', w: '', moves: 'aa' }
    const full = archiveData({ ...problem, history })!
    expect(full.played.cursor).toBe(full.start)
    expect(full.better.cursor).toBe(full.start + 2)
    expect(full.gap).toBeUndefined()
    expect(archiveData({ ...problem, history, b: 'cc' })).toBeUndefined()
  })
  it('renders nothing on an empty deck and leaves all schedules and storage untouched', () => {
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', { setItem })
    expect(renderToStaticMarkup(<ArchiveCards deck={emptyDeck()} />)).toBe('')
    const deck = { ...emptyDeck(), items: { one: card() }, cards: { one: review(undefined, 3, 10) } }
    const original = structuredClone(deck)
    for (const l of ['fr', 'en', 'es', 'pt', 'zh'] as const) {
      setLang(l)
      const markup = renderToStaticMarkup(<ArchiveCards deck={deck} />)
      expect(markup).toContain('<details')
      expect(markup).toContain('KataGo')
      if (l === 'zh') expect(markup).toContain('已保存的 KataGo 练习卡')
      archiveData(deck.items.one)
    }
    expect(deck).toEqual(original)
    expect(setItem).not.toHaveBeenCalled()
  })
})
