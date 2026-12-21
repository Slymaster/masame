// The current language and its dictionary. `t` is a live ES binding: setLang swaps it, and importers see the new
// dictionary on their next read. App keeps the language in its settings state, so a switch re-renders the whole UI.
import { en, type Dict } from './en'
import { pseudoDictionary } from './pseudo'
import { es } from './es'
import { pt } from './pt'
import { fr } from './fr'
import { zh } from './zh'

export type Lang = 'fr' | 'en' | 'es' | 'pt' | 'zh'
export type { Dict }
export const dicts: Record<Lang, Dict> = { fr, en, es, pt, zh }
export const isLang = (x: unknown): x is Lang => typeof x === 'string' && Object.hasOwn(dicts, x)
/** Pick a value for the current language (useful for inline UI copy outside the main dictionary). */
export const pickLang = <T>(fr: T, en: T, zh: T): T => (lang === 'fr' ? fr : lang === 'zh' ? zh : en)
/** English unless the user picked a language in the UI. Older settings stored the OS language without `langChosen`:
 *  those reset to English once. */
export const storedLang = (s: { lang?: unknown; langChosen?: unknown }): Lang => (s.langChosen === true && isLang(s.lang) ? s.lang : 'en')

export let lang: Lang = 'en'
export let t: Dict = dicts[lang]

export function setLang(l: Lang) {
  lang = l
  t = dicts[l]
  if (import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('pseudo') === '1') {
    t = pseudoDictionary(t)
  }
  if (typeof document !== 'undefined') document.documentElement.lang = l === 'pt' ? 'pt-BR' : l === 'es' ? 'es-419' : l === 'zh' ? 'zh-CN' : l
}
setLang(lang)

/** Text of a keyed map entry (refusals, net labels, sections), or undefined for an unknown key. */
export const pick = (map: object, key: string): string | undefined => Object.hasOwn(map, key) ? (map as Record<string, string>)[key] : undefined

/** A message kept untranslated: App stores these and renders them with the current dictionary at display time, so a
 *  language switch re-translates what is already on screen. */
export type Msg = (d: Dict) => string

/** An Error whose text follows the language: failureText renders it with the dictionary it is given. */
export class LocalizedError extends Error {
  constructor(readonly text: Msg) { super(text(t)) }
}

/** Text for anything thrown by an invoke (a Rust `Failure`) or by our own code. */
export function failureText(e: unknown, d: Dict = t): string {
  if (e instanceof LocalizedError) return e.text(d)
  const f = e as { code?: unknown; detail?: unknown; message?: unknown }
  if (typeof f?.code === 'string') {
    const base = pick(d.failures, f.code) ?? f.code
    return typeof f.detail === 'string' && f.detail ? `${base} (${f.detail})` : base
  }
  return typeof f?.message === 'string' ? f.message : String(e)
}
