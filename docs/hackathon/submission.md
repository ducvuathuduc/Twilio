# PourShift — demo and submission package

**Preparation status:** Draft for Twilio Voice AI Hackathon, Track 1 — The Voice AI Agent. Public links, the live call and recorded footage are pending. Local event replays and a synthetic loopback test have run. All quoted dialogue is rehearsal copy. Publish factual claims only after checking the deployed release, inspecting the captured ledger, and reviewing the actual footage.

| Evidence for this draft | Status |
|---|---|
| Phase II language and audio | 31/56 exact on new V2.1 text cases. Experimental language switching in signed loopback. Two local synthetic English voices only. No multilingual PSTN claims. [Evaluation](../evidence/language/evaluation.md) |
| V2 transaction | [Recorded output](../evidence/releases/sample-v2.html) for the latest offline example. The simulated caller interrupted West, approved East and looked up reference 2. |
| Independent before/after read of SQLite in the offline demo | Captured in [the local example](../evidence/releases/sample.html). |
| Signed HTTP and WebSocket loopback with redial | Exercised with synthetic input and a model fixture. [Gateway test](../../tests/gateway.test.mjs) |
| Transaction Replay Suite | VTE and equally guarded B+ passed 108/108 semantic replays. [Local results](../../benchmarks/RESULTS.md) |
| Real-model accuracy, real-audio quality, PSTN latency, hosted release | **NOT RUN** at the Phase I evidence baseline. Fill in observed release results before publishing. |

## Devpost copy

Use this copy after the claims in the release checklist have been verified. Keep the test instructions and video in English.

**Project name**  
PourShift

**Tagline**  
Reschedule a ready-mix concrete order by phone, and verify what changed after the call ends.

**Inspiration**  
A dispatcher may have two concrete orders open when a jobsite changes its pour window. A caller can correct the order halfway through a confirmation, or hang up before hearing whether the change was saved. The dispatcher needs a reliable answer to a simple question when the line reconnects: which order changed?

**What it does**  
PourShift lets an authenticated caller move one pending order to an available delivery slot. When the caller changes their mind, the earlier proposal loses its authority. The agent reads back the current order and time. The caller notes the reference, then enters a fresh, single-use keypad code to approve that exact proposal. If the call ends before the caller hears the result, they can call again, authenticate, and ask for the recorded status. The demo writes to a SQLite order ledger seeded with synthetic orders for a US ready-mix producer.

**How we built it**  
Twilio supplies the phone number and Conversation Relay connects the call to a Node.js 22 service via a signed webhook and secure WebSocket. The compiler handles supported requests with a grammar and can ask GPT-5.4 mini for a structured proposal. Deterministic checks cover caller authorization, the current order and slot, the current revision, readback playback and the keypad approval. SQLite saves the order change and its receipt together. A read-only CLI shows what changed.

**Challenges**  
Speech interruption and a change in business intent can happen in the same turn. We had to let the caller cut in naturally and ensure that a keypad response to the earlier draft could not authorize the replacement. We also needed a reliable status query when a call ended after a successful write but before the spoken receipt.

**Accomplishments**  
Release candidate target: show the caller correcting a proposal on a live Twilio call, one SQLite order changing, and a second authenticated call returning the matching receipt. In the [saved local report](../../benchmarks/RESULTS.md), VTE and the strongest B+ reference policy both passed all 108 semantic replays. Removing immediate invalidation and expiration checks caused 24 cases to execute stale intent. The separate language prefilter passed only 7 of 28 eligible held-out requests to a stub. Live speech performance remains unmeasured.

**What we learned**  
A caller who misses the final message needs a way to look up the specific change. The demo gives each proposal a reference and links the committed result to it. The local replay also showed how much of the result a simpler baseline can reproduce once it revokes approval at the first sign of new speech.

**What’s next**  
Validate the workflow and time-slot constraints with dispatchers, test the experience with operators under realistic call conditions, and evaluate the order-system connector before any pilot changes customer orders.

## Links and reviewer access

| Field | Value before submission |
|---|---|
| Public code repository | **[PENDING — public GitHub, GitLab or Bitbucket URL at the submitted release]** |
| Open-source license | [MIT](../../LICENSE) in the local project. Public host detection is pending. |
| Live US Twilio number | **[PENDING — tested inbound US PSTN number in +1 format]** |
| YouTube video | **[PENDING — Public YouTube URL, working in a signed-out browser]** |
| Private demo PIN | **[PENDING — six-digit synthetic test PIN shared via the designated judge testing instructions]** |
| Benchmark artifact | [Local replay report with fixture hash](../../benchmarks/RESULTS.md). Re-run and attach the release-specific evidence before submission. |
| Deploy or outbound test link | **[OPTIONAL — tested link, if implemented]** |

