import { readPortable, writePortable } from '../profileSave'
import type { Game, Vertex } from '../game'
import { loadSgf, saveSgf } from '../sgf'
import { drawMark, type Stroke } from './markup'
import { DRAFT, localDraft, readDraft } from './draftStorage'
import { protectedSource } from '../ogsSafety'

export interface Snapshot { sgf: string; path: number[]; cursor: number }
export function snapshot(g: Game, sgf = saveSgf(g)): Snapshot {
  return { sgf, cursor: g.cursor, path: g.nodes.slice(1).map((n, i) => g.nodes[i].children.indexOf(n)) }
}
/** Two leaves can have the same move number in the same SGF collection. */
export function sameOrigin(a: Snapshot, b: Snapshot) {
  return a.cursor === b.cursor && a.path.length === b.path.length && a.path.every((i, j) => i === b.path[j]) && a.sgf === b.sgf
}
/** Persist sibling indices all the way to the leaf, even when the cursor precedes a fork. */
export function restore(s: Snapshot) {
  const g = loadSgf(s.sgf)
  if (protectedSource(g) !== null || !Array.isArray(s.path) || !g.goToPath(s.path, s.cursor) ||
    s.path.length !== g.moves.length) throw Error('Invalid study')
  return g
}

export class Study {
  readonly origin: Snapshot
  readonly start: number
  readonly startNumber: number
  game: Game
  // Browsing never changes the SGF. Only Study edits its tree. Reuse its text
  // while still persisting every cursor/branch change before returning to the UI.
  private encoded?: string
  private current() { return snapshot(this.game, this.encoded ??= saveSgf(this.game)) }
  private past: Snapshot[] = []
  private future: Snapshot[] = []
  constructor(source: Game, work?: Snapshot, start = source.cursor) {
    this.origin = snapshot(source)
    // A review may start the study at an earlier decision on the source line.
    this.start = Number.isInteger(start) && start >= 0 && start <= source.moves.length ? start : source.cursor
    this.startNumber = source.moveNumber(this.start)
    this.game = restore(work ?? this.origin)
    if (!work) this.game.goTo(this.start)
  }
  get atStart() {
    if (this.game.cursor !== this.start) return false
    const { nodes } = this.game
    for (let i = 0; i < this.start; i++) {
      if (nodes[i].children[this.origin.path[i]] !== nodes[i + 1]) return false
    }
    return true
  }
  /** Navigation only. Preserve the draft tree, comments and both edit stacks. */
  returnToStart() { return this.game.goToPath(this.origin.path, this.start) }
  get canUndo() { return !!this.past.length }
  get canRedo() { return !!this.future.length }
  private record(before: Snapshot) {
    this.encoded = undefined
    this.past.push(before); this.future = []
    let size = 0
    while (this.past.length > 30) this.past.shift()
    for (let i = this.past.length - 1; i >= 0; i--) {
      size += this.past[i].sgf.length
      if (size > 2_000_000 && i < this.past.length - 1) { this.past.splice(0, i + 1); break }
    }
  }
  play(v: Vertex | null) {
    const before = this.current(), r = this.game.play(v)
    if (r === 'ok') this.record(before)
    return r
  }
  mark(stroke: Stroke) {
    const g = this.game, node = g.nodes[g.cursor]
    const next = drawMark(node.data, g.info.size, stroke)
    if (next === node.data) return false
    this.record(this.current())
    node.data = next
    return true
  }
  annotate(text: string, continuing = false) {
    const g = this.game, data = g.nodes[g.cursor].data
    if ((data.C?.[0] ?? '') === text) return
    if (!continuing) this.record(this.current())
    else this.encoded = undefined
    if (text) data.C = [text]
    else delete data.C
  }
  step(redo = false) {
    const [from, to] = redo ? [this.future, this.past] : [this.past, this.future]
    const s = from.pop()
    if (s) { to.push(this.current()); this.game = restore(s); this.encoded = undefined }
  }
  persist(mode: 'edit' | 'replace' = 'edit') {
    try {
      const current = readPortable(localStorage, DRAFT)
      if (current !== null) readDraft(current) // Never overwrite an unknown format.
      const raw = localDraft({
        v: 1, source: this.origin, work: this.current(), start: this.start !== this.origin.cursor ? this.start : undefined,
      })
      // A refused replacement must never come back on a later retry or quit.
      return writePortable(localStorage, DRAFT, raw, mode === 'replace' ? 'keep' : 'retry')
    } catch { return false }
  }
  static resume() {
    try {
      const raw = readPortable(localStorage, DRAFT)
      if (raw === null) return null
      const j = readDraft(raw)
      return new Study(restore(j.source), j.work, j.start)
    } catch { return null }
  }
}
