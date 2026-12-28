import {answerFor, industries} from './live-answers.mjs'
import {createRecognizer} from './live-recorder.mjs'

const sessionDuration = 3 * 60 * 1000
const responseDuration = 25 * 1000

function mountLive() {
  const launchButtons = [...document.querySelectorAll('[data-live-open]')]
  if (!launchButtons.length) return
  const CartesiaRecognition = createRecognizer()
  const Recognition = CartesiaRecognition || window.SpeechRecognition || window.webkitSpeechRecognition
  const dialog = document.createElement('dialog')
  dialog.className = 'live-dialog'
  dialog.lang = 'vi'
  dialog.setAttribute('aria-labelledby', 'live-title')
  dialog.innerHTML = `
    <header class="live-header">
      <span class="live-brand" aria-hidden="true">Y</span>
      <div><h2 id="live-title">Gọi Yardline</h2><p>Trợ lý tiếng Việt</p></div>
      <button type="button" data-live-close aria-label="Kết thúc cuộc gọi">×</button>
    </header>
    <label class="live-field">Lĩnh vực <select data-live-industry></select></label>
    <p class="live-notice"></p>
    <div class="live-status" role="status"><i aria-hidden="true"></i><span data-live-status></span></div>
    <div class="live-log" role="log" aria-label="Cuộc trò chuyện" data-live-log></div>
    <div class="live-controls">
      <button type="button" data-live-mic>Bật mic</button>
      <form><label class="live-text-label" for="live-question">Câu hỏi</label>
        <div><input id="live-question" data-live-text placeholder="Hoặc nhập câu hỏi" autocomplete="off" maxlength="320" required>
        <button type="submit">Gửi</button></div>
      </form>
    </div>
    <p class="live-examples">Thử hỏi <button type="button" data-live-example></button></p>
    <audio preload="none" hidden></audio>`
  document.body.append(dialog)
  const find = selector => dialog.querySelector(selector)
  const industry = find('[data-live-industry]')
  const status = find('[data-live-status]')
  const mic = find('[data-live-mic]')
  const log = find('[data-live-log]')
  const input = find('[data-live-text]')
  const example = find('[data-live-example]')
  const audio = find('audio')
  industry.replaceChildren(...industries.map(item=>new Option(item.name,item.industry)))
  find('.live-notice').textContent = CartesiaRecognition
    ? 'Cartesia nhận giọng nói. OpenAI xử lý từ khóa để trả lời. Chỉ sử dụng thông tin mẫu.'
    : 'Trình duyệt có thể gửi âm thanh đến dịch vụ nhận dạng của hãng. OpenAI xử lý từ khóa. Chỉ sử dụng thông tin mẫu.'

  let recognition, sessionTimer, responseTimer, opener
  let pending,clipURL
  const history=[]
  let conversation = 0
  let listening = false
  let speaking = false
  let microphoneEnabled = false
  let timedOut = false
  const current = ticket => dialog.open && ticket===conversation && !timedOut
  function showState(state,text) {
    dialog.dataset.state = state
    status.textContent = text
    mic.textContent = speaking ? 'Ngắt lời' : listening ? 'Tắt mic' : 'Bật mic'
    mic.setAttribute('aria-pressed',String(listening))
  }
  function message(role,text) {
    const bubble = document.createElement('p')
    bubble.dataset.speaker = role
    const label = document.createElement('strong')
    label.textContent = role==='user' ? 'Bạn' : 'Yardline'
    const content = document.createElement('span')
    content.textContent = text
    bubble.append(label,content)
    log.append(bubble)
    while(log.childElementCount>20)log.firstElementChild.remove()
    log.scrollTop = log.scrollHeight
  }
  function haltListening() {
    const previous = recognition
    recognition = undefined
    listening = false
    if (previous) {
      previous.onend = previous.onerror = previous.onresult = previous.onstart = null
      try { previous.abort() } catch { /* The recognizer may already have closed. */ }
    }
  }
  function haltReply() {
    clearTimeout(responseTimer)
    speaking = false
    audio.onended = audio.onerror = null
    audio.pause()
    audio.removeAttribute('src')
    audio.hidden = true
    if (dialog.open) window.speechSynthesis?.cancel()
  }
  function clearTurn() {
    pending?.abort()
    pending=null
    if(clipURL)URL.revokeObjectURL(clipURL)
    clipURL=null
    conversation++
    haltListening()
    haltReply()
  }
  function idle(text='Bật mic hoặc nhập câu hỏi để bắt đầu.') {
    showState('idle',text)
  }
  function finishSpeech(ticket) {
    if(!current(ticket) || !speaking) return
    clearTimeout(responseTimer)
    speaking = false
    if (microphoneEnabled) listen()
    else idle('Bạn có thể hỏi tiếp.')
  }
  function readResponse(ticket,text) {
    if(!current(ticket)) return
    const synth = window.speechSynthesis
    const voice = synth?.getVoices().find(item=>/^vi(?:-|$)/i.test(item.lang))
    if(!voice || !window.SpeechSynthesisUtterance) return finishSpeech(ticket)
    const utterance = new window.SpeechSynthesisUtterance(text)
    utterance.lang = 'vi-VN'
    utterance.voice = voice
    utterance.onend = utterance.onerror = ()=>finishSpeech(ticket)
    synth.speak(utterance)
  }
  function say(ticket,reply) {
    if(!current(ticket)) return
    speaking = true
    showState('speaking','Yardline đang trả lời…')
    responseTimer = setTimeout(()=>{
      if(!current(ticket)) return
      haltReply()
      if (microphoneEnabled) listen()
      else idle('Bạn có thể hỏi tiếp.')
    },responseDuration)
    if(!reply.clip) return readResponse(ticket,reply.text)
    audio.src = reply.clip
    audio.hidden = false
    audio.onended = ()=>finishSpeech(ticket)
    let retried = false
    const retry = ()=>{
      if(!current(ticket) || !speaking || retried) return
      retried = true
      audio.onerror = null
      readResponse(ticket,reply.text)
    }
    audio.onerror = retry
    audio.play().catch(retry)
  }
  async function ask(raw) {
    if (!dialog.open || timedOut) return
    const text = raw.trim()
    if (!text || text.length>320) return idle('Vui lòng hỏi bằng một câu ngắn.')
    clearTurn()
    const ticket = conversation
    input.value = ''
    message('user',text)
    showState('thinking','Đang nghe và xử lý…')

    try {
      const fallback=answerFor(industry.value,text)
      let reply=fallback
      if(!['/reply-private.m4a','/reply-staff.m4a'].includes(fallback.clip)){
        pending=new AbortController()
        try{
          const response=await fetch('/speech-turn',{method:'POST',credentials:'omit',redirect:'error',
            headers:{'Content-Type':'application/json'},body:JSON.stringify({text,industry:industry.value,history}),
            signal:AbortSignal.any([pending.signal,AbortSignal.timeout(10500)])})
          if(response.ok){
            const generated=await response.json()
            if(!current(ticket))return
            if(generated.audio)clipURL=waveURL(generated.audio)
            reply={text:generated.text,clip:clipURL}
          }
        }catch{/* A dropped connection still has local service guidance. */}
        if(!current(ticket))return
        history.push(text)
        if(history.length>3)history.shift()
      }
      if (!current(ticket)) return
      message('assistant',reply.text)
      say(ticket,reply)
    } catch {
      if (!current(ticket)) return
      microphoneEnabled = false
      showState('error','Không tìm được câu trả lời. Vui lòng thử lại.')
    }
  }
  function listen() {
    if (!Recognition || !dialog.open || timedOut) return
    clearTurn()
    const ticket = conversation
    try {
      const listener = new Recognition()
      recognition = listener
      listening = true
      listener.lang = 'vi-VN'
      listener.continuous = false
      listener.interimResults = false
      const valid = ()=>current(ticket) && recognition===listener
      showState('listening','Đang mở mic…')
      listener.onstart = ()=>{if(valid())showState('listening','Đang nghe bạn…')}
      listener.onresult = event=>{
        if (!valid()) return
        const result = event.results[event.resultIndex??0]
        if (result?.isFinal===false) return
        const spoken = result?.[0]?.transcript?.trim()
        if (spoken && spoken.length<=320) void ask(spoken)
        else {
          haltListening()
          microphoneEnabled = false
          idle('Vui lòng thử nói một câu ngắn hơn.')
        }
      }
      listener.onerror = event=>{
        if (!valid()) return
        haltListening()
        microphoneEnabled = false
        const errors = {
          'not-allowed':'Không thể mở mic. Kiểm tra quyền truy cập hoặc nhập câu hỏi.',
          'audio-capture':'Không tìm thấy mic. Kết nối mic hoặc nhập câu hỏi.',
          'quota-exceeded':'Luồng thoại đang bận hoặc đã đạt giới hạn dùng thử. Bạn vẫn có thể nhập câu hỏi.',
          'service-not-allowed':CartesiaRecognition
            ? 'Luồng thoại đang bận hoặc đã đạt giới hạn dùng thử. Bạn vẫn có thể nhập câu hỏi.'
            : 'Dịch vụ nhận dạng của trình duyệt chưa dùng được. Bạn vẫn có thể nhập câu hỏi.'
        }
        showState('error',errors[event.error]??'Chưa nhận được giọng nói. Bật mic để thử lại hoặc nhập câu hỏi.')
      }
      listener.onend = ()=>{
        if (!valid()) return
        recognition = undefined
        listening = microphoneEnabled = false
        idle('Bật mic để nói tiếp hoặc nhập câu hỏi.')
      }
      listener.start()
    } catch {
      haltListening()
      microphoneEnabled = false
      idle('Không thể mở mic. Bạn có thể nhập câu hỏi.')
    }
  }
  function refreshExample() {
    example.textContent = industries[industry.selectedIndex]?.questions[0]??''
    example.closest('p').hidden = !example.textContent
  }
  function open(button) {
    if (dialog.open) return
    timedOut = microphoneEnabled = false
    input.disabled = false
    dialog.querySelector('button[type=submit]').disabled = false
    mic.disabled = !Recognition
    example.disabled = false
    industry.disabled = false
    opener = button
    for(const media of document.querySelectorAll('audio,video'))media.pause()
    history.length=0; log.replaceChildren()
    refreshExample()
    idle(Recognition ? undefined : 'Trình duyệt chưa hỗ trợ nhận diện giọng nói. Hãy nhập câu hỏi.')
    dialog.showModal()
    sessionTimer = setTimeout(()=>{
      timedOut = true
      clearTurn()
      mic.disabled = example.disabled = input.disabled = industry.disabled = true
      dialog.querySelector('button[type=submit]').disabled = true
      idle('Cuộc gọi đã hết thời gian. Hãy đóng và bắt đầu cuộc gọi mới.')
    },sessionDuration)
  }
  for(const button of launchButtons){
    button.hidden = false
    button.addEventListener('click',()=>open(button))
  }
  find('[data-live-close]').onclick = ()=>dialog.close()
  dialog.addEventListener('close',()=>{
    clearTimeout(sessionTimer)
    clearTurn()
    window.speechSynthesis?.cancel()
    history.length=0; log.replaceChildren()
    opener?.focus()
  })
  industry.onchange = ()=>{
    clearTurn()
    microphoneEnabled = false
    history.length=0; log.replaceChildren()
    refreshExample()
    idle()
  }
  mic.onclick = ()=>{
    if (listening) {
      microphoneEnabled = false
      clearTurn()
      return idle('Mic đã tắt.')
    }
    microphoneEnabled = true
    listen()
  }
  example.onclick = ()=>void ask(example.textContent)
  find('form').onsubmit = event=>{
    event.preventDefault()
    void ask(input.value)
  }
  addEventListener('pagehide',()=>{
    if(dialog.open)dialog.close()
    clearTurn()
  })
}

mountLive()

// Decode the gateway's G.711 audio without storing the call or exposing a provider key.
function waveURL(base64){
  const samples=atob(base64)
  const buffer=new ArrayBuffer(44+samples.length*2)
  const view=new DataView(buffer)
  const tag=(offset,text)=>[...text].forEach((c,i)=>view.setUint8(offset+i,c.charCodeAt(0)))
  tag(0,'RIFF')
  tag(8,'WAVEfmt ')
  tag(36,'data')
  for(const [i,value] of [[4,buffer.byteLength-8],[16,16],[24,8000],[28,16000],[40,buffer.byteLength-44]])
    view.setUint32(i,value,true)
  for(const [i,value] of [[20,1],[22,1],[32,2],[34,16]])view.setUint16(i,value,true)
  for(let i=0;i<samples.length;i++){
    const u=255-samples.charCodeAt(i)
    const magnitude=(((u&15)*8+132)<<((u>>4)&7))-132
    view.setInt16(44+i*2,(u&128)?-magnitude:magnitude,true)
  }
  return URL.createObjectURL(new Blob([buffer],{type:'audio/wav'}))
}
