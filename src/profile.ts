import { validCoach } from './coach/progress'
import { ui } from './i18n/ui'
import { isLang } from './i18n'
// A portable profile deliberately excludes OGS identity, session credentials,
// network files, UI/debug caches and arbitrary WebView storage.
import { localRules, validKomi } from './rules'
import { call, inTauri } from './katago'
import { loadSgf } from './sgf'
import { profileAction } from './library'
import { warnSave } from './profileSave'
import { validHemisphere, validMinute } from './board3d/daylight'
import { validPresets } from './workspace/presets'
import { DRAFT, localDraft, portableDraft } from './workspace/draftStorage'
import { restore } from './workspace/document'

export type Stores = Record<string, string>
type StoragePort = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export interface Backups { beforeCoach?: boolean; previous: boolean; daily: boolean }
interface Totals { games: number; reviews: number }
export interface Preview {
  digest: string; created: number; games: string[]; reviews: number; stores: Stores
  current?: Totals & { missing: number }
}
export interface ProfileCounts extends Totals { workshops: number; draft: boolean }
export interface ProfileComparison {
  created: number; digest: string; backup: ProfileCounts
  current?: ProfileCounts & { missing: number }
}
interface Pending { stores: Stores; previous: Stores }
export type ProfileSource = 'file' | 'daily' | 'previous' | 'beforeCoach'

export const PORTABLE = [
  'baduk.settings', 'masame.exercises', 'masame.rank', 'masame.today', 'masame.counting', 'masame.tsumego',
  'masame.classics', 'masame.journal', 'masame.joseki', 'masame.fuseki', 'masame.stones', 'masame.reviewQueue',
  'masame.firstLesson.joseki', 'masame.firstLesson.fuseki', 'masame.learn.tab', 'masame.workspace',
  'masame.coach', 'masame.practicePlan', 'masame.firstSteps', 'masame.studyDraft', 'masame.studio',
]
const settings = new Set(('theme themeBoard lang opponent ogsSpeed color myRank aiRank autoAdjust botResign delay territory renderer camera light sunMinute hemisphere highContrast ' +
  'decor stones ambientSound depthOfField opponentHand goban wood langChosen panelHidden coords autoUpdate updateChecked autoplay ' +
  'botResignMigrated localRules localKomi handicap clock style era mentor').split(' '))
const record = (x: unknown): x is Record<string, unknown> => !!x && !Array.isArray(x) && typeof x === 'object'
const invalid = (): never => { throw new Error('profile_invalid') }

export function portableStores(st: Pick<Storage, 'getItem'> = localStorage) {
  const stores: Stores = {}
  for (const k of PORTABLE) {
    const raw = st.getItem(k)
    if (raw === null) continue
    if (k === 'baduk.settings') {
      const values = JSON.parse(raw)
      if (!record(values)) invalid()
      stores[k] = JSON.stringify(Object.fromEntries(Object.entries(values).filter(([key, v]) =>
        settings.has(key) && ['boolean', 'number', 'string'].includes(typeof v))))
    } else stores[k] = k === DRAFT ? portableDraft(raw) : raw
  }
  checkStores(stores)
  return stores
}

/** A checksum detects damage. Also validate the shape expected by the actual readers,
 * and parse SGFs through the application's normal strict loader before any swap. */
