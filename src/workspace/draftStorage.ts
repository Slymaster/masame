import { MAX_SGF } from '../sgf'
import type { Snapshot } from './document'

export const DRAFT = 'masame.studyDraft'
type Draft = { v: 1; source: Snapshot; work: Snapshot; start?: number }

// WebKit counts both copies against the same small origin quota. The editable
// SGF always stays whole. For large studies only, reuse its shared ends to
// reconstruct the original. Both positions stay in a single atomic write.
// The portable profile continues to carry the two independent v1 snapshots.
const MIN_SHARED = 128 * 1024

export function localDraft(d: Draft, original?: string) {
  const full = () => original ?? JSON.stringify(d)
  const a = d.source.sgf, b = d.work.sgf, max = Math.min(a.length, b.length)
  if (max < MIN_SHARED || a.length > MAX_SGF || b.length > MAX_SGF) return full()
  let left = 0, right = 0
  if (a === b) left = max
  else {
    while (left < max && a.charCodeAt(left) === b.charCodeAt(left)) left++
    while (right < max - left && a.charCodeAt(a.length - 1 - right) === b.charCodeAt(b.length - 1 - right)) right++
  }
  if (left + right < MIN_SHARED) return full()
  const source = { ...d.source, sgf: undefined, shared: [left, a.slice(left, a.length - right), right] }
  return JSON.stringify({ ...d, v: 2, source })
}

export function readDraft(raw: string): Draft {
  const d = JSON.parse(raw)
  if (typeof d?.work?.sgf !== 'string' || !d.source) throw Error('Invalid draft')
  if (d.v === 1 && typeof d.source.sgf === 'string') return d
  const shared = d.source.shared
  if (d.v !== 2 || !Array.isArray(shared) || shared.length !== 3 || 'sgf' in d.source) throw Error('Invalid draft')
  const [left, middle, right] = shared, b = d.work.sgf
  if (!Number.isSafeInteger(left) || !Number.isSafeInteger(right) || left < 0 || right < 0 ||
      typeof middle !== 'string' || left + right > b.length || b.length > MAX_SGF ||
      left + middle.length + right > MAX_SGF) throw Error('Invalid draft')
  d.v = 1
  d.source.sgf = b.slice(0, left) + middle + b.slice(b.length - right)
  delete d.source.shared
  return d
}

/** Keep the original bytes of an uncompressed portable draft. */
export function portableDraft(raw: string) {
  return JSON.parse(raw)?.v === 1 ? raw : JSON.stringify(readDraft(raw))
}
