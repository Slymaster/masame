// The library: every game played or opened lives on this machine, as an SGF file per game plus one index, in the app
// data dir's games/ folder (Rust: src-tauri/src/library.rs). Outside the app every call rejects, and Mes parties says so.
// One store for the whole UI (Mes parties, Apprendre, Progrès), loaded once; every write goes through one queue, in order.
import { parse, stringify } from '@sabaki/sgf'
import type { Facts, Pos } from './classify'
import type { Game, Sign } from './game'
import { hash64 } from './joseki/sym'
import { call } from './katago'
import type { Reading } from './rank'
import type { Moment } from './review'
import { loadSgf, saveSgf } from './sgf'
import { pendingSave, retrySaves } from './profileSave'
import { LocalizedError, type Msg } from './i18n'
import { ui } from './i18n/ui'
import { protectedSource } from './ogsSafety'
import { fileMetadata, mainLineKey, originOf, servers, validOrigin, type Origin } from './archives/provenance'

export type Source = 'ai' | 'two' | 'ogs' | 'file' | 'position'
export interface Side { name: string; rank: string }
export interface Entry {
  id: string // [A-Za-z0-9_-]{1,64}: the file name too (see newId)
  date: number // when the game began (ms since the epoch)
  source: Source
  fileServer?: Origin // descriptive provenance only, independent of native OGS session fields
  fileLine?: string // possible repetition, never used to replace an SGF
  favorite?: boolean
  title?: string // SGF game name (GN), or its event (EV). Legacy indexes need no migration.
  size: number; komi: number; handicap: number
  black: Side; white: Side
  me: 1 | -1 | 0 // the player's colour; 0: a two-player game, or a file without the player's name
  resume?: Current // the last position and paused clock of this unfinished local game
  result?: string // SGF RE ("B+R", "W+4.5", "0"); absent while unfinished
  ogsId?: number
  era?: number // against a Master of an era (B1)
  initiation?: true // lightweight offline opponent, never ranked
  endgamePractice?: true // an independent, unranked continuation after the bot resigned
  mentor?: { stops: number } // played with the mentor on (B2): a lesson, never a rank reading
  rankRead?: Reading // the player's rank read in their moves
  classic?: true // kept from Les Classiques: judged at pro level for both sides
  review?: { moments: number } // reviewed (automatically or by hand): its leads and moments are in the 'review' sidecar
  memory?: { recalled: number; total: number; helps: number } // replayed from memory (C2), the best run
  counted?: number // positions of this game counted so far (C1)
  added?: number // a file: when it entered the library (the monthly letter counts it then, not at its SGF date)
}
/** The 'review' sidecar (<id>.review.json): the scan's leads per move (Black's lead, null where unread) and the moments;
 * v2 adds what the move classifier needs: a Pos per position and Facts per move (ownership maps are never stored), the
 * line read (reviewKey: a variation or an undone line is another record) and the side the moments were picked for. */
export interface ReviewSidecar { leads: (number | null)[]; moments: Moment[]; v?: 2; pos?: Pos[]; facts?: Facts[]; key?: string; side?: Sign | 0 }
export interface ReviewData { key: string; side: Sign | 0; pos: Pos[]; facts: Facts[]; moments: Moment[] }
/** current.json: the unfinished local game to restore at launch (A1). */
export interface Current {
  id: string; cursor: number
  line?: number[] // the shown line, as child indices from the root (absent: the main line)
  bot: { sign: 1 | -1; rank: string; initiation?: true; ritual?: true; era?: number; mentor?: boolean; endgamePractice?: true } | null
  clock: unknown // the local clock's state (src/localClock.ts), or null
  handicap: number
}

export const PAGE = 50 // Mes parties shows the list 50 rows at a time ("See more")