export function checkStores(stores: Stores) {
  if (!record(stores)) invalid()
  for (const [k, raw] of Object.entries(stores)) {
    if (!PORTABLE.includes(k) || typeof raw !== 'string') invalid()
    if (k === 'masame.learn.tab') { if (!['today', 'progress'].includes(raw)) invalid(); continue }
    const v = JSON.parse(raw)
    if (k === 'baduk.settings') {
      if (!record(v) || Object.entries(v).some(([key,x]) => !settings.has(key) || !['boolean', 'number', 'string'].includes(typeof x))) invalid()
      if ('localRules' in v && localRules(v.localRules) !== v.localRules) invalid()
      if ('localKomi' in v && !validKomi(v.localKomi)) invalid()
      if ('hemisphere' in v && !validHemisphere(v.hemisphere)) invalid()
      if (('sunMinute' in v || v.light === 'manual') && !validMinute(v.sunMinute)) invalid()
    } else if (k === 'masame.firstSteps') { if (!Number.isSafeInteger(v) || v < 0) invalid() }
    else if (k.startsWith('masame.firstLesson.')) { if (raw !== '1') invalid() }
    else if (k === 'masame.reviewQueue') {
      if (!Array.isArray(v)) invalid()
      for (const job of v) {
        if (typeof job?.sgf !== 'string' || ![1,-1].includes(job.side)) invalid()
        loadSgf(job.sgf)
      }
    } else if (k === 'masame.journal' && Array.isArray(v)) continue // original journal format
    else if (['masame.workspace', 'masame.practicePlan', 'masame.studyDraft', 'masame.studio'].includes(k)) {
      if (!record(v) || v.v !== 1) invalid()
      if (k === 'masame.workspace' && (![100, 110, 125, 150].includes(v.zoom) || typeof v.contrast !== 'boolean' || typeof v.still !== 'boolean' ||
        (v.panelLeft !== undefined && typeof v.panelLeft !== 'boolean') || (v.presets !== undefined && !validPresets(v.presets)))) invalid()
      if (k === 'masame.practicePlan' && (![0, 3, 10, 25].includes(v.minutes) || !Number.isInteger(v.days) || v.days < 0 || v.days > 7)) invalid()
      if (k === 'masame.studio' && ![v.stones, v.ambient].every(n => Number.isInteger(n) && n >= 0 && n <= 100)) invalid()
      if (k === 'masame.studyDraft') {
        const source = restore(v.source)
        if (v.start !== undefined && (!Number.isInteger(v.start) || v.start < 0 || v.start > source.moves.length)) invalid()
        restore(v.work)
      }
    } else {
      if (!record(v) || v.v !== 1) invalid()
      switch (k) {
        case 'masame.coach': if (!validCoach(v)) invalid(); break
        case 'masame.exercises': if (!record(v.items) || !Array.isArray(v.games)) invalid()
          // falls through
        case 'masame.joseki': case 'masame.fuseki':
          if (!record(v.cards) || !Number.isFinite(v.fresh) || typeof v.day !== 'string') invalid()
          break
        case 'masame.classics': if (!record(v.best)) invalid(); break
        case 'masame.rank': if (!Array.isArray(v.games)) invalid(); break
        case 'masame.counting': if (!Array.isArray(v.errs)) invalid(); break
        case 'masame.today': if (!Number.isInteger(v.streak) || typeof v.last !== 'string' || typeof v.game !== 'string') invalid(); break
        case 'masame.stones': if (!Array.isArray(v.said) || !Number.isInteger(v.renewedAt)) invalid(); break
        case 'masame.tsumego': if (!Array.isArray(v.done) || !Array.isArray(v.wait) || typeof v.day !== 'string' || !Number.isInteger(v.made)) invalid(); break
        case 'masame.journal': if (!Array.isArray(v.events)) invalid(); break
      }
    }
  }
}

export function replaceStores(st: StoragePort, stores: Stores) {
  checkStores(stores)
  const local = { ...stores }
  if (local[DRAFT]) local[DRAFT] = localDraft(JSON.parse(local[DRAFT]), local[DRAFT])
  for (const k of PORTABLE) st.removeItem(k)
  for (const [k, value] of Object.entries(local)) st.setItem(k, value)
  for (const k of PORTABLE) if (st.getItem(k) !== (local[k] ?? null)) invalid()
}

export async function finishPending(pending: Pending, st: StoragePort, finish: (commit: boolean) => Promise<void>) {
  try { replaceStores(st, pending.stores) }
  catch {
    // The previous values are in the native journal, even if the app was killed
    // while populating localStorage and its current state is only a partial copy.
    replaceStores(st, pending.previous)
    await finish(false)
    return false
  }
  await finish(true)
  return true
}