Provide the actual demo number along with any secondary test route. Keep test access available through the end of judging on February 16, 2027 at 5:00 p.m. Pacific, February 17 at 08:00 ICT. The entry deadline is January 25 at 5:00 p.m. Pacific, January 26 at 08:00 ICT. A working demo and self-contained video both matter because judges may score from the submitted written and video materials alone. [Twilio Voice AI Hackathon Official Rules](https://twilio.devpost.com/rules)

### Architecture diagram for the submission

```mermaid
flowchart LR
    User["Caller on a real phone"] -->|"PSTN"| Voice["Twilio number and Conversation Relay"]
    Voice -->|"Signed HTTPS webhook and WSS /relay/{nonce}"| App["Node.js 22 voice adapter"]
    App -->|"Final user turn"| Model["GPT-5.4 mini structured proposal"]
    Model -->|"Proposed order and slot"| App
    App -->|"Current proposal and keypad confirmation"| Policy["Deterministic policy and version checks"]
    Policy -->|"Order update and receipt together"| DB[("SQLite demo ledger")]
    DB -->|"Authenticated status and receipt"| App
    App -->|"Response tokens and status"| Voice
    DB -->|"Separate read-only connection"| Observer["npm run inspect"]
```

The phone number uses a signed Twilio webhook for call setup and a signed WSS upgrade on a call-specific route under /relay/. Conversation Relay handles the voice transport and interruption events. The model proposes a change. The policy and ledger control the mutation and recorded receipt. The PSTN call writes only to the seeded demo ledger. The inspection CLI reads the same database used by the running call. [Conversation Relay WebSocket messages](https://www.twilio.com/docs/voice/conversationrelay/websocket-messages), [Twilio request security](https://www.twilio.com/docs/usage/security)

### Testing instructions for judges

Use the synthetic demo PIN supplied in the judge testing instructions. Enter it by keypad at the prompt, and wait for the agent to say it is ready. The reference service day printed in the README has two seeded pending orders, **West at 10:00 a.m.** and **East at 11:00 a.m.** local time. Noon, 1:00 p.m. and 2:00 p.m. are the seeded open slots. If another trial has already moved East, use the next documented fixture or the demo operator’s published reset instructions before testing against those exact values.

1. Dial **[PENDING DEMO NUMBER]** and enter the six-digit test PIN. Say **“Move West to noon.”**
2. While the agent is reading back the West proposal, interrupt with **“Keep West. Move East to one PM.”** Wait for the agent to read the new proposal. West should stay at 10:00 a.m. and East should move from 11:00 a.m. to 1:00 p.m.
3. Note the reference number. After the corrected readback, enter the fresh four-digit code the agent gives you. This code approves only the just-read proposal. Let the call finish for the ordinary path. For the recovery path, disconnect after entering the code and before hearing the spoken receipt. If the line drops during approval, the exact receipt lookup is the safe way to check what was recorded.
4. Dial again, enter the six-digit PIN, press **star**, enter the spoken reference, then press **pound**. A committed change returns the recorded East receipt, with old and new times. Repeat the lookup to check that it creates no update. If the receipt cannot be verified, consult dispatch. “Status” alone reads the desk’s most recent receipt, which could refer to a different change.
5. For a separate offline reproduction with repository access, follow README setup. The host operator must inspect the deployed ledger to verify a live call. Use **npm ci**, **npm test**, **npm run demo**, then run **npm run inspect** from a second terminal against the same demo database. Run **npm run bench** for the semantic replay report. Compare the recorded version increments and receipt to the baseline state. Use the exact package scripts and release SHA from the submitted README.

**Expected result from a fresh fixture if the callback reports a committed change:** West stays at 10:00 a.m. and retains its initial version. East is at 1:00 p.m. and has one version increment. The ledger contains one new receipt tied to the East change. Replaying authorization for the superseded West draft is covered by the offline test suite. Record the actual versions shown by the observer before committing them to the caption.

**Optional exploration after the guided call.** On a fresh synthetic fixture, ask for one supported order and one of the listed open times in English. Try changing your mind before approval, or ask for a time outside the listed slots and observe how the agent responds. If the agent requests clarification, restate one order and one time. Only advertise this option once the release's live test records which free-form requests were exercised. The published call flow is English. Demonstrate another language only after completing voice and transaction checks for that locale.

**Without a phone.** The video shows the tested call, starting and ending order versions and a matching redacted receipt. The offline fixture reproduces the state transition and lets reviewers inspect it independently. The repository explains how to distinguish a reference-specific historical receipt from the latest recorded transaction.

## 170-second video script and shot list

Capture an actual call and the independent ledger view, with English captions and intelligible PSTN audio. Mask the six-digit PIN and strip caller ID, credentials, configuration values and raw security tokens. Keep the initial request, interruption, confirmed readback and call ending in sequence. Add a clear cut marker if time is compressed between the first and second call. A fixture uses synthetic orders and actual durable writes.

| Time | Shot and action | Audio and on-screen evidence |
|---|---|---|
| **0:00–0:13** | Open on a real connected phone and one terminal showing the starting order state. Briefly show the Twilio call ID suffix from redacted evidence. | **Caller:** “Move West to noon.” **Agent:** “Reference [number]. Move West from ten AM to noon…” If authentication has occurred just before the clip, label the capture “Live call, test caller authenticated.” |
| **0:13–0:35** | Hold on West 10:00 a.m. and East 11:00 a.m. Highlight the two distinct orders. | **Narrator:** “These are two pending deliveries on the same service day. Calls get interrupted. If a dispatcher corrects the order or hangs up before hearing the result, they still need to know which delivery moved.” |
| **0:35–1:10** | Return to the connected call during the readback. Show the West proposal losing authorization and the East proposal becoming current without showing keypad secrets. | **Caller:** “Keep West. Move East to one PM.” **Agent:** “Reference [number]. Move East from eleven AM to one PM on the demo day. To approve, enter [digits].” Let the agent speak the test code during the call and mute the code in the published soundtrack. |
| **1:10–1:28** | Show the caller entering the fresh code. Capture the disconnect between durable commit and audible receipt. Show the time of disconnect in the redacted trace. | **Narrator:** “I’ve confirmed East. I’m hanging up before I hear whether it went through.” Cut after hangup with a redacted capture marker. |
| **1:28–2:02** | Redial and show the authenticated call separately. Query status. Then frame the CLI output from the same saved demo database next to the phone. | **Caller:** [enters star, spoken reference, pound] **Agent:** “Receipt for reference [number]. East moved from eleven AM to one PM. Order version two. Receipt ending [captured suffix].” **Narrator:** “The ledger shows one East update and the same receipt. West stayed at its original time and version.” |
| **2:02–2:30** | Show release report and a chosen stale-confirmation or duplicate-event replay, then an order-and-receipt read. Use recorded output only. | **Narrator:** “Both our engine and a baseline with the same early invalidation rule passed 108 semantic replays. When we removed freshness checks, 24 cases acted on stale intent. The language test separately exposed how many requests get rejected before the model.” Read one actual observed value and note that replay exercises transaction behavior. If the report is unavailable, use the verified stale-confirmation trace from the captured release and omit numerical claims. |
| **2:30–2:50** | Show diagram briefly, then the project name and actual judge access link in the entry. | **Narrator:** “Twilio connects the live phone call and handles interruptions. The model proposes a change. PourShift verifies what the caller approved and saves a receipt that survives the call. The submitted release includes a test number and the replay suite.” |

Use the final timeline to confirm elapsed time, public visibility and accurate captions. The organizer recommends showing the functioning call during the first 10–15 seconds. [Twilio Voice AI Hackathon overview](https://twilio.devpost.com/)

## Rehearsal and fallback

| Situation | Rehearsal check and decision |
|---|---|
| Call audio, PSTN routing or enrollment fails | Test from outside the developer environment before filming. Verify the number, full dial format, WSS and account capacity. Reshoot from a real phone after recovery. A local replay is supporting evidence and needs a visible label. |
| Hangup arrives before commit or after the receipt plays | Check the transaction and telephony timeline. Rehearse capturing the actual commit-to-playback interval. If the interval is unreliable, show the observed disconnect and the truthful recovery outcome, then replay and label the post-commit/pre-receipt case separately. |
| Interrupted prompt allows an unexpected response | Leave the finding in the rehearsal record, fix or revise the demo claim, and rerun the observed interaction. Inspect the draft revision, current confirmation and unchanged West row. |
| Model or network fails during capture | Preserve the safe outcome if relevant. Start the next take from a clean fixture. When using cuts, label the transition, and keep the decisive request, readback and observed outcome consistent within the take. |
| Replay report is missing or the baseline is weak | Show the actual case reproducer and recorded ledger result. The VTE Transaction Replay Suite report must name semantic replays, baseline proxies and the ablation, with the same fixture and version, case counts and limitations. Design comparisons do not establish voice recognition or PSTN performance. |
| A judge opens only the video | Make the same time and version evidence readable on-screen in the 170-second video. Give the call, business result and Twilio role enough context to stand alone. |
| Test fixture has been used | Rehearse using the next synthetic fixture or documented reset. Guard shared fixture changes so one judge cannot invalidate another judge's in-flight test. Confirm the documented ready state using the independent observer before filming. |

## Release checklist

- [ ] Verify Twilio integration, live call, correction, confirmation and authenticated status on the submitted commit. Save a redacted trace and independent before/after SQLite inspection.
- [ ] Reproduce expected outcome with a second person and supported phone route. Check that authentication data is absent from public repo, screenshot, captions and sound.
- [ ] Run the repository’s **npm ci**, **npm test**, **npm run demo**, **npm run inspect** and **npm run bench** as appropriate for the fixture. Save the real results and update the Devpost copy, captions and benchmark links to match.
- [ ] Fill verified public repository, detected license, real phone number, private judge fixture credentials, public video URL and release links. Check all public links as a signed-out viewer, and test the private flow with only the credentials supplied to judges.
- [ ] Verify source ownership and granted permissions for included media and assets. Confirm the English submission package has the text description, testing instructions and public video.
- [ ] Confirm the submitted release, store its commit and artifact identifiers, and keep the published test route available through the end of judging.