// ---------- the Rust commands ----------
const listAll = () => call<Entry[]>('library_list') // newest first; a corrupt entry is skipped by Rust
export const read = (id: string) => call<string>('library_read', { id })
export const sidecar = <T>(id: string, name: string) => call<T | null>('library_sidecar_read', { id, name })
export const current = () => call<Current | null>('library_current_read')

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
/** A reviewed game's classification data, so it reopens without a scan; null for a v1 sidecar (leads only), none, or a
 * damaged one (anything off the board of `size`, or moments outside the positions read). */
export async function reviewData(id: string, size: number): Promise<ReviewData | null> {
  const r = await sidecar<ReviewSidecar>(id, 'review')
  const vert = (v: unknown) => v === null || Array.isArray(v) && v.length === 2 && v.every(c => Number.isInteger(c) && c >= 0 && c < size)
  const line = (l: unknown) => Array.isArray(l) && l.every(vert), map = (m: unknown) => m === null || Array.isArray(m) && m.every(num)
  const isPos = (p: Pos) => !!p && num(p.lead) && num(p.u) && line(p.pv) && Array.isArray(p.cands)
    && p.cands.every(c => !!c && vert(c.v) && num(c.lead) && num(c.visits) && num(c.prior))
  const isFacts = (f: Facts) => !!f && num(f.sac) && typeof f.book === 'boolean'
  const n = Array.isArray(r?.facts) ? r.facts.length : -1
  const isMoment = (m: Moment) => !!m && Number.isInteger(m.at) && m.at >= 0 && m.at < n && (m.sign === 1 || m.sign === -1) && num(m.loss) && num(m.lead)
    && line(m.punish) && line(m.better) && !!m.punish[0] && !!m.better[0] && map(m.lost) && map(m.kept) // a real moment opens both lines with a stone
  return r?.v === 2 && typeof r.key === 'string' && (r.side === 1 || r.side === -1 || r.side === 0) && Array.isArray(r.pos) && r.pos.length === n + 1
    && r.pos.every(isPos) && r.facts!.every(isFacts) && Array.isArray(r.moments) && r.moments.every(isMoment)
    ? { key: r.key, side: r.side, pos: r.pos, facts: r.facts!, moments: r.moments } : null
}

// ---------- one queue for every write ----------
let queue: Promise<unknown> = Promise.resolve()
let flushCurrent: (() => void) | null = null
let replacing = false
export const replacingProfile = () => replacing
export function registerFlush(fn: () => void) {
  flushCurrent = fn
  return () => { if (flushCurrent === fn) flushCurrent = null }
}
/** Drain a moving queue. A write completing may schedule another write (e.g. a sidecar then its index badge). */
export async function flushWrites() {
  if (replacing) throw new Error('profile_busy')
  flushCurrent?.()
  for (;;) {
    const tail = queue
    // A failed operation reports to its own caller. A retained checkpoint is
    // retried below even when the last attempt rejected the queue's tail.
    await tail.catch(() => {})
    if (tail === queue) break
  }
  await retrySaves()
  await queue.catch(() => {})
}
/** Place profile actions on the library queue too. The old WebView can never save over a restored profile. */
export async function profileAction<T>(fn: () => Promise<T>, replace = false) {
  await flushWrites()
  return queued(async () => {
    if (replace) replacing = true
    try { return await fn() } catch (e) { if (replace) replacing = false; throw e }
  })
}
const queued = <T>(f: () => Promise<T>): Promise<T> => { const r = queue.catch(() => {}).then(f); queue = r; return r }

// A deletion invalidates work already running, even if it fails or the same OGS game is imported again later.
const epochs = new Map<string, number>(), incarnations = new Map<string, number>()
const blocked = new Set<string>(), removing = new Map<string, Promise<void>>()
type DeletePhase = 'start' | 'failed'
const deletions = new Set<(id: string, phase: DeletePhase) => void>()
export const onDelete = (f: (id: string, phase: DeletePhase) => void) => { deletions.add(f); return () => { deletions.delete(f) } }
export const writable = (id: string) => !replacing && !blocked.has(id)
export const guard = (id?: string): (() => boolean) => {
  const epoch = id ? epochs.get(id) : undefined
  return () => !id || writable(id) && epochs.get(id) === epoch
}

