import { ui } from './i18n/ui'
// The "Mes parties" door: the OGS games going on (my turn first), then every game kept in the library, filtered by
// source and searched by opponent or SGF title, 50 at a time; a row opens the game on the board. Importing an SGF lives here too.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { failureText, t } from './i18n'
import { inTauri } from './katago'
import * as library from './library'
import type { Game, Sign } from './game'
import type { Entry, Source } from './library'
import * as ogs from './ogs'
import { isMobile, shortcut } from './platform' // OGS on phones: v1.1
import { rankName } from './rank'
import { Seg } from './Seg'
import { searchText } from './searchText'
import { Sheet } from './Sheet'
import { Icon } from './Icon'
import { LibraryPreview } from './workspace/LibraryPreview'
import { canPreview } from './workspace/preview'
import { askFirst } from './files'
import './workspace/library.css'
import './touch/library.css'
import { origins, servers, type Origin } from './archives/provenance'
import { protectedSource } from './ogsSafety'
import './archives/archives.css'

const H = 3600_000, D = 24 * H

/** Time left on a correspondence clock: "2 d 4 h", or "5 h" / "40 min" under a day. */
export function timeLeft(ms: number): string {
  ms = Math.max(0, ms)
  const d = Math.floor(ms / D), h = Math.floor((ms % D) / H)
  return d ? t.days(d, h) : h ? t.ogsHours(h) : t.ogsMinutes(Math.floor(ms / 60_000))
}

/** My turn first, the most urgent first; then the newest. */
export const activeOrder = (a: ogs.ActiveRow, b: ogs.ActiveRow) =>
  +b.myTurn - +a.myTurn || (a.myTurn ? (a.expires ?? Infinity) - (b.expires ?? Infinity) : 0) || b.id - a.id

export type Filter = 'all' | 'ai' | 'ogs' | 'two' | 'file'
export const FILTERS: Filter[] = ['all', 'ai', 'ogs', 'two', 'file']
const SOURCES: Record<Exclude<Filter, 'all'>, Source[]> = { ai: ['ai'], ogs: ['ogs'], two: ['two'], file: ['file', 'position'] }
/** Who the player faced: the other side, or both sides when the player's colour is unknown. */
// the AI is named in the language shown, not the one its game was saved in
export const named = (e: Entry, p: Entry['black']) => e.source !== 'ai' ? p : { ...p, name: e.initiation ? ui('Initiation', 'Starter', 'Iniciación', 'Iniciação', '入门对手') : e.era ? t.masterOf(e.era) : p.rank ? t.botName(p.rank) : p.name }
export const opponents = (e: Entry) => (e.me === 1 ? [named(e, e.white)] : e.me === -1 ? [named(e, e.black)] : [e.black, e.white])
const serverName = (origin: Origin) => origin === 'unknown' ? ui('Non précisée', 'Unspecified', 'Sin especificar', 'Não informada', '未指定') : servers[origin]
const provenance = () => ui('Provenance du SGF', 'SGF origin', 'Origen del SGF', 'Origem do SGF', 'SGF 来源')
const originOptions = () => origins.map(key => <option key={key} value={key}>{serverName(key)}</option>)
interface Criteria { server?: Origin; favorite?: boolean; size?: number; status?: 'reviewed' | 'unfinished' | 'finished' }
/** Use just the local index. A review with zero key moments still counts as a review. */
export function filtered(xs: Entry[], f: Filter, q: string, by: Criteria = {}): Entry[] {
  const s = searchText(q)
  return xs.filter(e => (f === 'all' || SOURCES[f].includes(e.source))
    && (!by.server || library.fileOrigin(e) === by.server)
    && (!by.favorite || e.favorite === true)
    && (!by.size || e.size === by.size)
    && (by.status !== 'reviewed' || !!e.review)
    && (by.status !== 'unfinished' || !e.result)
    && (by.status !== 'finished' || !!e.result)
    && (!s || opponents(e).some(p => searchText(p.name).includes(s))
      || searchText(library.displayTitle(e) ?? '').includes(s)))
}
// Imported SGFs may have non-standard sizes. Keep a chosen size visible even if its last game was deleted.
export function boardSizes(xs: Entry[], size?: number) {
  const sizes = new Set(xs.map(e => e.size))
  if (size) sizes.add(size)
  return [...sizes].sort((a, b) => a - b)
}
/** The first `pages` pages of PAGE rows, and whether more remain. */
export const paged = <T,>(xs: T[], pages: number) => ({ rows: xs.slice(0, pages * library.PAGE), more: xs.length > pages * library.PAGE })
/** The result from the player's side: Won · B+R, Lost · W+4.5, Draw, Unfinished; the bare RE when the side is unknown. */
export function outcome(e: Entry): string {
  const re = e.result
  if (!re) return t.lbUnfinished
  if (re === '0' || /^(draw|jigo)/i.test(re)) return t.lbDraw
  if (!e.me) return t.resultShort(re)
  return `${re[0] === (e.me === 1 ? 'B' : 'W') ? t.lbWon : t.lbLost} · ${t.resultShort(re)}`
}
/** Finished OGS games not in the library yet: opening one imports it. */
export const notImported = (rows: ogs.GameRow[], xs: Entry[]) => rows.filter(g => !xs.some(e => e.ogsId === g.id))
/** A row's badges. Later activities add theirs here (from their Entry fields). */
export const badges = (e: Entry): string[] => [
  e.endgamePractice && t.endgamePractice,
  e.review && t.lbMoments(e.review.moments),
  e.memory && t.lbMemory(e.memory.recalled, e.memory.total),
  e.counted && t.lbCounted,
].filter((x): x is string => !!x)

