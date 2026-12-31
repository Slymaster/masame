import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { BoardView, type BoardState } from '../board/BoardView'
import { t } from '../i18n'
import { call, gtp, inTauri } from '../katago'
import { Seg } from '../Seg'
import type { boardMaterials } from '../themes/appearance'
import { useKeyboardBoard } from '../workspace/keyboard'
import { applyMessage, legal, type Clock, type Command, type Lobby, type Match, type Message } from './game'
import { kgsText as msg, locale } from './labels'
import type { Vertex } from '../game'
import './room.css'

type Materials = ReturnType<typeof boardMaterials>
let serial = Date.now()
const close = (owner: number) => { if (owner) void call('kgs_close',{ owner }).catch(()=>{}) }
const post = (owner: number, command: Command) => call('kgs_play',{owner,command})

function timer(c: Clock | undefined, since: number, now: number) {
  if (!c || !Number.isFinite(c.time)) return ''
  const seconds = Math.max(0, Math.ceil(c.time - (c.running && !c.paused ? (now-since)/1000 : 0)))
  const extra = c.periodsLeft ? ' × ' + c.periodsLeft : c.stonesLeft ? ' / ' + c.stonesLeft : ''
  return Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0') + extra
}

function Players({ game }: { game: Match }) {
  const [now,tick] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(()=>tick(Date.now()), 500)
    return ()=>clearInterval(timer)
  },[])
  return <div className="kgs-seats">{(['black','white'] as const).map(color=>{
    const p = game.players[color], sign = color === 'black' ? 1 : -1
    return <div key={color}>
      <i className={color} aria-label={t.color(sign)} />
      <div><strong dir="auto">{p.name}</strong>{game.side === color && ' · ' + t.you}
        <small>{[p.rank, t.captures(game.board.getCaptures(sign))].filter(Boolean).join(' · ')}</small>
      </div>
      <time>{game.score === undefined && timer(game.clocks?.[color],game.since,now)}</time>
    </div>
  })}</div>
}

function Canvas({ game, surface, enabled, move }: {
  game: Match; surface: Materials; enabled:boolean; move:(v:Vertex)=>void
}) {
  const c = useRef<HTMLCanvasElement>(null), view = useRef<BoardView | null>(null)
  const ref = useRef(move)
  useLayoutEffect(()=>{ref.current=move})
  const signMap=game.board.signMap
  const raw:BoardState = {
    signMap,last:game.last, toPlay:game.side==='black'?1:-1,coords:true, interactive:enabled, sound:false,
    ownership:null, surface:surface.diagram,
    counting:game.scoring ? {
      dead:signMap.map((row,y)=>row.map((_,x)=>game.dead.some(p=>p[0]===x && p[1]===y))),
      territory:signMap.map(row=>row.map(()=>0 as const)),
    } : null,
  }
  const { a11y, state, announcement }=useKeyboardBoard(raw, move)
  useLayoutEffect(()=>{
    const el=c.current!, area=el.parentElement!
    const b=view.current=new BoardView(el,v=>{ref.current(v);return false})
    const fit=()=>b.resize(Math.max(1, Math.min(area.clientWidth,area.clientHeight)))
    const observer=new ResizeObserver(fit)
    observer.observe(area);fit()
    return ()=>{ observer.disconnect();b.destroy();view.current=null }
  },[])
  useLayoutEffect(()=>{
    const b=view.current!
    b.setWood(surface.wood);b.setStones(surface.stones);b.update(state)
  })
  return <div className="kgs-board"><canvas {...a11y} ref={c} aria-label={t.boardLabel(game.size)} />{announcement}</div>
}

