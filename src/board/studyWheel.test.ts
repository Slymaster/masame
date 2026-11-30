import { describe, expect, it } from 'vitest'
import { bindStudyWheel } from './studyWheel'

function board() {
  const canvas = new EventTarget() as HTMLCanvasElement
  const steps: number[] = []
  const detach = bindStudyWheel(canvas, e => e.clientX < 100, d => steps.push(d))
  function wheel(deltaY: number, timeStamp: number, options: Partial<WheelEventInit> = {}) {
    const event = new Event('wheel', { cancelable: true })
    Object.defineProperty(event, 'timeStamp', { value: timeStamp })
    Object.assign(event, { deltaY, deltaX: 0, deltaMode: 0, clientX: 50 }, options)
    canvas.dispatchEvent(event)
    return event.defaultPrevented
  }
  return { canvas, wheel, steps, detach }
}

describe('study board history wheel', () => {
  it('steps once per mouse notch across platforms and removes its listener on unmount', () => {
    const { wheel, steps, detach } = board()
    for (const [delta, mode] of [[-100, 0], [120, 0], [4.000244, 0], [-3, 1], [1, 2]]) {
      expect(wheel(delta, 10, { deltaMode: mode })).toBe(true)
    }
    expect(steps).toEqual([-1, 1, 1, -1, 1])
    detach()
    expect(wheel(-100, 20)).toBe(false)
    expect(steps).toHaveLength(5)
  })

  it('accumulates vertical trackpad deltas, limits momentum, and resets between gestures', () => {
    const { wheel, steps, canvas } = board()
    for (const time of [0, 10, 20, 30, 40, 50]) wheel(16, time, { deltaX: 2 })
    expect(steps).toEqual([1])
    wheel(8, 90)
    expect(steps).toEqual([1, 1])
    wheel(30, 100)
    wheel(-30, 110)
    expect(steps).toEqual([1, 1])
    wheel(-25, 120)
    expect(steps).toEqual([1, 1, -1])
    wheel(30, 165)
    wheel(30, 600)
    canvas.dispatchEvent(new Event('pointerleave'))
    wheel(30, 615)
    expect(steps).toHaveLength(3)
  })

  it('leaves pinches, modified gestures, horizontal swipes and space outside the grid alone', () => {
    const { wheel, steps } = board()
    for (const options of [{ ctrlKey: true }, { shiftKey: true }, { altKey: true }, { metaKey: true }, { deltaX: 104 }, { clientX: 110 }]) {
      expect(wheel(100, 0, options)).toBe(false)
    }
    expect(steps).toEqual([])
  })
})
