import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { jsPDF } from 'jspdf'
import { checkSong } from '../server/validate.mjs'

// Vite loads the same TS and TSX modules as the editor without a live browser.
test('recorded scenes stay independent, can be recalled, edited and printed in song.step order',async t=>{
  const vite = await createServer({configFile:false,cacheDir:'node_modules/.vite-handoff-tests',
    optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false,watch:null}})
  t.after(()=>vite.close())
  const {newSong,record,loadCue,isDraft} = await vite.ssrLoadModule('/src/show.ts')
  const {drawPages} = await vite.ssrLoadModule('/src/export/pages.ts')
  const {isolate} = await vite.ssrLoadModule('/src/export/camera.tsx')
  const {rig} = await vite.ssrLoadModule('/src/fixtures.ts')
  const data = newSong()
  const original = structuredClone(data.draft.look)
  assert.deepEqual(isolate(data.draft),original)
  for(const family of ['halogen','par','wash']) {
    const group = isolate(data.draft,family)
    for(const f of rig) assert.equal(group[f.id].intensity, f.family===family ? original[f.id].intensity : 0)
  }
  assert.deepEqual(data.draft.look,original)
  data.note = 'Opening — Ana sings'
  const first = record(data,'',false)
  const updated = structuredClone(first)
  updated.draft.people[0].name='Miša'
  updated.draft.people[0].x=-1.5
  updated.draft.look.H1.intensity=73
  updated.note = 'Blue curtain'
  assert.equal(isDraft(updated),true)
  const next = record(updated,'',false)
  assert.equal(next.cues.length,2)
  assert.equal(next.cues[0].people[0].x,0)
  assert.equal(isDraft(next),false)
  assert.deepEqual(loadCue(next,next.cues[0]).draft,first.draft)
  const edited = record({...next,note:'Blue and green'},'',true)
  assert.equal(edited.cues.length,2)
  assert.equal(edited.current,next.current)
  assert.equal(edited.cues[1].note,'Blue and green')
  checkSong(edited)

  // Verify the actual PDF writer with an injected photo source. WebGL captures
  // are made by the browser in production; the layout uses their 2:1 aspect.
  const lines = []
  async function documentForTest() {
    const pdf = new jsPDF({unit:'pt',format:'a4',compress:true,putOnlyUsedFonts:true})
    const fonts = [['400Regular','normal'],['700Bold','bold']]
    for(const [variant,style] of fonts){
      const file = 'Inter_'+variant+'.ttf'
      const bytes = await readFile('node_modules/@expo-google-fonts/inter/'+variant+'/'+file)
      pdf.addFileToVFS(file,bytes.toString('base64'))
      pdf.addFont(file,'Inter',style)
    }
    const write = pdf.text.bind(pdf)
    pdf.text = (s,...params)=>{lines.push(s);return write(s,...params)}
    return pdf
  }
  const pdf = await documentForTest()
  const {selection} = await vite.ssrLoadModule('/src/export/selection.ts')
  const {exportPDF} = await vite.ssrLoadModule('/src/export/index.ts')
  assert.equal(typeof exportPDF,'function')
  const show={songs:[{id:'one',title:'Intro'},{id:'empty',title:'Interval'},{id:'three',title:'Opening'}]}
  const songs = new Map([['one',first],['empty',newSong()],['three',edited]])
  const full = selection(show,songs)
  const single = selection(show,songs,'three')
  assert.deepEqual(full.sheets.map(s=>s.number),[1,3])
  assert.deepEqual(full.skipped,['Interval'])
  assert.deepEqual(single.sheets,[full.sheets[1]])
  assert.throws(()=>selection(show,songs,'empty'),/Record/)

  const shots = []
  const image = {data:new Uint8ClampedArray([10,20,40,255,170,170,42,255]),width:2,height:1}
  await drawPages(pdf,'Test show',single.sheets,()=>{},
    async(cue,width,family)=>{shots.push([cue.id,family]);return image})
  assert.equal(pdf.getNumberOfPages(),2)
  assert.deepEqual(shots,edited.cues.flatMap(c=>[undefined,'halogen','par','wash'].map(f=>[c.id,f])))
  assert.ok(lines.some(s=>s.includes('3.2') && s.includes('Opening')))
  assert.ok(lines.some(s=>s.includes('Miša')))
  assert.ok(lines.some(s=>s.includes('Blue and green')))
  assert.equal(lines.filter(l=>l==='Unchanged').length,17)
  assert.equal(lines.filter(l=>l==='H1').length,2)
  assert.ok(lines.some(l=>l.includes('73%') && l.includes('→')))
  assert.ok(pdf.output('arraybuffer').byteLength>1000)
  const before = shots.length
  const allSongs = await documentForTest()
  await drawPages(allSongs,'Test show',full.sheets,()=>{},async(cue,width,family)=>{
    shots.push([cue.id,family])
    return image
  })
  assert.equal(shots.length-before,12)
  assert.equal(allSongs.getNumberOfPages(),3)
  assert.ok(allSongs.output('arraybuffer').byteLength>1000)
  assert.ok(lines.some(s=>s.includes('1.1') && s.includes('Intro')))
})
