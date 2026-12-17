import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SqliteAdapter } from '../src/adapters/sqlite.mjs'
import { JsonAdapter } from '../src/adapters/json.mjs'
import { Engine } from '../src/engine.mjs'
import { Relay } from '../src/relay.mjs'

const pin='719264'
const prompt=voicePrompt=>({type:'prompt',last:true,voicePrompt})
const played=value=>({type:'info',name:'tokensPlayed',value})
const reference=message=>message.match(/Reference (\d+)/)[1]
const code=message=>message.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ','')
const keys=async (relay,input)=>{
  let answer
  for (const digit of input) answer=await relay.receive({type:'dtmf',digit})
  return answer
}

function desk(t, basename) {
  const dir=mkdtempSync(join(tmpdir(),'pourshift-voice-recovery-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return join(dir,basename)
}

function call(engine, options) {
  let compiled=0
  const relay=new Relay(engine,async source=>{
    ++compiled
    return source==='status' ? {type:'status'} : {type:'propose',site:'East',hour:13,source}
  }, options)
  return {relay, compiled:()=>compiled}
}

function loseAcknowledgement(engine) {
  const step=engine.step.bind(engine)
  engine.step=event=>step(event.type==='confirm' ? {...event,fault:'lostAck'} : event)
}

test('a disconnect after durable commit but before full receipt playback fences a write-capable redial',async t=>{
  const path=desk(t,'ledger.sqlite')
  const adapter=new SqliteAdapter(path)
  const first=call(new Engine({adapter,pin}))
  let ref
  try{
    await keys(first.relay,pin)
    const draft=await keys(first.relay,'#22')
    ref=reference(draft)
    await first.relay.receive(played(draft))
    const receipt=await keys(first.relay,code(draft))
    assert.match(receipt,/Verified.*East/)
    await first.relay.receive(played(receipt.slice(0,15)))
    assert.equal(adapter.voiceRecovery(),Number(ref))
  } finally {first.relay.close()}
  const reopened=new SqliteAdapter(path)
  const second=call(new Engine({adapter:reopened,pin}))
  try{
    assert.match(await keys(second.relay,pin),/unverified change first/)
    assert.match(await keys(second.relay,'#'),/unverified change first/)
    assert.match(await second.relay.receive(prompt('Move West to noon')),/unverified change first/)
    assert.equal(second.compiled(),0)
    const receipt=await keys(second.relay,'*'+ref+'#')
    assert.match(receipt,/Receipt for reference .*East/)
    assert.equal(reopened.voiceRecovery(),Number(ref))
    await second.relay.receive(played(receipt.slice(0,11)))
    await second.relay.receive({type:'interrupt'})
    await second.relay.receive(played(receipt))
    assert.equal(reopened.voiceRecovery(),Number(ref))
    const replay=await keys(second.relay,'*'+ref+'#')
    // A delayed callback for an identical lookup must not certify the later reading.
    await second.relay.receive(played(receipt))
    assert.equal(reopened.voiceRecovery(),Number(ref))
    await second.relay.receive(played(replay))
    assert.equal(reopened.voiceRecovery(),undefined)
    assert.match(await keys(second.relay,'#11'),/Move West/)
    assert.equal(reopened.read('East').version,2)
    assert.equal(reopened.read('West').version,1)
    assert.equal(reopened.receipt().revision,Number(ref))
  }finally{second.relay.close()}
})

test('an old receipt callback cannot finish a repeated lookup on the same signed text session in any locale',async t=>{
  for(const locale of ['en-US','es-US','vi-VN']){
    const adapter=new SqliteAdapter(':memory:')
    const engine=new Engine({adapter,pin})
    const {relay}=call(engine,{locale})
    t.after(()=>relay.close())
    await keys(relay,pin)
    const draft=await keys(relay,'#22')
    await relay.receive(played(draft))
    loseAcknowledgement(engine)
    await keys(relay,code(draft))
    await keys(relay,pin)
    const first=await keys(relay,'*1#')
    await relay.receive({type:'interrupt'})
    const next=await keys(relay,'*1#')
    await relay.receive(played(first))
    assert.equal(adapter.voiceRecovery(),1)
    await relay.receive(played(next.slice(0,-12)))
    assert.equal(adapter.voiceRecovery(),1)
    await relay.receive(played(next.slice(-12)))
    assert.equal(adapter.voiceRecovery(),undefined)
    assert.equal(adapter.receipt().revision,1)
  }
})

test('older voice authorization and later callers must perform exact recovery before a new draft', async t=>{
  const path=desk(t,'ledger.sqlite')
  const older=call(new Engine({path,pin}))
  const engine=new Engine({path,pin})
  const events=[]
  const first=call(engine,{observe:event=>events.push(event)})
  const prior=new Engine({path,pin})
  let priorRef
  try {
    prior.step({type:'auth',pin})
    const proposal=prior.step({type:'propose',site:'West',hour:12,source:'synthetic prior change'})
    priorRef=proposal.revision
    assert.equal(prior.step({type:'confirm',code:proposal.code}).status,'committed')
  } finally {
    prior.close()
  }
  try {
    await keys(older.relay,pin)
    await keys(first.relay,pin)
    const draft=await first.relay.receive(prompt('Move East to one PM'))
    const ref=reference(draft)
    await first.relay.receive(played(draft))
    loseAcknowledgement(engine)
    assert.match(await keys(first.relay,code(draft)),/PIN.*star.*reference.*pound/)
    assert.ok(events.some(event=>event.type==='unknown' && event.revision===Number(ref)))
    assert.equal(first.relay.authenticated,false)

    assert.match(await keys(older.relay,'*'),/PIN/)
    assert.equal(older.relay.authenticated,false)
    assert.match(await keys(older.relay,ref+'#'),/PIN/)
    await keys(older.relay,pin)
    assert.match(await keys(older.relay,'#'),/unverified change first/)
    assert.equal(await keys(older.relay,'12'),'')
    assert.equal(older.compiled(),0)
  } finally {
    first.relay.close()
    older.relay.close()
  }
  const reopened=new SqliteAdapter(path)
  const later=call(new Engine({adapter:reopened,pin}))
  try {
    const ref=String(reopened.voiceRecovery())
    assert.match(await keys(later.relay,'*'+ref+'#'),/PIN/)
    assert.match(await keys(later.relay,pin),/unverified change first/)
    assert.match(await later.relay.receive(prompt('status')),/unverified change first/)
    assert.match(await later.relay.receive(prompt('Move East to one PM')),/unverified change first/)
    assert.equal(later.compiled(),0)
    assert.match(await keys(later.relay,'*'+priorRef+'#'),/unverified change first/)
    assert.equal(reopened.voiceRecovery(),Number(ref))
    const receipt=await keys(later.relay,'*'+ref+'#')
    assert.match(receipt,/Receipt for reference .*East/)
    assert.equal(reopened.voiceRecovery(),Number(ref))
    await later.relay.receive(played(receipt))
    assert.equal(reopened.voiceRecovery(),undefined)
    assert.match(await keys(later.relay,'#13'),/Move West from noon to 2 PM/)
    assert.equal(reopened.receipt().revision,Number(ref))
    assert.equal(reopened.receipt(priorRef).site,'West')
    assert.equal(reopened.read('East').version,2)
    assert.equal(reopened.read('West').version,2)
  } finally {
    later.relay.close()
  }
})

test('unverified execution without a receipt remains blocked after the approval would expire', async t=>{
  const path=desk(t,'ledger.sqlite')
  let now=1_800_000_000_000
  const adapter=new SqliteAdapter(path)
  const first=call(new Engine({adapter,pin,now:()=>now}))
  let ref
  let persistedBeforeExecution
  try {
    adapter.execute=()=>{
      const independent=new SqliteAdapter(path)
      try {
        persistedBeforeExecution=independent.voiceRecovery()
      } finally {
        independent.close()
      }
      throw Error('Synthetic ambiguous outcome before receipt')
    }
    await keys(first.relay,pin)
    const draft=await keys(first.relay,'#22')
    ref=reference(draft)
    await first.relay.receive(played(draft))
    assert.match(await keys(first.relay,code(draft)),/PIN/)
    assert.equal(persistedBeforeExecution,Number(ref))
  } finally {
    first.relay.close()
  }
  now+=60001
  const reopened=new SqliteAdapter(path)
  const later=call(new Engine({adapter:reopened,pin,now:()=>now}))
  try {
    await keys(later.relay,pin)
    assert.match(await keys(later.relay,'*'+ref+'#'),/No verified receipt.*Contact dispatch/)
    assert.match(await keys(later.relay,'#'),/unverified change first/)
    assert.equal(reopened.receipt(),undefined)
    assert.equal(reopened.voiceRecovery(),Number(ref))
    assert.equal(reopened.read('East').version,1)
  } finally {
    later.relay.close()
  }
})

test('a known expired approval releases the voice gate without a receipt', async t=>{
  let now=1_800_000_000_000
  const adapter=new SqliteAdapter(':memory:')
  const {relay}=call(new Engine({adapter,pin,now:()=>now}))
  t.after(()=>relay.close())
  await keys(relay,pin)
  const draft=await keys(relay,'#22')
  await relay.receive(played(draft))
  now+=60000
  assert.match(await keys(relay,code(draft)),/no longer valid/)
  assert.equal(adapter.voiceRecovery(),undefined)
  assert.equal(adapter.receipt(),undefined)
  assert.match(await keys(relay,'#22'),/Move East/)
})

test('JSON recovery persists on disk and a lookup-only call can verify without proposing', async t=>{
  const path=desk(t,'ledger.json')
  const engine=new Engine({adapter:new JsonAdapter(path),pin})
  const first=call(engine)
  let ref
  try {
    await keys(first.relay,pin)
    const draft=await keys(first.relay,'#22')
    ref=reference(draft)
    await first.relay.receive(played(draft))
    loseAcknowledgement(engine)
    assert.match(await keys(first.relay,code(draft)),/PIN/)
  } finally {
    first.relay.close()
  }
  const reopened=new JsonAdapter(path)
  const later=call(new Engine({adapter:reopened,pin}),{lookupOnly:true})
  try {
    await keys(later.relay,pin)
    const receipt=await keys(later.relay,'*'+ref+'#')
    assert.match(receipt,/Receipt for reference .*East/)
    assert.equal(reopened.voiceRecovery(),Number(ref))
    await later.relay.receive(played(receipt))
    assert.equal(reopened.voiceRecovery(),undefined)
    assert.match(await keys(later.relay,'#'),/receipt lookup/)
    assert.match(await later.relay.receive(prompt('Move West to noon')),/receipt lookup/)
    assert.equal(later.compiled(),0)
    assert.equal(reopened.receipt().revision,Number(ref))
  } finally {
    later.relay.close()
  }
})
