import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync,rmSync,readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

test('the offline sample persists exactly one change across redial, reruns and inspection',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'pourshift-flow-'))
  t.after(()=>rmSync(cwd,{recursive:true}))
  function run(file) {
    const result=spawnSync(process.execPath,[fileURLToPath(new URL('../src/'+file,import.meta.url))],
      {cwd,env:{...process.env,LEDGER_PATH:''},encoding:'utf8',timeout:6000})
    assert.equal(result.status,0,result.stderr)
    return result.stdout
  }
  const first=run('demo.mjs')
  assert.match(first,/V2.*correction.*West.*East/)
  assert.match(first,/Receipt for reference 2.*East.*11 AM.*1 PM/)
  assert.match(run('demo.mjs'),/Receipt for reference 2/)
  const output=run('inspect.mjs')
  assert.match(output,/West.*10:00.*pending.*1/)
  assert.match(output,/East.*13:00.*pending.*2/)
  assert.equal(output.match(/East.*11:00.*13:00/g)?.length,1)
})

test('offline review serializes only the independently read schedule and bounded event evidence', t=>{
  const cwd=mkdtempSync(join(tmpdir(),'pourshift-review-'))
  t.after(()=>rmSync(cwd,{recursive:true,force:true}))
  const r=spawnSync(process.execPath,[fileURLToPath(new URL('../harness/replay/build.mjs',import.meta.url))],
    {cwd,encoding:'utf8',timeout:10000})
  assert.equal(r.status,0,r.stderr)
  const html=readFileSync(join(cwd,'artifacts','pourshift-review.html'),'utf8')
  const frames=JSON.parse(html.match(/<script type="application\/json" id="trace">(.+)<\/script>/)[1])
  assert.deepEqual(frames.map(x=>x.event),['draft','interrupt','replace','commit','recover'])
  assert.deepEqual(frames.map(x=>x.receipts),[0,0,0,1,1])
  assert.deepEqual(frames.map(x=>x.pendingRecovery),[false,false,false,true,false])
  assert.deepEqual(frames.map(x=>x.west),Array(5).fill([10,1]))
  assert.deepEqual(frames.map(x=>x.east),[[11,1],[11,1],[11,1],[13,2],[13,2]])
  assert.match(frames.at(-1).suffix,/^[a-f0-9]{4}$/)
  assert.equal(frames.at(-1).suffix,frames.at(-2).suffix)
  assert.doesNotMatch(JSON.stringify(frames),/pin|challenge|transcript|token|secret|voicePrompt|source_hash/i)
})
