import { lang, type Lang } from './index'

/** Small labels used by one view only. All four translations are required. */
export function ui(fr: string, en: string, es: string, pt: string, locale: Lang = lang) {
  return locale === 'fr' ? fr : locale === 'es' ? es : locale === 'pt' ? pt : en
}
