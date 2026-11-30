/** A notched mouse on macOS sends multiples of roughly four CSS pixels. */
export function macWheelNotch(deltaY: number) {
  const d = Math.abs(deltaY), n = Math.round(d / 4.000244)
  return n > 0 && Math.abs(d - n * 4.000244) < 1e-4 * n
}

/** Scrub the selected line on the study board. Leave pinches, side swipes and the surrounding page alone. */
export function bindStudyWheel(canvas: HTMLCanvasElement, onBoard: (e: WheelEvent) => boolean, step: (d: -1 | 1) => void) {
  let travel = 0, lastEvent = -Infinity, lastStep = -Infinity
  const reset = () => { travel = 0; lastEvent = lastStep = -Infinity }
  const wheel = (e: WheelEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
      Math.abs(e.deltaY) <= Math.abs(e.deltaX) || !onBoard(e)) { reset(); return }
    e.preventDefault()
    const direction = e.deltaY < 0 ? -1 : 1
    if (e.timeStamp - lastEvent > 180 || travel * direction < 0) reset()
    lastEvent = e.timeStamp
    // Typical wheels report lines/pages, 100 or 120 px, or the fractional macOS notch.
    // For smooth trackpads accumulate distance, then pace the movement through momentum.
    const dy = Math.abs(e.deltaY)
    const notch = e.deltaMode !== 0 || e.deltaX === 0 && (dy === 100 || dy === 120 || macWheelNotch(dy))
    travel += e.deltaY
    if (!notch && (Math.abs(travel) < 48 || e.timeStamp - lastStep < 65)) return
    lastStep = e.timeStamp
    travel = 0
    step(direction)
  }
  canvas.addEventListener('wheel', wheel, { passive: false })
  canvas.addEventListener('pointerleave', reset)
  return () => {
    canvas.removeEventListener('wheel', wheel)
    canvas.removeEventListener('pointerleave', reset)
  }
}
