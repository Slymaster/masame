import { describe, expect, it } from 'vitest'
import french from '../../docs/examples/carrefour-d4.sgf?raw'
import english from '../../docs/examples/crossroads-d4.sgf?raw'
import last from '../../docs/examples/derniere-liberte.sgf?raw'
import liberty from '../../docs/examples/last-liberty.sgf?raw'
import { Game } from '../game'
import { loadSgf } from '../sgf'
import { variationSearch } from './branchLookup'
import { advance, begin } from './branchReading'
import { differentPoints } from './comparison'
import { nearestFork } from './variations'

describe('original D4 lessons', () => {
  it('plays every line legally and checks the marked liberties and captures in both languages', () => {
    for (const sgf of [french, english, last, liberty]) {
      const source = loadSgf(sgf), fork = nearestFork(source)!
      const search = variationSearch(fork, 9)
      const result = search('D5')
      expect(result.hits).toHaveLength(fork.node.children.length)
      if (sgf === french) expect(search("gauche d'abord").hits).toEqual([{ index: 4, hit: 0 }])
      for (const { index } of result.hits) {
        const game = new Game({ size: 9 })
        const path = [...source.nodes.slice(1, fork.at + 1), ...search(String(index + 1)).at(0).nodes]
        for (const node of path) {
          const move = node.move!
          expect(move.sign).toBe(game.toPlay)
          expect(game.play(move.vertex)).toBe('ok')
          if (node.data.LB) {
            const points = game.board.getLiberties([3, 5]).map(([x, y]) => String.fromCharCode(97 + x, 97 + y))
            expect(points.sort()).toEqual(node.data.LB.map(mark => mark.slice(0, 2)).sort())
          }
        }
        const captured = index === 1 || index === 2
        expect(game.board.signMap[5][3]).toBe(captured ? 0 : -1)
        expect(game.board.getCaptures(1)).toBe(captured ? 1 : 0)
        expect(game.board.getCaptures(-1)).toBe(0)
      }
    }
  })

  it('reaches the same position in two different orders at move nine', () => {
    for (const [text, title] of [[french, 'se rejoignent'], [english, 'paths meet']]) {
      const fork = nearestFork(loadSgf(text))!
      expect(variationSearch(fork, 9)(title).hits).toEqual([{ index: 3, hit: 2 }, { index: 4, hit: 2 }])
      let reading = begin(fork, 1, [3, 4])
      for (const count of [2, 2, 0, 0]) {
        const [a, b] = reading.frames
        expect(a.number).toBe(6 + reading.depth)
        expect(differentPoints(a, b)).toHaveLength(count)
        expect(a.toPlay).toBe(b.toPlay)
        expect(a.node).not.toBe(b.node)
        reading = advance(reading)
      }
    }
  })
})
