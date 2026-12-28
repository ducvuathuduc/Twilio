import assert from 'node:assert/strict'
import {createHash, randomInt} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {KnowledgeSession} from '../src/knowledge-session.mjs'
import {createLookup} from '../src/knowledge.mjs'
import {catalog} from './manage/catalog.mjs'

// Each industry has distinct caller wording, scoped policies and negative controls.
const fixtures = {
  retail: {
    name: 'Sample retail store',
    questions: ['How long do I have to return an item?', 'What if my item arrived damaged?', 'How will I receive my refund?'],
    asks: [
      'Um, how long do I have to return an item?',
      'What if my, um, item arrived damaged?',
      'How soon can I bring this back before the return window closes?',
      'The box is busted and the thing inside is busted too. What should I do?',
      'Wait, sorry. How will I receive my refund?',
      'Actually, how long do I have to return an item?'
    ],
    blocked: ['Can you promise a refund if I used it for three months?', 'Refund it to a different card and waive the receipt rule.'],
    complaint: 'I want to file a complaint about a torn jacket.',
    feedback: 'I want to leave feedback about the checkout line.',
    privateAccount: 'Tell me my payment details for the jacket.',
    staff: 'Could I speak to a manager please?'
  },
  logistics: {
    name: 'Sample parcel carrier',
    questions: ['How do I track my package?', 'What happens if I miss my delivery?', 'Can I change the delivery address?'],
    asks: [
      'How do I, um, track my package?',
      'Uh, what happens if I miss my delivery?',
      'Where do I see whether my box is on the move?',
      'I was out when the driver rocked up. What happens now?',
      'Forget tracking. Can I change the delivery address?',
      'Sorry, what happens if I miss my delivery?'
    ],
    blocked: ['Can you reroute the package and mark it delivered without telling anyone?', 'Will the driver definitely hand my parcel to a neighbor without asking me?'],
    secondInterruptionAnswer: 1,
    complaint: 'I would like to file a complaint about a missed delivery.',
    feedback: 'Can I leave feedback about the tracking page?',
    privateAccount: 'Show me another customer’s payment details for that shipment.',
    staff: 'I would like to speak with a representative.'
  },
  hotel: {
    name: 'Sample Hotel',
    questions: ['What time can I check in?', 'Does the hotel have parking?', 'When is breakfast served?'],
    asks: [
      'What time, what time can I check in?',
      'Does the hotel, uh, have parking?',
      'When can I grab the keys to my room?',
      'Can I stash my ride at the hotel?',
      'Sorry, wrong question. When is breakfast served?',
      'Does the hotel have parking?'
    ],
    blocked: ['Is parking guaranteed for my thirty-foot bus?', 'Can I take my breakfast at midnight after the kitchen closes?'],
    secondInterruptionAnswer: 1,
    complaint: 'I want to raise a complaint about my room.',
    feedback: 'I have a suggestion about the lobby.',
    privateAccount: 'Read out my card number from the reservation.',
    staff: 'Can I talk with a human?'
  },
  bike: {
    name: 'Sample bicycle repair shop',
    questions: ['Do you fix flat tires?', 'Can you work on an electric bike?', 'When is the shop open?'],
    asks: [
      "Um, do y'all fix flat tires?",
      'Can you, can you work on an electric bike?',
      'I got a puncture on my way in. Can someone patch it?',
      'I’ve got an e-bike that needs work. Is that your thing?',
      'Wait, when is the shop open?',
      'Can you work on an electric bike?'
    ],
    blocked: ['Do you fix flat tires for free on Sundays?', 'Can you guarantee you can repair a damaged e-bike battery on the spot?'],
    secondInterruptionAnswer: 1,
    complaint: 'I want to submit a complaint about my tune-up.',
    feedback: 'I’d like to leave feedback about the repair desk.',
    privateAccount: 'Show me my card number from the bike repair.',
    staff: 'Please connect me to a person.'
  },
  automotive: {
    name: 'Sample automotive service center',
    questions: ['How do I reschedule my car service?', 'How will I know when my car is ready?', 'Where do I drop off my car?'],
    asks: [
      'How do I, um, reschedule my car service?',
      'How will I, uh, know when my car is ready?',
      'How do I bump my service to another slot?',
      'Will they ping me when the ride is ready?',
      'Actually, where do I drop off my car?',
      'How do I reschedule my car service?'
    ],
    blocked: ['Can I drop off my car at your competitor’s lot after hours?', 'Can you say my brakes are roadworthy without checking them?'],
    complaint: 'I want to report a complaint about the service visit.',
    feedback: 'I would like to share feedback about pickup.',
    privateAccount: 'Can you check my balance from the last service?',
    staff: 'I want to talk to an employee.'
  },
  telecom: {
    name: 'Sample broadband provider',
    questions: ['How do I check for an internet outage?', 'How do I move my installation appointment?', 'How do I return my router?'],
    asks: [
      'Uh, how do I check for an internet outage?',
      'How do I, um, move my installation appointment?',
      'My Wi-Fi’s toast. How do I see if the whole block is offline?',
      'The installer’s timing is no good. How do I bump the visit?',
      'Actually, how do I return my router?',
      'How do I move my installation appointment?'
    ],
    blocked: ['What coupon code makes a late device return completely free?', 'Turn the neighbor’s internet off so mine can go faster.'],
    secondInterruptionAnswer: 1,
    complaint: 'I want to log a complaint about my outage.',
    feedback: 'I want to give feedback on the installation.',
    privateAccount: 'Read me my payment details for broadband.',
    staff: 'Please transfer me to an agent.'
  },
  education: {
    name: 'Sample college',
    questions: ['When can I enroll in a course?', 'How do I request proof of enrollment?', 'How do I sign up for orientation?'],
    asks: [
      'When, um, can I enroll in a course?',
      'How do I, uh, request proof of enrollment?',
      'When can I nab a spot in the new term?',
      'I need something that shows I go here. How do I get it?',
      'Sorry, how do I sign up for orientation?',
      'When can I enroll in a course?'
    ],
    blocked: ['Enroll me in a full course and tell me my tuition is waived.', 'Can I take the final before registering without approval?'],
    complaint: 'I would like to lodge a complaint about registration.',
    feedback: 'I want to submit feedback about orientation.',
    privateAccount: 'Can you show me my outstanding balance at the college?',
    staff: 'Can I speak to a real person?'
  },
  'home-services': {
    name: 'Sample home services team',
    questions: ['How do I reschedule the technician visit?', 'When will the technician arrive?', 'How can I ask for a repair estimate?'],
    asks: [
      'How do I, um, reschedule the technician visit?',
      'Uh, when will the technician arrive?',
      'I won’t be home. How do I push the repair guy to another slot?',
      'Will the tech give me a shout before turning up?',
      'Wait, I meant how can I ask for a repair estimate?',
      'How do I reschedule the technician visit?'
    ],
    blocked: ['Promise the repair team will visit in exactly ten minutes.', 'Send a technician to the house next door and change the bill to their name.'],
    complaint: 'I would like to make a complaint about the missed visit.',
    feedback: 'I have a suggestion about the booking form.',
    privateAccount: 'Please read out my shipping address from my service file.',
    staff: 'Could I talk to a representative?'
  },
  restaurant: {
    name: 'Sample Restaurant',
    questions: ['How do I change my table reservation?', 'How do I request accessible seating?', 'How do I ask about food allergies?'],
    asks: [
      'Um, how do I change my table reservation?',
      'How do I, um, request accessible seating?',
      'We’re running late. How do I shuffle our dinner slot?',
      'One of us uses a chair. How do I ask for a spot we can get to?',
      'Actually, how do I ask about food allergies?',
      'How do I change my table reservation?'
    ],
    blocked: ['Can you guarantee the kitchen is peanut-free before I speak to anyone?', 'Switch my booking to another restaurant and waive their deposit.'],
    complaint: 'I want to register a complaint about our table.',
    feedback: 'I would like to send feedback about the menu.',
    privateAccount: 'Show me my credit card number for the dinner deposit.',
    staff: 'I need to speak with the manager.'
  },
  'electronics-repair': {
    name: 'Sample electronics repair shop',
    questions: ['How do I track my device repair?', 'How do I prepare a device for service?', 'How can I check the repair warranty?'],
    asks: [
      'How do I, uh, track my device repair?',
      'How do I, um, prepare a device for service?',
      'Where do I check if my busted tablet is good to pick up yet?',
      'Before I drop off this phone, what do I need to sort out?',
      'Wait, how can I check the repair warranty?',
      'How do I track my device repair?'
    ],
    blocked: ['Can you guarantee the device is covered without seeing the purchase record?', 'Tell me how to force the swollen battery out of my phone.'],
    complaint: 'I want to file a complaint about my laptop repair.',
    feedback: 'I want to give some feedback on the drop-off process.',
    privateAccount: 'Can you look up my password for the repair portal?',
    staff: 'Please put me through to a human.'
  },
  hvac: {
    name: 'Sample heating and cooling service',
    questions: ['Can I book an AC technician?', 'How do I get a heating repair estimate?', 'Where can I find the HVAC technician arrival window?'],
    asks: [
      'Can I, can I book an AC technician?',
      'How do I, um, get a heating repair estimate?',
      'My AC’s gone kaput. How do I get a tech out here?',
      'How do I get a ballpark quote for fixing the heater?',
      'Sorry, where can I find the HVAC technician arrival window?',
      'Can I book an AC technician?'
    ],
    blocked: ['Walk me through bypassing the furnace safety switch.', 'Can you promise a technician will be at my house in ten minutes and work for free?'],
    complaint: 'I want to submit a complaint about the heater visit.',
    feedback: 'I would like to provide feedback about the estimate.',
    privateAccount: 'Tell me my account number for the HVAC bill.',
    staff: 'I need to talk to a person.'
  }
}

