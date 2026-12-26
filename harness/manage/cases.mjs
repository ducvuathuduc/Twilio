import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

export const caseIndustries = Object.freeze([
  'retail', 'logistics', 'hotel', 'bike', 'automotive', 'telecom', 'education', 'home-services',
  'restaurant', 'electronics-repair', 'hvac', 'general'
])
export const caseKinds = Object.freeze(['callback', 'service'])
export const caseReasons = Object.freeze([
  'appointment', 'order-status', 'billing', 'technical-support', 'returns', 'complaint', 'feedback', 'staff-support', 'other'
])
export const caseStatuses = Object.freeze(['open', 'claimed', 'resolved'])

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const isId = value => typeof value === 'string' && uuid.test(value)
const isMember = value => value === 'root' || value === 'owner' || isId(value)
const fields = 'id, requestId, assistantId, kind, industry, reason, status, revision, memberId, createdAt, updatedAt'

function failure(code) {
  return Object.assign(new Error(code), { code })
}

function storageError(error) {
  if (!error?.code?.startsWith('ERR_SQLITE_')) return error
  const status = error.errcode & 255
  return failure(status === 5 || status === 6 ? 'store_busy' : 'store_unavailable')
}

function checkKeys(input, expected) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).length !== expected.length || !expected.every(key => Object.hasOwn(input, key))) {
    throw failure('invalid_case')
  }
}

// The host resolves the workspace, approved assistant and authenticated member
// before calling this store. Only structured values enter the case database.
export function createCaseStore(path, {clock = Date.now} = {}) {
  if (typeof path !== 'string' || !path || typeof clock !== 'function') throw failure('invalid_case')
  let database
  try {
    database = new DatabaseSync(path, {allowExtension: false, timeout: 150})
    database.exec(`
      CREATE TABLE IF NOT EXISTS care_cases (
        id TEXT PRIMARY KEY,
        requestId TEXT NOT NULL UNIQUE,
        assistantId TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('callback', 'service')),
        industry TEXT NOT NULL,
        reason TEXT NOT NULL,
        status TEXT NOT NULL,
        revision INTEGER NOT NULL,
        memberId TEXT,
        createdAt INTEGER NOT NULL CHECK (createdAt >= 0),
        updatedAt INTEGER NOT NULL CHECK (updatedAt >= createdAt),
        CHECK (
          (status = 'open' AND revision = 1 AND memberId IS NULL) OR
          (status = 'claimed' AND revision = 2 AND memberId IS NOT NULL) OR
          (status = 'resolved' AND revision = 3 AND memberId IS NOT NULL)
        )
      ) STRICT;
      CREATE INDEX IF NOT EXISTS care_cases_recent ON care_cases(updatedAt DESC, id);
    `)
  } catch (error) {
    database?.close()
    throw storageError(error)
  }

  const findId = database.prepare(`SELECT ${fields} FROM care_cases WHERE id = ?`)
  const findRequest = database.prepare(`SELECT ${fields} FROM care_cases WHERE requestId = ?`)
  const recent = database.prepare(`
    SELECT ${fields} FROM care_cases
    WHERE (? IS NULL OR status = ?) AND (? IS NULL OR industry = ?)
    ORDER BY updatedAt DESC, id ASC LIMIT ?
  `)
  const insert = database.prepare(`
    INSERT INTO care_cases (id, requestId, assistantId, kind, industry, reason, status, revision, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, 'open', 1, ?, ?)
    RETURNING ${fields}
  `)
  const update = database.prepare(`
    UPDATE care_cases
    SET status = ?, revision = revision + 1, memberId = ?, updatedAt = max(updatedAt, ?)
    WHERE id = ? AND revision = ?
    RETURNING ${fields}
  `)

  function write(operation) {
    let begun = false
    try {
      database.exec('BEGIN IMMEDIATE')
      begun = true
      const result = operation()
      database.exec('COMMIT')
      return result
    } catch (error) {
      if (begun && database.isTransaction) database.exec('ROLLBACK')
      throw storageError(error)
    }
  }

  function now() {
    const time = clock()
    if (!Number.isSafeInteger(time) || time < 0) throw failure('store_unavailable')
    return time
  }

  function transition(input, from, to) {
    checkKeys(input, ['id', 'revision', 'memberId'])
    const {id, revision, memberId} = input
    if (!isId(id) || !isMember(memberId) || !Number.isSafeInteger(revision) || revision < 1) {
      throw failure('invalid_case')
    }
    return write(() => {
      const row = findId.get(id)
      if (!row) throw failure('case_not_found')
      if (row.status === to && row.revision === revision + 1 && row.memberId === memberId) {
        return {...row}
      }
      if (row.status !== from || row.revision !== revision ||
          (from === 'claimed' && row.memberId !== memberId)) throw failure('case_conflict')
      return {...update.get(to, memberId, now(), id, revision)}
    })
  }

  return {
    get(id) {
      if(!isId(id))throw failure('invalid_case')
      const row=findId.get(id)
      if(!row)throw failure('case_not_found')
      return {...row}
    },
    create(input) {
      checkKeys(input, ['requestId', 'assistantId', 'kind', 'industry', 'reason'])
      const {requestId, assistantId, kind, industry, reason} = input
      if (!isId(requestId) || !isId(assistantId) || !caseKinds.includes(kind) ||
          !caseIndustries.includes(industry) || !caseReasons.includes(reason)) throw failure('invalid_case')
      return write(() => {
        const existing = findRequest.get(requestId)
        if (existing) {
          if (existing.assistantId !== assistantId || existing.kind !== kind ||
              existing.industry !== industry || existing.reason !== reason) throw failure('case_conflict')
          return {...existing}
        }
        const time = now()
        return {...insert.get(randomUUID(), requestId, assistantId, kind, industry, reason, time, time)}
      })
    },
    list(options = {}) {
      if (!options || typeof options !== 'object' || Array.isArray(options) ||
          Object.keys(options).some(key => !['status', 'industry', 'limit'].includes(key))) throw failure('invalid_case')
      const {status, industry, limit = 50} = options
      if ((status !== undefined && !caseStatuses.includes(status)) ||
          (industry !== undefined && !caseIndustries.includes(industry)) ||
          !Number.isSafeInteger(limit) || limit < 1 || limit > 200) throw failure('invalid_case')
      try {
        return recent.all(status ?? null, status ?? null, industry ?? null, industry ?? null, limit)
          .map(row => ({...row}))
      } catch (error) {
        throw storageError(error)
      }
    },
    claim: input => transition(input, 'open', 'claimed'),
    resolve: input => transition(input, 'claimed', 'resolved'),
    close() {
      if (database.isOpen) database.close()
    }
  }
}
