import { encode } from './codec.mjs'

const WIRE_RATE = 8_000
const FRAME_SIZE = 160
const minimumVoicedFrames = 3
const maximumTurnAge = 12

// Give a drained output queue the same lead as a new call.
export function replyPlaybackLead(queuedSources, baseLatency) {
  return queuedSources === 0 && Number.isFinite(baseLatency) && baseLatency <= .02 ? .02 : .04
}

// Times share the AudioContext clock. Input time is the processed mic frame
// boundary. Output time is the device position reported by the browser.
export function createReplyTiming() {
  let lastVoiced = null
  let voicedFrames = 0
  let quiet = false
  let waiting = null
  let armed = false
  return {
    capture(voice, end) {
      if (voice) {
        // Recognition can still be in flight when the caller resumes.
        armed = false
        if (lastVoiced === null || end - lastVoiced > .2) voicedFrames = 0
        lastVoiced = end
        voicedFrames++
      }
      quiet = !voice
    },
    arm(now) {
      waiting = null
      armed = quiet && voicedFrames >= minimumVoicedFrames &&
        now - lastVoiced >= .02 && now - lastVoiced < maximumTurnAge
    },
    schedule(start) {
      if (!armed || waiting || !Number.isFinite(start) || start <= lastVoiced ||
          start - lastVoiced > maximumTurnAge) return
      waiting = { start, end: lastVoiced }
      armed = false
      return true
    },
    poll(deviceTime) {
      if (!waiting || !Number.isFinite(deviceTime) || deviceTime < waiting.start) return null
      const ms = Math.round((waiting.start - waiting.end) * 1000)
      if (lastVoiced === waiting.end) {
        lastVoiced = null
        voicedFrames = 0
      }
      waiting = null
      return ms
    },
    cancel() {
      waiting = null
      armed = false
    },
    reset() {
      this.cancel()
      lastVoiced = null
      voicedFrames = 0
      quiet = false
    }
  }
}

if (typeof registerProcessor === 'function') {
  class HandsetCapture extends AudioWorkletProcessor {
    #remaining = sampleRate
    #sum = 0
    #frame = new Uint8Array(FRAME_SIZE)
    #offset = 0

    process(inputs) {
      const input = inputs[0]?.[0]
      if (!input) return true

      // Integrate across sample boundaries so 44.1 kHz and 48 kHz both deliver 50 frames/sec.
      for (let index = 0; index < input.length; index++) {
        const sample = input[index]
        let weight = WIRE_RATE
        while (weight >= this.#remaining) {
          this.#sum += sample * this.#remaining
          this.#append(this.#sum / sampleRate, (currentFrame + index + 1) / sampleRate)
          weight -= this.#remaining
          this.#remaining = sampleRate
          this.#sum = 0
        }
        this.#sum += sample * weight
        this.#remaining -= weight
      }
      return true
    }

    #append(sample, end) {
      const pcm = Math.round(Math.max(-1, Math.min(1, sample)) * 32767)
      this.#frame[this.#offset++] = encode(pcm)
      if (this.#offset !== FRAME_SIZE) return

      let above = 0
      for (const byte of this.#frame) if ((byte & 127) < 85) above++
      this.port.postMessage({ frame: this.#frame.buffer, end, voice: above > FRAME_SIZE / 10 }, [this.#frame.buffer])
      this.#frame = new Uint8Array(FRAME_SIZE)
      this.#offset = 0
    }
  }

  registerProcessor('handset-capture', HandsetCapture)
}
