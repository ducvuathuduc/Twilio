import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { createAccess } from '../harness/manage/access.mjs'

function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'yardline-access-'))
  const path=join(dir,'access.sqlite')
  const rootToken=randomBytes(32).toString('base64url')
  let now=Date.now()
  const open=()=>createAccess({path,rootToken,clock:()=>now})
  const access=open()
  const root=access.authenticate(rootToken)
  t.after(()=>{access.close();rmSync(dir,{recursive:true,force:true})})
  return {access,root,rootToken,path,open,now:()=>now,advance:ms=>{now+=ms}}
}

test('new organizations have scoped owners and independent member and audit views',t=>{
  const {access,root}=fixture(t)
  const left=access.createOrganization(root,{name:'Bike shop'})
  const right=access.createOrganization(root,{name:'Hotel'})
  const owner=access.authenticate(left.token)
  const other=access.authenticate(right.token)
  assert.equal(owner.organizationId,left.organization.id)
  assert.notEqual(owner.organizationId,other.organizationId)
  assert.equal(root.organizationId,'default')
  assert.deepEqual(access.list(root).members.map(m=>m.id),['root'])
  const editor=access.createMember(owner,{label:'Operations',role:'editor'})
  assert.deepEqual(access.list(other).members.map(m=>m.id),[other.memberId])
  for(const actor of [root,other]){
    assert.throws(()=>access.revokeMember(actor,{id:editor.member.id}),{code:'member_not_found'})
  }
  assert.equal(access.can({...owner},'owner'),false)
  assert.throws(()=>access.createMember({...owner,organizationId:other.organizationId},
    {label:'Operations',role:'admin'}),{code:'forbidden'})
  assert.equal(access.list(other).audit.length,1)
  assert.equal(access.list(root).audit.length,2)
  assert.ok(Object.isFrozen(owner))
})

test('role scope, expiration and revocation are enforced against existing principals',t=>{
  const {access,root,advance,now}=fixture(t)
  const admin=access.createMember(root,{label:'Admin',role:'admin'})
  const principal=access.authenticate(admin.token)
  const viewer=access.createMember(principal,{label:'Viewer',role:'viewer',expiresAt:new Date(now()+1000).toISOString()})
  const viewerPrincipal=access.authenticate(viewer.token)
  assert.equal(access.can(viewerPrincipal,'read'),true)
  assert.equal(access.can(viewerPrincipal,'edit'),false)
  assert.equal(access.can(principal,'edit'),true)
  assert.throws(()=>access.list(viewerPrincipal),{code:'forbidden'})
  assert.throws(()=>access.createMember(principal,{label:'Escalation check',role:'admin'}),{code:'forbidden_role'})
  assert.throws(()=>access.createOrganization(principal,{name:'Another workspace'}),{code:'forbidden'})
  assert.throws(()=>access.revokeMember(principal,{id:admin.member.id}),{code:'forbidden_role'})
  assert.throws(()=>access.createMember(principal,{label:'Past date',role:'editor',expiresAt:'2000-01-01'}),{code:'invalid_expiry'})
  advance(1000)
  assert.equal(access.authenticate(viewer.token),null)
  assert.equal(access.can(viewerPrincipal,'read'),false)
  assert.deepEqual(access.revokeMember(root,{id:admin.member.id}),{revoked:true})
  assert.equal(access.authenticate(admin.token),null)
  assert.equal(access.can(principal,'read'),false)
  assert.throws(()=>access.list(principal),{code:'forbidden'})
  access.revokeMember(root,{id:admin.member.id})
  assert.equal(access.list(root).audit.filter(row=>row.action==='member_revoked').length,1)
})

test('membership survives restart and the database and audit contain no bearer secrets',t=>{
  const {access,root,rootToken,path,open}=fixture(t)
  const created=access.createOrganization(root,{name:'Private tenant'})
  access.close()
  const reopened=open()
  try{
    const owner=reopened.authenticate(created.token)
    assert.equal(owner.role,'owner')
    const listing=JSON.stringify(reopened.list(owner))
    assert.ok(!listing.includes(created.token))
    const reader=new DatabaseSync(path,{readOnly:true})
    try {
      const hashes=reader.prepare('SELECT token_hash FROM access_members').all()
      assert.equal(hashes.length,1)
      assert.equal(hashes[0].token_hash.length,32)
      const dump=JSON.stringify(reader.prepare('SELECT * FROM access_audit').all())
      assert.ok(!dump.includes(created.token) && !dump.includes(rootToken))
    }finally{reader.close()}
    assert.equal(reopened.authenticate('Bearer '+created.token),null)
    assert.equal(reopened.can(root,'owner'),false)
  }finally{reopened.close()}
})

test('an access directory opened elsewhere sees revocation before using an existing principal',t=>{
  const {access,root,open}=fixture(t)
  const editor=access.createMember(root,{label:'Editor',role:'editor'})
  const parallel=open()
  try {
    const existing=parallel.authenticate(editor.token)
    assert.equal(parallel.can(existing,'edit'),true)
    access.revokeMember(root,{id:editor.member.id})
    assert.equal(parallel.authenticate(editor.token),null)
    assert.equal(parallel.can(existing,'edit'),false)
  }finally{parallel.close()}
})
