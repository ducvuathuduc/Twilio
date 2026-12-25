import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createManagement} from '../harness/manage/server.mjs'
import {createSquad,interpretLocal} from '../harness/manage/routing.mjs'

async function setup(t) {
  const dir = mkdtempSync(join(tmpdir(),'yardline-settings-'))
  const file = join(dir,'settings.json')
  const token = randomBytes(32).toString('base64url')
  const squad = createSquad(file)
  const calls = []
  const provider = {
    listNumbers:()=>({numbers:[]}),
    listKeys:()=>({keys:[{sid:'unknown',canRevoke:true}]}),
    createKey:body=>{calls.push(body.friendlyName);return {key:{sid:'issued'},secret:'fixture-only'}},
    revokeKey:()=>{throw Error('fixture-only')}
  }
  const server=createManagement({token,squad,provider})
  await new Promise(done=>server.listen(0,done))
  t.after(()=>{server.close();rmSync(dir,{recursive:true,force:true})})
  const base = 'http://127.0.0.1:'+server.address().port
  const api=(path,body,headers={})=>fetch(base+path,{
    method:body?'POST':'GET',body:JSON.stringify(body),
    headers:{Authorization:'Bearer '+token,Origin:base,'Content-Type':'application/json',...headers}
  })
  return {base,api,file,squad,calls}
}

test('management requires separate credentials, exact origin, explicit routes and bounded JSON',async t=>{
  const {base,api,calls}=await setup(t)
  for (const path of ['/numbers','/keys','/session','/squad']) assert.equal((await fetch(base+path)).status,401)
  const key={friendlyName:'fixture'}
  assert.equal((await api('/create',key,{Origin:'https://unrelated.invalid'})).status,403)
  assert.equal((await api('/create',key,{'Content-Type':'text/plain'})).status,415)
  assert.equal((await api('/create',{name:'a'.repeat(1200)})).status,400)
  assert.equal((await api('/create')).status,404)
  assert.equal((await api('/create?sid=test',key)).status,404)
  assert.equal(calls.length,0)
  assert.equal((await (await api('/keys')).json()).keys[0].canRevoke,false)
  assert.equal((await api('/revoke',{sid:'unknown',confirm:'unknown'})).status,403)
  const created=await api('/create',key)
  assert.equal(created.headers.get('cache-control'),'no-store')
  assert.equal((await created.json()).secret,'fixture-only')
  assert.deepEqual(calls,['fixture'])
  for(const response of [await api('/session'),await api('/keys'),await api('/revoke',{sid:'x'})]){
    assert.doesNotMatch(await response.text(),/fixture-only/)
  }
})

test('revision-aware squad settings survive restart and test phrases exercise the dispatch relay',async t=>{
  const {api,file,squad}=await setup(t)
  const initial=await (await api('/squad')).json()
  for(const {text,agent} of initial.examples){
    assert.deepEqual(await (await api('/route',{text})).json(),{agent})
  }
  assert.equal((await api('/route',{text:'invented'})).status,409)
  const next={revision:initial.revision,voice:'Cathy',scheduleLookup:false,fastDirect:true}
  assert.equal((await api('/squad',{...next,voice:'unknown'})).status,409)
  assert.equal((await api('/squad',next)).status,200)
  assert.equal((await api('/squad',next)).status,409)
  assert.equal(createSquad(file).voice(),'Cathy')
  assert.equal(createSquad(file).fastDirect(),true)
  assert.equal(squad.lookupEnabled(),false)
  squad.observe('lookup')
  squad.observe('invalid')
  assert.deepEqual((await (await api('/squad')).json()).events.map(e=>e.agent),['lookup'])
})

test('optional direct English profile leaves the correction path and schema intact',async()=>{
  const sent=[]
  const options={apiKey:'fixture',request:async(_url,init)=>{
    sent.push(JSON.parse(init.body))
    return {ok:false}
  }}
  const text='Move East to one PM.'
  await interpretLocal(text,options,true)
  await interpretLocal(text,{...options,active:{site:'West',hour:12}},true)
  await interpretLocal(text,options,false)
  assert.deepEqual(sent.map(item=>item.model),['gpt-5.4-mini-2026-03-17','gpt-6.3-astra','gpt-6.3-astra'])
  assert.deepEqual(sent[0].text,sent[2].text)
  assert.equal(sent[0].store,false)
})

test('management lazy assets negotiate gzip without caching sessions or opening paths',async t=>{
  const {api,base}=await setup(t)
  const html=await (await fetch(base)).text()
  assert.match(html,/manage\.css/)
  assert.doesNotMatch(html,/staff\.css|assistants\.css|tools\.css/)
  const plain=await fetch(base+'/app.mjs',{headers:{'Accept-Encoding':'identity'}})
  const gzip=await fetch(base+'/app.mjs',{headers:{'Accept-Encoding':'gzip'}})
  assert.equal(gzip.headers.get('content-encoding'),'gzip')
  assert.equal(gzip.headers.get('vary'),'Accept-Encoding')
  assert.ok(+gzip.headers.get('content-length')<+plain.headers.get('content-length'))
  assert.equal(await gzip.text(),await plain.text())
  const session=await api('/session')
  assert.equal(session.headers.get('content-encoding'),null)
  assert.equal(session.headers.get('cache-control'),'no-store')
  assert.equal(session.headers.get('x-frame-options'),'DENY')
  assert.equal(session.headers.get('cross-origin-opener-policy'),'same-origin')
  assert.equal((await api('/constructor')).status,404)
  assert.equal((await api('/private.mjs')).status,404)
})
