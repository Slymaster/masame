// Fold case, width and Latin accents. Keep e.g. Japanese dakuten meaningful.
export const searchText = (s: string) => s.trim().replace(/\s+/gu, ' ').normalize('NFKD').toLowerCase()
  .replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC')
