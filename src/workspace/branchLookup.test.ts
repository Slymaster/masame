import { describe, expect, it } from 'vitest'
import { loadSgf, saveSgf } from '../sgf'
import { heading, shortLabel, variationSearch } from './branchLookup'
import { nearestFork, visitSample, type Fork } from './variations'

const lookup = (fork: Fork, size: number, text: string, except?: number) => variationSearch(fork, size, except)(text)

function example() {
  const g = loadSgf('(;SZ[9];B[cf];W[df];B[dg];W[gg];B[ef];W[fc]' +
    '(;B[ed]N[Une réponse]C[Voir G7];W[de];B[dd];W[ce]C[La sortie];B[bc]N[Plus loin])' +
    '(;B[ed]N[Deuxième];W[gc]N[ゴの碁盤]C[À côté de   F7];B[de]C[Prise])' +
    '(;B[];AW[gc]PL[W];C[Note];W[cd])' +
    '(;B[dd](;W[ac]N[Autre choix])(;W[gh]))(;B[]))')
  g.goTo(0)
  return { g, fork: nearestFork(g)! }
}

describe('local variation search', () => {
  it('keeps duplicate moves and passes distinct and ignores points in notes and setup', () => {
    const { fork } = example()
    expect(lookup(fork, 9, 'e 6').hits).toEqual([{ index: 0, hit: 0 }, { index: 1, hit: 0 }])
    expect(lookup(fork, 9, 'Ｇ７').hits).toEqual([{ index: 1, hit: 1 }])
    expect(lookup(fork, 9, 'd5').hits).toEqual([{ index: 0, hit: 1 }, { index: 1, hit: 2 }])
    for (const word of ['pass', 'Passe']) {
      expect(lookup(fork, 9, word).hits).toEqual([{ index: 2, hit: 0 }, { index: 4, hit: 0 }])
    }
    const line = lookup(fork, 9, '3').at(0).nodes
    expect(line.map(n => shortLabel(n, 9, true))).toEqual(['Passe', 'Pos.', 'Note', 'C6'])
    expect(shortLabel(line[0], 9, false)).toBe('Pass')
  })

  it('searches names and comments, preserving Japanese marks and stopping before nested choices', () => {
    const { fork } = example()
    for (const text of ['a COTE de', '碁盤']) {
      const result = lookup(fork, 9, text)
      expect(result.hits).toEqual([{ index: 1, hit: 1 }])
      expect(heading(result.at(0).nodes[1])).toBe('ゴの碁盤')
    }
    expect(lookup(fork, 9, 'コの').hits).toEqual([])
    expect(lookup(fork, 9, 'sortie').hits).toEqual([{ index: 0, hit: 3 }])
    const search = variationSearch(fork, 9)
    expect(search('plus loin').hits).toEqual([{ index: 0, hit: 4 }])
    expect(search('autre choix').hits).toEqual([])
    expect(lookup(fork, 9, 'A7').hits).toEqual([])
    expect(lookup(fork, 9, '4').at(0).nodes).toHaveLength(1)
    expect(lookup(fork, 9, '1').at(0).nodes).toHaveLength(5)
  })

  it('uses the original number across pages, excludes only the opposite diagram and rejects bad ranges', () => {
    const g = loadSgf('(;SZ[9]' + '(;B[de])'.repeat(103) + ')')
    const fork = nearestFork(g)!
    expect(lookup(fork, 9, ' ', 12).hits).toHaveLength(102)
    expect(lookup(fork, 9, 'D5', 12).hits[12]).toEqual({ index: 13, hit: 0 })
    for (const q of ['#101', '101', 'n° 101', 'variante 101', 'variation 101']) {
      expect(lookup(fork, 9, q, 11).at(0).nodes[0]).toBe(fork.node.children[100])
    }
    expect(lookup(fork, 9, '13', 12)).toMatchObject({ hits: [], onOtherSide: true })
    for (const q of ['0', '#104', '9'.repeat(90)]) expect(lookup(fork, 9, q).hits).toEqual([])
  })

  it('leaves untouched boards lazy, then opens the matched node without modifying the SGF', () => {
    const { g, fork } = example(), original = saveSgf(g)
    const { index, nodes, hit } = lookup(fork, 9, 'prise').at(0)
    expect(nodes.every(n => n.board === undefined)).toBe(true)
    expect(g.cursor).toBe(0)
    visitSample(g, fork, index, { at: fork.at + hit + 1, node: nodes[hit] })
    expect(g.nodes[g.cursor].data.C).toEqual(['Prise'])
    expect(g.board.signMap[5][3]).toBe(0)
    expect(saveSgf(g)).toBe(original)
  })
})
