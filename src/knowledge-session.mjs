import {englishDisfluency} from './knowledge.mjs'
import {suggestedTopic} from './topic-clarification.mjs'
import { timingSafeEqual } from 'node:crypto'
import {knowledgeTerms} from './recognition-vocabulary.mjs'
import {customerCareGuidance,normalizeCareSpeech} from './customer-care.mjs'
import {containsCredential} from './assistant-profile.mjs'

const prompts = new Map([
  ['en-US', {
    longPause:'Take your time. I’ll wait a little longer.',standardPause:'I’ll use the usual pause.',
    slower:'I’ll speak more slowly.',normalSpeed:'Back to my usual pace.',
    login: 'Enter your six-digit demo PIN to unlock this assistant.',
    recognitionError: 'Speech recognition is unavailable. Start a new session to ask another question.'
  }],
  ['vi-VN', {
    longPause:'Bạn cứ nói từ từ nhé. Mình sẽ chờ lâu hơn.',standardPause:'Mình sẽ chờ như bình thường nhé.',
    slower:'Mình sẽ nói chậm hơn nhé.',normalSpeed:'Mình sẽ nói với tốc độ bình thường nhé.',
    login: 'Nhập mã thử nghiệm gồm sáu chữ số để mở trợ lý.',
    recognitionError: 'Nhận dạng giọng nói đang gián đoạn. Bạn gọi lại để hỏi tiếp nhé.'
  }],
  ['es-US', {
    longPause:'Tómate tu tiempo. Esperaré un poco más.',standardPause:'Volveré a la pausa habitual.',
    slower:'Hablaré más despacio.',normalSpeed:'Vuelvo a mi ritmo habitual.',
    login: 'Marca el PIN de prueba de seis dígitos para desbloquear el asistente.',
    recognitionError: 'El reconocimiento de voz no está disponible. Inicia una nueva llamada para hacer otra pregunta.'
  }]
])
const maxQuestionLength = 320
export const isKnowledgeLocale = locale => prompts.has(locale)
const endpointQuestion = text => text.trim().toLowerCase().normalize('NFC')
  .replace(/^¿\s*|\s*[.?!]+$/gu,'')

// An authenticated voice reader for one published or local business FAQ.
// It implements MediaCall's session interface and owns no transaction state.
export class KnowledgeSession {
  keypadActive = false
  pauseMs = 600
  voiceSpeed = 1
  awaitingApproval = false
  awaitingReceipt = false

  #controls=false
  #pin
  #digits = ''
  #authenticated = false
  #ended = false
  #assistant
  #attempts
  #lookup
  #observe
  #turn
  #answers
  #locale
  #topic
  #display
  #clarification
  #customerCare
  #staffPrompt

