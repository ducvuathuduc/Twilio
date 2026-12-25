const get = id => document.getElementById(id)
const scenarios = JSON.parse(get('cases-data').textContent)
const labels = {approve:'Approval',interrupt:'Interruption',expired:'Expired code',capacity:'Slot conflict',dropped:'Call dropped'}
let results = []

function evaluate({site,hour,path,snapshots}) {
  const start = snapshots[0]
  const end = snapshots.at(-1)
  const other = site==='East'?'West':'East'
  const commit = path==='approve'||path==='dropped'
  const checks = {
    target:end[site] === (commit?hour:start[site]),
    neighbor:end[other] === (path==='capacity'?hour:start[other]),
    approval:snapshots.slice(0,2).every(s=>s.receipts===0),
    receipt:end.receipts===Number(commit),
    recovered:!end.locked && (path!=='dropped'||snapshots.filter(s=>s.locked).length===2 &&
      snapshots.filter(s=>s.locked).every(s=>s.revision===end.revision && s.receipts===1))
  }
  return {site,hour,path,checks,status:Object.values(checks).every(Boolean)?'passed':'failed'}
}

function render() {
  const filter = get('case-filter').value
  const rows = results.filter(row=>filter==='all'||row.status===filter)
  get('case-summary').textContent = results.filter(r=>r.status==='passed').length+' of '+results.length+' passed · '+rows.length+' shown'
  get('export').disabled = !rows.length
  get('cases').replaceChildren(...rows.map(row=>{
    const detail = document.createElement('details')
    const summary = document.createElement('summary')
    summary.textContent = row.site+' · '+row.hour+':00 · '+labels[row.path]+' · '+row.status
    const description = document.createElement('p')
    description.textContent = Object.entries(row.checks).map(([name,ok])=>name+': '+(ok?'pass':'fail')).join(' · ')
    detail.append(summary,description)
    return detail
  }))
  get('export').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}))
    const a = document.createElement('a')
    a.href=url
    a.download='yardline-evaluations.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
}
get('evaluate').onclick=()=>{results=scenarios.map(evaluate);render()}
get('case-filter').onchange=()=>{if(results.length)render()}
