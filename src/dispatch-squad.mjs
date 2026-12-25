export const dispatchAgents = Object.freeze([
  { id: 'intake', name: 'Intake', description: 'Verify the caller and route the request.' },
  { id: 'scheduler', name: 'Scheduler', description: 'Prepare a change and wait for keypad approval.' },
  { id: 'lookup', name: 'Schedule lookup', description: 'Read the current delivery time from the dispatch desk.' },
  { id: 'recovery', name: 'Receipt recovery', description: 'Find a prior change by its exact reference.' }
].map(Object.freeze))

const questions = [
  /^(?:what time|when) is (?:my |the )?(east|west)(?: jobsite)?(?: delivery| pour| load| order)?(?: (?:scheduled|due))?(?: (?:for )?today)?$/,
  /^(?:what time|when) (?:does|will) (?:my |the )?(east|west)(?: jobsite)?(?: delivery| pour| load| order)? (?:arrive|come|show up)(?: today)?$/,
  /^(?:can you |could you )?(?:please )?(?:check|read|look up|tell me) (?:my |the )?(east|west)(?: jobsite)?(?: delivery| pour| load| order)? (?:schedule|time)(?: today)?$/,
  /^(east|west)(?: jobsite)?(?: delivery| pour| load| order)? (?:schedule|time)(?: today)?$/
]

export function scheduleSite(text, locale) {
  if (locale !== 'en-US' || typeof text !== 'string' || text.length > 150) return
  const request = text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/(?:,? please)?[?!.]*$/, '')
  for (const pattern of questions) {
    const match = request.match(pattern)
    if (match) return match[1] === 'east' ? 'East' : 'West'
  }
}

const displayHour = value => value === 12 ? 'noon' : (value % 12 || 12) + (value < 12 ? ' AM' : ' PM')

// The roles have fixed capabilities and share the same verified session.
// None receives a caller PIN, application credentials or model-supplied authority.
export class DispatchSquad {
  #step
  #observe
  #scheduleLookup
  #agent = 'intake'

  constructor({ step, observe, scheduleLookup }) {
    this.#step = step
    this.#observe = observe
    this.#scheduleLookup = typeof scheduleLookup === 'function' ? scheduleLookup : () => scheduleLookup
  }

  get agent() { return this.#agent }
  get scheduleAvailable() {
    try { return this.#scheduleLookup() === true }
    catch { return false }
  }

  #enter(agent) {
    if (this.#agent === agent) return
    this.#agent = agent
    this.#observe('agent_routed', { agent })
  }

  intake() { this.#enter('intake') }
  recovery() { this.#enter('recovery') }
  scheduling() { this.#enter('scheduler') }

  readSchedule(site) {
    this.#enter('lookup')
    const unavailable = 'Schedule lookup is unavailable. Check with dispatch.'
    if (!this.scheduleAvailable) return unavailable
    let result
    try { result = this.#step({ type: 'schedule', site }) }
    catch { return unavailable }
    if (result.status !== 'scheduled') return unavailable
    return result.site + ' is currently scheduled for ' + displayHour(result.hour) + ' today.'
  }

  readReceipt(revision) {
    this.recovery()
    return this.#step(revision === undefined ? { type: 'status' } : { type: 'lookup', revision })
  }

  propose({ site, hour, source }) {
    this.scheduling()
    return this.#step({ type: 'propose', site, hour, source })
  }
}
