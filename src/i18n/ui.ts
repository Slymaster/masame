import { lang, type Lang } from './index'

/** Inline copy requires all five translations. Pass a locale explicitly when a view previews another language. */
export function ui(fr: string, en: string, es: string, pt: string, zh: string, locale: Lang = lang) {
  return locale === 'fr' ? fr : locale === 'es' ? es : locale === 'pt' ? pt : locale === 'zh' ? zh : en
}
