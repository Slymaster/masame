// Where the board sits beside the floating card, for both renderers; how a tap on the board plays.

/**
 * Centre the board in the window as far as its frame allows. Reserve the gap to
 * the panel, whether it sits on the right or left. A full frame needs no shift.
 */
export function centreShift(left: number, right: number, minLeft: number, maxRight: number, cx: number) {
  const delta = cx - (left + right) / 2
  if (minLeft + maxRight > 2 * cx + 1) {
    return Math.ceil(Math.min(0, Math.max(delta, minLeft - left))) || 0
  }
  return Math.floor(Math.max(0, Math.min(delta, maxRight - right)))
}

type V = readonly [number, number]
/**
 * A tap on point v, with the ghost stone shown at `ghost`. A mouse plays at once (its ghost follows the hover); a finger
 * or a pen places in two steps, since it has no hover and covers the point: the first tap shows the ghost, a tap on
 * the ghost plays it, a tap elsewhere moves it.
 */
export function tap(ghost: V | null, v: V, pointer: string): { play: boolean; ghost: V | null } {
  if (pointer === 'mouse') return { play: true, ghost }
  return ghost?.[0] === v[0] && ghost[1] === v[1] ? { play: true, ghost: null } : { play: false, ghost: v }
}
