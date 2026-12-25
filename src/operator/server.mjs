import { createHash, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'

const loopback = '127.0.0.1'
const assetFiles = {
  '/': ['index.html', 'text/html'],
  '/app.mjs': ['app.mjs', 'text/javascript'],
  '/desk.mjs': ['desk.mjs', 'text/javascript'],
  '/inter.woff2': ['inter.woff2', 'font/woff2'],
  '/inter-license.txt': ['inter-license.txt', 'text/plain'],
  '/styles.css': ['styles.css', 'text/css']
}
const siteNames = ['West', 'East']
const locales = ['en-US', 'es-US', 'vi-VN']
const eventTypes = new Set([
  'connected', 'reconnected', 'authenticated', 'locked', 'disconnected', 'ended', 'turn', 'agent_routed',
  'awaiting_approval', 'invalidated', 'approved', 'pending', 'committed', 'verified',
  'voice_turn', 'clear_sent', 'mark_sent', 'playback_ack', 'receipt_playback_ack',
  'stream_started', 'stream_stopped', 'stream_error',
  'unknown', 'conflict', 'failed', 'handoff', 'rejected', 'error'
])
const reasons = new Set([
  'correction', 'interrupt', 'clarify', 'final', 'silence', 'unauthorized', 'conflict',
  'timeout', 'transport', 'invalid', 'not_found', 'unknown', 'unsupported', 'capacity',
  'recognition_failed', 'playback_failed'
])
const transactionStates = new Set([
  'awaiting_approval', 'invalidated', 'approved', 'pending', 'committed',
  'verified', 'unknown', 'conflict', 'failed', 'rejected'
])
const problemStates = new Set(['unknown', 'conflict', 'failed', 'rejected', 'error', 'handoff','stream_error'])
const attentionStates = new Set(['awaiting_approval', 'approved', 'pending', 'unknown', 'conflict', 'failed'])
const maxEvents = 240
const maxSessions = 48
const activeWindow = 4 * 60_000
const historyWindow = 60 * 60_000
const sha = value => createHash('sha256').update(value).digest()
const hourValid = value => Number.isInteger(value) && value >= 0 && value < 24
const revisionValid = value => Number.isSafeInteger(value) && value > 0
const transports = new Set(['media-streams','conversation-relay','voice-sdk'])
const intakeStates = new Set(['available','stopped','busy','lookup-only','expired','exhausted','unavailable'])
const timingFields = ['endpointMs','sttTailMs','decisionMs','ttsFirstMs','lastVoicedToEnqueueMs']

function intakeSummary(intake) {
  if (!intake) return null
  try {
    const {state,remaining,until,transport}=intake()
    if(!intakeStates.has(state)||!transports.has(transport))return null
    if(remaining!==undefined && (!Number.isInteger(remaining)||remaining<0||remaining>100))return null
    if(until!==undefined && new Date(until).toISOString()!==until)return null
    return {state,remaining,until,transport}
  }catch{return null}
}

function sanitize(input) {
  if (!input || !eventTypes.has(input.type) || typeof input.callId !== 'string' ||
    !/^[a-f0-9]{24}$/.test(input.callId) ||
    (input.locale !== undefined && !locales.includes(input.locale)) ||
    (input.transport !== undefined && !transports.has(input.transport)) ||
    (input.reason !== undefined && !reasons.has(input.reason)) ||
    (input.site !== undefined && !siteNames.includes(input.site)) ||
    (input.revision !== undefined && !revisionValid(input.revision)) ||
    (input.oldHour !== undefined && !hourValid(input.oldHour)) ||
    (input.newHour !== undefined && !hourValid(input.newHour))) return null

  // Local observation time is authoritative for expiry and cannot contain caller-supplied text.
  const { type, callId, transport, locale, reason, site, revision, oldHour, newHour } = input
  if (type === 'agent_routed' && !['intake','scheduler','lookup','recovery'].includes(input.agent)) return null
  const role = type === 'agent_routed' ? {agent:input.agent} : {}
  let timing
  if(type==='voice_turn'){
    if(!timingFields.every(name=>Number.isInteger(input[name]) && input[name]>=0 && input[name]<=240000))return null
    timing=Object.fromEntries(timingFields.map(name=>[name,input[name]]))
  }
  return { type, callId, transport, locale, reason, site, revision, oldHour, newHour, timing, ...role, timestamp: new Date().toISOString() }
}

function readLedger(path, ref) {
  const db = new DatabaseSync(path, { readOnly: true, timeout: 100, allowExtension: false })
  try {
    db.exec('BEGIN')
    const orders = db.prepare("SELECT site, hour, status, version FROM orders WHERE site IN ('West','East') ORDER BY site DESC").all()
    const fields = 'SELECT id,site,old_hour AS oldHour,new_hour AS newHour,version,revision,committed_at AS timestamp FROM receipts'
    const receipts = ref === undefined ? db.prepare(fields + ' ORDER BY rowid DESC LIMIT 60').all()
      : db.prepare(fields + ' WHERE revision=?').all(ref)
    const guard=db.prepare('SELECT v.revision,r.site FROM voice_recovery v LEFT JOIN receipts r ON v.revision=r.revision WHERE v.desk=1').get()
    const recovery=guard?{revision:guard.revision,site:guard.site,receiptFound:guard.site!==null}:null
    return { recovery, orders: orders.map(order => ({
      ...order, location: order.site + ' jobsite',
      availableSlots: order.status === 'pending' ? [12, 13, 14].filter(slot => !orders.some(candidate => candidate.hour === slot)) : []
    })), receipts }
  } finally {
    db.close()
  }
}

function transactions(events, receipts) {
  const rows = new Map()
  for (const event of events) {
    if (!event.revision || !transactionStates.has(event.type)) continue
    const { revision, callId, oldHour, newHour, site, type, timestamp, reason } = event
    const prior = rows.get(revision)
    const expired = type === 'awaiting_approval' && Date.now()-Date.parse(timestamp)>=60_000
    const status = expired ? 'expired' : type === 'committed' || type === 'verified' ? 'unknown' : type
    rows.set(revision, {
      revision, callId, site: site ?? prior?.site, oldHour: oldHour ?? prior?.oldHour,
      newHour: newHour ?? prior?.newHour, reason, timestamp, receipt: null,
      status, confirmation: prior?.confirmation==='approved' ? 'approved' : status,
      execution: ['failed','conflict','unknown','pending'].includes(status) ? status : 'not_started'
    })
  }
  for (const receipt of receipts) {
    rows.set(receipt.revision, {
      ...rows.get(receipt.revision), revision: receipt.revision, status: 'committed',
      confirmation: 'approved', execution: 'committed',
      site: receipt.site, oldHour: receipt.oldHour, newHour: receipt.newHour,
      timestamp: receipt.timestamp, receipt
    })
  }
  return [...rows.values()].sort((a, b) => b.revision - a.revision)
}

function accessLimit(limit) {
  let resetAt = 0
  let count = 0
  return () => {
    const now = Date.now()
    if (now >= resetAt) {
      resetAt = now + 60_000
      count = 0
    }
    return ++count > limit ? Math.max(1, Math.ceil((resetAt - now) / 1000)) : 0
  }
}

export function createOperator({ path, token, log = () => {}, intake, delivery }) {
  if (typeof path !== 'string' || !path || path === ':memory:') throw Error('Operator requires a ledger file')
  if (typeof token !== 'string' || !/^[A-Za-z0-9._~-]{32,128}$/.test(token)) throw Error('Invalid operator token')
  const authHash = sha('Bearer ' + token)
  const failedAuth = accessLimit(20)
  const authenticated = accessLimit(180)
  const staticAssets = accessLimit(60)
  const assets = new Map(Object.entries(assetFiles).map(([route, [name, contentType]]) => [
    route, { contentType, body: readFileSync(new URL(name, import.meta.url)) }
  ]))
  const sessions = new Map()
  const events = []
  const freshEvents = () => {
    const cutoff = Date.now() - historyWindow
    while (events.length && Date.parse(events[0].timestamp) < cutoff) events.shift()
    for (const [id, session] of sessions) {
      if (Date.parse(session.timestamp) < cutoff) sessions.delete(id)
    }
    return events
  }

  const server = createServer({ maxHeaderSize: 4096, requestTimeout: 5000, headersTimeout: 5000 }, (req, res) => {
    const host = `${loopback}:${server.address()?.port}`
    let endpoint = 'unmatched'
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'")
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.on('finish', () => {
      try { log({ type: 'operator_request', endpoint, status: res.statusCode }) } catch {
        // An optional diagnostic sink cannot affect the HTTP response.
      }
    })
    const json = (status, result) => res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(result))
    const fail = (status, code) => json(status, { error: { code } })
    const limited = seconds => {
      if (!seconds) return false
      res.setHeader('Retry-After', seconds)
      fail(429, 'rate_limited')
      return true
    }
    if (req.socket.remoteAddress !== loopback || req.headers.host !== host ||
      (req.headers.origin !== undefined && req.headers.origin !== 'http://' + host)) return fail(403, 'loopback_only')

    const url = req.url
    const asset = assets.get(url)
    if (asset && req.method === 'GET') {
      endpoint = 'asset'
      if (limited(staticAssets())) return
      return res.writeHead(200, { 'Content-Type': asset.contentType + '; charset=utf-8' }).end(asset.body)
    }
    if (!timingSafeEqual(authHash, sha(req.headers.authorization ?? ''))) {
      endpoint = 'unauthenticated'
      if (limited(failedAuth())) return
      res.setHeader('WWW-Authenticate', 'Bearer realm="Yardline operator"')
      return fail(401, 'unauthorized')
    }
    if (limited(authenticated())) return
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET')
      return fail(405, 'method_not_allowed')
    }
    if (!url?.startsWith('/') || /[?#%]/.test(url) || Number(req.headers['content-length'] ?? 0) !== 0 ||
      req.headers['transfer-encoding']) return fail(400, 'invalid_request')
    if (url==='/api/delivery' && delivery) {
      endpoint='delivery'
      try {
        const {deliveryErrors,queue}=delivery()
        const count=value=>Number.isSafeInteger(value)&&value>=0
        if (!count(deliveryErrors)) throw Error('Invalid counter')
        if(!queue)return json(200,{configured:false,deliveryErrors})
        const states={}
        for(const name of ['pending','sending','sent','uncertain']){
          if(!count(queue.states[name]))throw Error('Invalid counter')
          states[name]=queue.states[name]
        }
        if(queue.queueOnly===true)return json(200,{configured:false,queueOnly:true,deliveryErrors,states,dailyLimit:queue.dailyLimit})
        return json(200,{configured:true,deliveryErrors,states})
      } catch {return fail(503,'delivery_unavailable')}
    }
    const route = /^(\/health|\/ready|\/api\/(overview|orders|transactions|receipts|calls|audit))(?:\/([^/]+))?$/.exec(url)
    if (!route) return fail(404, 'not_found')
    const [, base, resource, id] = route
    endpoint = resource ?? base.slice(1)
    if ((id && !['orders', 'transactions', 'receipts'].includes(resource)) ||
      (resource === 'receipts' && !id)) return fail(404, 'not_found')
    if (id && resource === 'orders' && !siteNames.includes(id)) return fail(404, 'order_not_found')
    const ref = id && resource !== 'orders' ? Number(id) : undefined
    if (ref !== undefined && (!/^[1-9]\d*$/.test(id) || !revisionValid(ref))) return fail(400, 'invalid_reference')
    if (base === '/health') return json(200, { status: 'ok' })
    const journal = freshEvents()
    if (resource === 'calls') {
      const now = Date.now()
      const calls = [...sessions.values()].reverse().map(call => {
        const expired = call.active && Date.parse(call.timestamp) + activeWindow < now
        const history=journal.filter(event=>event.callId===call.callId)
        return { ...call, active: call.active && !expired, status: expired ? 'expired' : call.status,
          timeline:history.slice(-48),turns:history.filter(event=>event.type==='turn').slice(-12) }
      })
      return json(200, { calls })
    }
    let ledger
    try { ledger = readLedger(path, ref) } catch {
      return fail(503, 'ledger_unavailable')
    }
    const { orders, receipts } = ledger
    if (base === '/ready') return json(200, { status: 'ready' })
    if (resource === 'orders') return id ? json(200, { order: orders.find(order => order.site === id) ?? null }) : json(200, { orders })
    if (resource === 'receipts') return receipts.length ? json(200, { receipt: receipts[0] }) : fail(404, 'receipt_not_found')
    if (resource === 'audit') return json(200, { receipts, events: journal.slice().reverse() })
    const rows = transactions(ref ? journal.filter(event => event.revision === ref) : journal, receipts)
    if (resource === 'transactions') return ref
      ? (rows.length ? json(200, { transaction: rows[0] }) : fail(404, 'transaction_not_found'))
      : json(200, { transactions: rows })
    const alerts = journal.filter(event => problemStates.has(event.type)).slice(-8).reverse()
    const attention=new Set(rows.filter(row=>row.site && attentionStates.has(row.status)).map(row=>row.site))
    if(ledger.recovery?.site)attention.add(ledger.recovery.site)
    return json(200, { overview: {
      orders, intake:intakeSummary(intake),recovery:ledger.recovery,
      service: 'ready', activeCalls: [...sessions.values()].filter(call =>
        call.active && Date.parse(call.timestamp) + activeWindow >= Date.now()).length,
      ordersRequiringAttention: attention.size,
      recentTransactions: rows.slice(0, 8), alerts
    } })
  })
  const listen = server.listen.bind(server)
  server.listen = (port, host, callback) => {
    if (!Number.isInteger(port) || port < 0 || port > 65535 ||
      (host !== undefined && typeof host !== 'function' && host !== loopback)) throw Error('Operator must listen on IPv4 loopback')
    return listen(port, loopback, typeof host === 'function' ? host : callback)
  }
  server.maxConnections = 24
  server.record = input => {
    const event = sanitize(input)
    if (!event) return false
    freshEvents().push(event)
    if (events.length > maxEvents) events.shift()
    const { callId, type, timestamp, reason, locale } = event
    const callback=type.startsWith('stream_')
    const session = sessions.get(callId) ?? { callId, status: callback?'observed':'connected', active: !callback, escalated: false }
    sessions.delete(callId)
    if (event.agent) session.agent = event.agent
    session.timestamp = timestamp
    session.transport = event.transport ?? session.transport
    session.locale = locale ?? session.locale
    if (['connected', 'reconnected', 'authenticated', 'locked', 'disconnected', 'ended'].includes(type)) {
      session.status = type
      session.active = !['disconnected', 'ended'].includes(type)
    }
    if (problemStates.has(type) && type !== 'handoff') session.error = reason ?? type
    if (type === 'handoff') session.escalated = true
    sessions.set(callId, session)
    if (sessions.size > maxSessions) sessions.delete(sessions.keys().next().value)
    return true
  }
  return server
}
