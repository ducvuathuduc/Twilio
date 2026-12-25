import assert from 'node:assert/strict'
import {test} from 'node:test'
import {filterTools,readCapabilities} from '../harness/manage/tools-ui.mjs'

const source = {
  industries: ['retail','hotel','home-services','hotel'],
  tools: [
    {id:'refund',name:'Refund request',description:'Record the request',enabled:true,
      scope:'Service case approval',requirements:['Approved case'],path:'#cases'},
    {id:'hubspot',name:'HubSpot',description:'Export a case to CRM',enabled:false,
      scope:'CRM task',requirements:['Authorized portal'],path:'#integrations'}
  ]
}

test('Tools display the workspace readiness and scope returned by the server', () => {
  const {industries,tools} = readCapabilities(source)
  assert.deepEqual(industries,['Retail','Hospitality','Home services'])
  assert.deepEqual(tools.map(tool=>[tool.id,tool.enabled,tool.category,tool.path]),[
    ['refund',true,'Service actions','#cases'],
    ['hubspot',false,'Integrations','#integrations']
  ])
  assert.deepEqual(tools[1].requirements,['Authorized portal'])
})

test('Tools filter by readiness and text without changing the configured status', () => {
  const {tools} = readCapabilities(source)
  assert.deepEqual(filterTools(tools,' crm ','disabled').map(tool=>tool.id),['hubspot'])
  assert.deepEqual(filterTools(tools,'CRM','enabled'),[])
  assert.deepEqual(filterTools(tools,'approval','').map(tool=>tool.id),['refund'])
  assert.deepEqual(filterTools(tools,'','enabled').map(tool=>tool.id),['refund'])
  assert.equal(tools.length,2)
})

test('Tools reject ambiguous capabilities and permit only known Studio destinations', () => {
  assert.throws(()=>readCapabilities(null),/Invalid tool capabilities/)
  const [tool] = source.tools
  assert.throws(()=>readCapabilities({...source,tools:[tool,tool]}),/Invalid tool capability/)
  assert.throws(()=>readCapabilities({...source,tools:[{...tool,enabled:'true'}]}),/Invalid tool capability/)
  for (const path of ['javascript:alert(1)', '#unrecognized', ['#cases']]) {
    const {tools} = readCapabilities({...source,tools:[{...tool,path}]})
    assert.equal(tools[0].path,'')
  }
})
