import { existsSync, readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const scope = 'Synthetic dispatch · One fixed service day · Read-only SQLite snapshot'
const verification = 'After confirming a change, rerun the inspector and match the spoken receipt ID to the recorded change.'

function readLedger(path) {
  if (!existsSync(path)) return { orders: [], receipts: [], missing: true }
  const db = new DatabaseSync(path, { readOnly: true, timeout: 1000 })
  try {
    db.exec('BEGIN')
    const tables = new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all().map(row => row.name))
    const orders = tables.has('orders') ? db.prepare(`
      SELECT site, hour, status, version FROM orders ORDER BY CASE site WHEN 'West' THEN 0 ELSE 1 END, site
    `).all() : []
    const receipts = tables.has('receipts') ? db.prepare(`
      SELECT id, site, old_hour, new_hour, version, revision, committed_at FROM receipts ORDER BY rowid DESC
    `).all() : []
    db.exec('COMMIT')
    return { orders, receipts }
  } finally {
    db.close()
  }
}

const slot = hour => Number.isInteger(hour) && hour >= 0 && hour <= 23 ? `${String(hour).padStart(2, '0')}:00` : '—'
const value = input => input ?? '—'
const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escape = input => String(value(input)).replace(/[&<>"']/g, character => escapes[character])

function displayText({ orders, receipts, missing }) {
  console.log(`Yardline dispatch ledger\n${scope}\n`)
  if (missing) console.log('No ledger file found. Start the demo to create one.')
  console.log('Current orders · Demo local time')
  if (orders.length) console.table(orders.map(row => ({
    Site: row.site, Slot: slot(row.hour), Status: row.status, Version: row.version,
  })))
  else console.log('No orders recorded.')

  console.log('\nReceipt history · Latest first')
  if (receipts.length) console.table(receipts.map(row => ({
    Site: row.site, Before: slot(row.old_hour), After: slot(row.new_hour), Version: row.version,
    'Committed (UTC)': value(row.committed_at), 'Receipt ID': row.id, Revision: value(row.revision),
  })))
  else console.log('No committed receipts.')
  console.log(`\n${verification}`)
}

function displayHtml({ orders, receipts, missing }) {
  const cards = orders.map(row => `<article class="order">
    <h3>${escape(row.site)}</h3><p class="slot">${slot(row.hour)}</p>
    <dl><div><dt>Status</dt><dd>${escape(row.status)}</dd></div><div><dt>Version</dt><dd>${escape(row.version)}</dd></div></dl>
  </article>`).join('')
  const rows = receipts.map(row => `<tr>
    <th scope="row">${escape(row.site)}</th><td>${slot(row.old_hour)}</td><td>${slot(row.new_hour)}</td>
    <td>${escape(row.version)}</td><td>${escape(row.revision)}</td>
    <td><time>${escape(row.committed_at)}</time></td><td><code>${escape(row.id)}</code></td>
  </tr>`).join('')
  console.log(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Yardline dispatch ledger</title>
<style>
:root {
  color-scheme: light;
  font: 14px/1.5 "Segoe UI", system-ui, sans-serif;
  color: #191919;
  background: #fff;
  --surface: #fafafa;
  --muted: #595959;
  --line: #e6e6e6;
  --green: #014e22;
}
*, *::before, *::after { box-sizing: border-box; }
body, h1, h2, h3, p, dl { margin: 0; }
.wrap { width: min(1024px, calc(100% - 64px)); margin-inline: auto; }
.topbar { border-bottom: 1px solid var(--line); }
.topbar .wrap { min-height: 48px; display: flex; align-items: center; gap: 16px; }
.brand { color: var(--green); font-family: Georgia, serif; font-weight: 600; text-transform: uppercase; display: inline-flex; align-items: center; gap: 7px; font-size: 18px; letter-spacing: -.65px; }
.mark { width: 21px; height: 21px; fill: currentColor; }
.head-label { border-left: 1px solid var(--line); padding-left: 16px; }
.head-label, .scope, .intro p, .caption, dt, .empty, footer { color: var(--muted); }
.scope { margin-left: auto; font-size: 12px; }
main { padding-block: clamp(30px, 6vh, 58px) 30px; }
.intro { margin-bottom: 26px; }
h1 { font-size: 28px; letter-spacing: -.9px; line-height: 1.2; }
.intro p { margin-top: 7px; }
section + section { margin-top: 24px; }
.section-title {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-bottom: 10px;
}
h2 { font-size: 17px; letter-spacing: -.27px; }
.caption, dt, .empty { font-size: 13px; }
.orders { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); gap: 14px; }
.order, .table, .empty { border: 1px solid var(--line); border-radius: 16px; }
.order { padding: 15px 18px; background: var(--surface); }
.order h3 { font-size: 15px; line-height: 1.25; }
.slot {
  font-size: 34px;
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -.5px;
  font-variant-numeric: tabular-nums;
  margin: 8px 0 13px;
}
dl { display: flex; flex-wrap: wrap; padding-top: 10px; border-top: 1px solid var(--line); gap: 8px 24px; }
dd { margin: 2px 0 0; font-weight: 600; }
.table { overflow: auto; }
.table:focus-visible { outline: 2px solid var(--green); outline-offset: 2px; }
table { border-collapse: collapse; width: 100%; text-align: left; font-variant-numeric: tabular-nums; }
th, td { padding: 10px 14px; white-space: nowrap; }
thead th { background: var(--surface); color: var(--muted); font-size: 12px; }
tbody tr { border-top: 1px solid var(--line); }
time, code { font-size: 12px; }
code { padding: 4px 6px; color: var(--green); background: #ecf7f2; border-radius: 6px; }
.empty { padding: 16px 18px; background: var(--surface); }
footer { margin-top: 17px; font-size: 12px; }
@media (max-width: 700px) {
  .wrap { width: calc(100% - 32px); }
  table, tbody, tr { display: block; }
  thead { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
  tbody tr { padding: 9px 14px; }
  tbody th, td {
    display: grid; grid-template-columns: 35% minmax(0,1fr); align-items: baseline; gap: 4px;
    padding: 5px 0; white-space: normal; overflow-wrap: anywhere; text-align: right;
  }
  tbody :is(th,td)::before { color: var(--muted); font-size: 12px; text-align: left; font-weight: 400; }
  tbody th::before { content: "Site"; }
  td:nth-child(2)::before { content: "Before"; }
  td:nth-child(3)::before { content: "After"; }
  td:nth-child(4)::before { content: "Version"; }
  td:nth-child(5)::before { content: "Revision"; }
  td:nth-child(6)::before { content: "Committed (UTC)"; }
  td:nth-child(7)::before { content: "Receipt ID"; }
}
@media (max-width: 400px) {
  .topbar .wrap { gap: 9px; }
  .head-label { padding-left: 9px; font-size: 12px; }
}
</style>
</head>
<body>
<header class="topbar"><div class="wrap"><b class="brand"><svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M1 3h5l6 9 6-9h5l-8.7 13v5H9.7v-5zM9.5 2.5h5V5L12 8.75 9.5 5z"/></svg>Yardline</b><span class="head-label">Dispatch ledger</span><span class="scope">Read only</span></div></header>
<main class="wrap">
  <div class="intro"><h1>Dispatch ledger</h1><p>${scope}</p></div>
  <section aria-labelledby="orders"><div class="section-title"><h2 id="orders">Current orders</h2><span class="caption">Plant local time</span></div>
    ${cards ? `<div class="orders">${cards}</div>` : `<p class="empty">${missing ? 'No ledger file found. Start the demo to create one.' : 'No orders recorded.'}</p>`}
  </section>
  <section aria-labelledby="receipts"><div class="section-title"><h2 id="receipts">Receipt history</h2><span class="caption">Latest first</span></div>
    ${rows ? `<div class="table" role="region" aria-label="Committed receipts" tabindex="0"><table><thead><tr><th scope="col">Site</th><th scope="col">Before</th><th scope="col">After</th><th scope="col">Version</th><th scope="col">Revision</th><th scope="col">Committed (UTC)</th><th scope="col">Receipt ID</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="empty">No committed receipts.</p>'}
  </section>
  <footer>${verification}</footer>
</main>
</body>
</html>`)
}

const args = process.argv.slice(2)
if (args.length > 1 || (args.length && args[0] !== '--html')) {
  console.error('Usage: node src/inspect.mjs [--html]')
  process.exitCode = 2
} else {
  try {
    const latest = existsSync('.samples/latest') ? readFileSync('.samples/latest','utf8') : ''
    const sample = /^[0-9a-f-]{36}$/.test(latest) ? '.samples/'+latest+'.sqlite' : 'pourshift.sqlite'
    const ledger = readLedger(process.env.LEDGER_PATH || sample)
    if (args[0] === '--html') displayHtml(ledger)
    else displayText(ledger)
  } catch (error) {
    console.error(`Unable to read the dispatch ledger${error.code ? ` (${error.code})` : ''}.`)
    process.exitCode = 1
  }
}
