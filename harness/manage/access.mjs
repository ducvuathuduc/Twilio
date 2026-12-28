import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const permissions = {
  owner: new Set(['read', 'edit', 'manage', 'owner']),
  admin: new Set(['read', 'edit', 'manage']),
  editor: new Set(['read', 'edit']),
  viewer: new Set(['read'])
}
const defaultId = 'default'
const rootId = 'root'
const day = 86_400_000
const digest = token => createHash('sha256').update(token).digest()
const iso = value => new Date(value).toISOString()
const bearer = /^[a-zA-Z0-9_-]{43,128}$/

function fail(status, code) {
  throw Object.assign(new Error(code), { status, code })
}

function label(value) {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)) fail(400, 'invalid_label')
  const name = value.trim()
  if (!name || name.length > 80) fail(400, 'invalid_label')
  return name
}

function member(row) {
  return {
    id: row.id, label: row.label, role: row.role, createdAt: iso(row.created),
    expiresAt: row.expires === null ? null : iso(row.expires),
    revokedAt: row.revoked === null ? null : iso(row.revoked)
  }
}

export function createAccess({path, rootToken, clock=Date.now}) {
  if (typeof rootToken !== 'string' || !bearer.test(rootToken)) fail(500, 'access_unconfigured')
  const rootHash = digest(rootToken)
  const db = new DatabaseSync(path, {allowExtension:false, timeout:500})
  const issued = new WeakSet()
  let closed = false

  function transaction(run) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = run()
      db.exec('COMMIT')
      return result
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK')
      throw error
    }
  }

  try {
    transaction(()=>{
      db.exec(`
        CREATE TABLE IF NOT EXISTS access_organizations (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, created INTEGER NOT NULL
        ) STRICT;
        CREATE TABLE IF NOT EXISTS workspace_privacy (
          organization TEXT PRIMARY KEY REFERENCES access_organizations(id),
          revision INTEGER NOT NULL, local_matching INTEGER NOT NULL, chat_metadata INTEGER NOT NULL
        ) STRICT;
        CREATE TABLE IF NOT EXISTS access_members (
          organization TEXT NOT NULL REFERENCES access_organizations(id),
          id TEXT NOT NULL, label TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('owner','admin','editor','viewer')),
          token_hash BLOB NOT NULL UNIQUE, created INTEGER NOT NULL, expires INTEGER, revoked INTEGER,
          PRIMARY KEY (organization,id)
        ) STRICT;
        CREATE TABLE IF NOT EXISTS access_audit (
          sequence INTEGER PRIMARY KEY, organization TEXT NOT NULL REFERENCES access_organizations(id),
          action TEXT NOT NULL, at INTEGER NOT NULL, actor_id TEXT NOT NULL, target_id TEXT
        ) STRICT;
        CREATE INDEX IF NOT EXISTS scoped_access_audit ON access_audit(organization,sequence);
      `)
      db.prepare('INSERT OR IGNORE INTO access_organizations VALUES (?,?,?)').run(defaultId,'Default workspace',clock())
    })
  } catch (error) {
    db.close()
    throw error
  }

  const organizationById = db.prepare('SELECT id,name,created FROM access_organizations WHERE id=?')
  const findToken = db.prepare(`SELECT m.*, o.name AS organization_name FROM access_members m
    JOIN access_organizations o ON m.organization=o.id WHERE token_hash=?`)
  const memberById = db.prepare('SELECT * FROM access_members WHERE organization=? AND id=?')
  const insertMember = db.prepare('INSERT INTO access_members VALUES (?,?,?,?,?,?,?,?)')
  const insertAudit = db.prepare(`INSERT INTO access_audit (organization,action,at,actor_id,target_id)
    VALUES (?,?,?,?,?)`)
  const active = (row,now) => row && row.revoked===null && (row.expires===null || now<row.expires)
  function principal(organizationId, organizationName, memberId, role) {
    const value = Object.freeze({organizationId,organizationName,memberId,role})
    issued.add(value)
    return value
  }
  function authenticate(token) {
    if (closed || typeof token !== 'string' || !bearer.test(token)) return null
    const hash = digest(token)
    if (timingSafeEqual(hash,rootHash)) {
      return principal(defaultId,organizationById.get(defaultId).name,rootId,'owner')
    }
    const row = findToken.get(hash)
    if (!active(row,clock())) return null
    return principal(row.organization,row.organization_name,row.id,row.role)
  }
  function can(actor, permission) {
    if (closed || !issued.has(actor) || !permissions[actor.role].has(permission)) return false
    if (actor.memberId===rootId) return actor.organizationId===defaultId
    return Boolean(active(memberById.get(actor.organizationId,actor.memberId),clock()))
  }
  function requirePermission(actor, permission) {
    if (!can(actor,permission)) fail(403,'forbidden')
  }
  function provision(organizationId, name, role, expires, now) {
    const token = randomBytes(32).toString('base64url')
    const id = randomUUID()
    insertMember.run(organizationId,id,name,role,digest(token),now,expires,null)
    return {member:member(memberById.get(organizationId,id)),token}
  }

  function privacy(actor){
    requirePermission(actor,'read')
    const row=db.prepare('SELECT * FROM workspace_privacy WHERE organization=?').get(actor.organizationId)
    return {revision:row?.revision??0,localMatching:row?.local_matching===1,storeChatMetadata:row?.chat_metadata!==0}
  }
  return {
    authenticate,
    can,
    privacy,
    savePrivacy(actor,input){
      return transaction(()=>{
        requirePermission(actor,'manage')
        const {revision,localMatching,storeChatMetadata}=input
        if(Object.keys(input).length!==3||typeof localMatching!=='boolean'||typeof storeChatMetadata!=='boolean'||
          revision!==privacy(actor).revision)fail(409,'invalid_configuration')
        db.prepare('INSERT OR REPLACE INTO workspace_privacy VALUES(?,?,?,?)')
          .run(actor.organizationId,revision+1,Number(localMatching),Number(storeChatMetadata))
        insertAudit.run(actor.organizationId,'privacy_updated',clock(),actor.memberId,null)
        return privacy(actor)
      })
    },
    list(actor) {
      requirePermission(actor,'manage')
      const {organizationId}=actor
      const {id,name,created}=organizationById.get(organizationId)
      const members=db.prepare(`SELECT id,label,role,created,expires,revoked
        FROM access_members WHERE organization=? ORDER BY created DESC, id`).all(id).map(member)
      if (id===defaultId) members.unshift(member({
        id:rootId,label:'Workspace owner',role:'owner',created,expires:null,revoked:null
      }))
      const audit=db.prepare(`SELECT action,at,actor_id,target_id FROM access_audit
        WHERE organization=? ORDER BY sequence DESC LIMIT 100`).all(id).map(row=>({
        action:row.action,at:iso(row.at),actorId:row.actor_id,targetId:row.target_id
      }))
      return {organization:{id,name},members,audit}
    },
    createOrganization(actor,{name}={}) {
      return transaction(()=>{
        requirePermission(actor,'owner')
        const organization={id:randomUUID(),name:label(name)}
        const now=clock()
        db.prepare('INSERT INTO access_organizations VALUES (?,?,?)').run(organization.id,organization.name,now)
        const result=provision(organization.id,'Workspace owner','owner',null,now)
        insertAudit.run(actor.organizationId,'organization_created',now,actor.memberId,organization.id)
        insertAudit.run(organization.id,'owner_provisioned',now,result.member.id,result.member.id)
        return {organization,...result}
      })
    },
    createMember(actor,{label:name,role,expiresAt}={}) {
      return transaction(()=>{
        requirePermission(actor,'manage')
        const roles=actor.role==='owner'?['admin','editor','viewer']:['editor','viewer']
        if(!roles.includes(role))fail(403,'forbidden_role')
        const now=clock()
        const expires=expiresAt===undefined || expiresAt==='' ? now+30*day : Date.parse(expiresAt)
        if ((expiresAt!==undefined && typeof expiresAt!=='string') ||
          !Number.isFinite(expires) || expires<=now || expires>now+90*day) fail(400,'invalid_expiry')
        const result=provision(actor.organizationId,label(name),role,expires,now)
        insertAudit.run(actor.organizationId,'member_provisioned',now,actor.memberId,result.member.id)
        return result
      })
    },
    revokeMember(actor,{id}={}) {
      return transaction(()=>{
        requirePermission(actor,'manage')
        const selected=typeof id==='string' && memberById.get(actor.organizationId,id)
        if(!selected)fail(404,'member_not_found')
        if(selected.role==='owner' || (actor.role==='admin' && selected.role==='admin'))fail(403,'forbidden_role')
        const now=clock()
        if(selected.revoked===null) {
          db.prepare('UPDATE access_members SET revoked=? WHERE organization=? AND id=? AND revoked IS NULL')
            .run(now,actor.organizationId,id)
          insertAudit.run(actor.organizationId,'member_revoked',now,actor.memberId,id)
        }
        return {revoked:true}
      })
    },
    close() {
      if(closed)return
      closed=true
      db.close()
    }
  }
}
