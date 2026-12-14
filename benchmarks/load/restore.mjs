import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { DatabaseSync } from 'node:sqlite'
import { Engine } from '../../src/engine.mjs'
import { ready } from '../../src/readiness.mjs'

const folder=mkdtempSync(join(tmpdir(),'pourshift-restore-'))
const original=join(folder,'from.sqlite'), copy=join(folder,'isolated-restore.sqlite')
const syntheticPin='139246'

function commit(engine,site,hour) {
  assert.equal(engine.step({type:'auth',pin:syntheticPin}).status,'ready')
  const proposal=engine.step({type:'propose',site,hour,source:'synthetic restore rehearsal'})
  assert.equal(proposal.status,'proposed')
  const result=engine.step({type:'confirm',code:proposal.code})
  assert.equal(result.status,'committed')
  return result.receipt
}

try {
  const source=new Engine({path:original,pin:syntheticPin})
  let east, west, backupMs
  try {
    east=commit(source,'East',13)
    const started=performance.now()
    source.db.prepare('VACUUM INTO ?').run(copy)
    backupMs=performance.now()-started
    west=commit(source,'West',12)
  } finally { source.close() }
  const recoveryBegan=performance.now()
  assert.equal(ready(copy),true)
  const integrity=new DatabaseSync(copy,{readOnly:true})
  try { assert.equal(integrity.prepare('PRAGMA integrity_check').get().integrity_check,'ok') }
  finally { integrity.close() }
  const restored=new Engine({path:copy,pin:syntheticPin})
  try {
    assert.equal(restored.step({type:'auth',pin:syntheticPin}).status,'ready')
    assert.equal(restored.step({type:'status',revision:east.revision}).receipt.id,east.id)
    assert.equal(restored.step({type:'status',revision:west.revision}).status,'empty')
    assert.equal(restored.db.prepare("SELECT hour FROM orders WHERE site='West'").get().hour,10)
    assert.equal(restored.db.prepare('SELECT COUNT(*) n FROM receipts').get().n,1)
  } finally { restored.close() }
  console.log(JSON.stringify({backupMs:Number(backupMs.toFixed(2)),
    localRestoreVerificationMs:Number((performance.now()-recoveryBegan).toFixed(2)),integrity:'ok',
    originalReceiptPreserved:true,commitsAfterBackupAbsent:1}))
} finally { rmSync(folder,{recursive:true,force:true}) }
