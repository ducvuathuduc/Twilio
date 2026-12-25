// Optional paid experiment. Reuse is scoped to one simulated call and every
// response still needs a new context. Do not use buyer or caller text here.
import { writeFileSync } from 'node:fs'
import { createCartesiaLab, localizedVoices, SONIC_MODEL } from '../src/cartesia.mjs'

const phrases = [
  'West stays at ten A M. Move East from eleven A M to one P M today.',
  "Hi, I'm Yardline, your AI dispatcher. To change a delivery, enter your six digit demo PIN.",
  'Which order are we moving, and what time works?',
  'What time should I move East to? Noon, one or two P M?',
  'One P M is taken. For West, how about noon or two P M?',
  'I found your receipt. East moved from eleven to one this afternoon.'
]

async function compare(file) {
  const lab = createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY,creditLimit:4100})
  const warm = lab.openVoice()
  const result = {
    scope:'24 exact-text pairs, local request to first non-silence estimate, 8 kHz mulaw. No PSTN or LLM.',
    model:SONIC_MODEL,rows:[]
  }
  writeFileSync(file,'',{flag:'wx'})
  const save = () => writeFileSync(file,JSON.stringify(result,null,2)+'\n')
  async function take(client,index) {
    const r = await client.synthesize({voice:localizedVoices.en,text:phrases[index % phrases.length]})
    if (!Number.isFinite(r.timing.firstNonSilenceMs)) throw Error('No speech detected')
    return { ms:Math.round(r.timing.firstNonSilenceMs),reused:r.timing.reused,lengthMs:Math.round(1000*r.audioSeconds) }
  }
  try {
    result.prime = await take(warm,0)
    for (let i=0;i<24;i++) {
      const row = {id:i+1,phrase:i%phrases.length}
      const order = (i+Math.floor(i/6))%2 ? ['reuse','cold'] : ['cold','reuse']
      for (const branch of order) row[branch]=await take(branch==='reuse'?warm:lab,i)
      result.rows.push(row)
      save()
    }
    for (const branch of ['cold','reuse']) {
      const times = result.rows.map(r=>r[branch].ms).sort((a,b)=>a-b)
      result[branch] = {
        p50:times[11],p95:times[22],median:(times[11]+times[12])/2,
        reused:result.rows.filter(r=>r[branch].reused).length
      }
    }
  } finally {
    warm.release()
    result.usage=lab.usage()
    save()
    console.log(result.rows.length,result.usage,result.cold,result.reuse)
  }
}
if (process.argv.length===4 && process.argv[2]==='--live' && /^[-a-z0-9]+\.json$/.test(process.argv[3]) && process.env.CARTESIA_API_KEY) {
  await compare('artifacts/'+process.argv[3])
} else console.log('NOT RUN. Requires --live, a new result name and authorization for up to 4,100 Cartesia credits.')
