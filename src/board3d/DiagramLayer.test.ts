import { afterEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import type { SignMap } from '@sabaki/go-board'
import type { Diagram } from '../workspace/markup'
import { DiagramLayer } from './DiagramLayer'
import { dims, FOV, gx, gz, HOME, jitter, LOOKS, orbitEye, seatHeight, settle, SX, type Placed } from './logic'

const width = 1536, height = 1024, top = 9
const { BW, BD } = dims(19, true)
const map: SignMap = Array.from({ length: 19 }, () => Array(19).fill(0))
map[0][0] = 1
const stones = new Map<number, Placed>()
// Consecutive moves 8 and 9 on K11 and K10, including the Japanese stones' placement offsets.
for (const y of [8, 9]) {
  const x = 9, j = jitter(19, x, y, y)
  const s = { x, y, R: y === 8 ? 10.95 : 11.1, jx: j.jx, jz: j.jz, tx: j.jx, tz: j.jz }
  map[y][x] = y === 8 ? -1 : 1
  stones.set(y * 19 + x, s)
  settle(s, stones, 19, gx(19, x), gz(19, y))
}
const diagram: Diagram = { points: [], links: [], numbers: [{ at: [9, 8], n: 8 }, { at: [9, 9], n: 9 }] }

function render(tilt: number, data = diagram) {
  const { eye, up, target } = orbitEye({ ...HOME, tilt }, seatHeight(BW, BD, width / height))
  const camera = new THREE.PerspectiveCamera(FOV, width / height, 10, 5000)
  camera.position.fromArray(eye); camera.up.fromArray(up)
  camera.lookAt(target[0], target[1], target[2]); camera.updateMatrixWorld()
  const labels: { text: string; y: number; size: number }[] = []
  const ctx = {
    font: '', clearRect() {}, save() {}, restore() {}, translate() {},
    fillText(text: string, _x: number, y: number) { labels.push({ text, y, size: parseFloat(this.font.split(' ')[1]) }) },
  }
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) })
  const renderer = { domElement: { width, height }, render() {} } as unknown as THREE.WebGLRenderer
  const layer = new DiagramLayer()
  try { layer.render(renderer, camera, data, map, stones, top) } finally { layer.dispose() }
  // Project one full horizontal cell at the first stone, independent of text layout.
  const [x, y] = data.numbers![0].at, s = stones.get(y * 19 + x)
  const screenX = (dx: number) => new THREE.Vector3((s?.tx ?? gx(19, x)) + dx, top, s?.tz ?? gz(19, y)).project(camera).x * width / 2
  return { labels, cell: screenX(SX) - screenX(0) }
}

describe('3D move numbers', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([22, 58])('keeps the usual font at %i degrees', degrees => {
    const tilt = degrees * Math.PI / 180
    const { labels, cell } = render(tilt)
    expect(labels[0].size).toBeCloseTo(.47 * cell)
    const far = render(tilt, { ...diagram, numbers: [{ at: [0, 0], n: 1 }] })
    expect(far.labels[0].size).toBeCloseTo(.47 * far.cell)
  })

  it('fits both digits between projected rows at 80 degrees without shrinking SGF labels', () => {
    const tilt = LOOKS.bambous.tiltMax!
    const { labels } = render(tilt)
    expect(labels.map(l => l.text)).toEqual(['8', '9'])
    const [a, b] = labels
    expect(a.size).toBeGreaterThan(0)
    expect((a.size + b.size) / 2).toBeLessThan(b.y - a.y)
    const mixed = render(tilt, { ...diagram, points: [{ at: [9, 8], label: 'A' }] })
    expect(mixed.labels.map(l => l.text)).toEqual(['9', 'A'])
    expect(mixed.labels[1].size).toBeCloseTo(.51 * mixed.cell)
  })
})
