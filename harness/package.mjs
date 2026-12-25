import {execFileSync} from 'node:child_process'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {scanSecrets} from './gates.mjs'

const root=join(import.meta.dirname,'..')
const files=['package.json','package-lock.json','LICENSE','docs/operations/aws/Caddyfile',
  'docs/operations/aws/pourshift.service','docs/operations/aws/install.sh']
for(const path of files.filter(name=>name.startsWith('docs/operations/aws/'))){
  if(readFileSync(join(root,path)).includes(13))throw Error('Linux deployment files must use LF. Check '+path)
}
function include(dir) {
  for(const entry of readdirSync(join(root,dir),{withFileTypes:true})){
    const path=dir+'/'+entry.name
    if(entry.isDirectory() && ['src/operator','src/adapters'].includes(path))include(path)
    else if(entry.isFile() && ['src/operator/inter.woff2','src/operator/inter-license.txt'].includes(path))files.push(path)
    else if(entry.isFile() && /^[a-z0-9-]+\.(?:mjs|html|css)$/.test(entry.name))files.push(path)
    else throw Error('Unexpected runtime entry. Review src before packaging.')
  }
}
include('src')
if(scanSecrets(root).length)throw Error('Run npm run check:secrets before packaging')
const output=process.argv[2]
if(!output?.endsWith('.tar.gz'))throw Error('Supply a new .tar.gz destination')
const archive=execFileSync('tar',['-czf','-',...files],{cwd:root,maxBuffer:8*1024*1024})
writeFileSync(output,archive,{flag:'wx',mode:0o600})
console.log('SHA256',createHash('sha256').update(readFileSync(output)).digest('hex'))
