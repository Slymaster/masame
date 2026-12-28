// The local game in progress survives closing the app (A1). A local game (against the AI or two players) gets its library
// id at its first move; then its SGF and entry are written 500 ms after the last change (at once when it ends), and
// current.json points at it while it is unfinished. At launch it comes back as it was, its clock paused. OGS games never
// come here: they live on OGS (they enter the library at their end or when imported, see App).
import { useEffect, useRef } from 'react'
import { clampRank } from './bot'
import type { Facts, Pos } from './classify'
import type { Game, Sign } from './game'
import { call, inTauri, on } from './katago'
import { warnSave } from './profileSave'
import * as library from './library'
import type { Current, Entry } from './library'
import { sync, type LocalClock } from './localClock'
import type { Reading } from './rank'
import type { Moment } from './review'
import { reviewKey } from './exercises/deck'
import { loadSgf, resignResult, saveSgf } from './sgf'

/** The AI of a local game. ritual: the daily 9×9 (never moves the AI level); era, mentor: a Master of an era, the mentor on. */
export interface Bot { sign: Sign; rank: string; initiation?: true; ritual?: true; era?: number; mentor?: true; endgamePractice?: true }
/** What a write reads: the shown game, its AI, its clock, the player's level (the rank on the player's side). */
export interface Shown { game: Game; bot: Bot | null; clock: LocalClock | null; myRank: string }

const dates = new WeakMap<Game, number>() // the local games → when they began (0: not yet, set at the first move)
/** Marks a game as local: kept from its first move. `e`: its library entry, for a game reopened or restored. */
export function local(g: Game, e?: Pick<Entry, 'id' | 'date'>): Game {
  dates.set(g, e?.date ?? 0)
  if (e) library.bind(g, e.id)
  return g
}
export const isLocal = (g: Game) => dates.has(g)
/** An unfinished local game with moves: leaving it asks first (it stays in the library, unfinished). */
export const unfinished = (g: Game) => dates.has(g) && g.moves.length > 0 && !g.info.result

/** An entry of the library played again: an unfinished game against the AI or between two players, its AI from the entry. */
export function resumable(e: Entry): { bot: Bot | null } | null {
  if (e.result || (e.source !== 'ai' && e.source !== 'two')) return null
  return { bot: libraryBot(e) }
}

function libraryBot(e: Entry): Bot | null {
  if (e.source !== 'ai' || !e.me) return null
  const sign = -e.me as Sign
  if (e.initiation && e.size === 9) return { sign, rank: '', initiation: true }
  return { sign, rank: clampRank((sign === 1 ? e.black : e.white).rank), ...e.era !== undefined && { era: e.era }, ...e.mentor && { mentor: true }, ...e.endgamePractice && { endgamePractice: true } }
}

/** The original AI only at the main-line position where it resigned, live or reopened from My games. */
export function resignedOpponent(game: Game, bot: Bot | null, entry?: Entry): Bot | null {
  if (!game.info.result || !game.onMain || game.cursor !== game.moves.length || game.ended) return null
  const opponent = bot ?? (entry?.result === game.info.result ? libraryBot(entry) : null)
  if (!opponent || opponent.initiation || opponent.endgamePractice || game.toPlay !== opponent.sign || game.info.result !== resignResult(-opponent.sign as Sign)) return null
  return opponent
}

/** Keep the moves, setup and rule history in a separate, untimed game. Reloading the line detaches its SGF annotations too. */
export function practiseAfterResignation(original: Game, opponent: Bot): { game: Game; bot: Bot } {
  const game = loadSgf(saveSgf(original.branch(original.cursor)))
  delete game.info.result
  for (const prop of ['RE', 'TM', 'OT']) delete game.root.data[prop]
  return { game: local(game), bot: { sign: opponent.sign, rank: opponent.rank, ...opponent.era !== undefined && { era: opponent.era }, endgamePractice: true } }
}

