import { beforeEach, describe, expect, it, vi } from 'vitest'
import { filtered } from '../GamesSheet'
import { protectGame } from '../ogsSafety'
import { loadSgf } from '../sgf'
import { mainLineKey, originOf } from './provenance'
import type { Entry } from '../library'

const host = vi.hoisted(() => ({ read: new Map<string, string>(), entries: [] as Entry[], writes: [] as { id: string; sgf: string }[], fail: false }))
vi.mock('../katago', async original => ({
  ...await original<typeof import('../katago')>(),
  call: async (name: string, args: { id: string; sgf: string }) => {
    if (name === 'library_list') {
      if (host.fail) throw new Error('index')
      return host.entries
    }
    if (name === 'library_write') host.writes.push(args)
    if (name === 'library_read') return host.read.get(args.id)
  },
}))
let lib: typeof import('../library')
beforeEach(async () => {
  vi.resetModules()
  host.entries = []; host.writes = []; host.read.clear(); host.fail = false
  lib = await import('../library')
})
const game = (metadata = '', moves = ';B[dd];W[gc]') => loadSgf('(;GM[1]SZ[9]RE[B+R]' + metadata + moves + ')')
const entry = (id: string, extra: Partial<Entry> = {}): Entry => ({
  id, source: 'file', date: 0, handicap: 0, komi: 6.5, me: 0, size: 9,
  black: { name: 'One', rank: '' }, white: { name: 'Two', rank: '' }, ...extra,
})

describe('SGF origin', () => {
  it('recognises place and source metadata, including real archive conventions', () => {
    expect(originOf(game('AP[CGoban:3]PC[The KGS Go Server at http://www.gokgs.com/]'))).toBe('kgs')
    expect(originOf(game('PC[IGS:  igs.joyjoy.net 6969]'))).toBe('igs')
    expect(originOf(game('AP[DGS:1.2.3]PC[Dragon Go Server: https://www.dragongoserver.net/]'))).toBe('dgs')
    expect(originOf(game('PC[OGS: https://online-go.com/game/123]'))).toBe('ogs')
    expect(originOf(game('SO[https://www.wbaduk.com/games/]'))).toBe('wbaduk')
    expect(originOf(game('AP[FoxWQ:1.0]'))).toBe('fox')
  })
  it('ignores ambiguous fields, editors, lookalikes, player names, titles and comments', () => {
    for (const meta of ['C[KGS]PB[OGS]GN[Pandanet]AP[CGoban:3]', 'SO[https://gokgs.com.example.org/]',
      'PC[https://gokgs.com@unknown.example]', 'PC[KGS]SO[OGS]', 'PC[Elsewhere at https://www.gokgs.com/]']) {
      expect(originOf(game(meta))).toBe('unknown')
    }
  })
  it('intersects file origin, title, board size, saved status and favorites without treating OGS account games as files', () => {
    const rows = [entry('a', { favorite: true, title: 'Détour', result: 'W+1.5', fileServer: 'kgs' }),
      entry('b', { fileServer: 'kgs' }), entry('c', { source: 'ogs', ogsId: 5 }), entry('d')]
    expect(filtered(rows, 'file', 'detour', { server: 'kgs', size: 9, favorite: true, status: 'finished' })).toEqual([rows[0]])
    expect(filtered(rows, 'all', '', { server: 'unknown' })).toEqual([rows[3]])
    expect(filtered(rows, 'all', '', { server: 'ogs' })).toHaveLength(0)
  })
  it('learns older metadata in memory, without rewriting SGFs or tagging a protected copy', async () => {
    host.entries = [entry('old'), entry('locked'), entry('native', { source: 'ogs', ogsId: 7 })]
    host.read.set('old', '(;SZ[9]PC[KGS];B[aa])')
    host.read.set('locked', '(;SZ[9]PC[KGS]XMOGSLIVE[7]RE[W+T];B[aa])')
    const rows = await lib.load()
    expect(await lib.learnFileOrigins(() => true)).toBe(0)
    expect(lib.fileOrigin(rows[0])).toBe('kgs')
    expect(lib.fileOrigin(rows[1])).toBe('unknown')
    expect(lib.fileOrigin(rows[2])).toBeUndefined()
    expect(host.writes).toHaveLength(0)
  })
})

describe('local import', () => {
  it('matches the main line, independent of comments, cursor, branches and annotations', () => {
    const one = game('PC[KGS]', ';B[dd]C[good](;W[gc])(;W[cc])')
    one.switchVariation(1)
    expect(mainLineKey(one)).toBe(mainLineKey(game('SO[DGS]', ';B[dd];C[other];W[gc]TR[dd]')))
    for (const other of [game('AB[bb]'), game('', ';B[dd];W[]'), game('', ';W[dd];B[gc]'), game('', ';B[dd];W[cc]')]) {
      expect(mainLineKey(one)).not.toBe(mainLineKey(other))
    }
  })
  it('keeps both annotated files under different IDs and never overwrites an identical file', async () => {
    const a = game('PC[KGS]C[First]'), b = game('C[Second]')
    const first = await lib.keep(a, 'file', 0)
    expect(lib.inspectFile(b)?.similar?.id).toBe(first)
    const second = await lib.keep(b, 'file', 0, { fileServer: 'igs' })
    expect(first).not.toBe(second)
    const same = game('PC[KGS]C[First]')
    expect(lib.inspectFile(same)?.exact?.id).toBe(first)
    expect(await lib.keep(same, 'file', 0)).toBe(first)
    expect(host.writes).toHaveLength(2)
    expect(host.writes[0].sgf).toContain('C[First]')
    expect(host.writes[1].sgf).toContain('C[Second]')
    expect(lib.get()?.map(e => e.fileServer).sort()).toEqual(['igs', 'kgs'])
    expect(lib.inspectFile(game('C[Second]'))?.origin).toBe('igs')
  })
  it('never presents a protected position as a local import', () => {
    const g = game('PC[KGS]')
    protectGame(g, 8)
    expect(originOf(g)).toBe('unknown')
    expect(mainLineKey(g)).toBeUndefined()
    expect(lib.inspectFile(g)).toBeUndefined()
    expect(lib.importHint(g)).toBeUndefined()
  })
  it('does not replace an existing file on an index read failure, and permits retry', async () => {
    const g = game('PC[KGS]')
    host.fail = true
    await expect(lib.keep(g, 'file', 0)).rejects.toThrow('index')
    expect(host.writes).toHaveLength(0)
    host.fail = false
    await lib.keep(g, 'file', 0)
    expect(host.writes).toHaveLength(1)
  })
})
