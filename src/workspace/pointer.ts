/** Horizontal position along a control, before clamping a drag to its ends.
 * Some WebKit versions return a DOMRect in pre-zoom units but clientX in
 * viewport pixels. Compare the actual control to its unscaled layout width.
 * The sheet or card is the only zoomed ancestor. Never scale a rect twice. */
export function controlFraction(control: HTMLElement, clientX: number) {
  const { left, width } = control.getBoundingClientRect()
  if (!width) return 0
  const host = Math.abs(width - control.offsetWidth) < 1 ? control.closest('.card, .sheet') : null
  const scale = host ? Number(getComputedStyle(host).zoom) || 1 : 1
  return (clientX / scale - left) / width
}
