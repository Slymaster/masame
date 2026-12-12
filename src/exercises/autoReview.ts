import { readPortable, writePortable } from '../profileSave'
// Automatic review: every finished game whose player is known is read in the background, and its key moments join
// the exercises. Pure: the queue (persisted like the deck) and one run of a job, which drives readGame through `ask`.
import { bookMoves, loadBook } from '../book'
import type { Facts, Pos } from '../classify'
import type { Game, Sign } from '../game'
import type { Analysis } from '../katago'
import { assistanceGuard, protectedSource, settledResult } from '../ogsSafety'
import { readRank, type Reading } from '../rank'
import { leadsOf, levelsOf, readGame, reviewEnd, type Moment } from '../review'
import { loadSgf, saveSgf } from '../sgf'
import { reviewKey } from './deck'

/** A game waiting for its review: the record as SGF (a snapshot: the shown game may grow variations), the player's side,
 * its library id (absent in queues saved before the library, or for a game not kept);
 * noRank: a lesson (the mentor), whose rank is not read; noAdjust: its rank never moves the levels (a Master of an era). */
export interface Job { k: string; sgf: string; side: Sign; t: number; id?: string; noRank?: true; noAdjust?: true }
export type JobFlags = Pick<Job, 'id' | 'noRank' | 'noAdjust'>
/** The session's memory: scan positions and rank probabilities per record key (shared with the foreground review), the moments
 * and facts of jobs read but not yet ranked, failures per job, keys reviewed, and when the engine may be tried again after a failure (ms). */
export interface Auto { queue: Job[]; pos: Map<string, (Pos | undefined)[]>; ranks: Map<string, Map<string, number>>; read: Map<string, { moments: Moment[]; facts: Facts[] }>
  fails: Map<string, number>; reviewed: Set<string>; wait: number }
export const QUEUE_KEY = 'masame.reviewQueue', CAP = 20, MIN_MOVES = 10, MAX_FAILS = 3, RETRY_MS = 60_000
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>

/** Worth a review: the player's side known, a board KataGo reads, and enough real moves to learn from. */
export const eligible = (g: Game, side: Sign | 0) =>
  protectedSource(g) === null && side !== 0 && g.info.size <= 19 && g.moves.slice(0, reviewEnd(g)).filter(m => !m.setup).length >= MIN_MOVES

// A pre-1.0 OGS job may have the library id as its only provenance.
const protectedJob = (g: Game, id?: string) => protectedSource(g) !== null || !!id?.startsWith('ogs-') && !settledResult(g.info.result)

/** The queue with this game added (oldest dropped past CAP), or unchanged when known, reviewed or not eligible. */
export function enqueue(a: Auto, game: Game, side: Sign | 0, now: number, flags: JobFlags = {}): Job[] {
  const sgf = saveSgf(game), g = loadSgf(sgf) // the record as the job will read it
  if (protectedJob(g, flags.id) || !eligible(g, side)) return a.queue
  const k = reviewKey(g)
  // two library entries with the same moves (a file and its OGS copy) are two jobs: each gets its review written
  if (a.reviewed.has(flags.id ?? k) || a.queue.some(j => sameJob(j, k, flags.id))) return a.queue
  return [...a.queue, { k, sgf, side: side as Sign, t: now, ...flags.id && { id: flags.id }, ...flags.noRank && { noRank: true as const }, ...flags.noAdjust && { noAdjust: true as const } }].slice(-CAP)
}

/** The oldest job that has not failed too often this session; none for RETRY_MS after a failure. */
export const nextJob = (a: Auto, now: number) => (now < a.wait ? undefined : a.queue.find(j => (a.fails.get(j.k) ?? 0) < MAX_FAILS))
export const newAuto = (queue: Job[]): Auto => ({ queue, pos: new Map(), ranks: new Map(), read: new Map(), fails: new Map(), reviewed: new Set(), wait: 0 })

/** The job of record `k` kept under library id `id` (either unknown: the record alone decides). */
const sameJob = (j: Job, k: string, id?: string) => j.k === k && (!id || !j.id || j.id === id)
/** A record reviewed (in the background or by the player), kept under `id`: its job goes, and it is not queued again this
 * session; a job of the same moves under another id stays (and reuses the cached reading). */
export function reviewed(a: Auto, k: string, id?: string) {
  a.reviewed.add(id ?? k); a.queue = a.queue.filter(j => !sameJob(j, k, id))
  if (!a.queue.some(j => j.k === k)) { a.read.delete(k); a.ranks.delete(k) }
}

