import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomInt} from 'node:crypto'
import {fileURLToPath} from 'node:url'

test('studio exposes only a private local link to the isolated handset and keeps provider credentials out of pages',
  {timeout:12000},async t=>{
    const cwd=mkdtempSync(join(tmpdir(),'yardline-studio-'))
    const program=fileURLToPath(new URL('../harness/handset/start.mjs',import.meta.url))
    const child=spawn(process.execPath,[program,'--studio'],{
      cwd,windowsHide:true,stdio:['ignore','pipe','pipe'],
      env:{SystemRoot:process.env.SystemRoot??'',DEMO_PIN:String(randomInt(100000,1000000)),
        CARTESIA_API_KEY:'private-speech-fixture',OPENAI_API_KEY:'private-model-fixture'}
    })
    const closed=once(child,'close')
    t.after(async()=>{
      if(child.exitCode===null)child.kill()
      await closed
      rmSync(cwd,{recursive:true,force:true})
    })
    const timeout=setTimeout(()=>child.kill(),8000)
    t.after(()=>clearTimeout(timeout))
    let log=''
    for await(const chunk of child.stdout){
      log+=chunk
      if(log.includes('Yardline at'))break
    }
    const [privateUrl,studio]=log.match(/http:\/\/127\.0\.0\.1:\d+/g)??[]
    assert.ok(privateUrl&&studio&&privateUrl!==studio)
    const get=async url=>{
      const response=await fetch(url)
      assert.equal(response.status,200)
      const text=await response.text()
      assert.doesNotMatch(text,/private-(speech|model)-fixture/)
      return text
    }
    assert.ok((await get(studio+'/assistants')).includes('href="'+privateUrl+'/" data-live="true"'))
    assert.ok((await get(studio)).includes('Start live call'))
    assert.ok((await get(privateUrl)).includes('id="voice-choice"'))
    assert.equal((await fetch(studio+'/call')).status,404)
    assert.equal((await fetch(privateUrl+'/api/orders')).status,404)
  })