/** The shown line as child indices from the root (a variation played on comes back as the shown line). */
const lineOf = (g: Game) => {
  const line = g.nodes.slice(1).map((n, i) => g.nodes[i].children.indexOf(n))
  while (line.length && line[line.length - 1] === 0) line.pop() // first children are implicit
  return line
}

/** What to write for a local game: its SGF, its entry (over the stored one: other fields stay), current.json (null once decided). */
export function snapshot(id: string, { game, bot, clock, myRank }: Shown, now: number, prev?: Entry) {
  const side = (s: Sign) => ({ name: s === 1 ? game.info.playerBlack : game.info.playerWhite, rank: bot && !bot.initiation ? (s === bot.sign ? bot.rank : prev?.[s === 1 ? 'black' : 'white']?.rank || myRank) : '' })
  const entry: Entry = { ...prev, ...library.entryOf(game, {
    id, source: bot ? 'ai' : 'two', me: bot ? -bot.sign as Sign : 0, date: dates.get(game) || now, black: side(1), white: side(-1),
    result: game.info.result, ...bot?.era !== undefined && { era: bot.era }, ...bot?.mentor && { mentor: prev?.mentor ?? { stops: 0 } },
    ...bot?.initiation && { initiation: true },
    ...bot?.endgamePractice && { endgamePractice: true },
  }) }
  const current: Current | null = game.info.result ? null : {
    id, cursor: game.cursor, line: lineOf(game), bot: bot && { ...bot, sign: bot.sign as 1 | -1 }, handicap: entry.handicap,
    clock: clock && sync(clock, null, now, clock.len), // paused, the running side charged
  }
  if (current) entry.resume = current
  else delete entry.resume
  return { sgf: saveSgf(game), entry, current }
}

/** The writer: call changed() after every change of the shown game; `get` gives the latest state when the write happens. */
export function keeper(out: Pick<typeof library, 'write' | 'setCurrent'> & Partial<Pick<typeof library, 'checkpoint'>> = library, delay = 500) {
  let timer: ReturnType<typeof setTimeout> | undefined, job: (() => void) | null = null, last: (() => void) | null = null, lastId = '', shown: Game | null = null
  const flush = () => { clearTimeout(timer); const j = job; job = null; j?.() }
  const close = () => {
    if (job) flush()
    else if (shown && !shown.info.result && library.idOf(shown) === lastId) last?.()
  }
  const report = (p: Promise<void>) => { p.catch(() => warnSave('save')) }
  return {
    flush,
    forget(id: string) {
      if (id !== lastId) return
      clearTimeout(timer); job = last = null; lastId = ''
    },
    /** Closing the app: the pending write, or the shown unfinished game written again, its clock charged up to now. */
    close,
    changed(get: () => Shown) {
      const s = get(), g = s.game
      if (g !== shown) { // another game: the last one's pending write first; an unfinished one is no longer the current game
        close() // include the clock time since the last autosave
        if (shown && !shown.info.result && library.idOf(shown) === lastId) report(out.setCurrent(null))
        shown = g
      }
      if (!dates.has(g) || !library.active(g)) return
      let id = library.idOf(g)
      if (!id && !g.moves.length) return // brand-new board, unlike a recorded game whose last move was undone
      if (!id) library.bind(g, id = library.newId(s.bot ? 'ai' : 'two'))
      if (!dates.get(g)) dates.set(g, Date.now())
      const key = id
      const live = library.guard(key)
      lastId = key
      job = last = () => {
        if (!live() || !library.active(g)) return
        const now = get(), x = snapshot(key, now.game === g ? now : s, Date.now(), library.get()?.find(e => e.id === key))
        if (out.checkpoint) report(out.checkpoint(x.sgf, x.entry, x.current))
        else { report(out.write(key, x.sgf, x.entry)); report(out.setCurrent(x.current)) }
      }
      clearTimeout(timer); timer = setTimeout(flush, delay)
      if (g.info.result) flush()
    },
  }
}

const nonnegative = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0
const clockSide = (s: unknown): s is LocalClock['b'] => !!s && typeof s === 'object'
  && 'main' in s && nonnegative(s.main) && 'period' in s && nonnegative(s.period)
  && 'periods' in s && nonnegative(s.periods) && Number.isInteger(s.periods)
