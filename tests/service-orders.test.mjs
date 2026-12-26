import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {createServiceOrderStore} from '../harness/manage/service-orders.mjs'
import {caseIndustries} from '../harness/manage/cases.mjs'

function setup(t) {
  const folder = mkdtempSync(join(tmpdir(),'yardline-orders-'))
  const path = join(folder,'service.sqlite')
  let time = Date.UTC(2031,0,1)
  const options = {clock:()=>time,refundLimitMinor:5000}
  const store = createServiceOrderStore(path,options)
  const reader = new DatabaseSync(path,{readOnly:true})
  t.after(() => {
    reader.close()
    store.close()
    rmSync(folder,{recursive:true,force:true})
  })
  const agent = randomUUID()
  const slot = (industry, offset, capacity=2) => store.createSlot({
    id:randomUUID(),industry,startsAt:new Date(time+offset).toISOString(),capacity
  })
  const order = (slot,paidMinor=7500) => store.createOrder({
    id:randomUUID(),caseId:randomUUID(),industry:slot.industry,slotId:slot.id,paidMinor,currency:'USD'
  })
  const request = (order, details) => ({
    requestId:randomUUID(),orderId:order.id,caseId:order.caseId,revision:order.revision,memberId:agent,...details
  })
  const read = proposal => store.readback({id:proposal.id,memberId:agent})
  const approval = (proposal, readback=read(proposal)) =>
    ({id:proposal.id,revision:proposal.revision,memberId:agent,readbackId:readback.readbackId,approved:true})
  return {path,options,store,reader,agent,slot,order,request,read,approval,advance:ms=>{time+=ms}}
}

test('each industry supports durable rescheduling with a scoped, current readback and atomic audit', t=>{
  const {path,options,store,reader,slot,order,request,read,approval}=setup(t)
  for (const industry of caseIndustries.filter(value=>value!=='general')) {
    const original = slot(industry,3600000)
    const target = slot(industry,7200000)
    const booked = order(original)
    const neighbor = order(original)
    const input = request(booked,{type:'reschedule',slotId:target.id})
    const proposal = store.propose(input)
    assert.deepEqual(store.propose(input),proposal)
    assert.equal(store.getProposal(proposal.id).readbackId,undefined)
    const first = read(proposal)
    const updated = read(proposal)
    assert.ok(updated.summary.includes(original.startsAt) && updated.summary.includes(target.startsAt) &&
      updated.summary.includes(booked.id) && updated.summary.includes(booked.caseId))
    assert.throws(()=>store.approve(approval(proposal,first)),{code:'approval_required'})
    assert.throws(()=>store.approve({...approval(proposal,updated),approved:false}),{code:'approval_required'})
    assert.throws(()=>store.approve({...approval(proposal,updated),memberId:randomUUID()}),{code:'service_conflict'})
    assert.equal(reader.prepare('SELECT slotId FROM service_orders WHERE id=?').get(booked.id).slotId,original.id)
    const confirm = approval(proposal,updated)
    const result = store.approve(confirm)
    assert.equal(result.proposal.status,'approved')
    assert.equal(result.order.revision,2)
    assert.equal(result.order.slotId,target.id)
    assert.equal(reader.prepare('SELECT slotId FROM service_orders WHERE id=?').get(neighbor.id).slotId,original.id)
    const reopened = createServiceOrderStore(path,options)
    try {assert.deepEqual(reopened.approve(confirm),result)}
    finally {reopened.close()}
  }
  assert.equal(reader.prepare("SELECT count(*) AS n FROM service_audit WHERE event='rescheduled'").get().n,11)
  assert.equal(store.list().refunds.length,0)
})

test('slot capacity and case association are validated inside the write transaction', t=>{
  const {store,reader,slot,order,request,approval}=setup(t)
  const original = slot('hotel',3600000)
  const target = slot('hotel',7200000,1)
  const other = slot('telecom',7200000)
  const first = order(original)
  const second = order(original)
  assert.throws(()=>store.propose({...request(first,{type:'reschedule',slotId:target.id}),caseId:second.caseId}),{code:'order_not_found'})
  assert.throws(()=>store.propose(request(first,{type:'reschedule',slotId:other.id})),{code:'slot_not_found'})
  const a = store.propose(request(first,{type:'reschedule',slotId:target.id}))
  const b = store.propose(request(second,{type:'reschedule',slotId:target.id}))
  store.approve(approval(b))
    assert.equal(store.list().slots.find(row=>row.id===target.id).remaining,0)
    assert.equal(store.list().slots.find(row=>row.id===original.id).remaining,1)
  assert.throws(()=>store.approve(approval(a)),{code:'slot_full'})
  assert.equal(reader.prepare('SELECT slotId FROM service_orders WHERE id=?').get(first.id).slotId,original.id)
  assert.equal(reader.prepare('SELECT count(*) AS n FROM service_orders WHERE slotId=?').get(target.id).n,1)
})

