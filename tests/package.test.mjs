import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

test('Lightsail bundle is runtime-only and cannot overwrite an earlier build', t=>{
  const dir=mkdtempSync(join(tmpdir(),'pourshift-package-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'release.tar.gz')
  const pack=()=>execFileSync(process.execPath,['harness/package.mjs',file],{stdio:'pipe'})
  pack()
  const paths=execFileSync('tar',['-tzf',file],{encoding:'utf8'}).trim().split(/\r?\n/)
  for(const entry of paths.filter(name=>name.startsWith('docs/operations/aws/'))){
    assert.ok(!execFileSync('tar',['-xOzf',file,entry]).includes(13), 'Carriage return in '+entry)
  }
  for(const path of ['src/server.mjs','src/operator/index.html','package-lock.json','package.json','docs/operations/aws/Caddyfile','docs/operations/aws/install.sh'])assert.ok(paths.includes(path),path)
  const fontAssets = ['src/operator/inter.woff2','src/operator/inter-license.txt']
  for (const path of fontAssets) assert.ok(paths.includes(path))
  assert.ok(paths.every(p=>fontAssets.includes(p) || /^(?:src\/[a-z0-9/-]+\.(mjs|css|html)|package(-lock)?\.json|LICENSE|docs\/operations\/aws\/(install\.sh|Caddyfile|pourshift\.service))$/.test(p)), 'unexpected payload')
  assert.throws(pack)
})
