import * as THREE from 'three'
import type { SignMap, Vertex } from '@sabaki/go-board'
import { paintDiagram, type InkPoint } from '../board/diagram'
import type { Diagram } from '../workspace/markup'
import { gx, gz, SX, type Placed } from './logic'

/**
 * Marks sit on the wood or on the crown of a stone. Project them after the depth-of-field
 * pass so that they stay legible and upright in free camera and in exported postcards.
 * A single transparent tile covers the marked region. It is never allocated in ordinary play.
 */
export class DiagramLayer {
  private scene = new THREE.Scene()
  private ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  private canvas = document.createElement('canvas')
  private plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, depthTest: false, toneMapped: false,
  }))
  private previous = ''

  constructor() { this.scene.add(this.plane) }

  render(renderer: THREE.WebGLRenderer, camera: THREE.Camera, diagram: Diagram,
    map: SignMap, stones: ReadonlyMap<number, Placed>, top: number) {
    const { width, height } = renderer.domElement
    if (!width || !height) return
    const k = Math.min(1, 2048 / Math.max(width, height)), W = width * k, H = height * k
    const n = map.length, points = new Map<number, InkPoint>(), v = new THREE.Vector3()
    const perspective = camera instanceof THREE.PerspectiveCamera
    // World Y of the camera's Z axis is cos(tilt). Keep the full normal orbit (up to 58°) unchanged.
    const lowAngle = perspective && Math.abs(camera.matrixWorld.elements[9]) < .5
    const eyeAboveStones = Math.abs(camera.matrixWorld.elements[13] - top)
    const project = ([i, j]: Vertex, number = false) => {
      const id = j * n + i
      let point = points.get(id)
      if (!point) {
        const sign = map[j][i], stone = stones.get(id)
        v.set(stone?.tx ?? gx(n, i), sign ? top : 0, stone?.tz ?? gz(n, j)).applyMatrix4(camera.matrixWorldInverse)
        const depth = perspective ? Math.max(1, -v.z) : 1
        const cell = SX * H * camera.projectionMatrix.elements[5] / (2 * depth)
        // A row viewed along the board projects to about cell × eye height / depth.
        // The tallest digit is .47 cell, so two row spacings cap its em just below one row.
        const scale = number && lowAngle ? Math.min(1, 2 * eyeAboveStones / depth) : 1
        v.applyMatrix4(camera.projectionMatrix)
        point = { x: (1 + v.x) * W / 2, y: (1 - v.y) * H / 2, cell: cell * scale, sign }
        points.set(id, point)
      }
      return point
    }
    for (const p of diagram.points) project(p.at)
    for (const l of diagram.links) { project(l.from); project(l.to) }
    if (diagram.anchor) project(diagram.anchor)
    if (diagram.group) {
      for (const at of diagram.group.stones) project(at)
      for (const at of diagram.group.liberties) project(at)
    }
    // Project annotations first so a shared point retains its original size.
    for (const m of diagram.numbers ?? []) project(m.at, true)
    const vertices = Array.from(points.values())
    if (!vertices.length) return
    const key = JSON.stringify([W, H, vertices, diagram])
    if (key !== this.previous) {
      const left = Math.max(0, Math.floor(Math.min(...vertices.map(p => p.x - p.cell))))
      const upper = Math.max(0, Math.floor(Math.min(...vertices.map(p => p.y - p.cell))))
      const right = Math.min(W, Math.max(...vertices.map(p => p.x + p.cell)))
      const bottom = Math.min(H, Math.max(...vertices.map(p => p.y + p.cell)))
      if (!(right > left && bottom > upper)) return
      // Round the allocation, not the placement. A pan need not resize the GPU resource each frame.
      const w = Math.ceil((right - left) / 128) * 128, h = Math.ceil((bottom - upper) / 128) * 128
      const mat = this.plane.material
      if (!mat.map || w !== this.canvas.width || h !== this.canvas.height) {
        mat.map?.dispose()
        this.canvas.width = w; this.canvas.height = h
        mat.map = new THREE.CanvasTexture(this.canvas)
        mat.map.colorSpace = THREE.SRGBColorSpace
        mat.map.generateMipmaps = false; mat.map.minFilter = THREE.LinearFilter
      }
      const c = this.canvas.getContext('2d')!
      c.clearRect(0, 0, w, h)
      c.save(); c.translate(-left, -upper)
      paintDiagram(c, diagram, project)
      c.restore()
      this.plane.position.set((2 * left + w) / W - 1, 1 - (2 * upper + h) / H, -1)
      this.plane.scale.set(w / W, h / H, 1)
      mat.map.needsUpdate = true
      this.previous = key
    }
    const clear = renderer.autoClear
    renderer.autoClear = false
    try { renderer.render(this.scene, this.ortho) }
    finally { renderer.autoClear = clear }
  }

  dispose() {
    this.plane.material.map?.dispose()
    this.plane.material.dispose()
    this.plane.geometry.dispose()
    this.canvas.width = this.canvas.height = 0
  }
}
