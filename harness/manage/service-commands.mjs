import {caseIndustries} from './cases.mjs'
import {randomUUID} from 'node:crypto'

const fail=code=>{throw Object.assign(new Error(code),{code,status:code==='forbidden'?403:409})}

export function serviceCommands(spaces,staffReady){
  function assigned(actor,id){
    const item=spaces.cases(actor).get(id)
    if(item.status!=='claimed'||item.memberId!==actor.memberId)fail('case_conflict')
    return item
  }
  function proposal(actor,id){
    const service=spaces.service(actor)
    const current=service.orders.getProposal(id)
    if(!current)fail('proposal_not_found')
    assigned(actor,current.caseId)
    if(current.memberId!==actor.memberId)fail('case_conflict')
    if(current.type==='refund'&&!['owner','admin'].includes(actor.role))fail('forbidden')
    return service.orders
  }
  function capabilities(actor){
    const {sync,queueOnly}=spaces.service(actor)
    const {destinations}=sync.status()
    const tools=[
      ['reschedule','Reschedule appointment','Move a booking to a slot with free capacity.',true,'Workspace ledger',['Claim the case','Review the proposed change','Approve the current revision']],
      ['refund','Request refund','Reserve an eligible amount and record a pending refund. No funds are transferred here.',true,'Workspace ledger',['Administrator access','Recorded payment','Explicit approval']],
      ['hubspot','HubSpot',queueOnly?'Queue reviews locally. External delivery is paused.':'Send resolved service cases as tasks.',destinations.includes('hubspot')&&!queueOnly,'CRM',['Private server credentials','Verified portal','Daily limit']],
      ['transfer','Transfer call','Connect a caller to an employee on a configured Twilio route.',staffReady(actor),'Browser registered separately',['Approved browser identity','Enabled phone route','Caller confirmation']]
    ]
    return {industries:caseIndustries.filter(id=>id!=='general'),tools:tools.map(([id,name,description,enabled,scope,requirements])=>({
      id,name,description,enabled,scope,requirements,path:id==='transfer'?'#staff':'#cases'
    }))}
  }
  function stage(actor,item){
    const {sync}=spaces.service(actor)
    const result=sync.stage(item)
    return {staged:result.staged}
  }
  return {
    'GET /capabilities':['read',capabilities],
    'GET /service':['read',actor=>{
      const {orders,sync,queueOnly,deliveryError}=spaces.service(actor)
      return {...orders.list(),sync:{...sync.status(),queueOnly},deliveryError}
    }],
    'POST /service/check-hubspot':['manage',async actor=>({verified:await spaces.service(actor).sync.preflight('hubspot')})],
    'POST /service/slot':['manage',(actor,{industry,startsAt,capacity})=>
      spaces.service(actor).orders.createSlot({id:randomUUID(),industry,startsAt,capacity})],
    'POST /service/order':['manage',(actor,{caseId,slotId,paidMinor,currency})=>{
      const {industry}=assigned(actor,caseId)
      return spaces.service(actor).orders.createOrder({id:randomUUID(),industry,caseId,slotId,paidMinor,currency})
    }],
    'POST /service/propose':['edit',(actor,input)=>{
      assigned(actor,input.caseId)
      if(input.type==='refund'&&!['admin','owner'].includes(actor.role))fail('forbidden')
      return spaces.service(actor).orders.propose({...input,memberId:actor.memberId})
    }],
    'POST /service/readback':['edit',(actor,{id})=>proposal(actor,id).readback({id,memberId:actor.memberId})],
    'POST /service/approve':['edit',(actor,{id,revision,readbackId,approved})=>{
      const receipt=proposal(actor,id).approve({id,revision,memberId:actor.memberId,readbackId,approved})
      if(receipt.refund){
        const service=spaces.service(actor)
        const {order}=receipt
        const refund=service.orders.getRefund(receipt.refund.id)
        if(refund?.status!=='pending')return receipt
        try{
          service.sync.stageRefund({id:refund.id,caseId:order.caseId,industry:order.industry,
            amountMinor:refund.amountMinor,currency:refund.currency,status:refund.status})
        }catch{service.deliveryError=true}
      }
      return receipt
    }],
    'POST /service/revoke':['edit',(actor,{id,revision})=>
      proposal(actor,id).revoke({id,revision,memberId:actor.memberId})],
    'POST /cases/resolve':['edit',(actor,{id,revision})=>{
      const service=spaces.service(actor)
      if(service.orders.hasActiveProposal(id))fail('service_conflict')
      const item=spaces.cases(actor).resolve({id,revision,memberId:actor.memberId})
      try{stage(actor,item)}catch{service.deliveryError=true}
      return item
    }],
    'POST /service/refund-review':['manage',(actor,{id})=>{
      const {orders,sync}=spaces.service(actor)
      const refund=orders.getRefund(id)
      if(!refund || refund.status!=='pending')fail('refund_not_found')
      const {industry}=spaces.cases(actor).get(refund.caseId)
      return sync.stageRefund({...refund,industry})
    }],
    'POST /service/export':['manage',(actor,{caseId})=>{
      const item=spaces.cases(actor).get(caseId)
      if(item.status!=='resolved')fail('case_conflict')
      return stage(actor,item)
    }],
    'POST /service/reconcile':['manage',async(actor,input)=>({verified:await spaces.service(actor).sync.reconcile(input)})]
  }
}
