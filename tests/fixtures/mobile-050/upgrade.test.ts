import { expect, it, vi } from 'vitest'
import { resumeCurrent, snapshot } from '../../../src/current'
import { call } from '../../../src/katago'
import { reviewData, sidecar, type ReviewSidecar } from '../../../src/library'
import { lessonBoard } from '../../../src/review'
import { loadSgf } from '../../../src/sgf'
import current from './games/current.json'
import index from './games/index.json'
import live from './games/ai-mvi28ao0-evem1a.sgf?raw'
import study from './games/file-1gla954j9jpw9.sgf?raw'
import review from './games/file-1gla954j9jpw9.review.json'

// The Rust tests cover the real files. Only the WebView bridge is stubbed here.
vi.mock('../../../src/katago', () => ({ call: vi.fn(), inTauri: () => false }))
const [file, ai] = index.entries
vi.mocked(call).mockImplementation(async (cmd, args) => {
  if (cmd === 'library_current_read') return current
  if (cmd === 'library_read' && args?.id === ai.id) return live
  if (cmd === 'library_list') return [ai, file]
  if (cmd === 'library_sidecar_read' && args?.id === file.id && args.name === 'review') return review
  throw new Error('Unexpected command ' + cmd)
})

it('resumes the 0.5.0 variation, paused clock and bot before the first 1.0 save', async () => {
  const saved = await resumeCurrent()
  expect(saved).not.toBeNull()
  const { game, clock, bot } = saved!
  expect(game.cursor).toBe(4)
  expect(game.onMain).toBe(false)
  expect(game.moves.map(m => m.vertex)).toEqual([[2, 2], [6, 6], [4, 4], [5, 5]])
  expect(clock).toEqual(current.clock)
  expect(bot).toEqual(current.bot)
  const next = snapshot(ai.id, { game, clock, bot, myRank: '8k' }, current.clock.since + 10_000)
  expect(next.current).toEqual({ ...current, line: [0, 0, 1] })
  expect(next.entry).toEqual({ ...ai, resume: next.current })
  expect(loadSgf(next.sgf).nodes[2].children).toHaveLength(2)
})

it('retains annotations and legacy review lines without inventing v2 classification data', async () => {
  const game = loadSgf(study)
  expect(game.nodes[3].children[1].data).toMatchObject({ TR: ['dd'], C: ['Autre idée'] })
  const saved = await sidecar<ReviewSidecar>(file.id, 'review')
  expect(saved?.leads[5]).toBeNull()
  const alternative = lessonBoard(game, saved!.moments[0], 'better')
  expect(alternative.moves[alternative.cursor - 1].vertex).toEqual([3, 3])
  expect(await reviewData(file.id, file.size)).toBeNull()
})