// the AI's name already carries its rank ("KataGo human 10k")
const who = (p: { name: string; rank: string }, sign: 1 | -1) =>
  <span key={sign} className="who" data-color={sign}><span className="nm">{p.name || t.color(sign)}</span>{p.rank && !p.name.endsWith(p.rank) && <span className="rk">{p.rank}</span>}</span>

const bookmark = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4.5z" /></svg>
const trash = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M9 6V3h6v3M6 6l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7" /></svg>

export function GamesSheet({ onClose, opener, onResume, onOpen, onImport, onImportOgs, onDelete, file, previewBlocked }: {
  onClose: () => void; opener: HTMLElement | null
  onResume: (id: number) => void // an ongoing OGS game
  previewBlocked?: boolean
  onOpen: (e: Entry, cursor?: number) => void // a library game, shown on the board
  onImport: () => void // Import an SGF…
  file?: { game: Game; me: Sign | 0 } // unchanged locally opened SGF, outside any protected session
  onImportOgs: (id: number) => void // a finished OGS game not in the library yet
  onDelete: (e: Entry) => Promise<void>
}) {
  const active = useSyncExternalStore(ogs.active.subscribe, ogs.active.get)
  const searches = useSyncExternalStore(ogs.searches.subscribe, ogs.searches.get)
  const entries = useSyncExternalStore(library.subscribe, library.get)
  const [error, setError] = useState<unknown>(null)
  const [deleting, setDeleting] = useState<string | null>(null), [writeError, setWriteError] = useState<unknown>(null)
  const erase = async (e: Entry) => {
    if (deleting) return
    setDeleting(e.id); setWriteError(null)
    try { if (await askFirst(t.gamesDeleteAsk, t.gamesDelete)) await onDelete(e) }
    catch (err) { setWriteError(err) }
    finally { setDeleting(null) }
  }
  const [filter, setFilter] = useState<Filter>('all'), [q, setQ] = useState(''), [pages, setPages] = useState(1)
  const [by, setBy] = useState<Criteria>({})
  const [peek, setPeek] = useState<string | null>(null)
  const previewButton = useRef<HTMLButtonElement>(null)
  const collapse = () => { setPeek(null); previewButton.current?.focus() }
  const searchLabel = t.libraryPreview.search
  const [saving, setSaving] = useState<string | null>(null)
  const favoriteFilter = useRef<HTMLButtonElement>(null), search = useRef<HTMLInputElement>(null)
  const sizes = useMemo(() => boardSizes(entries ?? [], by.size), [entries, by.size])
  const isFiltered = filter !== 'all' || q !== '' || !!(by.favorite || by.status || by.size || by.server)
  const localFile = !previewBlocked && file && protectedSource(file.game) === null ? file.game : undefined
  const inspection = useMemo(() => localFile ? library.inspectFile(localFile, entries) : undefined, [localFile, entries])
  const [origin, setOrigin] = useState<Origin>()
  const [indexing, setIndexing] = useState(false), [skipped, setSkipped] = useState(0)
  const inspecting = useRef(0)
  const [checked, setChecked] = useState(false)
  const older = !checked && !previewBlocked && entries?.some(library.needsFileOrigin)
  useLayoutEffect(() => {
    setIndexing(false); setChecked(false); setOrigin(undefined); setSkipped(0)
    return () => { inspecting.current++ }
  }, [localFile, previewBlocked])
  // Browsing the index (including hovering, searching or bookmarking) never opens SGFs.
  // Only a provenance filter, an explicit check or a request to keep a file needs old records.
  const scan = async () => {
    const id = ++inspecting.current
    setIndexing(true)
    const count = await library.learnFileOrigins(() => id === inspecting.current)
    if (id !== inspecting.current) return false
    setIndexing(false); setChecked(true); setSkipped(count ?? 0)
    return true
  }
  useEffect(() => { if (by.server && older && !indexing) void scan() }, [by.server, older, indexing])
  const refine = (criteria: Criteria) => { setPeek(null); setBy({ ...by, ...criteria }); setPages(1) }
  const reset = () => {
    setPeek(null); setBy({}); setFilter('all'); setQ(''); setPages(1)
    search.current?.focus()
  }
  const [keeping, setKeeping] = useState(false), [kept, setKept] = useState<string | null>(null)
  const [located, setLocated] = useState<string | null>(null)
  const keptRow = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (kept || located) keptRow.current?.focus() }, [kept, located])
  const keepFile = async () => {
    if (!file || !localFile || !inspection || !entries || keeping || deleting || saving || indexing) return
    if (older && !inspection.similar) {
      if (!await scan() || library.inspectFile(localFile)?.similar) return
    }
    setKeeping(true); setWriteError(null)
    try {
      const id = await library.keep(file.game, 'file', file.me, { fileServer: origin ?? inspection.origin })
      if (library.active(file.game) && library.get()?.some(e => e.id === id)) {
        reset(); setKept(id)
      }
    } catch (err) { setWriteError(err) }
    finally { setKeeping(false) }
  }
  const toggleFavorite = async (e: Entry, button: HTMLButtonElement) => {
    if (saving || deleting === e.id) return
    setSaving(e.id); setWriteError(null)
    // The focused row is about to leave the list. Keep the keyboard inside the sheet.
    if (by.favorite) {
      if (peek === e.id) setPeek(null)
      const row = button.closest('li')
      const neighbor = row?.nextElementSibling ?? row?.previousElementSibling
      ;(neighbor?.querySelector<HTMLButtonElement>('.lib-favorite') ?? favoriteFilter.current)?.focus()
    }
    try { await library.patch(e.id, { favorite: !e.favorite }) }
    catch (err) { setWriteError(err) } // library.write already rolled the index back
    finally { setSaving(null) }
  }
  useEffect(() => { if (inTauri()) library.load().catch(setError) }, [])
  // OGS filter: the finished OGS games, 20 a page, fetched only when asked for
  const [done, setDone] = useState<{ rows: ogs.GameRow[]; page: number; more: boolean } | null>(null)
  const [doneErr, setDoneErr] = useState<unknown>(null), [loading, setLoading] = useState(false)
  const loadDone = (page: number) => {
    setLoading(true); setDoneErr(null)
    ogs.history(page).then(r => setDone(d => ({ rows: [...(page > 1 && d ? d.rows : []), ...r.rows], page, more: r.more })), setDoneErr)
      .finally(() => setLoading(false))
  }
  const showOgs = filter === 'ogs' && !!ogs.me && inTauri()
  const now = Date.now()
  const ongoing = ogs.me ? [...active ?? []].sort(activeOrder) : []
  const detail = (g: ogs.ActiveRow) => [
    `${g.size}×${g.size}`,
    g.phase === 'stone removal' ? t.ogsCounting : g.myTurn ? t.ogsYourTurn : t.ogsTheirTurn,
    g.corr && g.myTurn && g.expires !== undefined && timeLeft(g.expires - now),
  ].filter(Boolean).join(' · ')
  const list = entries && filtered(entries, filter, q, by)
  // A historical file can be many pages down. Bring just this row forward for this visit.
  const pin = kept || located ? list?.find(e => e.id === (kept ?? located)) : undefined
  const stored = !!kept && !!pin
  const page = list && paged(pin ? [pin, ...list.filter(e => e !== pin)] : list, pages)

  const expanded = !isMobile && !previewBlocked && peek && page?.rows.find(e => e.id === peek && canPreview(e, active))
  useEffect(() => { if (peek && !expanded) setPeek(null) }, [peek, expanded])
  const currentTitle = localFile && !stored && library.gameTitle(localFile)
  const duplicate = inspection?.exact ?? inspection?.similar
  const duplicateLabel = duplicate && (library.displayTitle(duplicate) || [duplicate.black.name, duplicate.white.name].filter(Boolean).join(' / ') || t.date(duplicate.date))
  const hasFiles = entries?.some(e => e.source === 'file' && e.ogsId === undefined)

  return (
    <Sheet title={t.doors.games} onEscape={expanded ? collapse : undefined} onClose={onClose} opener={opener} heading={!isMobile &&
      <button className="lib-import" onClick={onImport} title={shortcut('O')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 15v5h16v-5" /></svg>
        {t.gamesImport}
      </button>}>
      {(ongoing.length > 0 || (ogs.me && searches.length > 0)) && <section>
        <div className="lab"><span>{t.ongoing}</span><span /></div>
        {ongoing.map(g => (
          <button key={g.id} className={`game-row${g.myTurn && g.phase === 'play' ? ' turn-mine' : ''}`} onClick={() => onResume(g.id)}>
            <span className="who"><span className="nm">{g.opponent.username}</span>{g.opponent.rank && <span className="rk">{g.opponent.rank}</span>}</span>
            <span className="dim">{detail(g)} · <span className="go">{t.resume}</span></span>
          </button>
        ))}
        {searches.map(s => (
          <div key={s.uuid} className="ogs-item">
            <span className="dim">{t.ogsCorrSearch(s.size)}</span>
            <span className="ogs-acts"><button className="link" onClick={() => { try { ogs.cancelSearch(s.uuid) } catch { /* offline: it ends with the session */ } }}>{t.cancel}</button></span>
          </div>
        ))}
      </section>}

      <section className="lib-panel">
        <div className="lab lib-summary">
          <span aria-live="polite" aria-atomic="true">{ui('Bibliothèque', 'Library', 'Biblioteca', 'Biblioteca', '棋谱库')} {list && <b>{list.length}{isFiltered && ` / ${entries?.length}`}</b>}</span>
          {isFiltered && <button className="link" onClick={reset}>{ui('Réinitialiser', 'Reset filters', 'Restablecer filtros', 'Limpar filtros', '重置筛选')}</button>}
        </div>
        {!inTauri() ? <p className="say">{t.gamesInAppOnly}</p> : <>
          {entries && (localFile || keeping || stored) && <div className="lib-current">
            <span role="status">{keeping ? ui('Enregistrement…', 'Saving…', 'Guardando…', 'Salvando…', '正在保存…') : stored
              ? ui('SGF dans la bibliothèque', 'SGF in your library', 'SGF en tu biblioteca', 'SGF na sua biblioteca', 'SGF 已在棋谱库中')
              : ui('SGF ouvert sur le goban', 'SGF open on the board', 'SGF abierto en el tablero', 'SGF aberto no tabuleiro', '当前棋盘打开的 SGF')}
              {currentTitle && <bdi className="lib-title" title={currentTitle}>{currentTitle}</bdi>}</span>
            {localFile && inspection && !stored && <div className="lib-archive">
              <span>{localFile.info.size}×{localFile.info.size} · {localFile.info.result ? t.resultShort(localFile.info.result) : t.lbUnfinished}</span>
              <label>{provenance()}
                <select value={origin ?? inspection.origin} disabled={keeping || !!inspection.exact}
                  onChange={event => setOrigin(event.target.value as Origin)}>{originOptions()}</select>
              </label>
              {duplicate && <p role="status">{inspection.exact
                ? ui('Déjà dans la bibliothèque.', 'Already in your library.', 'Ya está en tu biblioteca.', 'Já está na biblioteca.', '棋谱库中已存在。')
                : ui('Mêmes coups. Les annotations restent séparées.', 'Same moves. Notes will stay separate.',
                  'Mismas jugadas. Las anotaciones se guardan por separado.', 'Mesmas jogadas. As anotações ficam separadas.', '手顺相同。注释会分开保留。')}
                {' '}<bdi>{duplicateLabel}</bdi></p>}
              <div className="lib-archive-actions">
                {!duplicate && older && <button type="button" className="link" disabled={indexing || keeping} onClick={() => void scan()}>
                  {ui('Vérifier les anciens SGF', 'Check older SGFs', 'Comprobar SGF anteriores', 'Verificar SGFs anteriores', '检查旧棋谱')}
                </button>}
                {duplicate && <button type="button" className="link" disabled={keeping || !!deleting || !!saving}
                  onClick={() => { reset(); setLocated(duplicate.id); keptRow.current?.focus() }}>
                  {ui('Retrouver la partie', 'Find existing game', 'Ver partida guardada', 'Localizar partida salva', '定位已有棋局')}
                </button>}
                {!inspection.exact && <button className="link" disabled={keeping || indexing || !!deleting || !!saving} onClick={keepFile}>
                  {inspection.similar ? ui('Garder les deux', 'Keep both', 'Guardar ambas', 'Salvar ambas', '两份都保留')
                    : ui('Garder ce SGF', 'Keep this SGF', 'Guardar este SGF', 'Salvar este SGF', '保存此 SGF')}
                </button>}
              </div>
            </div>}
          </div>}
          {(isMobile || !!entries?.length || isFiltered || !!ogs.me) && <>
            <Seg label={t.gamesFilterLabel} value={filter} options={FILTERS.filter(f => !isMobile || f !== 'ogs').map(f => [f, t.gamesFilters[f]])} set={f => { setPeek(null); setFilter(f); if (f !== 'file' && f !== 'all') setBy({ ...by, server: undefined }); setPages(1) }} />
            <input ref={search} className="ogs-input" type="search" value={q} onChange={e => { setPeek(null); setQ(e.target.value); setPages(1) }} placeholder={isMobile ? ui('Titre ou adversaire', 'Title or opponent', 'Título o rival', 'Título ou adversário', '标题或对手') : searchLabel}
              aria-label={searchLabel}
              autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
            <div className="lib-options">
              <button ref={favoriteFilter} aria-label={ui('Favoris', 'Favorites', 'Favoritos', 'Favoritos', '收藏')} aria-pressed={!!by.favorite} onClick={() => refine({ favorite: !by.favorite })}>
                {bookmark}{!isMobile && ui('Favoris', 'Favorites', 'Favoritos', 'Favoritos', '收藏')}
              </button>
              <select aria-label={ui('Taille du goban', 'Board size', 'Tamaño del tablero', 'Tamanho do tabuleiro', '棋盘路数')} value={by.size ?? ''}
                onChange={e => refine({ size: Number(e.target.value) || undefined })}>
                <option value="">{isMobile ? ui('Taille', 'Size', 'Tamaño', 'Tamanho', '路数') : ui('Toutes tailles', 'All sizes', 'Todos los tamaños', 'Todos os tamanhos', '全部路数')}</option>
                {sizes.map(n => <option key={n} value={n}>{n}×{n}</option>)}
              </select>
              <select aria-label={ui('État de la partie', 'Game status', 'Estado de la partida', 'Estado da partida', '对局状态')} value={by.status ?? ''}
                onChange={e => refine({ status: (e.target.value || undefined) as Criteria['status'] })}>
                <option value="">{isMobile ? ui('État', 'Status', 'Estado', 'Estado', '状态') : ui('Tous états', 'All statuses', 'Todos los estados', 'Todos os estados', '全部状态')}</option>
                <option value="reviewed">{ui('Analysées', 'Reviewed', 'Analizada', 'Analisada', '已复盘')}</option>
                <option value="finished">{ui('Terminées', 'Finished', 'Terminada', 'Concluída', '已结束')}</option>
                <option value="unfinished">{ui('Inachevées', 'Unfinished', 'Sin terminar', 'Em andamento', '未结束')}</option>
              </select>
              {(hasFiles || by.server) && (filter === 'all' || filter === 'file') && <select className="lib-origin" aria-label={provenance()} value={by.server ?? ''}
                onChange={e => refine({ server: (e.target.value || undefined) as Origin | undefined })}>
                <option value="">{ui('Toutes provenances', 'All origins', 'Todos los orígenes', 'Todas as origens', '全部来源')}</option>
                {originOptions()}
              </select>}
            </div>
          </>}
          {indexing && <p className="say" role="status">{ui('Lecture des anciens SGF…', 'Reading older SGFs…', 'Leyendo los SGF anteriores…', 'Lendo SGFs anteriores…', '正在读取旧棋谱…')}</p>}
          {!indexing && skipped > 0 && <p className="say" role="status">{ui('SGF illisibles', 'Unreadable SGFs', 'SGF ilegibles', 'SGFs ilegíveis', '无法读取的 SGF')} · {skipped}</p>}
          {!!writeError && <p className="say err" role="alert">{failureText(writeError)}</p>}
          {error ? <p className="say err" role="alert">{failureText(error)}</p>
            : !page ? <p className="say">{t.gamesLoading}</p>
            : !page.rows.length ? <p className="say">{entries!.length ? t.gamesNoMatch : t.gamesEmpty}</p>
            : <ul className="lib" inert={keeping}>
              {page.rows.map(e => {
                const bs = badges(e), names = opponents(e).map((p, i) => p.name || t.color(e.me === 1 || i === 1 ? -1 : 1)).join(' / ')
                const title = library.displayTitle(e), server = library.fileOrigin(e)
                const resume = isMobile && !e.result && (e.source === 'ai' || e.source === 'two')
                const label = [title, names, t.date(e.date)].filter(Boolean).join(' · ')
                const shown = expanded === e, previewLabel = shown ? t.libraryPreview.hide : t.libraryPreview.show
                const mark = e.favorite ? (ui('Retirer des favoris', 'Remove from favorites', 'Quitar de favoritos', 'Remover dos favoritos', '取消收藏')) : (ui('Ajouter aux favoris', 'Add to favorites', 'Añadir a favoritos', 'Adicionar aos favoritos', '收藏'))
                return <li key={e.id} className="lib-item"><button className="lib-row" ref={pin === e ? keptRow : undefined} disabled={deleting === e.id} onClick={() => onOpen(e)}>
                  {title && <bdi className="lib-title" title={title}>{title}</bdi>}
                  <span className="lib-top">
                    <span className="lib-who" title={names}>{e.me ? who(opponents(e)[0], e.me === 1 ? -1 : 1) : <>{who(e.black, 1)}<span className="vs">·</span>{who(e.white, -1)}</>}</span>
                    <span className="lib-res" data-resume={resume || undefined}>{resume ? t.libraryPreview.open : outcome(e)}</span>
                  </span>
                  <span className="lib-sub">{[t.date(e.date), `${e.size}×${e.size}`, server && server !== 'unknown' && servers[server], e.rankRead && t.lbPlayedLike(rankName(e.rankRead.all))].filter(Boolean).join(' · ')}</span>
                  {bs.length > 0 && <span className="lib-badges">{bs.map(b => <i key={b}>{b}</i>)}</span>}
                </button>
                {!isMobile && !previewBlocked && canPreview(e, active) && <button className="lib-peek" ref={shown ? previewButton : undefined}
                  title={previewLabel} aria-label={`${previewLabel} · ${label}`} aria-expanded={shown} disabled={deleting === e.id}
                  onClick={ev => { ev.currentTarget.focus({ preventScroll: true }); setPeek(shown ? null : e.id) }}>
                  <Icon name={shown ? 'eye-off' : 'eye'} />
                </button>}
                <button className="lib-favorite" title={mark} aria-label={`${mark} · ${label}`} aria-pressed={!!e.favorite}
                  aria-disabled={!!saving || deleting === e.id} onClick={ev => void toggleFavorite(e, ev.currentTarget)}>{bookmark}</button>
                <button className="link lib-delete" disabled={!!deleting || saving === e.id} onClick={() => void erase(e)}
                  title={deleting === e.id ? t.gamesDeleting : t.gamesDelete} aria-label={t.gamesDeleteLabel(label)}>
                  {trash}
                </button>
                {shown && <LibraryPreview entry={e} onOpen={cursor => onOpen(e, cursor)} disabled={deleting === e.id} />}
                </li>
              })}
            </ul>}
          {page?.more ? <button className="link ogs-more" onClick={() => setPages(p => p + 1)}>{t.ogsMore}</button>
            : showOgs && !done && !loading && !doneErr && <button className="link ogs-more" onClick={() => loadDone(1)}>{t.ogsMore}</button>}
          {showOgs && (done || loading || doneErr) && <>
            <div className="lab"><span>{t.gamesOgsFinished}</span><span /></div>
            {done && (notImported(done.rows, entries ?? []).length
              ? notImported(done.rows, entries ?? []).map(g => (
                <button key={g.id} className="game-row" onClick={() => onImportOgs(g.id)}>
                  <span className="who"><span className="nm">{g.opponent.username}</span>{g.opponent.rank && <span className="rk">{g.opponent.rank}</span>}</span>
                  <span className="dim">{[`${g.size}×${g.size}`, g.result && t.resultShort(g.result), t.date(g.date)].filter(Boolean).join(' · ')}</span>
                </button>))
              : !done.more && <p className="say">{t.gamesOgsAllKept}</p>)}
            {loading && <p className="say">{t.ogsLoading}</p>}
            {!!doneErr && <p className="say err" role="alert">{failureText(doneErr)}</p>}
            {done?.more && !loading && <button className="link ogs-more" onClick={() => loadDone(done.page + 1)}>{t.ogsMore}</button>}
          </>}
        </>}
      </section>

      {isMobile && <section className="opts">
        <button className="btn" onClick={onImport} title={shortcut('O')}>{t.gamesImport}</button>
      </section>}
    </Sheet>
  )
}
