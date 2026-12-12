import { readPortable, writePortable } from '../profileSave'
import type { Game, Vertex } from '../game'
import { loadSgf, saveSgf } from '../sgf'
import { protectedSource } from '../ogsSafety'

export interface Snapshot { sgf: string; path: number[]; cursor: number }
const DRAFT = 'masame.studyDraft'
export function snapshot(g: Game): Snapshot {
  return { sgf: saveSgf(g), cursor: g.cursor, path: g.nodes.slice(1).map((n, i) => g.nodes[i].children.indexOf(n)) }
}
/** Two leaves can have the same move number in the same SGF collection. */
export function sameOrigin(a: Snapshot, b: Snapshot) {
  return a.cursor === b.cursor && a.path.length === b.path.length && a.path.every((i, j) => i === b.path[j]) && a.sgf === b.sgf
}
/** Persist sibling indices all the way to the leaf, even when the cursor precedes a fork. */
export function restore(s: Snapshot) {
  const g = loadSgf(s.sgf)
  if (protectedSource(g) !== null || !Number.isInteger(s.cursor) || s.cursor < 0 || !Array.isArray(s.path)) throw Error('Invalid study')
  for (const [i, k] of s.path.entries()) {
    if (!Number.isInteger(k) || k < 0 || !g.nodes[i]?.children[k]) throw Error('Invalid path')
    if (k) { g.goTo(i + 1); g.switchVariation(k) }
  }
  if (s.path.length !== g.moves.length || s.cursor > g.moves.length) throw Error('Invalid cursor')
  g.goTo(s.cursor)
  return g
}

export class Study {
  readonly origin: Snapshot
  game: Game
  private past: Snapshot[] = []
  private future: Snapshot[] = []
  constructor(source: Game, work?: Snapshot) {
    this.origin = snapshot(source)
    this.game = restore(work ?? this.origin)
  }
  get canUndo() { return !!this.past.length }
  get canRedo() { return !!this.future.length }
  private record(before: Snapshot) {
    this.past.push(before); this.future = []
    let size = 0
    while (this.past.length > 30) this.past.shift()
    for (let i = this.past.length - 1; i >= 0; i--) {
      size += this.past[i].sgf.length
      if (size > 2_000_000 && i < this.past.length - 1) { this.past.splice(0, i + 1); break }
    }
  }
  play(v: Vertex | null) {
    const before = snapshot(this.game), r = this.game.play(v)
    if (r === 'ok') this.record(before)
    return r
  }
  annotate(text: string, continuing = false) {
    const g = this.game, data = g.nodes[g.cursor].data
    if ((data.C?.[0] ?? '') === text) return
    if (!continuing) this.record(snapshot(g))
    if (text) data.C = [text]
    else delete data.C
  }
  step(redo = false) {
    const [from, to] = redo ? [this.future, this.past] : [this.past, this.future]
    const s = from.pop()
    if (s) { to.push(snapshot(this.game)); this.game = restore(s) }
  }
  persist() {
    try {
      const current = readPortable(localStorage, DRAFT)
      if (current && JSON.parse(current)?.v !== 1) return false
      return writePortable(localStorage, DRAFT, JSON.stringify({ v: 1, source: this.origin, work: snapshot(this.game) }))
    } catch { return false }
  }
  static resume() {
    try {
      const j = JSON.parse(readPortable(localStorage, DRAFT) ?? 'null')
      return j?.v === 1 ? new Study(restore(j.source), j.work) : null
    } catch { return null }
  }
}
