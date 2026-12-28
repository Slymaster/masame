import { ui } from '../i18n/ui'
import { lazy, Suspense, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import type { Game, GameNode } from '../game'
import { t } from '../i18n'
import { Icon } from '../Icon'
import { ChooseVariation } from './ChooseVariation'
import { gtp } from '../katago'
import { BRANCHES, branchPreview, nearestFork, visitSample } from './variations'
import type { Surface } from './CompareBoards'
import './variationMap.css'

const BranchReader = lazy(() => import('./BranchReader'))

type Props = { game: Game; surface: Surface; navigate: (op: (g: Game) => void) => void }

function Stone({ node }: { node: GameNode }) {
  const m = node.move
  return <i className={'vm-stone ' + (!m || m.setup ? 'position' : m.sign === 1 ? 'black' : 'white')} aria-hidden="true" />
}

/** Arrows explore the diagram without changing the goban. Enter or Space
 * selects a position. Outside the diagram the game's shortcuts stay active. */
function moveFocus(e: KeyboardEvent<HTMLDivElement>) {
  const button = e.target
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !(button instanceof HTMLButtonElement)) return
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
  if (!step) return
  e.preventDefault()
  const rows = Array.from(e.currentTarget.querySelectorAll('.vm-row'), row => Array.from(row.querySelectorAll('button')))
  const y = rows.findIndex(row => row.includes(button))
  const row = rows[y + step[1]]
  if (!row || y < 0) return
  const x = rows[y].indexOf(button) + step[0]
  row[Math.max(0, Math.min(x, row.length - 1))].focus()
}