// The live position arrays can be several MB per game. An evicted foreground review can be read again.
// Never evict partial background work (jobs share arrays with the foreground).
export const RECENT = 4
function touch<T>(a: Auto, cache: Map<string, T>, key: string, make: () => T): T {
  const value = cache.get(key) ?? make()
  cache.delete(key); cache.set(key, value)
  const pinned = new Set(a.queue.map(j => j.k))
  let left = RECENT
  for (const k of [...cache.keys()].reverse()) if (!pinned.has(k) && --left < 0) cache.delete(k)
  return value
}
export function pruneJobs(a: Auto) {
  const pinned = new Set(a.queue.map(j => j.k))
  for (const cache of [a.read, a.fails]) for (const k of cache.keys()) if (!pinned.has(k)) cache.delete(k)
  for (const cache of [a.pos, a.ranks]) {
    let left = RECENT
    for (const k of [...cache.keys()].reverse()) if (!pinned.has(k) && --left < 0) cache.delete(k)
  }
}
export function posOf(a: Auto, k: string) {
  return touch(a, a.pos, k, () => [])
}
export function ranksOf(a: Auto, k: string) {
  return touch(a, a.ranks, k, () => new Map())
}

/**
 * Reads a job until `live` turns false: its moments (added once), then, given `rank`, the player's rank (reported); once
 * complete the job is dropped. 'paused' when interrupted (the job stays; the cached positions, moments and probabilities let it
 * resume), 'failed' on an engine error (counted toward MAX_FAILS).
 */
export async function runJob(a: Auto, j: Job, ask: (g: Game, q: object) => Promise<Analysis>, running: () => boolean,
  progress: (pct: number) => void, add: (g: Game, ms: Moment[], leads: (number | undefined)[], side: Sign) => void,
  rank?: (r: Reading | null) => void, myRank?: string): Promise<{ moments: Moment[]; facts: Facts[] } | 'paused' | 'failed'> {
  const game = loadSgf(j.sgf)
  if (protectedJob(game, j.id)) { reviewed(a, j.k, j.id); return 'paused' }
  const allowed = assistanceGuard(game), live = () => running() && allowed()
  if (!live()) return 'paused'
  const pos = posOf(a, j.k)
  let got = a.read.get(j.k), r: Reading | null = null
  try {
    if (!got) {
      const book = await loadBook().then(db => bookMoves(game, db), () => undefined) // as the foreground does; no book: no Book moves
      got = await readGame(game, j.side, pos, (at, q) => ask(game.branch(at), q), live, progress, { levels: levelsOf(game, myRank), book })
      if (!live()) return 'paused'
      add(game, got.moments, leadsOf(pos), j.side); a.read.set(j.k, got)
    }
    if (rank && !j.noRank) { r = await readRank(game, j.side, ranksOf(a, j.k), ask, live); if (!live()) return 'paused' }
  } catch (e) {
    if (!live()) return 'paused' // interrupted by a game, including a stale native reply
    console.error('automatic review', e)
    a.fails.set(j.k, (a.fails.get(j.k) ?? 0) + 1); a.wait = Date.now() + RETRY_MS
    return 'failed'
  }
  rank?.(r)
  reviewed(a, j.k, j.id)
  return got
}

const isJob = (j: unknown): j is Job => !!j && typeof j === 'object' && typeof (j as Job).k === 'string' && typeof (j as Job).sgf === 'string'
  && ((j as Job).side === 1 || (j as Job).side === -1) && Number.isFinite((j as Job).t) && ['undefined', 'string'].includes(typeof (j as Job).id)

/** The stored queue; a bad entry (or a record that no longer loads) costs that entry only. */
export function loadQueue(st: Storage = localStorage): Job[] {
  try {
    const j = JSON.parse(readPortable(st, QUEUE_KEY) ?? '[]')
    if (!Array.isArray(j)) return []
    return j.flatMap(x => {
      if (!isJob(x)) return []
      try {
        const game = loadSgf(x.sgf)
        if (protectedJob(game, x.id)) return []
        // Jobs saved before 0.8.1 have no rules in their cache key.
        return [game.info.rules ? { ...x, k: reviewKey(game) } : x]
      } catch { return [] }
    }).slice(-CAP)
  } catch { return [] } // storage disabled or garbage: nothing waits
}

export function saveQueue(q: Job[], st: Storage = localStorage) {
  writePortable(st, QUEUE_KEY, JSON.stringify(q))
}
