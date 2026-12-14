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
  console.log(`PourShift dispatch ledger\n${scope}\n`)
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
<title>PourShift dispatch ledger</title>
<style>
:root { color-scheme: light; --page:#f1eee6; --paper:#fffdf8; --ink:#1c2e29; --muted:#52615a; --line:#d7dcd1; --accent:#236049; }
* { box-sizing:border-box; }
body { margin:0; background:var(--page); color:var(--ink); font:16px/1.5 system-ui,sans-serif; }
header { background:var(--ink); color:#fffdf8; border-top:6px solid #71b68d; }
.wrap { width:min(1120px, calc(100% - 48px)); margin-inline:auto; }
header .wrap { padding-block:34px 32px; }
h1,h2,h3,p,dl { margin:0; }
h1 { font-size:clamp(1.8rem,4vw,3rem); line-height:1.12; letter-spacing:-.035em; }
header p { margin-top:8px; color:#d6e4d9; }
main { padding-block:26px 34px; }
section + section { margin-top:28px; }
h2 { margin-bottom:10px; font-size:1.22rem; }
.caption { color:var(--muted); font-size:.86rem; font-weight:500; margin-left:.55rem; }
.orders { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr)); gap:14px; }
.order,.table,.empty { background:var(--paper); border:1px solid var(--line); border-radius:12px; }
.order { padding:18px 22px; }
.order h3 { font-size:1rem; }
.slot { color:var(--accent); font-size:clamp(2.2rem,6vw,3.75rem); font-weight:750; line-height:1.1; font-variant-numeric:tabular-nums; margin:6px 0 12px; }
dl { display:flex; gap:26px; }
dt { color:var(--muted); font-size:.82rem; }
dd { margin:0; font-weight:650; }
.table { overflow:auto; }
table { border-collapse:collapse; width:100%; text-align:left; font-variant-numeric:tabular-nums; }
th,td { padding:12px 14px; white-space:nowrap; }
thead th { background:#e7eee5; font-size:.84rem; }
tbody tr + tr { border-top:1px solid var(--line); }
time,code { font-size:.82rem; }
.empty { padding:18px 22px; color:var(--muted); }
footer { margin-top:24px; padding-left:12px; border-left:3px solid var(--accent); color:var(--muted); }
</style>
</head>
<body>
<header><div class="wrap"><h1>PourShift dispatch ledger</h1><p>${scope}</p></div></header>
<main class="wrap">
  <section aria-labelledby="orders"><h2 id="orders">Current orders <span class="caption">Demo local time</span></h2>
    ${cards ? `<div class="orders">${cards}</div>` : `<p class="empty">${missing ? 'No ledger file found. Start the demo to create one.' : 'No orders recorded.'}</p>`}
  </section>
  <section aria-labelledby="receipts"><h2 id="receipts">Receipt history <span class="caption">Latest first</span></h2>
    ${rows ? `<div class="table"><table><thead><tr><th scope="col">Site</th><th scope="col">Before</th><th scope="col">After</th><th scope="col">Version</th><th scope="col">Revision</th><th scope="col">Committed (UTC)</th><th scope="col">Receipt ID</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="empty">No committed receipts.</p>'}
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
