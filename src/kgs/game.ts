// Server-authoritative KGS game. No local move is applied until the SGF event
// arrives. Keeping the parent links allows a server undo to reactivate a node.
import GoBoard, { type Sign, type Vertex } from '@sabaki/go-board'

export interface Clock { time: number; running?: boolean; paused?: boolean; periodsLeft?: number; stonesLeft?: number }
export interface User { name: string; flags?: string; rank?: string }
export type Color = 'black' | 'white'
type Coord = { x: number; y: number }
type Prop = { name: string; loc?: Coord | 'PASS'; color?: Color | 'empty'; size?: number; komi?: number }
type Event = { type: string; nodeId: number; childNodeId?: number; prop?: Prop; props?: Prop[] }
interface Node { parent?: number; props: Prop[] }
type Tree = { active?: number; nodes: Map<number, Node> }
interface Summary { gameType: string; size: number; players: Record<Color, User>; channelId?: number; score?: string | number }
export interface Message {
  type: string; channelId?: number; name?: string; rank?: string; enabled?: boolean
  game?: Summary; gameSummary?: Summary; sgfEvents?: Event[]
  actions?: Array<{ user: User | string; action: string }>
  clocks?: Partial<Record<Color, Clock>>; doneId?: number; blackDoneSent?: boolean; whiteDoneSent?: boolean
  whiteScore?: number; blackScore?: number; paused?: boolean; adjourned?: boolean
  prepType?: string; score?: number | string; over?: boolean
}
export type Command = { kind: 'match'; robot: boolean; rank: string } | {kind:'cancel'}
  | {kind: 'stone'; game:number; x:number; y:number} | {kind:'mark'; game:number; x:number; y:number; alive:boolean}
  | {kind:'pass'|'resign'|'time'|'join'; game:number} | {kind:'score'; game:number; done:number}

function validId(v: unknown): v is number { return Number.isSafeInteger(v) && Number(v) >= 0 }
function coord(p: Prop, size: number): Vertex | null {
  const l = p.loc
  if (l === 'PASS' && p.name === 'MOVE') return null
  if (!l || l === 'PASS' || !validId(l.x) || !validId(l.y) || l.x >= size || l.y >= size) throw Error('kgs_location')
  return [l.x, l.y]
}

function receive(tree: Tree, events: Event[]): Tree {
  const nodes = new Map(tree.nodes)
  let active = tree.active
  for (const e of events) {
    const id = e.nodeId
    if (!validId(id)) throw Error('kgs_node')
    active ??= id
    const prev = nodes.get(id) ?? { props: [] }
    let props = prev.props
    if (e.type === 'CHILD_ADDED') {
      if (!validId(e.childNodeId) || e.childNodeId === id) throw Error('kgs_child')
      const child = nodes.get(e.childNodeId)
      nodes.set(e.childNodeId, { parent:id, props:child?.props ?? [] })
    } else if (e.type === 'ACTIVATED') active = id
    else if (e.type.startsWith('PROP_')) {
      for (const p of e.props ?? (e.prop ? [e.prop] : [])) {
        if (!['RULES', 'ADDSTONE', 'MOVE', 'SETWHOSEMOVE', 'DEAD', 'TERRITORY'].includes(p.name)) continue
        props = props.filter(old => old.name !== p.name || (!['MOVE','RULES','SETWHOSEMOVE'].includes(p.name)
          && JSON.stringify(old.loc) !== JSON.stringify(p.loc)))
        if (!e.type.endsWith('REMOVED')) props = [...props, p]
      }
    }
    nodes.set(id, { parent:prev.parent, props })
  }
  if (nodes.size > 8192) throw Error('kgs_tree')
  return { nodes, active }
}

function position(size: number, tree: Tree) {
  if (![9,13,19].includes(size)) throw Error('kgs_size')
  let board = GoBoard.fromDimensions(size), moves = 0, last: Vertex | null = null
  let who: Color = 'black'
  let cursor = tree.active
  const line: Node[] = [], dead: Vertex[] = []
  while (cursor !== undefined) {
    const node = tree.nodes.get(cursor)
    if (!node || line.length >= tree.nodes.size) throw Error('kgs_parent')
    line.push(node)
    cursor = node.parent
  }
  for (const node of line.reverse()) for (const p of node.props) {
    const sign = p.color === 'black' ? 1 : p.color === 'white' ? -1 : 0
    if (p.name === 'RULES' && p.size && p.size !== size) throw Error('kgs_size')
    if (p.name === 'ADDSTONE') board.set(coord(p,size)!,sign)
    if (p.name === 'SETWHOSEMOVE' && sign) who = sign === 1 ? 'black' : 'white'
    if (p.name === 'MOVE') {
      if (!sign) throw Error('kgs_color')
      last = coord(p, size)
      if (last) board = board.makeMove(sign,last,{preventOverwrite:true})
      else board = new GoBoard(board.signMap.map(r=>[...r])).setCaptures(1,board.getCaptures(1)).setCaptures(-1,board.getCaptures(-1))
      who = sign === 1 ? 'white' : 'black'
      moves++
    }
    if (p.name === 'DEAD') dead.push(coord(p,size)!)
  }
  return {board, last, moves, who, dead}
}