/** The game's SGF (null: unchanged) and its entry (null: unchanged); the entry also updates the store at once. */
export function write(id: string, sgf: string | null, entry: Entry | null, current?: Current | null): Promise<void> {
  if (!writable(id)) return Promise.resolve()
  const previous = entries?.find(e => e.id === id) ?? early.get(id) ?? null
  if (entry) change(id, entry)
  return queued(() => current === undefined ? call<void>('library_write', { id, sgf, entry })
    : call<void>('library_checkpoint', { sgf, entry, current })).catch(e => {
    if (entry && (entries ? entries.find(x => x.id === id) === entry : early.get(id) === entry)) change(id, previous)
    throw e
  })
}
// A retry saves the old game, but must never move the launch pointer back
// from a newer game or undo a deliberate clear of the current position.
let currentRevision = 0
/** A failed checkpoint keeps its exact payload for retry, even after another game is opened. */
export function checkpoint(sgf: string, entry: Entry, current: Current | null): Promise<void> {
  if (!writable(entry.id)) return Promise.resolve()
  const key = 'game:' + entry.id, valid = guard(entry.id), revision = ++currentRevision
  const save = () => write(entry.id, sgf, entry, revision === currentRevision ? current : undefined).then(() => {
    pendingSave(key)
    if (revision === currentRevision) pendingSave('current')
  }, e => {
    if (valid()) pendingSave(key, save)
    throw e
  })
  return save()
}
/** Merges fields into a stored entry (memory score, counted, rankRead…), loading the index first if needed; unknown ids are ignored. */
export function patch(id: string, p: Partial<Omit<Entry, 'id'>>): Promise<void> {
  const live = guard(id)
  if (!entries) return load().then(() => { if (live()) return patch(id, p) })
  const e = entries.find(x => x.id === id)
  if (!e) return Promise.resolve()
  const title = learned.get(e)
  return write(id, null, { ...e, ...title && { title }, ...p })
}
export function remove(id: string): Promise<void> {
  const pending = removing.get(id)
  if (pending) return pending
  blocked.add(id)
  epochs.set(id, (epochs.get(id) ?? 0) + 1)
  deletions.forEach(f => f(id, 'start'))
  const done = queued(() => call<void>('library_delete', { id })).then(() => {
    incarnations.set(id, (incarnations.get(id) ?? 0) + 1)
    change(id, null)
    pendingSave('game:' + id)
  }, e => { blocked.delete(id); deletions.forEach(f => f(id, 'failed')); throw e }).finally(() => { removing.delete(id) })
  removing.set(id, done)
  return done
}
/** The stored SGF, read after the writes queued before it (a game just kept or saved). */
export const readQueued = (id: string) => queued(() => read(id))
export const setSidecar = (id: string, name: string, json: unknown) => writable(id) ? queued(() => call<void>('library_sidecar_write', { id, name, json })) : Promise.resolve()
export function setCurrent(c: Current | null) {
  if (replacing || (c && !writable(c.id))) return Promise.resolve()
  const revision = ++currentRevision
  const save = (): Promise<void> => {
    if (revision !== currentRevision || (c && !writable(c.id))) { pendingSave('current'); return Promise.resolve() }
    return queued(() => call<void>('library_current_write', { json: c })).then(() => pendingSave('current'), e => {
      if (revision === currentRevision) pendingSave('current', save)
      throw e
    })
  }
  return save()
}

