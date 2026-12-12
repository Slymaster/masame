// Local measurements of real rendered frames. No permanent RAF, no synthetic
// workload, no IPC for diagnostics and no record of positions or player names.
type Renderer = '2D' | '3D'
type Phase = 'motion' | 'ambient' | 'still'
export const FRAME_WINDOW = 360, ENGINE_WINDOW = 120

class Series {
  private values: number[] = []
  private cursor = 0
  constructor(private capacity: number) {}
  record(n: number) {
    if (n > 0 && Number.isFinite(n)) {
      this.values[this.cursor] = n
      this.cursor = (this.cursor + 1) % this.capacity
    }
  }
  summarize() {
    const { length: n } = this.values
    const sorted = [...this.values].sort((a,b) => a - b)
    const p95 = n ? sorted[Math.ceil(n * 0.95) - 1] : null
    const rate = n ? 1000 * n / sorted.reduce((sum, x) => sum + x, 0) : null
    return { n, p95, rate }
  }
}

export class StudioMeter {
  private motion = new Series(FRAME_WINDOW)
  private parallel = new Series(FRAME_WINDOW)
  private alone = new Series(FRAME_WINDOW)
  private ambient = new Series(FRAME_WINDOW)
  private latency = new Series(ENGINE_WINDOW)
  private last: { at: number; renderer: Renderer; phase: Phase; engine: boolean } | null = null
  private pending = 0
  private errors = 0
  private frames = 0
  private busySince: number | null = null
  private busyMs = 0
  private generation = 0
  frame(renderer: Renderer, at: number, phase: Phase) {
    if (!Number.isFinite(at)) return
    const prev = this.last, engine = this.pending > 0
    if (prev && prev.renderer !== renderer) {
      this.motion = new Series(FRAME_WINDOW); this.alone = new Series(FRAME_WINDOW)
      this.parallel = new Series(FRAME_WINDOW); this.ambient = new Series(FRAME_WINDOW)
    }
    // Only the next frame requested by the previous frame is timed. The slow
    // wait for a human move never appears as a slow frame.
    if (prev?.renderer === renderer && prev.phase !== 'still') {
      const elapsed = at - prev.at
      if (prev.phase === 'ambient') this.ambient.record(elapsed)
      else {
        this.motion.record(elapsed)
        if (prev.engine && engine) this.parallel.record(elapsed)
        else if (!prev.engine && !engine) this.alone.record(elapsed)
      }
    }
    this.frames++
    this.last = { renderer, at, phase, engine }
  }
  pause() { this.last = null }
  begin(at: number) {
    const generation = this.generation
    if (++this.pending === 1) this.busySince = at
    let finished = false
    return (end: number, ok: boolean) => {
      if (generation !== this.generation || finished) return
      finished = true
      if (--this.pending === 0) {
        this.busyMs += Math.max(0, end - (this.busySince ?? end))
        this.busySince = null
      }
      if (ok) this.latency.record(end - at)
      else this.errors++
    }
  }
  reset() {
    const revision = this.generation + 1
    Object.assign(this, new StudioMeter())
    this.generation = revision
  }
  snapshot(at: number) {
    return {
      renderer: this.last?.renderer ?? null, phase: this.last?.phase ?? null, frames: this.frames,
      idleMs: this.last && this.last.phase === 'still' ? Math.max(0, at - this.last.at) : null,
      motion: this.motion.summarize(), ambient: this.ambient.summarize(),
      parallel: this.parallel.summarize(), alone: this.alone.summarize(),
      latency: this.latency.summarize(), pending: this.pending, errors: this.errors,
      busyMs: this.busyMs + (this.busySince !== null ? Math.max(0, at - this.busySince) : 0),
    }
  }
}

export const studioMeter = new StudioMeter()
if (typeof document !== 'undefined') document.addEventListener?.('visibilitychange', () => studioMeter.pause())

export function recordFrame(renderer: Renderer, at: number, moving: boolean, ambient = false) {
  if (!document.hidden) studioMeter.frame(renderer, at, moving ? 'motion' : ambient ? 'ambient' : 'still')
}

export async function engineRequest<T>(ask: () => Promise<T>): Promise<T> {
  const done = studioMeter.begin(performance.now())
  try { const result = await ask(); done(performance.now(), true); return result }
  catch (e) { done(performance.now(), false); throw e }
}

export function heapMiB(p: Performance = performance) {
  const bytes = (p as Performance & { memory?: { usedJSHeapSize?: number } }).memory?.usedJSHeapSize
  return typeof bytes === 'number' && Number.isFinite(bytes) && bytes >= 0 ? bytes / 1048576 : null
}