export const profileStatus = () => call<Backups>('profile_status')
export const exportProfile = (title: string) => profileAction(() => call<boolean>('profile_export', { title, stores: portableStores() }))
export const cancelPreview = () => call<void>('profile_cancel')

// Both sets of stores pass checkStores first. No settings, filenames, SGFs or
// player names need to live in the comparison component.
function counts(stores: Stores, totals: Totals): ProfileCounts {
  const workspace = stores['masame.workspace']
  return { games: totals.games, reviews: totals.reviews, draft: 'masame.studyDraft' in stores,
    workshops: workspace ? JSON.parse(workspace).presets?.length ?? 0 : 0 }
}

export async function inspectProfile(source: ProfileSource, title: string): Promise<ProfileComparison | null> {
  const p = await call<Preview | null>('profile_preview', { source, title })
  if (!p) return null
  try {
    checkStores(p.stores)
    for (const [i, sgf] of p.games.entries()) {
      loadSgf(sgf)
      if (i % 50 === 49) await new Promise(resolve => setTimeout(resolve, 0))
    }
    const backup = counts(p.stores, { games: p.games.length, reviews: p.reviews })
    const current = p.current && { ...counts(portableStores(), p.current), missing: p.current.missing }
    return { digest: p.digest, created: p.created, backup, current }
  } catch (e) { await cancelPreview(); throw e }
}

export async function applyProfile(digest: string) {
  await profileAction(() => call<void>('profile_apply', { digest, stores: portableStores() }), true)
  window.location.reload()
}

/** Called before rendering the app. Interrupted profile swaps must be resolved
 * before settings, progress and the library are loaded by React. */
export async function prepareProfile() {
  if (!inTauri()) return
  try {
    const pending = await call<Pending | null>('profile_pending')
    if (pending) {
      const applied = await finishPending(pending, localStorage, commit => call('profile_finish', { commit }))
      warnSave(applied ? 'recovered' : 'reverted')
    }
  } catch (e) {
    if (import.meta.env.DEV && (e as { code?: string })?.code === 'unmocked') return
    // Keep the recovery journal intact. Starting React would write defaults into
    // a partially restored store, so allow a retry without mounting the app.
    const root = document.getElementById('root')!, preferred = navigator.language.split('-')[0]
    const locale = isLang(preferred) ? preferred : 'en'
    const msg = document.createElement('p'), button = document.createElement('button')
    msg.textContent = ui('La restauration est interrompue. Vérifie l’espace disque et réessaie.', 'Restore interrupted. Check free disk space and try again.',
      'Restauración interrumpida. Comprueba el espacio libre y vuelve a intentarlo.', 'Restauração interrompida. Confira o espaço livre e tente novamente.', '恢复已中断。请检查可用磁盘空间后重试。', locale)
    button.textContent = ui('Réessayer', 'Try again', 'Reintentar', 'Tentar novamente', '重试', locale)
    button.onclick = () => location.reload()
    root.replaceChildren(msg, button)
    document.documentElement.dataset.ready = ''
    return new Promise<never>(() => {})
  }
  // An old installation has no version marker. Take the independent copy before
  // React writes even a single default. The marker describes this installation,
  // never travels with a restored profile and is not a portable preference.
  try {
    if (!localStorage.getItem('masame.installed.1.2')) {
      await call('profile_before_coach', { stores: portableStores() })
      localStorage.setItem('masame.installed.1.2', '1')
    }
  } catch (e) {
    if (!(import.meta.env.DEV && (e as { code?: string })?.code === 'unmocked')) warnSave('backup')
  }
  // A daily local safety copy, off the critical first-paint path. Never enumerate
  // localStorage or send the profile to a remote service.
  setTimeout(() => {
    profileAction(() => call('profile_daily', { stores: portableStores() })).catch(() => warnSave('backup'))
  }, 5000)
}
