import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exercise } from '../benchmarks/provider-smoke.mjs'

function fixture(text) {
  const audio=Buffer.alloc(160,255)
  const lab={
    async synthesize({onChunk}) {onChunk?.(audio); return {audio,timing:{firstChunkMs:1}}},
    async transcribe() {return {text,timing:{firstFinalMs:1}}},
    usage:()=>({reservedCredits:10})
  }
  const request=async (_url,{body})=>{
    const tool=JSON.parse(body).tools
    const args=JSON.stringify({type:'propose',site:'East',hour:13})
    return {ok:true,json:async()=>({status:'completed',usage:{input_tokens:100,output_tokens:8},
      output:[tool?{type:'function_call',name:'route_turn',arguments:args}
        :{type:'message',status:'completed',role:'assistant',content:[{type:'output_text',text:args}]}]})}
  }
  return {lab,request,apiKey:'fixture-only'}
}

test('limited cross-provider path measures both calls and records only the approved synthetic effect',async()=>{
  const report=await exercise(fixture('Keep West. Move East to one PM.'))
  assert.equal(report.status,'VERIFIED SYNTHETIC FLOW')
  assert.equal(report.stage,'verified')
  assert.equal(report.recovered,true)
  assert.equal(report.unchangedWest,true)
  assert.equal(report.modelCalls,2)
  assert.equal(report.writes,1)
  assert.equal(report.inputTokens,200)
  assert.ok(!JSON.stringify(report).includes('fixture-only'))
})
test('a provider mismatch cannot reach synthetic approval',async()=>{
  const report=await exercise(fixture('Move West to noon'))
  assert.equal(report.status,'STOPPED')
  assert.equal(report.stage,'proposal')
  assert.equal(report.writes,0)
})
