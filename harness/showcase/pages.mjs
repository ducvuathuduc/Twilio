import { squadSnapshot } from '../manage/routing.mjs'
import { examples } from '../manage/examples.mjs'
import { catalog } from '../manage/catalog.mjs'
import { readFileSync } from 'node:fs'
import { receiptEvent } from '../../src/dispatch-events.mjs'
import { assistant, library } from './assistants.mjs'
import { metricsPage, metricTiles, evaluations, monitorData } from './metrics.mjs'

const read = file => readFileSync(new URL(file,import.meta.url),'utf8')
const {subs,peaks} = JSON.parse(read('call.json'))
const json = data => JSON.stringify(data).replaceAll('<','\\u003c')
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const industryNames = {
  retail: 'Retail',
  logistics: 'Logistics',
  hotel: 'Hotels',
  bike: 'Bike repair',
  automotive: 'Automotive service',
  telecom: 'Telecom',
  education: 'Education',
  'home-services': 'Home services',
  restaurant: 'Restaurants',
  'electronics-repair': 'Electronics repair',
  hvac: 'Heating &amp; cooling'
}
const languageNames = { en:'English', vi:'Tiếng Việt', es:'Español' }
const wordmark = '<a class="brand" href="/" aria-label="Yardline home"><svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M1 3h5l6 9 6-9h5l-8.7 13v5H9.7v-5zM9.5 2.5h5V5L12 8.75 9.5 5z"/></svg>yardline</a>'
const links = [
  ['Solutions',[['businesses','Business assistants'],['handset','Guided handset'],['calls','Listen to a call'],['replay','Call recovery']]],
  ['Platform',[['assistants','Assistants'],['squads','Squads'],['voices','Voice library'],['workflows','Workflows'],['logs','Call logs'],['studio','Test scenarios'],['desk','Dispatch desk']]],
  ['integrations','Integrations'],['metrics','Metrics'],['safety','Safeguards'],
  ['Resources',[['docs','Documentation'],['developers','Developer tools'],['evaluations','Evaluations'],['outputs','Structured outputs'],['calls','Call transcript'],['replay','Delivery history']]]
]
function page(route,title,body,script) {
  const link = ([href,label]) => '<a href="/'+href+'"'+(route===href?' aria-current="page"':'')+'>'+label+'</a>'
  const nav = links.map(([name,items]) => Array.isArray(items)
    ? '<details><summary>'+name+'</summary><div>'+items.map(link).join('')+'</div></details>'
    : link([name,items])).join('')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#ffffff">
<meta name="description" content="Hear customer service voice agents for eleven industries. Explore sample calls, approved answers and service workflows.">
<title>Yardline · ${title}</title>
<link rel="preload" href="/manrope.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/landing.css">
<link rel="icon" href="/mark.svg">
<script type="module" src="/site.mjs"></script>
${script ? '<script type="module" src="/'+script+'.mjs"></script>' : ''}
</head>
<body class="page-${route}">
<a class="skip-link" href="#main">Skip to content</a>
<div class="announcement"><span>What if the call drops after approval?</span><a href="/replay">See the replay</a></div>
<header class="site-header"><div class="frame">${wordmark}
<nav id="links" aria-label="Main">${nav}<a class="mobile" href="/ledger">Ledger</a><a class="mobile" href="/assistants">Get started</a></nav>
<div class="header-actions"><a href="/desk">Desk</a><a class="button" href="/studio">Try simulator</a><a class="button soft" href="/assistants">Get started</a></div>
<button id="menu" aria-label="Menu" aria-controls="links" aria-expanded="false"><i></i></button>
</div></header>
<main id="main" class="${route==='home'?'home':'frame'}">${body}</main>
<footer class="site-footer"><div class="wrap-site">
  ${wordmark}
  <nav aria-label="Product"><strong>Product</strong>
    <a href="/docs">Docs</a><a href="/assistants">Assistants</a><a href="/voices">Voice library</a><a href="/safety">Safeguards</a>
  </nav>
  <nav aria-label="Dispatch"><strong>Dispatch</strong>
    <a href="/desk">Sample desk</a><a href="/handset">Handset</a><a href="/replay">Call replay</a><a href="/ledger">Receipts</a><a href="/logs">Call logs</a>
  </nav>
  <div class="baseline"><span>© 2026 Yardline. All rights reserved.</span>
    <button id="privacy">Privacy choices</button><a href="/safety">Data handling</a><a href="/integrations">Integrations</a>
    <div class="shortcuts">
      <a href="/developers" aria-label="Developer tools"><svg viewBox="0 0 24 24"><path d="m7 6-6 6 6 6m10-12 6 6-6 6M14 2l-4 20"/></svg></a>
      <a href="/calls" aria-label="Listen to the sample"><svg viewBox="0 0 24 24"><path d="M2 10v4m5-9v14m5-18v22m5-17v12m5-8v4"/></svg></a>
      <a href="#main" aria-label="Back to top"><svg viewBox="0 0 24 24"><path d="M12 23V2m-9 9 9-9 9 9"/></svg></a>
    </div>
  </div>
  <dialog id="choices" aria-labelledby="privacy-title">
    <h2 id="privacy-title">Privacy choices</h2>
    <p>Microphone access is optional. When you enable it in Talk in Vietnamese, Cartesia or your browser’s speech service processes your audio. OpenAI receives filtered words from your questions and Cartesia generates the reply audio. Use fictional details only. You can type instead.</p>
    <p>Assistant drafts and saved sample chats stay in this browser tab. Clear them by closing the tab or using the button below.</p>
    <button id="clear-drafts">Clear drafts and saved chats</button><span role="status"></span>
    <button class="button" id="done">Done</button>
  </dialog>
</div></footer>
</body></html>`
}

function player(transcript = "/calls") {
  const hero = transcript === '/calls'
  const samples=catalog.filter(item=>item.language==='en').map(({industry})=>
    '<option value="'+industry+'">'+industryNames[industry]+'</option>').join('')
  const waves=hero?{...JSON.parse(read('care-peaks.json')),dispatch:peaks}:null
  const bars = (waves?.retail??peaks).map((height,i)=>'<rect x="'+(i*4)+'" y="'+(18-height/2)+'" width="2.5" height="'+height+'" rx="1.25"/>').join('')
  return `<div class="player${hero ? ' chapter-player' : ''}">
    ${hero?'<script id="call-waves" type="application/json">'+json(waves)+'</script>':''}
    <audio preload="metadata" src="${hero?'/care-retail.m4a':'/dispatch.m4a'}"></audio>
    ${hero ? '<select id="chapter" aria-label="Sample call by industry">'+samples+'<option value="vi">Tiếng Việt · Đổi lịch hẹn</option><option value="0">Dispatch · Reschedule a delivery</option><option value="6.16">Correct the jobsite</option><option value="21.68">Recover a receipt</option></select>' : ''}
    <button id="play" aria-label="Play sample call"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3l15 9L6 21z"/><path d="M5 4h5v16H5zm9 0h5v16h-5z"/></svg></button>
    <div class="track"><div><strong>Hear the call</strong><time id="elapsed">0:00 / 0:37</time></div>
      <div class="seek"><svg viewBox="0 0 480 36" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>
        <input id="seek" type="range" min="0" max="37.18" step="0.01" value="0" aria-label="Sample position"></div>
      <div><span>Simulated call</span><a href="${transcript}">Transcript</a></div>
    </div><p id="audio-error" role="alert"></p>
    ${hero?'<a href="/businesses#sample-retail" class="transcript-link">Simulated call · Read transcript</a>':''}
  </div>`
}

function calls() {
  return `<section class="section-title"><p class="eyebrow">Simulated call · 37 seconds</p>
    <h1>Listen for the change.</h1><p>Six seconds in, the caller changes his mind. Listen to what happens next.</p></section>
    <div class="split listen">
      <div><div class="listening-art"><img width="1536" height="1024" src="/jobsite.webp" alt="Foreman calling from the site">${player("#transcript")}</div>
      <p class="note">Scripted with two Cartesia voices. Authentication and keypad entries are condensed.</p>
      <a href="/replay">Follow the change on the dispatch board</a></div>
      <div class="transcript" id="transcript"><h2>Transcript</h2>${subs.map(([time,line,who])=>`<button data-cue="${time}"><time>0:${String(Math.floor(time)).padStart(2,'0')}</time><span><strong>${who}</strong>${escape(line)}</span></button>`).join('')}</div>
    </div>`
}

function studio(rows) {
  return `<section class="section-title"><p class="eyebrow">Dispatch simulator</p><h1>Try a different call.</h1>
  <p>Change the delivery time. Then see what happens if the caller hangs up.</p></section>
  <div class="split studio"><form id="scenario">
    <fieldset><legend>Jobsite</legend><div>${['West','East'].map(site=>`<label><input type="radio" name="site" value="${site}" ${site==='East'?'checked':''}>${site}</label>`).join('')}</div></fieldset>
    <fieldset><legend>New delivery time</legend><div>${['Noon','1 PM','2 PM'].map((label,i)=>`<label><input type="radio" name="hour" value="${12+i}" ${i===1?'checked':''}>${label}</label>`).join('')}</div></fieldset>
    <label for="path">What happens on the call?</label>
    <select id="path" name="path"><option value="approve">Approve after the readback</option><option value="interrupt">Interrupt before approval</option><option value="expired">Wait past the deadline</option><option value="capacity">Another job takes the slot</option><option value="dropped" selected>Lose the line after approval</option></select>
    <button class="button" type="submit">Show outcome</button>
    <p class="note">Each scenario replays a separate run of the same engine against a fresh sample ledger.</p>
  </form><section class="results" aria-live="polite"><p class="eyebrow">Schedule</p><h2 id="verdict">Ready to replay</h2><p id="result"></p>
  <ol id="timeline"></ol><button hidden id="download">Download result</button></section></div>
  <script type="application/json" id="runs">${json(rows)}</script>`
}

function integrations(event) {
  return `<section class="section-title"><p class="eyebrow">Integrations</p><h1>Send the change downstream.</h1>
    <p>Send the same receipt twice. Watch the job board update just once.</p></section>
    <div class="split bridge"><div><h2>Dispatch desk</h2><p>East moved from 11 AM to 1 PM. Send that receipt to a sample job board.</p>
      <div class="record"><span>Reference #${event.data.revision}</span><code>${event.id}</code></div>
      <div class="actions"><button class="button" id="send">Send sample event</button><button id="reset">Reset</button></div>
      <label class="check"><input type="checkbox" id="conflict"> The job board already has a newer version</label></div>
    <section class="results" aria-live="polite"><p class="eyebrow">Sample job board</p><h2 id="destination">East · 11 AM</h2><p id="sync">Waiting for the first event.</p><ol id="deliveries"></ol></section></div>
    <script type="application/json" id="event">${json(event)}</script>
    <div class="closing"><h2>Build your connection.</h2><p>Read an exact receipt with MCP or consume a batch of delivery events.</p><a class="button" href="/developers">See the data contract</a></div>`
}

function developers(event) {
  const request = {name:'get_receipt',arguments:{revision:event.data.revision}}
  const example = escape(JSON.stringify(event,null,2))
  return `<section class="section-title"><p class="eyebrow">For developers</p><h1>From phone to plant.</h1>
    <p>Twilio Media Streams carries the call. Cartesia turns audio into words and back. The model proposes a change. The caller authorizes it.</p></section>
  <div class="split docs"><div><h2>Read a receipt</h2><p>Pass one revision to the local MCP tool. The operator selects the ledger and allowed jobsites.</p>
    <pre>${escape(JSON.stringify(request,null,2))}</pre>
    <h2>Consume changes</h2><p>Start after revision zero. Save the returned cursor only after the receiver stores the batch.</p>
    <pre>node src/receipt-feed.mjs 0 25</pre>
    <p class="note">Local setup requires LEDGER_PATH, VTE_MCP_TENANT, VTE_MCP_PRINCIPAL and VTE_MCP_SITES. Use an isolated desk per tenant.</p></div>
    <div><h2>CloudEvents sample</h2><pre id="payload">${example}</pre>
    <div class="actions"><a class="button" download="yardline-event.json" href="/delivery.json">Download JSON</a><a href="/integrations">Test delivery</a></div></div>
  </div>`
}

function safety() {
  return `<section class="section-title"><p class="eyebrow">Safeguards</p><h1>Who gets to move a truck?</h1>
    <p>The caller has the last word. The desk checks the schedule again before it saves a change.</p></section>
    <div class="split safeguards"><div><h2>Before a change</h2>
    <h3>Verify the caller</h3><p>A keypad PIN opens the sample desk. A phone number alone grants no access.</p>
    <h3>Read it back</h3><p>The caller hears the site and both times. An interruption cancels the code. A new request gets a new one.</p>
    <h3>Check the slot</h3><p>If another job takes that hour, the change stops. The agent can offer the times still open.</p></div>
    <div><h2>After a change</h2>
    <h3>Save both records</h3><p>The order and its receipt are saved together. A lost reply leaves the desk on hold until the caller signs in and checks the exact reference.</p>
    <h3>Protect the call</h3><p>The operator sees event types and times. Speech, keypad digits and caller numbers stay out of the timeline.</p>
    <h3>On this site</h3><p>The guided examples use synthetic voices and sample orders. Talk in Vietnamese listens only after you enable the microphone. AI responses use sample policies and cannot change real orders.</p></div></div>
    <div class="closing"><h2>Put the rules to the test.</h2><a class="button" href="/studio">Try the simulator</a></div>`
}

export function publicPages(snapshot,rows) {
  const [receipt] = snapshot.audit.receipts
  const event = receiptEvent('sample',{...receipt,status:'committed',committedAt:receipt.timestamp})
  const observations = '<script id="observations" type="application/json">'+json(snapshot.calls.calls)+'</script>'
  return {
    ...observationPages(rows),
    'squads.html':page('squads','Squads',`<div id="squads"></div><script type="application/json" id="squad-data">${json(squadSnapshot())}</script>`,'squads')
      .replace('</head>','<link rel="stylesheet" href="/squads.css"></head>'),
    'outputs.html':page('outputs','Structured outputs',`<section class="section-title"><h1>Structured outputs</h1>
      <p>Inspect the event generated when East moved to 1 PM. Select the fields to include in your export.</p></section>
      <div class="inspector"><div><h2>Delivery change</h2><div id="fields"></div>
      <button class="button" id="export-fields">Export selection</button></div><pre id="payload"></pre></div>
      <script type="application/json" id="event-data">${json(event)}</script>`,'inspect'),
    'monitors.html':page('monitors','Monitors',`<section class="section-title"><h1>Monitors</h1>
      <p>Flag slow speech synthesis in the 24 recorded pairs. Timing ends at the first non-silent audio chunk.</p></section>
      <div class="measurements"><div class="log-actions"><label>Connection <select id="connection"><option value="reuse">Same call</option><option value="cold">New connection</option></select></label>
      <label>Alert above <input type="number" min="1" max="60000" step="1" value="250" id="threshold"> ms</label>
      <label><input type="checkbox" id="alerts-only"> Only alerts</label></div>
      <p role="status" id="alert-summary"></p>
      <table><thead><tr><th>Pair</th><th>First audio</th><th>Result</th></tr></thead><tbody id="alert-rows"></tbody></table></div>
      <script type="application/json" id="timings">${json(monitorData())}</script>`,'inspect'),
    'chat.html':page('chat','Chat',`<section class="section-title"><h1>Chat</h1>
      <p>Try a dispatch conversation with sample replies. Choose the caller’s next line.</p></section>
      <div class="chat-preview"><div role="log" id="messages"></div><div class="actions" id="replies"></div>
      <button id="save-chat" hidden>Save chat</button><button id="restart">Start over</button><a href="/chat-logs">Chat logs</a></div><script id="chat-data" type="application/json">${json(rows)}</script>`,'inspect'),
    'metrics.html':page('metrics','Metrics',metricsPage()),
    'evaluations.html':page('evaluations','Evaluations',evaluations(rows),'checks'),
    'logs.html':page('logs','Call Logs',`<section class="section-title"><h1>Call Logs</h1>
      <p>Inspect the two sample calls behind receipt #2. Select a row to see its events.</p></section>
      <div class="logs">
      <div class="log-actions"><button data-filter="all" aria-pressed="true">All calls</button><button data-filter="disconnected" aria-pressed="false">Dropped</button><button data-filter="ended" aria-pressed="false">Ended</button></div>
      <div class="log-actions"><input type="search" id="log-search" aria-label="Filter calls" placeholder="Search sessions or events"><span id="log-count" role="status"></span><button id="export">Export JSON</button></div>
      <div class="log-head"><span>Call ID</span><span>Task</span><span>End reason</span><span>Timeline</span></div>
      <div id="log-rows"></div><a href="/calls">Listen to the example</a></div>`+observations,'observe'),
    'workflows.html':page('workflows','Workflows',`<section class="section-title"><h1>Workflows</h1>
      <p>Delivery correction and recovery · Sample execution</p></section>
      <div class="flow-map"><div id="nodes" aria-label="Execution steps"></div>
      <section class="node-detail" aria-live="polite"><span id="node-index"></span><h2 id="node-label"></h2><p id="node-info"></p>
      <div class="actions"><button id="previous">Previous</button><button class="button" id="next">Next step</button></div>
      <a href="/studio">Test a different outcome</a></section></div>`+observations,'observe'),
    'index.html':page('home','Voice agents for your team',read('index.html').replace('{{player}}',player()).replace('{{charts}}',metricTiles()),'landing'),
    'businesses.html':page('businesses','Business assistants',gallery(),'businesses'),
    ...Object.fromEntries(catalog.map(({industry,language,entries}) => [
      `yardline-${industry}-${language}.json`, JSON.stringify(entries,null,2)+'\n'
    ])),
    'calls.html':page('calls','Listen to the call',calls()),
    'assistants.html':page('assistants','Assistants',assistant(catalog.filter(c=>c.language==='vi'),industryNames),'voices'),
    'voices.html':page('voices','Voice Library',library(),'voices'),
    'studio.html':page('studio','Dispatch simulator',studio(rows),'studio'),
    'integrations.html':page('integrations','Integrations',integrations(event),'integrations'),
    'safety.html':page('safety','Safeguards',safety()),
    'developers.html':page('developers','Developers',developers(event)),
    'delivery.json':JSON.stringify(event,null,2)
  }
}

function gallery() {
  return `<section class="section-title"><h1>Business assistants</h1>
    <p>Choose a sample business. Select a question to hear the saved answer in its agent’s voice.</p></section>
    <div class="business-library">
      <div class="business-choice" role="group" aria-label="Example business">
        ${examples.map((agent,i)=>`<button data-business="${i}" aria-pressed="${!i}">${escape(agent.name)}</button>`).join('')}
        <a href="/calls">Ready-mix dispatch ↗</a>
      </div>
      ${examples.map((agent,i)=>`<section class="business-demo" ${i?'hidden':''}>
        <div><p class="eyebrow">Knowledge base</p><h2>${escape(agent.name)}</h2>
        ${agent.entries.map((entry,n)=>`<button data-clip="/example-${i}-${n}.m4a" aria-pressed="false">${escape(entry.question)}
          <span aria-hidden="true">▶</span><template>${escape(entry.answer)}</template></button>`).join('')}
        <button data-download="${i}">Download questions ↓</button></div>
        <article><small>${agent.voice} · Cartesia Sonic</small><p role="status">${escape(agent.greeting)}</p>
          <audio controls preload="none" hidden></audio><small>English · Recorded samples</small>
        </article>
      </section>`).join('')}
      <script id="example-data" type="application/json">${json(examples.map(a=>a.entries))}</script>
      <section class="business-catalog" aria-labelledby="catalog-title">
        <h2 id="catalog-title">Sample knowledge bases</h2>
        <p>Browse and download fictional policies for testing an assistant.</p>
        ${Object.entries(industryNames).map(([industry,name])=>`<section class="catalog-industry" id="sample-${industry}">
          <h3>${name}</h3>
          <details class="catalog-call"><summary>Listen to a sample call</summary>
            <audio preload="none" controls src="/care-${industry}.m4a"></audio>
            <p>${escape(catalog.find(item=>item.industry===industry && item.language==='en').entries[0].question)}</p>
            <p>${escape(catalog.find(item=>item.industry===industry && item.language==='en').entries[0].answer)}</p>
          </details>
          <div class="catalog-languages">
          ${catalog.filter(row=>row.industry===industry).map(({language,entries})=>`<div class="catalog-language">
            <h4 lang="${language}">${languageNames[language]}</h4>
            <details><summary>View ${entries.length} questions</summary>
              <dl lang="${language}">${entries.map(({question,answer})=>
                `<dt>${escape(question)}</dt><dd>${escape(answer)}</dd>`).join('')}</dl>
            </details>
            <a href="/yardline-${industry}-${language}.json" download aria-label="Download ${name} sample questions in ${languageNames[language]} as JSON">Download JSON</a>
          </div>`).join('')}
          </div>
        </section>`).join('')}
      </section>
    </div>`
}

function observationPages(rows) {
  const pages = [
    ['sessions','Session logs','Open a test session to inspect both schedules and the receipt at each step.'],
    ['issues','Issues','Review interruptions, expired approvals, scheduling conflicts and dropped calls in the simulator.'],
    ['boards','Boards','Compare outcomes by jobsite and scenario. Each test starts with a fresh schedule.'],
    ['chat-logs','Chat logs','Conversations you saved in this tab. Select a row to read the exchange.']
  ]
  return Object.fromEntries(pages.map(([route,title,description])=>[
    route+'.html',page(route,title,`<section class="section-title"><h1>${title}</h1><p>${description}</p></section>
    <div class="logs" id="history-list">
      <div class="log-actions">
        <select id="site-select" aria-label="Jobsite"><option value="">Both jobsites</option><option>East</option><option>West</option></select>
        <select id="path-select" aria-label="Scenario"><option value="">All scenarios</option></select>
        <button id="download-list">Export JSON</button><span id="list-total" role="status"></span>
      </div>
      ${route==='boards'?'<div id="board-counts" class="chart-grid"></div>':''}
      <div class="log-head"><span>Site</span><span>Scenario</span><span>Request</span><span>Result</span></div>
      <div id="log-rows"></div>
      ${route==='chat-logs'?'<a href="/chat">New chat</a>':'<a href="/studio">Open simulator</a>'}
    </div><script type="application/json" id="run-list">${json(rows)}</script>`,'inspect')
  ]))
}
