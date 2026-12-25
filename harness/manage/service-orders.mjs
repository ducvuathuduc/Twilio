import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { caseIndustries } from './cases.mjs'

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const validId = value => typeof value === 'string' && uuid.test(value)
const validMember = value => value === 'root' || value === 'owner' || validId(value)
const validRevision = value => Number.isSafeInteger(value) && value >= 1
const finiteMinorAmount = value => Number.isSafeInteger(value) && value >= 0 && value <= 100_000_000
const isIndustry = value => caseIndustries.includes(value)
const validCurrency = value => typeof value === 'string' && /^[A-Z]{3}$/.test(value)
const validStart = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value
const approvalWindowMs = 5 * 60 * 1000
const proposalFields = 'id, requestId, orderId, caseId, revision, memberId, type, slotId, amountMinor, status, expiresAt'

function failure(code) {
  return Object.assign(new Error(code), {code})
}

function requireValid(condition) {
  if (!condition) throw failure('invalid_service_order')
}

function checkKeys(input, names) {
  requireValid(input && typeof input === 'object' && !Array.isArray(input) &&
    Object.keys(input).length === names.length && names.every(key => Object.hasOwn(input, key)))
}

function storageError(error) {
  if (!error?.code?.startsWith('ERR_SQLITE_')) return error
  const status = error.errcode & 255
  return failure(status === 5 || status === 6 ? 'store_busy' : 'store_unavailable')
}

