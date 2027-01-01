import { ui } from '../i18n/ui'
import type { GameNode, Vertex } from '../game'

// FF[4] node markup. Keep unknown properties, invalid values and untouched rectangles verbatim.
const shapes = ['TR', 'CR', 'SQ', 'MA', 'SL'] as const
export type Shape = typeof shapes[number]
export type Tool = Shape | 'LB' | 'AR' | 'LN' | 'erase'
export type Stroke =
  | { tool: Shape | 'erase'; at: Vertex }
  | { tool: 'LB'; at: Vertex; label: string }
  | { tool: 'AR' | 'LN'; at: Vertex; to: Vertex }
export interface PointMark { at: Vertex; shape?: Shape; label?: string }
export interface LinkMark { from: Vertex; to: Vertex; kind: 'AR' | 'LN' }
export interface NumberMark { at: Vertex; n: number; last?: boolean }
export interface Diagram {
  points: PointMark[]
  links: LinkMark[]
  anchor?: Vertex
  /** Transient study overlay. Never written to a node or included in its markup count. */
  group?: { stones: Vertex[]; liberties: Vertex[] }
  /** Transient move-number overlay for review mode. Never written to a node or included in its markup count. */
  numbers?: NumberMark[]
}
const names = {
  TR: ['Triangle', 'Triangle', 'Triángulo', 'Triângulo', '三角形'], CR: ['Cercle', 'Circle', 'Círculo', 'Círculo', '圆圈'],
  SQ: ['Carré', 'Square', 'Cuadrado', 'Quadrado', '正方形'], MA: ['Croix', 'Cross', 'Cruz', 'Cruz', '叉号'],
  LB: ['Lettre ou nombre', 'Letter or number', 'Letra o número', 'Letra ou número', '字母或数字'], AR: ['Flèche', 'Arrow', 'Flecha', 'Seta', '箭头'],
  LN: ['Trait', 'Line', 'Línea', 'Linha', '线条'], erase: ['Gomme', 'Eraser', 'Borrador', 'Borracha', '橡皮擦'],
  SL: ['Point sélectionné', 'Selected point', 'Punto seleccionado', 'Ponto selecionado', '选中点'],
} as const
export const markName = (tool: Tool) => {
  const [fr, en, es, pt, zh] = names[tool]
  return ui(fr, en, es, pt, zh)
}

type Properties = GameNode['data']
type Rect = [Vertex, Vertex]

const letter = (n: number) => String.fromCharCode(n + 97)
const key = ([x, y]: Vertex) => letter(x) + letter(y)
const same = (a: Vertex, b: Vertex) => a[0] === b[0] && a[1] === b[1]
const valid = (v: Vertex, n: number) => v.length === 2 && v.every(i => Number.isInteger(i) && i >= 0 && i < n)
const point = (raw: string, n: number): Vertex | undefined => {
  if (raw.length !== 2) return
  const v: Vertex = [raw.charCodeAt(0) - 97, raw.charCodeAt(1) - 97]
  return valid(v, n) ? v : undefined
}
function rectangle(raw: string, n: number): Rect | undefined {
  if (raw.length === 2) {
    const v = point(raw, n)
    return v && [v, v]
  }
  if (raw.length !== 5 || raw[2] !== ':') return
  const a = point(raw.slice(0, 2), n), b = point(raw.slice(3), n)
  if (a && b && a[0] <= b[0] && a[1] <= b[1]) return [a, b]
}
function link(raw: string, n: number): Rect | undefined {
  if (raw.length !== 5 || raw[2] !== ':') return
  const a = point(raw.slice(0, 2), n), b = point(raw.slice(3), n)
  if (a && b && !same(a, b)) return [a, b]
}
const labelPoint = (s: string, n: number) => s[2] === ':' && s.length > 3 ? point(s.slice(0, 2), n) : undefined

export function hasMarkup(data: Properties) {
  return !!(data.TR || data.CR || data.MA || data.SQ || data.SL || data.LB || data.AR || data.LN)
}

