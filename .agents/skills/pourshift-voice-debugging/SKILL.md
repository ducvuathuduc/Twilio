---
name: pourshift-voice-debugging
description: Use to diagnose a PourShift voice incident or implement a multilingual audio change involving Twilio relay, turn boundaries, speech interruption, readback, keypad or call timing. Skip general provider research and direct release approval.
---

# PourShift voice debugging

- **Precondition** — An owned synthetic fixture with redacted path, expected event order, and observed symptom.
- **Workflow** — Check signed webhook and socket first. Reproduce interrupt/final prompt/readback/DTMF with a local fixture. Trace speech, playback and commit separately. Record real-audio or PSTN evidence only when authorized and observed.
- **References** — [voice-agent.md](../../../docs/specs/voice-agent.md), [audio-pipeline.md](../../../docs/specs/audio-pipeline.md), [latency.md](../../../docs/evidence/performance/latency.md)
- **Verification** — Run node --test tests/relay.test.mjs tests/gateway.test.mjs tests/cartesia.test.mjs tests/playback.test.mjs and inspect SQLite independently if authorization or commit timing is implicated. Report the relevant offline latency or codec measurement and any untested network behavior.
- **Failure handling** — Save the first mismatch and stop after three repeats with an unchanged cause. Keep provider measurements NOT RUN until a permitted experiment.
- **Non-goals** — Calling real numbers, disclosing payloads, weak validation or increasing spend.
