import { chooseInitiationMove } from './initiation/opponent'
import { guided, initiation, report, OfflineRoutes, CoachOptions, useCoach } from './coach/Controls'
import { useRecap } from './coach/useRecap'
import { ui } from './i18n/ui'
import { Seal, Watermark } from './Seal'
import { ProgressBar } from './ProgressBar'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react'
import { Help, Shortcuts } from './workspace/Help'
import { Atelier, thumb } from './workspace/Atelier'
import { Camera } from './workspace/Camera'
import { BoardPrint } from './workspace/BoardPrint'
import { appearance, LIGHTS, type Appearance } from './workspace/presets'
import { StudioControls } from './StudioControls'
import { DraftWarning, ProfilePanel, SaveWarning } from './ProfilePanel'
import { onlyPendingSave, subscribeSave, writePortable } from './profileSave'
import { DRAFT } from './workspace/draftStorage'
import { useWorkspace, WorkspaceBar } from './workspace/useWorkspace'
import { diagram, hasMarkup, markedAt } from './workspace/markup'
import { useKeyboardBoard } from './workspace/keyboard'
import { applyComfort, preferences, reducedMotion } from './workspace/comfort'
import { PracticePlan } from './today/PracticePlan'
import { captureName, captureGoal } from './workspace/CapturePanel'
import { lessonTitles, progress as firstStepsProgress, STEPS } from './workspace/firstSteps'
import './workspace/atelier.css'
import './workspace/desktop.css'
import './mobile.css'
import { BoardView } from './board/BoardView'
import { boardMoveNumbersWithNotes, nextMoveNumberMode, type MoveNumberMode } from './board/moveNumbers'
import { Ambience } from './board3d/ambience'
import { centreShift } from './board/frame'
import { bindStudyWheel } from './board/studyWheel'
import type { Board3D, Board3DOptions, Board3DState, FallbackReason } from './board3d/Board3D'
import { rng } from './board/noise'
import { adjustRank, botProfile, clampEra, clampRank, decide, DEFAULT_RANK, lessonFlags, MASTER_RANK, RANKS, stepEra, stepRank } from './bot'
import { askFirst, confirmDiscard, openSgfFile, readDroppedSgf, savePngFile, saveSgfFile } from './files'
import { RuleOptions, areaTally } from './RuleOptions'
import { analysisRulesLabel, canCountLocally, gameRules, localRules, scoringMethod, validKomi, type LocalRules } from './rules'
import { Game, type GameNode, type Move, type Sign, type Vertex } from './game'
import { analyze, call, candidates, gtp, inTauri, on, type Analysis, type EngineStatus, type NetState, type Progress } from './katago'
import { Networks } from './Networks'
import { PlaySetup } from './PlaySetup'
import { handMove, handWanted, loadHand } from './opponentHand'
import type { OpponentHand } from './board3d/hand'
import { notify } from './notify'
import { OgsSection } from './OgsSection'
import { Clock } from './Clock'
import { handicapStones, proposeHandicap, stepHandicap } from './handicap'
import { CLOCKS, flagAt, read, sgfTime, startClock, sync, timeUp, type ClockSetting, type LocalClock } from './localClock'
import { Seg } from './Seg'
import { Switch } from './Switch'
import * as ogs from './ogs'
import { blockAssistance } from './katago'
import { confirmFinished, protectGame, protectedSource, settledResult } from './ogsSafety'
import { ogsText } from './ogsText'
import { recoverFinished, startRecovery } from './ogsRecovery'
import { Sheet } from './Sheet'
import { Reader, readingLabel, BookPicker } from './themes/Reader'
import { loadClassic, type Classic } from './classics/classics'
import { useStudy13 } from './study13'
import { Servers, OnlineRoom, type Server } from './OnlineRoom'
import { boardMaterials, changeAppearance } from './themes/appearance'
import { readTheme, ThemeGallery, themeName, themeLabel, Readout, type Theme } from './themes/themes'
import { Icon } from './Icon'
import { Timeline } from './Timeline'
import { CategoryTable, ReviewOverview } from './workspace/ReviewOverview'
import { cardSkin, HOME, LOOKS, readyDecors, type Orbit } from './board3d/logic'
import { noDead, score, suggestDead, toggleDead, type Dead } from './scoring'
import { sgfGameCount, loadSgf, MAX_SGF, readResult, resignResult, saveSgf, scoreResult, timeResult } from './sgf'
import { failureText, LocalizedError, pick, setLang, storedLang, t, type Lang, type Msg } from './i18n'
import type { Decor } from './board3d/decors'
import { readySets } from './board3d/stoneSets'
import { readyShapes, readyWoods } from './board3d/gobans'
import { autoDecor } from './board3d/auto'
import { validMinute } from './board3d/daylight'
import { isMac, isMobile, shortcut } from './platform'
import { useFullscreen, useWindowTheme } from './window'
import { getVersion, onBackButtonPress } from '@tauri-apps/api/app'
import { checkDue, inUpdate, updateProgress, updateSettings, type UpdateInfo, type UpdateStatus } from './update'
import { UpdatePanel, UpdateProgress } from './UpdatePanel'
import { fromOf, gradeTry, leadsOf, lessonBoard, levelsOf, momentAt, readGame, REPLY, reviewEnd, verdict, type Moment, type Step } from './review'
import { accuracy, classify, decidedLoss, NOTABLE, parseRank, shownLoss, tally, type Cat, type Judged, type Levels, type Pos } from './classify'
import { catColor } from './cats'
import { CatIcon } from './CatIcon'
import { bookMoves, loadBook } from './book'
import { useJoseki } from './joseki/useJoseki'
import { phaseLine, useExercises } from './exercises/useExercises'
import { anchored, loadRanks, localRank, rankName, readRank, saveRanks, withReading, type Reading } from './rank'
import { useAutoReview } from './exercises/useAutoReview'
import { useMining } from './tsumego/useMining'
import { load as loadDeck, reviewKey, weakest } from './exercises/deck'
import { tone } from './joseki/practice'
import { load as loadRitual, openingBook } from './today/ritual'
import { useToday } from './today/useToday'
import { MonthLetters } from './MonthLetters'
import { canGuess, useClassics } from './classics/useClassics'
import { LearnSheet, OgsRating, RankProgress, storeTab, WhereLost, type DeckRow, type ProgressSection } from './LearnSheet'
import { GamesSheet, named } from './GamesSheet'
import { canOpenAt } from './workspace/preview'
import { menuEnabled } from './menu'
import * as library from './library'
import { isLocal, local, noteRank, noteReview, practiseAfterResignation, resignedOpponent, resumeEntry, unfinished, useCurrentGame, type Bot } from './current'
import { useMentor } from './useMentor'
import { useCounting } from './count/useCounting'
import { useMemory } from './memory/useMemory'
import { loadStones, lockedSets, patina, saveStones, statsOf, toAnnounce, unlockAll, unlocked } from './stonesEarned'
import { COUNTS, countStep, handStep, HAND } from './today/ritual'
import { useEditor } from './editor/useEditor'
import { Kifu } from './KifuPage'
import type { Actions as Destinations, Line as SearchLine } from './workspace/finder'

const ShareSheet = lazy(() => import('./ShareSheet'))
const QuickFind = lazy(() => import('./workspace/QuickFind'))

// free analysis: a near-instant read, then one that sharpens it
const QUICK = { maxVisits: 80, overrideSettings: { maxTime: 0.3 } }, DEEP = { maxVisits: 800, overrideSettings: { maxTime: 2.5 } }

const SIZES = [9, 13, 19]
const RETRY: Cat[] = ['inaccuracy', 'mistake', 'miss', 'blunder'] // the categories whose move has a lesson to retry
const HUMAN_BYTES = 99_066_230
// the analysis net a phone recommends (networks.rs: fast on the iPhone, compact on Android), named in the first-run card
const PHONE_NET_BYTES = /Android/.test(globalThis.navigator?.userAgent || '') ? 14_466_254 : 97_898_094
const BOT_VISITS = 60, TERRITORY_VISITS = 150, FINAL_VISITS = 300
const BOT_ATTEMPTS = 3 // a failed query (engine restarting on another net, crash) is retried after 1 s, then 2 s
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const random = rng(Date.now())
type Renderer = Appearance['renderer']
const AUTOPLAY = [0.5, 1, 2, 4] as const // seconds per move
interface Settings extends Appearance {
  theme: Theme
  themeBoard: boolean
  // A device preference only. Profile exports intentionally omit this flag.
  mobileRendererChosen?: boolean
  lang: Lang; opponent: 'human' | 'ai' | 'ogs'; ogsSpeed: ogs.Speed; color: 'b' | 'w' | 'r'; myRank: string; aiRank: string; autoAdjust: boolean; botResign: boolean; delay: boolean; territory: boolean
  langChosen: boolean; panelHidden: boolean; coords: boolean; autoUpdate: boolean; updateChecked: number; autoplay: typeof AUTOPLAY[number]
  botResignMigrated: true
  localRules: LocalRules; localKomi?: number
  handicap: number; clock: ClockSetting
  style: 'level' | 'era'; era: number; mentor: boolean // a Master of an era instead of the AI level; the mentor (v0.5 B)
}
const SETTINGS_KEY = 'baduk.settings'
export function loadSettings(): Settings {
  const d: Settings = {
    theme: 'auto', themeBoard: false,
    localRules: 'japanese', lang: 'en', opponent: 'ai', ogsSpeed: 'rapid', color: 'b', myRank: DEFAULT_RANK, aiRank: DEFAULT_RANK, autoAdjust: true, botResign: false, botResignMigrated: true, delay: true, territory: false,
    renderer: '3d', camera: 'study', light: 'auto', highContrast: false, decor: 'atelier', stones: 'japonaise', ambientSound: false, depthOfField: true, opponentHand: true, goban: 'table', wood: 'kaya', langChosen: false, panelHidden: false,
    coords: true, autoUpdate: true, updateChecked: 0, autoplay: 1, handicap: 0, clock: 'off', style: 'level', era: 1850, mentor: false,
  }
  let j: Partial<Settings> = {}
  try { j = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') ?? {} } catch { /* private mode or garbage: defaults */ }
  const s = { ...d, ...j }
  const fresh = Object.keys(j).length === 0
  const theme = readTheme(j.theme)
  return {
    ...s, theme, themeBoard: theme !== 'auto' && j.themeBoard === true, localRules: localRules(j.localRules), localKomi: validKomi(j.localKomi) ? j.localKomi : undefined, lang: storedLang(j), langChosen: j.langChosen === true,
    // New players can put down the first stone immediately, without an engine or account.
    opponent: fresh ? 'human' : (['human', 'ai', 'ogs'] as const).includes(s.opponent) && !(isMobile && s.opponent === 'ogs') ? s.opponent : 'ai',
    ogsSpeed: (['blitz', 'rapid', 'live', 'correspondence'] as const).includes(s.ogsSpeed) ? s.ogsSpeed : 'rapid', myRank: clampRank(s.myRank), aiRank: clampRank(s.aiRank),
    // Pre-1.0 phones persisted a desktop renderer even though they only displayed 2D.
    renderer: fresh ? '2d' : isMobile ? j.mobileRendererChosen === true && j.renderer === '3d' ? '3d' : '2d'
      : j.renderer === '2d' || j.renderer === '3d' ? j.renderer : webgl2() ? '3d' : '2d',
    camera: s.camera === 'contemplation' ? 'contemplation' : 'study', highContrast: s.highContrast === true,
    light: LIGHTS.includes(s.light) || s.light === 'manual' && validMinute(s.sunMinute) ? s.light : 'auto',
    sunMinute: validMinute(s.sunMinute) ? s.sunMinute : undefined, hemisphere: s.hemisphere === 'south' ? 'south' : undefined,
    decor: s.decor === 'auto' || (readyDecors() as readonly unknown[]).includes(s.decor) ? s.decor : 'atelier', // a décor not shipped yet: the default
    stones: (readySets() as readonly unknown[]).includes(s.stones) ? s.stones : 'japonaise', // a set still to earn is kept and shown as the default (stonesOn)
    ambientSound: s.ambientSound === true, depthOfField: s.depthOfField !== false, opponentHand: s.opponentHand !== false, // on unless switched off, also for settings saved before the option
    goban: (readyShapes() as readonly unknown[]).includes(s.goban) ? s.goban : 'table', wood: (readyWoods() as readonly unknown[]).includes(s.wood) ? s.wood : 'kaya', panelHidden: s.panelHidden === true, ...updateSettings(j),
    coords: typeof j.coords === 'boolean' ? j.coords : true,
    autoplay: AUTOPLAY.includes(s.autoplay) ? s.autoplay : 1,
    // Older profiles automatically saved the former default (true). Apply the new default once.
    botResign: j.botResignMigrated === true && j.botResign === true, botResignMigrated: true,
    handicap: Number.isInteger(s.handicap) && s.handicap >= 2 && s.handicap <= 9 ? s.handicap : 0,
    clock: typeof s.clock === 'string' && Object.hasOwn(CLOCKS, s.clock) ? s.clock : 'off',
    style: s.style === 'era' ? 'era' : 'level', era: clampEra(s.era), mentor: s.mentor === true,
  }
}


/** Board3D.supported() without loading three.js, which stays out of the first bundle (same check). */
function webgl2() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch { return false }
}

/** What App drives, whichever renderer is mounted: the Canvas2D BoardView ("light") or the lazily loaded Board3D. */
type View = { update(s: Board3DState): void; drop(v: Vertex, c: Sign): void; overGrid(e: MouseEvent): boolean; pass?(c: Sign): void; shake?(v: Vertex, c: Sign): void; resetCamera?(): void; frameCamera?(pose: Orbit): void; cameraPose?(): Orbit; snapshot?(): Promise<Blob | null>; destroy(): void }

function Goban({ state: raw, onPlay, onBrowse, view, framing, panelLeft, mode, options, thinking, onFallback, inert, children }: {
  state: Board3DState; onPlay: (v: Vertex) => boolean; onBrowse?: (direction: -1 | 1) => void; view: React.RefObject<View | null>
  framing: React.RefObject<Orbit | null>; panelLeft: boolean; mode: Renderer; options: Board3DOptions; thinking: boolean; onFallback: (r: FallbackReason) => void; inert?: boolean; children?: React.ReactNode
}) {
  const wrap = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), three = useRef<Board3D | null>(null)
  // Swapping the panel and the board moves the frame without resizing it. Keep the
  // same renderer, textures, and orbit while updating the geometry for picking.
  const fitNow = useRef<(() => void) | null>(null)
  useLayoutEffect(() => { fitNow.current?.() }, [panelLeft])
  const { a11y, state, announcement } = useKeyboardBoard(raw, v => {
    if (onPlay(v)) view.current?.drop(v, raw.toPlay)
  })
  const latest = useRef({ onPlay, onBrowse, onFallback, state, options, thinking, inert })
  latest.current = { onPlay, onBrowse, onFallback, state, options, thinking, inert }
  useEffect(() => {
    let live = true, v: View | undefined, ro: ResizeObserver | undefined
    const play = (p: Vertex) => latest.current.onPlay(p)
    const mount = (nv: View, fit: () => void) => {
      v = view.current = nv
      if (import.meta.env.DEV) Object.assign(window, { __badukView: nv }) // UI tests: Board3D.debug.project
      nv.update(latest.current.state)
      if (framing.current && nv.frameCamera) { nv.frameCamera(framing.current); framing.current = null }
      fitNow.current = fit
      ro = new ResizeObserver(fit)
      ro.observe(wrap.current!)
    }
    // Signed translation inside the frame. The caption follows the board.
    const shift = (px: number) => wrap.current?.style.setProperty('--shift', `${px}px`)
    if (mode === '2d') {
      const b = new BoardView(canvas.current!, play)
      mount(b, () => {
        const r = wrap.current!.getBoundingClientRect(), S = Math.min(r.width, r.height), l = r.left + (r.width - S) / 2
        shift(centreShift(l, l + S, r.left, r.right, innerWidth / 2)) // before resize(), which snaps the canvas to the pixel grid
        b.resize(S)
      })
    } else {
      // three.js is a lazy chunk; until it boots the canvas stays empty and Board3D fades in on its first frame
      import('./board3d/Board3D').then(({ Board3D }) => {
        if (!live) return
        const b = three.current = new Board3D(canvas.current!, play, {
          options: latest.current.options, mobile: isMobile, onFallback: r => live && latest.current.onFallback(r), onShift: shift,
        })
        b.setCovered(!!latest.current.inert)
        b.setThinking(latest.current.thinking)
        // Phones draw only the exposed board. Desktop also paints the room behind its controls.
        mount(b, () => {
          const r = wrap.current!.getBoundingClientRect()
          if (isMobile) b.resize(r.width, r.height)
          else b.resize(innerWidth, innerHeight, r)
        })
      }).catch(() => live && latest.current.onFallback('webgl2'))
    }
    return () => { live = false; fitNow.current = null; ro?.disconnect(); v?.destroy(); view.current = three.current = null; shift(0) }
  }, [mode, view, framing])
  const wheelEnabled = !!onBrowse && (mode === '2d' || options.camera === 'study')
  useEffect(() => {
    if (!wheelEnabled) return
    return bindStudyWheel(canvas.current!, e => !!view.current?.overGrid(e), d => latest.current.onBrowse?.(d))
  }, [mode, view, wheelEnabled])
  useEffect(() => { view.current?.update(state); if (import.meta.env.DEV) Object.assign(window, { __badukState: state }) })
  useEffect(() => three.current?.setOptions(options), [options.camera, options.time, options.hemisphere, options.sunMinute, options.highContrast, options.decor, options.stones, options.patina, options.dof, options.goban, options.wood]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => three.current?.setThinking(thinking), [thinking])
  useEffect(() => three.current?.setCovered(!!inert), [inert])
  useEffect(() => {
    if (mode !== '2d') return
    const b = view.current as BoardView | null
    b?.setStones(options.stones); b?.setWood(options.wood ?? 'kaya')
  }, [mode, view, options.stones, options.wood])
  // a fresh canvas per renderer: one canvas can't hold both a 2D and a WebGL context
  return <div className="board-wrap" ref={wrap} inert={inert}>
    <canvas key={mode} {...(raw.frameOnly ? {} : a11y)} ref={canvas} data-r={mode} aria-label={t.boardLabel(state.signMap.length)} />
    {isMobile && mode === '3d' && <div className="board-loading" role="status">{t.preparingBoard}</div>}
    {announcement}{children}
  </div>
}

/** The signed-in OGS player's colour in an imported game, by name (OGS writes usernames in PB/PW). */
const ogsSide = ({ info }: Game): Sign | 0 => !ogs.me ? 0 : info.playerBlack === ogs.me.username ? 1 : info.playerWhite === ogs.me.username ? -1 : 0

/** Keeps an OGS game of mine in the library (once), at its end or when imported. */
const keepOgs = (g: Game, me: Sign | 0, ogsId: number, extra: Partial<library.Entry> = {}, reimport = false) =>
  library.keep(g, 'ogs', me, { ogsId, ...extra }, reimport).then(id => library.active(g) ? id : undefined)

/** The notes short enough for the result card's title line (i18n.test.ts keeps their wordings short); see `said`. */
const shortNotes = new WeakSet<Msg>()
const short = (m: Msg) => (shortNotes.add(m), m)

/** State holding a Msg, rendered at display time (a bare function given to useState's setter would run as an updater). */
function useMsg() {
  const [m, set] = useState<Msg | null>(null)
  return [m, useCallback((v: Msg | null) => set(() => v), [])] as const
}

/** ‹ steps by +1 (a rank: stronger), › by −1. */
function Stepper({ label, value, step, names = [t.stronger(label), t.weaker(label)] }: { label: string; value: string; step: (d: number) => void; names?: string[] }) {
  return (
    <div className="row stepper">
      <span>{label}</span>
      <span className="step">
        <button onClick={() => step(1)} aria-label={names[0]}>‹</button>
        <output aria-live="polite">{value}</output>
        <button onClick={() => step(-1)} aria-label={names[1]}>›</button>
      </span>
    </div>
  )
}

/** The AI's name on the card and in the SGF: a Master of an era, else KataGo at its rank. */
const GuidedGame = lazy(() => import('./initiation/GuidedGame').then(m => ({ default: m.GuidedGame })))
const botName = (b: { rank: string; era?: number; initiation?: true }) => (b.initiation ? initiation() : b.era ? t.masterOf(b.era) : t.botName(b.rank))

/** Keep an accessible way back after the short visual cue disappears, even with animations disabled. */
function MobileReturn({ exit }: { exit: () => void }) {
  const [quiet, setQuiet] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setQuiet(true), 2700)
    return () => clearTimeout(timer)
  }, [])
  return <button className="mobile-return" data-quiet={quiet || undefined} onClick={exit}>{t.touchReturn}</button>
}

