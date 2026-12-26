# Yardline — demo and submission package

**Preparation status** · Track 1 draft. The [December 24 SDK rehearsal](../evidence/voice/yardline-sdk-20261224.json) ran on Twilio Voice JS and Media Streams with two synthesized inputs, a real model and scripted keypad. The US inbound number has a separate per-call sandbox. A call from the ordinary telephone network, judge access rehearsal, public source revision and video are outstanding.

| Evidence for this draft | Status |
|---|---|
| Phase II language and audio | 31/56 exact on new V2.1 text cases. Experimental language switching in signed loopback. Two local synthetic English voices only. No multilingual PSTN claims. [Evaluation](../evidence/language/evaluation.md) |
| V2 transaction | [Recorded output](../evidence/releases/sample-v2.html) for the latest offline example. The simulated caller interrupted West, approved East and looked up reference 2. |
| Independent before/after read of SQLite in the offline demo | Captured in [the local example](../evidence/releases/sample.html). |
| Signed HTTP and WebSocket loopback with redial | Exercised with synthetic input and a model fixture. [Gateway test](../../tests/gateway.test.mjs) |
| Transaction Replay Suite | VTE and equally guarded B+ passed 108/108 semantic replays. [Local results](../../benchmarks/RESULTS.md) |
| Later measurements | [Two independent text sets](../evidence/language/models.md), [matched audio timing and background speech](../evidence/voice/cartesia.md), [AWS checks](../operations/infrastructure.md). Human voice ratings and PSTN latency remain open. |

## Registration and judging

The [updated 47-second SDK rehearsal](../evidence/voice/yardline-sdk-50.json) used a separate TwiML app and scripted synthetic caller. The first detected reply after the input clip arrived after 3.049 seconds and the corrected reply after 3.363 seconds. Compared with the previous run, the first improved by 1.731 seconds, while the correction was 0.281 seconds slower. Neither run measures a fresh outside caller's experience of the public keypad menu. The HubSpot practice queue currently holds events locally without sending them.