const isClock = (c: unknown): c is LocalClock => !!c && typeof c === 'object'
  && 'spec' in c && clockSide(c.spec) && c.spec.period > 0 && 'b' in c && clockSide(c.b) && 'w' in c && clockSide(c.w)
  && 'len' in c && nonnegative(c.len) && 'since' in c && nonnegative(c.since)

/** The saved position and its SGF → the game at its cursor on its line, its AI, its clock paused. */
export function restore(c: Current, sgf: string | Game): { game: Game; bot: Bot | null; clock: LocalClock | null } {
  const game = typeof sgf === 'string' ? loadSgf(sgf) : sgf
  if (Array.isArray(c.line)) {
    for (const [depth, choice] of c.line.entries()) {
      const parent = game.nodes[depth]
      if (!Number.isInteger(choice) || !parent?.children[choice]) break
      if (choice) {
        game.goTo(depth + 1)
        game.switchVariation(choice) // follow the existing node, including comments and setup stones
      }
    }
  }
  game.goTo(Number.isInteger(c.cursor) ? c.cursor : game.moves.length)
  const b = c.bot
  if (b?.initiation === true && game.info.size === 9 && (b.sign === 1 || b.sign === -1))
    return { game, clock: null, bot: { sign: b.sign, rank: '', initiation: true } }
  return {
    game, clock: isClock(c.clock) ? { ...c.clock, turn: null } : null,
    bot: b && (b.sign === 1 || b.sign === -1) ? { sign: b.sign, rank: clampRank(b.rank), ...b.ritual && { ritual: true as const },
      ...typeof b.era === 'number' && { era: b.era }, ...b.mentor && { mentor: true as const }, ...b.endgamePractice === true && { endgamePractice: true as const } } : null,
  }
}

/** A pre-0.8.1 library entry only knows its main line and opponent; its elapsed times were never stored. */
export function resumeEntry(e: Entry, g: Game) {
  const fallback = resumable(e)
  if (!fallback || g.info.result) return null
  const r = e.resume?.id === e.id ? restore(e.resume, g) : { game: g, bot: fallback.bot, clock: null }
  local(r.game, e)
  return r
}

/** The unfinished game current.json points at, made local again under its id; null when there is none (a decided one is cleared). */
export async function resumeCurrent() {
  const c = await library.current()
  if (!c) return null
  const [sgf, xs] = await Promise.all([
    library.read(c.id).catch(e => { if ((e as { code?: string })?.code === 'library_not_found') void library.setCurrent(null); throw e }),
    library.load().catch(() => [] as Entry[]),
  ])
  const entry = xs.find(e => e.id === c.id)
  const r = restore(entry?.resume?.id === c.id ? entry.resume : c, sgf)
  if (r.game.info.result) { void library.setCurrent(null); return null }
  local(r.game, { id: c.id, date: entry?.date ?? 0 })
  return r
}

/** Calls flush when the page goes away (pagehide) or the app to the background: iOS and Android kill a suspended app
 * without any close event, so its game must already be written then. Returns the cleanup. */
export function onLeave(flush: () => void, w: EventTarget = window, d: EventTarget & { visibilityState: DocumentVisibilityState } = document) {
  const hidden = () => { if (d.visibilityState === 'hidden') flush() }
  w.addEventListener('pagehide', flush); d.addEventListener('visibilitychange', hidden)
  return () => { w.removeEventListener('pagehide', flush); d.removeEventListener('visibilitychange', hidden) }
}

