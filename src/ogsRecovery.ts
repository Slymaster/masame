// The inbox suppresses notifications older than ten minutes. Catch up separately via
// finished history, with a per-account cursor. Never recreate an explicitly deleted copy.
import type { Game, Sign } from './game'
import { call } from './katago'
import * as library from './library'
import * as ogs from './ogs'
import { protectedSource } from './ogsSafety'
import { loadSgf, MAX_SGF } from './sgf'

type Saved = (game: Game, side: Sign | 0, flags: { id: string }) => void
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>
interface Cursor { since: number; page: number; high: number }
const DAY = 86_400_000
const key = (player: number) => 'masame.ogs.history.' + player
const running = new Map<string, Promise<void>>()

function load(player: number, now: number, st: Storage): Cursor {
  try {
    const c = JSON.parse(st.getItem(key(player)) ?? 'null')
    if (Number.isFinite(c?.since) && c.since >= 0 && c.since <= now && Number.isFinite(c?.high) && c.high >= c.since &&
        Number.isSafeInteger(c?.page) && c.page > 0) return c
  } catch { /* first sync */ }
  // Never sweep a player's entire career on a new installation.
  return { since: now - DAY, page: 1, high: now - DAY }
}

/** One history page at a time. A failure or account switch cannot advance the cursor.
 * Dates are inclusive: two games can finish at the same timestamp. */
export async function recoverPage(player: number, active: () => boolean, recover: (row: ogs.GameRow) => Promise<void>,
    st: Storage = localStorage, pageOf = ogs.history, now = Date.now()): Promise<boolean> {
  const c = load(player, now, st)
  if (!active()) return false
  const { rows, more } = await pageOf(c.page)
  const ids = new Set<number>()
  let high = c.high, past = false
  for (const row of rows) {
    if (!active()) return false
    if (!row.result || !Number.isFinite(row.date) || !Number.isSafeInteger(row.id) || row.id <= 0) continue
    if (row.date < c.since) { past = true; continue }
    if (ids.has(row.id) || row.result === 'Void') continue
    ids.add(row.id)
    high = Math.max(high, Math.min(row.date, now))
    await recover(row)
  }
  if (!active()) return false
  const next = more && !past && rows.length > 0
  // The next sync also revisits the newest page if it changed while we paginated.
  const cursor: Cursor = next ? { ...c, page: c.page + 1, high } : { page: 1, since: high, high }
  try { st.setItem(key(player), JSON.stringify(cursor)) } catch { return false }
  return next
}

/** The socket's end notice and history can describe the same game. Share that in-flight import. */
export function recoverFinished(player: number, id: number, saved: Saved, side?: Sign, active = () => ogs.me?.id === player) {
  const entry = 'ogs-' + id, task = player + '/' + entry
  const existing = running.get(task)
  if (existing) return existing
  const guard = library.guard(entry)
  const valid = () => active() && guard()
  const work = (async () => {
    if (!valid()) return
    const entries = await library.load()
    if (!valid() || entries.some(e => e.id === entry || e.ogsId === id)) return
    if (!await call<boolean>('library_admit', { id: entry, reimport: false }) || !valid()) return
    // A notice alone is weaker than a row from the finished-only history endpoint.
    if (!side) {
      const info = await ogs.gameInfo(id)
      if (!valid() || !info.ended || !info.mine) return
    }
    const text = await ogs.sgf(id)
    if (!valid() || library.get()?.some(e => e.id === entry || e.ogsId === id)) return
    if (text.length > MAX_SGF) return
    let game: Game
    try { game = loadSgf(text) } catch { return } // a single unreadable record must not stall the whole history
    if (protectedSource(game) !== null || game.info.result === 'Void') return
    const color = side ?? (game.info.playerBlack === ogs.me?.username ? 1 : game.info.playerWhite === ogs.me?.username ? -1 : 0)
    const kept = await library.keep(game, 'ogs', color, { ogsId: id }, false)
    if (valid() && library.active(game)) saved(game, color, { id: kept })
  })().finally(() => { if (running.get(task) === work) running.delete(task) })
  running.set(task, work)
  return work
}

export function startRecovery(player: number, saved: Saved) {
  let stopped = false, timer: ReturnType<typeof setTimeout> | undefined, failures = 0
  const active = () => !stopped && ogs.me?.id === player && ogs.getStatus() === 'online'
  const step = async () => {
    try {
      const next = await recoverPage(player, active, row => recoverFinished(player, row.id, saved, row.color, active))
      failures = 0
      if (active() && next) timer = setTimeout(step, 15_000)
    } catch {
      if (active() && failures++ < 3) timer = setTimeout(step, 30_000 * failures)
    }
  }
  // Leave the critical reconnect path to the board, its clock and the active list.
  timer = setTimeout(step, 2500)
  return () => { stopped = true; if (timer) clearTimeout(timer) }
}