// ---------- the store (for useSyncExternalStore) ----------
let entries: Entry[] | null = null // null: not loaded yet
let loading: Promise<Entry[]> | null = null
// Changes made before the index is loaded (null: removed), applied over it once it is: the list may predate them.
const early = new Map<string, Entry | null>()
const subs = new Set<() => void>()
const set = (v: Entry[]) => { entries = v; subs.forEach(f => f()) }
const applied = (xs: Entry[], id: string, e: Entry | null) => e ? upsert(xs, e) : xs.filter(x => x.id !== id)
function change(id: string, e: Entry | null) { if (entries) set(applied(entries, id, e)); else early.set(id, e) }
/** Newest first; an entry with the same id is replaced. */
export const upsert = (xs: Entry[], e: Entry) => [e, ...xs.filter(x => x.id !== e.id)].sort((a, b) => b.date - a.date)
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const get = () => entries
/** Loads the index once (again after a failure). */
export function load(): Promise<Entry[]> {
  if (entries) return Promise.resolve(entries)
  return loading ??= listAll().then(async xs => {
    for (let i = 0; i < xs.length; i++) {
      const e = xs[i] as Entry & { recoverMetadata?: boolean }
      if (!e.recoverMetadata) continue
      try {
        const g = loadSgf(await read(e.id))
        const recovered = entryOf(g, { id: e.id, source: e.source, me: 0, date: e.date, ...(e.ogsId && { ogsId: e.ogsId }) })
        if (writable(e.id) && !early.has(e.id)) { await write(e.id, null, recovered); xs[i] = recovered }
      } catch { /* an unreadable legacy record remains listed and can still be recovered */ }
    }
    for (const [id, e] of early) xs = applied(xs, id, e)
    early.clear()
    set(xs)
    return xs
  }).finally(() => { loading = null })
}

