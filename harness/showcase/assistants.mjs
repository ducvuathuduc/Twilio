import { englishVoices } from '../../src/voice-catalog.mjs'
import { voiceModel } from '../../src/reason.mjs'

const names = [...Object.keys(englishVoices),'vi']
export function voiceSamples() {
  return names.map(name=>'voice-'+name.toLowerCase()+'.m4a')
}

export function library() {
  return `<section class="section-title"><h1>Voice Library</h1>
    <p>Listen to a voice, then select Use to try it in Assistants.</p></section>
    <div class="voice-tools"><input id="filter-voices" type="search" placeholder="Search voices" aria-label="Search voices">
      <span>Cartesia · Sonic 3.6</span></div>
    <div class="voices">${names.map(name=>`<article data-name="${name==='vi'?'Tiếng Việt Vietnamese vi-VN':name}">
      <button class="sample" data-voice="${name}" aria-label="Play ${name}"><span class="disc" aria-hidden="true">▶</span>
      <span><strong>${name==='vi'?'Tiếng Việt':name}</strong><small>${name==='vi'?'Vietnamese · VN':'English · US'}</small></span></button>
      <a href="/assistants#voice=${name}" aria-label="Use ${name}">Use</a>
    </article>`).join('')}</div>
    <p class="no-voice" hidden>No voices match that search.</p><p class="voice-note" role="status"></p>`
}

