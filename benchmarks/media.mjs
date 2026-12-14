import {readFileSync} from 'node:fs'
import { Playback } from '../src/playback.mjs'
import assert from 'node:assert/strict'

const dir=new URL('../artifacts/audio/',import.meta.url)
const {frames,sourceBytes}=JSON.parse(readFileSync(new URL('timing-replay.json',dir)))
const bytes=frames.map(f=>Buffer.from(f.payload,'base64'))
assert.equal(bytes.every(chunk=>chunk.length===160),true)
const links=[]
const playback=new Playback('demo',packet=>links.push(packet))
const t=playback.start()
for(const data of bytes) assert.ok(playback.push(t,data))
assert.ok(playback.finish(t))
const emitted=Buffer.concat(links.filter(m=>m.event==='media').map(m=>Buffer.from(m.media.payload,'base64')))
assert.deepEqual(emitted,Buffer.concat(bytes))
const old=links.at(-1).mark.name
playback.interrupt()
assert.equal(playback.ack(old),false)
assert.equal(links.at(-1).event,'clear')
const next=playback.start()
assert.equal(playback.push(t,bytes[0]),false)
assert.ok(playback.push(next,bytes[0]))
assert.ok(playback.finish(next))
assert.ok(playback.ack(links.at(-1).mark.name))
const delays=[0,20,40,60].map(prefillMs=>{
  let starvation=0,peak=0,current=0
  for (let i=0;i<frames.length;i++){
    const deadline=i*20+prefillMs
    while(current<frames.length && frames[current].arrivalMs<=deadline)current++
    if(current<=i) starvation++
    peak=Math.max(peak,current-i)
  }
  return {prefillMs,framesLate:starvation,peakFrames:peak}
})
console.log(JSON.stringify({sourceBytes,frames:frames.length,bytesWithPadding:emitted.length,
  codec:'8kHz mono raw mu-law',clearAndStaleMark:'pass',syntheticJitter:delays},null,2))
