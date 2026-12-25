import { createHash } from 'node:crypto'

const api = 'https://api.twilio.com'
const keysUrl = 'https://iam.twilio.com/v1/Keys'
const accountPattern = /^AC[0-9a-f]{32}$/i
const numberPattern = /^PN[0-9a-f]{32}$/i
const keyPattern = /^SK[0-9a-f]{32}$/i
const keyPrefix = 'Yardline: '
const statusCodes = new Map([
  [401, [503, 'twilio_credentials_rejected']], [403, [503, 'twilio_credentials_rejected']],
  [404, [404, 'twilio_resource_not_found']], [429, [503, 'twilio_rate_limited']]
])

export class TwilioAdminError extends Error {
  constructor(status, code) {
    super(code)
    this.name = 'TwilioAdminError'
    this.status = status
    this.code = code
  }
}

const invalidResponse = () => new TwilioAdminError(502, 'invalid_twilio_response')

function publicCallbackLabel(value) {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return url.origin + (url.pathname === '/voice' ? '/voice' : '/…')
  } catch {
    return null
  }
}

function keyMetadata(key) {
  if (typeof key?.sid !== 'string' || !keyPattern.test(key.sid)) throw invalidResponse()
  const label = typeof key.friendly_name === 'string' ? key.friendly_name.slice(0, 64) : ''
  const managed = label.startsWith(keyPrefix)
  return {
    sid: key.sid,
    friendlyName: managed ? label.slice(keyPrefix.length) : label,
    keyType: ['standard', 'restricted', 'main'].includes(key.key_type) ? key.key_type : managed ? 'standard' : null,
    canRevoke: managed,
    createdAt: typeof key.date_created === 'string' && Number.isFinite(Date.parse(key.date_created))
      ? new Date(key.date_created).toISOString() : null
  }
}

/**
 * Private Twilio control plane for one configured account. This module has no
 * dependency on a browser, public demo, ledger or call session.
 */
