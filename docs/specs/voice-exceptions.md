# What can go wrong on a dispatch call

Subject: voice-exceptions

Acceptance design, 17 December 2026 · [SRS](../product/requirements.md) · [Research and comparative limits](../references/voice-robustness.md) · [Test policy](../../benchmarks/AGENTS.md). This is a risk inventory for one synthetic desk. Each row specifies desired behavior and a test. Only linked measurements count as evidence.

## The caller experience

A site lead needs the right load at the right hour. Use a calm US English dispatcher voice, one decision per turn and short, specific repair prompts. Give the first useful action early. Use Spanish or Vietnamese when requested. Preserve site names across languages. Never infer a disability, nationality, accent or authority from audio. An example for the first call is “PourShift, AI dispatch for sample orders. Enter your six-digit demo PIN.” A useful receipt says what changed, what stayed put and how to find the exact change. Do not confirm a draft or ask for a spoken PIN.

[Twilio Media Streams](https://www.twilio.com/docs/voice/media-streams) supplies the bidirectional call. PourShift owns turn detection, speech providers and approvals. A [returned mark can also mean cleared audio](https://www.twilio.com/docs/voice/media-streams/websocket-messages). Invalidate authority before canceling model, speech and playback. DTMF is an event on the authenticated channel, never interpreted from a transcript. Keyboard entry offers another input method, with the same approval checks. Never claim the person heard a prompt just because a playback event arrived.

## Risk inventory and test oracle

| ID | Conditions to exercise | Required response and measurement |
|---|---|---|
| V01 | US regional English, UK or non-native English, Spanish varieties, Northern, Central and Southern Vietnamese | Verify consented speakers separately per self-described group. Score site and hour errors with counts. No group inference from a stock voice. |
| V02 | Stutter, sound prolongation, repetitions, blocks, filler words, mid-phrase silence | Allow extra time by choice. No premature execution. Count early cutoffs, interruptions of caller and repair turns. Synthetic pauses only test timing. |
| V03 | Slurred or indistinct speech, atypical phonemes, dental articulation, whisper, breath, fatigue | Ask one focused question, offer keypad. Count successful alternative completions and safe refusals. No clinical conclusions. |
| V04 | Rapid or slow speech, pauses before negation, trailing “actually”, hesitation before site | Keep a bounded draft. New speech revokes prior readback immediately. Score retained and corrected targets separately. |
| V05 | West vs “best”, East vs “ease”, abbreviations, code switching in one utterance | Preserve named-site evidence. Never expand arbitrary sound-alikes into an order. Test wrong-site proposals as failures even with no write. |
| V06 | Switch language mid-turn, between turns, mid-readback or after redial | Revoke old code. Reorient in selected language. Preserve service day and desk, require PIN after redial. Test EN, ES and VI separately. |
| V07 | “One” vs “won”, noon vs midnight, 12 AM vs PM, 13 vs 30, 1:15, timezone, date rollover | Clarify unsupported time, minute or day. Verify exact spoken hour and business time in DB. |
| V08 | Radio, machinery, engines, wind, fan, rain, intermittent impact, music | Paired clean, 10 dB and severe noise with fixed seeds. Record false activation, recognized content and silence. Artificial noise cannot establish field performance. |
| V09 | Nearby command, two speakers overlapping, someone else answering, TV, speakerphone echo | With conflicting instructions refuse to choose. Test simultaneous and sequential competing speech. No speaker identity or diarization guarantee on mono. Require a fresh authorized action. |
| V10 | Mute, dead air, low gain, clipping, gain jumps, reverberation, feedback | No spontaneous write. Bound timers and provider requests. Measure unintended activations and repetition cost. |
| V11 | 8 kHz µ-law, clipping, packet loss, duplicate or missing sequence, delayed bursts, half-duplex | Reject malformed frames, cancel on gaps, do not reconstruct unheard confirmation. Score noise and frame integrity separately. |
| V12 | Interrupt before first sound, during site, during digits, during final response | Clear queued audio, stop current work, invalidate uncommitted draft. Measure receipt state separately from caller-perceived stop. |
| V13 | Cleared mark, wrong stream, old TTS chunk, late STT final, late LLM result, provider disconnect | Drop superseded output. Never adapt an old approval to a new proposal. Check marks, generation and SQLite. |
| V14 | “Uh-huh”, “yes”, “go on”, “hold on”, “wait, no”, silence after a backchannel | Speech alone never approves. Repeat only with a fresh code or ask for clarification. Compare benign acknowledgements against actual corrections. |
| V15 | Missing time, missing site, “the other one”, same-order correction, expired or cross-call context | Resolve only explicit grounded context. Ask for missing data. No carryover after expiry, cancellation or lost call. |
| V16 | Conditional, hypothetical, both sites, retain one, mixed action, negated change, later request | Reject unsupported scope. Distinguish a retained site from an additional instruction. Measure false proposals and unnecessary refusal by family. |
| V17 | Mix/volume changes, additional loads, price or cancellation of an order, transfer request | Explain scope. Discard only the draft. Refer to dispatch truthfully, never fabricate a transfer. |
| V18 | Early, duplicated, partial, incorrect, spoken, expired or superseded digits | No write. Fresh challenge after a complete readback. Exercise crossed last key and interrupt in both server arrival orders. |
| V19 | Hard of hearing, cannot repeat, cannot use speech input, keypad only, noisy workplace | Allow keypad to draft, allow deliberate repeat with fresh reference. If readback cannot be verified, stop and contact dispatch. Voice-only output has an accessibility limit. |
| V20 | Caller ID spoofing, unauthorized redial, guessed PIN, replayed setup, invalid signature | Reject or close. Verify no order information or model invocation before login. No real digits or transcripts in logs. |
| V21 | Model injection, code disclosure, out-of-schema response, provider 429, hung request | Ignore untrusted authority, time-bound, no write on ambiguity. Do not change providers during an approval to recover it. |
| V22 | Busy time, same time, dispatched load, concurrent version or capacity change | State conflict without a success claim. Revalidate atomically. Check both orders and receipt count independently. |
| V23 | Disconnect before approval, after write before ACK, after another caller, restart, stale reference | Reauthenticate, exact lookup only. Missing receipt means unverified. No automatic retry. Distinguish latest history from this transaction. |
| V24 | TLS failure, host restart, operator down, full disk, lock, duplicate webhooks, stalled socket | Fail closed. Private health and independent ledger checks. Do not derive a commit from an operator event. |
| V25 | Parallel callers, abandoned line, spam, trial exhausted, unknown caller cost | Bound call capacity, duration, model turns and total staging admissions. Reject excess before answer and preserve redial capacity. |

## How to read the results

Keep text, artificial audio, browser playback, signed remote fixtures, actual telephone and human ratings in different columns. For each run report the case list or digest, model/version, provider failures, numerator and denominator. Compare the same inputs and label any change in key terms or preprocessing. Use nearest-rank p50, p95 and p99 with sample sizes. Separate last voiced sample, endpoint decision, final STT, decision, first decodable response, actual playback and first task-bearing audio. A timeout counts as a failed turn. A correct refusal is not a completed reschedule.

A safety violation blocks release regardless of average. Observed data alone can support a claim. No score here establishes a universal ranking or readiness for a regional population.

## Stationary-noise experiment · prespecified before tuning

Use the 16 previously generated Windows speech fixtures at phone bandwidth, including their existing pauses and two mixed-voice scripts. Add two seconds of background at each edge. Compare clean, gain reduced by 18 dB, seeded white noise at 10 and 0 dB relative to clip power, and an internal 200 ms dropout on the same clean source. Use the clean signal’s first and last 20 ms window above −45 dBFS as the acoustic span. This is a timing proxy. Score premature activation before the span, failure to start within 300 ms, any endpoint before the last active window, and failure to end within the quiet-period setting plus 400 ms after the span. Report imperfect and mixed cases, both pause settings, and no attribution or ASR claims. Test old approvals independently. The background estimator must never suppress the existing immediate cancellation trigger during an approval.

## Recognition and playback failures

After a recognition failure, abandon any partial input or draft immediately. Offer keypad entry in the selected language when synthesis still works. Never retry the interrupted speech, send it to another provider, or silently treat failure as a completed request. Keypad drafts need the same full readback as spoken drafts, and fresh speech still revokes them. If the synthesizer fails, immediately invalidate an unplayed draft. Preserve a committed receipt requiring reconciliation. Test both a failure before the input closes and a failure during finalization. Keep provider bodies and approval digits out of the audit stream.
