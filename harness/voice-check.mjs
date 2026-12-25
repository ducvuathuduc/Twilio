// Offline by default. Synthetic HTTP and Media Streams signatures, local
// socket, real Relay and SQLite. No Twilio account or LLM is contacted.
import { once, on } from 'node:events'
import { randomBytes, randomInt } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { WebSocket } from 'ws'
import twilio from 'twilio'
import { createGateway } from '../src/server.mjs'
import { route } from '../src/route.mjs'
import { createCartesiaLab, INK_MODELS, SONIC_MODEL, STOCK_VOICES } from '../src/cartesia.mjs'

const id = () => randomBytes(16).toString('hex')
const ensure = (value, stage) => { if (!value) throw Error('Stopped at ' + stage) }

// The offline proposal has no oracle or case ID. It must still pass reason().
async function localModel(_url, options) {
  const { input, instructions } = JSON.parse(options.body)
  const active = JSON.parse(instructions.split('Draft for reference only: ').at(-1))
  const parsed = route(input, { active })
  const accept = parsed.type === 'propose'
  const decision = {
    type:accept ? 'propose' : 'clarify', site:parsed.site ?? null, order:parsed.site ?? null,
    date:accept ? 'same_day' : null, scope:accept ? 'single' : null, hour:parsed.hour ?? null,
    ambiguity:!accept, missing:[], reason:accept ? null : 'missing_information'
  }
  return { ok:true, json:async () => ({ id:'offline', status:'completed', output:[{
    type:'message', role:'assistant', status:'completed',
    content:[{ type:'output_text', text:JSON.stringify(decision) }]
  }] }) }
}

