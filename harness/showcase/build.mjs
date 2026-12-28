import {catalog} from '../manage/catalog.mjs'
import { readFileSync } from 'node:fs'
import { makeSample } from './sample.mjs'
import { handsetPage } from './handset.mjs'
import { publicPages } from './pages.mjs'
import { docsPage } from './docs-page.mjs'
import { runScenarios } from './scenarios.mjs'
import { workspace } from './workspace.mjs'
import { voiceSamples } from './assistants.mjs'
import { examples } from '../manage/examples.mjs'

const load = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const operator = '../../src/operator/'

function sampleDesk(snapshot) {
  const json = JSON.stringify(snapshot).replaceAll('<', '\\u003c')
  return load(operator + 'index.html')
    .replace('Yardline Operator Console', 'Yardline · Sample desk')
    .replace('/app.mjs', '/snapshot.mjs')
    .replace(/<!-- private access -->[\s\S]*?<!-- end access -->/, () => '<script id="snapshot" type="application/json">' + json + '</script>')
    .replace(/<!-- private actions -->[\s\S]*?<!-- end actions -->/,
      '<a href="/">Home</a><a href="/ledger">Ledger</a><a class="primary" href="/replay">Replay</a>')
    .replace('Synthetic workspace', 'Sample desk · Simulated calls')
}

function report(html, action, href) {
  return html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i,'')
    .replace('<b class="brand">', '<a href="/" class="brand">')
    .replace('Yardline</b>', 'Yardline</a>')
    .replace(/<span class="scope">[^<]+<\/span>/, '<a class="scope" href="' + href + '">' + action + ' ↗</a>')
    .replace('</style>', '.brand, .scope {text-decoration:none;color:var(--green)} .topbar a:hover {text-decoration:underline} @media(max-width:390px){.head-label{display:none}}\n</style>')
}

