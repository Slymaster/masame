/** Development-only stretch and mixed-script glyph check. No locale is persisted. */
export const pseudo = (s: string) => s ? '⟦' + s.replace(/[aeiou]/g, c => ({ a: 'à', e: 'ë', i: 'ï', o: 'ô', u: 'ü' })[c]!)
  + ' ' + '碁바둑棋'.repeat(Math.ceil(s.length / 24)) + '⟧' : s

export function pseudoDictionary<T>(value: T): T {
  const visit = (v: unknown): unknown => {
    if (typeof v === 'string') return pseudo(v)
    if (typeof v === 'function') return (...args: unknown[]) => visit(v(...args))
    if (Array.isArray(v)) return v.map(visit)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, visit(x)]))
    return v
  }
  return visit(value) as T
}
