type Point = { x: number; y: number }
export type TouchAction =
  | { type: 'orbit'; dx: number; dy: number }
  | { type: 'pinch'; x0: number; y0: number; x1: number; y1: number; scale: number }

const TAP_SLOP = 8 // CSS pixels from the initial contact, including on pointerup
const near = (a: Point, x: number, y: number) => Math.hypot(a.x - x, a.y - y) < TAP_SLOP

/** A second finger rules out both tap and orbit until every finger has lifted. */
export class TouchGesture {
  private points = new Map<number, Point>()
  private single: Point | 'orbit' | null = null // initial tap point, a drag, or no single-finger action

  get active() { return this.points.size > 0 }

  down(id: number, x: number, y: number) {
    const p = { x, y }
    this.single = this.active ? null : p
    this.points.set(id, p)
  }

  move(id: number, x: number, y: number): TouchAction | null {
    const prev = this.points.get(id)
    if (!prev || (prev.x === x && prev.y === y)) return null
    const next = { x, y }
    this.points.set(id, next)
    if (this.single) {
      const from = this.single === 'orbit' ? prev : this.single
      if (this.single !== 'orbit' && near(from, x, y)) return null
      this.single = 'orbit'
      return { type: 'orbit', dx: x - from.x, dy: y - from.y }
    }
    if (this.points.size !== 2) return null
    const [a, b] = this.points.values(), other = a === next ? b : a
    const before = Math.hypot(prev.x - other.x, prev.y - other.y), after = Math.hypot(x - other.x, y - other.y)
    return {
      type: 'pinch',
      x0: (prev.x + other.x) / 2, y0: (prev.y + other.y) / 2,
      x1: (x + other.x) / 2, y1: (y + other.y) / 2,
      scale: before && after ? before / after : 1, // zoomAt takes the inverse of the spread
    }
  }

  /** Only a true result may be forwarded to the board's tap-to-confirm logic. */
  up(id: number, x: number, y: number): boolean {
    const tap = this.points.has(id) && this.single !== null && this.single !== 'orbit' && near(this.single, x, y)
    this.cancel(id)
    return tap
  }

  cancel(id: number) {
    // lostpointercapture also follows normal pointerup. Only a still-live contact was interrupted.
    if (!this.points.delete(id)) return false
    if (!this.active) this.single = null
    return true
  }

  reset() {
    this.points.clear()
    this.single = null
  }
}
