import assert from 'node:assert/strict'
import {randomInt,randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {test} from 'node:test'
import {Engine} from '../src/engine.mjs'
import {Relay} from '../src/relay.mjs'
import {packs} from '../src/locales.mjs'

const pin=String(randomInt(100000,1000000))
async function dial(relay,digits) {
  let reply
  for(const digit of digits)reply=await relay.receive({type:'dtmf',digit})
  return reply
}
const speak=(relay,voicePrompt)=>relay.receive({type:'prompt',last:true,voicePrompt})
const heard=(relay,value)=>relay.receive({type:'info',name:'tokensPlayed',value})
const code=reply=>reply.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ','')

test('shortened English readbacks preserve correction, full-playback approval and exact receipt retrieval',async t=>{
  const path='file:'+randomUUID()+'?mode=memory&cache=shared'
  const engine=new Engine({path,pin})
  const reader=new DatabaseSync(path)
  const relay=new Relay(engine,async text=>({
    type:'propose',site:text.includes('East')?'East':'West',hour:text.includes('East')?13:12,source:text
  }),{conciseVoice:true,phoneReadback:true})
  t.after(()=>{relay.close();reader.close()})
  const orders=()=>reader.prepare('SELECT site,hour,version FROM orders ORDER BY site').all().map(Object.values)
  const count=()=>reader.prepare('SELECT count(*) n FROM receipts').get().n
  const initial=orders()
  assert.equal(await dial(relay,pin),'How can I help with your delivery? For keypad help, press pound.')
  const west=await speak(relay,'Move West to noon.')
  assert.match(west,/West, from 10 AM to noon today\. Reference 1\. To approve, press /)
  await heard(relay,west)
  await relay.receive({type:'interrupt'})
  const east=await speak(relay,'Keep West unchanged. Move East to one PM.')
  assert.match(east,/East, from 11 AM to 1 PM today\. West stays at 10 AM\. Reference 2\. To approve, press /)
  await heard(relay,west)
  await heard(relay,east.slice(0,-5))
  await dial(relay,code(east))
  assert.equal(count(),0)
  assert.deepEqual(orders(),initial)
  const final=await speak(relay,'Move East to one PM.')
  await heard(relay,final)
  const receipt=await dial(relay,code(final))
  assert.match(receipt,/Verified.*East moved from 11 AM to 1 PM/)
  await heard(relay,receipt)
  assert.equal(count(),1)
  assert.deepEqual(orders(),[['East',13,2],['West',10,1]])
  const reference=final.match(/Reference (\d+)/)[1]
  assert.match(await dial(relay,'*'+reference+'#'),/Receipt for reference .*East/)
})

test('voice prompt option leaves other languages and lookup-only access prompts intact',async t=>{
  const spanish=new Relay(new Engine({path:':memory:',pin}),()=>{},
    {conciseVoice:true,locale:'es-US'})
  const restricted=new Relay(new Engine({path:':memory:',pin}),()=>{},
    {conciseVoice:true,lookupOnly:true})
  t.after(()=>{spanish.close();restricted.close()})
  assert.equal(await dial(spanish,pin),packs['es-US'].welcome)
  assert.equal(await dial(restricted,pin),packs['en-US'].lookupOnly)
})
