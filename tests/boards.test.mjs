import { test } from 'node:test'
import assert from 'node:assert/strict'
import { summarizeBoard } from '../harness/manage/boards-ui.mjs'

const now = Date.parse('2026-12-25T14:00:00Z')
const timed = ms => ({lastVoicedToEnqueueMs:ms})
const calls = [
  {agent:'Support',status:'completed',startedAt:'2026-12-25T13:00:00Z',elapsedMs:60_000,timings:[timed(790),timed(920)]},
  {agent:'Support',status:'active',startedAt:'2026-12-25T14:00:00Z',elapsedMs:120_000,timings:[timed(670)]},
  {agent:'Returns',status:'failed',startedAt:'2026-12-19T00:00:00Z',elapsedMs:60_000,timings:[timed(-1),timed('30'),null]},
  {agent:'Returns',status:'completed',startedAt:'2026-12-18T23:59:59Z',elapsedMs:30_000,timings:[timed(400)]},
  {agent:'Future',status:'completed',startedAt:'2026-12-25T15:00:00Z',elapsedMs:900_000,timings:[]}
]

test('Boards uses UTC date boundaries and actual measured timings',()=>{
  const board = summarizeBoard(calls,{now})
  assert.equal(board.total,3)
  assert.equal(board.minutes,2)
  assert.equal(board.completed,1)
  assert.equal(board.p50,790)
  assert.equal(board.observations,3)
  assert.deepEqual(board.daily.map(day=>day.calls),[1,0,0,0,0,0,2])
  assert.deepEqual(board.assistants,['Returns','Support'])
  assert.deepEqual(board.groups,[
    {agent:'Support',calls:2,completed:1,failed:0},
    {agent:'Returns',calls:1,completed:0,failed:1}
  ])
})

test('Boards applies date range and assistant to every metric',()=>{
  const returns = summarizeBoard(calls,{now,days:30,assistant:'Returns'})
  assert.equal(returns.daily.length,30)
  assert.equal(returns.total,2)
  assert.equal(returns.minutes,1.5)
  assert.equal(returns.p50,400)
  assert.deepEqual(returns.outcomes.map(outcome=>[outcome.id,outcome.calls]),[['completed',1],['failed',1]])
  assert.equal(returns.daily.reduce((sum,day)=>sum+day.calls,0),returns.total)
})

test('Boards distinguishes no timing data from a zero-length response',()=>{
  assert.equal(summarizeBoard([null,{startedAt:'invalid'}],{now}).p50,null)
  assert.equal(summarizeBoard([{...calls[0],timings:[timed(0)]}],{now}).p50,0)
  const empty = summarizeBoard(calls,{now,assistant:'Unknown'})
  assert.equal(empty.total,0)
  assert.equal(empty.p50,null)
  assert.deepEqual(empty.groups,[])
})