export function VariationMap({ game, surface, navigate }: Props) {
  const [preview, show] = useState<GameNode | null>(null)
  const opener = useRef<HTMLButtonElement>(null), returnToOpener = useRef(false)
  const [page, setPage] = useState<{ key: string; first: number } | null>(null)
  const map = useRef<HTMLElement>(null), refocus = useRef(false)
  useLayoutEffect(() => {
    if (returnToOpener.current) {
      returnToOpener.current = false
      opener.current?.focus({ preventScroll: true })
    } else if (refocus.current) {
      refocus.current = false
      const el = map.current
      ;(el?.querySelector<HTMLButtonElement>('[aria-current]') ?? el?.querySelector<HTMLButtonElement>('.vm-anchor'))?.focus()
    }
  })
  const fork = nearestFork(game)
  useLayoutEffect(() => { if (preview && preview !== fork?.node) show(null) }, [preview, fork?.node])
  if (!fork) return null
  const key = [fork.at, fork.selected, game.cursor, fork.node.children.length].join('/')
  const total = fork.node.children.length
  const first = page?.key === key ? page.first : Math.floor(fork.selected / BRANCHES) * BRANCHES
  const end = Math.min(first + BRANCHES, total)
  const current = game.nodes[game.cursor]
  const atFork = fork.number ? t.move(fork.number) : ui('Début', 'Start', 'Inicio', 'Início', '开局')
  const jump = ui('Aller à la bifurcation', 'Go to fork', 'Ir a la bifurcación', 'Ir para a bifurcação', '跳转到分支点')
  const go = (event: MouseEvent, op: (g: Game) => void) => {
    refocus.current = event.detail === 0
    setPage(null)
    navigate(op)
  }
  const count = total + (ui(' variantes', ' variations', ' variantes', ' variantes', ' 个变化'))
  const view = ui('Voir deux variantes côte à côte', 'View two variations side by side', 'Ver dos variantes en paralelo', 'Ver duas variantes lado a lado', '并排对比两个变化')
  const close = () => { returnToOpener.current = true; show(null) }
  return <section className="variation-map" ref={map} aria-label={ui('Arbre des variantes', 'Variation tree', 'Árbol de variantes', 'Árvore de variantes', '变化树')}>
    <div className="vm-heading">
      <button className="vm-anchor" aria-current={fork.node === current ? 'step' : undefined}
        aria-label={jump + ' · ' + atFork} title={jump} onClick={e => go(e, g => g.goTo(fork.at))}>
        <Stone node={fork.node} />{atFork}
      </button>
      <button className="vm-pair" ref={opener} title={view} aria-label={count + ' · ' + view}
        aria-haspopup="dialog" onClick={() => show(fork.node)}><Icon name="eye" />{count}</button>
      {!game.onMain && <button className="vm-main" onClick={e => go(e, g => g.mainLine())}>{t.mainLine}</button>}
    </div>
    {preview === fork.node && <Suspense fallback={<p role="status">{ui('Ouverture des variantes…', 'Opening variations…', 'Abriendo variantes…', 'Abrindo variantes…', '正在打开变化…')}</p>}>
      <BranchReader game={game} fork={fork} surface={surface} other={fork.selected >= first && fork.selected < end ? fork.selected : first} close={close}
        open={op => { show(null); setPage(null); refocus.current = true; navigate(op) }} />
    </Suspense>}
    <div onKeyDown={moveFocus}>
      {fork.node.children.slice(first, end).map((_, i) => {
        const index = first + i, chosen = index === fork.selected
        const samples = branchPreview(game, fork, index)
        const focus = chosen ? Math.max(0, samples.findIndex(s => s.node === current)) : 0
        const branch = t.variation(index + 1, total)
        return <div key={index} className="vm-row" role="group" aria-label={branch} data-chosen={chosen || undefined}>
          {samples.map((sample, col) => {
            const { node, number } = sample
            const move = node.move!
            const label = move.setup ? 'Pos.' : move.vertex ? gtp(move.vertex, game.info.size) : (ui('Passe', 'Pass', 'Pasar', 'Passar', '停一手'))
            const desc = move.setup ? (ui('Position SGF', 'SGF position', 'Posición SGF', 'Posição SGF', 'SGF 局面')) : t.move(number) + ' · ' + t.color(move.sign) + ' ' + label
            const split = node.children.length > 1
            const next = samples[col + 1]
            const title = branch + ' · ' + desc + (split ? (ui(' · Bifurcation', ' · Fork', ' · Bifurcación', ' · Bifurcação', ' · 分支点')) : '')
            return <div key={sample.at} className="vm-cell" data-gap={next?.gap || undefined}>
              <button title={title} aria-label={title} aria-current={current === node ? 'step' : undefined}
                tabIndex={col === focus ? 0 : -1} onClick={e => go(e, g => visitSample(g, fork, index, sample))}>
                <Stone node={node} />{label}
                {!next && node.children.length > 0 && <svg viewBox="0 0 12 16" aria-hidden="true">
                  {split ? <path d="M1 8h2c4 0 2-5 8-5M3 8c4 0 2 5 8 5" /> : <path d="M1 8h10" strokeDasharray="1 3" />}
                </svg>}
              </button>
            </div>
          })}
        </div>
      })}
    </div>
    {total > BRANCHES && <div className="vm-pages">
      <button disabled={!first} aria-label={ui('Variantes précédentes', 'Previous variations', 'Variantes anteriores', 'Variantes anteriores', '上一页变化')}
        onClick={() => setPage({ key, first: first - BRANCHES })}><Icon name="chevron-left" /></button>
      <ChooseVariation fork={fork} size={game.info.size} surface={surface} current={fork.selected}
        initialStep={game.cursor - fork.at - 1}
        label={ui('Chercher une variante', 'Find a variation', 'Buscar una variante', 'Buscar uma variante', '搜索变化')}
        onChoose={({ index, hit, nodes }) => {
          refocus.current = true
          setPage(null)
          navigate(g => visitSample(g, fork, index, { at: fork.at + 1 + hit, node: nodes[hit] }))
        }}>
        <Icon name="search" /><span aria-live="polite">{first + 1}–{end} / {total}</span>
      </ChooseVariation>
      <button disabled={end === total} aria-label={ui('Variantes suivantes', 'Next variations', 'Variantes siguientes', 'Próximas variantes', '下一页变化')}
        onClick={() => setPage({ key, first: end })}><Icon name="chevron-right" /></button>
    </div>}
  </section>
}
