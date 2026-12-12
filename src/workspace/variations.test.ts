import { describe, expect, it } from 'vitest'
import { saveSgf, loadSgf } from '../sgf'
import { Study, restore, snapshot } from './document'
import { branchPreview, nearestFork, visitSample } from './variations'

describe('study variation map', () => {
  it('stays out of a linear record and discovers a new variation on the next play', () => {
    const g = loadSgf('(;SZ[9];B[aa];W[bb];B[cc])')
    expect(nearestFork(g)).toBeNull()
    g.goTo(1)
    expect(g.play([3, 3])).toBe('ok')
    expect(nearestFork(g)).toMatchObject({ at: 1, number: 1, selected: 1 })
  })

  it('navigates a sibling by identity even if several start with a pass, preserving comments and setup positions', () => {
    const src = loadSgf('(;SZ[9]RE[B+R](;B[]C[first])(;B[]C[second];AB[dc]PL[W];W[ff])(;AB[ec];C[note];W[ee]))')
    const before = snapshot(src), study = new Study(src), g = study.game
    const fork = nearestFork(g)!
    expect(fork).toMatchObject({ at: 0, number: 0, selected: 0 })
    const passes = branchPreview(g, fork, 1)
    expect(passes.map(x => x.number)).toEqual([1, 1, 2])
    expect(passes.map(x => x.node.board)).toEqual([undefined, undefined, undefined])
    visitSample(g, fork, 1, passes[0])
    expect(g.nodes[1].data.C).toEqual(['second'])
    visitSample(g, fork, 1, passes[1])
    expect(g.toPlay).toBe(-1)
    expect(g.board.signMap[2][3]).toBe(1)
    const setup = branchPreview(g, fork, 2)
    expect(setup.map(x => x.number)).toEqual([0, 0, 1])
    visitSample(g, fork, 2, setup[1])
    expect(g.nodes[g.cursor].data.C).toEqual(['note'])
    expect(g.board.signMap[2][4]).toBe(1)
    expect(g.moveNumber()).toBe(0)
    expect(saveSgf(g)).toEqual(before.sgf)
    expect(snapshot(src)).toEqual(before)
    expect(study.canUndo).toBe(false)
  })

  it('stops at a nested fork, navigates its children and never resets a later choice when visiting the same branch', () => {
    const g = loadSgf('(;SZ[9];B[ab];W[bb](;B[cc])(;B[gg];C[notes];W[aa](;B[dc])(;B[ff];W[gg]))(;B[dd]))')
    g.goTo(0)
    const outer = nearestFork(g)!
    expect(outer.at).toBe(2)
    const right = branchPreview(g, outer, 1)
    expect(right.map(x => x.number)).toEqual([3, 3, 4])
    visitSample(g, outer, 1, right[2])
    const inner = nearestFork(g)!
    expect(inner).toMatchObject({ at: 5, number: 4, selected: 0 })
    visitSample(g, inner, 1, branchPreview(g, inner, 1)[1])
    expect(g.cursor).toBe(7)
    expect(g.fork).toEqual({ at: 6, k: 2, n: 2 })
    const selected = snapshot(g)
    g.goTo(3)
    const earlier = nearestFork(g)!
    visitSample(g, earlier, 1, branchPreview(g, earlier, 1)[1])
    expect(g.cursor).toBe(4)
    expect(snapshot(g).path).toEqual(selected.path)
    expect(snapshot(restore(snapshot(g)))).toEqual(snapshot(g))
    g.mainLine()
    expect(g.cursor).toBe(2)
    expect(g.onMain).toBe(true)
  })

  it('bounds each preview and jumps over setup nodes without inventing move numbers', () => {
    const g = loadSgf('(;SZ[9];B[aa](;W[bb];B[cc];W[dd];B[ee];W[];AB[fe];C[text];B[gg])(;W[ff]))')
    const fork = nearestFork(g)!
    const line = branchPreview(g, fork, 0)
    expect(line.map(n => n.at)).toEqual([2, 3, 8, 9])
    expect(line.map(n => n.number)).toEqual([2, 3, 6, 7])
    expect(line.map(n => n.gap)).toEqual([false, false, true, false])
    expect(line.at(-1)?.node).toBe(g.nodes[g.cursor])
    visitSample(g, fork, 0, line[2])
    expect(g.cursor).toBe(8)
    expect(g.moveNumber()).toBe(6)
  })

  it('does not inspect unselected descendants or build their boards in a wide record', () => {
    const g = loadSgf('(;SZ[9];B[dc]' + '(;W[ee];B[gc];W[gg];B[fe];W[ff])'.repeat(300) + ')')
    const fork = nearestFork(g)!
    const far = branchPreview(g, fork, 299)
    expect(far.length).toBe(4)
    expect(far.every(n => !n.node.board)).toBe(true)
    visitSample(g, fork, 299, far[3])
    expect(g.fork).toEqual({ at: 2, k: 300, n: 300 })
    expect(g.cursor).toBe(5)
    expect(fork.node.children[298].board).toBeUndefined()
  })
})
