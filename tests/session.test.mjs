import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createApi} from '../server/api.mjs'

test('session cookies protect the running order and an invitation can be replaced',async t=>{
  const directory = mkdtempSync(join(tmpdir(),'show-api-'))
  const hostToken = 'test-fixture-'.repeat(4)
  const api = createApi({directory,hostToken})
  const server = createServer((req,res)=>api(req,res,()=>res.writeHead(404).end()))
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve))
    api.close()
    rmSync(directory,{recursive:true,force:true})
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const url = 'http://127.0.0.1:'+server.address().port
  const get=(route,cookie='')=>fetch(url+'/api/'+route,{headers:{cookie}})
  const post=(route,body,cookie='',origin=url)=>fetch(url+'/api/'+route,{
    method:'POST',headers:{'Content-Type':'application/json',origin,cookie},body:JSON.stringify(body),
  })
  assert.equal((await get('show')).status,401)
  assert.equal((await post('join',{name:'Host',token:hostToken},'','https://other.invalid')).status,403)
  const response = await post('join',{name:'Host',token:hostToken})
  assert.equal(response.status,200)
  const header = response.headers.get('set-cookie')
  assert.match(header,/HttpOnly/)
  assert.match(header,/SameSite=Strict/)
  const cookie = header.split(';')[0]
  assert.equal((await get('session',cookie).then(r=>r.json())).session.host,true)
  const {token} = await get('invite',cookie).then(r=>r.json())
  const guest = await post('join',{name:'Singer',token})
  assert.equal(guest.status,200)
  const ticket = guest.headers.get('set-cookie').split(';')[0]
  assert.equal((await get('show',ticket)).status,200)
  assert.equal((await get('invite',ticket)).status,403)
  assert.equal((await post('invite',{},cookie)).status,200)
  assert.equal((await get('show',ticket)).status,401)
  assert.equal((await post('join',{name:'Singer',token})).status,401)
  assert.equal((await post('logout',{},cookie)).status,200)
  assert.equal((await get('show',cookie)).status,401)
})