export function createTwilioAdmin({ accountSid, authToken, publicOrigin, allowedPhoneNumberSid, fetchImpl = globalThis.fetch } = {}) {
  if (typeof accountSid !== 'string' || !accountPattern.test(accountSid) ||
      typeof authToken !== 'string' || !/^[0-9a-f]{32}$/i.test(authToken)) {
    throw new TwilioAdminError(503, 'twilio_credentials_unconfigured')
  }
  if (publicOrigin !== undefined && publicOrigin !== '' &&
      (typeof publicOrigin !== 'string' || !/^https:\/\/[a-z0-9.-]+$/.test(publicOrigin))) {
    throw new TwilioAdminError(503, 'gateway_origin_invalid')
  }
  if (allowedPhoneNumberSid !== undefined && allowedPhoneNumberSid !== '' &&
      (typeof allowedPhoneNumberSid !== 'string' || !numberPattern.test(allowedPhoneNumberSid))) {
    throw new TwilioAdminError(503, 'phone_number_scope_invalid')
  }

  const gatewayUrl = publicOrigin ? publicOrigin + '/voice' : null
  const accountUrl = api + '/2010-04-01/Accounts/' + accountSid
  const numbersUrl = accountUrl + '/IncomingPhoneNumbers'
  const authorization = 'Basic ' + Buffer.from(accountSid + ':' + authToken).toString('base64')
  const updating = new Set()

  async function request(url, { method = 'GET', fields } = {}) {
    let response
    try {
      response = await fetchImpl(url, {
        method,
        headers: { authorization, accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        body: fields && new URLSearchParams(fields)
      })
    } catch {
      // A network failure during a mutation may mean Twilio committed it.
      throw new TwilioAdminError(503, method === 'GET' ? 'twilio_unavailable' : 'twilio_mutation_uncertain')
    }

    if (!response.ok) {
      try { await response.body?.cancel() } catch { /* Keep the sanitized status. */ }
      const fallback = method !== 'GET' && response.status >= 500
        ? [503, 'twilio_mutation_uncertain'] : [502, 'twilio_request_failed']
      throw new TwilioAdminError(...(statusCodes.get(response.status) ?? fallback))
    }
    if (response.status === 204) return null
    try {
      return await response.json()
    } catch {
      throw method === 'GET' ? invalidResponse() : new TwilioAdminError(503, 'twilio_mutation_uncertain')
    }
  }

  async function account() {
    const body = await request(accountUrl + '.json')
    if (body?.sid !== accountSid || !['active', 'suspended', 'closed'].includes(body.status) ||
        !['Full', 'Trial'].includes(body.type)) throw invalidResponse()
    return { type: body.type, status: body.status }
  }

  async function requireActiveAccount() {
    if ((await account()).status !== 'active') throw new TwilioAdminError(409, 'twilio_account_inactive')
  }

  async function collect(start, field, nextPage) {
    const rows = []
    const initial = new URL(start)
    let page = initial
    const visited = new Set()
    while (page && visited.size < 5) {
      if (page.origin !== initial.origin || page.pathname !== initial.pathname ||
          page.username || page.password || page.hash ||
          page.searchParams.get('AccountSid') !== initial.searchParams.get('AccountSid') ||
          visited.has(page.href)) throw invalidResponse()
      visited.add(page.href)
      const body = await request(page.href)
      if (!Array.isArray(body?.[field])) throw invalidResponse()
      rows.push(...body[field])
      const next = nextPage(body)
      try {
        page = next ? new URL(next, initial) : null
      } catch {
        throw invalidResponse()
      }
    }
    return { rows, truncated: Boolean(page) }
  }

  function readNumbers() {
    return collect(numbersUrl + '.json?PageSize=1000', 'incoming_phone_numbers', body => body.next_page_uri)
  }

  function readKeys() {
    return collect(keysUrl + '?AccountSid=' + accountSid + '&PageSize=1000', 'keys', body => body.meta?.next_page_url)
  }

  function describeNumber(number) {
    if (typeof number?.sid !== 'string' || !numberPattern.test(number.sid) || number.account_sid !== accountSid ||
        typeof number.phone_number !== 'string' || !/^\+[1-9]\d{7,14}$/.test(number.phone_number)) throw invalidResponse()
    const voiceMethod = ['GET', 'POST'].includes(number.voice_method) ? number.voice_method : null
    const hasOverride = Boolean(number.trunk_sid || number.voice_application_sid)
    const supportsVoice = number.capabilities?.voice === true && number.voice_receive_mode !== 'fax'
    let route = 'none'
    if (number.trunk_sid) route = 'trunk'
    else if (number.voice_application_sid) route = 'application'
    else if (number.voice_receive_mode === 'fax') route = 'fax'
    else if (number.voice_url) route = 'webhook'
    const assigned = Boolean(gatewayUrl && number.voice_url === gatewayUrl && voiceMethod === 'POST' && !hasOverride && supportsVoice)
    return {
      sid: number.sid,
      phoneNumber: number.phone_number,
      friendlyName: typeof number.friendly_name === 'string' ? number.friendly_name.slice(0, 64) : '',
      voiceMethod,
      voiceUrl: publicCallbackLabel(number.voice_url),
      route,
      assigned,
      canBind: Boolean(gatewayUrl && !assigned && (!allowedPhoneNumberSid || number.sid === allowedPhoneNumberSid) && supportsVoice && !hasOverride),
      routingVersion: createHash('sha256').update(JSON.stringify([
        number.sid, number.phone_number, number.voice_url, number.voice_method, number.voice_application_sid,
        number.trunk_sid, number.voice_receive_mode, number.voice_fallback_url, number.voice_fallback_method,
        number.date_updated, gatewayUrl
      ])).digest('hex')
    }
  }

  async function listNumbers() {
    const [owned, verified] = await Promise.all([readNumbers(), account()])
    const numbers = owned.rows.filter(number => number?.capabilities?.voice === true).map(describeNumber)
    if (verified.status !== 'active') for (const number of numbers) number.canBind = false
    return { account: verified, gatewayUrl, numbers, truncated: owned.truncated }
  }

  async function bindNumber(sid, { confirm, expectedRoute } = {}) {
    if (typeof sid !== 'string' || !numberPattern.test(sid)) throw new TwilioAdminError(400, 'invalid_phone_number_sid')
    if (confirm !== sid) throw new TwilioAdminError(400, 'confirmation_required')
    if (typeof expectedRoute !== 'string' || !/^[0-9a-f]{64}$/.test(expectedRoute)) throw new TwilioAdminError(400, 'routing_version_required')
    if (!gatewayUrl) throw new TwilioAdminError(503, 'gateway_origin_unconfigured')
    if (allowedPhoneNumberSid && allowedPhoneNumberSid !== sid) throw new TwilioAdminError(403, 'phone_number_out_of_scope')
    if (updating.has(sid)) throw new TwilioAdminError(409, 'routing_update_in_progress')
    updating.add(sid)

    try {
      await requireActiveAccount()
      const url = numbersUrl + '/' + sid + '.json'
      const current = describeNumber(await request(url))
      if (current.sid !== sid || current.routingVersion !== expectedRoute) throw new TwilioAdminError(409, 'routing_changed')
      if (current.assigned) return { number: current }
      if (!current.canBind) throw new TwilioAdminError(409, 'routing_override')
      await request(url, { method: 'POST', fields: { VoiceMethod: 'POST', VoiceUrl: gatewayUrl } })
      // Read back Twilio's effective voice routing after the mutation.
      let updated
      try { updated = describeNumber(await request(url)) } catch {
        throw new TwilioAdminError(503, 'twilio_mutation_uncertain')
      }
      if (updated.sid !== sid || !updated.assigned) throw new TwilioAdminError(409, 'routing_not_applied')
      return { number: updated }
    } finally {
      updating.delete(sid)
    }
  }

  async function listKeys() {
    const { rows, truncated } = await readKeys()
    return { keys: rows.map(keyMetadata), truncated }
  }

  async function createKey({ friendlyName } = {}) {
    const name = typeof friendlyName === 'string' ? friendlyName.trim() : ''
    if (!name || name.length > 64 - keyPrefix.length || /[\x00-\x1f\x7f]/.test(name)) throw new TwilioAdminError(400, 'invalid_key_name')
    await requireActiveAccount()
    // The IAM v1 API creates a Standard key when the key type is omitted.
    const result = await request(keysUrl, { method: 'POST', fields: { AccountSid: accountSid, FriendlyName: keyPrefix + name } })
    if (typeof result?.secret !== 'string' || !result.secret || typeof result?.sid !== 'string' || !keyPattern.test(result.sid)) {
      throw new TwilioAdminError(503, 'twilio_mutation_uncertain')
    }
    return { key: { ...keyMetadata(result), keyType: 'standard' }, secret: result.secret }
  }

  async function revokeKey(sid, { confirm } = {}) {
    if (typeof sid !== 'string' || !keyPattern.test(sid)) throw new TwilioAdminError(400, 'invalid_key_sid')
    if (confirm !== sid) throw new TwilioAdminError(400, 'confirmation_required')
    await requireActiveAccount()
    const { rows, truncated } = await readKeys()
    const key = rows.find(key => key?.sid === sid)
    if (!key) {
      if (truncated) throw new TwilioAdminError(409, 'key_ownership_unverified')
      throw new TwilioAdminError(404, 'twilio_resource_not_found')
    }
    if (!keyMetadata(key).canRevoke) throw new TwilioAdminError(403, 'key_out_of_scope')
    await request(keysUrl + '/' + sid, { method: 'DELETE' })
    return { sid, revoked: true }
  }

  return { listNumbers, bindNumber, listKeys, createKey, revokeKey }
}
