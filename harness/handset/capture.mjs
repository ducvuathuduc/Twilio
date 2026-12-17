import { encode } from './codec.mjs'

const WIRE_RATE = 8_000
const FRAME_SIZE = 160

class HandsetCapture extends AudioWorkletProcessor {
  #remaining = sampleRate
  #sum = 0
  #frame = new Uint8Array(FRAME_SIZE)
  #offset = 0

  process(inputs) {
    const input = inputs[0]?.[0]
    if (!input) return true

    // Integrate across sample boundaries so 44.1 kHz and 48 kHz both deliver 50 frames/sec.
    for (const sample of input) {
      let weight = WIRE_RATE
      while (weight >= this.#remaining) {
        this.#sum += sample * this.#remaining
        this.#append(this.#sum / sampleRate)
        weight -= this.#remaining
        this.#remaining = sampleRate
        this.#sum = 0
      }
      this.#sum += sample * weight
      this.#remaining -= weight
    }
    return true
  }

  #append(sample) {
    const pcm = Math.round(Math.max(-1, Math.min(1, sample)) * 32767)
    this.#frame[this.#offset++] = encode(pcm)
    if (this.#offset !== FRAME_SIZE) return

    this.port.postMessage(this.#frame.buffer, [this.#frame.buffer])
    this.#frame = new Uint8Array(FRAME_SIZE)
    this.#offset = 0
  }
}

registerProcessor('handset-capture', HandsetCapture)
