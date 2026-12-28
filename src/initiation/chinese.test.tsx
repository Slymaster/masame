import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { OfflineRoutes, initiation, report } from '../coach/Controls'
import { fresh } from '../coach/progress'
import { emptyDeck } from '../exercises/deck'
import { setLang } from '../i18n'
import { GuidedGame } from './GuidedGame'
import { feedbackText, prompt, stageName } from './copy'
import { attempt, choices, passStep, startLesson } from './lesson'

afterEach(() => setLang('en'))

describe('Simplified Chinese offline play', () => {
  it('localises the coach, actions and initial board without translating coordinates', () => {
    setLang('zh')
    const noop = () => {}
    const routes = renderToStaticMarkup(<OfflineRoutes data={fresh()} update={noop} deck={emptyDeck()}
      blocked={false} learn={noop} start={noop} train={noop} />)
    for (const label of ['9×9 引导对局', '自由对弈 · 入门对手', '练习 · 救棋', '教练', '落子前提示', '试下后提示', '终局后复盘']) {
      expect(routes).toContain(label)
    }
    expect(initiation()).toBe('入门对手')
    expect(report()).toBe('互动复盘')
    const opening = renderToStaticMarkup(<GuidedGame onFreePlay={noop} />)
    expect(opening).toContain('你执黑。')
    expect(opening).toContain('aria-label="E5"')
    expect(opening).toContain('停一手')
    setLang('en')
    expect(report()).toBe('Interactive recap')
  })

  it('explains every step, both capture orders and all seven feedback cases in Chinese', () => {
    setLang('zh')
    const han = /\p{Script=Han}/u
    for (const branch of [0, 1]) {
      let game = startLesson()
      for (let step = 0; step <= passStep; step++) {
        const options = choices(game)
        const text = prompt(step, options)
        expect(stageName(step)).toMatch(han)
        expect(text).toMatch(han)
        if (step === 1) expect(text).toContain(options[0])
        if (step === 6) expect(text).toContain(options[0] === 'C5' ? '最后一口气' : '打吃')
        const point = options[branch] ?? options[0]
        game = attempt(game, point ? game.board.parseVertex(point) : null).game
      }
      expect(prompt(game.cursor / 2, [])).toContain('黑棋围住了多少个空点')
    }
    for (const reason of ['occupied', 'suicide', 'elsewhere', 'early', 'settled', 'lostE5', 'lostF4'] as const) {
      expect(feedbackText(reason)).toMatch(han)
    }
  })
})
