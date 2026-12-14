import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync,rmSync } from 'node:fs'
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
