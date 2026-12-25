import { createHash } from 'node:crypto'
import { statSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { allowedDestinations } from './phone-routes.mjs'

const maxCallMs = 180_000
const stagingKeys = ['STAGING_DESTINATION', 'STAGING_CALL_LIMIT', 'STAGING_UNTIL']
const keys = ['PUBLIC_VOICE_SANDBOX', 'PUBLIC_VOICE_DESTINATION', 'PUBLIC_VOICE_DAILY_LIMIT',
  'PUBLIC_VOICE_CONCURRENCY', 'PUBLIC_VOICE_UNTIL', 'PUBLIC_VOICE_ADMISSION_DB', 'PUBLIC_VOICE_DESTINATIONS']

function count(value, max) {
  return typeof value === 'string' && /^[1-9]\d{0,2}$/.test(value) && Number(value) <= max
}

function sameFile(left, right) {
  if (resolve(left) === resolve(right)) return true
  const first = statSync(left, { throwIfNoEntry: false })
  const second = statSync(right, { throwIfNoEntry: false })
  return first && second && first.dev === second.dev && first.ino === second.ino
}

// The only persisted caller-related field is a digest of the provider's call ID.
// Released and expired claims retain that digest to prevent replay after restart.
export function publicAdmission(env, privatePath, now = Date.now) {
  if (keys.every(key => env[key] === undefined)) return
  const {
    PUBLIC_VOICE_SANDBOX: enabled, PUBLIC_VOICE_DAILY_LIMIT: daily,
    PUBLIC_VOICE_CONCURRENCY: capacity, PUBLIC_VOICE_UNTIL: until, PUBLIC_VOICE_ADMISSION_DB: path
  } = env
  const limit = Date.parse(until)
  let allowed
  try { allowed=allowedDestinations(env) } catch { throw Error('Invalid public voice sandbox configuration') }
  if (enabled !== '1' || env.VOICE_CLIENT_IDENTITY !== undefined || stagingKeys.some(key => env[key] !== undefined) ||
    !count(daily, 100) || !count(capacity, 4) ||
    !Number.isFinite(limit) || new Date(limit).toISOString() !== until ||
    typeof path !== 'string' || !isAbsolute(path) || sameFile(path, privatePath)) {
    throw Error('Invalid public voice sandbox configuration')
  }
  const db = new DatabaseSync(path, { timeout: 200 })
  try {
    const foreign = db.prepare("SELECT 1 FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT IN ('public_voice_admissions','public_voice_day','public_voice_deadline')").get()
    if (foreign) throw Error('Public voice sandbox requires a dedicated admission database')
    db.exec(`CREATE TABLE IF NOT EXISTS public_voice_admissions (
      digest TEXT PRIMARY KEY,
      day TEXT NOT NULL,
      deadline INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS public_voice_day ON public_voice_admissions(day);
    CREATE INDEX IF NOT EXISTS public_voice_deadline ON public_voice_admissions(deadline);`)
  } finally { db.close() }

  function matches(form) { return form.Direction === 'inbound' && allowed.has(form.To) && now() < limit }
  function admit(form) {
    if (!matches(form) || typeof form.CallSid !== 'string' || !/^CA[0-9a-f]{32}$/i.test(form.CallSid)) return
    const time = now()
    const deadline = Math.min(time + maxCallMs, limit)
    if (deadline <= time) return
    const day = new Date(time).toISOString().slice(0,10)
    const digest = createHash('sha256').update(form.CallSid.toLowerCase()).digest('hex')
    const handle = new DatabaseSync(path, { timeout: 200 })
    try {
      const claim = handle.prepare(`INSERT OR IGNORE INTO public_voice_admissions (digest,day,deadline)
        SELECT ?,?,?
        WHERE (SELECT count(*) FROM public_voice_admissions WHERE day=?) < ?
          AND (SELECT count(*) FROM public_voice_admissions WHERE deadline>?) < ?`)
        .run(digest, day, deadline, day, Number(daily), time, Number(capacity))
      if (claim.changes === 1) return { digest, deadline }
    } finally { handle.close() }
  }

  function release(digest) {
    const handle = new DatabaseSync(path, { timeout: 200 })
    try { handle.prepare('UPDATE public_voice_admissions SET deadline=0 WHERE digest=?').run(digest) }
    finally { handle.close() }
  }

  function status() {
    const time = now()
    const reader = new DatabaseSync(path, { readOnly: true, timeout: 100 })
    try {
      const day = new Date(time).toISOString().slice(0,10)
      const { used, concurrent } = reader.prepare(`SELECT
        (SELECT count(*) FROM public_voice_admissions WHERE day=?) AS used,
        (SELECT count(*) FROM public_voice_admissions WHERE deadline>?) AS concurrent`).get(day,time)
      const remaining = Math.max(0, Number(daily) - used)
      const state = time >= limit ? 'expired' : remaining === 0 ? 'exhausted' : concurrent >= Number(capacity) ? 'busy' : 'available'
      return { state, until, remaining }
    } finally { reader.close() }
  }
  return { matches, admit, release, status }
}