export interface Match extends ReturnType<typeof position> {
  id: number; size: number; side: Color; players: Record<Color,User>; tree: Tree
  mayMove: boolean; scoring: boolean; paused: boolean; done: number; accepted: boolean
  clocks?: Message['clocks']; since: number; score?: string | number
  blackScore?: number; whiteScore?: number
}
export interface Lobby {
  me?: string; rank?: string; searching?: boolean; game?: Match
  offer?: Summary; error?: 'denied'|'offline'|'unsupported'|'invalid'
}

function myColor(g: Summary, me: string) {
  return (['black','white'] as const).find(k=>g.players?.[k]?.name?.toLowerCase() === me.toLowerCase())
}

export function applyMessage(state: Lobby, m: Message, now = Date.now()): Lobby {
  if (m.type === 'LOGIN_FAILED') return { error:'denied' }
  if (m.type === 'LOGOUT') return { error:state.error ?? 'offline' }
  if (m.type === 'LOGIN_SUCCESS' && m.name) return { me:m.name, rank:m.rank }
  const me = state.me
  if (!me) return state
  if (m.type === 'AUTOMATCH_STATUS') return { ...state, searching:!!m.enabled && !state.game }
  if (m.type === 'GAME_NOTIFY' && m.game && myColor(m.game, me)) return { ...state, offer:m.game }
  let g = state.game
  if (m.type === 'GAME_JOIN') {
    const summary = m.gameSummary ?? state.offer
    if (!summary || !validId(m.channelId) || !m.channelId) return state
    const side = myColor(summary, me)
    if (!side) return state
    if (summary.gameType !== 'free' || ![9,13,19].includes(summary.size) || !summary.players.black || !summary.players.white)
      return { ...state, searching:false, error:'unsupported' }
    const tree: Tree = { nodes:new Map() }
    g = { id:m.channelId, players:summary.players, side, size:summary.size, tree,
      ...position(summary.size,tree), mayMove:false, scoring:false, paused:false, done:0,
      accepted:false, since:now, score:summary.score }
  }
  if (!g || m.channelId !== g.id) return state
  if (m.type === 'UNJOIN') return { me,rank:state.rank }
  const next = { ...g }
  if (m.sgfEvents?.length) {
    next.tree = receive(g.tree, m.sgfEvents)
    Object.assign(next, position(g.size,next.tree))
    if (next.moves !== g.moves) next.mayMove = false
  }
  if (m.type === 'GAME_STATE' || m.type === 'GAME_JOIN' || m.actions) {
    const actions = (m.actions ?? []).filter(a => (typeof a.user === 'string' ? a.user : a.user?.name)?.toLowerCase() === me.toLowerCase())
    next.mayMove = actions.some(a=>a.action === 'MOVE')
    next.scoring = actions.some(a=>a.action === 'SCORE')
    next.done = m.doneId ?? 0
    next.accepted = !!(next.side === 'black' ? m.blackDoneSent : m.whiteDoneSent)
    next.paused = !!(m.paused || m.adjourned)
    next.blackScore = m.blackScore
    next.whiteScore = m.whiteScore
  }
  if (m.type === 'GAME_PREP_STATUS') next.paused = m.prepType !== 'END'
  if (m.clocks) { next.since = now; next.clocks = m.clocks }
  if (m.score !== undefined || m.type === 'GAME_OVER' || m.over) {
    next.score = m.score ?? 'UNKNOWN'
    next.scoring = next.mayMove = false
  }
  return { me, rank:state.rank, game:next }
}

export function legal(g: Match, v: Vertex): Command | null {
  if (g.score !== undefined || g.paused || !g.board.has(v)) return null
  const [x,y] = v
  if (g.scoring) return g.board.get(v) ? {kind:'mark',game:g.id,x,y,alive:g.dead.some(p=>p[0]===x && p[1]===y)} : null
  if (!g.mayMove || g.board.get(v)) return null
  const sign: Sign = g.side === 'black' ? 1 : -1
  const move = g.board.analyzeMove(sign, v)
  return move.suicide || move.ko || move.overwrite ? null : {kind:'stone',game:g.id,x,y}
}