// Each instance belongs to one authorized workspace. The caller resolves the
// active case, actor and readback delivery before invoking this store.
export function createServiceOrderStore(path, {clock = Date.now, refundLimitMinor = 100_000} = {}) {
  requireValid(typeof path === 'string' && path.length > 0 && typeof clock === 'function' &&
    finiteMinorAmount(refundLimitMinor) && refundLimitMinor > 0)

  const db = new DatabaseSync(path, {allowExtension: false, timeout: 150})
  function write(operation) {
    try {
      db.exec('BEGIN IMMEDIATE')
    } catch (error) {
      throw storageError(error)
    }
    try {
      const result = operation()
      db.exec('COMMIT')
      return result
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK')
      throw storageError(error)
    }
  }

  try {
    write(() => db.exec(`
      CREATE TABLE IF NOT EXISTS service_slots (
        id TEXT PRIMARY KEY,
        industry TEXT NOT NULL,
        startsAt TEXT NOT NULL,
        capacity INTEGER NOT NULL CHECK(capacity BETWEEN 1 AND 1000),
        UNIQUE(industry, startsAt)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS service_orders (
        id TEXT PRIMARY KEY,
        caseId TEXT NOT NULL UNIQUE,
        industry TEXT NOT NULL,
        slotId TEXT NOT NULL REFERENCES service_slots(id),
        paidMinor INTEGER NOT NULL CHECK(paidMinor BETWEEN 0 AND 100000000),
        currency TEXT NOT NULL,
        revision INTEGER NOT NULL CHECK(revision > 0)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS service_orders_slot ON service_orders(slotId);
      CREATE TABLE IF NOT EXISTS service_proposals (
        id TEXT PRIMARY KEY,
        requestId TEXT NOT NULL UNIQUE,
        orderId TEXT NOT NULL REFERENCES service_orders(id),
        caseId TEXT NOT NULL,
        revision INTEGER NOT NULL CHECK(revision > 0),
        memberId TEXT NOT NULL,
        type TEXT NOT NULL,
        slotId TEXT REFERENCES service_slots(id),
        amountMinor INTEGER,
        status TEXT NOT NULL CHECK(status IN ('pending','revoked','approved')),
        expiresAt INTEGER NOT NULL,
        summary TEXT NOT NULL,
        readbackId TEXT,
        receipt TEXT,
        CHECK((type='reschedule' AND slotId IS NOT NULL AND amountMinor IS NULL)
          OR (type='refund' AND slotId IS NULL AND amountMinor IS NOT NULL AND amountMinor > 0)),
        CHECK((status='approved')=(receipt IS NOT NULL))
      ) STRICT;
      CREATE UNIQUE INDEX IF NOT EXISTS service_current_proposal
        ON service_proposals(orderId) WHERE status='pending';
      CREATE TABLE IF NOT EXISTS service_refunds (
        id TEXT PRIMARY KEY,
        orderId TEXT NOT NULL REFERENCES service_orders(id),
        proposalId TEXT NOT NULL UNIQUE REFERENCES service_proposals(id),
        amountMinor INTEGER NOT NULL CHECK(amountMinor > 0),
        currency TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending','confirmed','cancelled')),
        providerReference TEXT UNIQUE,
        CHECK((status='confirmed')=(providerReference IS NOT NULL))
      ) STRICT;
      CREATE UNIQUE INDEX IF NOT EXISTS service_current_refund
        ON service_refunds(orderId) WHERE status='pending';
      CREATE TABLE IF NOT EXISTS service_audit (
        sequence INTEGER PRIMARY KEY,
        entityId TEXT NOT NULL,
        actor TEXT NOT NULL,
        event TEXT NOT NULL,
        happenedAt INTEGER NOT NULL
      ) STRICT;`))
  } catch (error) {
    db.close()
    throw error
  }

  const findSlot = db.prepare('SELECT * FROM service_slots WHERE id=?')
  const findOrder = db.prepare('SELECT * FROM service_orders WHERE id=?')
  const byCase = db.prepare('SELECT id FROM service_orders WHERE caseId=?')
  const findProposal = db.prepare('SELECT * FROM service_proposals WHERE id=?')
  const byRequest = db.prepare('SELECT * FROM service_proposals WHERE requestId=?')
  const pendingProposal = db.prepare("SELECT * FROM service_proposals WHERE orderId=? AND status='pending'")
  const findRefund = db.prepare('SELECT * FROM service_refunds WHERE id=?')
  const countSlot = db.prepare('SELECT count(*) AS occupied FROM service_orders WHERE slotId=?')
  const sumRefund = db.prepare("SELECT coalesce(sum(amountMinor),0) AS total, count(CASE WHEN status='pending' THEN 1 END) AS pending FROM service_refunds WHERE orderId=? AND status<>'cancelled'")
  const insertAudit = db.prepare('INSERT INTO service_audit(entityId,actor,event,happenedAt) VALUES(?,?,?,?)')
  const revokeProposal = db.prepare("UPDATE service_proposals SET status='revoked',readbackId=NULL WHERE id=?")

  function now() {
    const value = clock()
    if (!Number.isSafeInteger(value) || value < 0 || value > 8.64e15 - approvalWindowMs) throw failure('store_unavailable')
    return value
  }
  function audit(entity, actor, event, time) {
    insertAudit.run(entity, actor, event, time)
  }
  function cleanProposal(row) {
    if (!row) return null
    const {summary, readbackId, receipt, ...visible} = row
    return visible
  }
  function slotFor(id, industry, time, checkCapacity) {
    const slot = findSlot.get(id)
    if (!slot || slot.industry !== industry) throw failure('slot_not_found')
    if (Date.parse(slot.startsAt) <= time) throw failure('service_conflict')
    if (checkCapacity && countSlot.get(id).occupied >= slot.capacity) throw failure('slot_full')
    return slot
  }
  function validateTargets(order, {slotId, amountMinor}, time) {
    if (slotId !== null) {
      if (slotId === order.slotId) throw failure('service_conflict')
      return slotFor(slotId, order.industry, time, true)
    }
    const {total, pending} = sumRefund.get(order.id)
    if (pending) throw failure('service_conflict')
    if (amountMinor > refundLimitMinor || amountMinor > order.paidMinor - total) {
      throw failure('refund_limit')
    }
    return null
  }
  function ownedProposal(id, memberId) {
    const proposal = findProposal.get(id)
    if (!proposal) throw failure('proposal_not_found')
    if (proposal.memberId !== memberId) throw failure('service_conflict')
    return proposal
  }
  function currentOrder(proposal, time) {
    if (proposal.status !== 'pending') throw failure('service_conflict')
    if (time >= proposal.expiresAt) throw failure('proposal_expired')
    const order = findOrder.get(proposal.orderId)
    if (!order || order.caseId !== proposal.caseId || order.revision !== proposal.revision) {
      throw failure('service_conflict')
    }
    return order
  }

  return {
    list() {
      return {
        slots: db.prepare(`SELECT s.*, s.capacity - (SELECT COUNT(*) FROM service_orders o
          WHERE o.slotId=s.id) AS remaining FROM service_slots s
          ORDER BY s.startsAt,s.id LIMIT 200`).all(),
        orders: db.prepare('SELECT * FROM service_orders ORDER BY rowid DESC LIMIT 200').all(),
        proposals: db.prepare(`SELECT ${proposalFields} FROM service_proposals ORDER BY rowid DESC LIMIT 200`).all(),
        refunds: db.prepare('SELECT id,orderId,proposalId,amountMinor,currency,status FROM service_refunds ORDER BY rowid DESC LIMIT 200').all()
      }
    },
    getProposal(id) {
      requireValid(validId(id))
      return cleanProposal(findProposal.get(id))
    },
    hasActiveProposal(caseId) {
      requireValid(validId(caseId))
      return Boolean(db.prepare(`SELECT 1 FROM service_proposals
        WHERE caseId=? AND status='pending' AND expiresAt>? LIMIT 1`).get(caseId, now()))
    },
    getRefund(id) {
      requireValid(validId(id))
      const row = db.prepare(`SELECT r.id,r.orderId,r.proposalId,r.amountMinor,r.currency,r.status,o.caseId
        FROM service_refunds r JOIN service_orders o ON o.id=r.orderId WHERE r.id=?`).get(id)
      return row ? {...row} : null
    },
    createSlot(input) {
      checkKeys(input, ['id','industry','startsAt','capacity'])
      const {id, industry, startsAt, capacity} = input
      requireValid(validId(id) && isIndustry(industry) && validStart(startsAt) &&
        Number.isSafeInteger(capacity) && capacity >= 1 && capacity <= 1000)
      return write(() => {
        const existing = findSlot.get(id)
        if (existing) {
          if (existing.industry !== industry || existing.startsAt !== startsAt || existing.capacity !== capacity) {
            throw failure('service_conflict')
          }
          return existing
        }
        const time = now()
        if (Date.parse(startsAt) <= time ||
            db.prepare('SELECT 1 FROM service_slots WHERE industry=? AND startsAt=?').get(industry, startsAt)) {
          throw failure('service_conflict')
        }
        const result = db.prepare('INSERT INTO service_slots VALUES(?,?,?,?) RETURNING *')
          .get(id, industry, startsAt, capacity)
        audit(id, 'workspace', 'slot_created', time)
        return result
      })
    },
    createOrder(input) {
      checkKeys(input, ['id','caseId','industry','slotId','paidMinor','currency'])
      const {id, caseId, industry, slotId, paidMinor, currency} = input
      requireValid([id, caseId, slotId].every(validId) && isIndustry(industry) &&
        finiteMinorAmount(paidMinor) && validCurrency(currency))
      return write(() => {
        const existing = findOrder.get(id)
        if (existing) {
          if (existing.revision === 1 && existing.caseId === caseId && existing.industry === industry &&
              existing.slotId === slotId && existing.paidMinor === paidMinor && existing.currency === currency) return existing
          throw failure('service_conflict')
        }
        const time = now()
        if (byCase.get(caseId)) throw failure('service_conflict')
        slotFor(slotId, industry, time, true)
        const order = db.prepare('INSERT INTO service_orders VALUES(?,?,?,?,?,?,1) RETURNING *')
          .get(id, caseId, industry, slotId, paidMinor, currency)
        audit(id, 'workspace', 'order_created', time)
        return order
      })
    },
    // The host can cancel only an undispatched refund. A future dispatcher
    // must claim an entry before sending it to a provider.
    cancelRefund(input) {
      checkKeys(input, ['id','memberId'])
      const {id, memberId} = input
      requireValid(validId(id) && validMember(memberId))
      return write(() => {
        const refund = findRefund.get(id)
        if (!refund) throw failure('refund_not_found')
        if (refund.status === 'confirmed') throw failure('service_conflict')
        if (refund.status === 'cancelled') return refund
        const cancelled = db.prepare("UPDATE service_refunds SET status='cancelled' WHERE id=? RETURNING *").get(id)
        audit(id, memberId, 'refund_cancelled', now())
        return cancelled
      })
    },
    propose(input) {
      const isReschedule = input?.type === 'reschedule'
      checkKeys(input, ['requestId','orderId','caseId','revision','memberId','type',isReschedule?'slotId':'amountMinor'])
      const {requestId, orderId, caseId, revision, memberId, type, slotId = null, amountMinor = null} = input
      requireValid([requestId, orderId, caseId].every(validId) && validRevision(revision) && validMember(memberId) &&
        (isReschedule ? validId(slotId) : type === 'refund' && finiteMinorAmount(amountMinor) && amountMinor > 0))
      return write(() => {
        const previous = byRequest.get(requestId)
        if (previous) {
          const same = previous.orderId === orderId && previous.caseId === caseId && previous.revision === revision &&
            previous.memberId === memberId && previous.type === type && previous.slotId === slotId && previous.amountMinor === amountMinor
          if (!same) throw failure('service_conflict')
          return cleanProposal(previous)
        }
        const order = findOrder.get(orderId)
        if (!order || order.caseId !== caseId) throw failure('order_not_found')
        if (order.revision !== revision) throw failure('service_conflict')
        const time = now()
        const target = validateTargets(order, {slotId, amountMinor}, time)
        const pending = pendingProposal.get(orderId)
        if (pending) {
          if (pending.memberId !== memberId && pending.expiresAt > time) throw failure('service_conflict')
          revokeProposal.run(pending.id)
          audit(pending.id, memberId, 'proposal_revoked', time)
        }
        const id = randomUUID()
        const summary = target
          ? 'Move order ' + orderId + ' for case ' + caseId + ' from ' + findSlot.get(order.slotId).startsAt +
            ' to ' + target.startsAt + ' UTC.'
          : 'Request a refund of ' + amountMinor + ' minor units of ' + order.currency + ' for order ' +
            orderId + ' and case ' + caseId + '. Provider confirmation will be pending.'
        db.prepare(`INSERT INTO service_proposals
          (id,requestId,orderId,caseId,revision,memberId,type,slotId,amountMinor,status,expiresAt,summary)
          VALUES(?,?,?,?,?,?,?,?,?,'pending',?,?)`)
          .run(id, requestId, orderId, caseId, revision, memberId, type, slotId, amountMinor, time + approvalWindowMs, summary)
        audit(id, memberId, 'proposal_created', time)
        return cleanProposal(findProposal.get(id))
      })
    },
    readback(input) {
      checkKeys(input, ['id','memberId'])
      const {id, memberId} = input
      requireValid(validId(id) && validMember(memberId))
      return write(() => {
        const proposal = ownedProposal(id, memberId)
        const time = now()
        currentOrder(proposal, time)
        const readbackId = randomUUID()
        db.prepare('UPDATE service_proposals SET readbackId=? WHERE id=?').run(readbackId, id)
        audit(id, memberId, 'readback_issued', time)
        return {id, revision:proposal.revision, summary:proposal.summary, readbackId}
      })
    },
    revoke(input) {
      checkKeys(input, ['id','revision','memberId'])
      const {id, revision, memberId} = input
      requireValid(validId(id) && validRevision(revision) && validMember(memberId))
      return write(() => {
        const proposal = ownedProposal(id, memberId)
        if (proposal.revision !== revision || proposal.status === 'approved') throw failure('service_conflict')
        if (proposal.status === 'pending') {
          revokeProposal.run(id)
          audit(id, memberId, 'proposal_revoked', now())
        }
        return cleanProposal(findProposal.get(id))
      })
    },
    approve(input) {
      checkKeys(input, ['id','revision','memberId','readbackId','approved'])
      const {id, revision, memberId, readbackId, approved} = input
      requireValid(validId(id) && validRevision(revision) && validMember(memberId))
      if (approved !== true || !validId(readbackId)) throw failure('approval_required')
      return write(() => {
        const proposal = ownedProposal(id, memberId)
        if (proposal.revision !== revision) throw failure('service_conflict')
        if (proposal.readbackId !== readbackId) throw failure('approval_required')
        if (proposal.status === 'approved') return JSON.parse(proposal.receipt)
        const time = now()
        const oldOrder = currentOrder(proposal, time)
        const target = validateTargets(oldOrder, proposal, time)
        const order = db.prepare('UPDATE service_orders SET slotId=?,revision=revision+1 WHERE id=? AND revision=? RETURNING *')
          .get(target?.id ?? oldOrder.slotId, oldOrder.id, revision)
        let refund = null
        if (!target) {
          refund = db.prepare("INSERT INTO service_refunds VALUES(?,?,?,?,?,'pending',NULL) RETURNING id,orderId,proposalId,amountMinor,currency,status")
            .get(randomUUID(), oldOrder.id, id, proposal.amountMinor, oldOrder.currency)
          audit(refund.id, memberId, 'refund_requested', time)
        }
        const receipt = {proposal:{...cleanProposal(proposal),status:'approved'},order:{...order},refund:refund && {...refund}}
        db.prepare("UPDATE service_proposals SET status='approved',receipt=? WHERE id=?")
          .run(JSON.stringify(receipt), id)
        audit(id, memberId, target ? 'rescheduled' : 'refund_approved', time)
        return receipt
      })
    },
    // Only a trusted, verified provider result may call this method.
    confirmRefund(input) {
      checkKeys(input, ['id','providerReference'])
      const {id, providerReference} = input
      requireValid(validId(id) && typeof providerReference === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(providerReference))
      return write(() => {
        const refund = findRefund.get(id)
        if (!refund) throw failure('refund_not_found')
        if (refund.status === 'cancelled') throw failure('service_conflict')
        if (refund.status === 'confirmed') {
          if (refund.providerReference !== providerReference) throw failure('service_conflict')
          return refund
        }
        if (db.prepare('SELECT 1 FROM service_refunds WHERE providerReference=?').get(providerReference)) {
          throw failure('service_conflict')
        }
        const confirmed = db.prepare("UPDATE service_refunds SET status='confirmed',providerReference=? WHERE id=? RETURNING *")
          .get(providerReference, id)
        audit(id, 'payment_provider', 'refund_confirmed', now())
        return confirmed
      })
    },
    close() {
      if (db.isOpen) db.close()
    }
  }
}
