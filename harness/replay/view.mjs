const el=id=>document.getElementById(id)
const data=JSON.parse(el('trace').textContent)
const buttons=[...document.querySelectorAll('nav button')]
const copy=[
  ['“Move West to noon.”','The caller is signed in. The agent reads the proposed time back. Both orders are still unchanged.','Awaiting approval'],
  ['“Wait, leave West alone…”','The caller cuts in. PourShift cancels the first approval immediately, even while it is still interpreting the correction.','Approval revoked'],
  ['“…and bump East to one this afternoon.”','A fresh readback covers East only. The earlier code can no longer authorize a change.','New proposal'],
  ['The call drops. Did it go through?','The caller approved East after the full readback. The order and receipt were saved together. The line dropped before the receipt played.','Receipt unheard'],
  ['East moved. West stayed put.','After signing in again, the caller checks the exact reference. The same receipt comes back, with no second write.','Receipt recovered']
]
let index=0
function render(i){
  index=i
  const state=data[i]
  const [quote,explain,status]=copy[i]
  el('progress').textContent='Step '+(i+1)+' of '+data.length
  el('call').textContent=state.event==='recover'?'CALL 02   /   RECEIPT LOOKUP':'CALL 01   /   RESCHEDULE'
  el('quote').textContent=quote
  el('explain').textContent=explain
  el('status').textContent=status
  el('ref').textContent='Reference '+state.revision
  for(const site of ['west','east']){
    const [hour,version]=state[site]
    const slot=el(site)
    slot.querySelector('.time').textContent=(hour%12||12)+(hour<12?' AM':' PM')
    slot.querySelector('.ver').textContent=version>1?'Updated · Version '+version:'Version '+version
    slot.classList.toggle('updated',version>1)
  }
  el('count').textContent=state.receipts===1?'1 receipt':'0 receipts'
  el('detail').textContent=state.pendingRecovery?'Playback unconfirmed':state.suffix?'Verified · …'+state.suffix:'No writes'
  document.body.dataset.event=state.event
  for(const [position,b] of buttons.entries()){
    if(position===index)b.setAttribute('aria-current','step')
    else b.removeAttribute('aria-current')
  }
}
buttons.forEach((button,i)=>button.onclick=()=>render(i))
document.addEventListener('keydown',e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault()
    render(Math.min(data.length-1,Math.max(0,index+(e.key==='ArrowLeft'?-1:1))))
    buttons[index].focus()
  }
})
render(0)