export function diagram(data: Properties, n: number): Diagram {
  const byPoint = new Map<string, PointMark>(), links: LinkMark[] = []
  // A diagram has at most one of the five shapes per point. A label may coexist with it.
  const marked = new Set<string>()
  for (const shape of shapes) {
    for (const raw of data[shape] ?? []) {
      if (byPoint.size === n * n) break
      const rect = rectangle(raw, n)
      if (!rect || marked.has(raw)) continue
      marked.add(raw)
      const [[l, t], [r, b]] = rect
      for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) {
        const at: Vertex = [x, y], id = key(at)
        if (!byPoint.has(id)) byPoint.set(id, { at, shape })
      }
    }
  }
  for (const raw of data.LB ?? []) {
    const at = labelPoint(raw, n)
    if (!at) continue
    const id = key(at), item = byPoint.get(id) ?? { at }
    item.label ??= raw.length > 48 ? raw.slice(3, 47) + '…' : raw.slice(3)
    byPoint.set(id, item)
  }
  // Bound work per frame on unusually dense records. Extra data is retained on export.
  for (const kind of ['AR', 'LN'] as const) {
    for (const raw of data[kind] ?? []) {
      if (links.length >= n * n * 2) break
      const pair = link(raw, n)
      if (pair) links.push({ kind, from: pair[0], to: pair[1] })
    }
  }
  return { points: Array.from(byPoint.values()), links }
}

export function markedAt(d: Diagram | undefined, at?: Vertex | null) {
  return !!at && !!d?.points.some(p => same(p.at, at))
}

export function nextLabel(points: PointMark[]) {
  const used = new Set(points.map(p => p.label))
  for (let i = 0; ; i++) {
    const s = i < 26 ? letter(i).toUpperCase() : String(i - 25)
    if (!used.has(s)) return s
  }
}

/** Removing one point from a compressed property needs at most four disjoint rectangles. */
function withoutPoint([[l, t], [r, b]]: Rect, [x, y]: Vertex) {
  const out: string[] = []
  function add(x0: number, y0: number, x1: number, y1: number) {
    if (x0 > x1 || y0 > y1) return
    const a = key([x0, y0]), z = key([x1, y1])
    out.push(a === z ? a : a + ':' + z)
  }
  add(l, t, r, y - 1); add(l, y, x - 1, y); add(x + 1, y, r, y); add(l, y + 1, r, b)
  return out
}

/** Toggle one annotation on the current node. Return the same object for a no-op. */
export function drawMark(data: Properties, n: number, stroke: Stroke): Properties {
  const { at, tool } = stroke
  if (!valid(at, n)) return data
  const out = { ...data }
  let changed = false, toggleOff = false
  const replace = (prop: string, values: string[]) => {
    changed = true
    if (values.length) out[prop] = values
    else delete out[prop]
  }
  const append = (prop: string, raw: string) => replace(prop, [...(out[prop] ?? []), raw])
  if (tool === 'AR' || tool === 'LN') {
    const { to } = stroke
    if (!valid(to, n) || same(at, to)) return data
    const old = data[tool] ?? [], a = key(at) + ':' + key(to), b = key(to) + ':' + key(at)
    const rest = old.filter(x => x !== a && (tool === 'AR' || x !== b))
    if (rest.length < old.length) replace(tool, rest)
    else append(tool, a)
    return out
  }
  if (tool === 'LB' || tool === 'erase') {
    const old = data.LB ?? []
    const rest = old.filter(x => {
      const v = labelPoint(x, n)
      if (!v || !same(v, at)) return true
      if (tool === 'LB' && x.slice(3) === stroke.label) toggleOff = true
      return false
    })
    if (rest.length < old.length) replace('LB', rest)
    if (tool === 'LB') {
      if (!/^[\p{L}\p{N}]{1,3}$/u.test(stroke.label)) return data
      if (!toggleOff) append('LB', key(at) + ':' + stroke.label)
      return out
    }
  }
  if (tool === 'erase') {
    for (const kind of ['AR', 'LN']) {
      const old = data[kind] ?? [], rest = old.filter(x => !link(x, n)?.some(v => same(v, at)))
      if (rest.length < old.length) replace(kind, rest)
    }
  }
  for (const shape of shapes) {
    let found = false
    const rest = (data[shape] ?? []).flatMap(raw => {
      const rect = rectangle(raw, n)
      if (!rect || at.some((z, i) => z < rect[0][i] || z > rect[1][i])) return [raw]
      found = true
      return withoutPoint(rect, at)
    })
    if (found) {
      if (shape === tool) toggleOff = true
      replace(shape, rest)
    }
  }
  if (tool !== 'erase' && !toggleOff) append(tool, key(at))
  return changed ? out : data
}
