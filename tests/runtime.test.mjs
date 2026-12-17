import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Engine } from '../src/engine.mjs'
import { Relay, normal } from '../src/relay.mjs'
import { reason } from '../src/reason.mjs'
import { confirmatory } from '../benchmarks/language/confirmatory.mjs'
import { route } from '../src/route.mjs'

test('even a model that agrees with mistaken v2.1 suggestions must not offer a compound or conditional change',async()=>{
  const rejected=[]
  for(const row of confirmatory.filter(item=>item.expected.type!=='propose')){
    const local=route(row.text,row)
    const output=await reason(row.text,{...row,apiKey:'test',request:answers(local.site,local.hour)})
    if(output.type==='propose') rejected.push(row.id)
  }
  assert.deepEqual(rejected,[])
})

const answers=(site,hour,calls=[])=>async(_url,{body})=>{
  calls.push(JSON.parse(body))
  return {ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',status:'completed',
    content:[{type:'output_text',text:JSON.stringify({type:'propose',site,hour})}]}]})}
}
test('calendar expressions cannot silently turn into same-day changes even when the model agrees',async()=>{
  const calls=[]
  const options={apiKey:'test',request:answers('West',14,calls)}
  for(const text of [
    'Para el último día hábil del mes, cambie el vaciado de West a las dos de la tarde.',
    'El primer día de la semana, mueva West a las dos de la tarde.',
    'On the last business day of the month, move West to two pm.',
    'Cuối tháng này, dời West sang hai giờ chiều.',
    'Move West to two pm on the first working day.'
  ]) assert.equal((await reason(text,options)).type,'clarify',text)
  assert.equal(calls.length,0)
  for(const text of ['Para hoy, cambie el vaciado de West a las dos de la tarde.',
    'Move West to two pm today.', 'Dời West sang hai giờ chiều nay.']){
    assert.equal((await reason(text,options)).type,'propose',text)
  }
})

test('open wording reaches semantic interpretation but disagreement, ambiguity and unsupported actions cannot propose',async()=>{
  const requests=[]
  const opts={apiKey:'test',request:answers('West',13,requests)}
  for (const words of ['Could the East crew start at one this afternoon?',
    'Move West to 1 pm and send two more trucks','Move the other one to 1 pm']) {
    assert.equal((await reason(words,opts)).type,'clarify')
  }
  assert.ok(requests.length>=1)
  const text='The other site, same time please'
  const active={site:'East',hour:13,code:'do-not-send'}
  assert.equal((await reason(text,{...opts,active})).site,'West')
  assert.ok(!JSON.stringify(requests).includes('do-not-send'))
  assert.ok(requests.at(-1).instructions.includes('East'))
})

test('switch language in a session, revoke old approval, preserve working context, verify exact receipt',async t=>{
  const pin='301582'
  const e=new Engine({path:':memory:',pin})
  const log=[]
  const r=new Relay(e,(text,signal,context)=>reason(text,{signal,...context,apiKey:'test',
    request:text.includes('West')?answers('West',12):answers('East',13)}),{trace:event=>log.push(event)})
  t.after(()=>r.close())
  const say=voicePrompt=>r.receive({type:'prompt',voicePrompt,last:true})
  async function press(digits){let last; for(const digit of digits)last=await r.receive({type:'dtmf',digit});return last}
  await press(pin)
  const draft=await say('Move West to noon')
  const old=draft.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ','')
  assert.match(await say('Español'),/pedido/)
  await press(old)
  const corrected=await say('El otro a la una de la tarde')
  assert.match(corrected,/Referencia.*East.*13:00/)
  await r.receive({type:'info',name:'tokensPlayed',value:corrected})
  const receipt=await press(corrected.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ',''))
  assert.match(receipt,/Verificado/)
  await r.receive({type:'info',name:'tokensPlayed',value:receipt})
  assert.match(await say('Tiếng Việt'),/đơn/)
  assert.match(await press('*2#'),/East.*13:00/)
  assert.doesNotMatch(await press('*000029#'),/East.*13:00/)
  assert.equal(e.db.prepare('SELECT count(*) n FROM receipts').get().n,1)
  assert.ok(log.some(row=>row.name==='transaction_verified'))
  assert.ok(!JSON.stringify(log).includes(pin))
  assert.ok(!JSON.stringify(log).includes('West'))
  assert.ok(log.every((row,i)=>!i || row.ms>=log[i-1].ms))
})

test('playback normalization preserves Vietnamese meaning and text boundaries do not change the required code',()=>{
  assert.notEqual(normal('Đã trả'),normal('Đã trở'))
  assert.equal(normal('Ma\u0303'),normal('Mã'))
})

test('backchannels never authorize and obsolete work has no path to commit',async t=>{
  const pin='301582'
  const e=new Engine({path:':memory:',pin})
  const r=new Relay(e,(text,signal,context)=>reason(text,{signal,...context,apiKey:'test',request:answers('West',12)}))
  t.after(()=>r.close())
  for(const digit of pin) await r.receive({type:'dtmf',digit})
  const say=voicePrompt=>r.receive({type:'prompt',voicePrompt,last:true})
  const initial=await say('Move West to noon')
  const next=await say('uh-huh')
  assert.match(next,/Reference 2.*West/)
  assert.notEqual(next,initial)
  assert.equal(e.db.prepare('SELECT count(*) n FROM receipts').get().n,0)
})
