import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { openShow } from '../server/store.mjs'
import { rig } from '../src/fixtures.ts'
import { initialLook } from '../src/lighting.ts'

function songData() {
  const draft = {look:initialLook(rig),blackout:false,people:[{id:'one',name:'Ana',x:0,z:0}],
    performer:true,haze:true,workLight:false}
  return {cues:[],draft,current:null,note:''}
}

test('simultaneous editors, expired leases, revisions, invitations and durable cues',t=>{
  const dir = mkdtempSync(join(tmpdir(),'stageform-'))
  let time = Date.now()
  const file = join(dir,'show.sqlite')
  const connect = ()=>openShow(file,{now:()=>time,hostToken:'organizer-only-test-string-32-characters'})
  let show = connect()
  t.after(()=>{show.close();rmSync(dir,{recursive:true,force:true})})
  const request = (cookie,method,path,body={})=>show.execute({cookie,method,path,body})
  const get = (cookie,url)=>request(cookie,'GET',url)
  const post = (cookie,url,body)=>request(cookie,'POST',url,body)
  const joinUser = (name,token)=>post('', '/join',{name,token}).cookie
  const refused = status=>err=>err.status===status
  assert.throws(()=>get('','/show'),refused(401))
  assert.throws(()=>joinUser('Extra','wrong'),refused(401))
  const host = joinUser('Host','organizer-only-test-string-32-characters')
  const {token} = get(host,'/invite')
  const ana = joinUser('Ana',token)
  const sam = joinUser('Sam',token)
  assert.throws(()=>get(ana,'/invite'),refused(403))
  const a = '/songs/'+post(ana,'/songs',{title:'Opening',data:songData()}).id
  const b = '/songs/'+post(sam,'/songs',{title:'Finale',data:songData()}).id
  const own = {tab:'first-tab-01'}, other = {tab:'second-tab-02'}
  const {revision,data} = post(ana,a+'/lock',own)
  assert.throws(()=>post(sam,a+'/lock',other),refused(409))
  assert.throws(()=>post(ana,a+'/lock',other),refused(409))
  assert.equal(get(sam,a).editor,'Ana')
  assert.equal(post(sam,b+'/lock',other).editor,'Sam')
  const cue = {...data.draft,id:'opening',thumbnail:'',note:'Začetek · on first beat'}
  data.cues.push(cue)
  data.current=cue.id
  data.draft=structuredClone(data.draft)
  data.draft.people[0].x=2
  data.draft.look.H1.intensity=0
  data.note='second chorus'
  const save = ()=>request(ana,'PUT',a,{...own,revision,data})
  const saved = save()
  assert.equal(saved.revision,revision+1)
  assert.throws(save,refused(409))
  const broken = structuredClone(data)
  delete broken.draft.look.H9
  assert.throws(()=>request(ana,'PUT',a,{...own,revision:saved.revision,data:broken}),refused(400))
  assert.deepEqual(get(sam,a).data,data)
  assert.throws(()=>request(sam,'PATCH',a,{archived:true}),refused(409))
  time+=61000
  post(sam,a+'/lock',other)
  assert.throws(()=>post(ana,a+'/lock',{...own,revision:saved.revision}),refused(409))
  assert.throws(()=>post(ana,a+'/release',own),refused(409))
  assert.throws(()=>request(ana,'PUT',a,{...own,revision:saved.revision,data}),refused(409))
  post(sam,a+'/release',other)
  request(ana,'PATCH',b,{direction:-1})
  assert.deepEqual(get(host,'/show').songs.map(s=>s.title),['Finale','Opening'])
  request(ana,'PATCH',b,{archived:true})
  assert.equal(get(host,'/show').archived.length,1)
  request(sam,'PATCH',b,{archived:false})
  show.close()
  show=connect()
  assert.deepEqual(get(host,a).data,data)
  post(host,'/invite')
  assert.throws(()=>get(sam,a),refused(401))
  assert.throws(()=>joinUser('New person',token),refused(401))
  assert.equal(get(host,'/show').songs.length,2)
})
