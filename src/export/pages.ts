import type { jsPDF } from 'jspdf'
import { rig, type Family, type Fixture } from '../fixtures'
import { lightModel } from '../lighting'
import type { Cue } from '../show'
import type { ExportSong } from './index'
import { projectTarget, type photograph } from './camera'

const ink = '#172330'
const teal = '#00715e'
const slate = '#495a6e'
const groups: Family[] = ['halogen','par','wash']
const lights = groups.flatMap(group => rig.filter(f=>f.family===group))

function changes(f:Fixture, cue:Cue, previous?:Cue) {
  if(!previous) return 'Starting look'
  const a = previous.look[f.id]
  const b = cue.look[f.id]
  const delta:string[] = []
  if(a.intensity!==b.intensity) delta.push(a.intensity+'% → '+b.intensity+'%')
  if(a.color!==b.color) delta.push('color')
  if(a.pan!==b.pan || a.tilt!==b.tilt) delta.push('aim')
  if(a.zoom!==b.zoom) delta.push('zoom')
  if(cue.blackout!==previous.blackout) delta.push(cue.blackout?'muted':'restored')
  return delta.join(', ') || 'Unchanged'
}

export async function drawPages(pdf:jsPDF, title:string, songs:ExportSong[], progress:(s:string)=>void, shot:typeof photograph) {
  const width = pdf.internal.pageSize.getWidth()
  const margin = 30
  const area = width-2*margin
  const end = width-margin
  const count = songs.reduce((sum,s)=>sum+s.cues.length,0)
  let page = 0
  let step = 0
  function write(value:string,x:number,y:number,size=10,bold=false,color=ink,max=area) {
    pdf.setFont('Inter',bold?'bold':'normal').setFontSize(size).setTextColor(color)
    let line = value.replace(/[\r\n\t]/g,' ')
    if(pdf.getTextWidth(line)>max) {
      while(line.length && pdf.getTextWidth(line+'…')>max) line=line.slice(0,-1)
      line+='…'
    }
    pdf.text(line,x,y)
  }
  function pageStart(kind:string, heading:string) {
    if(page++) pdf.addPage()
    pdf.setFillColor(ink).rect(0,0,width,66,'F')
    write(title,margin,21,10,true,'#7df1d5',area-150)
    write(kind, end-143,21,10,true,'#c7d7e5',145)
    write(heading,margin,49,17,true,'#ffffff')
    pdf.setDrawColor('#ccd4dc').line(margin,805,end,805)
    write('Stageform   /   Visual estimates · Positions from the audience in relative stage units',margin,822,8,false,slate)
    write(String(page),end-18,822,8,true)
  }
  function section(s:string,y:number) { write(s,margin,y,11,true,teal) }
  function plan(cue:Cue) {
    const x = 393, y = 114, w = end-x, h = w/2
    write('Stage plan',x,98,10,true)
    pdf.setFillColor('#edf1f5').rect(x,y,w,h,'F')
    pdf.setLineWidth(2).setDrawColor(slate).line(x,y,end,y)
    pdf.setLineWidth(.5).setDrawColor('#adb8c6').line(x+w/2,y,x+w/2,y+h)
    pdf.line(x,y+h/2,end,y+h/2)
    if(cue.performer) cue.people.forEach((p,i)=>{
      const left = x + w*(.5+p.x/12)
      const top = y + h*(.5+p.z/6)
      pdf.setFillColor(teal).circle(left,top,6,'F')
      write(String(i+1),left-(i>=9?4:2),top+2.6,7,true,'#ffffff')
    })
    write('Audience',x+w/2-21,y+h+12,8,false,slate)
  }
  function position(n:number) {
    return n===0 ? '0' : (n>0?'+':'')+n.toFixed(1)
  }

  for(const [i,song] of songs.entries()) {
    const number = song.number ?? i+1
    for(const [j,cue] of song.cues.entries()) {
      progress('Rendering cue '+(++step)+' of '+count+'…')
      const previous = song.cues[j-1]
      const heading = number+'.'+(j+1)+'   '+song.title
      pageStart('CUE SHEET    /    '+(j+1)+' of '+song.cues.length,heading)
      section('Full stage  /  audience view',87)
      const flags = [cue.blackout && 'BLACKOUT',cue.workLight && 'WORK LIGHT',!cue.haze && 'HAZE OFF'].filter(Boolean)
      if(flags.length) write(flags.join('  ·  '),210,87,9,true,'#a03522')
      pdf.addImage(await shot(cue,1100),'JPEG',margin,96,350,175)
      plan(cue)
      write('X  – left / + right',393,224,8,false,slate)
      write('Z  – back / + front',393,236,8,false,slate)
      write(cue.performer ? cue.people.length+' performers' : 'Performers hidden',393,257,10,true)
      const groupWidth = (area-16)/3
      for(const [k,family] of groups.entries()) {
        const x = margin+k*(groupWidth+8)
        write(['Halogens only','LED PARs only','Jet Wash only'][k],x,290,9,true,ink)
        pdf.addImage(await shot(cue,560,family),'JPEG',x,297,groupWidth,groupWidth/2)
        if(family==='wash') {
          for (const f of rig.filter(f=>f.family===family)) {
            const light = lightModel(f,cue.look[f.id],cue.blackout)
            if(!light.power) continue
            const {u,v} = projectTarget(light.target)
            const a = x+u*groupWidth, b = 297+v*groupWidth/2
            pdf.setDrawColor('#ffffff').setLineWidth(.85).circle(a,b,3)
            write(f.mount.x<0?'L':'R',a+(f.mount.x<0?-11:5),b+3,8,true,'#ffffff')
          }
        }
      }
      section('Stage directions',405)
      pdf.setFont('Inter','normal').setFontSize(10)
      const lines:string[] = pdf.splitTextToSize(cue.note || 'No note recorded.',area)
      lines.slice(0,4).forEach((line,k)=>write(line,margin,420+k*12))
      const names = cue.people.map((p,k)=>(k+1)+'. '+(p.name || 'Performer '+(k+1))+'    X '+position(p.x)+'   Z '+position(p.z))
      section('Positions',476)
      names.slice(0,4).forEach((name,k)=>write(name,margin+(k%2)*271,490+Math.floor(k/2)*12,9,false,ink,264))
      if(!names.length) write('Empty stage',margin,490)
      if(names.length>4 || lines.length>4) write('Continues on next page',end-117,476,9,true,slate)
      section('Fixture settings',522)
      const cols = [34,104,161,233,381,420]
      pdf.setFillColor(ink).rect(margin,530,area,16,'F')
      ;['Fixture','Level','Color','Target / pan & tilt','Zoom','Change'].forEach((s,k)=>write(s,cols[k],541,8,true,'#ffffff'))
      lights.forEach((f,k)=>{
        const setting = cue.look[f.id]
        const y = 558+13*k
        const delta = changes(f,cue,previous)
        const changed = !!previous && delta!=='Unchanged'
        if(changed || k%2===0) pdf.setFillColor(changed?'#e1f6ef':'#eff3f6').rect(margin,y-9.7,area,13,'F')
        const aim = f.family==='wash' ? 'P '+setting.pan+'%  T '+setting.tilt+'%  ·  '+(setting.tilt<50?'Curtain':'Deck') : f.placement.split('·').pop()?.trim() || ''
        const fields = [f.id, setting.intensity+'%',setting.color.toUpperCase(),aim, f.family==='wash'?setting.zoom+'°':'—',delta]
        fields.forEach((field,n)=>write(field,cols[n]+(n===2?12:0),y,8.1,n===0 || changed && n===5,
          n===5 ? changed ? teal : slate : ink,(cols[n+1]??end)-cols[n]-4))
        pdf.setFillColor(setting.color).setDrawColor('#8892a4').setLineWidth(.35).rect(cols[2],y-7,8,8,'FD')
      })
      write('Levels are stored values. Blackout mutes all outputs. Pan / tilt use pad percentages. H7 & H12 face the audience.',margin,798,8,false,slate)
      const extra = [...lines.slice(4),...names.slice(4)]
      for(let offset=0;offset<extra.length;offset+=43) {
        pageStart('CONTINUED',heading)
        section('Stage directions and positions continued',96)
        extra.slice(offset,offset+43).forEach((line,k)=>write(line,margin,120+k*15,10))
      }
    }
  }
  const total = pdf.getNumberOfPages()
  for(let n=1;n<=total;n++) {
    pdf.setPage(n)
    write('/ '+total,end-4,822,8,false,slate,31)
  }
}