/** Keeps the shown local game (in the app only) and, once at launch, hands back the unfinished one to restore. */
export function useCurrentGame(s: Shown, ver: number, onRestore: (r: Awaited<ReturnType<typeof restore>>) => void) {
  const k = useRef<ReturnType<typeof keeper> | null>(null), latest = useRef(s), first = useRef(s.game), restoreRef = useRef(onRestore)
  latest.current = s; restoreRef.current = onRestore
  useEffect(() => { if (inTauri()) (k.current ??= keeper()).changed(() => latest.current) }, [ver, s.game, s.bot, s.clock])
  useEffect(() => library.onDelete((id, phase) => {
    if (phase === 'start') k.current?.forget(id)
    else if (library.idOf(latest.current.game) === id) k.current?.changed(() => latest.current)
  }), [])
  useEffect(() => { // The native host waits for a positive acknowledgement before quitting or installing an update.
    if (!inTauri()) return
    const flush = () => { if (!library.replacingProfile()) k.current?.close() }
    const unregister = library.registerFlush(flush), stop = onLeave(flush)
    const release = () => { document.body.inert = false }
    // Windows can close an automatically restarted app before the WebView is ready.
    // Subscribe first, then recover an outstanding ticket. A concurrent event and
    // the reply can describe the same close, so each ticket is handled only once.
    let mounted = true, last = 0
    const acknowledge = async (ticket: number | null) => {
      if (!mounted || ticket === null || ticket <= last) return
      last = ticket
      document.body.inert = true
      let ok = false
      try { await library.flushWrites(); ok = true }
      catch { warnSave('save'); if (last === ticket) release() }
      try {
        const accepted = await call<boolean>('library_flush_ack', { ticket, ok })
        if (accepted === false && last === ticket) release()
      } catch { warnSave('save'); if (last === ticket) release() }
    }
    const listeners = [
      on<number>('library-flush', acknowledge),
      on('library-save-error', () => warnSave('save')),
      on('library-resume', release),
    ]
    void Promise.all(listeners).then(async () => {
      if (mounted) await acknowledge(await call<number | null>('library_flush_pending'))
    }).catch(e => {
      if (mounted && !(import.meta.env.DEV && (e as { code?: string })?.code === 'unmocked')) warnSave('save')
    })
    return () => { mounted = false; stop(); unregister(); listeners.forEach(off => off.then(f => f(), () => {})) }
  }, [])
  useEffect(() => {
    if (!inTauri()) return
    // only onto the launch's empty board: a game opened meanwhile (a file from Finder) wins
    resumeCurrent().then(r => { if (r && latest.current.game === first.current) restoreRef.current(r) }, e => console.error('resume', e))
  }, [])
}

/** A review (automatic or by hand) read: its positions, facts and moments in the 'review' sidecar (v2, leads kept for the
 * older readers), tied to the line read (`key`: reviewKey) and the side the moments were picked for; the entry marked reviewed. Only for
 * the entry's stored line: a variation's review stays in the session (Count and Mining read the sidecar against that SGF). */
export async function noteReview(id: string | undefined | Promise<string | undefined>, pos: (Pos | undefined)[], moments: Moment[], facts: Facts[], of: { key: string; side: Sign | 0 }, valid = library.guard(typeof id === 'string' ? id : undefined)) {
  const k = await id
  const live = library.guard(k)
  if (!k || !valid() || !live() || await library.readQueued(k).then(sgf => reviewKey(loadSgf(sgf))).catch(() => null) !== of.key || !live() || !valid()) return
  // a position never read (a review stopped short) is stored as null, and makes reviewData ignore the sidecar
  await library.setSidecar(k, 'review', { leads: pos.map(p => p?.lead ?? null), moments, v: 2, pos: pos as Pos[], facts, ...of } satisfies library.ReviewSidecar)
  if (live() && valid()) await library.patch(k, { review: { moments: moments.length } })
}
/** Record the player's rank only for a kept game that counts toward their level. */
export async function noteRank(id: string | undefined | Promise<string | undefined>, r: Reading, valid = library.guard(typeof id === 'string' ? id : undefined)) {
  const k = await id
  const live = library.guard(k)
  if (!k || !valid()) return
  const entry = (await library.load()).find(e => e.id === k)
  if (entry && !entry.mentor && !entry.initiation && !entry.endgamePractice && live() && valid()) await library.patch(k, { rankRead: r })
}
