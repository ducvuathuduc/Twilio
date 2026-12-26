import {approvedTerms} from './recognition-vocabulary.mjs'
import { randomUUID } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import WebSocket from 'ws'
import { englishVoices } from './voice-catalog.mjs'

export const CARTESIA_VERSION = '2026-08-14'
export const SONIC_MODEL = 'sonic-3.6-2026-08-27'
export const INK_MODELS = Object.freeze({ stable: 'ink-2', preview: 'ink-preview', older: 'ink-whisper-2025-06-04' })
export const STOCK_VOICES = Object.freeze({
  quickstart: 'f786b574-daa5-4673-aa0c-cbe3e8534c02',
  skylar: 'db6b0ed5-d5d3-463d-ae85-518a07d3c2b4',
  keith: '9fa83ce3-c3a8-4523-accc-173904582ced',
  savannah: englishVoices.Savannah
})
export const localizedVoices = Object.freeze({
  en: STOCK_VOICES.savannah,
  es: '3597a26f-80ef-4bd5-8101-9699bc764917',
  vi: '311de63c-7fb4-4a21-b920-a006550b3c98'
})
export const LAB_LIMITS = Object.freeze({ credits: 10000, seconds: 30, sampleRate: 8000 })

const audioLimit = LAB_LIMITS.sampleRate * LAB_LIMITS.seconds
const stableLanguages = new Set(['en', 'es', 'fr', 'hi', 'ja'])
const labLanguages = new Set([...stableLanguages, 'vi', 'zh'])

function endpoint(path, override) {
  if (!override) return new URL('wss://api.cartesia.ai' + path)
  const url = new URL(override)
  if (url.protocol !== 'ws:' || url.hostname !== '127.0.0.1') throw new Error('Invalid loopback endpoint')
  return url
}

function providerFailure(status) {
  return new Error('Cartesia provider error' + (Number.isInteger(status) ? ' (' + status + ')' : ''))
}

function openSocket(url, apiKey) {
  const socket = new WebSocket(url, {
    headers: { 'X-API-Key': apiKey },
    handshakeTimeout: 5000,
    maxPayload: 512 * 1024,
    perMessageDeflate: false
  })
  socket.on('error', ignoreRetiredSocketError)
  return socket
}

function retire(socket) {
  if (socket?.readyState === WebSocket.OPEN) socket.close()
  else if (socket?.readyState === WebSocket.CONNECTING) socket.terminate()
}

