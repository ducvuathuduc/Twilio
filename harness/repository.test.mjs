import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkRoot, checkDocs, checkImports, checkTracked } from './repository.mjs'

test('root hygiene allows known entrypoints and catches unmanaged phases and reports',()=>{
  assert.deepEqual(checkRoot(['ARCHITECTURE.md','package.json','src','.git','README.md']),[])
  assert.equal(checkRoot(['final','phase3','RESULTS_NEW.md']).length,3)
  assert.equal(checkTracked(['artifacts/live/a.raw','.env.example','docs/operations/guide.md','session.sqlite-wal','calls/a.wav']).length,3)
  assert.equal(checkTracked(['.env.local','backup/.env.local','.env.example','.env.local.bak']).length,3)
})

test('links resolve relative to their owner and each active spec needs a unique subject and index route',()=>{
  const items=new Map([
    ['docs/index.md','[One](specs/one.md)'],
    ['docs/specs/one.md','# First\n\nSubject: orders\n[ref](../index.md)'],
    ['docs/specs/two.md','# Second\n\nSubject: orders\n[ref](../not-found.md)\nC:\\Users\\example\\data'],
  ])
  const errors=checkDocs(items,new Set(items.keys())).join('\n')
  for(const diagnosis of ['duplicate','not-found','not indexed','absolute'])assert.match(errors,new RegExp(diagnosis))
})

test('broken local section references and machine paths are actionable',()=>{
  const docs=new Map([['docs/index.md','[check](guide.md#missing-section) [ok](guide.md#bước-1)'],
    ['docs/guide.md','# Bước 1\nUse D:\\MyDesk\\orders.sqlite']])
  const errors=checkDocs(docs,new Set(docs.keys()))
  assert.equal(errors.length,2)
  assert.ok(errors.some(x=>x.includes('missing-section')))
  assert.ok(errors.some(x=>x.includes('absolute')))
})

test('static graph rejects dependencies into providers, evaluation code and missing packages',()=>{
  const names=new Set(['src/engine.mjs','src/cartesia.mjs','tests/a.mjs'])
  const errors=checkImports('src/engine.mjs',['node:crypto','./cartesia.mjs','../tests/a.mjs','./typo.mjs','undeclared'],names,[])
  assert.equal(errors.length,4)
  assert.deepEqual(checkImports('tests/a.mjs',['../src/engine.mjs'],names,[]),[])
})