/** A fresh id: the source's letter, the time and a random tail; an OGS game keeps its OGS id, a file its content hash. */
export function newId(source: Source, o: { ogsId?: number; hash?: string; now?: number } = {}): string {
  if (source === 'ogs' && o.ogsId !== undefined) return `ogs-${o.ogsId}`
  if (source === 'file' && o.hash) return `file-${o.hash}`
  return `${source}-${(o.now ?? Date.now()).toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

// ---------- a game and its entry ----------
const ids = new WeakMap<Game, string>()
const boundAt = new WeakMap<Game, number>()
const rejected = new WeakSet<Game>() // a denied automatic copy stays invalid even after a later explicit import
const admitting = new WeakSet<Game>()
/** The id a shown game is kept under in the library, once it entered it. */
export const idOf = (g: Game) => ids.get(g)
/** Ties a game to its library id (a game opened from the library, a local game given its id at its first move). */
export const bind = (g: Game, id: string) => { ids.set(g, id); boundAt.set(g, incarnations.get(id) ?? 0) }
/** An old board cannot resurrect a deleted record, including after an explicit reimport of the same id. */
export const active = (g: Game) => { const id = ids.get(g); return !rejected.has(g) && !admitting.has(g) && (!id || writable(id) && boundAt.get(g) === (incarnations.get(id) ?? 0)) }

// The SGF stays intact. Bound a display line even when an author pasted a long text into GN.
function cleanTitle(raw: unknown) {
  if (typeof raw !== 'string') return undefined
  const name = raw.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069\s]+/gu, ' ').trim()
  if (!name || name.length <= 160) return name || undefined
  const chars = Array.from(name.slice(0, 322))
  return chars.length > 160 ? chars.slice(0, 159).join('').trimEnd() + '…' : name
}
export const gameTitle = (g: Game) => cleanTitle(g.root.data.GN?.[0]) ?? cleanTitle(g.root.data.EV?.[0])
// Learn the title of a legacy copy on an explicit read only. Do not reindex the disk or replace
// an optimistic entry object (write's rollback compares by identity). Removed entries can be collected.
const learned = new WeakMap<Entry, string>()
export const displayTitle = (e: Entry) => cleanTitle(e.title) ?? learned.get(e)
export function rememberTitle(id: string, g: Game) {
  const e = entries?.find(row => row.id === id)
  if (!entries || !e || !writable(id) || displayTitle(e)) return
  const title = gameTitle(g)
  if (!title) return
  learned.set(e, title)
  set([...entries])
}

// Read missing pre-1.3 file metadata only when the file filter or the import
// panel needs it. Leave disk, recent order and optimistic write identities intact.
const legacyFile = new WeakMap<Entry, ReturnType<typeof fileMetadata>>()
export function fileOrigin(e: Entry): Origin | undefined {
  if (e.source !== 'file' || e.ogsId !== undefined) return
  return validOrigin(e.fileServer) ? e.fileServer : legacyFile.get(e)?.fileServer ?? 'unknown'
}

export const needsFileOrigin = (e: Entry) =>
  e.source === 'file' && e.ogsId === undefined && !validOrigin(e.fileServer) && !legacyFile.has(e)
export async function learnFileOrigins(live: () => boolean) {
  let changed = false, skipped = 0
  for (const e of entries ?? []) {
    if (!live()) return
    if (!needsFileOrigin(e)) continue
    const valid = guard(e.id)
    try {
      const text = await readQueued(e.id)
      if (!live()) return
      if (!valid()) continue
      const g = loadSgf(text)
      if (protectedSource(g) !== null) continue
      legacyFile.set(e, fileMetadata(g))
      changed = true
    } catch { skipped++ }
  }
  if (live() && changed && entries) set([...entries])
  return skipped
}

export function inspectFile(g: Game, xs: Entry[] | null = entries) {
  if (protectedSource(g) !== null) return
  const id = newId('file', { hash: hash64(saveSgf(g)) })
  const exact = xs?.find(e => e.source === 'file' && e.ogsId === undefined && e.id === id)
  const line = !exact && mainLineKey(g)
  const similar = line ? xs?.find(e => e.source === 'file' && e.ogsId === undefined &&
    (e.fileLine ?? legacyFile.get(e)?.fileLine) === line) : undefined
  return { exact, similar, origin: exact && fileOrigin(exact) !== 'unknown' ? fileOrigin(exact)! : originOf(g) }
}

/** A short non-blocking note for the existing Open command. Nothing is kept until requested. */
export function importHint(g: Game): Msg | undefined {
  const info = inspectFile(g)
  if (!info) return
  return d => [
    info.origin === 'unknown' ? 'SGF' : servers[info.origin],
    g.info.result && d.resultShort(g.info.result),
    info.exact ? ui('Déjà dans Mes parties', 'Already in My games', 'Ya en Mis partidas', 'Já está em Minhas partidas', '我的棋局中已存在')
      : info.similar ? ui('Même ligne dans Mes parties', 'Same line in My games', 'Misma línea en Mis partidas',
        'Mesma linha em Minhas partidas', '我的棋局中有相同手顺')
        : ui('Conserver dans Mes parties', 'Keep via My games', 'Guardar desde Mis partidas', 'Salvar em Minhas partidas', '可在我的棋局中保存'),
  ].filter(Boolean).join(' · ')
}

/** An entry for a game, from its info and its SGF root properties (BR/WR ranks, HA, DT); `o` sets or overrides the rest. */
export function entryOf(g: Game, o: { id: string; source: Source; me: Sign | 0 } & Partial<Entry>): Entry {
  const d = g.root.data, first = (k: string) => d[k]?.[0] ?? ''
  // "2026-10-14", or a range "2026-10-14,15": its first day, a local date (Date.parse would read it as UTC midnight)
  const [y, m, day] = first('DT').slice(0, 10).split('-').map(Number), dt = m && day ? new Date(y, m - 1, day).getTime() : NaN
  const ha = parseInt(first('HA'), 10), title = gameTitle(g)
  return {
    date: Number.isFinite(dt) ? dt : Date.now(), size: g.info.size, komi: g.info.komi, handicap: ha >= 2 ? ha : 0,
    black: { name: g.info.playerBlack, rank: first('BR') }, white: { name: g.info.playerWhite, rank: first('WR') },
    ...title && { title }, ...g.info.result && { result: g.info.result }, ...o,
  }
}

/**
 * Keeps a game once — a file explicitly kept, reviewed, replayed from memory or guessed, an OGS game imported — and
 * returns its id. A file is keyed by its content, so opening the same file again finds the same entry.
 */
export async function keep(g: Game, source: Source, me: Sign | 0, extra: Partial<Entry> = {}, reimport = true): Promise<string> {
  const known = ids.get(g)
  if (known) return known
  const sgf = saveSgf(g), id = newId(source, { ogsId: extra.ogsId, hash: source === 'file' ? hash64(sgf) : undefined })
  if (!reimport && blocked.has(id)) { bind(g, id); rejected.add(g); return id }
  if (removing.has(id)) throw new LocalizedError(d => d.gamesDeleting)
  // Invalidate older work before binding the explicit new board, so its own review captures the new generation.
  if (source === 'ogs' && reimport) epochs.set(id, (epochs.get(id) ?? 0) + 1)
  const epoch = epochs.get(id), live = guard(id)
  bind(g, id)
  if (source === 'ogs') {
    admitting.add(g)
    let admitted: boolean
    try { admitted = await queued(async () => {
      if (epochs.get(id) !== epoch || removing.has(id)) return false
      const allowed = await call<boolean>('library_admit', { id, reimport })
      if (epochs.get(id) !== epoch || removing.has(id)) return false
      if (allowed !== true) { blocked.add(id); return false }
      blocked.delete(id)
      return true
    }) }
    catch (e) { admitting.delete(g); rejected.add(g); throw e }
    if (!admitted) { admitting.delete(g); rejected.add(g); return id }
  }
  else blocked.delete(id) // a new Game object is an explicit import; an already bound board never gets here
  const importedRules = source === 'ogs' && reimport ? g.info.rules : undefined
  try {
    // A failed index read cannot establish that an annotated copy is absent.
    const xs = source === 'file' || importedRules?.trim() ? await load() : await load().catch(() => null)
    if (live() && !xs?.some(e => e.id === id)) await write(id, sgf, entryOf(g, { id, source, me, ...source === 'file' && { added: Date.now(), ...fileMetadata(g) }, ...extra }))
    else if (live() && source === 'file') rememberTitle(id, g)
    else if (live() && importedRules?.trim()) {
      // A live game kept by an older version may be missing RU. Change only the stored root's
      // rule declaration: local notes, variations, the index and its progress belong to this copy.
      await queued(async () => {
        if (!live()) return
        const stored = await read(id)
        if (!live()) return
        const trees = parse(stored), root = trees[0]
        if (!root || !Object.keys(root.data).length) throw new LocalizedError(d => d.sgfNotGame)
        if (root.data.RU?.[0] === importedRules) return
        root.data.RU = [importedRules]
        await call<void>('library_write', { id, sgf: stringify(trees), entry: null })
      })
    }
    if (!live()) rejected.add(g) // superseded while reading: this board must not start another automatic review
  } catch (e) {
    // Roll back the optimistic binding too. A retry on this very file must actually write it.
    // A deleted board or an OGS admission failure must remain invalid.
    if (source === 'file' && live() && ids.get(g) === id) { ids.delete(g); boundAt.delete(g) }
    else rejected.add(g)
    throw e
  } finally { admitting.delete(g) }
  return id
}

/** A game saved again (a position played on after Terminer): its SGF now replaces its kept copy, kept first when new. */
export async function rewrite(g: Game, source: Source, me: Sign | 0): Promise<string> {
  const id = ids.get(g)
  if (!id) return keep(g, source, me)
  const live = guard(id)
  const prev = (await load().catch(() => null))?.find(e => e.id === id)
  if (live() && active(g)) await write(id, saveSgf(g), { ...prev, ...entryOf(g, { id, source, me, ...prev && { date: prev.date } }) })
  return id
}
