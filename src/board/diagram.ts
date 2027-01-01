import type { Sign, Vertex } from '../game'
import type { Diagram, Shape } from '../workspace/markup'

export interface InkPoint { x: number; y: number; cell: number; sign: Sign }
const TAU = Math.PI * 2, paper = '#fff7e5', ink = '#962e1e'

function symbol(c: CanvasRenderingContext2D, shape: Shape, x: number, y: number, r: number) {
  c.beginPath()
  switch (shape) {
    case 'CR': c.arc(x, y, r, 0, TAU); break
    case 'SL': c.arc(x, y, r * .74, 0, TAU); c.fill(); return
    case 'SQ': c.rect(x - r * .87, y - r * .87, r * 1.74, r * 1.74); break
    case 'TR':
      c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.08, y + r * .77); c.lineTo(x - r * 1.08, y + r * .77); c.closePath()
      break
    case 'MA':
      c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r)
  }
  c.stroke()
}

function line(c: CanvasRenderingContext2D, a: InkPoint, b: InkPoint, arrow: boolean, marked: boolean) {
  const dx = b.x - a.x, dy = b.y - a.y, span = Math.hypot(dx, dy)
  if (span < 2) return
  const unit = Math.min(a.cell, b.cell, span)
  const x = span - (marked ? .42 : .18) * unit, r = (marked ? .17 : .235) * unit
  c.save()
  c.translate(a.x, a.y); c.rotate(Math.atan2(dy, dx))
  // A thin paper edge keeps the direction legible on black stones and dark timber.
  for (const under of [true, false]) {
    c.strokeStyle = under ? paper : ink
    c.lineWidth = unit * (under ? .158 : .083)
    c.beginPath(); c.moveTo(.21 * unit, 0); c.lineTo(x, 0)
    if (arrow) {
      c.moveTo(x - r, -r * .72); c.lineTo(x, 0); c.lineTo(x - r, r * .72)
    }
    c.stroke()
  }
  c.restore()
}

type Position = (v: Vertex) => InkPoint

/** Share the same shapes in Compare, in the study and on a postcard.
 * Keep labels and SGF symbols legible when the chosen string overlaps them. */
export function paintGroup(c: CanvasRenderingContext2D, position: Position,
  stones: Vertex[] = [], liberties: Vertex[] = [], marked?: Set<string>) {
  c.save()
  const dot = (at: Vertex, diamond: boolean) => {
    const p = position(at), { cell } = p
    const shift = marked?.has(String(at)) ? cell * .305 : 0
    const x = p.x - shift, y = p.y + shift
    const dark = diamond && p.sign === 1
    c.fillStyle = dark ? '#f9f1dd' : '#185347'
    c.strokeStyle = dark ? '#163b33' : '#fff9ed'
    c.lineWidth = Math.max(1, cell * (diamond ? .035 : .045))
    c.beginPath()
    if (diamond) {
      const r = Math.max(1.55, cell * .115)
      c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y)
      c.closePath()
    } else c.arc(x, y, cell * .15, 0, TAU)
    c.fill(); c.stroke()
  }
  for (const v of stones) dot(v, true)
  for (const v of liberties) dot(v, false)
  c.restore()
}

/** Both views supply actual stone centres. Text always faces the reader, even with a rotated camera. */
export function paintDiagram(c: CanvasRenderingContext2D, diagram: Diagram, position: Position) {
  c.save()
  c.lineCap = c.lineJoin = 'round'
  c.textAlign = 'center'; c.textBaseline = 'middle'
  const marked = new Set(diagram.points.map(p => String(p.at)))
  const numbered = new Set((diagram.numbers ?? []).map(m => String(m.at)))
  const groupAvoid = numbered.size ? new Set([...marked, ...numbered]) : marked
  if (diagram.numbers?.length) {
    for (const { at, n, last } of diagram.numbers) {
      if (marked.has(String(at))) continue
      const { x, y, sign, cell } = position(at)
      if (!sign) continue
      const text = String(n)
      const f = cell * (text.length >= 3 ? .31 : text.length === 2 ? .39 : .47)
      c.font = `${last ? 700 : 600} ${f}px "Manrope", sans-serif`
      c.fillStyle = last
        ? (sign === 1 ? '#e26a54' : '#a82d1f')
        : (sign === 1 ? '#f6f0e5' : '#1e1a16')
      c.fillText(text, x, y + f * .04, cell * .78)
    }
  }
  for (const link of diagram.links) line(c, position(link.from), position(link.to), link.kind === 'AR', marked.has(String(link.to)))
  for (const { at, shape, label } of diagram.points) {
    const { x, y, sign, cell } = position(at)
    if (!sign) {
      c.fillStyle = paper
      c.beginPath(); c.arc(x, y, cell * .37, 0, TAU); c.fill()
    }
    c.fillStyle = c.strokeStyle = sign === 1 ? paper : ink
    if (label) {
      // Imported labels may be arbitrarily long. Preserve their full text in the SGF.
      const chars = Array.from(label.slice(0, 12)), text = chars.length > 3 ? chars.slice(0, 2).join('') + '…' : label
      const f = cell * (chars.length === 1 ? .51 : .4)
      c.font = `700 ${f}px "Manrope", sans-serif`
      c.fillText(text, x, y + f * .04, cell * .65)
    }
    if (shape) {
      if (label) {
        c.fillStyle = paper
        c.beginPath(); c.arc(x + cell * .32, y - cell * .32, cell * .21, 0, TAU); c.fill()
        c.strokeStyle = c.fillStyle = ink
      }
      c.lineWidth = Math.max(1.25, cell * (label ? .05 : .077))
      symbol(c, shape, x + (label ? cell * .32 : 0), y - (label ? cell * .32 : 0), cell * (label ? .123 : .216))
    }
  }
  if (diagram.group) paintGroup(c, position, diagram.group.stones, diagram.group.liberties, groupAvoid)
  if (diagram.anchor) {
    const { x, y, cell } = position(diagram.anchor)
    c.beginPath(); c.arc(x, y, cell * .443, 0, TAU)
    c.strokeStyle = paper; c.lineWidth = cell * .11; c.stroke()
    c.strokeStyle = ink; c.lineWidth = cell * .064; c.setLineDash([cell * .14, cell * .09]); c.stroke()
  }
  c.restore()
}
