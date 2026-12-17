import {execFileSync}from'node:child_process'
import {fileURLToPath}from'node:url'
import {mkdirSync,readFileSync,writeFileSync}from'node:fs'
import {createHash}from'node:crypto'
const load=name=>readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n')
const path=fileURLToPath(new URL('../../src/demo.mjs',import.meta.url))
const log=execFileSync(process.execPath,[path,'--trace'],{encoding:'utf8',windowsHide:true})
const id=log.match(/Snapshot source \.samples\/([0-9a-f-]{36})\.sqlite/)?.[1]
if(!id)throw Error('Missing isolated demo snapshot')
const rows=JSON.parse(readFileSync('.samples/'+id+'.json','utf8'))
if(rows.length!==5||rows.at(-1).pendingRecovery||rows.at(-1).receipts!==1)throw Error('Incomplete replay')
const code=load('./view.mjs')
const digest=createHash('sha256').update(code).digest('base64')
const html=load('./template.html').replace('SCRIPT_HASH',digest).replace('REVIEW_CSS',()=>load('./view.css'))
  .replace('TRACE_DATA',()=>JSON.stringify(rows).replaceAll('<','\\u003c')).replace('REVIEW_SCRIPT',()=>code)
mkdirSync('artifacts',{recursive:true})
writeFileSync('artifacts/pourshift-review.html',html)
console.log('Open artifacts/pourshift-review.html to step through the offline SQLite run.')
