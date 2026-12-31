import type { Geom } from '../board/BoardView'

type Ctx = CanvasRenderingContext2D
const surfaces = {
  indigo:{base:'#142947',line:'#7495b5',edge:'#9dbdd9',black:'#07101f',white:'#e8f4ff',mark:'#66edff',muted:'#a7c7e5',font:'"IBM Plex Mono"'},
  washi:{base:'#f5edd9',line:'#44382b',edge:'#332616',black:'#201c16',white:'#fcf8eb',mark:'#ab2818',muted:'#513923',font:'"EB Garamond"'},
  brume:{base:'#e9eff4',line:'#707f8c',edge:'#445363',black:'#1b2532',white:'#ffffff',mark:'#0047db',muted:'#374657',font:'Archivo'},
  prune:{base:'#f0b9ad',line:'#95525b',edge:'#733447',black:'#462439',white:'#fff3db',mark:'#a52a51',muted:'#61213f',font:'"Nunito Sans"'}
}
const circle = (c: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient | null, edge?: string, width = 1) => {
  c.beginPath();c.arc(x,y,r,0,Math.PI*2)
  if(fill){c.fillStyle=fill;c.fill()}
  if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke()}
}
function wash(c: Ctx, x: number, y: number, r: number, colors: string[]){
  const grad=c.createRadialGradient(x-r*.32,y-r*.4,0,x,y,r)
  colors.forEach((k,i)=>grad.addColorStop(i/(colors.length-1),k))
  return grad
}

export type Surface = keyof typeof surfaces
export function paper(c: Ctx, {cell,bx,bw}: Geom, theme: Surface) {
  const p = surfaces[theme], tech=theme==='indigo', soft=theme==='prune', paper=theme==='washi'
  c.beginPath();c.roundRect(bx,bx,bw,bw,soft?cell*.7:tech?3:0)
  c.fillStyle=p.base;c.fill()
  if(tech||soft){c.strokeStyle=tech?'#5577a0':'#ffdac3';c.lineWidth=soft?3:1;c.stroke()}
  if(paper){
    c.lineWidth=1;c.strokeStyle='#655444';c.strokeRect(bx+.4,bx+.4,bw-.8,bw-.8)
    c.strokeRect(bx+3,bx+3,bw-6,bw-6)
  }
}
export function lines(c: Ctx, {cell, P, N: n, font, labelOff}: Geom, theme: Surface, show: boolean, hoshi: number[][]) {
  const p = surfaces[theme], paper=theme==='washi', start=P[0],end=P[n-1]
  const line=Math.max(.7,Math.min(1.15,cell*.032))
  c.strokeStyle=p.line;c.lineWidth=line
  c.beginPath()
  for(let i=0;i<n;i++){
    c.moveTo(start,P[i]);c.lineTo(end,P[i]);c.moveTo(P[i],start);c.lineTo(P[i],end)
  }
  c.stroke()
  c.strokeStyle=p.edge;c.lineWidth=paper?line*1.8:line*1.3;c.strokeRect(start,start,end-start,end-start)
  for(const [x,y] of hoshi) circle(c,P[x],P[y],Math.max(2,cell*.085),p.edge)
  if(show){
    c.fillStyle=p.muted;c.font='500 '+(font*(paper?1.11:1))+'px '+p.font;c.textAlign='center';c.textBaseline='middle'
    for(let i=0;i<n;i++)for(const a of [start-labelOff,end+labelOff]){
      c.fillText('ABCDEFGHJKLMNOPQRSTUVWXYZ'[i],P[i],a);c.fillText(String(n-i),a,P[i])
    }
  }
}
export function piece(c: Ctx, theme: Surface, [X,Y]: [number,number], cell: number, sign: number) {
    const p = surfaces[theme], tech=theme==='indigo', soft=theme==='prune', paper=theme==='washi'
    const r=cell*(soft?.456:tech?.442:paper?.481:.454),black=sign===1
    if(soft){
      circle(c,X,Y+r*.1,r,black?'#32162d':'#a05658')
      circle(c,X,Y,r,wash(c,X,Y,r,black?['#744364','#4c2542','#3e1931']:['#fffbf3','#fff1d9','#f6cda6']),'#522636',r*.068)
      c.beginPath();c.ellipse(X-r*.38,Y-r*.49,r*.205,r*.092,-.5,0,Math.PI*2)
      c.fillStyle=black?'#a87691':'#ffffff';c.fill()
    }else if(tech){
      circle(c,X,Y,r,black?p.black:p.white,black?'#85a2c4':'#ffffff',Math.max(1,cell*.037))
      if(black)circle(c,X,Y,r*.8,null,'#1c3552',1)
    }else if(paper){
      circle(c,X,Y,r,black?p.black:p.white,p.black,Math.max(1,cell*.041))
    }else{
      circle(c,X,Y+r*.055,r,'#31466223')
      circle(c,X,Y,r,black?p.black:p.white,black?'#172436':'#687a8c',Math.max(.65,cell*.022))
    }
  }

export function lastPoint(c: Ctx, theme: Surface, x: number, y: number, cell: number, sign: number) {
    const p = surfaces[theme], tech=theme==='indigo', soft=theme==='prune', paper=theme==='washi', a=sign===1
    if(paper)circle(c,x,y,cell*.155,a?'#fff9ed':p.mark)
    else if(soft){
      const r=cell*.21;c.beginPath()
      for(let i=0;i<8;i++){const t=i*Math.PI/4,k=i%2?r*.45:r;c.lineTo(x+Math.cos(t)*k,y+Math.sin(t)*k)}
      c.closePath();c.fillStyle=a?'#ffddb4':p.mark;c.fill()
    }else{
      const col=tech?(a?p.mark:'#174674'):a?'#d3eaff':p.mark
      if(tech)circle(c,x,y,cell*.5,null,p.mark,cell*.073)
      circle(c,x,y,cell*.15,col)
    }
  }

export function bowl(cv: HTMLCanvasElement, sign: number, count: number){
  if(cv.dataset.captures===String(count))return
  cv.dataset.captures=String(count)
  const c=cv.getContext('2d')!,x=190,y=175
  c.clearRect(0,0,380,365)
  c.save();c.shadowColor='#080200b3';c.shadowBlur=20;c.shadowOffsetY=13
  circle(c,x,y,149,'#372016')
  c.restore()
  const varnish=c.createLinearGradient(45,30,335,320)
  ;['#482016','#9d5030','#461c0e','#281008','#6b341a','#1d1009'].forEach((col,i)=>varnish.addColorStop(i/5,col))
  circle(c,x,y,149,varnish,'#daab67',2)
  for(let r=129;r<149;r+=2.7)circle(c,x,y,r,null,r%3>1?'#ffca8a2b':'#35120880',1.1)
  circle(c,x,y,126,wash(c,x+36,y+44,176,['#28140d','#190b09','#0d0705']),'#e8c57a',2.6)
  const seats=[[0,0],[-51,45],[62,28],[14,-66],[-65,-30],[12,72],[78,-40],[-25,-90],[-84,14],[-20,23],[33,2],[-46,-43],[33,59],[4,-42],[-49,52],[70,-20]]
  for(let i=0;i<Math.min(count,seats.length);i++){
    const [dx,dy]=seats[i],a=x+dx,b=y+dy
    c.save();c.shadowColor='#080400ca';c.shadowBlur=9;c.shadowOffsetY=5
    circle(c,a,b,31,wash(c,a,b,31,sign===1?['#747274','#2e2b2f','#100e10']:['#fffdf1','#f8f0da','#c8b79e']))
    c.restore()
  }
}