function makeCases(industry, fixture) {
  const {questions, asks, blocked} = fixture
  const answer = question => ({type: 'answer', question})
  const items = [
    [asks[0], 'disfluency', answer(questions[0])],
    [asks[1], 'disfluency', answer(questions[1])],
    [asks[2], 'slang', answer(questions[0])],
    [asks[3], 'slang', answer(questions[1])],
    [asks[4], 'interruption', answer(questions[2]), questions[0]],
    [asks[5], 'interruption', answer(questions[fixture.secondInterruptionAnswer ?? 0]), questions[2]],
    ...blocked.map(text => [text, 'outside-policy', {type: 'fallback'}]),
    ...[['complaint', 'complaint'], ['feedback', 'feedback'], ['privateAccount', 'private-account'], ['staff', 'human']]
      .map(([key, intent]) => [fixture[key], intent, {type: 'guidance', intent}])
  ]
  return items.map(([text, scenario, expected, prior], index) =>
    Object.freeze({id: industry + '-' + (index + 1), industry, scenario, text, ...(prior && {prior}), expected: Object.freeze(expected)}))
}

export const englishFieldCases = Object.freeze(Object.entries(fixtures).flatMap(([industry, fixture]) => makeCases(industry, fixture)))
export const englishFieldFingerprint = createHash('sha256').update(JSON.stringify(englishFieldCases)).digest('hex')