export function KgsRoom({ surface }: {surface:Materials}) {
  const [state, render] = useState<Lobby>({})
  const [connecting,setConnecting] = useState(false)
  const [robot,setRobot]=useState('bot')
  const [rank,setRank]=useState('15k')
  const [ask,setAsk]=useState(false)
  const [waiting,setWaiting]=useState(false)
  const [warn,setWarn]=useState(false)
  const live=useRef<Lobby>({}), owner=useRef(0), pending=useRef<Command | null>(null)
  const timeout=useRef<number|undefined>(undefined)
  const commit=(next:Lobby)=>{live.current=next;render(next)}
  const finish=()=>{
    window.clearTimeout(timeout.current)
    pending.current=null;setWaiting(false)
  }
  const stop=(error?:Lobby['error'])=>{
    const id=owner.current;owner.current=0
    finish();close(id);setConnecting(false);setAsk(false);setWarn(false);commit({error})
  }
  useEffect(()=>()=>{
    window.clearTimeout(timeout.current)
    const id=owner.current;owner.current=0;close(id)
  },[])

  async function listen(id:number) {
    while (owner.current===id) {
      let events:Message[]
      try { events=await call<Message[]>('kgs_poll',{ owner:id }) }
      catch { if (id===owner.current) stop('offline');return }
      if (id!==owner.current) return
      let next=live.current
      try {
        for (const m of events) {
          if (m.type==='GAME_TIME_EXPIRED' && m.channelId && m.channelId===next.game?.id)
            void post(id,{kind:'time',game:m.channelId}).catch(()=>{if(owner.current===id)stop('offline')})
          const old = next.game
          next=applyMessage(next,m)
          if (next.error==='denied' || next.error==='offline') {stop(next.error);return}
          if (m.type==='LOGIN_SUCCESS') setConnecting(false)
          const p = pending.current
          if (!p) continue
          const matched=(p.kind==='match'||p.kind==='cancel') && (m.type==='AUTOMATCH_STATUS'||next.game)
          const updated=old && next.game && m.channelId===old.id && (
            old.moves!==next.game.moves || old.done!==next.game.done || old.accepted!==next.game.accepted ||
            next.game.score!==undefined || old.scoring!==next.game.scoring)
          if (matched || updated || m.type==='GAME_JOIN') {finish();setWarn(false)}
        }
        commit(next)
      } catch {stop('invalid');return}
    }
  }
  async function login(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (owner.current || !inTauri()) return
    const form=e.currentTarget
    const name=(form.elements.namedItem('account') as HTMLInputElement).value.trim()
    const input=form.elements.namedItem('secret') as HTMLInputElement
    if (!name || !input.value) return
    const id=owner.current=++serial
    setConnecting(true);commit({})
    const request=call('kgs_login',{owner:id,name,password:input.value,locale:locale()})
    input.value=''
    try {
      await request
      if (owner.current!==id) { close(id);return }
      void listen(id)
    } catch { if (owner.current===id) stop('offline') }
  }
  function send(command:Command) {
    const id=owner.current
    if(!id || pending.current) return
    pending.current=command;setWaiting(true);setWarn(false);setAsk(false)
    // An ambiguous delivery must never be replayed automatically.
    timeout.current=window.setTimeout(()=>{ if (owner.current===id && pending.current===command) setWarn(true) }, 13000)
    void post(id,command).catch((error:unknown)=>{
      if (owner.current!==id || pending.current!==command) return
      if((error as {code?:string})?.code==='kgs_invalid') {finish();setWarn(true)}
      else stop('offline')
    })
  }
  const g=state.game
  if (!state.me) return <form className="kgs-form" onSubmit={login} autoComplete="off">
    <h2>{msg('login')}</h2>
    <label>{msg('name')}<input name="account" required maxLength={32} autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={connecting}/></label>
    <label>{msg('password')}<input name="secret" type="password" required maxLength={512} autoComplete="off" disabled={connecting}/></label>
    <small>{msg('note')}</small>
    {state.error && <p role="alert">{msg(state.error)}</p>}
    <button className="primary" type="submit" disabled={!inTauri() || connecting}>{connecting?t.ogsLoading:msg('login')}</button>
    {connecting && <button type="button" onClick={()=>stop()}>{t.cancel}</button>}
  </form>
  const error = warn || state.error ? <p role="alert">{msg(state.error ?? 'invalid')}</p> : null
  if (!g) return <section className="kgs-form">
    <h2>{msg('free')}</h2><p>{t.ogsSignedIn(state.me)}</p>
    <Seg label={msg('free')} value={robot} set={setRobot} disabled={waiting || state.searching}
      options={[[ 'bot',msg('bot') ],['human',msg('player')]]} />
    <label>{msg('rank')}<select value={rank} onChange={e=>setRank(e.target.value)} disabled={waiting||state.searching}>
      {Array.from({length:30},(_,i)=><option key={i}>{i+1}k</option>)}</select></label>
    {state.searching && <p role="status">{msg('wait')}</p>}
    {error}
    <button className="primary" disabled={waiting} onClick={()=>send(state.searching?{kind:'cancel'}:{kind:'match',robot:robot==='bot',rank})}>
      {waiting ? msg('pending') : state.searching?t.cancel:t.ogsFind}
    </button>
    <button onClick={()=>stop()}>{t.ogsSignOut}</button>
  </section>
  const active = !waiting && !g.paused && g.score===undefined
  const move=(v:Vertex)=>{ if(active){const cmd=legal(g,v);if(cmd)send(cmd)} }
  const result=typeof g.score==='number' ? (g.score===0?'0':(g.score>0?'B+':'W+')+Math.abs(g.score)) : g.score
  return <div className="kgs-match">
    <Canvas game={g} surface={surface} enabled={active && (g.mayMove||g.scoring) && !ask} move={move} />
    <aside>
      <small>{msg('free')} · {g.size}×{g.size}</small>
      <Players game={g}/>
      <h2 role="status">{result ?? (g.paused?t.ogsPaused:waiting?msg('pending'):g.scoring?t.ogsCounting:g.mayMove?t.yourMove:t.ogsTheirTurn)}</h2>
      <p>{t.ogsMoveN(g.moves)}{g.last?' · '+gtp(g.last,g.size):g.moves?' · '+t.pass:''}</p>
      {error}
      {result!==undefined ? <button onClick={()=>commit({me:state.me,rank:state.rank})}>{t.ogsTabs.play}</button>
      : ask ? <>
        <p>{msg('resign')}</p>
        <button onClick={()=>setAsk(false)}>{t.cancel}</button>
        <button disabled={waiting} onClick={()=>send({kind:'resign',game:g.id})}>{t.resign}</button>
      </> : <>
        {g.scoring ? <>
          <p>{msg('mark')}</p>
          {g.blackScore!==undefined && g.whiteScore!==undefined && <p>{t.color(1)} {g.blackScore} · {t.color(-1)} {g.whiteScore}</p>}
          <button className="primary" disabled={!active||g.accepted} onClick={()=>send({kind:'score',game:g.id,done:g.done})}>{t.validate}</button>
        </> : <button className="primary" disabled={!active||!g.mayMove} onClick={()=>send({kind:'pass',game:g.id})}>{t.pass}</button>}
        <button disabled={waiting} onClick={()=>setAsk(true)}>{t.resign}</button>
      </>}
    </aside>
  </div>
}