export function App() {
  const [game, setGame] = useState(() => new Game({ size: 19 }))
  const currentBoard = useRef(game)
  currentBoard.current = game
  const [deletingGame, setDeletingGame] = useState<Game | null>(null)
  const [ver, rerender] = useReducer((x: number) => x + 1, 0) // Game is mutable; bump after each change
  const verRef = useRef(ver)
  verRef.current = ver
  const view = useRef<View>(null)
  const framing = useRef<Orbit | null>(null)
  const [nextSize, setNextSize] = useState(19)
  const [sound, setSound] = useState(true)
  const [note, setNote] = useMsg()
  const [dirty, setDirty] = useState(false) // moves played/undone since the last new game, open or save
  // the language lives in the settings; t is switched before the render that uses it
  const [settings, setSettings] = useState(() => { const s = loadSettings(); setLang(s.lang); return s })
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setSettings(s => ({ ...s, [k]: v }))
  const [comfort, setComfort] = useState(preferences)
  const [silent, setSilent] = useState(false)
  useLayoutEffect(() => { applyComfort(comfort) }, [comfort])
  const coords = settings.coords
  const toggleCoords = () => setSettings(s => ({ ...s, coords: !s.coords }))
  useEffect(() => { try { writePortable(localStorage, SETTINGS_KEY, JSON.stringify(settings)) } catch { /* private mode */ } }, [settings])

  // the current match against the bot (null = two players), the results by line (keyed by its leaf), the bot's winrates for resigning
  // ritual: the daily 9×9, which never moves the AI level; era: a Master of that year (no auto-adjust); mentor: a lesson (no rank, no auto-adjust)
  const [bot, setBot] = useState<Bot | null>(null)
  const outcomes = useRef(new WeakMap<GameNode, { msg: Msg; re: string }>())
  const outcome = outcomes.current.get(game.leaf), result = outcome?.msg ?? null
  const recorded = game.onMain ? game.info.result : undefined // the result the shown line was loaded or validated with
  const setResult = (g: Game, o: { msg: Msg; re: string } | null) => { if (o) outcomes.current.set(g.leaf, o); else outcomes.current.delete(g.leaf); rerender() }
  const [thinking, setThinking] = useState(false)
  const winrates = useRef(new WeakMap<Move, number>())
  const scored = useRef<Game | null>(null)
  const [botError, setBotError] = useMsg()
  const [diag, setDiag] = useMsg() // "Copy diagnostics": copied, or why not
  const [botRetry, retryBot] = useReducer((x: number) => x + 1, 0)
  // the followed OGS game (its leave() in a ref), an automatch search, the socket's state
  const [online, setOnline] = useState<ogs.Followed | null>(null)
  const leaveOnline = useRef<(() => void) | null>(null)
  const [search, setSearch] = useState<{ size: number; speed: ogs.Speed } | null>(null)
  const [joiningId, setJoiningId] = useState<number | null>(null) // followed, its first gamedata not here yet
  const joining = joiningId !== null
  const searching = useRef<(() => void) | null>(null) // cancels the pending automatch
  const ogsStatus = useSyncExternalStore(ogs.onStatus, ogs.getStatus)
  // a live challenge sent and not answered yet (its keepalive and wait stopped by stop), a game started meanwhile elsewhere
  const [challengeWait, setChallengeWait] = useState<{ id: number; gameId: number; who: string } | null>(null)
  const waiting = useRef<{ id: number; gameId: number; stop: () => void } | null>(null)
  const [started, setStarted] = useState<{ id: number; who: string } | null>(null)
  const challengeRows = useSyncExternalStore(ogs.challenges.subscribe, ogs.challenges.get)
  const activeRows = useSyncExternalStore(ogs.active.subscribe, ogs.active.get)
  useEffect(() => {
    // Only a previous OGS session on this device can need background recovery.
    // A local player never triggers a credential lookup, including on later launches.
    if (isMobile) return
    try { if (localStorage.getItem('masame.ogs.device')) ogs.startBackground() } catch { /* storage unavailable */ }
  }, [])
  const [session2d, setSession2d] = useState(false) // 2D after a WebGL context loss, for this session only
  const renderer: Renderer = session2d ? '2d' : settings.renderer
  const chooseTheme = (theme: Theme) => {
    setExpanded(null)
    setSettings(old => ({ ...old, theme, themeBoard: theme !== 'auto', ...(theme !== 'auto' && { renderer: '2d' as const }) }))
    setSheet(null)
  }
  const panelHidden = (settings.panelHidden || silent) && !isMobile // phones: the card is the only place for the game's controls
  const [fullscreen, setFullscreen] = useFullscreen()
  useEffect(() => { requestAnimationFrame(() => requestAnimationFrame(() => { document.documentElement.dataset.ready = '' })) }, [])
  // counting phase after two passes: which stones are dead (suggested by KataGo, toggled by the player)
  const [counting, setCounting] = useState<{ game: Game; dead: Dead; own: number[] | null } | null>(null)
  const [clock, setClock] = useState<LocalClock | null>(null) // a local game's byo-yomi clock, dropped with its game
  const [clockPaused, setClockPaused] = useState(false) // a restored game's clock waits for the next move

  const [engine, setEngine] = useState<EngineStatus>({ state: 'stopped' })
  const [nets, setNets] = useState<NetState | null>(null)
  const [progress, setProgress] = useState<Record<string, Progress>>({})
  const [settingsPage, setSettingsPage] = useState<'general' | 'data' | 'help'>('general')
  const [atelierBack, setAtelierBack] = useState(false)
  const [finding, setFinding] = useState(false)
  const [settingsTarget, setSettingsTarget] = useState<'updates' | 'profile' | 'layout' | null>(null)
  const findLabel = (ui('Aller à…', 'Go to…', 'Ir a…', 'Ir para…', '跳转至…')) + ' · ' + shortcut('K')
  const [sheet, setSheet] = useState<'themes' | 'guided' | 'game' | 'learn' | 'games' | 'settings' | 'atelier' | 'share' | 'nets' | 'kifu' | null>(null)
  const [room, enterRoom] = useState<Server | null>(null)
  const previewing = sheet === 'atelier'
  // Commit the new layout on closing Settings, so the controls don't jump across the screen during selection.
  const left = comfort.panelLeft ?? false
  const [panelLeft, setPanelLeft] = useState(left)
  useLayoutEffect(() => { if (sheet !== 'settings') setPanelLeft(left) }, [sheet, left])
  useEffect(() => {
    if (sheet !== 'settings') setSettingsTarget(null)
    if (sheet !== null) setFinding(false)
  }, [sheet])
  // the control a sheet returns focus to (WebKit doesn't focus clicked buttons), kept when one sheet opens another
  const opener = useRef<HTMLElement | null>(null), netsFrom = useRef<'settings' | 'game' | 'welcome' | null>(null)
  const openSheet = (s: NonNullable<typeof sheet>) => (e: React.MouseEvent<HTMLElement>) => {
    if (!e.currentTarget.closest('.sheet')) { opener.current = e.currentTarget; netsFrom.current = null }
    if (s === 'settings') { setSettingsPage(settingsLanding()); setAtelierBack(false) }
    if (s === 'atelier') { netsFrom.current = null; setAtelierBack(sheet === 'settings') }
    setSheet(s)
  }
  const [own, setOwn] = useState<{ game: Game; data: number[] | null; score: number } | null>(null)
  // game review: null = off; moments null while reading; branch = the lesson's variation (null while reading or clean)
  // after reading: k −1 is the report (browsing the game, judged move by move), k ≥ 0 a moment's lesson; pv: KataGo's line shown
  const [review, setReview] = useState<{ side: Sign | 0; pct: number; error: unknown; moments: Moment[] | null; k: number; step: Step
    branch: Game | null; ask: GameNode | null; gap: number | null; explored: boolean; rank?: Reading | null // rank: undefined while read
    leads?: (number | undefined)[]; judged: (Judged | null)[] | null; levels: Levels; pv: boolean } | null>(null)
  const [reviewTry, retryReview] = useReducer((x: number) => x + 1, 0)
  const [reviewMoveNums, setReviewMoveNums] = useState<MoveNumberMode>('off')
  const scan = useRef<{ last: Game['board']; pos: (Pos | undefined)[] } | null>(null) // scan positions of the record ending on `last`
  const scanRun = useRef<Promise<unknown>>(Promise.resolve()) // the last readGame or answer: the next one starts once it settles (2 queries at most)
  const reviewId = useRef<Promise<string | undefined>>(Promise.resolve(undefined)) // the reviewed game's library id

  // Two downloads may finish together. Never apply an older scan after the newer one.
  const netRequest = useRef(0)
  // A size-only inventory cannot detect a hash mismatch. Honour an explicit check until repair.
  const [damaged, setDamaged] = useState<ReadonlySet<string>>(() => new Set())
  const checkedModel = useCallback((name: string, valid: boolean) => {
    setDamaged(previous => {
      if (previous.has(name) === !valid) return previous
      const next = new Set(previous)
      if (valid) next.delete(name)
      else next.add(name)
      return next
    })
  }, [])
  const [scanError, setScanError] = useState<string | null>(null)
  const refreshNets = useCallback(() => {
    if (!inTauri()) return
    const request = ++netRequest.current
    call<NetState>('networks_state').then(n => {
      if (netRequest.current === request) { setNets(n); setScanError(null) }
    }, e => { if (netRequest.current === request) setScanError(failureText(e)) })
  }, [])
  useEffect(() => {
    if (!inTauri()) return
    refreshNets()
    call<EngineStatus>('engine_status').then(setEngine, () => {})
    const subs = [
      on<EngineStatus>('engine-status', setEngine),
      on<Progress>('network-progress', p => {
        setProgress(m => ({ ...m, [p.name]: p }))
        if (p.state === 'done') checkedModel(p.name, true)
        if (p.state !== 'downloading' && p.state !== 'verifying') refreshNets()
      }),
    ]
    return () => { subs.forEach(s => s.then(off => off())) }
  }, [refreshNets, checkedModel])

  const canAnalyze = !!nets?.active && !damaged.has(nets.active)
  const canPlayAI = canAnalyze && !damaged.has(nets.human) && nets.installed.some(i => i.complete && i.name === nets.human)
  const activeModel = canAnalyze ? nets.active : null
  const reviewModel = useRef(activeModel)
  useLayoutEffect(() => {
    if (reviewModel.current === activeModel) return
    reviewModel.current = activeModel
    scan.current = null
    setReview(null)
  }, [activeModel])
  const engineBusy = engine.state === 'starting' || engine.state === 'tuning' || engine.state === 'warming'

  // Start the engine a few seconds after launch when an AI game is likely, so a first-run OpenCL tuning (minutes)
  // happens while the player sets up rather than on the bot's first move.
  const earlyStart = useRef(false)
  useEffect(() => {
    if (earlyStart.current || settings.opponent !== 'ai' || !canPlayAI) return
    const id = setTimeout(() => { earlyStart.current = true; call('engine_start').catch(() => {}) }, 5000) // errors arrive as engine-status
    return () => clearTimeout(id)
  }, [settings.opponent, canPlayAI])

  // The opponent's hand (desktop, on by default): hand.ts and the built-in model, loaded the first time it could play
  // (handWanted); the bot's moves use it in Contemplation (see botTurn)
  const handRef = useRef<OpponentHand | null>(null)
  const handReady = settings.opponentHand && !isMobile && renderer === '3d'
  const handNeeded = handWanted({ ...settings, mobile: isMobile, renderer, reducedMotion: reducedMotion(matchMedia('(prefers-reduced-motion: reduce)')) })
  useEffect(() => { if (handNeeded) loadHand().then(h => { handRef.current = h }, e => console.error('hand', e)) }, [handNeeded])
  const handOn = handReady && settings.camera === 'contemplation'
  const handOnRef = useRef(handOn)
  handOnRef.current = handOn
  useEffect(() => { if (!handOn) handRef.current?.stop() }, [handOn]) // Study or the option off: put away at once (a pending move then lands on time)
  /** The hand may play the bot's next move: the option ready, Contemplation, motion allowed, a Board3D mounted. */
  const handPlays = () => handOnRef.current && !!view.current && 'setHand' in view.current && !reducedMotion(matchMedia('(prefers-reduced-motion: reduce)'))

  // Updates: a silent check at launch (at most daily, unless turned off), a manual one, install on click only.
  const [version, setVersion] = useState('')
  const [upd, setUpd] = useState<UpdateStatus>({ s: 'idle' })
  const updating = useRef(false)
  const checkUpdate = async (silent: boolean) => {
    if (updating.current) return
    updating.current = true
    setUpd({ s: 'checking' })
    try {
      const info = await call<UpdateInfo | null>('update_check')
      setUpd(info ? { s: 'available', ...info } : { s: silent ? 'idle' : 'latest' })
    } catch (error) {
      setUpd(silent ? { s: 'idle' } : { s: 'error', error })
    } finally { updating.current = false }
  }
  const launchCheck = useRef(false)
  useEffect(() => {
    if (!inTauri() || launchCheck.current) return
    launchCheck.current = true
    getVersion().then(setVersion, () => {})
    const now = Date.now()
    // phones update through their store
    if (!isMobile && settings.autoUpdate && checkDue(now, settings.updateChecked)) { set('updateChecked', now); checkUpdate(true) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const subs = [
      on<{ received: number; total: number | null }>('update-progress', p => setUpd(u => updateProgress(u, p))),
      on('update-verifying', () => setUpd(u => updateProgress(u, 'verifying'))),
      on('update-installing', () => setUpd(u => updateProgress(u, 'installing'))),
    ]
    return () => { subs.forEach(s => s.then(off => off())) }
  }, [])
  const installUpdate = async ({ version, install, systemPackage }: UpdateInfo) => {
    if (!install || updating.current) return
    updating.current = true
    const info = { version, install, systemPackage }
    try {
      if (!(await canLeave())) return
      abandon() // no pending live challenge or matchmaking during a restart
      setUpd({ s: 'downloading', ...info, pct: null })
      await call('update_install') // success restarts the app
    } catch (error) {
      setUpd({ s: 'error', error, retry: info })
    } finally { updating.current = false }
  }

  const changed = () => { setNote(null); setBotError(null); rerender() }
  const atEnd = game.cursor === game.moves.length
  // OGS forbids engine help in an ongoing game: no KataGo query of any kind until it is finished (nor while joining one: `joining`)
  const ongoing = !!online && (online.phase !== 'finished' || !online.result)
  const copySource = protectedSource(game)
  const assistanceBlocked = ongoing || joining || copySource !== null || room !== null
  const onlineInputLocked = joining || (!!online && (ogsStatus !== 'online' || !!online.syncing || !!online.pending))
  useLayoutEffect(() => { blockAssistance(assistanceBlocked) }, [assistanceBlocked])
  const checkCopy = async () => {
    if (!copySource || online || joining || isMobile) return
    try {
      const info = await ogs.gameInfo(copySource)
      if (currentBoard.current !== game) return
      if (info.ended && confirmFinished(game, info.id)) {
        changed(); setNote(short(() => ogsText().done))
      } else setNote(short(() => ogsText().active))
    } catch (e) { if (currentBoard.current === game) setNote(d => failureText(e, d)) }
  }
  const myGame = ongoing && online.me !== 0 ? online : null // an unfinished OGS game I play
  const opponent = online && online.me !== 0 ? online.players[online.me === 1 ? 'white' : 'black'] : null
  // The trainers borrow the board and the card, one at a time; the game waits underneath, untouched. A new activity (a
  // takeover of the same shape as useJoseki/useExercises) plugs in at four places: its name in Panel, its hook in
  // `trainers` below, its row in the Learn sheet's `decks`, and its command in `commands` (menu ids: src/menu.ts).
  type Panel = 'recap' | 'study' | 'compare' | 'guide' | 'joseki' | 'fuseki' | 'exercises' | 'count' | 'memory' | 'editor' | 'classics'
  const [panel, setPanel] = useState<Panel | null>(null)
  useEffect(() => {
    if (assistanceBlocked && sheet === 'guided') setSheet(null)
  }, [assistanceBlocked, sheet])
  // earned stone sets and the Heirloom patina, read again when the library changes or a sheet or panel opens or closes
  const entries = useSyncExternalStore(library.subscribe, library.get)
  useEffect(() => { if (inTauri()) library.load().catch(() => {}) }, [])
  const [stonesKept, setStonesKept] = useState(loadStones)
  const stoneStats = useMemo(() => statsOf(entries, loadRitual(), loadDeck().p), [entries, sheet, panel])
  const reached = useMemo(() => unlocked(stoneStats), [stoneStats])
  const allStones = useMemo(() => unlockAll(), [])
  const toEarn = lockedSets(reached, stonesKept.said, allStones)
  // the set on the board: a saved set still to earn shows as the Japanese one until the library says it is earned
  const physical = { stones: toEarn.has(settings.stones) ? 'japonaise' as const : settings.stones, wood: settings.wood }
  const drawing = boardMaterials({ ...settings, ...physical })
  const { stones: stonesOn, wood: woodOn } = renderer === '2d' ? drawing : physical
  // Scrub the light without writing the profile on every pointer move. Persist the final choice on release.
  const [sunPreview, previewSun] = useState<number | null>(null)
  const look = appearance({ ...settings, renderer, stones: stonesOn, wood: woodOn,
    ...previewing && sunPreview !== null && { light: 'manual', sunMinute: sunPreview } })
  const cameraPose = () => view.current?.cameraPose?.() ?? framing.current ?? { ...HOME }
  const resetCamera = () => { framing.current = null; view.current?.resetCamera?.() }
  const applyLook = (patch: Partial<Appearance>, pose?: Orbit) => {
    // Carry the seat across the 2D canvas and the lazy WebGL mount, without writing on every pointer event.
    if (pose && (patch.renderer ?? renderer) === '3d' && view.current?.frameCamera) view.current.frameCamera(pose)
    else if (pose || patch.renderer === '2d') framing.current = pose ?? cameraPose()
    if (patch.renderer) setSession2d(false)
    if (Object.keys(patch).length) setSettings(s => changeAppearance(s, patch, renderer, isMobile))
  }
  const heirloom = patina(stoneStats.finished, stonesKept.renewedAt)
  const keepStones = (k: typeof stonesKept) => { saveStones(k); setStonesKept(k) }
  useEffect(() => { // a set just earned: said once (the owner's unlock flag says nothing and keeps nothing)
    const fresh = allStones ? [] : toAnnounce(reached, stonesKept.said)
    if (!fresh.length) return
    keepStones({ ...stonesKept, said: [...stonesKept.said, ...fresh] })
    setNote(short(d => d.stonesEarned(fresh.map(s => d.stoneSets[s]).join(', '))))
  }, [reached]) // eslint-disable-line react-hooks/exhaustive-deps
  /** A trainer's setOpen: opening it replaces any other; closing it closes only itself. */
  const panelOpen = (name: Panel) => (o: boolean) => setPanel(p => (o ? name : p === name ? null : p))
  // "Auto" décor: resolved at launch, at each new game and when a classic opens, never during a game
  const [roomDate, setRoomDate] = useState(() => new Date())
  const autoGame = useMemo(() => autoDecor(roomDate, undefined, { hemisphere: settings.hemisphere }), [roomDate, settings.hemisphere])
  const inClassic = panel === 'classics'
  const autoClassic = useMemo(() => autoDecor(new Date(), undefined, { classic: true, hemisphere: settings.hemisphere }), [inClassic, settings.hemisphere])
  const decor: Decor = settings.decor !== 'auto' ? settings.decor : inClassic ? autoClassic : autoGame
  // the card's skin follows the scene's backdrop; set before paint, and crossfaded only once the first frame is shown
  const skin = settings.theme === 'auto' ? cardSkin(renderer, settings.camera, decor)
    : settings.theme === 'indigo' || settings.theme === 'laque' || settings.theme === 'prune' ? 'laque' : 'washi'
  useLayoutEffect(() => {
    document.documentElement.dataset.skin = skin
    document.documentElement.dataset.theme = settings.theme
  }, [skin, settings.theme])
  const [ambience] = useState(() => new Ambience())
  useEffect(() => ambience.play(settings.ambientSound && sound && renderer === '3d' ? LOOKS[decor].ambient : null), [ambience, settings.ambientSound, sound, renderer, decor])
  useWindowTheme(skin)
  // Autoplay: the line being played, one move per settings.autoplay seconds, dropped like the bot's moves
  const [auto, setAuto] = useState<Game | null>(null)
  const [held, setHeld] = useState(false) // A held: free analysis of the shown position
  // the automatic review reads only when nothing else wants the engine, nor a local game the player's attention
  const playingLocal = !result && (!!bot || dirty || unfinished(game))
  // the player's rank read in their moves (src/rank.ts); with "Auto-adjust", it sets their level and anchors the AI's
  const [ranks, setRanks] = useState(loadRanks)
  const ranksRef = useRef(ranks) // the latest store, so two readings completing close together both count
  // the AI level the next game will use, announced on the shown game's result line (finish()'s nudge, then the rank's anchoring)
  const [nextAi, setNextAi] = useState<string | null>(null)
  /** Stores a reading of the player's own moves; with "Auto-adjust", their level and the AI's follow. The AI level, when it changed. */
  const keepRank = (k: string, r: Reading, adjust = true): string | null => {
    const s = ranksRef.current = { ...ranksRef.current, p: withReading(ranksRef.current.p, k, r, Date.now()) }, local = localRank(s.p.games)!
    setRanks(s); saveRanks(s)
    if (!settings.autoAdjust || !adjust) return null
    const me = rankName(local), ai = RANKS[anchored(RANKS.indexOf(settings.aiRank), local)]
    if (me !== settings.myRank || ai !== settings.aiRank) setSettings(x => ({ ...x, myRank: me, aiRank: ai }))
    return ai !== settings.aiRank ? ai : null
  }
  const keep = useRef(keepRank)
  keep.current = keepRank
  const bgFree = canAnalyze && engine.state !== 'error' && !thinking && !review && !panel && !assistanceBlocked && !playingLocal && !auto && !held
  const ar = useAutoReview({
    free: bgFree,
    ask: (g, q) => analyze(g, { ...q, priority: -1 }), // KataGo serves higher priorities first: the bot, the trainers jump the queue
    scanRun, add: (...x) => ex.add(...x),
    done: (k, ms, r, j) => { // a job is always the player's own game
      const ai = r && keepRank(k, r, !j.noAdjust)
      const valid = library.guard(j.id)
      noteReview(j.id, j.pos, ms, j.facts, { key: k, side: j.side }, valid).then(() => { if (r && !j.noRank && valid()) return noteRank(j.id, r, valid) }).catch(console.error)
      if (ai) setNextAi(ai) // the next game's level, whichever game the line shows
      if (!result || reviewKey(game) !== k) return
      setNote(short(d => d.autoDone(ms.length, r ? rankName(r.all) : undefined))) // replaces a stale note (saved…): the card says one at a time
    },
    human: canPlayAI, myRank: settings.myRank,
  })
  const books = { view, preload: sheet === 'learn', rank: settings.myRank, setRank: (v: string) => set('myRank', v), blocked: assistanceBlocked || !!review, playFrom: (m: Move[]) => playFrom(m), setBook: setPanel }
  const jt = useJoseki({ ...books, open: panel === 'joseki', setOpen: panelOpen('joseki') })
  const ft = useJoseki({ ...books, book: 'fuseki', open: panel === 'fuseki', setOpen: panelOpen('fuseki') })
  /** S'entraîner on the fuseki, a line started at once (the ritual, and Travailler › Opening). */
  const practiseJoseki = () => { setSheet(null); setPanel('joseki'); jt.practise() }
  const practiseFuseki = () => { if (ft.failed) return practiseJoseki(); setSheet(null); setPanel('fuseki'); ft.practise() } // the joseki stands in for a book that did not load
  // Compter (C1) and Rejouer de mémoire (C2)
  const ct = useCounting({
    open: panel === 'count', setOpen: panelOpen('count'), blocked: assistanceBlocked || !!review, canAnalyze, setThinking,
    light: g => { const run = scanRun.current.catch(() => {}).then(() => analyze(g, { maxVisits: TERRITORY_VISITS, includeOwnership: true })); scanRun.current = run; return run.then(a => a.ownership) },
  })
  const mem = useMemory({ view, open: panel === 'memory', setOpen: panelOpen('memory'), blocked: assistanceBlocked || !!review, onEnd: m => setNote(short(m)) })
  /** Replays the shown game from memory; its score goes to its library entry (a file or an unkept game is kept first). */
  const replay = () => mem.start(game, async () => library.idOf(game) ?? library.keep(game, online ? 'ogs' : bot ? 'ai' : 'file', mine, online ? { ogsId: online.id } : {}))
  const ex = useExercises({
    view, open: panel === 'exercises', setOpen: panelOpen('exercises'), blocked: assistanceBlocked || !!review, canAnalyze, setThinking,
    autoLine: ar.pct !== null ? t.autoRunning(ar.pct) : ar.pending ? t.autoPending(ar.pending) : null,
    ask: (g, q = REPLY) => { const run = scanRun.current.catch(() => {}).then(() => analyze(g, q as Record<string, unknown>)); scanRun.current = run; return run },
    openGames: openSheet('games'), openNetworks: openSheet('nets'),
    hand: ct.available ? HAND - COUNTS : HAND,
  })
  useMining({ free: bgFree, ask: (g, q) => analyze(g, { ...q, priority: -1 }), scanRun, known: ex.has, add: ex.addItems }) // tsumego from reviewed games
  const workOpening = () => { if (!assistanceBlocked && !review) practiseFuseki() } // Travailler › Ouverture, after its exercises: S'entraîner on the fuseki
  const cl = useClassics({
    view, open: panel === 'classics', setOpen: panelOpen('classics'), blocked: assistanceBlocked || !!review, canAnalyze, setThinking, rank: settings.myRank, review: g => void reviewClassic(g),
    ask: (g, q) => { const run = scanRun.current.catch(() => {}).then(() => analyze(g, q)); scanRun.current = run; return run },
  })
  const [ritualSaid, setRitualSaid] = useState<number | null>(null) // the ritual got done with a panel open: its streak, said in that panel's note
  useEffect(() => setRitualSaid(null), [panel])
  // the ritual's joseki or fuseki step: the fuseki only once its book is loaded (a book still loading may turn out missing)
  const opening = ft.counts && openingBook(weakest(ex.games)) === 'fuseki' ? 'fuseki' : 'joseki'
  const netsUnknown = inTauri() && !nets // at launch: the steps needing a net are neither done nor off yet
  const td = useToday({
    book: opening,
    blocked: assistanceBlocked || !!review,
    // the exercises step: a hand of exercises, then two positions to count when your reviewed games give some
    decks: [handStep(netsUnknown ? { done: false, left: null } : canAnalyze ? ex.today : null, ct.available ? countStep(ct.today) : null), (opening === 'fuseki' ? ft : jt).today ?? { done: false, left: null }], canPlay: netsUnknown ? null : canPlayAI, rank: settings.myRank,
    // each step closes the Learn sheet, then takes the card
    start: [() => { setSheet(null); if (canAnalyze && !ex.today?.done) ex.start({ only: null }); else setPanel('count') }, opening === 'fuseki' ? practiseFuseki : practiseJoseki,
      () => { setSheet(null); setPanel(null); void newGame(9, { rank: settings.myRank, handicap: 0, ritual: true }) }],
    onDone: n => { if (panel) setRitualSaid(n); else setNote(short(d => d.ritualDone(n))) }, // a panel's note hides the game's
  })
  // the position editor: its position starts a game against the AI (through the Play sheet), by two, or stays shown
  const [fromPos, setFromPos] = useState<Game | null>(null) // the Play sheet starts from this position
  useEffect(() => { if (sheet !== 'game' && !(sheet === 'nets' && netsFrom.current === 'game')) setFromPos(null) }, [sheet])
  const openedFiles = useRef(new WeakSet<Game>()) // local SGFs are kept only on request, review or practice
  const positions = useRef(new WeakSet<Game>()) // shown positions: saved, they enter the library as 'position'
  const ed = useEditor({
    view, open: panel === 'editor', setOpen: panelOpen('editor'), blocked: assistanceBlocked || !!review, size: game.info.size,
    onAi: g => { setSettings(s => ({ ...s, opponent: 'ai', handicap: 0 })); resize(g.info.size); door('game'); setFromPos(g) },
    onTwo: g => void fromPosition(g), onDone: g => void fromPosition(g, true),
  })
  const workMode = panel === 'study' || panel === 'compare' || panel === 'guide' ? panel : null
  const workLocked = assistanceBlocked || !!search || !!challengeWait || (!!clock || !!bot) && !result
  const restAllowed = (!isMobile || renderer === '3d') && !workLocked && !review && !panel && !thinking && !auto
  const canRest = restAllowed && !sheet
  useEffect(() => { if (!canRest && silent) setSilent(false) }, [canRest, silent])
  const ws = useWorkspace({
    source: game, surface: look, mode: workMode, blocked: workLocked, network: canAnalyze ? nets.active : null,
    enter: mode => { setAuto(null); setHeld(false); setPanel(mode); if (mode) set('panelHidden', false) },
    ask: (g, q) => { const run = scanRun.current.catch(() => {}).then(() => analyze(g, q)); scanRun.current = run; return run },
    openNetworks: () => door('nets'),
    onStart: () => { setPanel(null); door('guided') },
  })
  const activity = (i: number) => {
    if (isMobile || sheet || silent) return
    if (i === 0) { if (review) leaveReview(); else if (panel) setPanel(null); else door('game'); return }
    if (workLocked || !!review || i === 1 && panel === 'study' || i === 2 && panel === 'compare') return
    if (i === 3) { openLearn(); return }
    ws.start(i === 1 ? 'study' : 'compare')
  }
  const reviewShown = inTauri() && game.info.size <= 19 && game.moves.length > 0 && (!bot || !!result) && !assistanceBlocked
  const canReview = reviewShown && canAnalyze
  const coach = useCoach(game, !!bot?.initiation && !assistanceBlocked && !review && !panel && !result && atEnd && !game.ended, game.toPlay !== bot?.sign)
  const recap = useRecap({ game, open: panel === 'recap', blocked: assistanceBlocked || !!review,
    analyze: canReview ? side => startReview(side) : undefined,
    toggle: panelOpen('recap'), speed: settings.autoplay, data: coach.data, update: coach.update, deck: ex.deck, sync: ex.syncCoach })
  const trainers = [recap, ws, jt, ft, ex, ct, mem, ed, cl] // every takeover of the card, in no particular order: at most one is open
  const tr = trainers.find(x => x.open) ?? ex
  const removal = online?.phase === 'stone removal' && online.me !== 0 && atEnd ? online : null
  const humanTurn = onlineInputLocked || (!online && copySource !== null) ? false : online ? online.phase === 'play' && atEnd && (online.placing ? online.me === 1 : game.toPlay === online.me) : !bot || game.toPlay !== bot.sign
  const mt = useMentor({ game, bot, changed, thinkingTime: !!bot && humanTurn && atEnd && !result && !game.ended && !panel })
  const mine: Sign | 0 = bot ? -bot.sign as Sign : online?.me ?? ogsSide(game) // the side a review looks at
  const shown = review?.branch ?? game
  const m = review?.moments?.[review.k]
  const browsing = !!review?.moments && review.k < 0 // the report: the game browsed move by move, each judged
  const judgedAt = browsing ? game.cursor - 1 : -1 // the move the caption judges: the last one on the board
  const jm = judgedAt >= 0 ? review!.judged?.[judgedAt] ?? null : null
  const judgedAll = review?.judged
  const scores = useMemo(() => judgedAll && ([1, -1] as const).map(c => ({ acc: accuracy(judgedAll, game, c), n: tally(judgedAll, game, c) })), [judgedAll, game])
  const from = m ? fromOf(m, review!.step) : 0
  const reading = !!review && !review.moments
  // ① takes only the punisher's moves (← may show the engine's turn); ② and ③ explore freely
  const lessonPlayable = !!review?.branch && !thinking && !shown.ended && !review.error && (review.step !== 'try' || shown.toPlay === -m!.sign)
  const externalCount = game.ended && atEnd && !result && !recorded && !online && !canCountLocally(game.info.rules)
  const countingNow = !review && counting?.game === game && game.ended && atEnd ? counting : null
  // a game to replay from memory: moves to place, not one being played (the AI's, an OGS game going on), no review
  const canMemory = game.moves.some(m => !m.setup) && (!bot || !!result) && !assistanceBlocked && !review
  const shownEntry = library.idOf(game) ? library.get()?.find(e => e.id === library.idOf(game)) : undefined // the shown game's library entry, once loaded
  const endgamePractice = !!(bot?.endgamePractice || shownEntry?.endgamePractice)
  const resignedBot = !online && !joining && canPlayAI && !deletingGame ? resignedOpponent(game, bot, shownEntry) : null
  const live = ongoing || !!bot && !result || !!panel // a game being played (or a trainer shown): no autoplay
  const [expanded, setExpanded] = useState<Game | null>(null)
  const locked = !!result && atEnd // a decided line: playing from an earlier move opens a variation
  const play = (v: Vertex | null) => {
    if (room || reader || study.active || onlineInputLocked || (!online && copySource !== null)) return false
    if (tr.open) return tr.play(v)
    if (countingNow) {
      if (v && !result) setCounting({ ...countingNow, dead: toggleDead(game.board.signMap, countingNow.dead, v) })
      return false
    }
    if (review) {
      if (!lessonPlayable || !v) return false // after an error, only Try again goes on
      const r = shown.play(v)
      if (r === 'ok') {
        const graded = shown.cursor === from + 1 // a new try from the lesson's start: graded again
        setReview(x => x && { ...x, ask: shown.leaf, explored: x.explored || x.step !== 'try', gap: graded ? null : x.gap })
        changed()
      } else if (pick(t.refused, r)) setNote(d => pick(d.refused, r)!)
      return r === 'ok'
    }
    if (removal) {
      const r = v && ogs.removalToggle(game.board.signMap, removal.removed, v)
      if (r) send(() => ogs.setRemoved(removal.id, r.stones, r.removed))
      return false
    }
    // free handicap placement: OGS echoes each stone back as a reload with the new setup
    if (online?.placing) { if (v && humanTurn) send(() => ogs.move(online.id, v)); return false }
    if (locked || !humanTurn) return false
    // a move after the flag fell (the timer late, after a sleep) is no move: the loss on time first
    if (clock?.turn && !result && clock.turn !== bot?.sign && timeUp(clock, clock.turn, Date.now())) { loseOnTime(clock.turn); return false }
    const r = game.play(v)
    if (r === 'ok' && online) { changed(); if (!send(() => ogs.move(online.id, v))) { game.undo(); rerender(); return false } } // optimistic: OGS echoes it back
    else if (r === 'ok') { setClockPaused(false); setDirty(true); setCounting(null); changed() }
    else if (pick(t.refused, r)) setNote(d => pick(d.refused, r)!)
    return r === 'ok'
  }
  const undo = async () => {
    if (reader || study.active || panel || review || bot && result || assistanceBlocked || online || game.cursor === 0) return
    // what goes: the subtree from the first move taken back (against the bot, back to the player's last move)
    let to = game.cursor - 1, n = 0
    if (bot) while (to > 0 && -game.moves[to - 1].sign === bot.sign) to--
    for (const st = [game.nodes[to + 1]]; st.length; n++) st.push(...st.pop()!.children)
    if (n > 2 && !(await askFirst(t.undoAsk(n - 1), t.undo))) return
    let undone = false
    // against the bot, take back to the player's last move
    while (game.undo()) { undone = true; if (!bot || game.cursor === 0 || game.toPlay !== bot.sign) break }
    if (undone) { setDirty(true); setCounting(null); changed() }
  }
  const goTo = (i: number) => {
    setAuto(null)
    i = Math.max(review?.branch ? from : 0, Math.min(shown.moves.length, i))
    if (i === shown.cursor) return
    shown.goTo(i) // in a lesson, an owed answer (ask) waits until the cursor is back at the branch end
    changed()
  }
  const studyGame = workLocked || review || thinking || counting && !result && !openedFiles.current.has(game) ? undefined
    : panel === 'study' && ws.navigable && ws.displayed === ws.document ? ws.document
    : !panel && (openedFiles.current.has(game) || result || recorded) && game.moves.length ? game : undefined
  const studyGo = (i: number) => {
    if (panel === 'study' && ws.document) ws.browse(i - ws.document.cursor)
    else goTo(i)
  }
  const study = useStudy13(studyGame, studyGo)
  const readable = !!studyGame && !panel && !online && !bot && !dirty && !counting && !panelHidden &&
    renderer === '2d' && settings.theme !== 'auto' && !previewing && !held && !silent
  const reader = readable && expanded !== game
  useEffect(() => { if (study.active) { setHeld(false); setAuto(null) } }, [study.active])
  /** Another line of the shown tree (↑ ↓, the variation links); not while reading or without lessons. */
  const relocate = (f: (g: Game) => void) => {
    if (review && !review.branch) return
    setAuto(null); setCounting(null); f(shown); changed()
  }
  const toggleAuto = () => {
    if (auto) return setAuto(null)
    if (live || shown.moves.length === floor) return
    if (shown.cursor === shown.moves.length) { shown.goTo(floor); changed() } // from the start again (an opened file shows its end)
    setAuto(shown)
  }
  useEffect(() => {
    if (!auto) return
    if (auto !== shown || live || shown.cursor >= shown.moves.length) { setAuto(null); return }
    const id = setTimeout(() => {
      shown.goTo(shown.cursor + 1)
      const m = shown.lastMove
      if (m?.vertex) view.current?.drop(m.vertex, m.sign); else if (m) view.current?.pass?.(m.sign)
      changed()
    }, settings.autoplay * 1000)
    return () => clearTimeout(id)
  }, [auto, shown, ver, live, settings.autoplay]) // eslint-disable-line react-hooks/exhaustive-deps
  // online is cleared only here, and only with the board replaced: an unfinished OGS position never becomes a local
  // game open to KataGo (a finished one may stay, see signOut)
  const stopOnline = () => { leaveOnline.current?.(); leaveOnline.current = null; setOnline(null); setJoiningId(null) }
  const start = (g: Game, b: typeof bot) => { abandon(); stopOnline(); show(g, b) }
  const show = (g: Game, b: typeof bot) => {
    setPanel(p => p === 'study' || p === 'compare' || p === 'guide' || p === 'recap' ? null : p)
    setSilent(false)
    setGame(g); setBot(b); setNote(null); setStarted(null); setBotError(null); setDirty(false); setOwn(null); setCounting(null); setReview(null); setClock(null); setClockPaused(false); setNextAi(null)
  }
  // the local game is written as it goes; at launch an unfinished one comes back without asking, its clock paused
  useCurrentGame({ game, bot, clock, myRank: settings.myRank }, ver, r => {
    show(r.game, r.bot); setClock(r.clock); setClockPaused(!!r.clock)
    if (SIZES.includes(r.game.info.size)) resize(r.game.info.size)
    setNote(short(d => d.gameResumed))
  })
  const deleteGame = async (e: library.Entry) => {
    if (library.idOf(currentBoard.current) === e.id) {
      setDeletingGame(currentBoard.current)
      reviewId.current = Promise.resolve(undefined)
      setReview(null); setAuto(null); setHeld(false)
    }
    try { await library.remove(e.id) }
    finally { setDeletingGame(null) }
    if (library.idOf(currentBoard.current) !== e.id) return
    scan.current = null; pendingReview.current = null; setPanel(null)
    start(new Game({ size: currentBoard.current.info.size }), null)
  }
  /** Leaving the shown game: an unfinished OGS game goes on without us; unsaved moves are lost. */
  // only a live game I play goes on with my clock running; spectated and correspondence games are left silently
  const leaveAsked = !!myGame && !myGame.corr
  // an unfinished local game stays in the library, unfinished; a file played on and not saved loses its moves
  const canLeave = async () => leaveAsked ? askFirst(t.ogsLeaveAsk, t.ogsLeave) : unfinished(game) ? askFirst(t.abandonAsk, t.abandon) : !dirty || isLocal(game) || confirmDiscard()
  // an action that may replace the game cancels a pending search or live challenge before any picker, download or
  // dialog: a match starting meanwhile would replace the game without the leave question; backing out leaves it cancelled
  // o: the daily ritual's game (always against the AI, at your level, even)
  // from: a position from the editor, its stones the game's setup (no handicap)
  const startInitiation = async () => {
    if (assistanceBlocked || review) return
    abandon()
    if (!(await canLeave()) || currentBoard.current !== game || protectedSource(game) !== null) return
    const sign: Sign = settings.color === 'w' ? 1 : settings.color === 'b' ? -1 : random() < .5 ? 1 : -1
    const opponent: Bot = { sign, rank: '', initiation: true }
    const info = gameRules(settings.localRules, 0, settings.localKomi)
    setSheet(null); setPanel(null); setRoomDate(new Date()); resize(9)
    start(local(new Game({ ...info, size: 9, playerBlack: sign === 1 ? initiation() : '', playerWhite: sign === -1 ? initiation() : '' })), opponent)
  }
  const newGame = async (size = nextSize, o: { rank?: string; handicap?: number; ritual?: true; from?: Game } = {}) => {
    if (o.ritual && !canPlayAI) return // never a two-player 9×9 in its place (the network state not known yet)
    abandon()
    if (!(await canLeave())) return
    setRoomDate(new Date())
    const from = o.from && { setup: o.from.info.setup, firstSign: o.from.info.firstSign }
    if (o.from) { size = o.from.info.size; o.handicap = 0; ed.close() }
    resize(size)
    const rules = (h: number) => gameRules(settings.localRules, h, settings.localKomi)
    let g: Game
    if ((settings.opponent === 'ai' || o.ritual) && canPlayAI) {
      const h = o.handicap ?? settings.handicap // with a handicap the player takes Black, White plays first
      const me: Sign = h || settings.color === 'b' ? 1 : settings.color === 'w' ? -1 : random() < 0.5 ? 1 : -1
      const b = { sign: -me as Sign, rank: o.rank ?? settings.aiRank, ...o.ritual && { ritual: true as const },
        ...!o.ritual && settings.style === 'era' && { era: settings.era, rank: MASTER_RANK }, ...!o.ritual && settings.mentor && canAnalyze && { mentor: true as const } }
      const name = botName(b)
      g = new Game({ size, ...rules(h), playerBlack: me === 1 ? '' : name, playerWhite: me === 1 ? name : '', ...from,
        ...h > 0 && { setup: { black: handicapStones(size, h), white: [] }, firstSign: -1 as Sign } })
      if (h > 0) g.root.data.HA = [String(h)]
      start(local(g), b)
    } else start(g = local(new Game({ size, ...rules(0), ...from })), null)
    if (settings.clock !== 'off') { Object.assign(g.root.data, sgfTime(CLOCKS[settings.clock])); setClock(startClock(CLOCKS[settings.clock])) }
  }
  // from: an OGS game imported (kept in the library), or a game of the library (an unfinished local one is played again)
  const open = async (read: () => Promise<string | null> = openSgfFile, asked = false, from: { ogsId?: number; entry?: library.Entry; cursor?: number } = {}) => {
    abandon()
    try {
      const text = await read()
      if (text === null) return
      if (text.length > MAX_SGF) throw new LocalizedError(l => l.sgfTooBig)
      const g = loadSgf(text)
      if (!asked && !(await canLeave())) return
      const e = from.entry && (library.get()?.find(row => row.id === from.entry!.id) ?? from.entry)
      const id = from.ogsId ?? e?.ogsId
      if ((e?.source === 'ogs' || id !== undefined) && protectedSource(g) === null &&
        (ogs.active.get()?.some(r => r.id === id) || !settledResult(e?.result) && !settledResult(g.info.result))) protectGame(g, id)
      if (e) {
        library.bind(g, e.id)
        if (protectedSource(g) === null) {
          library.rememberTitle(e.id, g)
          if (from.cursor !== undefined && canOpenAt(e)) g.goTo(from.cursor)
        }
        // the classifier reads each side's level in BR/WR: an older bot game kept the ranks only in its entry
        for (const [k, sd] of [['BR', e.black], ['WR', e.white]] as const) if (!g.root.data[k]?.[0] && sd.rank) g.root.data[k] = [sd.rank]
      }
      if (!e && from.ogsId === undefined) openedFiles.current.add(g)
      const again = e && protectedSource(g) === null ? resumeEntry(e, g) : null
      start(g, again?.bot ?? null)
      if (again?.clock) { setClock(again.clock); setClockPaused(true) }
      if (SIZES.includes(g.info.size)) resize(g.info.size)
      const count = sgfGameCount(g)
      if (count > 1) setNote(d => d.sgfCollection(count))
      // On phones the short caption holds the replay actions. The full import card is in My games.
      else if (!isMobile && !e && from.ogsId === undefined && !workLocked && inTauri() && protectedSource(g) === null) {
        const hint = library.importHint(g)
        if (hint) setNote(short(hint))
      }
      if (from.cursor !== undefined && !e && from.ogsId === undefined && protectedSource(g) === null) g.goTo(Math.max(0, Math.min(g.moves.length, from.cursor)))
      if (from.ogsId !== undefined && protectedSource(g) === null) { const id = await keepOgs(g, ogsSide(g), from.ogsId, {}, true); if (id) ar.enqueue(g, ogsSide(g), { id }) } // explicit import may restore a deleted local copy
    } catch (e) {
      setNote(d => d.openFailed(failureText(e, d)))
    }
  }
  /** The trainer's "Play a game from here": the bot takes the other side when it can play, else two players. */
  const playFrom = async (moves: Move[]) => {
    abandon()
    if (!(await canLeave())) return false
    const me = -moves.at(-1)!.sign as Sign, ai = settings.opponent === 'ai' && canPlayAI
    // the same opponent as a new game: the era's master, the mentor only with an analysis network
    const b = { sign: -me as Sign, rank: settings.aiRank, ...settings.style === 'era' && { era: settings.era, rank: MASTER_RANK }, ...settings.mentor && canAnalyze && { mentor: true as const } }
    const name = botName(b)
    start(local(Game.fromRecord({ size: 19, playerBlack: ai && me === -1 ? name : '', playerWhite: ai && me === 1 ? name : '' }, moves)), ai ? b : null)
    return true
  }
  /** The editor's "Two players from here" and "Done": the position becomes the shown game. */
  const fromPosition = async (g: Game, done = false) => {
    abandon()
    if (!(await canLeave())) return
    ed.close(); resize(g.info.size); start(done ? g : local(g), null) // by two: a local game, kept from its first move
    if (done) positions.current.add(g)
  }
  const exportGame = ws.archive ?? game
  const saveCurrentGame = async () => {
    if (bot) game.info[bot.sign === 1 ? 'playerBlack' : 'playerWhite'] = botName(bot) // the SGF keeps the language it was saved in
    if (!await saveSgfFile(saveSgf(game), t.fileName(game.info.size))) return false
    setDirty(false); setNote(short(d => d.saved))
    if (positions.current.has(game)) library.rewrite(game, 'position', 0).catch(() => {}) // outside the app there is no library
    return true
  }
  const save = async () => {
    if (ws.open) return ws.save()
    try { await saveCurrentGame() }
    catch (e) { setNote(d => d.saveFailed(failureText(e, d))) }
  }
  const exporting = useRef(false) // a second click mustn't open a second save dialog
  const postcard = async () => {
    if (exporting.current) return
    exporting.current = true
    try {
      const png = await view.current?.snapshot?.()
      if (!png) throw new LocalizedError(d => d.postcardNotReady)
      const lent = tr.open && tr.board && 'signMap' in tr.board ? tr.board.signMap : undefined // a trainer's board is what the picture shows
      if (await savePngFile(png, lent ? t.postcardName(lent.length) : t.postcardName(shown.info.size, shown.moveNumber()))) setNote(short(d => d.postcardSaved))
    } catch (e) {
      setNote(d => d.postcardFailed(failureText(e, d)))
    } finally {
      exporting.current = false
    }
  }

  // Game commands can also be unavailable while the server position is being reconciled.
  const send = (f: () => void) => { try { f(); return true } catch (e) { setNote(d => failureText(e, d)); return false } }
  const follow = (id: number) => {
    start(new Game({ size: game.info.size }), null); setJoiningId(id); setPanel(null); setHeld(false) // an empty board, not playable, until the gamedata
    let shownGame: Game | null = null, len = 0, error: Msg | null = null
    try {
      leaveOnline.current = ogs.follow(id, (ev, s) => {
        if (ev[0] === 'error') setNote(error = d => failureText(typeof ev[1] === 'string' ? { code: ev[1] } : ev[1], d))
        if (s) setJoiningId(null)
        if (!s) return
        if (s.game !== shownGame) { // first gamedata or a reload, which an error asks for: the error stays shown
          shownGame = s.game; show(s.game, null)
          if (error) setNote(error)
          error = null
        } else if (ev[0] === 'move' && s.game.moves.length > len) {
          const m = s.game.lastMove!
          if (m.sign !== s.me) { if (m.vertex) view.current?.drop(m.vertex, m.sign); else view.current?.pass?.(m.sign) }
          changed()
        }
        if (s.receipt === 'unconfirmed') setNote(() => ogsText().unconfirmed)
        len = s.game.moves.length
        const r = s.result
        setOnline(s); setResult(s.game, r ? { msg: d => d.ogsResult(r.winner, r.how, r.points), re: r.re } : null)
      })
    } catch (e) { setJoiningId(null); setNote(d => failureText(e, d)) }
  }
  // for callbacks that outlive the render they were made in (a match or a challenge starting later)
  const latestFollow = useRef(follow)
  latestFollow.current = follow
  const resume = async (id: number) => { if (online?.id === id) return; abandon(); if (await canLeave()) follow(id) }
  const importGame = async (id: number) => { abandon(); if (await canLeave()) open(() => ogs.sgf(id), true, { ogsId: id }) }
  const find = async () => {
    if (!(await canLeave())) return // the shown game is left once a match starts
    abandon()
    try {
      const size = nextSize as ogs.BoardSize, speed = settings.ogsSpeed, m = ogs.findMatch(size, speed)
      searching.current = m.cancel
      setSearch({ size, speed })
      m.started.then(id => { searching.current = null; latestFollow.current(id) })
    } catch (e) { setNote(d => failureText(e, d)) }
  }
  const cancelSearch = () => { searching.current?.(); searching.current = null; setSearch(null) }
  /** Whatever would replace the shown game on its own later: a pending automatch, a live challenge's wait. */
  const abandon = () => { cancelSearch(); cancelChallenge(true) }
  /** Before signing out: an unfinished OGS game is left (asked first) and its board replaced; a finished one stays. */
  const signOut = async () => {
    if (leaveAsked && !(await askFirst(t.ogsLeaveAsk, t.ogsLeave))) return false
    stopWait()
    if (ongoing) start(new Game({ size: game.info.size }), null)
    else { cancelSearch(); stopOnline() }
    return true
  }
  const stopWait = () => { waiting.current?.stop(); waiting.current = null; setChallengeWait(null) }
  /** Ends the live challenge's wait and withdraws it; `quiet`: best effort, when something else replaces it. */
  const cancelChallenge = (quiet = false) => {
    const id = waiting.current?.id
    stopWait()
    if (id !== undefined) ogs.cancelChallenge(id).catch(e => { if (!quiet) setNote(d => failureText(e, d)) })
  }
  /** The sheet's Sent list: the waited challenge ends its wait too. */
  const cancelSent = (id: number) => {
    if (waiting.current?.id === id) cancelChallenge()
    else ogs.cancelChallenge(id).catch(e => setNote(d => failureText(e, d)))
  }
  /** A challenge sent; a live one waits, with its keepalive, for the game to start without replacing the board. */
  const sendChallenge = async (playerId: number, who: string, body: unknown, corr: boolean) => {
    if (!corr) cancelSearch()
    const { challengeId, gameId } = await ogs.challenge(playerId, body)
    if (corr) return setNote(d => d.ogsChallengeSent(who))
    cancelChallenge(true) // an earlier one still waiting
    setNote(null)
    let leave = () => {}
    const stopKeep = ogs.keepAlive(challengeId, gameId), w = { id: challengeId, gameId, stop: () => { stopKeep(); leave() } }
    waiting.current = w
    setChallengeWait({ id: challengeId, gameId, who })
    try {
      // the wait ends before follow(), whose start() would otherwise withdraw this very challenge
      leave = ogs.follow(gameId, (_, s) => { if (s && waiting.current === w) { stopWait(); latestFollow.current(gameId) } })
    } catch (e) { stopWait(); setNote(d => failureText(e, d)) }
  }
  const challengePlayer = async (username: string, o: { ranked: boolean; handicap: boolean }) => {
    const speed = settings.ogsSpeed, corr = speed === 'correspondence'
    const p = await ogs.findPlayer(username) // an unknown name fails here, before any leave question
    if (!corr && !(await canLeave())) return
    await sendChallenge(p.id, p.username, ogs.challengeBody({ size: nextSize as ogs.BoardSize, speed, ...o }), corr)
    if (!corr) closeSheet()
  }
  const rematch = () => {
    if (!online || !opponent) return
    sendChallenge(opponent.id, opponent.username, ogs.rematchBody(online), online.corr).catch(e => setNote(d => failureText(e, d)))
  }
  // asked for every pace: following the new game replaces the board
  const accept = async (c: ogs.ChallengeRow) => {
    abandon()
    if (!(await canLeave())) return
    try { const id = await ogs.acceptChallenge(c.id); closeSheet(); follow(id) } catch (e) { setNote(d => failureText(e, d)) }
  }
  const openLink = async (id: number) => {
    closeSheet()
    try { if ((await ogs.gameInfo(id)).ended) importGame(id); else resume(id) } catch (e) { setNote(d => failureText(e, d)) }
  }
  // OGS notices: a system notification in the background; in the app, only what the dot and the sheet don't show
  const onNotice = useRef((_: ogs.Notice) => {})
  onNotice.current = n => {
    const who = n.who ?? ''
    void notify(n.key, n.kind === 'yourTurn' ? t.ogsTurnTitle : n.kind === 'challenge' ? t.ogsChallengeFrom(who)
      : n.kind === 'started' ? t.ogsStartedVs(who) : n.kind === 'ended' ? t.ogsEndedVs(who) : t.ogsDeclined(who),
      n.kind === 'yourTurn' ? t.ogsTurnBody(who, n.size ?? 0) : undefined)
    // newer OGS news supersedes a stale note, which would otherwise hide the ambient line (a result line wins anyway: its note stays)
    if (n.kind === 'challenge' && !result) setNote(null)
    if (n.gameId === undefined) return
    // a game of mine that ended outside Masame (correspondence, the website): reviewed too, the game being over
    const id = n.gameId
    if (n.kind === 'ended' && n.outcome !== 'Void' && ogs.me) {
      void recoverFinished(ogs.me.id, id, ar.enqueue).catch(() => {}) // the next history pass catches missed imports
    }
    if (n.kind === 'declined' && n.gameId === waiting.current?.gameId) { stopWait(); setNote(d => d.ogsDeclined(who)) }
    else if (n.kind === 'started' && n.gameId !== online?.id && n.gameId !== waiting.current?.gameId && document.hasFocus()) { if (!result) setNote(null); setStarted({ id: n.gameId, who }) }
  }
  useEffect(() => ogs.onNotice(n => onNotice.current(n)), [])
  const recoveryPlayer = !isMobile && ogsStatus === 'online' ? ogs.me?.id : undefined
  useEffect(() => {
    if (recoveryPlayer) return startRecovery(recoveryPlayer, ar.enqueue)
  }, [recoveryPlayer]) // eslint-disable-line react-hooks/exhaustive-deps
  // a followed OGS game of mine that finished (not cancelled): reviewed in the background, OGS's rules no longer apply
  const ogsEnded = online?.phase === 'finished' && online.me !== 0 && !!online.result && online.result.re !== 'Void' && online.result.how !== 'cancel'
  useEffect(() => {
    if (!ogsEnded) return
    const { black: b, white: w } = online.players
    keepOgs(online.game, online.me, online.id, { result: online.result!.re, black: { name: b.username, rank: b.rank }, white: { name: w.username, rank: w.rank } })
      .then(id => { if (id) ar.enqueue(online.game, online.me as Sign, { id }) }).catch(console.error)
  }, [ogsEnded, online?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  /** End of a game: record the result (and, against the bot, nudge its rank toward a 50 % win rate, once). */
  const finish = (text: Msg, botWon: boolean | null, re: string) => {
    game.promote() // the decided line is the record's main line, which RE describes
    game.info.result = re
    if (bot && !bot.initiation) { // the record keeps each side's level for the classifier, also once reopened (bot gone)
      const d = game.root.data, b = bot.era ? MASTER_RANK : bot.rank
      d.BR = [bot.sign === 1 ? b : settings.myRank]; d.WR = [bot.sign === 1 ? settings.myRank : b]
    }
    if (note && shortNotes.has(note)) setNote(null)
    setResult(game, { msg: text, re })
    if (bot?.initiation) { recap.finish(-bot.sign as Sign); return }
    if (bot?.endgamePractice) return
    if (bot) ar.enqueue(game, -bot.sign as Sign, { ...lessonFlags(bot), id: library.idOf(game) })
    if (bot?.ritual) td.played()
    if (!bot || scored.current === game || botWon === null) return
    scored.current = game
    if (settings.autoAdjust && !bot.ritual && !lessonFlags(bot).noAdjust) {
      // a step toward 50 % wins, kept within BAND of the rank read in the player's moves (once there is one)
      const step = adjustRank(bot.rank, botWon), local = localRank(ranksRef.current.p.games)
      const next = local === null ? step : RANKS[anchored(RANKS.indexOf(step), local)]
      if (next !== bot.rank) { set('aiRank', next); setNextAi(next) }
    }
  }
  const cancellable = !!myGame && ogs.canCancel(myGame) // early in the game: cancelled instead, not counted
  const resign = async () => {
    if (onlineInputLocked) return
    if (cancellable) { if (await askFirst(t.ogsCancelAsk, t.ogsCancelGame)) send(() => ogs.cancelGame(myGame.id)); return }
    if (online) { if (!result && await askFirst(t.ogsResignAsk, t.resign)) send(() => ogs.resign(online.id)); return }
    if (!bot || result) return
    finish(d => d.resigns(-bot.sign), true, resignResult(bot.sign))
  }
  // the local clock runs for the side to move at the end of the line; stopped after two passes, once decided, under a trainer
  const tail = game.moves.slice(-2), endTurn = (game.moves.length ? -game.moves.at(-1)!.sign : game.info.firstSign) as Sign
  const clockTurn = result || panel || tail.length === 2 && tail.every(m => !m.vertex) || clockPaused ? null : endTurn
  useEffect(() => { if (clock) { const c = sync(clock, clockTurn, Date.now(), game.moves.length); if (c !== clock) setClock(c) } })
  // a human side out of time loses (checked late too, after a sleep); the bot's clock runs but it never loses on time
  const loseOnTime = (s: Sign) => finish(d => d.losesOnTime(s), bot ? true : null, timeResult(-s as Sign))
  useEffect(() => {
    if (!clock || clock.turn === null || result) return
    const late = ([1, -1] as const).find(s => s !== bot?.sign && timeUp(clock, s, Date.now()))
    if (late) return loseOnTime(late)
    const s = clock.turn
    if (s === bot?.sign) return
    const id = setTimeout(() => loseOnTime(s), flagAt(clock)! - Date.now())
    return () => clearTimeout(id)
  }, [clock, result]) // eslint-disable-line react-hooks/exhaustive-deps
  const method = scoringMethod(game.info.rules, Number(game.root.data.HA?.[0]))
  const final = countingNow && score(game.board.signMap, countingNow.dead, { black: game.board.getCaptures(1), white: game.board.getCaptures(-1) }, game.info.komi, countingNow.own, method)
  const validate = () => {
    if (!final || result) return
    finish(d => d.score(final.lead), bot && final.lead !== 0 ? (final.lead > 0) === (bot.sign === 1) : null, scoreResult(final.lead))
  }

  // Game review: reading (scan + deep checks), then lessons on the branch boards
  const classics = useRef(new WeakSet<Game>()) // classics opened as the shown game: judged at pro level for both sides
  /** Each side's level for the classification: the bot's and yours, OGS's ranks, else the SGF's (unknown: yours). */
  const levelsFor = (): Levels => {
    if (classics.current.has(game) || shownEntry?.classic) return { black: 10, white: 10 }
    const me = bot ? -bot.sign : shownEntry?.source === 'ai' ? shownEntry.me : 0 // a bot game reopened: the player's side at their level now
    const rank = (c: Sign) => bot && c === bot.sign ? bot.era ? MASTER_RANK : bot.rank : c === me ? settings.myRank : online?.players[c === 1 ? 'black' : 'white'].rank
    const sgf = levelsOf(game, settings.myRank)
    return { black: parseRank(rank(1)) ?? sgf.black, white: parseRank(rank(-1)) ?? sgf.white }
  }
  const startReview = (side: Sign | 0) => {
    if (assistanceBlocked || protectedSource(game) !== null) return
    const last = game.boards.at(-1)!
    if (scan.current?.last !== last) scan.current = { last, pos: ar.posOf(game) } // a background review's positions, if any
    setReview({ side, pct: 0, error: null, moments: null, k: -1, step: 'try', branch: null, ask: null, gap: null, explored: false, judged: null, levels: levelsFor(), pv: false })
    // a reviewed game enters the library (a local or OGS game of mine is in it already)
    reviewId.current = (online ? library.keep(game, 'ogs', online.me, { ogsId: online.id }) : library.keep(game, 'file', side, classics.current.has(game) ? { classic: true } : {})).catch(e => { console.error('library', e); return undefined })
    changed()
  }
  const openMoment = (k: number, step: Step, moments = review!.moments!) => {
    const branch = moments[k] ? lessonBoard(game, moments[k], step) : null
    setReview(x => x && { ...x, moments, k, step, branch, ask: null, gap: null, explored: false, error: null })
    changed()
  }
  const leaveReview = () => { setReview(null); changed() }
  const toReport = () => openMoment(-1, 'try')
  const compareBefore = (at: number) => {
    if (workLocked || thinking || !review) return
    const moment = review.moments?.find(m => m.at === at)
    const judged = review.judged?.[at], id = reviewId.current
    leaveReview()
    ws.start('compare', {
      at, played: game.moves[at]?.vertex,
      alternative: moment ? moment.better[0] : judged?.best ?? judged?.pv[0],
      lesson: !!review.branch,
      back: () => {
        if (id !== reviewId.current) return
        setReview(review); changed()
        requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.rv .course-compare, .rv .lesson-compare')?.focus())
      },
    })
  }
  /** Retry on a judged move: its lesson, from the moments or from a deep check of that move alone. */
  const retryAt = (i: number) => {
    const ms = review!.moments!, k = ms.findIndex(x => x.at === i), g = game, id = reviewId.current
    if (k >= 0) return openMoment(k, 'try')
    setThinking(true)
    const run = scanRun.current.catch(() => {}).then(() => momentAt(g, i, (at, q) => analyze(g.branch(at), q as Record<string, unknown>), 0.5)) // a calibrated label may cost under 2 points
    scanRun.current = run
    run.then(x => {
      if (reviewId.current !== id) return // Esc and another review (or side) since: not this one's moment
      if (!x) return setNote(d => d.noMomentHere)
      const next = [...ms, x].sort((a, b) => a.at - b.at)
      openMoment(next.indexOf(x), 'try', next)
    }, e => setNote(d => d.answerFailed(failureText(e, d)))).finally(() => setThinking(false))
  }
  /** Les Classiques' "Review with KataGo": the master's game becomes the shown game, then is reviewed (once shown: startReview reads `game`). */
  const pendingReview = useRef<Game | null>(null)
  const reviewClassic = async (g: Game) => {
    abandon()
    if (!(await canLeave())) return
    cl.close(); classics.current.add(g); pendingReview.current = g
    start(g, null); if (SIZES.includes(g.info.size)) resize(g.info.size)
  }
  useEffect(() => { if (pendingReview.current === game) { pendingReview.current = null; startReview(0) } }, [game]) // eslint-disable-line react-hooks/exhaustive-deps
  const retryLesson = () => { setReview(x => x && { ...x, error: null }); retryReview() }

  // The bot's turn: ask KataGo (human policy at the bot's rank + a small search), then play after a human-like pause.
  // A failed query is retried (the Rust side restarts a crashed engine and waits until it is warm); after the last
  // attempt the note offers "Réessayer" — undo and new game stay available throughout.
  const botTurn = !!bot && deletingGame !== game && !result && !game.ended && atEnd && game.toPlay === bot.sign && !panel && !mt.stopped && !coach.stop && !assistanceBlocked
  useEffect(() => {
    if (!botTurn || !bot) return
    let live = true
    if (bot.initiation) {
      const position = game.leaf
      setThinking(true)
      const timer = setTimeout(() => {
        if (!live || currentBoard.current !== game || game.nodes[game.cursor] !== position ||
            game.toPlay !== bot.sign || game.info.result || game.ended || protectedSource(game) !== null) return
        const move = chooseInitiationMove(game)
        if (game.play(move) !== 'ok') { setThinking(false); setBotError(d => d.retry); return }
        if (move) view.current?.drop(move, bot.sign)
        else view.current?.pass?.(bot.sign)
        setDirty(true); setThinking(false); changed()
      }, settings.delay ? 520 : 160)
      return () => { live = false; clearTimeout(timer); setThinking(false) }
    }
    const t0 = performance.now()
    setThinking(true)
    setBotError(null)
    const ask = async (attempt = 1): Promise<Analysis> => {
      try {
        return await analyze(game, {
          maxVisits: BOT_VISITS, includePolicy: true, includeOwnership: true,
          overrideSettings: { humanSLProfile: botProfile(bot), ignorePreRootHistory: false },
        })
      } catch (e) {
        if (!live || attempt >= BOT_ATTEMPTS) throw e
        await sleep(1000 * attempt)
        if (!live) throw e // undo / new game during the wait: send nothing more
        return ask(attempt + 1)
      }
    }
    // with the mentor, the player's last move is examined first (1 s at most): a costly one stops the game there
    mt.check(game).then(loss => (!live ? null : loss === null ? ask() : (mt.stop(game, loss), null))).then(async a => {
      if (!live || !a) return
      if (!a.humanPolicy) throw new LocalizedError(d => d.humanSilent)
      const n = game.info.size, botWinrate = bot.sign === 1 ? a.winrate : 1 - a.winrate
      const history = game.moves.slice(0, game.cursor).flatMap(m => winrates.current.get(m) ?? []) // the bot's moves on this line
      const m = decide({
        humanPolicy: a.humanPolicy, topMove: a.topMove, botWinrate, history, ownership: a.ownership,
        mayResign: !bot.endgamePractice && settings.botResign, signMap: game.board.signMap, opponentPassed: !!game.lastMove && !game.lastMove.vertex, moveNumber: game.moveNumber(),
        legal: i => game.isLegal([i % n, Math.floor(i / n)]),
      }, random)
      if (m.kind === 'resign') return finish(d => d.resigns(bot.sign), false, resignResult(-bot.sign as Sign))
      const wait = settings.delay ? m.delay - (performance.now() - t0) : 0
      const v: Vertex | null = m.kind === 'play' ? [m.index % n, Math.floor(m.index / n)] : null
      // the opponent's hand plays White's stones from the bowl across the board (Black's sits by the player); the stone
      // lands when it would have without it, or a little later on a quick move. Thinking time off: the player chose speed.
      const h = handRef.current
      if (v && h && bot.sign === -1 && settings.delay && handPlays() && game.isLegal(v)) await handMove(h, view.current as Board3D, v, wait, () => live && handPlays())
      else if (wait > 0) await new Promise(r => setTimeout(r, wait))
      if (!live) return
      if (game.play(v) !== 'ok') game.play(null) // shortcut: an illegal sample (superko corner case) becomes a pass
      winrates.current.set(game.lastMove!, botWinrate)
      if (v && game.lastMove?.vertex) view.current?.drop(v, bot.sign)
      else view.current?.pass?.(bot.sign)
      setClockPaused(false); setDirty(true); changed()
    }).catch(e => live && setBotError(d => d.botFailed(failureText(e, d)))).finally(() => live && setThinking(false))
    return () => { live = false; setThinking(false); if (handRef.current?.pending) handRef.current.stop() } // a move still in his fingers is dropped
  }, [botTurn, ver, game, botRetry, settings.botResign, bot, settings.delay]) // eslint-disable-line react-hooks/exhaustive-deps

  // Two passes: counting. KataGo's ownership suggests the dead stones (without an engine, none are suggested);
  // the player corrects them, then validates the score under the game’s own rules.
  useEffect(() => {
    if (assistanceBlocked || !game.ended || !atEnd || result || counting || online || recorded || externalCount) return // OGS counts its own games; a game with its result is not counted again
    let live = true
    const enter = (own: number[] | null) => {
      if (live) setCounting({ game, own, dead: own ? suggestDead(game.board.signMap, own) : noDead(game.board.signMap) })
    }
    if (!canAnalyze || bot?.initiation) enter(null)
    else analyze(game, { maxVisits: FINAL_VISITS, includeOwnership: true }).then(a => enter(a.ownership), () => enter(null))
    return () => { live = false }
  }, [game.ended, atEnd, ver, game, canAnalyze, bot?.initiation, counting, result, online, recorded, externalCount, assistanceBlocked])

  // "Ombre et lumière": ownership of the displayed position, debounced, kept until the next estimate arrives.
  useEffect(() => {
    if (!settings.territory || !canAnalyze || review || assistanceBlocked || panel === 'recap') return
    let live = true
    const t = setTimeout(() => {
      analyze(game, { maxVisits: TERRITORY_VISITS, includeOwnership: true })
        .then(a => live && setOwn({ game, data: a.ownership, score: a.scoreLead }), e => live && setNote(d => failureText(e, d)))
    }, 250)
    return () => { live = false; clearTimeout(t) }
  }, [settings.territory, ver, game, canAnalyze, !!review, assistanceBlocked, panel]) // eslint-disable-line react-hooks/exhaustive-deps

  // Reading: resumes from the scan cache after an error ("Try again") or a colour change.
  useEffect(() => {
    if (assistanceBlocked || !reading || !review || !scan.current) return
    let live = true
    const pos = scan.current.pos, { side, levels } = review, end = reviewEnd(game), id = library.idOf(game)
    const valid = library.guard(id), alive = () => live && reviewModel.current === activeModel && valid() && library.active(game)
    const ask = (at: number, q: object) => analyze(game.branch(at), q as Record<string, unknown>)
    const run = scanRun.current.catch(() => {}).then(async () => {
      // a game reviewed before (by hand or in the background) reopens from its sidecar, without the scan: only the line it read
      const saved = id ? await library.reviewData(id, game.info.size).catch(() => null) : null
      if (saved && saved.key === reviewKey(game) && saved.pos.length === end + 1) {
        saved.pos.forEach((p, i) => { pos[i] ??= p })
        if (saved.side === side) return { moments: saved.moments, facts: saved.facts, saved: true }
        // another side: its own moments from the saved positions (deep checks only); the sidecar keeps the first side's
        return { ...await readGame(game, side, pos, ask, alive, pct => alive() && setReview(x => x && { ...x, pct }), { levels, facts: saved.facts }), saved: true }
      }
      const book = await loadBook().then(db => bookMoves(game, db), () => undefined) // no book: no Book moves
      return { ...await readGame(game, side, pos, ask, alive, pct => alive() && setReview(x => x && { ...x, pct }), { levels, book }), saved: false }
    }).then(r => ({ ...r, judged: classify(game, pos, r.facts, levels, end) }))
    scanRun.current = run
    run.then(({ moments: ms, facts, saved, judged }) => {
      if (!alive()) return
      const leads = leadsOf(pos.slice(0, end + 1))
      if (!endgamePractice) ex.add(game, ms, leads, mine || side)
      if (!saved) noteReview(reviewId.current, pos, ms, facts, { key: reviewKey(game), side }, () => reviewModel.current === activeModel && valid() && library.active(game)).catch(console.error)
      if (!endgamePractice && (!canPlayAI || !side || side !== mine)) ar.reviewed(game, library.idOf(game)) // else once the rank is read too
      setReview(x => x && { ...x, judged, leads })
      openMoment(-1, 'try', ms) // the report first; the moments stay one click away
    }, e => live && setReview(x => x && { ...x, error: e }))
    return () => { live = false }
  }, [assistanceBlocked, activeModel, reading, review?.side, game, reviewTry]) // eslint-disable-line react-hooks/exhaustive-deps
  // The reviewed side's rank, once the moments are in: not behind scanRun (the lessons' answers don't wait for its many
  // tiny queries), at a lower priority than them; stored only for the player's own side
  const rankSide = !endgamePractice && !bot?.initiation && !shownEntry?.initiation && review?.moments && review.side && canPlayAI ? review.side : 0
  useEffect(() => {
    if (!rankSide || review?.rank !== undefined) return
    let live = true
    const valid = library.guard(library.idOf(game)), alive = () => live && valid() && library.active(game)
    readRank(game, rankSide, ar.ranksOf(game), (g, q) => analyze(g, { ...q, priority: -1 }), alive).then(r => {
      if (!alive()) return
      setReview(x => x && { ...x, rank: r })
      if (rankSide !== mine) return
      const lesson = bot ?? (shownEntry && { era: shownEntry.era, ...shownEntry.mentor && { mentor: true as const } }) // a lesson reopened from Mes parties stays one
      const f = lesson ? lessonFlags(lesson) : {}, ai = r && !f.noRank && keep.current(reviewKey(game), r, !f.noAdjust) // no note: it would replace the lesson's caption
      if (r && !f.noRank) noteRank(reviewId.current, r, () => valid() && library.active(game)).catch(console.error)
      if (ai) setNextAi(ai)
      ar.reviewed(game, library.idOf(game))
    }, e => { if (live) { console.error('rank', e); setReview(x => x && { ...x, rank: null }) } })
    return () => { live = false }
  }, [rankSide, game]) // eslint-disable-line react-hooks/exhaustive-deps

  // In a lesson, the engine answers each move played on the branch; a try from the lesson's start is graded.
  const lesson = review?.branch
  // only for the try that asked: a switch to an answered try (its end is the engine's move) asks nothing more
  const answering = !!lesson && review?.ask === lesson.leaf && !review.error && lesson.cursor === lesson.moves.length && !lesson.ended
  useEffect(() => {
    if (!answering || !lesson || !m) return
    let live = true
    const graded = review!.step === 'try' && lesson.cursor === from + 1, tried = lesson.lastMove!.vertex
    setThinking(true)
    const run = scanRun.current.catch(() => {}).then(() => { if (!live) throw null; return analyze(lesson, REPLY) }) // cancelled while queued: send nothing
    scanRun.current = run
    run.then(a => {
      if (!live) return
      const v = a.pv[0], sign = lesson.toPlay
      if (v === undefined) throw new LocalizedError(d => d.badAnswer)
      if (lesson.play(v) !== 'ok') lesson.play(null)
      if (v && lesson.lastMove?.vertex) view.current?.drop(v, sign)
      else view.current?.pass?.(sign)
      setReview(x => x && { ...x, ask: null, error: null, gap: graded ? gradeTry(m, tried, a.scoreLead) : x.gap })
      changed()
    }).catch(e => live && setReview(x => x && { ...x, error: e })).finally(() => live && setThinking(false))
    return () => { live = false; setThinking(false) }
  }, [answering, ver, lesson, reviewTry]) // eslint-disable-line react-hooks/exhaustive-deps
  // Free analysis while A is held: a quick read, then a deep one, cached per position (the deep one replaces it)
  const reads = useRef(new WeakMap<Game['board'], { a: Analysis; deep: boolean; toPlay: Sign }>()) // a PL pseudo-move keeps the board, not the side to move
  const [anError, setAnError] = useState<unknown>(null)
  const an = held && !assistanceBlocked && !panel && !countingNow && !removal && !reading // OGS forbids engine help in an ongoing game
  const anRead = an ? [reads.current.get(shown.board)].find(r => r?.toPlay === shown.toPlay) : undefined
  useEffect(() => {
    if (!an || !canAnalyze || anRead?.deep) return
    let live = true
    const g = shown, b = g.board
    setAnError(null)
    const ask = (deep: boolean, extra: Record<string, unknown>) => {
      const run = scanRun.current.catch(() => {}).then(() => { if (!live) throw null; return analyze(g, extra) }) // cancelled while queued: send nothing
      scanRun.current = run
      return run.then(a => { if (live) { reads.current.set(b, { a, deep, toPlay: g.toPlay }); rerender() } })
    }
    ;(anRead ? Promise.resolve() : ask(false, QUICK)).then(() => { if (live) return ask(true, DEEP) }).catch(e => live && e && setAnError(e))
    return () => { live = false }
  }, [an, canAnalyze, shown.board, shown.toPlay]) // eslint-disable-line react-hooks/exhaustive-deps
  const cands = anRead ? candidates(anRead.a, shown.toPlay) : null
  // a caption link remounts the caption (keyed by its text): right after one is activated, focus the link with the same
  // action if it came back, else the caption itself, so a second Enter never changes step, moment or leaves the review
  const refocus = useRef<string | null>(null)
  useEffect(() => {
    const id = refocus.current
    if (id === null) return
    refocus.current = null
    if (document.activeElement !== document.body) return
    ;(document.querySelector<HTMLElement>(`.link[data-act="${id}"]`) ?? document.querySelector<HTMLElement>('.board-wrap > .note'))?.focus()
  })

  // ⌘/Ctrl commands, shared by the keyboard and the macOS menu bar (whose items emit "menu" with these ids)
  const togglePanel = () => set('panelHidden', !settings.panelHidden)
  // Never silently start a two-player game while the AI opponent is still being set up.
  const newCommand = () => {
    if (settings.opponent === 'ogs' || (settings.opponent === 'ai' && !canPlayAI)) door('game')
    else void newGame()
  }
  /** Opens a door's sheet from the keyboard or the menu bar (focus comes back to what had it). */
  const door = (s: NonNullable<typeof sheet>) => {
    opener.current = document.activeElement as HTMLElement | null
    netsFrom.current = null
    setAtelierBack(false)
    if (s === 'settings') setSettingsPage(settingsLanding())
    setSheet(s)
  }
  const openLearn = () => { storeTab('today'); door('learn') }
  const openFinder = () => { setHeld(false); setAuto(null); setFinding(true) }
  // The commands registry: the macOS menu bar's items run these by id (src/menu.ts lists every id, menu.rs the items);
  // an id is enabled in the bar only when it is here and src/menu.ts's rule allows it now.
  const commands: Record<string, () => void> = {
    undo: ws.open ? () => ws.step() : undo, new: newCommand, open, save, postcard, panel: togglePanel,
    pass: () => play(null), resign, territory: () => { if (!assistanceBlocked) set('territory', !settings.territory) }, review: () => { if (canReview && !review) startReview(mine) },
    today: openLearn, exercises: ex.toggle, tsumego: ex.tsumego, joseki: jt.toggle, fuseki: ft.toggle, games: () => door('games'), count: ct.toggle, memory: () => { if (canMemory) replay() },
    position: ed.start, kifu: () => door('kifu'), classics: cl.openList,
    camera: () => set('camera', settings.camera === 'study' ? 'contemplation' : 'study'),
  }
  // a focused range keeps the shortcuts: its arrows/Home/End go through goTo (preventDefault: no second native step)
  const blocked = (target: EventTarget | null) => finding || !!document.querySelector('dialog[open]') || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target instanceof HTMLInputElement && target.type !== 'range' || sheet !== null
  const onMenu = useRef((_: string) => {})
  onMenu.current = id => { if (silent) { setSilent(false); return }; if (!blocked(document.activeElement) && Object.hasOwn(commands, id)) commands[id]() }
  useEffect(() => {
    if (!inTauri()) return
    const off = on<string>('menu', id => onMenu.current(id))
    return () => { off.then(f => f()) }
  }, [])
  // Files from outside: dropped on the window, or handed over by the OS (double-click, Open with); a sheet closes first
  const openFrom = useRef((_: () => Promise<string | null>) => {})
  openFrom.current = async read => {
    if (inUpdate(upd)) return
    setFinding(false)
    setSheet(null)
    try { // read and checked before open() abandons anything: a stray file mustn't cancel an OGS search or challenge
      const text = await read()
      if (text === null) return
      if (text.length > MAX_SGF) throw new LocalizedError(l => l.sgfTooBig)
      loadSgf(text)
      open(async () => text)
    } catch (e) {
      setNote(d => d.openFailed(failureText(e, d)))
    }
  }
  useEffect(() => {
    const files = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    let depth = 0 // dragenter/dragleave fire for every element crossed
    const hint = (n: number) => {
      depth = n
      document.documentElement.toggleAttribute('data-drop', n > 0) // the frame
      if (n > 0) document.body.dataset.drop = t.dropHint; else delete document.body.dataset.drop // the veil and its caption
    }
    const enter = (e: DragEvent) => { if (files(e) && !document.querySelector('dialog.update-modal[open]')) hint(depth + 1) }
    const leave = (e: DragEvent) => { if (files(e)) hint(Math.max(0, depth - 1)) }
    const over = (e: DragEvent) => { if (files(e)) { e.preventDefault(); e.dataTransfer!.dropEffect = 'copy' } }
    const drop = (e: DragEvent) => {
      if (!files(e)) return
      e.preventDefault(); hint(0)
      const f = e.dataTransfer!.files[0] // one game at a time
      if (f) openFrom.current(() => readDroppedSgf(f))
    }
    const evs = { dragenter: enter, dragleave: leave, dragover: over, drop }
    for (const [k, f] of Object.entries(evs)) window.addEventListener(k, f as EventListener)
    return () => { for (const [k, f] of Object.entries(evs)) window.removeEventListener(k, f as EventListener) }
  }, [])
  useEffect(() => {
    if (!inTauri()) return
    // asked once listening, too: macOS may hand a file over before this page exists
    const take = () => call<{ name: string; text: string } | null>('take_opened')
      .then(f => { if (f) openFrom.current(async () => f.text) }, e => setNote(d => d.openFailed(failureText(e, d))))
    const off = on<null>('files-opened', take)
    off.then(take)
    return () => { off.then(f => f()) }
  }, [])
  // The macOS menu bar greys what makes no sense now (sent again whenever that changes)
  const enabled = menuEnabled(commands, {
    hasGame: ws.open || game.moves.length > 0 || game.info.setup.black.length + game.info.setup.white.length > 0, canUndo: panel === 'study' || !assistanceBlocked && !panel && !review && !online && game.cursor > 0 && !(bot && result),
    canPass: !panel && !review && !countingNow && !removal && !game.ended && !locked && humanTurn && !online?.placing,
    canResign: !onlineInputLocked && !panel && !review && !result && (!!bot || !!myGame), canReview: !panel && !review && canReview,
    engineHelp: !assistanceBlocked && !review, canAnalyze, is3d: renderer === '3d', canMemory: !panel && canMemory,
  })
  const enabledKey = JSON.stringify(enabled)
  useEffect(() => { if (isMac && inTauri()) call('set_menu_enabled', { enabled }).catch(console.error) }, [enabledKey]) // eslint-disable-line react-hooks/exhaustive-deps
  // The macOS menu bar speaks the UI language (its labels live in the dictionaries)
  useEffect(() => { if (isMac && inTauri()) call('set_language', { labels: { ...t.menu, panel: settings.panelHidden ? t.menu.showPanel : t.menu.hidePanel } }).catch(console.error) }, [settings.lang, settings.panelHidden])

  useEffect(() => {
    // In the macOS app the menu's key equivalents own ⌘Z/N/O/S/\: WebKit hands the menu every ⌘-key the page does not
    // preventDefault, so handling them here as well would run them twice.
    const menuKeys = isMac && inTauri()
    const onKey = (e: KeyboardEvent) => {
      // a window shortcut, so even over a sheet or a field; macOS keeps its menu's full screen only
      if (e.key === 'F11' && !isMac) { e.preventDefault(); return setFullscreen(!fullscreen) }
      if (silent) {
        if (e.metaKey || e.ctrlKey || e.altKey || (isMobile && ['Tab', 'Enter', ' '].includes(e.key))) return
        e.preventDefault()
        if (e.key === 'Escape' || !e.repeat && e.key.toLowerCase() === 'q') setSilent(false)
        else if (!e.repeat && e.key.toLowerCase() === 'r') resetCamera()
        return
      }
      if (e.defaultPrevented || e.isComposing) return
      if (previewing && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target instanceof HTMLInputElement)) {
        const key = e.key.toLowerCase()
        if (key === 'q' && restAllowed) { e.preventDefault(); enterSilence(); return }
        if (renderer === '3d' && key === 'r') { e.preventDefault(); resetCamera(); return }
        if (renderer === '3d' && key === 'v') { e.preventDefault(); commands.camera(); return }
        if (renderer === '3d' && key === 'l' && LOOKS[decor].tod === null) {
          e.preventDefault(); set('light', LIGHTS[(LIGHTS.indexOf(settings.light) + 1) % LIGHTS.length]); return
        }
      }
      if (blocked(e.target)) return
      if (e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 't') {
        e.preventDefault(); if (!e.repeat) door('themes'); return
      }
      if (study.active && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === 'Escape') { e.preventDefault(); study.close(); return }
        if (e.shiftKey && study.shift && e.key.startsWith('Arrow')) {
          e.preventDefault()
          study.shift(Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'), Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp'))
          return
        }
        if (study.browse && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          e.preventDefault(); study.browse(e.key === 'ArrowLeft' ? -1 : 1); return
        }
        if (e.key.toLowerCase() === 'p') { e.preventDefault(); return }
      }
      if (!isMobile && !e.altKey && !e.shiftKey && (isMac ? e.metaKey : e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!e.repeat) openFinder()
        return
      }
      if (e.altKey && /^Digit[1-4]$/.test(e.code)) { e.preventDefault(); activity(Number(e.code.slice(-1)) - 1); return }
      if (e.key.toLowerCase() === 'q' && !e.altKey && !e.ctrlKey && !e.metaKey && canRest && !e.repeat) {
        e.preventDefault(); setHeld(false); setSilent(true); return
      }
      if (ws.open && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault(); if (!e.repeat && panel === 'study') ws.step(e.shiftKey); return
      }
      if (e.key.toLowerCase() === 'a' && !e.altKey && !e.metaKey && !e.ctrlKey) { e.preventDefault(); if (!e.repeat) setHeld(true); return }
      const cmd = isMac ? e.metaKey : e.ctrlKey, k = e.key.toLowerCase()
      const act = cmd
        ? menuKeys ? undefined : commands[({ z: 'undo', n: 'new', o: 'open', s: 'save', '\\': 'panel' } as Record<string, string>)[k]]
        : e.altKey || e.metaKey || e.ctrlKey ? undefined
        : ({
            arrowleft: () => goTo(shown.cursor - 1), arrowright: () => goTo(shown.cursor + 1),
            arrowup: () => relocate(g => g.switchVariation(-1)), arrowdown: () => relocate(g => g.switchVariation(1)),
            ' ': e.target instanceof HTMLButtonElement ? undefined : toggleAuto,
            home: () => goTo(0), end: () => goTo(shown.moves.length),
            ...(fullscreen && !isMac && { escape: () => setFullscreen(false) }), // after a sheet's Esc and before a review's
            ...(review && {
              escape: review.branch
                ? toReport
                : review.pv
                  ? () => setReview(x => x && { ...x, pv: false })
                  : leaveReview,
            }), // exit lesson -> KataGo line -> review
            j: jt.toggle, e: ex.toggle, d: openLearn, b: () => door('games'),
            p: () => play(null), c: toggleCoords, m: () => setSound(v => !v),
            t: assistanceBlocked ? undefined : () => set('territory', !settings.territory), h: togglePanel,
            ...tr.keys, // an open takeover's keys win over the game's (the editor mutes P, C and T)
            ...(renderer === '3d' && {
              v: () => set('camera', settings.camera === 'study' ? 'contemplation' : 'study'),
              r: resetCamera,
            }),
            ...(renderer === '3d' && LOOKS[decor].tod === null && { // a décor with its own light ignores the hour
              l: () => set('light', LIGHTS[(LIGHTS.indexOf(settings.light) + 1) % LIGHTS.length]),
            }),
          } as Record<string, () => void>)[k]
      if (!act || e.repeat && (cmd || k === ' ')) return
      e.preventDefault()
      act()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })
  useEffect(() => {
    const up = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'a') setHeld(false) }, blur = () => setHeld(false)
    addEventListener('keyup', up); addEventListener('blur', blur)
    return () => { removeEventListener('keyup', up); removeEventListener('blur', blur) }
  }, [])

  const { size, komi, playerBlack, playerWhite } = game.info
  const boardInfo: { size: number; komi: number; rules?: string } = tr.info ?? game.info
  const boardCaption = ws.capturing ? '5×5 · ' + captureName() : online && !review && !tr.info ? t.ogsBoard(size, komi, pick(t.rules, online.rules) ?? online.rules)
    : [!tr.open && endgamePractice && t.endgamePractice, t.board(boardInfo.size, boardInfo.komi, analysisRulesLabel(boardInfo.rules, t))].filter(Boolean).join(' · ')
  const played = jm && game.moves[judgedAt]
  // KataGo's line, cut at its first move on an occupied or repeated point (a capture or ko replay would hide a real stone);
  // the played move crossed unless the kept line already numbers it. Off while A is held: the live position's candidates win.
  const pvMarks = jm && review?.pv && !an ? (() => {
    const sm = game.boards[judgedAt].signMap, seen = new Set<string>(), marks: { v: Vertex; label: string; tone: 'black' | 'white' }[] = []
    for (const [k, v] of jm.pv.entries()) {
      if (!v) continue
      if (sm[v[1]][v[0]] || seen.has(`${v}`)) break
      seen.add(`${v}`); marks.push({ v, label: String(k + 1), tone: (k % 2 ? -played!.sign : played!.sign) === 1 ? 'black' : 'white' })
    }
    return played!.vertex && !seen.has(`${played!.vertex}`) ? [{ v: played!.vertex, label: '×', tone: 'mistake' as const }, ...marks] : marks
  })() : null
  const nextOf = (c: Cat) => { // the report's rows: the next move of that category, from the shown one (then from the start)
    const j = review!.judged!, i = j.findIndex((x, i) => i >= game.cursor && x?.cat === c)
    goTo((i >= 0 ? i : j.findIndex(x => x?.cat === c)) + 1)
  }
  // Build the notches once per reviewed line. Recounting the prefix for every
  // marked move made dragging a long game increasingly expensive.
  const ticks = useMemo(() => {
    if (!browsing || !judgedAll) return
    let move = 0
    return judgedAll.flatMap((j, i) => {
      if (!game.moves[i].setup) move++
      return j && NOTABLE.includes(j.cat)
        ? [{ at: i + 1, cat: j.cat, label: t.catHead(move, t.cats[j.cat], shownLoss(j)) }] : []
    })
  }, [browsing, judgedAll, game, settings.lang])
  const board = shown.board, toPlay = shown.toPlay, last = shown.lastMove
  const shownOwn = settings.territory && own?.game === game && !assistanceBlocked ? own : null
  const ghost = mt.stopped && !tr.open && last?.vertex ? { v: last.vertex, sign: last.sign } : null // the stopped move, in half-tone
  // The share preview must follow the same position as the renderer, including a
  // borrowed training board, a provisional move or a variation in the review.
  const visibleStones = tr.board?.signMap ?? (pvMarks ? game.boards[judgedAt].signMap
    : ghost ? board.signMap.map((r, y) => r.map((c, x) => (x === ghost.v[0] && y === ghost.v[1] ? 0 : c))) : board.signMap)
  const engineWait = engine.state === 'tuning' ? t.tuningCaption
    : (thinking || reading || an) && engine.state === 'starting' ? t.engineStarting
    : (thinking || reading || an) && engine.state === 'warming' ? t.engineWarming : null
  // the review's caption and its links (p: the colour that punishes, s: the one that made the mistake)
  const p = m ? -m.sign : 0, s = m?.sign ?? 0
  const graded = m && review?.step === 'try' && review.gap !== null ? verdict(m, review.gap) : null
  // the report's caption: the shown move's category, what it cost, why (KataGo's move named)
  const jmHead = jm && t.catHead(game.moveNumber(judgedAt) + 1, t.cats[jm.cat], shownLoss(jm))
  // KataGo's move named in the sentence; a Best that is not KataGo's own move names the move it preferred (a pass: "passer")
  const jmV = jm && (v => (v ? gtp(v, size) : t.passWord))(jm.best ?? jm.pv[0] ?? null)
  const jmWhy = jm && (decidedLoss(jm) ? t.catDecided(jmV!) : t.catWhy[jm.cat](played!.sign, jm.cat === 'best'
    ? jm.best ? gtp(jm.best, size) : jm.pv.length && !jm.pv[0] && played!.vertex ? t.passWord : ''
    : jmV!))
  const catLine = jm && `${jmHead}. ${jmWhy}`
  const lessonLine = !review ? null
    : reading ? t.reading
    : browsing || !m ? catLine || t.reportHelp
    : review.step === 'try' ? graded === 'found' ? t.found : graded === 'short' ? t.shortOf(review.gap!) : graded ? t.missed(s, review.gap!) : t.tryAsk(p, game.moveNumber(m.at) + 1)
    : review.step === 'punish' ? t.punishLine(p, gtp(m.punish[0]!, size), s, m.loss)
    : t.betterLine(s, gtp(m.better[0]!, size), m.loss)
  const lastMoment = !!review?.moments && review.k === review.moments.length - 1
  // [action id, label, action]: the id tells refocus whether the same action is still offered
  type Link = [string, string, () => void]
  const practiceLink: Link[] = resignedBot ? [['continuePractice', t.continuePractice, () => {
    const copy = practiseAfterResignation(game, resignedBot)
    start(copy.game, copy.bot)
  }]] : []
  const withNote = (text: string) => [text, note?.(t)].filter(Boolean).join(' ')
  const aiMoved = bot && nextAi && nextAi !== bot.rank ? nextAi : null // only on a game against the AI: a review may land while another game shows
  const mentorLine = mt.mentor ? t.mentorStops(mt.stops) : null
  // on the result card's title line, in ink, two lines at most: one thing at a time, the latest note (the review, the memory
  // score…) or else the mentor's stops; the AI's next level stays in its chip
  const said = note?.(t) || mentorLine
  // any other note (an error, a rendering notice) may not fit there: the line says it alone, in full, with the card's links
  // (the player cards still say who won)
  const onCard = !note || shortNotes.has(note)
  const resultLine = result && (onCard ? [result(t), said, aiMoved && t.aiNext(aiMoved)].filter(Boolean).join(' ') : said)
  const cardLine = onCard && resultLine
  const incoming = !myGame && challengeRows.find(c => !c.mine)
  // a finished game shown untouched (from Mes parties, or a file): Revoir, Rejouer de mémoire, Deviner les coups, when each makes sense
  const guessable = !assistanceBlocked && !playingLocal && !search && canAnalyze && canGuess(game) // Les Classiques' mode on a shown game
  const quietShown = canMemory && !bot && !dirty && !unfinished(game) && !result
  const showRecap = !review && !assistanceBlocked && !panel && (result || recorded || quietShown)
  const recapInDock = isMobile && showRecap && reviewShown && !canAnalyze
  const openRecap = () => {
    setHeld(false); setAuto(null); set('panelHidden', false)
    recap.start(mine || shownEntry?.me || 0, outcome?.re ?? recorded)
  }
  const libraryShown = quietShown && !!library.idOf(game) // a game opened from Mes parties
  const libraryLinks: Link[] = [...practiceLink, ...(canReview ? [['review', t.reviewGame, () => startReview(mine)] as Link] : []), ['memory', t.memLink, replay],
    ...(guessable ? [['guess', t.clOffer, () => cl.guess(game, shownEntry?.me || mine)] as Link] : [])]
  const undoAsk = myGame?.undo
  // outside trainers and reviews, top first: search, OGS game prompts, challenge wait, OGS game states, result, the local
  // game's lines; only when none has anything to say, a game started elsewhere or an incoming challenge
  const [line, lineLinks]: [string | null | undefined, Link[]] = search ? [note?.(t) ?? t.ogsSearching(search.size, t.paces[search.speed]), [['cancel', t.cancel, cancelSearch]]]
    : !online && !joining && copySource !== null ? [withNote(ogsText().copy), copySource && !isMobile && inTauri() ? [['check', ogsText().check, checkCopy]] : []]
    : (ongoing || joining) && ogsStatus !== 'online' ? [t.ogsReconnecting, []]
    : joining || online?.syncing ? [note?.(t) ?? ogsText().syncing, [['refresh', ogsText().refresh, () => ogs.refreshGame(online?.id ?? joiningId!)]]]
    : online?.pending ? [ogsText().pending, []]
    : myGame?.placing ? [withNote(myGame.me === 1 ? t.ogsPlaceMine(myGame.placing) : t.ogsPlaceTheirs(myGame.players.black.username, myGame.placing)), []]
    : undoAsk && undoAsk.by === ogs.me?.id ? [withNote(t.ogsUndoSent), [['withdraw', t.ogsWithdraw, () => send(() => ogs.cancelUndo(myGame.id, undoAsk.move))]]]
    : undoAsk && ogs.me && ogs.canAnswerUndo(myGame, ogs.me.id) ? [withNote(t.ogsUndoAsked(opponent!.username)), [['accept', t.ogsAccept, () => send(() => ogs.acceptUndo(myGame.id, undoAsk.move))]]]
    : myGame?.pause ? [withNote(t.ogsPaused), ogs.canResume(myGame) ? [['resume', t.resume, () => send(() => ogs.resumeGame(myGame.id))]] : []]
    : removal ? [withNote(removal.scoring === 'waiting' ? t.ogsScoringWait : removal.scoring === 'failed' ? t.ogsScoringFailed : t.countingHelp), []]
    : challengeWait ? [t.ogsChallengeWait(challengeWait.who), [['cancel', t.cancel, () => cancelChallenge()]]]
    : ongoing && online.me === 0 ? [withNote(t.ogsWatching(online.players.black.username, online.players.white.username)),
      [['quit', t.ogsLeave, () => start(new Game({ size: game.info.size }), null)]]]
    : result ? [resultLine, [...practiceLink, ...(canReview ? [['review', t.reviewGame, () => startReview(mine)] as Link] : []), ...(canMemory ? [['memory', t.memLink, replay] as Link] : []),
      ...(online && online.me !== 0 && online.phase === 'finished' ? [['rematch', t.ogsRematch, rematch] as Link] : [])]]
    : coach.warning ? [coach.warning, coach.stop ? [['retry', t.retry, undo], ['keep', t.mentorKeep, coach.keep]] : []]
    : mt.stopped ? [t.mentorStop(mt.stopped.loss), [['retry', t.retry, mt.retry], ['keep', t.mentorKeep, mt.keep]]]
    : externalCount ? [withNote(t.manualCountUnavailable), []]
    : countingNow ? [t.countingHelp, bot?.initiation ? [['resume', ui('Reprendre le jeu', 'Resume play', 'Reanudar el juego', 'Retomar o jogo', '继续对局'), undo]] : []]
    : game.ended && !recorded ? [t.countingWait, []]
    : [[(botError ?? note)?.(t), engineWait].filter(Boolean).join(' ') || (mt.late && !result ? t.mentorLate : null) || (last && !last.vertex && !(libraryShown && atEnd) ? (atEnd && bot?.sign === last.sign ? t.botPasses : t.passes)(last.sign) : null),
      botError ? [['retry', t.retry, retryBot]] : quietShown ? libraryLinks : []]
  const [gameLine, gameLinks]: [string | null | undefined, Link[]] = line ? [line, lineLinks]
    : started ? [t.ogsStartedVs(started.who), [['open', t.ogsOpen, () => resume(started.id)]]]
    : libraryShown ? [t.libraryShown, libraryLinks] // a pending challenge still shows on the Play door's dot
    : incoming ? [t.ogsChallenged(incoming.from.username, incoming.from.rank, incoming.size, t.paces[incoming.speed], incoming.ranked),
      [['accept', t.ogsAccept, () => accept(incoming)], ['decline', t.ogsDecline, () => ogs.declineChallenge(incoming.id).catch(e => setNote(d => failureText(e, d)))]]]
    : quietShown && guessable ? [t.clOfferLine, libraryLinks]
    : [line, lineLinks]
  // td.onward's step index: the ritual's exercises 0 (its exercises, then its counting), joseki or fuseki 1
  const links: Link[] = tr.open ? [...tr.links, ...td.onward(jt.open || ft.open ? 1 : ex.open || ct.open ? 0 : -1, ex.open ? !!ex.today?.done : undefined)] : review?.error ? [['retry', t.retry, retryLesson]]
    : !review ? gameLinks
    : browsing ? [...jm?.pv.length ? [['pv', review.pv ? t.pvHide : t.pvShow, () => setReview(x => x && { ...x, pv: !x.pv })] as Link] : [],
      ...jm && RETRY.includes(jm.cat) ? [['retry', t.retryMove, () => retryAt(judgedAt)] as Link] : [],
      ...!jm && review.moments!.length ? [['moments', t.keyMoments, () => openMoment(0, 'try')] as Link] : []]
    : !m ? [['back', t.backToGame, leaveReview]]
    : review.step === 'try' ? [...(graded ? [['again', t.retry, () => openMoment(review.k, 'try')] as Link] : []), ['punish', t.seePunishment, () => openMoment(review.k, 'punish')]]
    : review.step === 'punish' ? [['better', t.seeBetter, () => openMoment(review.k, 'better')]]
    : lastMoment ? [['back', t.backToGame, leaveReview]] : [['next', t.nextMoment, () => openMoment(review.k + 1, 'try')]]
  const anLine = !an ? null : !canAnalyze ? t.anNeedsNet : anError ? t.anFailed(failureText(anError)) : engineWait
    ?? (cands ? t.anFor(toPlay) : t.anReading)
  const message = anLine ?? (tr.open ? (thinking && engineWait) || [tr.note, ritualSaid && t.ritualDone(ritualSaid)].filter(Boolean).join(' ') : review ? (review.error ? (review.branch ? t.answerFailed : t.reviewFailed)(failureText(review.error)) : note?.(t)) ?? engineWait ?? lessonLine
    : gameLine)
  const inPanel = !isMobile && !panelHidden && !anLine && links === libraryLinks
  const mobileReplay = isMobile && !anLine && links === libraryLinks && (message === t.clOfferLine || message === t.libraryShown)
  const caption = inPanel && message === t.clOfferLine ? null : message
  // tuning progress: outside the key (no re-fade per update) and aria-hidden (announced once)
  const tuned = message === t.tuningCaption && engine.state === 'tuning' ? t.tuningProgress(engine.step, engine.done, engine.total)
    : review && message === t.reading ? t.percent(review.pct) : ''
  const engineLine = !inTauri() ? t.engineInAppOnly
    : engine.state === 'error' ? failureText(engine.error)
    : engine.state === 'starting' ? t.engineStarting
    : engine.state === 'tuning' ? t.engineTuning(engine.step, engine.done, engine.total)
    : engine.state === 'warming' ? t.engineWarming
    : !canAnalyze ? t.noAnalysisNet
    : `${engine.state === 'ready' ? t.engineReady : t.engineIdle} · ${pick(t.labels, nets?.activeKey ?? '') ?? nets?.active}`
  // A promised ClipboardItem first: WebKit refuses a clipboard write made after an await, outside the click; older
  // WebKitGTK lacks it, and may accept the plain write.
  const copyDiagnostics = async () => {
    const text = call<string>('engine_log_tail')
    try {
      try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then(s => new Blob([s], { type: 'text/plain' })) })]) }
      catch { await navigator.clipboard.writeText(await text) }
      setDiag(d => d.diagnosticsCopied)
    } catch { setDiag(d => d.diagnosticsFailed) }
  }
  const playing = review ? !!review.branch : !game.ended && !result && (!online || online.phase === 'play') // whose turn it is means something
  const floor = review?.branch ? from : 0
  const timeline = { phases: isMobile && !assistanceBlocked && !live && !review?.branch && !reading && (!countingNow || !!result) && (!playingLocal || browsing), g: shown, floor, go: goTo, auto: !!auto, toggleAuto, live, relocate, ticks }
  const course = browsing && !assistanceBlocked && scores ? review?.leads : undefined
  const re = outcome?.re ?? recorded ?? '' // "B+R", "W+4.5", "0"; a game opened with its result reads it
  const res = readResult(re) // the caption's card reads the result from RE
  const resignation = re.endsWith('+R'), timeout = re.endsWith('+T'), countingOpen = !!final && !result
  const canSeek = !live && !sheet && !joining && !thinking && !reading &&
    (!!review || !unfinished(game)) && shown.moves.length > floor
  const canWheelBrowse = canSeek && !countingOpen && !externalCount
  // the count, shown while counting and, once validated, at every cursor position (scored on the final board)
  const end = game.boards.at(-1)!
  const count = counting?.game === game && (countingOpen || (!!re && !resignation && !timeout))
    ? score(end.signMap, counting.dead, { black: end.getCaptures(1), white: end.getCaptures(-1) }, komi, counting.own, method) : null
  const sideOf = (s: Sign) => count ? s === 1 ? count.black : count.white : null
  const tallyOf = (s: Sign) => {
    const c = sideOf(s)!, extra = s === -1 ? komi : undefined
    return method.area ? areaTally(c, extra, s === -1 ? method.bonus : 0) : t.tally(c.territory, c.prisoners, extra)
  }
  // counting: points over the tally; counted: "wins" over points and tally; a draw: the points alone
  const subOf = (s: Sign) => !count || re === '0' ? null : countingOpen ? tallyOf(s) : `${t.points(sideOf(s)!.total)} · ${tallyOf(s)}`
  const stateOf = (s: Sign) => count && (countingOpen || re === '0') ? t.points(sideOf(s)!.total)
    : re ? re[0] === (s === 1 ? 'B' : 'W') ? t.wins : resignation ? t.resigned : timeout ? t.onTime : ''
    : last && !last.vertex && last.sign === s ? t.passed
    : !playing ? ''
    : mt.stopped && bot && s !== bot.sign ? t.yourChoice // the mentor stopped the move: Try again or Keep it is the player's
    : toPlay === s ? bot?.sign === s ? thinking ? t.thinking : t.waiting : online && online.me !== s ? t.thinking : t.yourMove
    : t.waiting
  // the doors' dots: a challenge awaits my answer (Play), the ritual waits (Learn), an OGS game awaits my move (My games)
  const doorHints = {
    play: challengeRows.some(c => !c.mine) ? t.ogsDotChallenge : null, learn: td.waiting ? t.ritualWaiting : null,
    games: activeRows?.some(r => r.myTurn && (r.corr || r.id !== online?.id)) ? t.ogsDotTurn : null, // a live game not on the board, too
  }
  const alert = upd.s === 'available' ? t.updateAvailable(upd.version) : engine.state === 'error' ? failureText(engine.error) : null
  const settingsLanding = () => engine.state === 'error' && upd.s !== 'available' ? 'data' : 'general'
  const closeSheet = () => setSheet(null)
  const readClassic = (c: Classic) => {
    if (workLocked || review || panel) return
    closeSheet()
    void open(async () => saveSgf(await loadClassic(c)), false, { cursor: c.id === 'ear-reddening-1846' ? 127 : 0 })
  }
  // Android's back gesture: what Esc does (closes the topmost sheet, leaves a trainer or a review); otherwise the default
  const backTakes = isMobile && inTauri() && (room !== null || study.active || sheet !== null || !!cl.sheet || !!panel || !!review || silent)
  useEffect(() => {
    if (!backTakes) return
    const l = onBackButtonPress(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))).catch(() => null) // iOS: no back button
    return () => { l.then(x => x?.unregister()) }
  }, [backTakes])
  /** The player's own changes in the Game sheet re-propose the handicap (the bot's auto-adjusted level does not). */
  const propose = ({ size = nextSize, ...c }: Partial<Pick<Settings, 'myRank' | 'aiRank' | 'style'>> & { size?: number }) =>
    setSettings(s => { const n = { ...s, ...c }; return { ...n, handicap: proposeHandicap(n.myRank, n.style === 'era' ? MASTER_RANK : n.aiRank, size) } })
  const master = settings.style === 'era' // a Master of an era: the handicap from the gap to 9d
  /** The next game's size changed (the sheet, a game of another size started or opened): its handicap is proposed again. */
  const resize = (n: number) => { if (n !== nextSize) { setNextSize(n); propose({ size: n }) } }
  // Keep the position and setup choices while visiting the model manager from Play.
  const closeNets = () => setSheet(netsFrom.current === 'settings' ? 'settings' : netsFrom.current === 'game' ? 'game' : null)
  const closeAtelier = () => setSheet(atelierBack ? 'settings' : null)
  const enterSilence = () => { closeSheet(); setHeld(false); setSilent(true) }
  // Apprendre: one row per deck, then Progrès's sections; a new activity appends its own (see Panel above)
  const reachedStep = firstStepsProgress()
  const decks: DeckRow[] = [
    { key: 'guide', introductory: reachedStep < STEPS, disabled: workLocked, name: ui('Premiers gestes', 'First steps', 'Primeros pasos', 'Primeiros passos', '入门指引'),
      phrase: reachedStep ? t.learnHome.resume(lessonTitles(settings.lang)[reachedStep]) : ui('Six gestes et une partie guidée sur 9 × 9.',
        'Six steps and a guided game on 9 × 9.',
        'Seis lecciones y una partida guiada de 9 × 9.',
        'Seis lições e uma partida guiada em 9 × 9.', '六个入门步骤与一局 9×9 引导对弈。'),
      counts: null, off: workLocked ? (ui('Après la partie', 'After the game', 'Después de la partida', 'Após a partida', '对局结束后')) : reachedStep + ' / ' + STEPS,
      open: () => { if (!workLocked) { closeSheet(); ws.start('guide') } } },
    { key: 'exercises', hasHistory: ex.hasFind, name: isMobile ? t.decks.exercises : t.learnHome.exercises, phrase: t.deckPhrases.exercises, counts: ex.counts, off: canAnalyze ? undefined : t.tdOff.exercises,
      open: () => { closeSheet(); ex.start({}) } },
    { key: 'tsumego', hasHistory: ex.hasLife, name: isMobile ? t.tsDeck : t.learnHome.tsumego, phrase: t.tsPhrase, counts: ex.tsCounts, off: canAnalyze ? undefined : t.tdOff.exercises, open: () => { closeSheet(); ex.tsumego() } },
    // the counter's place shows the counting error, the same figure as Progrès
    { key: 'count', name: t.countDeck, phrase: !ct.available ? t.learnHome.learnCount : isMobile ? t.countPhrase : t.learnHome.reviewed, counts: null, off: ct.median === null ? undefined : t.countFigure(ct.median), open: () => { closeSheet(); setPanel('count') } },
    { key: 'capture', disabled: workLocked, name: captureName(), phrase: captureGoal(), counts: null,
      open: () => { if (!workLocked) { closeSheet(); ws.practice() } } },
    ...isMobile && !workLocked && !review && !panel && !game.ended && game.info.size <= 19 ? [{
      key: 'compare', name: ui('Comparer deux coups', 'Compare two moves', 'Comparar dos jugadas', 'Comparar duas jogadas', '对比两手棋'),
      phrase: ui('Essaye A et B sur la position actuelle.',
        'Try A and B from this position.',
        'Prueba A y B desde esta posición.',
        'Experimente A e B a partir desta posição.',
        '在当前局面尝试 A 和 B。'),
      counts: null, open: () => { closeSheet(); ws.start('compare') },
    }] : [],
    { key: 'joseki', name: t.decks.joseki, phrase: t.deckPhrases.joseki, counts: jt.counts ?? null, open: () => { closeSheet(); setPanel('joseki') } },
    { key: 'fuseki', name: t.decks.fuseki, phrase: t.deckPhrases.fuseki, counts: ft.counts ?? null, open: () => { closeSheet(); setPanel('fuseki') } },
    { key: 'classics', name: t.clDeck, phrase: t.clDeckPhrase, counts: null, off: canAnalyze ? cl.deckLine : t.tdOff.exercises, open: () => { closeSheet(); cl.openList() } },
  ]
  const progressSections: ProgressSection[] = [
    { key: 'rank', empty: !ranks.p.games.length, title: t.rankSection, body: <RankProgress ranks={ranks.p.games} follows={settings.autoAdjust} /> },
    ...ogs.me && !ogs.isGuest() ? [{ key: 'ogs', title: t.ogsRatingSection, body: <OgsRating /> }] : [],
    { key: 'where', empty: !ex.games.length, title: t.exWhere, side: ex.games.length ? t.exGames(ex.games.length) : '', body: <WhereLost games={ex.games} blocked={assistanceBlocked || !!review} work={p => { closeSheet(); ex.work(p, workOpening) }} /> },
    { key: 'count', empty: ct.median === null, title: t.countSection, body: <p className="say">{ct.median === null ? t.countNoneYet : t.countMedian(ct.median, ct.n)}</p> },
    { key: 'letter', title: t.letterSection, body: <MonthLetters played={ex.games} ranks={ranks.p.games} /> },
  ]
  // The finder only sees the branch being read. It never indexes a live opponent's moves or an exercise solution.
  const findLine = (): SearchLine | null => {
    if (workLocked) return null
    if (panel === 'study' && ws.navigable && ws.document) {
      const g = ws.document
      return g.moves.length ? { game: g, go: i => ws.browse(i - g.cursor) } : null
    }
    if (!canSeek || review && !browsing || countingOpen && !openedFiles.current.has(game)) return null
    return { game: shown, go: goTo }
  }
  const destinations = (): Destinations => {
    const general = () => { door('settings'); setSettingsPage('general') }
    const available: Destinations = {
      games: () => door('games'), game: () => door('game'), studio: () => door('atelier'),
      free: () => applyLook({ renderer: '3d', camera: 'contemplation' }),
      fixed: () => applyLook({ renderer: '3d', camera: 'study' }), flat: () => applyLook({ renderer: '2d' }),
      reset: renderer === '3d' ? resetCamera : undefined,
      silent: canRest ? () => setSilent(true) : undefined,
      layout: () => { general(); setSettingsTarget('layout') },
      settings: general, help: () => { door('settings'); setSettingsPage('help') },
      profile: () => { door('settings'); setSettingsPage('data'); setSettingsTarget('profile') },
      models: inTauri() ? () => door('nets') : undefined,
      updates: inTauri() ? () => { general(); setSettingsTarget('updates') } : undefined,
    }
    if (!workLocked && !review && !panel) {
      available.today = openLearn
      available.guide = () => ws.start('guide')
      available.capture = ws.practice
      available.journal = () => { storeTab('progress'); door('learn') }
    }
    if (!workLocked && !review && !ws.busy && (!panel || panel === 'study' || panel === 'compare')) {
      if (panel !== 'study') available.study = () => activity(1)
      if (panel !== 'compare') available.compare = () => activity(2)
      if (enabled.save) available.share = () => door('share')
    }
    return available
  }
  const openedFile = openedFiles.current.has(game)
  const readNotes = (!isMobile || reader) && !review && !assistanceBlocked && !countingNow && !online && !cands
    && (openedFile || shownEntry?.source === 'file' || shownEntry?.source === 'position')
  const recordData = readNotes && !tr.open && !silent && !bot && !shownOwn ? shown.nodes[shown.cursor].data : null
  const recordMarks = useMemo(() => recordData && hasMarkup(recordData) ? diagram(recordData, shown.info.size) : undefined, [recordData, shown.info.size])
  const reviewMoveNumberInfo = useMemo(() => {
    if (!browsing || !review || pvMarks || cands || reviewMoveNums === 'off' || silent) return null
    const res = boardMoveNumbersWithNotes(game, board, game.cursor, reviewMoveNums)
    return res.marks.length ? res : null
  }, [browsing, review, pvMarks, cands, reviewMoveNums, silent, game, board, game.cursor])
  const activeDiagram = useMemo(() => {
    if (recordMarks) return recordMarks
    if (!reviewMoveNumberInfo) return undefined
    return { points: [], links: [], numbers: reviewMoveNumberInfo.marks }
  }, [recordMarks, reviewMoveNumberInfo])
  const welcome = !workLocked && !review && !panel && !playingLocal && !result && !online && !bot && !clock &&
    !openedFile && !positions.current.has(game) && !isLocal(game) && !library.idOf(game) && !game.moves.length
  const setupGame = () => { netsFrom.current = 'game'; setSheet('game') }
  const desktopSetup = !isMobile && inTauri()
  const justPrepared = Object.values(progress).some(p => p.state === 'done')
  // Keep the local lesson, two-player and optional AI shortcuts on the empty board.
  const invitation = welcome && inTauri() && settings.opponent !== 'ogs' && (!canPlayAI || justPrepared)
  const startHere = invitation && <PlaySetup nets={nets} progress={progress} ready={canPlayAI}
    first={{
      lesson: reachedStep ? lessonTitles(settings.lang)[reachedStep] : null, learn: () => ws.start('guide'),
      // Partial files, repairs and custom models have their own precise remaining count in Networks.
      phoneBytes: isMobile && nets && !nets.installed.length && !nets.active ? HUMAN_BYTES + PHONE_NET_BYTES : undefined,
      local: e => { set('opponent', 'human'); openSheet('game')(e) },
    }}
    open={e => {
      opener.current = e.currentTarget
      set('opponent', 'ai')
      if (canPlayAI) setupGame()
      else { netsFrom.current = 'welcome'; setSheet('nets') }
    }} />
  const cta = settings.opponent === 'ai' && !canPlayAI && (
    inTauri() ? <PlaySetup nets={nets} progress={progress} ready={false}
      open={() => { netsFrom.current = 'game'; setSheet('nets') }} />
    : <div className="cta">
      {sheet !== 'game' && welcome && <button className="first-route" onClick={() => ws.start('guide')}>
        <Icon name="book" /><span><b>{ui('Premiers gestes', 'First steps', 'Primeros pasos', 'Primeiros passos', '入门指引')}</b>
          <small>{reachedStep ? t.learnHome.resume(lessonTitles(settings.lang)[reachedStep])
            : ui('Apprendre sur un 9 × 9 hors ligne',
              'Learn offline on a 9 × 9 board',
              'Aprende sin conexión en un tablero de 9 × 9',
              'Aprenda offline em um tabuleiro de 9 × 9', '在离线 9×9 棋盘上入门')}</small></span><Icon name="chevron-right" />
      </button>}
      <p>{t.aiOnlyInApp}</p>
    </div>
  )
  const fixedPosition = !isMobile && !!fromPos
  // Keep a failed study save beside its export button, out of the board caption.
  const dockWarning = useSyncExternalStore(subscribeSave, () => onlyPendingSave(DRAFT))
    && !isMobile && !panelHidden && !sheet && panel === 'study' && ws.open && !ws.choosing

  const doors = <nav className="doors">
                {([['game', 'play', 'plus', null], ['learn', 'learn', 'book', 'D'], ['games', 'games', 'library', 'B'], ['settings', 'settings', 'adjustments', null]] as const).map(([s, d, icon, key]) => {
                  const hint = d === 'settings' ? alert : doorHints[d], name = key && !isMobile ? `${t.doors[d]} (${key})` : t.doors[d], label = hint ? `${name} · ${hint}` : name
                  const on = sheet === s || s === 'settings' && sheet === 'atelier'
                  return <button key={d} className="door" onClick={on ? closeSheet : openSheet(s)} aria-label={label} title={label} aria-current={on || undefined}>
                    <Icon name={icon} /><span aria-hidden="true">{isMobile && settings.lang === 'pt'
                      ? d === 'games' ? 'Partidas' : d === 'settings' ? 'Ajustes' : t.doors[d] : t.doors[d]}</span>{hint && <i className="dot" />}</button>
                })}
              </nav>

  return (
    <>
      {isMac && <div className="titlebar" data-tauri-drag-region />}
      {/* phones: the tab bar (in the card) stays live over the sheets, so only the board and the card's body go inert */}
      {!dockWarning && <SaveWarning />}
      <main data-panel-left={!isMobile && panelLeft || undefined} className={`stage${reader ? comfort.zoom > 100 ? ' reading13 large-print' : ' reading13' : ''}${isMobile ? ' mobile' : ' desktop'}${silent ? ' silent' : ''}${previewing ? ' preview' : ''}`}
        inert={sheet !== null && !isMobile && !previewing} aria-hidden={previewing || undefined}
        onDoubleClick={() => { if (silent) setSilent(false) }}>
        <Goban
          view={view} framing={framing} panelLeft={panelLeft}
          mode={study.differences !== undefined && !previewing ? '2d' : renderer}
          options={{ camera: silent ? 'contemplation' : settings.camera, time: look.light, sunMinute: look.sunMinute, hemisphere: look.hemisphere, highContrast: settings.highContrast || comfort.contrast, decor, stones: study.differences !== undefined && !previewing ? drawing.stones : stonesOn, dof: settings.depthOfField, patina: heirloom, goban: settings.goban, wood: study.differences !== undefined && !previewing ? drawing.wood : woodOn }}
          thinking={thinking || ws.busy}
          // while the engine starts (OpenCL tuning loads the GPU) a slow verdict is not the hardware's: this session only
          onFallback={r => {
            if (isMobile || r === 'context-lost' || (r === 'slow' && (engineBusy || reading))) setSession2d(true)
            else set('renderer', '2d')
            setNote(d => isMobile ? d.mobileFallback : d.fellBack)
          }}
          state={{
            last: ghost || markedAt(activeDiagram, last?.vertex) ? null : last?.vertex ?? null, pending: ghost, toPlay, coords, sound,
            diagram: activeDiagram,
            interactive: removal ? !onlineInputLocked : countingNow ? !result : review ? lessonPlayable : !game.ended && !locked && humanTurn,
            // ② and ③: what changed hands, until the player explores
            ownership: countingNow ? null : review ? (m && !review.explored ? review.step === 'punish' ? m.lost : review.step === 'better' ? m.kept : null : null)
              : shownOwn?.data ?? null,
            counting: final ? { dead: countingNow!.dead, territory: final.territory }
              : removal ? { dead: ogs.deadOf(board.signMap, removal.removed), territory: board.signMap.map(r => r.map(() => 0 as Sign)) } : null, // OGS scores
            captures: { black: board.getCaptures(1), white: board.getCaptures(-1) }, // the 3D lids: prisoners taken by each
            lastCat: jm?.cat,
            // KataGo's line from the position before the judged move, in numbered ghost stones; the played move crossed
            ...(pvMarks && { last: null, marks: pvMarks }),
            ...coach.group && { chain: coach.group.stones },
            ...tr.board, signMap: visibleStones, surface: drawing.diagram,
            ...(reader && { interactive: false }),
            ...(study.active && { interactive: !!study.inspect, drawing: study.inspect ? 'SL' as const : undefined,
              inspectable: study.inspect ? 'select' as const : undefined, frame: study.frame, differences: study.differences }),
            ...(cands && { marks: cands.flatMap(c => c.v ? [{ v: c.v, label: c.label, tone: tone(c.loss) }] : []) }),
            ...((silent || previewing) && { interactive: false, inspectable: undefined, frameOnly: true }),
            ...(silent && isMobile && { onFrameTap: () => setSilent(false) }),
            ...(silent && { coords: false, last: null, marks: null, diagram: undefined, drawing: undefined, ownership: null, counting: null, pending: null, lastCat: null }),
          }}
          onPlay={v => {
            if (silent || previewing || room) return false
            if (study.active) { study.inspect?.(v); return false }
            return play(v)
          }}
          onBrowse={silent || previewing ? undefined : study.browse ? study.browse : ws.open && panel !== 'guide' ? ws.browse : canWheelBrowse ? direction => goTo(shown.cursor + direction) : undefined}
          inert={isMobile && sheet !== null && !previewing}
        >
          <p className="note" aria-live="polite" tabIndex={-1}>
            {mobileReplay ? <span className="mobile-replay">
              {links.filter(([id]) => id !== 'review').map(([id, label, act]) =>
                <button key={id} data-act={id} className="link" onClick={() => { refocus.current = id; act() }}>{label}</button>)}
            </span> : caption && message && <span key={message} title={tuned ? `${message} · ${tuned}` : message} className={message === cardLine ? 'res' : undefined}>
              {message === cardLine ? <>
                {/* the result as a score sheet: winner's stone, who and how, the AI's next level; read in that order. With a note, how it
                    ended gives way (the stone and the player cards still say it): two lines of words at most */}
                {res.winner !== 0 && <span className={`stone ${res.winner === 1 ? 'b' : 'w'}`} aria-hidden="true">{t.resultShort(re)}</span>}
                <span className="txt"><b>{t.ended(res.winner, res.how, res.points)}{said && <span className="said"> · {said}</span>}</b>{' '}
                  <small>{!said && res.winner !== 0 && t.endedHow(res.how, res.points)}</small></span>
                {aiMoved && <span className="chip">{t.aiLevel}{' '}<b>{bot && <i>{bot.rank} →</i>} {aiMoved}</b></span>}
              </> : message === catLine && jm ? <span className="txt cat-line"><CatIcon cat={jm.cat} size={20} /> <b style={{ color: catColor(jm.cat, skin) }}>{jmHead}</b><span className="why">{' · '}{jmWhy}</span></span>
              : <span className="txt">{message}{tuned && <span aria-hidden="true"> · {tuned}</span>}</span>}
              {!anLine && !inPanel && links.map(([id, label, act]) => <button key={id} data-act={id} className="link" onClick={() => { refocus.current = id; act() }}>
                {id === 'review' && message === cardLine && <Icon name="review" />}{label}</button>)}
            </span>}
          </p>
        </Goban>
        {isMobile && silent && <MobileReturn exit={() => setSilent(false)} />}
        {reader ? <Reader theme={settings.theme} timeline={timeline} tools={study.panel} nav={doors}
          expand={() => setExpanded(game)} gallery={openSheet('themes')} read={readClassic} open={() => void open()}
          coords={coords} toggle={toggleCoords} active={study.active} browse={study.browse} inert={sheet !== null} />
        : <aside className={`card${panelHidden ? ' off' : ''}`} inert={previewing}>
          <header className={isMobile ? "brand" : "brand desk-brand"}>
            {!panelHidden && <>
              <Seal />
              <h1>Masame</h1>
              {!isMobile && <button className="icon find-trigger" aria-label={findLabel} title={findLabel}
                aria-haspopup="dialog" aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
                onClick={e => { e.currentTarget.focus({ preventScroll: true }); openFinder() }}><Icon name="search" /></button>}
              {/* display: contents on the desktop; the tab bar on phones, where the open sheet's door is the current tab */}
              {doors}
            </>}
            {/* hidden card: only whose turn it is (breathing while the bot thinks), next to the toggle */}
            {panelHidden && playing && (
              <i className={`turn ${toPlay === 1 ? 'b' : 'w'}${thinking ? ' thinking' : ''}`} role="img" aria-label={t.color(toPlay)} />
            )}
            {!isMobile && <button className="icon panel-toggle" onClick={togglePanel} aria-expanded={!panelHidden} aria-controls="card"
              aria-label={panelHidden ? t.showPanel : t.hidePanel} title={`${panelHidden ? t.showPanel : t.hidePanel} (H)`}>
              <Icon name={panelHidden ? 'eye' : 'eye-off'} />
            </button>}
          </header>
          <div className="card-in" id="card" hidden={panelHidden} inert={isMobile && sheet !== null}>
            {!isMobile && <WorkspaceBar active={panel === 'study' ? 1 : panel === 'compare' || review || recap.reviewing ? 2 : panel ? 3 : 0}
              locked={workLocked || !!review} pick={activity} />}
            <div className="meta">
              {/* wraps only between its parts, never inside one */}
              <span>{boardCaption.split(' · ').map(x => x.replace(/ /g, '\u00a0')).join(' · ')}</span>
              <button className="icon sm theme-open" onClick={openSheet('themes')}
                aria-label={themeLabel()} title={themeLabel() + ' · ' + themeName(settings.theme)} aria-haspopup="dialog"><Icon name="view" /></button>
              {isMobile && <button className="mobile-look" onClick={openSheet('atelier')} aria-label={t.atelier + ' · ' + (ui('Vue du goban', 'Board view', 'Vista del tablero', 'Vista do tabuleiro', '棋盘视角'))} aria-haspopup="dialog">
                <Icon name="cube" />{renderer === '2d' ? '3D' : ui('Vue', 'View', 'Vista', 'Vista', '视角')}
              </button>}
              {isMobile && renderer === '3d' && settings.camera === 'contemplation' &&
                <button className="icon sm" onClick={resetCamera} aria-label={t.recentreCamera}><Icon name="recentre" /></button>}
              <button className="icon sm" onClick={openSheet('share')} aria-label={t.share} title={t.share}><Icon name="share" /></button>
              <button className="icon sm" aria-pressed={sound} onClick={() => setSound(v => !v)} aria-label={t.sound} title={`${t.sound} (M)`}>
                <Icon name={sound ? 'volume' : 'volume-off'} />
              </button>
              {/* A touch toggle stands in for holding A. */}
              {isMobile && !workMode && <button className="icon sm cands" aria-pressed={held} onClick={() => setHeld(v => !v)} aria-label={t.candidates} title={t.candidates}><Icon name="target" /></button>}
            </div>
            <div className={`body${!isMobile && !review && !bot && !clock && !online && !result && !countingNow && !recorded && !tr.open ? ' paired' : ''}`}>
              {readable && <button className="read-again" onClick={() => setExpanded(null)}>{readingLabel()}</button>}
              {studyGame && !panel && !cands && <Readout theme={settings.theme} game={studyGame} go={studyGo} />}
              {!panel && study.panel}
              {tr.body ?? <>{cands ? ( // while A is held, the candidates in place of the players (or the review)
                <ul className="jrows" aria-label={t.anFor(toPlay)}>
                  {cands.map((c, i) => <li key={i}><div className={`jrow an ${tone(c.loss)}`}><b>{c.v ? `${c.label} · ${gtp(c.v, size)}` : t.anPass}</b><span>{c.loss ? t.jLoss(c.loss) : t.jBest}</span><span /></div></li>)}
                </ul>
              ) : review ? (
                <section className="rv">
                  <div className="lab"><span>{browsing ? t.report : t.review}</span><span>{reading ? t.percent(review.pct) : ''}</span></div>
                  {!bot && !browsing && ( // the report judges both sides; whose moments the lessons take, chosen before
                    <div className="field">
                      <span>{t.reviewSide}</span>
                      <Seg label={t.reviewSide} value={review.side} options={[[1, t.black], [-1, t.white], [0, t.both]]} set={v => v !== review.side && startReview(v)} />
                    </div>
                  )}
                  {reading ? <>
                    <p className="estimate">{review.error ? t.reviewFailed(failureText(review.error)) : t.readingHelp}</p>
                    <ProgressBar label={t.reading} value={review.pct} />
                  </> : browsing && scores ? <>
                    {!course && jmWhy && <p className="say rv-why">{jmWhy}</p>}
                    {course ? <ReviewOverview history={timeline} samples={course} moments={review.moments!}
                      compareHere={!workLocked && !thinking && jm ? compareBefore : undefined}
                      moveNumberMode={reviewMoveNums}
                      moveNumberNotes={reviewMoveNumberInfo?.notes}
                      onCycleMoveNumbers={!isMobile ? () => setReviewMoveNums(nextMoveNumberMode) : undefined}
                      scores={scores} current={jm?.cat} next={nextOf} why={jmWhy || undefined} study={k => openMoment(k, 'try')} /> : <>
                      <CategoryTable scores={scores} current={jm?.cat} next={nextOf} />
                      {review.moments!.length > 0 ? <div className="field">
                        <span>{t.keyMoments}</span>
                        <Seg label={t.keyMoments} value={-1} options={review.moments!.map((_, i) => [i, String(i + 1)])} set={k => openMoment(k, 'try')} />
                      </div> : <p className="estimate">{t.noMoments(review.side)}</p>}
                    </>}
                  </> : m && <>
                    <p className="state">{t.moment(review.k + 1, review.moments!.length, game.moveNumber(m.at) + 1, m.loss)}</p>
                    {!workLocked && <button className="link lesson-compare" disabled={thinking} onClick={() => compareBefore(m.at)}>{ui('Comparer deux coups à ce moment', 'Compare two moves here', 'Comparar dos jugadas aquí', 'Comparar duas jogadas aqui', '对比此处的两种着法')}</button>}
                    {!isMobile && review.moments!.length > 3 ? (
                      <select className="course-choose" value={review.k} aria-label={t.moments}
                        onChange={e => openMoment(Number(e.target.value), 'try')}>
                        {review.moments!.map((moment, i) => <option value={i} key={moment.at}>
                          {t.move(game.moveNumber(moment.at) + 1)} · {t.color(moment.sign)}
                        </option>)}
                      </select>
                    ) : review.moments!.length > 1 && (
                      <Seg label={t.moments} value={review.k} options={review.moments!.map((moment, i) => [i,
                        isMobile ? String(i + 1) : t.move(game.moveNumber(moment.at) + 1)])} set={k => openMoment(k, 'try')} />
                    )}
                    <Seg label={t.lesson} value={review.step} options={[['try', t.steps.try], ['punish', t.steps.punish], ['better', t.steps.better]]}
                      set={step => openMoment(review.k, step)} />
                    <p className="quiet">{review.step === 'try' ? t.tryHelp(p, s, m.loss) : review.step === 'punish' ? t.punishHelp : t.betterHelp}</p>
                    <p className="quiet">{t.exKept(review.moments!.length)}</p>
                  </>}
                  {rankSide !== 0 && <div className="rv-rank" aria-live="polite">
                    {review.rank === undefined ? <p className="quiet">{t.rankReading(rankSide === mine ? 0 : rankSide)}</p> : review.rank && <>
                      <p className="estimate">{t.rankPlayed(rankSide === mine ? 0 : rankSide, rankName(review.rank.all))}</p>
                      {review.rank.phases.some(x => x !== null) && <p className="quiet">{phaseLine(review.rank.phases)}</p>}
                    </>}
                  </div>}
                </section>
              ) : ([1, -1] as const).map(c => {
                const n = board.getCaptures(c), sub = subOf(c)
                const rank = online ? online.players[c === 1 ? 'black' : 'white'].rank : bot && !bot.initiation && (c === bot.sign ? !bot.era && bot.rank : settings.myRank)
                return (
                  <div key={c} role="group" aria-label={t.color(c)}
                    className={`pc ${c === 1 ? 'b' : 'w'}${toPlay === c && playing ? ' on' : ''}${thinking && bot?.sign === c ? ' thinking' : ''}`}>
                    <div className="lbl"><span className="nm">{bot ? c === bot.sign ? bot.initiation ? initiation() : bot.era ? t.masterOf(bot.era) : t.ai : t.you : (shownEntry?.source === 'ai' && shownEntry.me ? c === shownEntry.me ? t.you : named(shownEntry, c === 1 ? shownEntry.black : shownEntry.white).name : c === 1 ? playerBlack : playerWhite) || t.color(c)}</span>{rank && <span className="rk">{rank}</span>}</div>
                    <div aria-live={countingOpen ? 'polite' : undefined}>
                      <div className="state" aria-live={online ? 'polite' : undefined}>{stateOf(c)}</div>
                      {online?.clock && !onlineInputLocked && !result ? <div className="sub"><Clock read={now => ogs.clockOf(online.clock!, c, now, ogs.drift(), online.pausedSince)}
                        period={online.tc?.system === 'byoyomi' ? online.tc.period_time : undefined} /></div>
                        : clock && !result && !sub ? <div className="sub"><Clock read={now => read(clock, c, now)} period={clock.spec.period / 1000} /></div>
                        : sub && <div className="sub">{sub}</div>}
                    </div>
                    <span className="cap" role="img" aria-label={t.captures(n)}>{n}</span>
                    <Watermark black={c === 1} />
                  </div>
                )
              })}
              {!review && !assistanceBlocked && !panel && bot?.initiation && !result && !countingNow &&
                <CoachOptions data={coach.data} update={coach.update} />}
              {!review && !assistanceBlocked && !panel && result && atEnd && recap.comment &&
                <div className="coach-detail" role="status">{recap.comment}</div>}
              {showRecap && !recapInDock && <button className="coach-recap" onClick={openRecap}>{report()}</button>}
              {inTauri() ? startHere : welcome && cta}
              {!course && <Timeline {...timeline} readNotes={readNotes} />}
              {inPanel && <div className="replay-actions">{links.filter(([id]) => id !== 'review').map(([id, label, act]) =>
                <button key={id} data-act={id} className="link" onClick={() => { refocus.current = id; act() }}>{label}</button>)}</div>}
              {settings.territory && !review && !assistanceBlocked && (
                <p className="estimate" aria-live="polite">
                  {!inTauri() || !canAnalyze ? t.territoryNeedsNet : shownOwn ? t.estimate(shownOwn.score) : t.estimating}
                </p>
              )}</>}
              {panel === 'study' && study.panel}
            </div>
            {dockWarning && <DraftWarning />}
            <div className="acts">
              {tr.acts ?? (review ? <>
                {review.branch && <button className="act" onClick={toReport} title="Esc"><Icon name="review" />{t.toReport}</button>}
                <button className="act" onClick={leaveReview} title={review.branch ? undefined : 'Esc'}><Icon name="arrow-back-up" />{t.backToGame}</button>
              </> : <>
                {(final || removal) && !result
                  ? <button className="act accent" disabled={!!removal && onlineInputLocked} onClick={removal ? () => send(() => ogs.acceptRemoved(removal.id, removal.removed)) : validate}><Icon name="hand-stop" />{t.validate}</button>
                  : <button className="act" onClick={() => play(null)} disabled={study.active || game.ended || locked || !humanTurn || !!online?.placing} title="P"><Icon name="hand-stop" />{t.pass}</button>}
                {online ? <button className="act" onClick={() => send(() => ogs.requestUndo(online.id, ogs.moveNumber(online)))} disabled={onlineInputLocked || !atEnd || !ogs.canRequestUndo(online)}
                  title={t.ogsUndoHelp}><Icon name="arrow-back-up" />{t.undo}</button>
                  : <button className="act" onClick={undo} disabled={study.active || assistanceBlocked || game.cursor === 0 || (!!bot && !!result)} title={shortcut('Z')}><Icon name="arrow-back-up" />{t.undo}</button>}
                {myGame ? myGame.pause?.player
                  ? <button key="resume" className="act" onClick={() => send(() => ogs.resumeGame(myGame.id))} disabled={onlineInputLocked || !ogs.canResume(myGame)}><Icon name="play" />{t.resume}</button>
                  : <button key="pause" className="act" onClick={() => send(() => ogs.pauseGame(myGame.id))} disabled={onlineInputLocked || !ogs.canPause(myGame)}
                    title={myGame.pausesLeft === undefined ? undefined : t.ogsPausesLeft(myGame.pausesLeft)}><Icon name="pause" />{t.ogsPause}</button>
                  : <button className="act" aria-pressed={settings.territory} onClick={() => set('territory', !settings.territory)} disabled={assistanceBlocked}
                    title={assistanceBlocked ? t.ogsUnavailable : 'T'}><Icon name="sun-low" />{t.territory}</button>}
                {recapInDock ? <button className="act accent coach-recap" aria-label={report()} onClick={openRecap}>
                  <Icon name="review" />{ui('Bilan', 'Recap', 'Resumen', 'Resumo', '复盘')}</button>
                  : reviewShown ? <button key="review" className={`act${result ? ' accent' : ''}`} onClick={() => startReview(mine)}
                  disabled={!canAnalyze} title={canAnalyze ? undefined : t.reviewNeedsNet}><Icon name="review" />{t.reviewGame}</button>
                  : (bot || online && online.me !== 0) && <button className="act" onClick={resign} disabled={!!result || onlineInputLocked}><Icon name="flag" />{cancellable ? t.ogsCancelGame : t.resign}</button>}
              </>)}
            </div>
            {!isMobile && <Camera look={look} apply={applyLook} reset={resetCamera} open={openSheet('atelier')} />}
          </div>
        </aside>}
      </main>

      {!isMobile && finding && !sheet && <Suspense fallback={null}>
        <QuickFind actions={destinations()} line={findLine()} close={() => setFinding(false)} />
      </Suspense>}
      {sheet === 'guided' && !assistanceBlocked && (
        <Sheet title={guided()} onClose={closeSheet} opener={opener.current}>
          <Suspense fallback={<p>{t.ogsLoading}</p>}><GuidedGame onFreePlay={startInitiation} /></Suspense>
        </Sheet>
      )}
      {room && <OnlineRoom server={room} close={() => { enterRoom(null); setSheet('game') }} surface={drawing} theme={settings.theme} panelLeft={panelLeft} chooseTheme={chooseTheme} />}
      {sheet === 'themes' && <Sheet title={themeLabel()} onClose={closeSheet} opener={opener.current}>
        {!workLocked && !panel && !review && <BookPicker read={readClassic} />}
        <ThemeGallery value={settings.theme} choose={chooseTheme} />
      </Sheet>}
      {sheet === 'game' && (
        <Sheet title={t.doors.play} onClose={closeSheet} opener={opener.current}
          focus={netsFrom.current === 'game' ? (canPlayAI ? '.opts > .seg [aria-checked=true]:enabled' : '[data-setup]') : undefined}>
          {!fromPos && <Servers locked={workLocked || !!review || thinking || !!panel && panel !== 'study'}
            enter={server => { setAuto(null); setHeld(false); setSheet(null); enterRoom(server) }} />}
          {!fromPos && <OfflineRoutes data={coach.data} update={coach.update} deck={ex.deck} blocked={assistanceBlocked || !!review} start={startInitiation} />}
          <section>
            <div className="lab"><span>{t.newGame}</span><span /></div>
            <div className="opts">
              <Seg label={t.size} value={nextSize} options={SIZES.map(n => [n, `${n}×${n}`])}
                set={resize} disabled={fixedPosition} title={fixedPosition ? t.edFrom : undefined} icon={isMobile ? undefined : size => <BoardPrint size={size} />} />
              <Seg label={t.opponent} value={settings.opponent} options={[['human', t.twoPlayers], ['ai', t.ai], ...isMobile ? [] : [['ogs', 'OGS'] as ['ogs', string]]]} set={v => set('opponent', v)} />
              {settings.opponent === 'ogs' ? (
                <OgsSection speed={settings.ogsSpeed} setSpeed={v => set('ogsSpeed', v)}
                  // correspondence: the search is listed in the sheet, and its start told by a notice
                  onFind={() => { if (settings.ogsSpeed === 'correspondence') send(() => void ogs.findMatch(nextSize as ogs.BoardSize, 'correspondence')); else { closeSheet(); find() } }}
                  onSignOut={signOut}
                  onChallenge={challengePlayer} onAccept={accept} onCancelChallenge={cancelSent} onWatch={id => { closeSheet(); resume(id) }} onOpenLink={openLink}
                  onSignedIn={() => { if (online && online.me === 0) follow(online.id) }} />
              ) : <>
              <RuleOptions rules={settings.localRules} komi={settings.localKomi}
                handicap={settings.opponent === 'ai' && !fromPos ? settings.handicap : 0}
                select={r => set('localRules', r)} adjust={k => set('localKomi', k)} />
              {settings.opponent === 'ai' && (canPlayAI ? <>
                <Seg label={t.yourColor} value={!fixedPosition && settings.handicap ? 'b' : settings.color} options={[['b', t.black], ['w', t.white], ['r', t.random]]} set={v => set('color', v)}
                  disabled={!fixedPosition && !!settings.handicap} title={!fixedPosition && settings.handicap ? t.handicapBlack : undefined} />
                {/* the style first: a Master of an era takes the AI level's place, and sets the handicap below */}
                <div className="field">
                  <span>{t.style}</span>
                  <Seg label={t.style} value={settings.style} options={[['level', t.styleLevel], ['era', t.styleEra]]} set={v => propose({ style: v })} />
                </div>
                {master ? <>
                  <Stepper label={t.era} value={String(settings.era)} step={d => set('era', stepEra(settings.era, -d))} names={[t.earlier, t.later]} />
                  <p className="say">{t.eraHelp}</p>
                </> : <Stepper label={t.aiLevel} value={settings.aiRank} step={d => propose({ aiRank: stepRank(settings.aiRank, d) })} />}
                {!fixedPosition && <Stepper label={t.handicap} value={t.handicapStones(settings.handicap)} step={d => set('handicap', stepHandicap(settings.handicap, -d))} names={[t.fewerStones, t.moreStones]} />}
                {!fixedPosition && settings.handicap > 0 && settings.handicap === proposeHandicap(settings.myRank, master ? MASTER_RANK : settings.aiRank, nextSize)
                  && <p className={master ? 'say' : 'quiet'}>{master ? t.eraHandicap(settings.handicap) : t.handicapProposed}</p>}
                <details className="more">
                  <summary>{t.aiSettings}</summary>
                  <Stepper label={t.myLevel} value={settings.myRank} step={d => { const v = stepRank(settings.myRank, d); propose({ myRank: v, aiRank: v }) }} />
                  <Switch label={t.autoAdjust} on={settings.autoAdjust} toggle={() => set('autoAdjust', !settings.autoAdjust)} title={t.autoAdjustHelp} />
                  <Switch label={t.thinkTime} on={settings.delay} toggle={() => set('delay', !settings.delay)} />
                  <Switch label={t.botResign} on={settings.botResign} toggle={() => set('botResign', !settings.botResign)} />
                  <Switch label={t.mentor} on={settings.mentor} toggle={() => set('mentor', !settings.mentor)} />
                  <p className="say">{t.mentorHelp}</p>
                </details>
              </> : <>
                {!desktopSetup && cta}
                {/* no AI to play without a network; the mentor still shows what it needs */}
                {(isMobile || !inTauri()) && !canAnalyze && <><Switch label={t.mentor} on={false} toggle={() => {}} disabled /><p className="say">{t.mentorNeedsNet}</p></>}
              </>)}
              <div className="field">
                <span>{t.clock}</span>
                <Seg label={t.clock} value={settings.clock} set={v => set('clock', v)} options={[['off', t.clockOff, t.clockNone],
                  ...Object.entries(CLOCKS).map(([k, c]) => [k, t.clockShort(c.main / 60_000, c.periods, c.period / 1000), t.clockLong(c.main / 60_000, c.periods, c.period / 1000)] as [ClockSetting, string, string])]} />
              </div>
              {desktopSetup && cta ? cta : <button className="btn accent" onClick={() => { closeSheet(); newGame(nextSize, fromPos ? { from: fromPos } : {}) }} title={shortcut('N')} disabled={settings.opponent === 'ai' && !canPlayAI}>{t.begin}</button>}
              </>}
            </div>
          </section>
          {fromPos ? <p className="say">{t.edFrom}</p>
            : <section><button className="share-row" onClick={() => { closeSheet(); ed.start() }} disabled={assistanceBlocked || !!review}><span>{t.edOpen}</span></button></section>}
        </Sheet>
      )}

      {previewing && (
        <Sheet preview title={t.atelier} onClose={closeAtelier} opener={opener.current}
          heading={isMobile ? restAllowed && <button className="mobile-silence" onClick={enterSilence}>
            {ui('Sans interface', 'Hide controls', 'Ocultar controles', 'Ocultar controles', '隐藏界面')}
          </button> : <button className="enter-silence" onClick={enterSilence} disabled={!restAllowed}
            title={restAllowed ? (ui('Échap ou double-clic pour revenir',
              'Escape or double-click to return',
              'Esc o doble clic para volver',
              'Esc ou clique duas vezes para voltar', '按 Esc 或双击返回')) :
              (ui('Disponible en dehors d’une partie active ou d’une étude',
                'Available outside an active game or study',
                'Disponible fuera de partidas activas o estudios',
                'Disponível fora de partidas em curso ou estudos', '仅在非对局/非研究状态下可用'))}>
            {ui('Sans interface', 'Hide controls', 'Ocultar controles', 'Ocultar controles', '隐藏界面')} <kbd>Q</kbd>
          </button>}>
          {isMobile && session2d && <p className="view-fallback" role="status">{t.mobileFallback}</p>}
          <Atelier look={look} apply={applyLook} previewSun={previewSun} reset={resetCamera} pose={cameraPose} locked={toEarn}
            autoDecor={inClassic ? autoClassic : autoGame}
            renew={heirloom > 0 ? () => keepStones({ ...stonesKept, renewedAt: stoneStats.finished }) : undefined}
            presets={comfort.presets ?? []} save={presets => setComfort(c => ({ ...c, presets }))} />
        </Sheet>
      )}

      {sheet === 'settings' && (
        <Sheet title={t.settings} onClose={closeSheet} opener={opener.current}
          focus={settingsTarget === 'updates' ? '.update-panel' : settingsTarget === 'profile' ? '.profile-panel summary'
            : settingsTarget === 'layout' ? '.panel-position [aria-checked=true]'
            : netsFrom.current === 'settings' ? '[data-nets]' : atelierBack ? '[data-studio]' : undefined}
          page={settingsPage}
          heading={!isMobile && <Seg label={t.settings} value={settingsPage} set={setSettingsPage}
            options={[['general', ui('Général', 'General', 'General', 'Geral', '常规')], ['data', ui('Moteur et profil', 'Engine and profile', 'Motor y perfil', 'Motor e perfil', '引擎与档案')], ['help', ui('Aide', 'Help', 'Ayuda', 'Ajuda', '帮助')]]} />}>
          {(isMobile || settingsPage === 'general') && <>
            <button className="theme-entry" onClick={openSheet('themes')}>
              <img alt="" src={'/assets/themes/miniatures/' + (settings.theme === 'auto' ? skin : settings.theme) + '.jpg'} />
              <span><b>{themeLabel()}</b><small>{themeName(settings.theme)}</small></span>
              <Icon name="chevron-right" />
            </button>
            <button className="studio-entry" onClick={openSheet('atelier')} data-studio>
              <img alt="" src={renderer === '3d' ? thumb('decor', decor) : thumb('stones', stonesOn)} />
              <span><b>{t.atelier}</b><small>{[renderer === '3d' ? t.decors[decor] : '2D', t.woods[woodOn], t.stoneSets[stonesOn]].join(' · ')}</small></span>
              <Icon name="chevron-right" />
            </button>
            {inTauri() && !isMobile && <UpdatePanel version={version} status={upd} check={() => checkUpdate(false)} install={installUpdate}
              automatic={settings.autoUpdate} toggle={() => set('autoUpdate', !settings.autoUpdate)} />}
            <section>
              <div className="lab"><span>{t.boardSection}</span><span /></div>
              <Switch label={t.coords} k="C" on={coords} toggle={toggleCoords} />
              <Switch label={t.sound} k="M" on={sound} toggle={() => setSound(v => !v)} />
              <div className="row" style={{ cursor: 'default', gap: 16 }}>
                <span>{t.autoplay} <kbd>{t.space}</kbd></span>
                <Seg label={t.autoplay} value={settings.autoplay} options={AUTOPLAY.map(s => [s, t.perMove(s)])} set={v => set('autoplay', v)} />
              </div>
              <Switch label={t.territory} k="T" on={settings.territory} toggle={() => set('territory', !settings.territory)}
                disabled={assistanceBlocked} title={assistanceBlocked ? t.ogsUnavailable : undefined} />
            </section>

            <section>
              <div className="lab"><span>{ui('Confort de lecture', 'Reading comfort', 'Lectura', 'Conforto de leitura', '阅读舒适度')}</span><span /></div>
              {!isMobile && <>
              <div className="row panel-position"><span>{ui('Panneau', 'Panel', 'Panel', 'Painel', '面板')}</span>
                <Seg label={ui('Position du panneau', 'Panel position', 'Posición del panel', 'Posição do painel', '面板位置')} value={left ? 'left' : 'right'}
                  options={[['left', ui('À gauche', 'Left', 'Izquierda', 'Esquerda', '左侧')], ['right', ui('À droite', 'Right', 'Derecha', 'Direita', '右侧')]]}
                  icon={side => <span aria-hidden="true" className={`panel-print ${side}`} />}
                  set={side => setComfort({ ...comfort, panelLeft: side === 'left' })} />
              </div>
              <div className="row"><span>{ui('Échelle', 'Scale', 'Escala', 'Escala', '缩放比例')}</span>
                <Seg label={ui('Échelle', 'Scale', 'Escala', 'Escala', '缩放比例')} value={comfort.zoom} options={[100, 110, 125, 150].map(v => [v, v + '%'])}
                  set={zoom => setComfort({ ...comfort, zoom })} />
              </div>
              </>}
              <Switch label={ui('Renforcer le contraste', 'Increase contrast', 'Aumentar el contraste', 'Aumentar o contraste', '增强对比度')} on={comfort.contrast} toggle={() => setComfort({ ...comfort, contrast: !comfort.contrast })} />
              <Switch label={ui('Réduire les animations', 'Reduce motion', 'Reducir el movimiento', 'Reduzir movimento', '减少动画效果')} on={comfort.still} toggle={() => setComfort({ ...comfort, still: !comfort.still })} />
            </section>
            {!isMobile && <section><StudioControls thinking={thinking || ws.busy} /></section>}
            <section>
              <div className="lab"><span>{t.appSection}</span><span /></div>
              {!isMac && !isMobile && inTauri() && <Switch label={t.fullscreen} k="F11" on={fullscreen} toggle={() => setFullscreen(!fullscreen)} />}
              <div className="field language-picker">
                <span>{t.language}</span>
                <Seg label={t.language} value={settings.lang} options={[['fr', 'Français'], ['en', 'English'], ['es', 'Español'], ['pt', 'Português'], ['zh', '简体中文'], ['ko', '한국어'], ['ja', '日本語'], ['it', 'Italiano'], ['de', 'Deutsch']]} set={v => { setLang(v); setSettings(s => ({ ...s, lang: v, langChosen: true })) }} />
              </div>
            </section>
          </>}
          {(isMobile || settingsPage === 'data') && <>
            <section>
              <div className="row" style={{ cursor: 'default' }}>
                <span>{t.engine}</span>
                <button className="link" data-nets onClick={() => { netsFrom.current = 'settings'; setSheet('nets') }}>{t.networksBtn}</button>
              </div>
              <p className={`engine${engine.state === 'error' ? ' err' : ''}`}>{engineLine}
                {engine.state === 'error' && engine.error.code === 'engine_crashed_at_start'
                  && <> · <button className="link" onClick={() => call('engine_start').catch(() => {})}>{t.retry}</button></>}</p>
              {inTauri() && <p className="engine" aria-live="polite">
                <button className="link" onClick={copyDiagnostics}>{t.copyDiagnostics}</button>
                {diag && <> · {diag(t)}</>}
              </p>}
              {ogs.me && !ogs.isGuest() && <p className="engine">
                {t.settingsOgs(ogs.me.username)} · <button className="link" onClick={async () => { if (await signOut()) ogs.logout().catch(e => setNote(d => failureText(e, d))) }}>{t.ogsSignOut}</button>
              </p>}
            </section>

            <ProfilePanel expanded={settingsTarget === 'profile'} unsaved={dirty}
              saveGame={!isMobile && !ws.open ? saveCurrentGame : undefined}
              blockedBy={assistanceBlocked ? 'online' : clock && !result ? 'timed' :
                review || thinking || panel || search ? 'analysis' : undefined} />
          </>}
          {!isMobile && settingsPage === 'help' && <><Help /><Shortcuts /></>}
        </Sheet>
      )}

      {sheet === 'learn' && (
        <LearnSheet onClose={closeSheet} opener={opener.current} games={() => setSheet('games')}
          offline={<OfflineRoutes data={coach.data} update={coach.update} deck={ex.deck} blocked={assistanceBlocked || !!review}
            learn={() => setSheet('guided')} start={startInitiation} train={ps => {
              setSheet(null); setHeld(false); setAuto(null); set('panelHidden', false); recap.train(ps)
            }} />}
          today={activities => <PracticePlan blocked={assistanceBlocked || !!review} canAnalyze={canAnalyze}
          deck={ex.deck} launch={keys => { setSheet(null); ex.start({ only: null, keys }) }} opening={opening === 'fuseki' ? practiseFuseki : practiseJoseki}
          count={() => { setSheet(null); setPanel('count') }} guidedCount={!ct.available}
          game={canPlayAI ? () => { setSheet(null); setPanel(null); void newGame(9, { rank: settings.myRank, handicap: 0, ritual: true }) } : undefined} ritual={td.body}>{activities}</PracticePlan>} decks={decks} blocked={assistanceBlocked || !!review} progress={progressSections} />
      )}
      {sheet === 'games' && (
        <GamesSheet onClose={closeSheet} opener={opener.current} onResume={id => { closeSheet(); resume(id) }}
          onDelete={deleteGame} previewBlocked={assistanceBlocked || !!search || !!challengeWait}
          file={openedFile && !workLocked && !review && !panel && !dirty && !online && !shownEntry
            ? { game, me: mine } : undefined}
          onOpen={(e, cursor) => {
            closeSheet()
            if (cursor === undefined && isLocal(game) && library.idOf(game) === e.id) return
            open(() => library.readQueued(e.id), false, { entry: e, cursor })
          }} onImport={() => { closeSheet(); open() }}
          onImportOgs={id => { closeSheet(); importGame(id) }} />
      )}
      {sheet === 'share' && <Suspense fallback={null}>
        <ShareSheet onClose={closeSheet} opener={opener.current} onSave={() => { closeSheet(); save() }} onPostcard={() => { closeSheet(); postcard() }}
          onKifu={() => setSheet('kifu')} ogsId={ws.open ? undefined : online?.id}
          record={exportGame} kind={ws.choosing ? 'draft' : ws.open ? panel === 'guide' ? 'lesson' : 'study'
            : tr.open || review?.branch ? 'background' : 'file'}
          position={{
            stones: visibleStones,
            turn: tr.board?.toPlay ?? (pvMarks ? game.moves[judgedAt].sign : toPlay),
            komi: boardInfo.komi, rules: boardInfo.rules,
            origin: ws.open ? ws.displayed : ct.open ? ct.origin : tr.open || ghost ? null : shown,
            blocked: assistanceBlocked || onlineInputLocked || protectedSource(exportGame) !== null,
          }} />
      </Suspense>}

      {sheet === 'kifu' && <Kifu game={exportGame} onClose={closeSheet}
        ranks={([1, -1] as const).map(c => exportGame.root.data[c === 1 ? 'BR' : 'WR']?.[0] || (!ws.open && bot?.sign === c ? bot.rank : '')) as [string, string]}
        source={exportGame.root.data.EV?.[0] || (ws.open ? 'Masame' : online ? `online-go.com/game/${online.id}` : bot ? t.kifuVsAi : 'Masame')} />}
      {cl.sheet}
      {!isMobile && inUpdate(upd) && <UpdateProgress phase={upd} />}
      {sheet === 'nets' && <Networks nets={nets} progress={progress} onClose={closeNets} onChanged={refreshNets} opener={opener.current}
        scanError={scanError} damaged={damaged} checkedModel={checkedModel}
        game={netsFrom.current === 'game' || netsFrom.current === 'welcome' ? { size: nextSize, configure: setupGame } : undefined} />}
    </>
  )
}