export async function checkVoice({ speech, clips, paced = true }) {
  const dir = mkdtempSync(join(tmpdir(), 'yardline-check-'))
  const config = {
    VOICE_TRANSPORT:'cartesia', PUBLIC_ORIGIN:'https://yardline.invalid',
    TWILIO_ACCOUNT_SID:'AC' + id(), TWILIO_AUTH_TOKEN:id(), DEMO_PIN:randomInt(100000, 1000000).toString(),
    LEDGER_PATH:join(dir, 'sample.sqlite'), OPENAI_API_KEY:'local-stub'
  }
  const events = []
  const metrics = []
  const recognition = []
  let spoken = ''
  const lab = {
    openVoice() {
      const line = speech.openVoice?.() ?? speech
      return {
        release:() => line.release?.(),
        async synthesize(options) {
          spoken = options.text
          const r = await line.synthesize(options)
          if (r?.timing) metrics.push({ reused:r.timing.reused, firstAudioMs:Math.round(r.timing.firstNonSilenceMs),
            durationMs:Math.round(1000*r.audioSeconds) })
          return r
        }
      }
    },
    async transcribeStream(options) {
      const r = await speech.transcribeStream(options)
      if (r?.timing) recognition.push({ flushMs:Math.round(r.timing.flushMs-r.timing.finalizeSentMs) })
      return r
    }
  }
  const server = createGateway(config, localModel, e => events.push(e), lab)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const db = new DatabaseSync(config.LEDGER_PATH, {readOnly:true})
  const address = '127.0.0.1:' + server.address().port
  const headers = (path, params={}) => ({
    'X-Twilio-Signature':twilio.getExpectedTwilioSignature(config.TWILIO_AUTH_TOKEN, config.PUBLIC_ORIGIN+path, params)
  })
  let socket
  async function connect() {
    const form = { CallSid:'CA'+id(), AccountSid:config.TWILIO_ACCOUNT_SID }
    const response = await fetch('http://' + address + '/voice', {
      method:'POST', body:new URLSearchParams(form), headers:headers('/voice',form), redirect:'error'
    })
    const path = (await response.text()).match(/wss:\/\/yardline\.invalid(\/relay\/[a-f0-9]+)/)?.[1]
    ensure(path, 'signed webhook')
    const ws = socket = new WebSocket('ws://' + address + path, {headers:headers(path)})
    await once(ws, 'open')
    const frames = on(ws,'message',{ signal:AbortSignal.timeout(45000), close:['close'] })
    const streamSid = 'MZ'+id()
    let sequence = 0
    const send = frame => ws.send(JSON.stringify({...frame,streamSid,sequenceNumber:String(++sequence)}))
    const ack = mark => send({event:'mark',mark})
    async function hear(acknowledge=true) {
      let bytes = 0
      for (;;) {
        const next = await frames.next()
        ensure(!next.done, 'closed stream')
        const message = JSON.parse(next.value[0])
        if (message.event === 'clear') bytes = 0
        if (message.event === 'media') bytes += Buffer.from(message.media.payload, 'base64').length
        if (message.event !== 'mark') continue
        ensure(bytes > 0, 'empty speech')
        if (acknowledge) ack(message.mark)
        return message.mark
      }
    }
    function keys(input) {
      for (const digit of input) send({ event:'dtmf', dtmf:{digit} })
    }
    async function speak(audio) {
      const bytes = Buffer.concat([audio,Buffer.alloc(6400,255)])
      const then = performance.now()
      for (let i=0; i<bytes.length; i+=160) {
        if (paced) await delay(Math.max(0,then + i/8 - performance.now()))
        send({ event:'media', media:{track:'inbound',payload:bytes.subarray(i,i+160).toString('base64')} })
      }
    }
    send({ event:'start', start:{streamSid,accountSid:form.AccountSid,callSid:form.CallSid,
      mediaFormat:{encoding:'audio/x-mulaw',channels:1,sampleRate:8000}} })
    await hear()
    ensure(spoken.includes('PIN'), 'greeting')
    keys(config.DEMO_PIN)
    await hear()
    return { keys, speak, hear, ack, close:async () => {
      const closed = once(ws,'close')
      ws.close()
      await closed
      for(let i=0; i<100 && server.intakeStatus().state==='busy'; i++) await delay(10)
    }}
  }
  const count = () => db.prepare('SELECT count(*) n FROM receipts').get().n
  const pending = () => db.prepare('SELECT revision FROM voice_recovery').get()?.revision
  try {
    const first = await connect()
    await first.speak(clips[0])
    const stale = await first.hear(false)
    ensure(/West from 10 AM to noon/.test(spoken) && count() === 0, 'first proposal')
    await first.speak(clips[1])
    const current = await first.hear(false)
    ensure(/West stays at 10 AM.*East from 11 AM to 1 PM/.test(spoken), 'corrected proposal')
    const match = spoken.match(/Reference (\d+)\..* (\d \d \d \d)\.$/)
    ensure(match && +match[1] === 2 && count() === 0, 'readback')
    const revision = +match[1]
    first.ack(stale)
    first.ack(current)
    first.keys(match[2].replaceAll(' ', ''))
    await first.hear(false)
    ensure(spoken.startsWith('Verified') && pending() === revision && count() === 1, 'unplayed receipt')
    await first.close()
    const second = await connect()
    ensure(spoken.includes('unverified change first'), 'redial fence')
    second.keys('*'+revision+'#')
    await second.hear()
    const receipt = db.prepare('SELECT id,site,version FROM receipts WHERE revision=?').get(revision)
    ensure(receipt.site === 'East' && receipt.version === 2 && spoken.includes(receipt.id.slice(-4).split('').join(' ')), 'receipt identity')
    await second.close()
    const orders = db.prepare('SELECT site,hour,version FROM orders ORDER BY site').all().map(Object.values)
    ensure(JSON.stringify(orders) === '[["East",13,2],["West",10,1]]' && count() === 1 && !pending(), 'independent reader')
    ensure(events.some(e=>e.type==='clear_sent') && events.some(e=>e.type==='receipt_playback_ack'&&e.revision===revision), 'transport events')
    return { checked:true,orders,receipts:count(),redial:true,cleared:true,metrics,recognition }
  } finally {
    socket?.terminate()
    // A client can close before the gateway has released its own SQLite
    // handle. Let the server run its close callback before removing the desk.
    for (let i=0; i<100 && server.intakeStatus().state === 'busy'; i++) await delay(10)
    server.stopCalls()
    await new Promise(resolve=>server.close(resolve))
    db.close()
    rmSync(dir,{recursive:true,force:true})
  }
}

export async function cartesiaCheck(apiKey) {
  const speech = createCartesiaLab({ apiKey,creditLimit:1500 })
  const result = { scope:'Cartesia TTS + STT, locally signed Twilio-shaped traffic, synthetic speech, simulated keypad and marks, local model stub. No PSTN.',
    tts:SONIC_MODEL, stt:INK_MODELS.stable }
  try {
    const clips = []
    for (const text of ["Hey, uh, can you push the West pour back to noon?", "Wait, wait. Sorry, I meant East. Can we do one this afternoon?"]) {
      const { audio } = await speech.synthesize({text,voice:STOCK_VOICES.keith})
      clips.push(audio)
    }
    Object.assign(result, await checkVoice({speech,clips}))
  } catch (error) {
    result.checked = false
    result.error = /^Stopped at [a-z ]+$/.test(error.message) ? error.message : 'Provider or transport stopped'
  } finally { result.usage = speech.usage() }
  return result
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length === 3 && process.argv[2] === '--live' && process.env.CARTESIA_API_KEY) {
    const report = await cartesiaCheck(process.env.CARTESIA_API_KEY)
    console.log(JSON.stringify(report,null,2))
    if (!report.checked) process.exitCode = 1
  } else console.log('NOT RUN. Requires --live and authorization for up to 1,500 Cartesia credits.')
}
