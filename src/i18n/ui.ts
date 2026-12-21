import { isLang, lang, type Lang } from './index'

/** Small labels used by one view only. All four translations are required.
 * The fifth argument may be a Chinese translation (then the sixth is an optional
 * locale), or a locale directly, matching the original four-language form. */
export function ui(fr: string, en: string, es: string, pt: string, zhOrLocale?: string, localeArg?: Lang) {
  const locale: Lang = zhOrLocale !== undefined && isLang(zhOrLocale) ? zhOrLocale : localeArg ?? lang
  const zh = zhOrLocale !== undefined && !isLang(zhOrLocale) ? zhOrLocale : undefined
  return locale === 'fr' ? fr : locale === 'es' ? es : locale === 'pt' ? pt : locale === 'zh' && zh !== undefined ? zh : en
}
