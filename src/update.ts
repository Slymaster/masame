// In-app updates: the pure parts (stored settings, the once-a-day launch check). The Rust side checks, downloads,
// verifies the signature and installs; the webview only asks it to (update_check, update_install).

export const DAY = 24 * 60 * 60 * 1000

// A release may be newer but have no signed artifact for this installation.
export interface UpdateInfo { version: string; install: boolean; systemPackage?: 'deb' | 'rpm' | null }

export type UpdatePhase = ({ s: 'downloading'; pct: number | null; received?: number; total?: number | null } & UpdateInfo)
  | ({ s: 'verifying' | 'installing' } & UpdateInfo)
export type UpdateStatus = { s: 'idle' | 'checking' | 'latest' }
  | ({ s: 'available' } & UpdateInfo)
  | UpdatePhase
  | { s: 'error'; error: unknown; retry?: UpdateInfo }

export function inUpdate(u: UpdateStatus): u is UpdatePhase {
  return u.s === 'downloading' || u.s === 'verifying' || u.s === 'installing'
}

/** Only the native transfer can advance the UI. Ignore late packets and backwards transitions. */
export function updateProgress(u: UpdateStatus, e: { received: number; total: number | null } | 'verifying' | 'installing'): UpdateStatus {
  if (!inUpdate(u) || u.s === 'installing') return u
  if (e === 'installing') return { ...u, s: e }
  if (u.s !== 'downloading') return u
  if (e === 'verifying') return { ...u, s: e }
  const { received } = e
  if (!Number.isSafeInteger(received) || received < (u.received ?? 0)) return u
  const total = u.total ?? (e.total && e.total > 0 && Number.isSafeInteger(e.total) ? e.total : null)
  const pct = total ? Math.min(100, Math.floor(received / total * 100)) : null
  return { ...u, received, total, pct }
}

/** Stored update settings, coerced: checks are on unless turned off, the last check time is a finite number. */
export const updateSettings = (j: { autoUpdate?: unknown; updateChecked?: unknown }) => ({
  autoUpdate: j.autoUpdate !== false,
  updateChecked: typeof j.updateChecked === 'number' && Number.isFinite(j.updateChecked) ? j.updateChecked : 0,
})

/** A launch check is due a day after the last one; a clock set back counts as elapsed too. */
export const checkDue = (now: number, last: number) => Math.abs(now - last) >= DAY
