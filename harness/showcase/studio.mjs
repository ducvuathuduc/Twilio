const get = id => document.getElementById(id)
const rows = JSON.parse(get('runs').textContent)
const form = get('scenario')
const label = {
  start:'Original schedule', draft:'Change proposed', revoked:'Interrupted, old code rejected',
  taken:'Slot taken by another job', capacity:'Change refused', expired:'Approval expired',
  verified:'Change verified', reconnected:'Reconnected, receipt on hold', incorrect:'Wrong reference rejected',
  recovered:'Original receipt recovered'
}
const hour = n => n === 12 ? 'noon' : (n % 12 || 12) + (n < 12 ? ' AM' : ' PM')
let result
function render() {
  const input = new FormData(form)
  result = rows.find(s => s.site===input.get('site') && s.hour===Number(input.get('hour')) && s.path===input.get('path'))
  const last = result.snapshots.at(-1)
  get('verdict').textContent = label[last.step]
  get('result').textContent = 'West at ' + hour(last.West) + ' · East at ' + hour(last.East) + ' · ' +
    (last.receipts ? '1 receipt' : 'No receipts')
  get('timeline').replaceChildren(...result.snapshots.map(row=>{
    const item=document.createElement('li')
    item.textContent = label[row.step]
    const detail=document.createElement('span')
    detail.textContent = 'West ' + hour(row.West) + ' · East ' + hour(row.East) +
      (row.revision ? ' · Receipt #' + row.revision : '') + (row.locked ? ' · Locked' : '')
    item.append(detail)
    return item
  }))
  get('download').hidden = false
}
form.onchange = () => {
  get('verdict').textContent = 'Ready to replay'
  get('result').textContent = 'Choose Show outcome to check this call.'
  get('timeline').replaceChildren()
  get('download').hidden = true
}
form.onsubmit = event => { event.preventDefault(); render() }
get('download').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}))
  const link = document.createElement('a')
  link.download = 'yardline-' + result.site + '-' + result.path + '.json'
  link.href = url
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
render()