const tabs = [
  ['Model','M12 3a5 5 0 0 0-8 6 5 5 0 0 0 0 7 5 5 0 0 0 8 5 5 5 0 0 0 8-5 5 5 0 0 0 0-7 5 5 0 0 0-8-6v18M4 9h4m8 6h4'],
  ['Voice','M2 10v4m5-9v14m5-18v22m5-17v12m5-8v4'],
  ['Transcriber','M3 6h18M3 10h15M3 14h18M3 18h9'],
  ['Tools','M14 3a6 6 0 0 0-5 8l-7 7 4 4 7-7a6 6 0 0 0 8-7l-4 4-4-4 4-4z'],
  ['Analysis','M3 3v18h18M5 16l5-6 5 3 6-8'],
  ['Monitors','M10 13V5a2 2 0 014 0v8a5 5 0 11-4 0z'],
  ['Compliance','M12 2l9 4v6q0 6-9 10-9-4-9-10V6z'],
  ['Advanced','M3 5h18M3 12h18M3 19h18M8 2v6m8 1v6m-6 1v6']
]
export function assistant(profiles=[],industries={}) {
  const questions=profiles.map(({industry,entries})=>{
    const answers=[...new Set(entries.map(e=>e.answer))]
    return {name:industries[industry],entries:entries.map(({question,answer})=>({
      question,answer,clip:'/vi-'+industry+'-'+answers.indexOf(answer)+'.m4a'
    }))}
  })
  return `<div class="builder">
    <aside class="assistant-list"><h1>Assistants <a href="/docs">Docs ↗</a></h1>
      <div class="create-row"><button id="new-assistant">Create Assistant ＋</button><a href="/voices">Voices</a></div>
      <input id="find-assistant" aria-label="Search Assistants" type="search" placeholder="Search Assistants">
      <div id="profiles"></div>
      <p id="profile-status" role="status"></p>
    </aside>
    <section class="settings">
      <div class="assistant-top"><div><h2 id="assistant-title">Dispatch assistant</h2><small id="profile-key"></small></div>
        <button id="config">Code &lt;/&gt;</button><a href="/studio">Test ▷</a><a href="/chat">Chat</a><a href="/handset" class="speak-link">Guided call</a>
        <button type="button" class="live-launch live-launch-assistant" data-live-open hidden><span class="live-launch-dot" aria-hidden="true"></span> Talk in Vietnamese</button>
        <button id="save-profile">Save draft</button>
      </div>
      <div class="tabs" role="group" aria-label="Assistant settings">
        ${tabs.map(([label,path],i)=>`<button data-tab="${i}" aria-pressed="${i===0}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${label}</button>`).join('')}
      </div>
      <dialog id="assistant-dialog">
        <h2 id="dialog-title">Create Assistant</h2>
        <div id="draft-entry"><label>Name<input id="draft-name" maxlength="42" placeholder="East dispatch"></label><p>Create a voice preset in this tab. Use a sample name.</p>
          <button id="create-profile">Create</button></div>
        <div id="draft-output" hidden><pre id="config-text"></pre><button id="copy-config">Copy JSON</button></div>
        <button id="close-dialog">Close</button>
      </dialog>
      <div class="settings-body">
        <div class="pair"><div>Current voice<strong id="active-voice">Savannah</strong></div><div>Speech model<strong>Sonic 3.6</strong></div></div>
        <div id="section-name">Model</div>
        <section data-pane="0"><h3><button id="fold-model" aria-expanded="true" aria-controls="model-content">Model<small>Review the behavior of the assistant.</small></button></h3><div id="model-content">
          <div class="pair"><label>Provider<input readonly value="OpenAI"></label><label>Model<input readonly value="${voiceModel}"></label></div>
          <label>First message mode<input readonly value="Assistant speaks first"></label>
          <label>First message<textarea readonly rows="2">Hi, I'm Yardline, your AI dispatcher. Enter your six-digit demo PIN to get started.</textarea></label>
          <label>System instructions<textarea readonly rows="10"># Ready-mix dispatch

Move one pending delivery on the same service day. Ask for the missing site or time.

## When a caller corrects the jobsite

Cancel the previous approval. Read back the change and wait for keypad confirmation.</textarea></label>
        </div></section>
        <section data-pane="1" hidden><h3>Voice</h3><div>
          <label>Voice<select id="voice-select">${names.map(name=>name==='vi'?'<option value="vi">Tiếng Việt</option>':'<option>'+name+'</option>').join('')}</select></label>
          <button id="preview-voice" class="sample" data-voice="Savannah"><span class="disc">▶</span> Play voice sample</button>
          <div id="vi-test" hidden>
            <label>Industry<select id="vi-industry"></select></label>
            <label>Caller question<select id="vi-question" lang="vi"></select></label>
            <button id="vi-play" type="button">Play response</button>
            <p id="vi-reply" lang="vi" aria-live="polite"></p>
            <script id="vi-catalog" type="application/json">${JSON.stringify(questions).replaceAll('<','\\u003c')}</script>
          </div>
          <a href="/voices">Compare voices</a><p class="voice-note" role="status"></p>
        </div></section>
        <section data-pane="2" hidden><h3>Transcriber</h3><div><p>Cartesia Ink 2 handles English calls. Vietnamese assistants use Ink Preview for speech recognition. New speech interrupts playback and revokes pending approval.</p><a href="/calls">Hear the example</a></div></section>
        <section data-pane="3" hidden><h3>Tools</h3><div><p>Read an exact receipt with MCP or pass a committed event to a job board.</p><a href="/integrations">Test duplicate delivery</a></div></section>
        <section data-pane="4" hidden><h3>Analysis</h3><div><p>Compare first audio times across 24 matched speech samples.</p><a href="/metrics">Open metrics</a></div></section>
        <section data-pane="5" hidden><h3>Monitors</h3><div><p>Choose a time limit for first audio and inspect each sample that exceeded it.</p><a href="/monitors">Set a threshold</a></div></section>
        <section data-pane="7" hidden><h3>Advanced</h3><div><a href="/outputs">Select fields for a delivery event</a><a href="/workflows">Inspect call routing</a><a href="/developers">Developer documentation</a></div></section>
        <section data-pane="6" hidden><h3>Compliance</h3><div><p>Authentication, full readback and a current approval are required before the schedule can change.</p><a href="/safety">Review controls</a></div></section>
      </div>
    </section>
  </div>`
}
