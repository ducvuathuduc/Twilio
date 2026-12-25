import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomInt } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { Engine } from '../src/engine.mjs'
import { openReceiptReader } from '../src/mcp.mjs'
import { readBatch } from '../src/receipt-feed.mjs'
import { reduceDispatch } from '../src/dispatch-events.mjs'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(),'yardline-events-'))
  const path = join(dir,'sample.sqlite')
  const pin = String(randomInt(100000,1000000))
  const engine = new Engine({path,pin})
  engine.step({type:'auth',pin})
  function change(site,hour,fault) {
    const p = engine.step({type:'propose',site,hour,source:'fixture only'})
    assert.equal(p.status,'proposed')
    return engine.step({type:'confirm',code:p.code,fault})
  }
  change('East',12,'afterWrite')
  const west = change('West',14).receipt
  const east = change('East',13).receipt
  assert.equal(change('East',12,'lostAck').status,'unknown')
  engine.close()
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const scope = {path,tenant:'plant-4',principal:'dispatch-reader',sites:['East']}
  return {scope,west,east}
}

test('feed uses the same read-only scope as MCP and advances only past delivered receipts', t=>{
  const {scope,west,east} = fixture(t)
  const before = readFileSync(scope.path)
  const audit = []
  const first = readBatch({...scope,audit:item=>audit.push(item)},0,1)
  assert.equal(first.events.length,1)
  const event = first.events[0]
  assert.equal(event.id,east.id)
  assert.equal(event.source,'urn:yardline:desk:plant-4')
  assert.equal(event.specversion,'1.0')
  assert.equal(event.time,east.committed_at)
  assert.equal(event.type,'com.yardline.delivery.rescheduled.v1')
  assert.deepEqual(event.data,{site:'East',revision:3,oldHour:11,newHour:13,version:2})
  assert.deepEqual(readBatch(scope,0,1),first)
  const second = readBatch(scope,first.next,1)
  assert.equal(second.next,4)
  assert.equal(second.events[0].data.newHour,12)
  assert.deepEqual(readBatch(scope,4),{next:4,events:[]})
  assert.ok(!JSON.stringify([first,second,audit]).includes(west.id))
  assert.doesNotMatch(JSON.stringify([first,second,audit]),/fixture only|source_hash|sourceHash|transcript|code_hash|pin/i)
  assert.equal(audit[0].operation,'read_batch')
  const reader=openReceiptReader(scope)
  try { assert.equal(reader.get(3).id,event.id) } finally { reader.close() }
  for(const cursor of [-1,1.2,'2',NaN,Infinity])assert.throws(()=>readBatch(scope,cursor))
  for(const limit of [0,101,1.3,'25'])assert.throws(()=>readBatch(scope,0,limit))
  for(const sites of [[],['North'],['West',null],['East','*']])assert.throws(()=>readBatch({...scope,sites}))
  assert.deepEqual(readFileSync(scope.path),before)
})

test('a sample receiver applies the expected prior version once, isolates desks and rejects conflicts', t=>{
  const {scope} = fixture(t)
  const [first,second] = readBatch(scope).events
  const initial = {source:first.source,site:'East',hour:11,version:1}
  assert.equal(reduceDispatch(initial,second).status,'conflict')
  const applied = reduceDispatch(initial,first)
  assert.equal(applied.status,'applied')
  assert.equal(applied.order.hour,13)
  assert.equal(applied.order.version,2)
  assert.equal(reduceDispatch(applied.order,first).status,'duplicate')
  const next=reduceDispatch(applied.order,second)
  assert.equal(next.order.hour,12)
  assert.equal(reduceDispatch(next.order,first).status,'conflict')
  assert.deepEqual(initial,{source:first.source,site:'East',hour:11,version:1})
  for(const bad of [
    {...first,source:'urn:yardline:desk:plant-5'}, {...first,type:'other'}, {...first,data:{...first.data,site:'West'}},
    {...first,data:{...first.data,newHour:20}}, {...first,data:{...first.data,oldHour:12}},
    {...first,data:{...first.data,version:4}}, {...first,id:null}, {...first,data:null}
  ]) {
    assert.notEqual(reduceDispatch(initial,bad).status,'applied')
  }
  assert.equal(reduceDispatch(applied.order,{...first,data:{...first.data,newHour:12}}).status,'conflict')
})
