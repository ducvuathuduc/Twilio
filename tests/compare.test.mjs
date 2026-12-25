import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createAssistantStore} from '../harness/manage/assistants-store.mjs'
import {compareVersions} from '../harness/manage/compare.mjs'

test('version comparison identifies additions, missing and changed answers, detects restored content and isolates histories',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'yardline-suites-'))
 const path=join(dir,'suite.sqlite')
 let db=createAssistantStore(path)
 t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})})
 const [initial,other]=db.list().items
 const {id,history,...data}=initial
 const run=(baseline,target)=>compareVersions(db,{id,baseline,target})
 db.save({...data,id,greeting:'Hello!',entries:[
   initial.entries[0],{...initial.entries[1],answer:'New answer.'},{question:'How much is a bell?',answer:'Five dollars.'}
 ]})
 assert.deepEqual((await run(1,2)).counts,{passed:1,changed:1,missing:1,added:1})
 db.restore({id,revision:2,target:1})
 db.close()
 db=createAssistantStore(path)
 assert.deepEqual(db.latestRuns(id)[0].settings.map(r=>r.field),['greeting'])
 assert.equal(db.latestRuns(other.id).length,0)
 assert.deepEqual((await run(1,3)).counts,{passed:3,changed:0,missing:0,added:0})
 await assert.rejects(run(3,1))
 await assert.rejects(run(1,8))
 for(let i=0;i<20;i++)await run(1,3)
 assert.equal(db.latestRuns(id).length,20)
 assert.equal(db.latestRuns(id)[0].run,22)
 assert.equal(db.get(id).revision,3)
})