// Nothing in the workspace is served or published implicitly. Only these in-memory assets leave the build.
export async function buildShowcase({publicLine,liveSpeech=false}={}) {
  const { snapshot, replay, ledger } = await makeSample()
  const frames = JSON.parse(replay.match(/<script type="application\/json" id="trace">(.+)<\/script>/)[1])
  const hash = replay.match(/script-src '(sha256-[^']+)'/)[1]
  const headers = {
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; font-src 'self'; media-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' '" + hash + "'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'Permissions-Policy': 'microphone=(), camera=(), geolocation=()',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  }
  const files = {
    ...publicPages(snapshot,await runScenarios()),
    'docs.html':docsPage(),
    'docs.css':load('docs.css'),
    'docs-ui.mjs':load('docs-ui.mjs'),
    'mark.svg': load('mark.svg'),
    'motion.webp': readFileSync(new URL('motion.webp', import.meta.url)),
    'manrope.woff2': readFileSync(new URL('manrope.woff2', import.meta.url)),
    'inter.woff2': readFileSync(new URL(operator + 'inter.woff2', import.meta.url)),
    'inter-license.txt': load(operator + 'inter-license.txt'),
    'manrope-license.txt': load('manrope-license.txt'),
    'squads.css':load('squads.css'),
    'squads.mjs':load('squads.mjs'),
    'businesses.mjs':load('businesses.mjs'),
    ...Object.fromEntries(examples.flatMap((a,i)=>a.entries.map((_,n)=>{
      const name='example-'+i+'-'+n+'.m4a'
      return [name,readFileSync(new URL(name,import.meta.url))]
    }))),
    'site.mjs': load('site.mjs'),
    'workspace-ui.mjs': load('workspace-ui.mjs'),
    'inspect.mjs':load('inspect.mjs'),
    'voices.mjs':load('voices.mjs'),
    ...Object.fromEntries(catalog.filter(c=>c.language==='vi').flatMap(({industry,entries})=>
      [...new Set(entries.map(e=>e.answer))].map((_,i)=>{
        const name='vi-'+industry+'-'+i+'.m4a'
        return [name,readFileSync(new URL(name,import.meta.url))]
      }))),
    'observe.mjs':load('observe.mjs'),
    'checks.mjs':load('checks.mjs'),
    ...Object.fromEntries(voiceSamples().map(name=>[name,readFileSync(new URL(name==='voice-vi.m4a'?'../manage/voice-vi.m4a':name,import.meta.url))])),
    'workspace.css': load('workspace.css'),
    'studio.mjs': load('studio.mjs'),
    'integrations.mjs': load('integrations.mjs').replace('../../src/dispatch-events.mjs','./dispatch-events.mjs'),
    'dispatch-events.mjs': load('../../src/dispatch-events.mjs'),
    'jobsite.webp': readFileSync(new URL('jobsite.webp', import.meta.url)),
    ...Object.fromEntries(catalog.filter(t=>t.language==='en').map(({industry})=>{
      const file='care-'+industry+'.m4a'
      return [file,readFileSync(new URL(file,import.meta.url))]
    })),
    'dispatch.m4a': readFileSync(new URL('dispatch.m4a', import.meta.url)),
    'landing.css': load('landing.css'),
    'landing.mjs': load('landing.mjs'),
    'dispatch.webp': readFileSync(new URL('dispatch.webp', import.meta.url)),
    'desk.html': sampleDesk(snapshot),
    'styles.css': load(operator + 'styles.css'),
    'desk.mjs': load(operator + 'desk.mjs'),
    'snapshot.mjs': load('snapshot.mjs').replace(operator + 'desk.mjs', './desk.mjs'),
    'handset.html': handsetPage(frames),
    'handset.css': load('../handset/styles.css'),
    'tour.mjs': load('tour.mjs'),
    'replay.html': report(replay, 'View ledger', '/ledger'),
    'ledger.html': report(ledger, 'Sample desk', '/desk')
      .replace(/<footer>[^<]*<\/footer>/, '<footer>Match the receipt ID with reference #2 in Transactions on the sample desk.</footer>'),
  }
  for (const route of ['businesses','squads','issues','sessions','chat-logs','boards','outputs','monitors','chat','assistants','voices','metrics','evaluations','logs','workflows','handset','studio','calls','developers','replay','integrations','ledger']) {
    const name = route + '.html'
    files[name] = workspace(files[name],route)
  }
  if(liveSpeech){
    const replies=['staff','retry','private','bye',...catalog.filter(c=>c.language==='vi')
      .flatMap(c=>['hello-'+c.industry,'clarify-'+c.industry])]
    for(const id of replies){
      const name='reply-'+id+'.m4a'
      files[name]=readFileSync(new URL(name,import.meta.url))
    }
    headers['Content-Security-Policy']=headers['Content-Security-Policy'].replace("media-src 'self'","media-src 'self' blob:")
    files['live.mjs']=load('live.mjs')
    files['live.css']=load('live.css')
    files['live-recorder.mjs']=load('live-recorder.mjs')
    files['live-answers.mjs']=load('live-answers.mjs')
      .replace("import {catalog} from '../manage/catalog.mjs'",'const catalog='+JSON.stringify(catalog.filter(c=>c.language==='vi')))
      .replace('../../src/vietnamese-phrasing.mjs','./vietnamese-phrasing.mjs')
    files['vietnamese-phrasing.mjs']=load('../../src/vietnamese-phrasing.mjs')
    for(const page of ['index.html','assistants.html'])
      files[page]=files[page].replace('</head>','<link rel="stylesheet" href="/live.css"><script type="module" src="/live.mjs"></script></head>')
  }
  // Opt in with an explicitly public project destination only. Never read an account inventory here.
  if (publicLine) {
    const {number,until}=publicLine
    if (typeof number!=='string' || !/^\+1[2-9]\d{9}$/.test(number) ||
        !Number.isFinite(Date.parse(until)) || new Date(until).toISOString()!==until) throw Error('Invalid public call window')
    const display = number.slice(0,2)+' '+number.slice(2,5)+' '+number.slice(5,8)+' '+number.slice(8)
    const dialog = `<dialog id="call-guide" aria-labelledby="call-heading">
      <p class="eyebrow">Live voice · up to 3 minutes</p>
      <h2 id="call-heading">Who would you like to call?</h2>
      <p>Choose a number on your keypad, then enter the six digits you hear. Try one of these questions.</p>
      <ol class="dial-options">
        <li><kbd>1</kbd><div><strong>Dispatch</strong>“When is the East delivery?”</div></li>
        <li><kbd>2</kbd><div><strong>Bike repair</strong>“Do you fix flat tires?”</div></li>
        <li><kbd>3</kbd><div><strong>Hotel front desk</strong>“When is breakfast served?”</div></li>
      </ol>
      <p>Try “Move East to one PM” on line 1. Hear the full change before entering the four approval digits.</p>
      <small>Use sample details only. Twilio carries the call. Cartesia processes speech. OpenAI checks intent. Phone charges may apply.</small>
      <a class="button" href="tel:${number}">Dial ${display}</a><button id="dismiss-call">Cancel</button>
    </dialog>`
    files['index.html']=files['index.html']
      .replace(/<div class="announcement">.*?<\/div>/,'<div class="announcement"><button data-open-line>Call Yardline · '+display+' ↗</button></div>')
      .replace('class="call-band"','class="call-band" data-dial="'+display+'" data-until="'+until+'"')
      .replace('</main>',dialog+'</main>')
    files['businesses.html']=files['businesses.html'].replace('<div class="business-library">',
      '<div class="business-library"><a class="live-guide" data-until="'+until+'" href="/#call-guide">Call an assistant · '+display+' ↗</a>')
  }
  for (const [name, body] of Object.entries(files)) {
    if (typeof body !== 'string') continue
    if ((body.includes("getUserMedia") && name!=="live-recorder.mjs") || /Bearer |Authorization:|\/api\/|WebSocket|access-token|\.env\b|\bPourShift\b/i.test(body)) {
      throw Error('Unexpected private interface or stale branding in ' + name)
    }
  }
  return { files, headers }
}
