import {createHash}from'node:crypto'
import {readFileSync,writeFileSync}from'node:fs'
import {pathToFileURL}from'node:url'
import {join}from'node:path'
import {encode,decode}from'../../harness/handset/codec.mjs'
import {activityDetector}from'../../src/activity.mjs'

const frame=160
const pad=8000*2
const sha=b=>createHash('sha256').update(b).digest('hex')
export const variants=['clean','quiet-18dB','noise-10dB','noise-0dB','loss-200ms']

export function baseline(){
  return bytes=>{
    let above=0
    for(const value of bytes)if((value&127)<85)above++
    return above>bytes.length/10
  }
}

function span(clip){
  const active=[]
  for(let offset=0;offset<clip.length;offset+=frame){
    const window=clip.subarray(offset,offset+frame)
    const power=window.reduce((sum,byte)=>sum+decode(byte)**2,0)/window.length
    if(power>32768**2*10**(-4.5))active.push((pad+offset)/8)
  }
  if(!active.length)throw Error('No clean signal')
  return [active[0],active.at(-1)+20]
}

export function condition(clip,variant,seed){
  if(!variants.includes(variant))throw Error('Invalid condition')
  const bytes=Buffer.alloc(Math.ceil(clip.length/frame)*frame+pad*2,255)
  clip.copy(bytes,pad)
  if(variant==='quiet-18dB')return bytes.map(b=>encode(decode(b)*10**(-18/20)))
  if(variant==='loss-200ms'){
    const at=pad+Math.floor(clip.length/(2*frame))*frame
    bytes.fill(255,at,at+1600)
  }
  if(variant.startsWith('noise')){
    const snr=variant==='noise-10dB'?10:0
    const energy=clip.reduce((sum,b)=>sum+decode(b)**2,0)/clip.length
    const amplitude=Math.sqrt(3*energy/10**(snr/10))
    for(let i=0;i<bytes.length;i++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      bytes[i]=encode(decode(bytes[i])+(seed/2147483648-1)*amplitude)
    }
  }
  return bytes
}

export function runDetector(input,create,pauseMs,[first,last]){
  const detect=create()
  let quiet=0,open=false,start
  const ends=[]
  for(let pos=0;pos<input.length;pos+=frame){
    const activity=detect(input.subarray(pos,pos+frame))
    if(activity){
      start??=pos/8
      open=true
      quiet=0
    }else if(open){
      quiet+=20
      if(quiet>=pauseMs){
        ends.push(pos/8+20)
        open=false
      }
    }
  }
  const lagMs=start===undefined?null:start-first
  const falseStart=lagMs!==null && lagMs<0
  const late=lagMs===null || lagMs>300
  const cut=ends.some(t=>t<last)
  const stalled=open || !ends.length || ends.at(-1)>last+pauseMs+400
  return {lagMs,ends,falseStart,late,cut,stalled,ok:!falseStart && !late && !cut && !stalled}
}

export function evaluate(detectors){
  const root=join(import.meta.dirname,'../../artifacts/audio')
  const sources=JSON.parse(readFileSync(join(root,'measurements.json'),'utf8')).rows.filter(row=>row.variant==='phone')
  if(sources.length!==16)throw Error('Run the original synthetic audio build first')
  const rows=[],summary={}
  for(const [index,source] of sources.entries()){
    if(!/^[a-z0-9-]+-phone\.mulaw$/.test(source.wireFile))throw Error('Bad filename')
    const raw=readFileSync(join(root,'clips',source.wireFile))
    if(sha(raw)!==source.wireSha256)throw Error('Audio digest mismatch')
    const bounds=span(raw)
    for(const variant of variants){
      const input=condition(raw,variant,11743+index)
      const digest=sha(input)
      const row={id:source.wireFile.slice(0,-12),original:source.wireSha256,variant,digest,bounds}
      for(const [key,create] of Object.entries(detectors))for(const pause of [600,1500]){
        const code=key+'-'+pause
        const result=row[code]=runDetector(input,create,pause,bounds)
        const aggregate=summary[code+'/'+variant]??={n:0,ok:0,falseStart:0,late:0,cut:0,stalled:0}
        aggregate.n++
        for(const flag of ['ok','falseStart','late','cut','stalled'])aggregate[flag]+=Number(result[flag])
      }
      rows.push(row)
    }
  }
  return {scope:'Local timing proxy on Windows synthetic 8 kHz source fixtures. No speech recognition or human listening.',
    frameMs:20,padMs:2000,sourceCount:sources.length,summary,rows}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const data=evaluate({baseline,adaptive:activityDetector})
  const out=process.argv[2]
  if(out){
    if(!/^artifacts\/[\w-]+\.json$/.test(out))throw Error('Require a new local artifact path')
    writeFileSync(out,JSON.stringify(data,null,2)+'\n',{flag:'wx'})
  }
  console.table(data.summary)
}
