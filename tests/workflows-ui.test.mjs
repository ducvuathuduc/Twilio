import {test} from 'node:test'
import assert from 'node:assert/strict'
import {workflowOutcome} from '../harness/manage/workflows-ui.mjs'

test('workflow preview follows provider-approved result and guidance states',()=>{
  assert.deepEqual(workflowOutcome({matched:true,answer:'Open until five.'}),{
    step:'answer',label:'Approved answer',answer:'Open until five.'
  })
  assert.deepEqual(workflowOutcome({matched:false,intent:'private-account',answer:'Use secure support.'}),{
    step:'guidance',label:'Account privacy',answer:'Use secure support.'
  })
  assert.equal(workflowOutcome({matched:false,answer:'Ask the front desk.'}).step,'fallback')
  assert.equal(workflowOutcome({matched:false,intent:'constructor',answer:'Ask the front desk.'}).step,'fallback')
  assert.throws(()=>workflowOutcome({matched:'true',answer:'Unknown'}),/Invalid workflow response/)
})