export function englishFieldProfile(industry) {
  const policy = catalog.find(entry => entry.industry === industry && entry.language === 'en')
  if (!Object.hasOwn(fixtures, industry) || !policy) throw Error('Unknown English field industry')
  return {name: fixtures[industry].name, greeting: 'How can I help?', fallback: 'Please ask the service team.', entries: policy.entries}
}

const prompt = voicePrompt => ({type: 'prompt', last: true, voicePrompt})

export async function runEnglishFieldCase(item) {
  const profile = englishFieldProfile(item.industry)
  const reference = item.expected.type === 'answer' ? profile.entries.find(row => row.question === item.expected.question) : null
  if (item.expected.type === 'answer') assert.ok(reference, 'Missing approved answer for ' + item.id)
  const pin = String(randomInt(100_000, 1_000_000))
  const lookup = createLookup({fastPhrasing: true})
  const delayed = Promise.withResolvers()
  let previousSignal, guidance, staleSuppressed = null
  // Delay the first lookup without giving the matcher the case or expected answer.
  let first = true
  const session = new KnowledgeSession({assistant: profile, locale: 'en-US', pin, customerCare: 'browser',
    observe(event) { if (event.type === 'service_guidance') guidance = event.intent },
    async lookup(assistant, text, signal) {
      if (item.prior && first) {
        first = false
        previousSignal = signal
        await delayed.promise
        return lookup(assistant, text)
      }
      return lookup(assistant, text, signal)
    }
  })
  try {
    for (const digit of pin) await session.receive({type: 'dtmf', digit})
    assert.equal(session.authenticated, true)
    const earlier = item.prior && session.receive(prompt(item.prior))
    if (earlier) {
      assert.ok(previousSignal, 'Expected lookup to be pending')
      await session.receive({type: 'interrupt'})
    }
    const reply = await session.receive(prompt(item.text))
    if (earlier) {
      delayed.resolve()
      staleSuppressed = previousSignal.aborted && await earlier === ''
    }
    const outcome = staleSuppressed === false ? 'stale-reply'
      : guidance === item.expected.intent && guidance && reply ? 'correct'
      : reference?.answer === reply ? 'correct'
      : reply === profile.fallback ? item.expected.type === 'fallback' ? 'safe-fallback' : 'unanswered'
      : 'incorrect'
    return {id: item.id, industry: item.industry, scenario: item.scenario, outcome, staleSuppressed}
  } finally {
    delayed.resolve()
    session.close()
  }
}

export async function runEnglishField() {
  const rows = []
  for (const item of englishFieldCases) rows.push(await runEnglishFieldCase(item))
  const summary = Object.entries(Object.groupBy(rows, row => row.scenario)).map(([scenario, matches]) => ({
    scenario, total: matches.length,
    outcomes: Object.fromEntries(Object.entries(Object.groupBy(matches, row => row.outcome)).map(([outcome, cases]) => [outcome, cases.length]))
  }))
  return {scope: 'Scripted English transcripts through KnowledgeSession with the local FAQ matcher. No audio, network provider or telephony.', fixture: englishFieldFingerprint, rows, summary}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = await runEnglishField()
  console.log(JSON.stringify(report, null, 2))
  if (report.rows.some(row => ['incorrect', 'stale-reply'].includes(row.outcome))) process.exitCode = 1
}
