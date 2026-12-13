// Errors remain visible until the failed value (or a newer one for that key)
// is saved. A later successful, unrelated write must not hide an earlier loss.
type Retry = () => void | Promise<void>
type Warning = 'save' | 'backup' | 'reverted' | 'recovered' | null
const problems = new Map<string, Retry>()
const listeners = new Set<() => void>()
const unsaved = new WeakMap<object, Map<string, string>>()
let notice: Warning = null
const changed = () => listeners.forEach(f => f())
export const subscribeSave = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export const saveWarning = (): Warning => problems.size ? 'save' : notice
export const onlyPendingSave = (key: string) => problems.size === 1 && problems.has(key) && notice !== 'save'
export function warnSave(message: Warning) { notice = message; changed() }
export function pendingSave(key: string, retry?: Retry) {
  if (retry) problems.set(key, retry)
  else if (!problems.delete(key)) return
  changed()
}
export async function retrySaves() {
  for (const [key, retry] of [...problems]) if (problems.get(key) === retry) await retry()
  if (problems.size) throw new Error('save_pending')
}
export function writePortable(st: Pick<Storage, 'setItem'>, key: string, raw: string, onFailure: 'retry' | 'keep' = 'retry') {
  try {
    st.setItem(key, raw)
    unsaved.get(st)?.delete(key)
    pendingSave(key)
    return true
  } catch {
    // A failed replacement leaves both the disk copy and any earlier pending edit alone.
    if (onFailure === 'keep') return false
    let values = unsaved.get(st)
    if (!values) { values = new Map(); unsaved.set(st, values) }
    values.set(key, raw)
    pendingSave(key, () => { writePortable(st, key, raw) })
    return false
  }
}

/** Append-only stores (e.g. the journal) must build on the latest in-memory
 * value after a quota failure. Otherwise a second answer loses the first. */
export function readPortable(st: Pick<Storage, 'getItem'>, key: string) {
  return unsaved.get(st)?.get(key) ?? st.getItem(key)
}
