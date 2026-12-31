import { describe, expect, it } from 'vitest'
import { applyMessage, legal, type Message, type Lobby } from './game'

const players = { black:{ name:'North' },white:{name:'South',flags:'cr'} }
const lobby = applyMessage({}, {type:'LOGIN_SUCCESS',name:'North'})
const start:Message = {
  type:'GAME_JOIN',channelId:41,gameSummary:{size:9,gameType:'free',players},
  actions:[{action:'MOVE',user:players.black}], clocks:{black:{time:60,running:true}},
  sgfEvents:[{nodeId:0,type:'PROP_ADDED',prop:{name:'RULES',size:9}}],
}
const add=(state:Lobby,n:number,color:'white'|'black',x?:number,y?:number)=>applyMessage(state,{
  type:'GAME_UPDATE', channelId:41, sgfEvents:[
    {nodeId:n-1,type:'CHILD_ADDED',childNodeId:n},
    {nodeId:n,type:'PROP_ADDED',prop:{name:'MOVE',color,loc:x!==undefined && y!==undefined?{x,y}:'PASS'}},
    {nodeId:n,type:'ACTIVATED'},
  ],
})

describe('KGS JSON events on the native board',()=>{
  it('requires explicit membership, free games and a MOVE action',()=>{
    expect(applyMessage({},start).game).toBeUndefined()
    expect(applyMessage({me:'Elsewhere'},start).game).toBeUndefined()
    expect(applyMessage(lobby,{...start,gameSummary:{...start.gameSummary!,gameType:'ranked'}}).error).toBe('unsupported')
    const game=applyMessage(lobby,start,170).game!
    expect(game.since).toBe(170)
    expect(game.clocks?.black?.time).toBe(60)
    expect(legal(game,[2,2])).toEqual({kind:'stone',game:41,x:2,y:2})
    expect(game.board.isEmpty()).toBe(true)
    expect(legal({...game,mayMove:false},[2,2])).toBeNull()
    expect(legal({...game,paused:true},[2,2])).toBeNull()
  })
  it('rebuilds the authoritative game across captures, undo and a new branch',()=>{
    let s=applyMessage(lobby,start)
    s=add(s,1,'black',0,1)
    expect(s.game?.mayMove).toBe(false)
    s=add(s,2,'white',0,0)
    s=add(s,3,'black',1,0)
    expect(s.game?.board.get([0,0])).toBe(0)
    expect(s.game?.board.getCaptures(1)).toBe(1)
    s=applyMessage(s,{type:'GAME_UPDATE',channelId:41,sgfEvents:[{type:'ACTIVATED',nodeId:2}]})
    expect(s.game?.board.get([0,0])).toBe(-1)
    expect(s.game?.board.getCaptures(1)).toBe(0)
    s=applyMessage(s,{type:'GAME_UPDATE',channelId:41,sgfEvents:[
      {type:'CHILD_ADDED',nodeId:2,childNodeId:5},{type:'ACTIVATED',nodeId:5},
      {type:'PROP_GROUP_ADDED',nodeId:5,props:[{name:'MOVE',color:'black',loc:{x:2,y:2}}]},
    ]})
    expect(s.game?.last).toEqual([2,2])
    expect(s.game?.board.get([1,0])).toBe(0)
    expect(s.game?.moves).toBe(3)
  })
  it('handles two passes, living and dead marks and a numeric result of zero',()=>{
    let s=applyMessage(lobby,start)
    s=add(add(add(s,1,'black',3,5),2,'white'),3,'black')
    s=applyMessage(s,{type:'GAME_STATE',channelId:41,actions:[{action:'SCORE',user:'North'}],doneId:3})
    expect(legal(s.game!,[3,5])).toMatchObject({kind:'mark',alive:false})
    s=applyMessage(s,{type:'GAME_UPDATE',channelId:41,sgfEvents:[
      {type:'PROP_ADDED',nodeId:3,prop:{name:'DEAD',loc:{x:3,y:5}}}
    ]})
    expect(legal(s.game!,[3,5])).toMatchObject({kind:'mark',alive:true})
    expect(legal(s.game!,[1,1])).toBeNull()
    expect(s.game?.done).toBe(3)
    expect(applyMessage(s,{type:'GAME_OVER',channelId:42,score:10})).toBe(s)
    s=applyMessage(s,{type:'GAME_OVER',channelId:41,score:0})
    expect(s.game?.score).toBe(0)
    expect(legal(s.game!,[3,5])).toBeNull()
    expect(applyMessage(s,{type:'LOGOUT'}).game).toBeUndefined()
  })
  it('rejects out-of-bounds moves and corrupt trees',()=>{
    expect(()=>add(applyMessage(lobby,start),1,'black',9,0)).toThrow()
    expect(()=>applyMessage(lobby,{...start,sgfEvents:[{type:'CHILD_ADDED',nodeId:0,childNodeId:0}]})).toThrow()
    expect(applyMessage({error:'denied'},{type:'LOGOUT'}).error).toBe('denied')
  })
})
