import { describe, expect, it, vi } from 'vitest'
import { loadSgf, saveSgf } from '../sgf'
import { Study, snapshot, restore } from './document'
import { diagram, drawMark, markedAt, nextLabel } from './markup'
import { findDestinations } from './finder'

describe('SGF markup', () => {
  it('changes a single point of a compressed shape, even at an edge or a corner', () => {
    const src = { SQ: ['ac:gi', 'ia:ic'], C: ['comment'], XX: ['a:other'] }
    for (let x = 0; x < 7; x++) for (let y = 2; y < 9; y++) {
      const dst = drawMark(src, 9, { tool: 'TR', at: [x, y] })
      expect(dst.SQ).toContain('ia:ic')
      expect(dst.SQ.length).toBeLessThanOrEqual(5)
      expect(dst.C).toBe(src.C)
      expect(dst.XX).toBe(src.XX)
      const marks = diagram(dst, 9)
      expect(marks.points).toHaveLength(52)
      expect(marks.points.filter(p => p.shape === 'TR')).toEqual([{ at: [x, y], shape: 'TR' }])
      expect(drawMark(dst, 9, { tool: 'TR', at: [x, y] }).TR).toBeUndefined()
    }
    expect(src.SQ).toEqual(['ac:gi', 'ia:ic'])
  })
  it('removes conflicting shapes without losing a label and can toggle off the last value', () => {
    const src = { SL: ['aa'], CR: ['aa', 'bb'], TR: ['aa'], LB: ['aa:一'] }
    const dst = drawMark(src, 9, { tool: 'MA', at: [0, 0] })
    expect(dst).toEqual({ MA: ['aa'], CR: ['bb'], LB: ['aa:一'] })
    expect(diagram(dst, 9).points).toContainEqual({ at: [0, 0], shape: 'MA', label: '一' })
    const without = drawMark(dst, 9, { tool: 'LB', at: [0, 0], label: '一' })
    expect(without).toEqual({ MA: ['aa'], CR: ['bb'] })
    expect(markedAt(diagram(without, 9), [0, 0])).toBe(true)
    expect(markedAt(diagram(without, 9), null)).toBe(false)
  })
  it('treats lines as unordered but allows opposite arrows and shared endpoints', () => {
    const src = { LN: ['ee:aa'], AR: ['ee:aa', 'ee:dd', 'ff:gg'], LB: ['aa:2'], SQ: ['aa'] }
    const rev = drawMark(src, 9, { tool: 'AR', at: [0, 0], to: [4, 4] })
    expect(rev.AR).toEqual([...src.AR, 'aa:ee'])
    expect(drawMark(rev, 9, { tool: 'AR', at: [0, 0], to: [4, 4] })).toEqual(src)
    expect(drawMark(rev, 9, { tool: 'LN', at: [0, 0], to: [4, 4] }).LN).toBeUndefined()
    expect(drawMark(rev, 9, { tool: 'erase', at: [0, 0] })).toEqual({ AR: ['ee:dd', 'ff:gg'] })
    expect(drawMark(rev, 9, { tool: 'erase', at: [0, 1] })).toBe(rev)
  })
  it('accepts all supported board sizes and never draws malformed foreign properties', () => {
    const src = { AR: ['aa:aa', 'ax:ay', 'aa:bb:', 'aa:tt'], LB: ['bb:', 'a:c', 'xx:星'], MA: ['ac:ba', 'xx', 'a0'], TR: ['zz', 'ba:'] }
    expect(diagram(src, 9)).toEqual({ points: [], links: [] })
    expect(diagram(src, 25)).toEqual({
      points: [{ at: [23, 23], shape: 'MA', label: '星' }],
      links: [{ from: [0, 23], to: [0, 24], kind: 'AR' }, { from: [0, 0], to: [19, 19], kind: 'AR' }],
    })
    expect(drawMark(src, 25, { tool: 'TR', at: [24, 24] }).TR).toEqual(['zz', 'ba:', 'yy'])
    expect(drawMark(src, 9, { tool: 'TR', at: [9, -1] })).toBe(src)
    expect(drawMark(src, 9, { tool: 'AR', at: [0, 0], to: [0, 0] })).toBe(src)
    expect(drawMark(src, 9, { tool: 'erase', at: [0, 0] })).toBe(src)
  })
  it('chooses unused letters before numbers and accepts short international labels', () => {
    const d = diagram({ LB: ['aa:A', 'bd:C'] }, 9)
    expect(nextLabel(d.points)).toBe('B')
    expect(nextLabel(Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ1', label => ({ at: [0, 0], label })))).toBe('2')
    const base = { LB: ['aa:A'] }
    expect(drawMark(base, 9, { tool: 'LB', at: [0, 0], label: '一石' })).toEqual({ LB: ['aa:一石'] })
    for (const label of ['', '1234', 'a:b', 'a]', ' A']) expect(drawMark(base, 9, { tool: 'LB', at: [0, 0], label })).toBe(base)
  })
  it('writes only the chosen branch of a collection, survives reload, and undoes independently of notes', () => {
    const src = loadSgf('(;SZ[9]TR[ee];B[aa](;W[bb]SQ[ee])(;W[cc]C[ok]XQ[1]))(;SZ[13]LB[ef:B])')
    src.switchVariation(1)
    const start = snapshot(src), doc = new Study(src)
    expect(doc.mark({ tool: 'erase', at: [4, 4] })).toBe(false)
    expect(doc.canUndo).toBe(false)
    doc.mark({ tool: 'LB', label: '手', at: [2, 2] })
    doc.mark({ tool: 'AR', at: [2, 2], to: [3, 3] })
    doc.annotate('à jouer')
    expect(snapshot(src)).toEqual(start)
    expect(doc.game.board.signMap).toEqual(src.board.signMap)
    const saved = snapshot(doc.game), g = restore(saved)
    expect(g.cursor).toBe(2)
    expect(g.nodes[2].data).toMatchObject({ LB: ['cc:手'], AR: ['cc:dd'], C: ['à jouer'], XQ: ['1'] })
    expect(g.nodes[1].children[0].data).toEqual(expect.objectContaining({ SQ: ['ee'] }))
    expect(saveSgf(g)).toContain('LB[ef:B]')
    doc.step(); doc.step()
    expect(doc.game.nodes[2].data.C).toEqual(['ok'])
    expect(doc.game.nodes[2].data.AR).toBeUndefined()
    expect(doc.game.nodes[2].data.LB).toEqual(['cc:手'])
    doc.step(true); doc.step(true)
    expect(snapshot(doc.game)).toEqual(saved)
  })
  it('finds only marked nodes in the displayed variation including root and non-move nodes', () => {
    const game = loadSgf('(;SZ[9]SQ[ee];B[aa](;W[bb];AR[aa:dd]C[note])(;W[cc]LB[aa:1]))')
    const go = vi.fn()
    for (const term of ['repères', 'markup', 'annotations']) {
      const found = findDestinations(term, {}, { game, go }, true)
      expect(found.map(m => m.at)).toEqual([0, 3])
      expect(found[1].title).toBe('Coup 2')
      found[1].run()
      expect(go).toHaveBeenCalledWith(3)
    }
    game.switchVariation(1)
    expect(findDestinations('marks', {}, { game, go }, false).map(m => m.at)).toEqual([0, 2])
    expect(findDestinations('repères', {}, null, true)).toHaveLength(0)
  })
})
