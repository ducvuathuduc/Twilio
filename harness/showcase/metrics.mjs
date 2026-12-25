import { readFileSync } from 'node:fs'

const data = JSON.parse(readFileSync(new URL('../../docs/evidence/voice/yardline-20261223.json',import.meta.url),'utf8'))

export function metricTiles() {
  const {rows} = data.pair
  const series = [
    ['First audio · new connection',rows.map(row=>row.cold.ms),'ms'],
    ['First audio · same call',rows.map(row=>row.reuse.ms),'ms'],
    ['New connection · speech length',rows.map(row=>row.cold.lengthMs/1000),'s'],
    ['Same call · speech length',rows.map(row=>row.reuse.lengthMs/1000),'s']
  ]
  const tiles = series.map(([label,points,unit])=>{
    const values = points.slice().sort((a,b)=>a-b)
    const median = (values[11]+values[12])/2
    const line = points.map((n,i)=>i*10+','+(96-86*n/values.at(-1)).toFixed(1)).join(' ')
    return `<article><h2>${label}</h2><strong>${Number(median.toFixed(2))} ${unit}</strong>
      <svg viewBox="0 0 230 100" role="img" aria-label="${label} across 24 samples">
      <polygon points="0,100 ${line} 230,100" fill="currentColor" opacity=".09"/>
      <polyline points="${line}" fill="none" stroke="currentColor" stroke-width="2"/></svg>
      <span>Median · 24 samples</span></article>`
  }).join('')
  return tiles
}

export function metricsPage() {
  const {rows} = data.pair
  return `<section class="section-title"><h1>Metrics</h1><p>Cartesia Sonic · English · 8 kHz · December 23, 2026</p></section>
  <div class="chart-grid">${metricTiles()}</div>
  <div class="measurements"><h2>Time to first audio</h2>
  <p>Each pair uses the same phrase. Timing starts at the synthesis request and ends at the first non-silent audio chunk on the test machine. Phone and model delays are measured separately.</p>
  <details><summary>Compare all 24 pairs</summary>
  <table><thead><tr><th>Pair</th><th>New connection</th><th>Same call</th></tr></thead>
  <tbody>${rows.map(row=>'<tr><td>'+row.id+'</td><td>'+row.cold.ms+' ms</td><td>'+row.reuse.ms+' ms</td></tr>').join('')}</tbody></table></details>
  <a href="/desk">View delivery schedule</a></div>`
}

export function evaluations(rows) {
  return `<section class="section-title"><h1>Evaluations</h1>
    <p>Check whether each sample call changed the right delivery and created the expected number of receipts.</p></section>
    <div class="logs">
      <div class="log-actions"><select id="case-filter" aria-label="Evaluation result"><option value="all">All results</option><option value="passed">Passed</option><option value="failed">Failed</option></select>
      <button class="button" id="evaluate">Run checks</button><button id="export" disabled>Export JSON</button></div>
      <p id="case-summary" role="status">30 recorded scenarios ready to check.</p>
      <div id="cases"></div><a href="/studio">Try a different outcome</a>
    </div><script type="application/json" id="cases-data">${JSON.stringify(rows).replaceAll('<','\\u003c')}</script>`
}
export function monitorData() {
  return data.pair.rows.map(({id,cold,reuse})=>({id,cold:cold.ms,reuse:reuse.ms}))
}