  constructor({ assistant, pin, attempts = { count: 0 }, lookup, observe = () => {}, locale = 'en-US', customerCare, clarification=false, display, staffPrompt }) {
    if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) throw Error('Six-digit demo PIN required')
    if (!attempts || !Number.isSafeInteger(attempts.count) || attempts.count < 0) throw Error('Invalid attempt counter')
    if (!isKnowledgeLocale(locale)) throw Error('Unsupported FAQ language')
    if (typeof assistant?.greeting !== 'string' || typeof assistant?.fallback !== 'string' ||
      !Array.isArray(assistant.entries) || typeof lookup !== 'function') throw Error('Configured business assistant required')
    this.#pin = Buffer.from(pin)
    this.#assistant = assistant
    this.#lookup = lookup
    this.#observe = observe
    this.#attempts = attempts
    this.#locale = locale
    this.#display=display
    this.#clarification=clarification===true && locale==='en-US'
    this.#customerCare = customerCare
    this.#staffPrompt = staffPrompt
    this.#answers = new Map(assistant.entries.map(({ question, answer }) => [question, answer]))
  }

  get authenticated() { return this.#authenticated && !this.ended }
  get ended() { return this.#ended || this.#attempts.count >= 3 }
  get locale() { return this.#locale }
  get recognitionTerms() {
    return this.authenticated ? knowledgeTerms(this.#assistant.entries,this.locale.slice(0,2)) : []
  }

  // Endpoint timing only. The final prompt still goes through the full lookup.
  isExactQuestion(text) {
    if (!this.authenticated || typeof text !== 'string' || text.length > maxQuestionLength) return false
    const question=endpointQuestion(text)
    return Boolean(question) &&
      this.#assistant.entries.filter(entry=>endpointQuestion(entry.question)===question).length===1
  }

  isSafeCheckpointQuestion(text) {
    if(!this.authenticated || typeof text!=='string' || text.length>maxQuestionLength || containsCredential(text))return false
    const guidance=customerCareGuidance(text,this.locale,this.#customerCare)
    // Human-help rules match the entire request. The final handler still
    // decides whether the caller can use the separate transfer flow.
    if(!guidance){
      if(this.isExactQuestion(text))return true
      // Only a whole FAQ can qualify after removing a false start. Neither
      // a suggested topic nor an unfinished clause is a complete request.
      if(this.locale!=='en-US'||/[,;:]\s*$/u.test(text))return false
      const repaired=englishDisfluency(text)
      return Boolean(repaired && this.isExactQuestion(repaired))
    }
    if(guidance.intent==='human')return true
    // Only short and complete requests. A condition, identifier or second
    // request must leave the normal pause in place.
    return ['complaint','feedback'].includes(guidance.intent) &&
      /^(?:tôi|mình|em) (?:muốn|cần|có) (?:gửi )?(?:khiếu nại|góp ý)(?: về (?:dịch vụ|đơn hàng|lịch hẹn))?(?: ạ| nhé)?[.!?]?$/u.test(normalizeCareSpeech(text))
  }

  #notify(type, reason) {
    try { this.#observe(reason ? { type, reason, locale: this.locale } : { type, locale: this.locale }) }
    catch { /* Observability cannot change authentication or knowledge access. */ }
  }

  #cancelTurn() {
    const turn = this.#turn
    this.#turn = undefined
    turn?.abort()
  }

  cancelSuggestion() { this.#topic=undefined }

  #present(frame) {
    try { this.#display?.(frame) } catch { /* UI never controls playback. */ }
  }

  close() {
    this.cancelSuggestion()
    if (!this.#ended) {
      this.#ended = true
      this.#authenticated = false
      this.#digits = ''
      this.#pin.fill(0)
      this.#cancelTurn()
    }
  }

  recognitionUnavailable() {
    this.cancelSuggestion()
    this.#cancelTurn()
    return this.authenticated ? prompts.get(this.locale).recognitionError : ''
  }

  #key(digit) {
    if(this.authenticated){
      const menu=this.#controls
      this.#controls=digit==='#'
      if(!menu || !['3','4'].includes(digit))return ''
      this.#cancelTurn()
      const pack=prompts.get(this.locale)
      if(digit==='3'){
        this.pauseMs=this.pauseMs===600?1500:600
        return this.pauseMs===1500?pack.longPause:pack.standardPause
      }
      this.voiceSpeed=this.voiceSpeed===1 ? .82 : 1
      return this.voiceSpeed===1?pack.normalSpeed:pack.slower
    }
    if (typeof digit !== 'string' || !/^\d$/.test(digit)) {
      this.#digits = ''
      return ''
    }
    this.#digits += digit
    if (this.#digits.length < 6) return ''
    const entered = Buffer.from(this.#digits)
    this.#digits = ''
    this.#authenticated = timingSafeEqual(entered, this.#pin)
    entered.fill(0)
    if (this.#authenticated) {
      this.#pin.fill(0)
      this.#notify('authenticated')
      return this.#assistant.greeting
    }
    this.#attempts.count++
    this.#notify('rejected', 'unauthorized')
    if (!this.ended) return prompts.get(this.locale).login
    this.close()
    this.#notify('locked')
    return ''
  }

  async receive(event) {
    if (this.ended || !event || typeof event !== 'object') return ''
    if (event.type==='info' && event.name==='tokensPlayed' && this.#topic && !this.#topic.until){
      if(event.value===this.#topic.prompt)this.#topic.until=Date.now()+20000
      else this.cancelSuggestion()
      return ''
    }
    if (event.type === 'dtmf') {this.#topic=undefined;return this.#key(event.digit)}
    if (!['prompt', 'interrupt', 'error'].includes(event.type)) return ''
    this.#controls=false
    this.#cancelTurn()
    if (!this.authenticated) return event.type === 'prompt' && event.last === true ? prompts.get(this.locale).login : ''
    if (event.type !== 'prompt' || event.last !== true) {
      if(event.type==='error'||!this.#topic?.until)this.cancelSuggestion()
      this.#notify('turn', 'interrupt')
      return ''
    }
    this.#notify('turn', 'final')
    const topic=this.#topic
    this.#topic=undefined
    const question = event.voicePrompt
    const fallback = this.#assistant.fallback
    if (typeof question !== 'string' || !question.trim() || question.length > maxQuestionLength) return fallback
    if(topic && Date.now()<topic.until && /^(?:yes|yes(?: *,)? +please|that s right|correct)[.!]?$/i.test(question.trim().replace(/[’']/g,' '))){
      this.#present({event:'answer',matched:true,question:topic.question,answer:topic.answer})
      return topic.answer
    }
    const guidance = customerCareGuidance(question, this.locale, this.#customerCare)
    // Keep approved, exact procedural answers for service topics. Account
    // requests must use the secure path even if an entry matches.
    if (guidance && (guidance.intent === 'private-account' || !this.isExactQuestion(question))) {
      try {
        this.#observe({type: 'service_guidance', intent: guidance.intent, reason: guidance.reason, locale: this.locale})
      } catch { /* Observability cannot control a service response. */ }
      if (guidance.intent === 'human' && this.#customerCare === 'phone') {
        const offer = this.#staffPrompt?.(this.locale)
        if (offer) return offer
      }
      return guidance.text
    }
    const turn = new AbortController()
    this.#turn = turn
    try {
      const result = await this.#lookup(this.#assistant, question, turn.signal)
      if (turn.signal.aborted || this.#turn !== turn || !this.authenticated) return ''
      if(this.#clarification && result?.matched===false){
        const choice=suggestedTopic(question,this.#assistant.entries)
        if(choice){
          const prompt='Is this the question you meant? '+choice.question
          this.#topic={answer:choice.answer,question:choice.question,prompt,until:0}
          this.#present({event:'clarification',question:choice.question})
          return prompt
        }
      }
      const stored = result?.matched === true && this.#answers.get(result.question)
      const matched=typeof stored==='string' && result.answer===stored
      this.#present({event:'answer',matched,question:matched?result.question:null,answer:matched?stored:fallback})
      return matched?stored:fallback
    } catch {
      return turn.signal.aborted || !this.authenticated ? '' : fallback
    } finally {
      if (this.#turn === turn) this.#turn = undefined
    }
  }
}