[Register on Devpost](https://twilio.devpost.com/register?flow%5Bdata%5D%5Bchallenge_id%5D=31893&flow%5Bname%5D=register_for_challenge) with an eligible account and accept the terms. Starting a draft and submitting it are separate steps. Confirm the submitted status in My Projects. [Devpost instructions](https://help.devpost.com/article/122-how-to-enter-a-submission)

* Check age, residence and conflicts under the [official rules](https://twilio.devpost.com/rules). Document original work or significant changes during the competition. Include English materials, licensed assets and run instructions. Provide the project phone number and a free test path for judges. Provide test credentials only if required for that path.
* [Resources](https://twilio.devpost.com/resources) lists the optional credit deadline at 03:00 ICT on January 23, 2027. The promo expires before judging. Budget for access through 08:00 ICT on February 17.
* Stage one checks the theme and Twilio use. The five equally weighted criteria in tie-break order are technological implementation, design, potential impact, innovation and presentation. Submit a public YouTube demo under three minutes. The architecture write-up is optional.

## Interactive rehearsal

[Listen to the scripted call](https://yardline-studio.vtech-studio-0628.chatgpt.site/calls), [change a test input](https://yardline-studio.vtech-studio-0628.chatgpt.site/studio) and [check a duplicate delivery event](https://yardline-studio.vtech-studio-0628.chatgpt.site/integrations). The public experience contains synthetic voices, generated jobsite imagery and isolated sample orders. The handset is a guided demo. Use original footage of a real call for the competition video.

## Devpost copy

Use this copy after the claims in the release checklist have been verified. Keep the test instructions and video in English.

**Project name**  
Yardline

**Tagline**  
Move a pour. Just say when.

**Inspiration**  
A dispatcher may have two concrete orders open when a jobsite changes its pour window. A caller can correct the order halfway through a confirmation, or hang up before hearing whether the change was saved. The dispatcher needs a reliable answer to a simple question when the line reconnects: which order changed?

**What it does**  
Yardline routes a caller to a schedule lookup, a time change or a receipt check. When the caller corrects an order, the first proposal expires. The agent reads back the new order, time and reference, then waits for keypad approval. Every public call has a fresh practice schedule. The separate private desk supports recovery across calls.

**How we built it**  
Twilio signs the webhook and streams audio in both directions through AWS Lightsail. Cartesia transcribes and speaks. The public service limits model input to the proposed site and time. Twilio clears interrupted audio and sends playback marks. The transaction engine verifies approval and capacity before it writes a change and receipt to SQLite together.

**Challenges**  
Speech interruption and a change in business intent can happen in the same turn. We had to let the caller cut in naturally and ensure that a keypad response to the earlier draft could not authorize the replacement. We also needed a reliable status query when a call ended after a successful write but before the spoken receipt.

**Accomplishments**  
In an [English browser rehearsal](../evidence/voice/browser-real-02.json), synthetic speech interrupted West, the updated proposal moved East, and a new session found the same receipt. On [48 previously unseen multilingual texts](../evidence/language/field-confirmation-20261217.json), the full system matched 40 intended decisions. All 17 recorded changes were recovered by reference. The [offline replay](../../benchmarks/RESULTS.md) passed 108 scenarios, as did the strongest guarded baseline. Removing freshness checks caused 24 stale changes. These tests cover different risks. Show the actual phone call separately.

**What we learned**  
A caller who misses the final message needs a way to look up the specific change. The demo gives each proposal a reference and links the committed result to it. The local replay also showed how much of the result a simpler baseline can reproduce once it revokes approval at the first sign of new speech.

**What’s next**  
Validate the workflow and time-slot constraints with dispatchers, test the experience with operators under realistic call conditions, and evaluate the order-system connector before any pilot changes customer orders.

## Links and reviewer access

| Field | Value before submission |
|---|---|
| Public code repository | [Yardline on GitHub](https://github.com/ducvuathuduc/Twilio). Pin the accepted revision before submission. |
| Open-source license | [MIT](../../LICENSE), detected on main. |
| Live US Twilio number | +1 928 756 6296 · inbound sandbox enabled. Outside-handset verification pending. |
| YouTube video | **[PENDING — Public YouTube URL, working in a signed-out browser]** |
| Access | A six-digit practice PIN is spoken on every call. No Yardline account or administrator access required. |
| Benchmark artifact | [Local replay report with fixture hash](../../benchmarks/RESULTS.md). Re-run and attach the release-specific evidence before submission. |
| Test guide | [Public guide](https://yardline-studio.vtech-studio-0628.chatgpt.site/) · select the number under Hear for yourself. |

Provide the actual demo number along with any secondary test route. Keep test access available through the end of judging on February 16, 2027 at 5:00 p.m. Pacific, February 17 at 08:00 ICT. The entry deadline is January 25 at 5:00 p.m. Pacific, January 26 at 08:00 ICT. A working demo and self-contained video both matter because judges may score from the submitted written and video materials alone. [Twilio Voice AI Hackathon Official Rules](https://twilio.devpost.com/rules)

### Architecture diagram for the submission

```mermaid
flowchart LR
    User["Caller on a real phone"] -->|"PSTN"| Voice["Twilio Voice number"]
    Voice -->|"Signed HTTPS webhook and WSS"| App["AWS Lightsail · Node.js 22"]
    Voice <-->|"Media Streams · audio, keypad, mark and clear"| App
    App <-->|"English recognition and speech"| Audio["Cartesia Ink and Sonic"]
    App -->|"Bounded scheduling request"| Model["GPT-6.3 Astra structured proposal"]
    Model -->|"Proposed order and slot"| App
    App -->|"Current proposal and keypad confirmation"| Policy["Deterministic policy and version checks"]
    Policy -->|"Order update and receipt together"| DB[("SQLite demo ledger")]
    DB -->|"Authenticated status and receipt"| App
    DB -->|"Per-call reference"| Observer["Read back the current receipt"]
```

Each signed upgrade uses a call-specific route. An interruption revokes the previous approval. A playback mark for cleared audio cannot approve the new draft. The independent inspection CLI is for the persistent private desk. [Twilio Media Streams](https://www.twilio.com/docs/voice/media-streams/websocket-messages) · [Request validation](https://www.twilio.com/docs/usage/security)

### Testing instructions for judges

1. Dial **+1 928 756 6296**. Press **1** for dispatch or wait for the default. Enter the six digits spoken in the greeting. Use sample details only. Each call has a new schedule and lasts up to three minutes. Up to 100 admissions per UTC day and four at once.
2. Ask “What time is my East delivery?” Expect 11 AM. Say “Move West to noon.” During readback say “Keep West unchanged. Move East to one PM.”
3. Note the replacement reference and listen through the complete readback. Enter the four digits the agent gives you. Expect a receipt for East at 1 PM.
4. Stay on the call. Press star, the reference, then pound to hear the receipt again. Ask “When is the West pour?” Expect 10 AM. A new call starts with the original schedule.
5. For a separate persistent desk recovery test, follow the local README instructions. The public sessions discard their synthetic ledgers when disconnected.

**Optional exploration after the guided call.** On a fresh synthetic fixture, ask for one supported order and one of the listed open times in English. Try changing your mind before approval, or ask for a time outside the listed slots and observe how the agent responds. If the agent requests clarification, restate one order and one time. Only advertise this option once the release's live test records which free-form requests were exercised. The published call flow is English. Demonstrate another language only after completing voice and transaction checks for that locale.

**Other assistants.** Press 2 for bike repair and ask “Do you fix flat tires?” Press 3 for hotel information and ask “When is breakfast served?” Each selection loads a pinned version with its own approved business answers. The public menu has no staff dialing or external CRM writes.

**Without a phone.** Follow the offline README demo to verify the database transition and reference lookup. The [real API experiment](../evidence/voice/journey-ii6.json) used synthetic speech and simulated transport. The public submission still needs footage of an actual phone call.

## 170-second video script and shot list

Capture an actual incoming call. Use English captions and intelligible PSTN audio. Mask caller ID and keypad challenges. Show the caller interrupting the West request, approving East and retrieving the exact receipt without disconnecting. Label any separate local ledger inspection as a private reproduction because the public desk is isolated per call. Include the working agent in the first 10–15 seconds. Verify the recording and media permissions before publication.

| Time | Shot and action | Audio and on-screen evidence |
|---|---|---|
| **0:00–0:13** | Open on the connected dispatch call, immediately after the practice code. Show a caption for the omitted authentication. | The caller requests noon for West and cuts in to correct the site to East. Keep the real response and its actual timing. |
| **0:13–0:35** | Identify West at 10 AM and East at 11 AM. | Explain why moving the wrong truck matters. Keep the focus on the caller’s ability to correct a request without starting over. |
| **0:35–1:10** | Return to the connected call during the readback. Show the West proposal losing authorization and the East proposal becoming current without showing keypad secrets. | **Caller:** “Keep West. Move East to one PM.” **Agent:** “West stays at ten AM. Move East from eleven AM to one PM today. Reference [number]. To approve, key in [digits].” Let the agent speak the test code during the call and mute the code in the published soundtrack. |
| **1:10–1:28** | Show the caller entering the fresh code. Capture the disconnect between durable commit and audible receipt. Show the time of disconnect in the redacted trace. | **Narrator:** “I’ve confirmed East. I’m hanging up before I hear whether it went through.” Cut after hangup with a redacted capture marker. |
| **1:28–2:02** | Check the receipt in the same public call. Show a separate labelled private rehearsal for redial recovery if space allows. | **Caller** presses star, reference, pound. **Narrator** “The same receipt comes back. West is still at ten.” |
| **2:02–2:30** | Show release report and a chosen stale-confirmation or duplicate-event replay, then an order-and-receipt read. Use recorded output only. | **Narrator:** “Both our engine and a baseline with the same early invalidation rule passed 108 semantic replays. When we removed freshness checks, 24 cases acted on stale intent. The language test separately exposed how many requests get rejected before the model.” Read one actual observed value and note that replay exercises transaction behavior. If the report is unavailable, use the verified stale-confirmation trace from the captured release and omit numerical claims. |
| **2:30–2:50** | Close on the verified events and project number. | “Twilio clears the interrupted audio. Only the new readback can unlock a change. Call Yardline and try it.” |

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
- [ ] Verify the public commit, detected license, working telephone access, video URL and release evidence. Check links as a signed-out viewer. The public menu should only require the ephemeral spoken challenge. Never include operator credentials.
- [ ] Verify source ownership and granted permissions for included media and assets. Confirm the English submission package has the text description, testing instructions and public video.
- [ ] Confirm the submitted release, store its commit and artifact identifiers, and keep the published test route available through the end of judging.

## English listening and staff handoff · 26 December

Lead with English because the [official language requirement](https://twilio.devpost.com/rules) covers the submission and all translations. The [published panel](https://twilio.devpost.com/#judges) lists names and roles. Do not infer native language or nationality from a name. Keep Vietnamese and Spanish as additional demonstrations.

### Test the customer journey

1. Open the business library and try an English sample. Choose the private Studio only for an authorized operator rehearsal. Do not publish a management token.
2. For an English caller on the project line, choose option 2 for bike repair or 3 for a hotel. Enter the practice code as instructed. Ask “Um, do y’all fix flat tires?” or “What time is breakfast served?” Ask again with an extra condition. Check whether the agent asks for help rather than promising something outside the policy.
3. For a staffed rehearsal, an authorized operator opens Staff phone and selects Go online. After the caller hears the voice prompt in full, press zero, listen to the transfer option, then press one to confirm. Press two instead to stay with the assistant. No outbound subscriber number is configured. Do not promise that an employee is available outside an arranged session.
4. Record successful task completion, rejected actions, latency to the first useful reply and interruptions separately. Use synthetic details only. For the video, show a caller and the independent result early, followed by a changed input.

The 12-second Twilio SDK transfer trial used an isolated signed TwiML application and a second browser that accepted automatically. The receiver detected caller audio. This verifies the Client bridge under test conditions, not a PSTN call, a human conversation, or the production menu end to end.
