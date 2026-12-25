const date=iso=>new Date(iso).toLocaleString()
function money(minor,currency){
  const fmt=new Intl.NumberFormat('en-US',{style:'currency',currency,currencyDisplay:'code'})
  return fmt.format(minor/10**fmt.resolvedOptions().maximumFractionDigits)
}
const errors={
  slot_full:'That slot is full. Choose another time.',
  service_conflict:'The record has changed or has a pending request. Refresh before continuing.',
  refund_limit:'The amount exceeds the available balance or review limit.',
  proposal_expired:'The review expired. Start a new request.',
  approval_required:'Review this change again before approval.',
  busy_or_rate_limited:'Too many changes. Wait a minute, then refresh.',
  forbidden:'This action requires a workspace administrator.'
}
export async function openService(root,item,session,api){
  const admin=['owner','admin'].includes(session.role)
  const active=item.status==='claimed'&&item.memberId===session.memberId
  const dialog=document.createElement('dialog')
  dialog.className='service-detail'
  dialog.innerHTML=`<header><h2>Case #${item.id.slice(0,8)}</h2><button>Close</button></header>
    <p role="status"></p><div class="operations"></div>`
  const main=dialog.querySelector('.operations'),message=dialog.querySelector('p')
  let busy=false
  function button(label,handler,parent=main){
    const btn=document.createElement('button')
    btn.type='button'
    btn.textContent=label
    btn.onclick=()=>run(handler)
    parent.append(btn)
    return btn
  }
  function note(text,tag='p'){
    const el=document.createElement(tag)
    el.textContent=text
    main.append(el)
    return el
  }
  function form(html,title,submit){
    const node=document.createElement('form')
    node.innerHTML=html
    const btn=document.createElement('button')
    btn.className='action'
    btn.textContent=title
    node.append(btn)
    node.onsubmit=e=>{e.preventDefault();run(()=>submit(Object.fromEntries(new FormData(node))))}
    main.append(node)
    return node
  }
  async function run(fn){
    if(busy||!dialog.open)return
    busy=true
    dialog.setAttribute('aria-busy','true')
    message.textContent=''
    try{await fn()}catch(error){
      message.textContent=errors[error.message]??'Unable to verify the change. Refresh the record before retrying.'
      dialog.scrollTop=0
    }finally{busy=false;dialog.removeAttribute('aria-busy')}
  }
  async function review(id){
    const {summary,revision,readbackId}=await api('/service/readback',{id})
    main.replaceChildren()
    note('Review the exact change','h3')
    note(summary)
    form('<label><input type="checkbox" required> I have checked the booking, amount and case.</label>',
      'Approve request',async()=>{
        const result=await api('/service/approve',{id,revision,readbackId,approved:true})
        await show()
        message.textContent=result.refund?'Refund request recorded. Staff review is pending. No money moved.':'Appointment updated in this workspace.'
      })
    button('Discard proposal',async()=>{await api('/service/revoke',{id,revision});await show()})
  }
  async function show(){
    const {slots,orders,proposals,refunds,sync,deliveryError}=await api('/service')
    main.replaceChildren()
    const order=orders.find(o=>o.caseId===item.id)
    const dates=slots.filter(s=>s.industry===item.industry && Date.parse(s.startsAt)>Date.now())
    const pending=proposals.find(p=>p.caseId===item.id&&p.status==='pending'&&p.expiresAt>Date.now())
    const options=dates.filter(s=>s.id!==order?.slotId && s.remaining>0)
    const choice='<label>Appointment time<select name="slotId" required>'+
      options.map(s=>'<option value="'+s.id+'">'+date(s.startsAt)+'</option>').join('')+'</select></label>'
    note('Workspace booking','h3')
    note(item.industry+' · '+item.reason+' · '+item.status)
    if(order){
      const slot=slots.find(s=>s.id===order.slotId)
      note((slot?date(slot.startsAt):order.slotId)+' · '+money(order.paidMinor,order.currency)+' paid · v'+order.revision)
      for(const refund of refunds.filter(r=>r.orderId===order.id)){
        if(admin && refund.status==='pending' && sync.destinations.includes('hubspot') &&
          !sync.rows.some(row=>row.eventId===refund.id)){
          button('Queue HubSpot review',async()=>{await api('/service/refund-review',{id:refund.id});await show()})
        }
        note('Refund '+refund.id.slice(0,8)+' · '+money(refund.amountMinor,refund.currency)+' · '+refund.status)
      }
    }else note('No booking linked to this case.')
    if(active&&pending){
      button('Review pending request',()=>review(pending.id))
      button('Discard proposal',async()=>{await api('/service/revoke',{id:pending.id,revision:pending.revision});await show()})
    }else if(active){
      if(admin){
        const section=document.createElement('details')
        section.innerHTML='<summary>Add appointment time</summary>'
        const f=form('<label>Local date and time<input type="datetime-local" name="date" required></label><label>Capacity<input type="number" min="1" max="1000" required value="1" name="capacity"></label>','Add slot',async data=>{
          await api('/service/slot',{industry:item.industry,startsAt:new Date(data.date).toISOString(),capacity:Number(data.capacity)})
          await show()
        })
        section.open=!options.length
        section.append(f)
        main.append(section)
      }
      if(!order && options.length && admin){
        form(choice+'<label>Currency<select name="currency"><option>USD</option><option>VND</option><option>EUR</option></select></label><label>Payment in minor units (cents for USD, đồng for VND)<input type="number" name="paidMinor" min="0" step="1" required value="0"></label>','Create booking',async values=>{
          await api('/service/order',{...values,paidMinor:Number(values.paidMinor),caseId:item.id})
          await show()
        })
      }
      if(order){
        const propose=async change=>{
          const p=await api('/service/propose',{caseId:item.id,orderId:order.id,revision:order.revision,requestId:crypto.randomUUID(),...change})
          await review(p.id)
        }
        if(options.length)form(choice,'Review reschedule',v=>propose({type:'reschedule',slotId:v.slotId}))
        else note('Add another available slot to change this appointment.')
        if(admin && order.paidMinor>0 && !refunds.some(r=>r.orderId===order.id&&r.status==='pending')){
          note('Refunds require staff review. No funds are transferred.')
          form('<label>Requested amount ('+order.currency+' minor units)<input type="number" name="amount" min="1" max="'+order.paidMinor+'" required></label>',
            'Review refund',v=>propose({type:'refund',amountMinor:Number(v.amount)}))
        }
      }
    }
    note('HubSpot delivery','h3')
    if(sync.queueOnly)note('Requests are queued locally. Sending is paused.')
    if(admin && sync.destinations.includes('hubspot'))button('Check HubSpot connection',async()=>{
      const {verified}=await api('/service/check-hubspot',{})
      message.textContent=verified?'Verified portal and task read access.':'Could not verify HubSpot access.'
      dialog.scrollTop=0
    })
    if(!sync.configured)note('This workspace has no connected CRM.')
    if(deliveryError)note('An export failed. Check its status before retrying.')
    for(const row of sync.rows.filter(r=>r.caseId===item.id)){
      note([row.destination,row.kind,row.state,row.remoteId].filter(Boolean).join(' · '))
      if(admin && row.state==='uncertain')form('<label>Existing task ID<input name="remoteId" pattern="[0-9]+" required></label>','Verify existing task',async v=>{
        const result=await api('/service/reconcile',{caseId:row.eventId??item.id,destination:row.destination,remoteId:v.remoteId})
        await show()
        message.textContent=result.verified?'Task verified.':'No matching task was verified.'
      })
    }
    if(admin && sync.configured && !active)button('Queue resolved case',async()=>{await api('/service/export',{caseId:item.id});await show()})
    button('Refresh record',show)
  }
  root.append(dialog)
  dialog.onclose=()=>dialog.remove()
  dialog.querySelector('header button').onclick=()=>dialog.close()
  dialog.showModal()
  await run(show)
}
