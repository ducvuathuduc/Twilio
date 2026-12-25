import twilio from 'twilio'

const organizationId = /^(?:default|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/
const clientIdentity = /^[A-Za-z0-9_]{1,64}$/
const tokenLifetime = 180

function unavailable() {
  return Object.assign(new Error('Staff phone is unavailable'), { code: 'staff_unavailable' })
}

function staffRoutes(json) {
  if (typeof json !== 'string' || json.length > 8192) return new Map()
  try {
    const routes = JSON.parse(json)
    if (!routes || typeof routes !== 'object' || Array.isArray(routes)) return new Map()
    const entries = Object.entries(routes)
    if (entries.some(([org, identity]) =>
      !organizationId.test(org) || typeof identity !== 'string' || !clientIdentity.test(identity)
    )) return new Map()
    if (new Set(entries.map(([, identity]) => identity)).size !== entries.length) return new Map()
    return new Map(entries)
  } catch {
    return new Map()
  }
}

// The management server supplies an authenticated actor from its workspace session.
export function createStaffTokenIssuer(env = {}) {
  const account = env.TWILIO_ACCOUNT_SID
  const key = env.YARDLINE_STAFF_API_KEY_SID
  const secret = env.YARDLINE_STAFF_API_KEY_SECRET
  const configured = /^AC[a-fA-F0-9]{32}$/.test(account) &&
    /^SK[a-fA-F0-9]{32}$/.test(key) &&
    typeof secret === 'string' && /^[A-Za-z0-9]{24,128}$/.test(secret)
  const routes = staffRoutes(env.YARDLINE_STAFF_CLIENT_ROUTES)
  const identityFor = actor => ['owner', 'admin'].includes(actor?.role) && routes.get(actor.organizationId)

  function available(actor) {
    return Boolean(configured && identityFor(actor))
  }

  function issue(actor) {
    if (!available(actor)) throw unavailable()
    const identity = identityFor(actor)
    const { AccessToken } = twilio.jwt
    const grant = new AccessToken.VoiceGrant({ incomingAllow: true })
    const clock = Date.now()
    const credential = new AccessToken(account, key, secret, { identity, ttl: tokenLifetime })
    credential.addGrant(grant)
    return {
      token: credential.toJwt(),
      identity,
      expiresAt: new Date(clock + tokenLifetime * 1000).toISOString()
    }
  }
  issue.available = available
  return issue
}
