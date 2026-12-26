import assert from 'node:assert/strict'
import {test} from 'node:test'
import {qualitySnapshot} from '../harness/manage/quality-ui.mjs'

test('browser quality filters time and assistant while evaluation and case scopes stay separate',()=>{
  const now=Date.UTC(2026,11,26,16)
  const rows=[
    {agent:'Telecom',startedAt:'2026-12-26T02:00:00.000Z',status:'completed',elapsedMs:60000,timings:[{lastVoicedToEnqueueMs:483}]},
    {agent:'Hotel',startedAt:'2026-12-24T02:00:00.000Z',status:'failed',elapsedMs:120000,timings:[{lastVoicedToEnqueueMs:720}]},
    {agent:'Telecom',startedAt:'2026-12-01T02:00:00.000Z',status:'active'}
  ]
  const result=qualitySnapshot({
    calls:rows,cases:[{industry:'telecom',status:'open'},{industry:'hotel',status:'resolved'}],
    run:{summary:[{mode:'exact',scenarios:[{scenario:'paraphrase',total:3,outcomes:{correct:1,fallback:2}}]}]}
  },{now,days:7,assistant:'Telecom',industry:'hotel'})
  assert.deepEqual([result.board.total,result.board.minutes,result.board.p50],[1,1,483])
  assert.deepEqual(result.countedCases.map(row=>row.count),[0,0,1])
  assert.deepEqual(result.scenariosByMode.map(row=>[row.total,...row.outcomes.map(item=>item.count)]),[[3,1,2]])
})

test('analytics empty state does not invent performance or evaluation results',()=>{
  const {board,countedCases,scenariosByMode}=qualitySnapshot({})
  assert.equal(board.total,0)
  assert.equal(board.p50,null)
  assert.deepEqual(countedCases.map(row=>row.count),[0,0,0])
  assert.deepEqual(scenariosByMode,[])
})
