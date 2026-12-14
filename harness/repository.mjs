import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = fileURLToPath(new URL('../', import.meta.url))
const allowed = new Set([
  'README.md','AGENTS.md','ARCHITECTURE.md','LICENSE','package.json','package-lock.json',
  '.agents','.codex','.github','.git','.env.example','.gitignore','.editorconfig','.gitattributes',
  'src','tests','docs','harness','benchmarks','artifacts','node_modules','.samples','coverage','dist'
])
const ignored = new Set(['.git','artifacts','node_modules','.samples','coverage','dist'])
const privateFile = /(^|\/)(node_modules|artifacts|\.samples|coverage|dist|_generated|live)(\/|$)|(^|\/)\.env(?!\.example$)(\.|$)|\.(?:sqlite.*|db.*|wav|mp3|mulaw|pem|key|zip|tgz|tar\.gz|log|tmp)$/i

export function checkRoot(names) {
  return names.filter(name => !allowed.has(name) && !/^(?:\.env(?:\..+)?|pourshift\.sqlite.*|dispatch-snapshot\.html)$/.test(name))
    .map(name => name+': unapproved root entry. Use docs, benchmarks or ignored artifacts.')
}

export function checkTracked(files) {
  return files.filter(name => privateFile.test(name)).map(name => name+': runtime or private file in Git index')
}

export function checkDocs(docs,files) {
  const errors=[], subjects=new Map(), indexed=new Set()
  for(const [file,text] of docs) {
    if (/(?:^|[^\w])[a-z]:[\\/]|(?:^|[\s(])\/(?:Users|home)\//im.test(text)) errors.push(file+': use a relative path instead of an absolute user path')
    for(const [,ref,section] of text.matchAll(/\]\((?!https?:|mailto:)([^\s)#?]*)(?:#([^\s)]+))?\)/g)){
      const target=ref ? posix.join(posix.dirname(file),decodeURIComponent(ref)).replace(/\/$/,'') : file
      if(!files.has(target)) errors.push(file+': broken link to '+ref)
      if(section && docs.has(target)){
        const headings=[...docs.get(target).matchAll(/^#+\s+(.+)$/gm)]
        const anchors=headings.map(([,title])=>title.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N} _-]/gu,'').replaceAll(' ','-'))
        if(!anchors.includes(decodeURIComponent(section)))errors.push(file+': missing section '+ref+'#'+section)
      }
      if(file==='docs/index.md') indexed.add(target)
    }
    if(file.startsWith('docs/specs/')){
      const subject=text.match(/^Subject: ([\w-]+)\s*$/m)?.[1]
      if(!subject) errors.push(file+': declare Subject for the active contract')
      else if(subjects.has(subject)) errors.push(file+': duplicate active subject with '+subjects.get(subject))
      else subjects.set(subject,file)
    }
  }
  for(const file of docs.keys()){
    if(file.startsWith('docs/') && file!=='docs/index.md' && !file.startsWith('docs/exec-plans/') && !indexed.has(file))
      errors.push(file+': not indexed by docs/index.md')
  }
  return errors
}

export function checkImports(file,requests,files,dependencies) {
  const errors=[]
  const core=['src/engine.mjs','src/route.mjs','src/intent.mjs','src/adapters/contract.mjs'].includes(file)
  for(const specifier of requests) {
    const local=specifier.startsWith('.')
    const target=local ? posix.join(posix.dirname(file),specifier) : specifier
    const pkg=specifier.split('/').slice(0,specifier.startsWith('@')?2:1).join('/')
    if(local ? !files.has(target) : !isBuiltin(target) && !dependencies.includes(pkg)){
      errors.push(file+': missing or undeclared dependency '+specifier)
    } else if(file.startsWith('src/') && local && !target.startsWith('src/')){
      errors.push(file+': production cannot load '+target)
    } else if(core && !['node:crypto','src/intent.mjs','src/adapters/contract.mjs','src/adapters/sqlite.mjs'].includes(target)){
      errors.push(file+': domain boundary disallows '+target)
    }
  }
  return errors
}

function inventory(dir='') {
  const entries=[]
  for(const item of readdirSync(resolve(root,dir),{withFileTypes:true})) {
    if(ignored.has(item.name) || item.isSymbolicLink())continue
    const name=posix.join(dir,item.name)
    entries.push(name)
    if(item.isDirectory())entries.push(...inventory(name))
  }
  return entries
}

function check(mode){
  const errors=[]
  const files=new Set(inventory())
  const read=name=>readFileSync(resolve(root,name),'utf8')
  if(mode==='all'){
    errors.push(...checkRoot(readdirSync(root)))
    if(existsSync(resolve(root,'.git'))){
      const tracked=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0')
      errors.push(...checkTracked(tracked))
    }
    for(const name of ['README.md','ARCHITECTURE.md','AGENTS.md','docs/index.md','.codex/hooks.json','.env.example','package-lock.json']){
      if(!files.has(name))errors.push('Missing required entry: '+name)
    }
    for(const name of files){
      if(/^(?:src|benchmarks)\/(?:.*\/)?phase[-_]?\d/i.test(name))errors.push(name+': group by responsibility')
    }
  }
  if(mode!=='architecture'){
    const docs=new Map([...files].filter(x=>x.endsWith('.md')).map(x=>[x,read(x)]))
    errors.push(...checkDocs(docs,files))
  }
  if(mode!=='docs'){
    const manifest=JSON.parse(read('package.json'))
    const deps=Object.keys({...manifest.dependencies,...manifest.devDependencies})
    for(const file of files) {
      if(!file.endsWith('.mjs'))continue
      const module=new vm.SourceTextModule(read(file),{identifier:file})
      errors.push(...checkImports(file,module.moduleRequests.map(request=>request.specifier),files,deps))
    }
  }
  if(errors.length){
    for(const e of errors)console.error(e)
    process.exitCode=1
  }else console.log('Repository '+mode+' checks passed')
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const mode=process.argv[2]??'all'
  if(!['docs','architecture','all'].includes(mode)) throw Error('Expected docs, architecture or all')
  check(mode)
}
