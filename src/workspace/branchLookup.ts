import type { Lang } from '../i18n'
import { ui } from '../i18n/ui'
import type { GameNode } from '../game'
import { gtp } from '../katago'
import { searchText } from '../searchText'
import type { Fork } from './variations'

export type Entry = { index: number; nodes: GameNode[]; hit: number }
const normalize = (text: string) => searchText(text).replace(/[‘’]/g, "'")

/** Never cross the next fork. A child of that fork is a new choice. */
function next(node: GameNode) {
  return node.children.length === 1 ? node.children[0] : undefined
}

export function shortLabel(node: GameNode, size: number, locale: Lang) {
  const m = node.move!
  if (m.setup) return node.stones ? ui('Pos.', 'Pos.', 'Pos.', 'Pos.', '摆子', locale) : ui('Note', 'Note', 'Nota', 'Nota', '注释', locale)
  return m.vertex ? gtp(m.vertex, size) : ui('Passe', 'Pass', 'Pasar', 'Passar', '停一手', locale)
}

export function heading(node: GameNode) {
  return node.data.N?.[0]?.trim() || node.data.C?.[0]?.trim() || ''
}

/** One result per sibling. Compute no boards, and only collect node references
 * for entries on the visible page. The name/comment cache lives with the dialog. */
export function variationSearch(fork: Fork, size: number, except?: number) {
  const rows = fork.node.children
  const cache = new Map<string, string>()
  function fold(s: string) {
    const known = cache.get(s)
    if (known !== undefined) return known
    const normalized = normalize(s)
    cache.set(s, normalized)
    return normalized
  }
  return (text: string) => {
    const q = normalize(text)
    const digits = q.match(/^(?:#|n°|variante|variation)?\s*(\d+)$/u)
    const number = digits ? Number(digits[1]) - 1 : null
    const vertex = q.match(/^([a-z])\s*(\d{1,2})$/u)
    const point = vertex && (vertex[1].toUpperCase() + Number(vertex[2]))
    const pass = /^pass(?:e|es)?$/.test(q)
    const matches = (node: GameNode) => {
      // Only moves, never a coordinate mentioned in an annotation or a placement.
      const m = node.move!
      if (point) return !!m.vertex && !m.setup && gtp(m.vertex, size) === point
      if (pass) return !m.setup && !m.vertex
      const { N, C } = node.data
      return (N?.[0] && fold(N[0]).includes(q)) || (C?.[0] && fold(C[0]).includes(q))
    }
    const hits: { index: number; hit: number }[] = []
    let onOtherSide = false
    // Direct access by the original number, even when the other board hides a sibling.
    const from = number ?? 0, to = number === null ? rows.length : Math.min(rows.length, number + 1)
    for (let index = from; index >= 0 && index < to; index++) {
      let hit = 0
      if (q && number === null) {
        let node: GameNode | undefined = rows[index]
        while (node && !matches(node)) { node = next(node); hit++ }
        if (!node) continue
      }
      if (index === except) { onOtherSide = true; continue }
      hits.push({ index, hit })
    }
    const at = (i: number): Entry => {
      const { index, hit } = hits[i]
      const nodes: GameNode[] = []
      for (let node: GameNode | undefined = rows[index]; node; node = next(node)) nodes.push(node)
      return { index, hit, nodes }
    }
    return { hits, onOtherSide, at }
  }
}
