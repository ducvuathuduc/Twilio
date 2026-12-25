import { readFileSync } from 'node:fs'

const events = ['draft', 'interrupt', 'replace', 'commit', 'recover']
const source = readFileSync(new URL('../handset/index.html', import.meta.url), 'utf8')
const icons = source.match(/<svg class="icon-library"[^>]*>[\s\S]*?<\/svg>/)?.[0]
if (!icons) throw Error('Handset icons are missing')

const schedule = slot => Array.isArray(slot) && slot.length === 2 &&
  Number.isInteger(slot[0]) && slot[0] >= 0 && slot[0] < 24 &&
  Number.isSafeInteger(slot[1]) && slot[1] > 0

function publicFrames(frames) {
  if (!Array.isArray(frames) || frames.length !== events.length) throw Error('Invalid handset trace length')
  return frames.map(({ event, revision, west, east, pendingRecovery, receipts, suffix }, index) => {
    const committed = index >= 3
    if (event !== events[index] || !Number.isSafeInteger(revision) || revision < 1 ||
        !schedule(west) || !schedule(east) || pendingRecovery !== (event === 'commit') ||
        receipts !== Number(committed) || (committed && !/^[a-f0-9]{4}$/i.test(suffix ?? ''))) {
      throw Error('Invalid sample handset frame ' + index)
    }
    return { event, revision, west, east, pendingRecovery, receipts, suffix: committed ? suffix : undefined }
  })
}

const hourLabel = hour => (hour % 12 || 12) + ':00 ' + (hour < 12 ? 'AM' : 'PM')
const keycaps = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#']
  .map(key => `<span class="key"><span>${key}</span></span>`).join('')

export function handsetPage(frames) {
  const data = publicFrames(frames)
  const [first] = data
  const orders = ['West', 'East'].map(site => {
    const [hour, version] = first[site.toLowerCase()]
    return `<article class="order" id="tour-${site.toLowerCase()}">
      <h3>${site} delivery</h3><time datetime="${String(hour).padStart(2, '0')}:00">${hourLabel(hour)}</time><p>Version ${version}</p>
    </article>`
  }).join('')
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Yardline · Guided handset</title>
  <link rel="stylesheet" href="/handset.css">
  <script type="module" src="/tour.mjs"></script>
</head>
<body>
  ${icons}
  <header class="topbar">
    <div class="shell topbar-inner">
      <a class="brand" href="/" aria-label="Yardline home"><svg aria-hidden="true"><use href="#brand"/></svg><span>Yardline</span></a>
      <p class="environment"><span aria-hidden="true"></span>Simulated call</p>
    </div>
  </header>
  <main class="shell">
    <div class="intro">
      <div>
        <h1>Guided handset</h1>
        <p>Change a sample delivery, then recover the receipt after a dropped call.</p>
      </div>
      <nav class="language" aria-label="Sample views">
        <a href="/desk">Sample desk</a>
        <a href="/replay">Dispatch replay</a>
      </nav>
    </div>
    <div class="workspace">
      <section class="handset" aria-labelledby="handset-heading">
        <div class="handset-heading">
          <div class="handset-title"><svg aria-hidden="true"><use href="#phone"/></svg><h2 id="handset-heading">Handset</h2></div>
          <p class="connection" id="tour-progress">Step 1 of 5</p>
        </div>
        <div class="call-display" data-state="idle" id="call-display">
          <span class="voice-orb" aria-hidden="true"><span></span></span>
          <div class="call-copy" role="status" aria-atomic="true">
            <h3 id="call-title">“Move West to noon.”</h3>
            <p id="call-detail">Call 1 · Yardline reads back the West proposal.</p>
          </div>
        </div>
        <div class="dial" aria-hidden="true">${keycaps}</div>
        <p class="consent">Illustrative keypad. Use the walkthrough controls below.</p>
        <div class="call-actions" id="tour-controls" hidden>
          <button type="button" class="mute-button" id="tour-back">Back</button>
          <button type="button" class="call-button" id="tour-next">Interrupt the readback</button>
        </div>
        <noscript><p class="audio-note">Enable JavaScript to step through the sample call.</p></noscript>
      </section>
      <div class="desk-side">
        <section class="panel" aria-labelledby="desk-heading">
          <div class="panel-heading">
            <span class="panel-icon"><svg aria-hidden="true"><use href="#truck"/></svg></span>
            <div><h2 id="desk-heading">Dispatch board</h2><p>Sample delivery slots · Plant local time</p></div>
          </div>
          <div class="desk-orders">${orders}</div>
        </section>
        <section class="panel" aria-labelledby="change-heading">
          <div class="panel-heading">
            <span class="panel-icon"><svg aria-hidden="true"><use href="#clipboard"/></svg></span>
            <h2 id="change-heading">Change &amp; receipt</h2>
          </div>
          <div class="change" id="change" data-state="proposal" role="status" aria-atomic="true">
            <p class="change-status"><i aria-hidden="true"></i><span id="change-status">Awaiting approval</span></p>
            <p id="change-info">West delivery · Reference ${first.revision}. The schedule has not changed.</p>
            <div class="change-times" id="change-times">
              <span id="old-slot">${hourLabel(first.west[0])}</span><svg aria-label="to" role="img"><use href="#arrow"/></svg><span id="new-slot">12:00 PM</span>
            </div>
          </div>
        </section>
        <section class="guide" aria-labelledby="guide-heading">
          <h2 id="guide-heading">Call sequence</h2>
          <ol>
            <li aria-current="step">Request noon for West.</li>
            <li>Interrupt the readback. The West approval is cancelled.</li>
            <li>Keep West in place and request 1:00 PM for East.</li>
            <li>Approve East after the complete readback. The line drops.</li>
            <li>Reconnect and recover the same receipt by reference.</li>
          </ol>
        </section>
      </div>
    </div>
    <p class="audio-note">The call and keypad are simulated. Schedule changes and the receipt shown here come from a sample ledger. This page does not use your microphone or place calls.</p>
  </main>
  <script type="application/json" id="tour-data">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>
</body>
</html>`
}