test('superseded, explicitly revoked and expired proposals cannot change the order', t=>{
  const {store,reader,agent,slot,order,request,approval,advance}=setup(t)
  const original = slot('education',3600000)
  const target = slot('education',7200000)
  const item = order(original)
  const first = store.propose(request(item,{type:'reschedule',slotId:target.id}))
  const confirm = approval(first)
  const second = store.propose(request(item,{type:'refund',amountMinor:1000}))
  assert.equal(store.getProposal(first.id).status,'revoked')
  assert.throws(()=>store.approve(confirm),{code:'approval_required'})
  const nextConfirm = approval(second)
  store.revoke({id:second.id,revision:second.revision,memberId:agent})
  assert.throws(()=>store.approve(nextConfirm),{code:'approval_required'})
  const third = store.propose(request(item,{type:'reschedule',slotId:target.id}))
  const expired = approval(third)
  advance(300000)
  assert.throws(()=>store.approve(expired),{code:'proposal_expired'})
  assert.equal(store.list().refunds.length,0)
  assert.equal(reader.prepare('SELECT revision FROM service_orders WHERE id=?').get(item.id).revision,1)
})

test('refund requests conserve minor units across pending, cancelled and provider-confirmed entries', t=>{
  const {store,reader,agent,slot,order,request,approval}=setup(t)
  let item = order(slot('retail',3600000))
  for (const amountMinor of [0,-1,1.5,'12',NaN]) {
    assert.throws(()=>store.propose(request(item,{type:'refund',amountMinor})),{code:'invalid_service_order'})
  }
  assert.throws(()=>store.propose(request(item,{type:'refund',amountMinor:5001})),{code:'refund_limit'})
  const start = store.propose(request(item,{type:'refund',amountMinor:4500}))
  const approved = store.approve(approval(start))
  assert.equal(approved.refund.status,'pending')
  item = approved.order
  assert.throws(()=>store.propose(request(item,{type:'refund',amountMinor:25})),{code:'service_conflict'})
  assert.equal(store.cancelRefund({id:approved.refund.id,memberId:agent}).status,'cancelled')
  assert.throws(()=>store.confirmRefund({id:approved.refund.id,providerReference:'provider_1'}),{code:'service_conflict'})
  const replacement = store.propose(request(item,{type:'refund',amountMinor:5000}))
  const second = store.approve(approval(replacement))
  assert.equal(store.confirmRefund({id:second.refund.id,providerReference:'provider_1'}).status,'confirmed')
  assert.equal(store.confirmRefund({id:second.refund.id,providerReference:'provider_1'}).status,'confirmed')
  assert.throws(()=>store.cancelRefund({id:second.refund.id,memberId:agent}),{code:'service_conflict'})
  assert.throws(()=>store.propose(request(second.order,{type:'refund',amountMinor:2501})),{code:'refund_limit'})
  assert.equal(reader.prepare("SELECT count(*) AS n FROM service_audit WHERE event='refund_confirmed'").get().n,1)
  assert.equal(reader.prepare("SELECT sum(amountMinor) AS total FROM service_refunds WHERE status='confirmed'").get().total,5000)
})

test('separate stores refuse foreign identifiers and conflicting client retries', t=>{
  const {store,slot,order,request,options}=setup(t)
  const isolated = createServiceOrderStore(':memory:',options)
  t.after(()=>isolated.close())
  const item = order(slot('bike',3600000))
  const input = request(item,{type:'refund',amountMinor:2000})
  const proposal = store.propose(input)
  assert.throws(()=>isolated.propose(input),{code:'order_not_found'})
  assert.equal(isolated.getProposal(proposal.id),null)
  assert.throws(()=>store.propose({...input,amountMinor:2001}),{code:'service_conflict'})
  assert.equal(isolated.list().orders.length,0)
})

test('write contention leaves no partial proposal, and retry releases exactly one refund', t=>{
  const {path,store,reader,slot,order,request,approval}=setup(t)
  const booked = order(slot('logistics',3600000))
  const input = request(booked,{type:'refund',amountMinor:500})
  const peer = new DatabaseSync(path)
  try {
    peer.exec('BEGIN IMMEDIATE')
    assert.throws(()=>store.propose(input),{code:'store_busy'})
    assert.equal(reader.prepare('SELECT count(*) AS n FROM service_proposals').get().n,0)
    peer.exec('ROLLBACK')
    const proposed = store.propose(input)
    assert.equal(store.hasActiveProposal(booked.caseId),true)
    const confirm = approval(proposed)
    peer.exec('BEGIN IMMEDIATE')
    assert.throws(()=>store.approve(confirm),{code:'store_busy'})
    assert.equal(reader.prepare('SELECT count(*) AS n FROM service_refunds').get().n,0)
    peer.exec('ROLLBACK')
    const result = store.approve(confirm)
    assert.equal(store.hasActiveProposal(booked.caseId),false)
    assert.equal(store.getRefund(result.refund.id).caseId,booked.caseId)
    assert.deepEqual(store.approve(confirm),result)
    assert.equal(reader.prepare('SELECT count(*) AS n FROM service_refunds').get().n,1)
  } finally {
    if (peer.isTransaction) peer.exec('ROLLBACK')
    peer.close()
  }
})