// A call can hold one idle Sonic socket. Canceling or failing a request
// retires its wire. Preconnecting a replacement sends no text or context.
class VoiceConnection {
  #socket
  #timer
  #closed = false
  #cancel
  get closed() { return this.#closed }
  preconnect(createSocket) {
    if (this.#closed || this.#cancel || this.#socket?.readyState < WebSocket.CLOSING) return false
    this.done(createSocket())
    return true
  }
  take(cancel) {
    this.#cancel = cancel
    clearTimeout(this.#timer)
    const socket = this.#socket
    this.#socket = undefined
    if (socket && socket.readyState < WebSocket.CLOSING) return socket
  }
  done(socket) {
    this.#cancel = undefined
    if (!socket) return
    if (this.#closed) return retire(socket)
    clearTimeout(this.#timer)
    this.#socket = socket
    this.#timer = setTimeout(() => {
      this.#socket = undefined
      retire(socket)
    }, 20000).unref()
  }
  release() {
    this.#closed = true
    clearTimeout(this.#timer)
    this.#cancel?.()
    retire(this.#socket)
    this.#socket = undefined
  }
}

function connect(url, apiKey, signal, start, receive, cancel, connection) {
  if (signal?.aborted) return Promise.reject(new Error('Cartesia operation canceled'))
  return new Promise((resolve, reject) => {
    const socket = connection?.take(onAbort) ?? openSocket(url, apiKey)
    const reused = socket.readyState === WebSocket.OPEN
    let settled = false
    const begin = performance.now()
    const timing = { reused }
    const stamp = name => { timing[name] ??= performance.now() - begin }
    const timer = setTimeout(() => finish(new Error('Cartesia operation timed out'), null, true), 35000)
    function finish(error, result, cancelContext = false) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      socket.off('message', onMessage)
      socket.off('open', onOpen)
      socket.off('close', onClose)
      socket.off('error', onError)
      socket.off('unexpected-response', onRefused)
      const keep = !error && connection && socket.readyState === WebSocket.OPEN
      connection?.done(keep ? socket : undefined)
      if (socket.readyState === WebSocket.OPEN) {
        if (cancelContext && cancel) {
          socket.send(JSON.stringify(cancel))
          stamp('cancelQueuedMs')
        }
        if (!keep) socket.close()
      }
      else if (socket.readyState === WebSocket.CONNECTING) socket.terminate()
      const elapsed = { ...timing, completeMs: performance.now() - begin }
      if (error) reject(Object.assign(error, { timing: elapsed }))
      else resolve({ ...result, timing: elapsed })
    }
    function onAbort() {
      stamp('cancelRequestedMs')
      const error = new Error('Cartesia operation canceled')
      error.code = 'CARTESIA_CANCELED'
      finish(error, null, true)
    }
    function onRefused(_, response) {
      response.resume()
      finish(providerFailure(response.statusCode))
    }
    function onError() { finish(new Error('Cartesia WebSocket failed')) }
    function onClose() { finish(new Error('Cartesia WebSocket closed before completion')) }
    function onOpen() {
      stamp('connectedMs')
      start(socket, stamp, () => settled, finish).catch(error => finish(error))
    }
    function onMessage(raw, binary) {
      if (settled) return
      try {
        if (binary) throw new Error('Cartesia returned an invalid event')
        let event
        try { event = JSON.parse(raw) } catch { throw new Error('Cartesia returned an invalid event') }
        if (!event || typeof event.type !== 'string') throw new Error('Cartesia returned an invalid event')
        receive(event, stamp, finish)
      } catch (error) { finish(error) }
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    socket.on('unexpected-response', onRefused)
    socket.on('error', onError)
    socket.on('close', onClose)
    socket.on('message', onMessage)
    if (reused) onOpen()
    else socket.once('open', onOpen)
  })
}

function ignoreRetiredSocketError() {}

function audioChunk(data) {
  if (typeof data !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(data)) {
    throw new Error('Cartesia returned an invalid audio chunk')
  }
  return Buffer.from(data, 'base64')
}

function pause(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// Lab scope only. Production wire endpoints are fixed. Overrides accept only test loopback.
export function createCartesiaLab({ apiKey, ttsUrl, sttUrl, creditLimit=LAB_LIMITS.credits } = {}) {
  if(!Number.isSafeInteger(creditLimit)||creditLimit<1||creditLimit>LAB_LIMITS.credits)throw Error('Invalid credit limit')
  if (typeof apiKey !== 'string' || !apiKey || /[\r\n]/.test(apiKey)) throw new Error('Cartesia credential missing or invalid')
  let busy = false
  let reservedCredits = 0
  let attempts = 0
  function voiceEndpoint() {
    const url = endpoint('/tts/websocket', ttsUrl)
    url.searchParams.set('cartesia_version', CARTESIA_VERSION)
    return url
  }

  async function reserve(credits, run) {
    if (busy) throw new Error('Cartesia lab permits a single active request')
    if (reservedCredits + credits > creditLimit) throw new Error('Cartesia lab credit budget exhausted')
    busy = true
    reservedCredits += credits
    attempts++
    try { return await run() } finally { busy = false }
  }

  async function speak({ text, language = 'en', voice = STOCK_VOICES.quickstart, speed = 1, signal, onChunk } = {}, connection) {
    if (connection?.closed) throw Error('Voice session closed')
    if (typeof text !== 'string' || !text.trim()) throw new Error('TTS text is required')
    if (speed!==1 && speed!==0.82) throw new Error('Unsupported voice speed')
    if (!labLanguages.has(language)) throw new Error('Unsupported lab language')
    if (!Object.values(STOCK_VOICES).includes(voice) && localizedVoices[language]!==voice &&
        !(language==='en' && Object.values(englishVoices).includes(voice))) throw new Error('Lab voice is not an approved stock fixture')
    const context_id = randomUUID()
    const url = voiceEndpoint()
    let bytes = 0
    const chunks = []
    return reserve([...text].length, () => connect(url, apiKey, signal, async (socket, stamp) => {
      stamp('requestMs')
      socket.send(JSON.stringify({
        model_id: SONIC_MODEL, transcript: text, language, voice, context_id, continue: false,
        ...(speed===1 ? {} : {generation_config:{speed}}),
        output_format: { container: 'raw', encoding: 'pcm_mulaw', sample_rate: LAB_LIMITS.sampleRate }
      }))
    }, (event, stamp, finish) => {
      if (event.context_id && event.context_id !== context_id) return
      if (event.type === 'error') throw providerFailure(event.status_code)
      if (event.context_id !== context_id) return
      if (event.type === 'chunk') {
        stamp('firstChunkMs')
        const chunk = audioChunk(event.data)
        if (bytes + chunk.length > audioLimit) {
          finish(new Error('Cartesia output exceeds 30 seconds'), null, true)
          return
        }
        if (chunk.length) {
          stamp('firstDecodableMs')
          // This detects a nonsilence byte in the local stream, not far-end audibility.
          if (chunk.some(byte => (byte & 0x7f) < 0x7c)) stamp('firstNonSilenceMs')
          bytes += chunk.length
          chunks.push(chunk)
          onChunk?.(chunk)
        }
      }
      if (event.type === 'done' || (event.type === 'chunk' && event.done === true)) {
        if (!bytes) throw new Error('Cartesia TTS returned no audio')
        finish(null, { audio: Buffer.concat(chunks, bytes), chunks: chunks.length, audioSeconds: bytes / LAB_LIMITS.sampleRate })
      }
    }, { context_id, cancel: true }, connection))
  }

  function openVoice() {
    const connection = new VoiceConnection()
    return {
      synthesize:options => speak(options,connection),
      preconnect:() => connection.preconnect(() => openSocket(voiceEndpoint(),apiKey)),
      release:() => connection.release()
    }
  }

  async function recognize({ audio, frames, model = INK_MODELS.stable, language = 'en', signal, onTranscript, terms, checkpoint }) {
    if (!frames && (!Buffer.isBuffer(audio) || !audio.length || audio.length > audioLimit)) {
      throw new Error('STT requires between one raw μ-law byte and 30 seconds of audio')
    }
    if (!labLanguages.has(language) || !Object.values(INK_MODELS).includes(model)) throw new Error('Invalid lab model or language')
    if (model === INK_MODELS.stable && !stableLanguages.has(language)) throw new Error('Ink 2 does not support the requested language')
    const url = endpoint('/stt/websocket', sttUrl)
    const params = {
      model, encoding: 'pcm_mulaw', sample_rate: String(LAB_LIMITS.sampleRate), cartesia_version: CARTESIA_VERSION
    }
    if (model === INK_MODELS.older) params.language = language
    if (model === INK_MODELS.preview) params.language_hint = language
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
    if(terms!==undefined && !approvedTerms(terms,language))throw Error('Unapproved recognition vocabulary')
    if (model !== INK_MODELS.older) {
      for (const term of terms??(frames?['East','West']:[])) url.searchParams.append('keyterm',term)
    }
    let audioSeconds = frames ? 0 : audio.length / LAB_LIMITS.sampleRate
    const rate = model === INK_MODELS.older ? 1 : 3
    const segments = []
    let size = 0
    let finalized = false, checkpointBytes=0, checkpointPending=false
    return reserve(Math.ceil(audioSeconds * rate), () => connect(url, apiKey, signal, async (socket, stamp, ended, finish) => {
      stamp('requestMs')
      if (frames) {
        let bytes=0
        for await (const data of frames) {
          if (ended()) return
          if (!Buffer.isBuffer(data) || !data.length || bytes + data.length > audioLimit) {
            throw new Error('STT requires raw μ-law frames up to 30 seconds')
          }
          const before=bytes
          bytes+=data.length
          const delta=Math.ceil(bytes * rate / LAB_LIMITS.sampleRate)-Math.ceil(audioSeconds * rate)
          if (reservedCredits + delta > creditLimit) throw new Error('Cartesia lab credit budget exhausted')
          reservedCredits+=delta
          audioSeconds=bytes / LAB_LIMITS.sampleRate
          if (socket.bufferedAmount + data.length > 32000) throw new Error('Cartesia STT backpressure limit reached')
          const boundary=checkpoint?.afterBytes
          if (!checkpointPending && boundary>before && boundary<=bytes && boundary>checkpointBytes) {
            // The stream iterator may combine multiple queued frames.
            socket.send(data.subarray(0,boundary-before))
            checkpointBytes=boundary
            checkpointPending=true
            socket.send('finalize')
            if(boundary<bytes)socket.send(data.subarray(boundary-before))
          }else socket.send(data)
        }
        if (checkpointBytes && bytes===checkpointBytes && !ended()) {
          finalized=true
          stamp('finalizeSentMs')
          if(!checkpointPending){
            stamp('flushMs')
            finish(null,{text:segments.join(' '),audioSeconds})
          }
          return
        }
        if (!bytes) throw new Error('Empty audio stream')
      } else {
        // File-based lab probes retain their original paced input contract.
        for (let cursor = 0; cursor < audio.length && !ended(); cursor += 160) {
          if (socket.bufferedAmount > 16000) throw new Error('Cartesia STT backpressure limit reached')
          socket.send(audio.subarray(cursor, cursor + 160))
          await pause(20)
        }
      }
      if (!ended()) {
        finalized = true
        stamp('finalizeSentMs')
        socket.send('finalize')
      }
    }, (event, stamp, finish) => {
      if (event.type === 'error') throw providerFailure(event.status_code)
      if (event.type === 'transcript' && typeof event.text === 'string') {
        const final=event.is_final===true
        const text=event.text.trim()
        stamp(final ? 'firstFinalMs' : 'firstPartialMs')
        if (final && text) {
          size += event.text.length
          if (size > 10000) throw new Error('Cartesia transcript limit reached')
          segments.push(text)
        }
        if (onTranscript && !finalized) {
          const combined=size+segments.length+(final?0:text.length)<=320
            ? (final?segments:[...segments,text]).join(' ').trim()
            : ''
          onTranscript({text:combined,final})
        }
      }
      if(event.type==='flush_done' && checkpointPending){
        checkpointPending=false
        if(!finalized)checkpoint.onFlushed(segments.join(' '),checkpointBytes)
        if(Math.round(audioSeconds*LAB_LIMITS.sampleRate)!==checkpointBytes)return
      }
      if (event.type === 'flush_done' && finalized) {
        stamp('flushMs')
        finish(null, { text: segments.join(' '), audioSeconds })
      }
    }))
  }

  function transcribe({audio,model,language,signal,terms}={}) {
    return recognize({audio,model,language,signal,terms})
  }
  async function transcribeStream({frames,model,language,signal,onTranscript,terms,checkpoint}) {
    try { return await recognize({frames,model,language,signal,onTranscript,terms,checkpoint}) }
    finally { frames.destroy() }
  }
  return { synthesize:options => speak(options), openVoice, transcribe, transcribeStream,
    usage: () => ({ attempts, reservedCredits, creditLimit }) }
}
