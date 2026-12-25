import {createLookup} from '../../src/knowledge.mjs'

// No provider key is injected into the regression runner. A renamed question
// without an exact match is a missing entry even if live retrieval might find it.
const match = createLookup()
const invalid = () => Object.assign(Error('Invalid comparison'),{code:'invalid_configuration'})

export async function compareVersions(store,{id,baseline,target}) {
  const expected = store.version(id,baseline)
  const current = store.version(id,target)
  if (!expected || !current || baseline>target) throw invalid()
  const rows=[]
  for (const entry of expected.entries) {
    const result=await match(current,entry.question)
    const state=!result.matched?'missing':result.answer===entry.answer?'passed':'changed'
    rows.push({question:entry.question,expected:entry.answer,actual:result.matched?result.answer:null,state})
  }
  const original=new Set(expected.entries.map(e=>e.question.trim().toLowerCase()))
  for (const entry of current.entries) {
    if (original.has(entry.question.trim().toLowerCase())) continue
    const existing=await match(expected,entry.question)
    if (!existing.matched) rows.push({question:entry.question,expected:null,actual:entry.answer,state:'added'})
  }
  const settings=['name','voice','greeting','fallback'].filter(field=>expected[field]!==current[field])
    .map(field=>({field,expected:expected[field],actual:current[field]}))
  const counts={passed:0,missing:0,changed:0,added:0}
  for(const row of rows) counts[row.state]++
  return store.recordRun(id,{baseline,target,at:new Date().toISOString(),rows,counts,settings})
}
